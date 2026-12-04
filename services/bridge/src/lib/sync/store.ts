import { and, eq, gte, lte, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Metric } from "@/db/schema";

type Source = "google" | "suunto";

export async function upsertWorkout(w: typeof schema.workouts.$inferInsert) {
  await db()
    .insert(schema.workouts)
    .values(w)
    .onConflictDoUpdate({
      target: [schema.workouts.source, schema.workouts.sourceId],
      set: {
        sport: w.sport,
        startTime: w.startTime,
        endTime: w.endTime,
        durationS: w.durationS,
        distanceM: w.distanceM,
        avgHr: w.avgHr,
        maxHr: w.maxHr,
        caloriesKcal: w.caloriesKcal,
      },
    });
}

/** Entrenos originales (no copias) de una fuente que caen cerca de un intervalo. */
export async function originalWorkoutsNear(userId: string, source: Source, start: Date, end: Date) {
  const pad = 6 * 3600_000;
  return db()
    .select()
    .from(schema.workouts)
    .where(
      and(
        eq(schema.workouts.userId, userId),
        eq(schema.workouts.source, source),
        eq(schema.workouts.mirrored, 0),
        gte(schema.workouts.startTime, new Date(start.getTime() - pad)),
        lte(schema.workouts.startTime, new Date(end.getTime() + pad)),
      ),
    );
}

export async function findLink(source: Source, sourceId: string, target: Source) {
  const [row] = await db()
    .select()
    .from(schema.syncLinks)
    .where(
      and(eq(schema.syncLinks.source, source), eq(schema.syncLinks.sourceId, sourceId), eq(schema.syncLinks.target, target)),
    );
  return row ?? null;
}

/** ¿Este id de destino es una copia que creamos nosotros? (regla anti-bucle) */
export async function isMirror(target: Source, targetId: string) {
  const [row] = await db()
    .select({ id: schema.syncLinks.id })
    .from(schema.syncLinks)
    .where(and(eq(schema.syncLinks.target, target), eq(schema.syncLinks.targetId, targetId)));
  return !!row;
}

export async function upsertLink(input: typeof schema.syncLinks.$inferInsert) {
  // Se puede pasar una fila leída de la BD: no reutilizamos su id ni sus fechas.
  const { id: _id, createdAt: _c, updatedAt: _u, ...v } = input;
  await db()
    .insert(schema.syncLinks)
    .values({ ...v, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [schema.syncLinks.source, schema.syncLinks.sourceId, schema.syncLinks.target],
      set: {
        targetId: v.targetId,
        pendingRef: v.pendingRef,
        status: v.status,
        detail: v.detail ?? null,
        attempts: v.attempts,
        updatedAt: new Date(),
      },
    });
}

export async function uploadingLinks(userId?: string) {
  const where = userId
    ? and(eq(schema.syncLinks.status, "uploading"), eq(schema.syncLinks.userId, userId))
    : eq(schema.syncLinks.status, "uploading");
  return db().select().from(schema.syncLinks).where(where);
}

export async function upsertMetric(userId: string, day: string, source: Source, metric: Metric, value: number) {
  if (!Number.isFinite(value)) return;
  await db()
    .insert(schema.dailyMetrics)
    .values({ userId, day, source, metric, value })
    .onConflictDoUpdate({
      target: [schema.dailyMetrics.userId, schema.dailyMetrics.day, schema.dailyMetrics.source, schema.dailyMetrics.metric],
      set: { value, updatedAt: new Date() },
    });
}

export async function connectedProviders(userId: string): Promise<Set<Source>> {
  const rows = await db()
    .select({ provider: schema.connections.provider })
    .from(schema.connections)
    .where(and(eq(schema.connections.userId, userId), inArray(schema.connections.status, ["active", "error"])));
  return new Set(rows.map((r) => r.provider));
}
