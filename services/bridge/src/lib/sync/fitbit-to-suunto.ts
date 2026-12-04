import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { dataPointId, parseDurationS, type GDataPoint, type GoogleHealthClient } from "@/lib/google/health";
import { sportFromGoogle } from "@/lib/sports";
import { parseTcx } from "@/lib/fit/tcx";
import { encodeActivityFit } from "@/lib/fit/encode";
import type { ActivityData } from "@/lib/fit/activity";
import { isDuplicate } from "@/lib/dedupe";
import { googleClient, suuntoClient } from "@/lib/tokens";
import { connectedProviders, findLink, isMirror, originalWorkoutsNear, upsertLink, upsertWorkout } from "./store";

/** Marca que ponemos en las notas de los entrenos que escribimos en Google (anti-bucle). */
export const SUUNTO_TAG = /\[suunto:([^\]]+)\]/;

export type SyncOutcome = "uploaded" | "mirror" | "duplicate" | "already" | "no_target" | "invalid";

/** Lee un entreno de Google Health (Fitbit/Pixel Watch), lo guarda y lo sube a Suunto como FIT. */
export async function syncGoogleExercise(userId: string, dp: GDataPoint, gClient?: GoogleHealthClient): Promise<SyncOutcome> {
  const id = dataPointId(dp.name);
  const ex = dp.exercise;
  if (!id || !ex?.interval?.startTime || !ex.interval.endTime) return "invalid";

  // 1. ¿Es una copia de un entreno de Suunto que escribimos nosotros?
  const tagged = ex.notes?.match(SUUNTO_TAG)?.[1];
  if (tagged || (await isMirror("google", id))) {
    if (tagged) {
      await upsertLink({ userId, source: "suunto", sourceId: tagged, target: "google", targetId: id, status: "done", attempts: 1 });
    }
    return "mirror";
  }

  const start = new Date(ex.interval.startTime);
  const end = new Date(ex.interval.endTime);
  const elapsedS = Math.max(1, Math.round((end.getTime() - start.getTime()) / 1000));
  const m = ex.metricsSummary ?? {};
  const sport = sportFromGoogle(ex.exerciseType);

  await upsertWorkout({
    userId,
    source: "google",
    sourceId: id,
    sport,
    startTime: start,
    endTime: end,
    durationS: parseDurationS(ex.activeDuration) ?? elapsedS,
    distanceM: m.distanceMillimeters !== undefined ? m.distanceMillimeters / 1000 : null,
    avgHr: m.averageHeartRateBeatsPerMinute ? Number(m.averageHeartRateBeatsPerMinute) : null,
    caloriesKcal: m.caloriesKcal ?? null,
  });

  if (!(await connectedProviders(userId)).has("suunto")) return "no_target";

  const existing = await findLink("google", id, "suunto");
  if (existing && existing.status !== "error") return "already";

  // 2. ¿El mismo entreno ya está en Suunto (llevaba los dos relojes)?
  const suuntoNear = await originalWorkoutsNear(userId, "suunto", start, end);
  if (isDuplicate({ start, end }, suuntoNear.map((w) => ({ start: w.startTime, end: w.endTime })))) {
    await upsertLink({ userId, source: "google", sourceId: id, target: "suunto", status: "skipped_duplicate", detail: "Ya existe en Suunto", attempts: 0 });
    return "duplicate";
  }

  // 3. Detalle (FC, GPS...) desde el TCX; si no hay, FIT de solo resumen.
  const g = gClient ?? (await googleClient(userId));
  let tcx: ReturnType<typeof parseTcx> | null = null;
  try {
    const xml = await g.exportExerciseTcx(id);
    if (xml) tcx = parseTcx(xml);
  } catch {
    tcx = null;
  }

  const activity: ActivityData = {
    sport,
    start,
    elapsedS,
    timerS: parseDurationS(ex.activeDuration) ?? undefined,
    distanceM: m.distanceMillimeters !== undefined ? m.distanceMillimeters / 1000 : tcx?.distanceM,
    caloriesKcal: m.caloriesKcal ?? tcx?.caloriesKcal,
    avgHr: m.averageHeartRateBeatsPerMinute ? Number(m.averageHeartRateBeatsPerMinute) : tcx?.avgHr,
    maxHr: tcx?.maxHr,
    ascentM: m.elevationGainMillimeters !== undefined ? m.elevationGainMillimeters / 1000 : undefined,
    points: tcx?.points.filter((p) => p.time >= start && p.time <= end) ?? [],
  };

  const attempts = (existing?.attempts ?? 0) + 1;
  try {
    const fit = encodeActivityFit(activity);
    const s = await suuntoClient(userId);
    const uploadId = await s.uploadFit(fit, { description: ex.displayName ?? "Entreno de Fitbit" });
    await upsertLink({ userId, source: "google", sourceId: id, target: "suunto", status: "uploading", pendingRef: uploadId, attempts });
    return "uploaded";
  } catch (err) {
    await upsertLink({ userId, source: "google", sourceId: id, target: "suunto", status: "error", detail: String(err).slice(0, 500), attempts });
    throw err;
  }
}

/** Consulta las subidas a Suunto en curso y guarda el workoutKey cuando ya están procesadas. */
export async function pollSuuntoUploads(userId: string) {
  const pending = await db()
    .select()
    .from(schema.syncLinks)
    .where(and(eq(schema.syncLinks.userId, userId), eq(schema.syncLinks.target, "suunto"), eq(schema.syncLinks.status, "uploading")));
  if (!pending.length) return;
  const s = await suuntoClient(userId);
  for (const link of pending) {
    if (!link.pendingRef) continue;
    const st = await s.uploadStatus(link.pendingRef);
    if (st.status === "PROCESSED") {
      await upsertLink({ ...link, status: "done", targetId: st.workoutKey ?? link.targetId, detail: null });
    } else if (st.status === "ERROR") {
      await upsertLink({ ...link, status: "error", detail: st.message ?? "Suunto rechazó el archivo" });
    }
  }
}
