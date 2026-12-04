import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Metric } from "@/db/schema";
import { readiness, type DayMetrics } from "@/lib/readiness";

const dayIso = (d: Date) => d.toISOString().slice(0, 10);

/** Para cada métrica, qué fuente manda si hay datos de las dos (Fitbit se lleva por la noche). */
const PREFERRED: Partial<Record<Metric, "google" | "suunto">> = {
  hrv_ms: "google",
  resting_hr: "google",
  sleep_min: "google",
  deep_sleep_min: "google",
  rem_sleep_min: "google",
};

export interface DaySeries {
  day: string;
  values: Partial<Record<Metric, { value: number; source: "google" | "suunto" }>>;
}

export async function panelData(userId: string, today = new Date()) {
  const from30 = dayIso(new Date(today.getTime() - 29 * 86_400_000));
  const rows = await db()
    .select()
    .from(schema.dailyMetrics)
    .where(and(eq(schema.dailyMetrics.userId, userId), gte(schema.dailyMetrics.day, from30)));

  const byDay = new Map<string, DaySeries>();
  for (let i = 29; i >= 0; i--) {
    const d = dayIso(new Date(today.getTime() - i * 86_400_000));
    byDay.set(d, { day: d, values: {} });
  }
  for (const r of rows) {
    const s = byDay.get(r.day);
    if (!s) continue;
    const cur = s.values[r.metric];
    const pref = PREFERRED[r.metric];
    if (!cur || (pref && r.source === pref && cur.source !== pref)) s.values[r.metric] = { value: r.value, source: r.source };
  }
  const days = [...byDay.values()];

  const workouts = await db()
    .select()
    .from(schema.workouts)
    .where(
      and(
        eq(schema.workouts.userId, userId),
        eq(schema.workouts.mirrored, 0),
        gte(schema.workouts.startTime, new Date(today.getTime() - 90 * 86_400_000)),
      ),
    )
    .orderBy(desc(schema.workouts.startTime));

  // Estado de la copia de cada entreno a la otra plataforma.
  const ids = workouts.slice(0, 15).map((w) => w.sourceId);
  const links = ids.length
    ? await db().select().from(schema.syncLinks).where(and(eq(schema.syncLinks.userId, userId), inArray(schema.syncLinks.sourceId, ids)))
    : [];
  const linkFor = (source: string, sourceId: string) => links.find((l) => l.source === source && l.sourceId === sourceId) ?? null;

  const dm: DayMetrics[] = days.map((d) => ({
    day: d.day,
    hrvMs: d.values.hrv_ms?.value,
    restingHr: d.values.resting_hr?.value,
    sleepMin: d.values.sleep_min?.value,
  }));
  const maxHr = Math.max(0, ...workouts.map((w) => w.maxHr ?? 0)) || undefined;
  const ready = readiness(
    dm,
    workouts.map((w) => ({ start: w.startTime, durationS: w.durationS, avgHr: w.avgHr })),
    today,
    maxHr,
  );

  return {
    days,
    readiness: ready,
    recent: workouts.slice(0, 15).map((w) => ({ ...w, link: linkFor(w.source, w.sourceId) })),
  };
}
