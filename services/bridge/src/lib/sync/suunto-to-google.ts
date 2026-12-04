import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { dataPointId } from "@/lib/google/health";
import type { SuuntoWorkout } from "@/lib/suunto/api";
import { sportFromSuunto, sportToGoogle } from "@/lib/sports";
import { isDuplicate } from "@/lib/dedupe";
import { googleClient } from "@/lib/tokens";
import { connectedProviders, findLink, isMirror, originalWorkoutsNear, upsertLink, upsertWorkout } from "./store";
import type { SyncOutcome } from "./fitbit-to-suunto";

const offsetString = (minutes: number | undefined) => `${Math.round((minutes ?? 0) * 60)}s`;

/**
 * Si este entreno de Suunto es uno que acabamos de subir desde Fitbit (la subida
 * aún no nos ha devuelto su workoutKey), lo vinculamos por hora de inicio.
 */
async function matchPendingUpload(userId: string, w: SuuntoWorkout): Promise<boolean> {
  const uploading = await db()
    .select({ link: schema.syncLinks, start: schema.workouts.startTime })
    .from(schema.syncLinks)
    .innerJoin(
      schema.workouts,
      and(eq(schema.workouts.source, "google"), eq(schema.workouts.sourceId, schema.syncLinks.sourceId)),
    )
    .where(
      and(
        eq(schema.syncLinks.userId, userId),
        eq(schema.syncLinks.target, "suunto"),
        inArray(schema.syncLinks.status, ["uploading", "done"]),
      ),
    );
  const hit = uploading.find((u) => Math.abs(u.start.getTime() - w.startTime) <= 120_000 && !u.link.targetId);
  if (!hit) return false;
  await upsertLink({ ...hit.link, status: "done", targetId: w.workoutKey, detail: null });
  return true;
}

/** Guarda un entreno de Suunto y lo escribe en Google Health como sesión de ejercicio. */
export async function syncSuuntoWorkout(userId: string, w: SuuntoWorkout): Promise<SyncOutcome> {
  if (!w.workoutKey || !w.startTime || !w.totalTime) return "invalid";
  if ((await isMirror("suunto", w.workoutKey)) || (await matchPendingUpload(userId, w))) return "mirror";

  const start = new Date(w.startTime);
  const end = new Date(w.startTime + w.totalTime * 1000);
  const sport = sportFromSuunto(w.activityId);

  await upsertWorkout({
    userId,
    source: "suunto",
    sourceId: w.workoutKey,
    sport,
    startTime: start,
    endTime: end,
    durationS: Math.round(w.totalTime),
    distanceM: w.totalDistance ?? null,
    avgHr: w.hrdata?.workoutAvgHR ? Math.round(w.hrdata.workoutAvgHR) : null,
    maxHr: w.hrdata?.workoutMaxHR ? Math.round(w.hrdata.workoutMaxHR) : null,
    caloriesKcal: w.energyConsumption ?? null,
  });

  if (!(await connectedProviders(userId)).has("google")) return "no_target";
  const existing = await findLink("suunto", w.workoutKey, "google");
  if (existing && existing.status !== "error") return "already";

  const googleNear = await originalWorkoutsNear(userId, "google", start, end);
  if (isDuplicate({ start, end }, googleNear.map((x) => ({ start: x.startTime, end: x.endTime })))) {
    await upsertLink({ userId, source: "suunto", sourceId: w.workoutKey, target: "google", status: "skipped_duplicate", detail: "Ya existe en Google Health", attempts: 0 });
    return "duplicate";
  }

  const metricsSummary: Record<string, unknown> = {};
  if (w.energyConsumption) metricsSummary.caloriesKcal = w.energyConsumption;
  if (w.totalDistance) metricsSummary.distanceMillimeters = Math.round(w.totalDistance * 1000);
  if (w.stepCount) metricsSummary.steps = String(w.stepCount);
  if (w.hrdata?.workoutAvgHR) metricsSummary.averageHeartRateBeatsPerMinute = String(Math.round(w.hrdata.workoutAvgHR));
  if (w.totalAscent) metricsSummary.elevationGainMillimeters = Math.round(w.totalAscent * 1000);
  if (w.avgSpeed) metricsSummary.averageSpeedMillimetersPerSecond = w.avgSpeed * 1000;

  const attempts = (existing?.attempts ?? 0) + 1;
  try {
    const g = await googleClient(userId);
    const op = await g.create("exercise", {
      dataSource: { recordingMethod: "ACTIVELY_MEASURED", platform: "GOOGLE_WEB_API" },
      exercise: {
        interval: {
          startTime: start.toISOString(),
          startUtcOffset: offsetString(w.timeOffsetInMinutes),
          endTime: end.toISOString(),
          endUtcOffset: offsetString(w.timeOffsetInMinutes),
        },
        exerciseType: sportToGoogle(sport),
        activeDuration: `${Math.round(w.totalTime)}s`,
        metricsSummary,
        notes: `Importado desde Suunto por Unísono [suunto:${w.workoutKey}]`,
      },
    });
    const targetId = dataPointId(op.response?.name) ?? null;
    await upsertLink({
      userId,
      source: "suunto",
      sourceId: w.workoutKey,
      target: "google",
      status: "done",
      targetId,
      pendingRef: op.name ?? null,
      attempts,
    });
    return "uploaded";
  } catch (err) {
    await upsertLink({ userId, source: "suunto", sourceId: w.workoutKey, target: "google", status: "error", detail: String(err).slice(0, 500), attempts });
    throw err;
  }
}
