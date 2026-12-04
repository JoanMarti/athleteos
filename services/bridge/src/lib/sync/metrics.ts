import type { GDataPoint, GoogleHealthClient } from "@/lib/google/health";
import { gDateToIso } from "@/lib/google/health";
import type { SuuntoSleepSample } from "@/lib/suunto/api";
import type { Metric } from "@/db/schema";
import { upsertMetric } from "./store";

type Row = { day: string; metric: Metric; value: number };

/** Día local (YYYY-MM-DD) de un instante UTC con desfase "3600s". */
export function localDay(isoUtc: string, utcOffset?: string): string {
  const offS = utcOffset ? Number(utcOffset.replace(/s$/, "")) || 0 : 0;
  return new Date(new Date(isoUtc).getTime() + offS * 1000).toISOString().slice(0, 10);
}

/** Convierte un punto de sueño de Google en métricas del día en que terminó. */
export function sleepRows(dp: GDataPoint): Row[] {
  const s = dp.sleep;
  if (!s?.interval?.endTime) return [];
  const day = localDay(s.interval.endTime, s.interval.endUtcOffset);
  const byStage: Record<string, number> = {};
  for (const st of s.stages ?? []) {
    const min = (new Date(st.endTime).getTime() - new Date(st.startTime).getTime()) / 60_000;
    if (min > 0) byStage[st.type] = (byStage[st.type] ?? 0) + min;
  }
  const asleep =
    s.summary?.minutesAsleep !== undefined
      ? Number(s.summary.minutesAsleep)
      : (byStage.LIGHT ?? 0) + (byStage.DEEP ?? 0) + (byStage.REM ?? 0);
  const rows: Row[] = [];
  if (asleep > 0) rows.push({ day, metric: "sleep_min", value: asleep });
  if (byStage.DEEP) rows.push({ day, metric: "deep_sleep_min", value: byStage.DEEP });
  if (byStage.REM) rows.push({ day, metric: "rem_sleep_min", value: byStage.REM });
  if (byStage.LIGHT) rows.push({ day, metric: "light_sleep_min", value: byStage.LIGHT });
  const awake = s.summary?.minutesAwake !== undefined ? Number(s.summary.minutesAwake) : byStage.AWAKE;
  if (awake) rows.push({ day, metric: "awake_min", value: awake });
  return rows;
}

/** Suma varias filas del mismo día y métrica (p. ej. sueño nocturno + siesta). */
export function mergeRows(rows: Row[]): Row[] {
  const map = new Map<string, Row>();
  for (const r of rows) {
    const k = `${r.day}|${r.metric}`;
    const prev = map.get(k);
    map.set(k, prev ? { ...r, value: prev.value + r.value } : { ...r });
  }
  return [...map.values()];
}

/** Lee de Google Health sueño, HRV, FC en reposo y peso para un rango de días [from, to]. */
export async function ingestGoogleDaily(userId: string, g: GoogleHealthClient, fromDay: string, toDay: string) {
  const nextDay = new Date(new Date(toDay).getTime() + 86_400_000).toISOString().slice(0, 10);
  const rows: Row[] = [];

  const sleep = await g.list(
    "sleep",
    `sleep.interval.civil_end_time >= "${fromDay}" AND sleep.interval.civil_end_time < "${nextDay}"`,
  );
  rows.push(...mergeRows(sleep.flatMap(sleepRows)));

  const hrv = await g.list("daily-heart-rate-variability", `daily_heart_rate_variability.date >= "${fromDay}"`);
  for (const dp of hrv) {
    const h = dp.dailyHeartRateVariability;
    const v = h?.averageHeartRateVariabilityMilliseconds ?? h?.deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds;
    if (h && v) rows.push({ day: gDateToIso(h.date), metric: "hrv_ms", value: v });
  }

  const rhr = await g.list("daily-resting-heart-rate", `daily_resting_heart_rate.date >= "${fromDay}"`);
  for (const dp of rhr) {
    const r = dp.dailyRestingHeartRate;
    if (r?.beatsPerMinute) rows.push({ day: gDateToIso(r.date), metric: "resting_hr", value: Number(r.beatsPerMinute) });
  }

  try {
    const weight = await g.list("weight", `weight.sample_time.physical_time >= "${fromDay}T00:00:00Z"`);
    for (const dp of weight) {
      const w = dp.weight;
      const t = typeof w?.sampleTime === "string" ? w.sampleTime : w?.sampleTime?.physicalTime;
      if (w?.weightGrams && t) rows.push({ day: t.slice(0, 10), metric: "weight_kg", value: w.weightGrams / 1000 });
    }
  } catch {
    // El peso es opcional: si el filtro no aplica a esta cuenta, seguimos sin él.
  }

  for (const r of rows) if (r.day >= fromDay && r.day <= toDay) await upsertMetric(userId, r.day, "google", r.metric, r.value);
  return rows.length;
}

/**
 * Las duraciones del sueño 24/7 de Suunto llegan en segundos según los ejemplos
 * de API Zone; si un valor es pequeño lo tratamos como horas por seguridad.
 */
export function suuntoDurationToMin(v: number | undefined): number | undefined {
  if (v === undefined || v === null || !Number.isFinite(v) || v <= 0) return undefined;
  if (v <= 24) return v * 60; // horas
  return v / 60; // segundos
}

export function suuntoSleepRows(samples: SuuntoSleepSample[]): Row[] {
  const rows: Row[] = [];
  for (const s of samples) {
    const e = s.entryData ?? {};
    if (e.IsNap) continue;
    const ref = e.BedtimeEnd ?? e.DateTime ?? s.timestamp;
    if (!ref) continue;
    const day = String(ref).slice(0, 10);
    const push = (metric: Metric, v: number | undefined) => v !== undefined && rows.push({ day, metric, value: v });
    push("sleep_min", suuntoDurationToMin(e.Duration));
    push("deep_sleep_min", suuntoDurationToMin(e.DeepSleepDuration));
    push("rem_sleep_min", suuntoDurationToMin(e.REMSleepDuration));
    push("light_sleep_min", suuntoDurationToMin(e.LightSleepDuration));
    if (e.SleepQualityScore) push("sleep_score", e.SleepQualityScore);
    if (e.AvgHRV) push("hrv_ms", e.AvgHRV);
  }
  return mergeRows(rows);
}

export async function ingestSuuntoSleep(userId: string, samples: SuuntoSleepSample[]) {
  const rows = suuntoSleepRows(samples);
  for (const r of rows) await upsertMetric(userId, r.day, "suunto", r.metric, r.value);
  return rows.length;
}
