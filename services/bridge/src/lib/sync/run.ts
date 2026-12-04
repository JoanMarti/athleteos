import { and, asc, eq, inArray, lt, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { googleClient, suuntoClient, userIdByExternal } from "@/lib/tokens";
import type { SuuntoWorkout } from "@/lib/suunto/api";
import { pollSuuntoUploads, syncGoogleExercise } from "./fitbit-to-suunto";
import { syncSuuntoWorkout } from "./suunto-to-google";
import { ingestGoogleDaily, ingestSuuntoSleep } from "./metrics";
import { connectedProviders } from "./store";

const MAX_ATTEMPTS = 5;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Notificación de Google tal como llega dentro de `data`. */
interface GoogleNotification {
  healthUserId: string;
  operation: "UPSERT" | "DELETE";
  dataType: string;
  intervals?: Array<{
    physicalTimeInterval?: { startTime: string; endTime: string };
    civilIso8601TimeInterval?: { startTime: string; endTime: string };
  }>;
}

interface SuuntoNotification {
  type: string;
  username: string;
  workout?: SuuntoWorkout;
  samples?: unknown[];
}

const DAILY_TYPES = new Set(["sleep", "daily-heart-rate-variability", "daily-resting-heart-rate", "weight"]);

async function handleGoogle(n: GoogleNotification): Promise<"done" | "ignored"> {
  if (n.operation !== "UPSERT") return "ignored";
  const userId = await userIdByExternal("google", n.healthUserId);
  if (!userId) return "ignored";
  const g = await googleClient(userId);

  // Rango de días afectados (hora civil cuando existe: es la recomendada para resúmenes diarios).
  const starts = (n.intervals ?? []).map((i) => i.civilIso8601TimeInterval?.startTime ?? i.physicalTimeInterval?.startTime).filter(Boolean) as string[];
  const ends = (n.intervals ?? []).map((i) => i.civilIso8601TimeInterval?.endTime ?? i.physicalTimeInterval?.endTime).filter(Boolean) as string[];
  const from = starts.length ? starts.sort()[0] : new Date(Date.now() - 86_400_000).toISOString();
  const to = ends.length ? ends.sort().at(-1)! : new Date().toISOString();

  if (n.dataType === "exercise") {
    const civilFrom = new Date(new Date(from).getTime() - 3600_000).toISOString().slice(0, 19);
    const list = await g.list("exercise", `exercise.interval.civil_start_time >= "${civilFrom}"`, 2);
    for (const dp of list) await syncGoogleExercise(userId, dp, g);
    return "done";
  }
  if (DAILY_TYPES.has(n.dataType)) {
    await ingestGoogleDaily(userId, g, from.slice(0, 10), to.slice(0, 10));
    return "done";
  }
  return "ignored";
}

async function handleSuunto(n: SuuntoNotification): Promise<"done" | "ignored"> {
  const userId = await userIdByExternal("suunto", n.username);
  if (!userId) return "ignored";
  switch (n.type) {
    case "WORKOUT_CREATED":
      if (!n.workout) return "ignored";
      await syncSuuntoWorkout(userId, n.workout);
      return "done";
    case "SUUNTO_247_SLEEP_CREATED":
      await ingestSuuntoSleep(userId, (n.samples ?? []) as Parameters<typeof ingestSuuntoSleep>[1]);
      return "done";
    default:
      return "ignored";
  }
}

/** Procesa un evento guardado en la cola. Idempotente: se puede reintentar sin duplicar nada. */
export async function processEvent(eventId: string) {
  const [ev] = await db().select().from(schema.webhookEvents).where(eq(schema.webhookEvents.id, eventId));
  if (!ev || ev.status === "done" || ev.status === "ignored") return;
  try {
    const result =
      ev.provider === "google"
        ? await handleGoogle(ev.payload as GoogleNotification)
        : await handleSuunto(ev.payload as SuuntoNotification);
    await db()
      .update(schema.webhookEvents)
      .set({ status: result, attempts: ev.attempts + 1, error: null, processedAt: new Date() })
      .where(eq(schema.webhookEvents.id, ev.id));
  } catch (err) {
    await db()
      .update(schema.webhookEvents)
      .set({ status: "error", attempts: ev.attempts + 1, error: String(err).slice(0, 1000) })
      .where(eq(schema.webhookEvents.id, ev.id));
  }
}

/** Reintenta eventos pendientes o fallidos (hasta MAX_ATTEMPTS). */
export async function processQueue(limit = 50) {
  const rows = await db()
    .select({ id: schema.webhookEvents.id })
    .from(schema.webhookEvents)
    .where(
      and(
        or(eq(schema.webhookEvents.status, "pending"), eq(schema.webhookEvents.status, "error")),
        lt(schema.webhookEvents.attempts, MAX_ATTEMPTS),
      ),
    )
    .orderBy(asc(schema.webhookEvents.createdAt))
    .limit(limit);
  for (const r of rows) await processEvent(r.id);
  return rows.length;
}

/**
 * Sincronización completa de un usuario (red de seguridad si se pierde algún webhook):
 * entrenos y biomarcadores de los últimos `days` días en ambos sentidos.
 */
export async function syncUser(userId: string, days = 3) {
  const providers = await connectedProviders(userId);
  const since = new Date(Date.now() - days * 86_400_000);
  const summary = { googleExercises: 0, suuntoWorkouts: 0, metrics: 0, errors: [] as string[] };

  if (providers.has("suunto")) {
    try {
      const s = await suuntoClient(userId);
      const workouts = await s.listWorkouts(since.getTime(), Date.now());
      for (const w of workouts) {
        await syncSuuntoWorkout(userId, w);
        summary.suuntoWorkouts++;
      }
      summary.metrics += await ingestSuuntoSleep(userId, await s.sleep(since.getTime(), Date.now()));
      await pollSuuntoUploads(userId);
    } catch (err) {
      summary.errors.push(`Suunto: ${String(err).slice(0, 200)}`);
    }
  }

  if (providers.has("google")) {
    try {
      const g = await googleClient(userId);
      const list = await g.list("exercise", `exercise.interval.civil_start_time >= "${since.toISOString().slice(0, 19)}"`, 4);
      for (const dp of list) {
        await syncGoogleExercise(userId, dp, g);
        summary.googleExercises++;
      }
      summary.metrics += await ingestGoogleDaily(userId, g, isoDay(since), isoDay(new Date()));
    } catch (err) {
      summary.errors.push(`Google: ${String(err).slice(0, 200)}`);
    }
  }

  if (providers.size) {
    await db()
      .update(schema.connections)
      .set({ lastSyncAt: new Date() })
      .where(and(eq(schema.connections.userId, userId), inArray(schema.connections.provider, [...providers])));
  }
  return summary;
}

export async function syncAllUsers(days = 2) {
  const users = await db().selectDistinct({ userId: schema.connections.userId }).from(schema.connections).where(eq(schema.connections.status, "active"));
  const results: Record<string, unknown> = {};
  for (const u of users) results[u.userId] = await syncUser(u.userId, days);
  return results;
}
