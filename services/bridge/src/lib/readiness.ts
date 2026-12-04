/**
 * Puntuación de preparación diaria (0-100), orientativa y no médica.
 * Combina la recuperación (HRV, FC en reposo, sueño) con la carga de
 * entrenamiento (TRIMP de Banister -> ATL/CTL/TSB).
 */

export interface DayMetrics {
  day: string; // YYYY-MM-DD
  hrvMs?: number;
  restingHr?: number;
  sleepMin?: number;
}

export interface WorkoutLoadInput {
  start: Date;
  durationS: number;
  avgHr?: number | null;
}

export interface ReadinessResult {
  score: number;
  label: "Alta" | "Normal" | "Baja";
  components: { name: string; score: number | null; detail: string }[];
  load: { atl: number; ctl: number; tsb: number };
}

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** TRIMP de Banister con FC de reserva. Sin FC usamos una intensidad moderada por defecto. */
export function trimp(w: WorkoutLoadInput, restHr: number, maxHr: number): number {
  const minutes = w.durationS / 60;
  const hrr = w.avgHr ? clamp((w.avgHr - restHr) / Math.max(1, maxHr - restHr), 0, 1) : 0.5;
  return minutes * hrr * 0.64 * Math.exp(1.92 * hrr);
}

/** Medias exponenciales de carga: ATL 7 días, CTL 42 días, TSB = CTL - ATL. */
export function trainingLoad(workouts: WorkoutLoadInput[], today: Date, restHr: number, maxHr: number) {
  const dayKey = (d: Date) => d.toISOString().slice(0, 10);
  const perDay = new Map<string, number>();
  for (const w of workouts) perDay.set(dayKey(w.start), (perDay.get(dayKey(w.start)) ?? 0) + trimp(w, restHr, maxHr));

  let atl = 0;
  let ctl = 0;
  const kA = 1 - Math.exp(-1 / 7);
  const kC = 1 - Math.exp(-1 / 42);
  for (let i = 89; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000);
    const load = perDay.get(dayKey(d)) ?? 0;
    atl += (load - atl) * kA;
    ctl += (load - ctl) * kC;
  }
  return { atl: Math.round(atl * 10) / 10, ctl: Math.round(ctl * 10) / 10, tsb: Math.round((ctl - atl) * 10) / 10 };
}

export function readiness(
  days: DayMetrics[], // ordenados del más antiguo al más reciente; el último es "hoy"
  workouts: WorkoutLoadInput[],
  today: Date,
  maxHrObserved?: number,
): ReadinessResult | null {
  if (!days.length) return null;
  const todayM = days[days.length - 1];
  const history = days.slice(-29, -1);

  const restBase = history.map((d) => d.restingHr).filter((v): v is number => !!v);
  const restHr = restBase.length ? mean(restBase) : (todayM.restingHr ?? 60);
  const maxHr = maxHrObserved && maxHrObserved > restHr + 40 ? maxHrObserved : 190;

  const components: ReadinessResult["components"] = [];
  const weighted: { w: number; s: number }[] = [];

  // HRV: comparada con la media de los 7 días previos (±20 % recorre toda la escala).
  const hrvBase = history.slice(-7).map((d) => d.hrvMs).filter((v): v is number => !!v);
  if (todayM.hrvMs && hrvBase.length >= 3) {
    const ratio = todayM.hrvMs / mean(hrvBase);
    const s = clamp(50 + (ratio - 1) * 250);
    components.push({ name: "HRV", score: Math.round(s), detail: `${Math.round(todayM.hrvMs)} ms vs ${Math.round(mean(hrvBase))} ms de media` });
    weighted.push({ w: 0.35, s });
  } else components.push({ name: "HRV", score: null, detail: "Faltan datos (3+ días)" });

  // FC en reposo: por encima de la media resta (5 ppm = -25 puntos).
  if (todayM.restingHr && restBase.length >= 3) {
    const diff = todayM.restingHr - mean(restBase);
    const s = clamp(70 - diff * 5);
    components.push({ name: "FC en reposo", score: Math.round(s), detail: `${Math.round(todayM.restingHr)} ppm (${diff >= 0 ? "+" : ""}${diff.toFixed(1)})` });
    weighted.push({ w: 0.15, s });
  } else components.push({ name: "FC en reposo", score: null, detail: "Faltan datos" });

  // Sueño: 8 h = 100; 5 h o menos = 0.
  if (todayM.sleepMin) {
    const s = clamp(((todayM.sleepMin - 300) / 180) * 100);
    const h = Math.floor(todayM.sleepMin / 60);
    components.push({ name: "Sueño", score: Math.round(s), detail: `${h} h ${Math.round(todayM.sleepMin - h * 60)} min` });
    weighted.push({ w: 0.25, s });
  } else components.push({ name: "Sueño", score: null, detail: "Sin registro de anoche" });

  // Carga: TSB entre -30 (muy cargado) y +15 (fresco). Con menos de 3 semanas de
  // historial la CTL aún no es fiable y penalizaría a cualquier usuario nuevo.
  const load = trainingLoad(workouts, today, restHr, maxHr);
  const oldest = Math.min(...workouts.map((w) => w.start.getTime()));
  const historyDays = workouts.length ? (today.getTime() - oldest) / 86_400_000 : 0;
  if (historyDays >= 21) {
    const loadScore = clamp(((load.tsb + 30) / 45) * 100);
    components.push({ name: "Carga de entreno", score: Math.round(loadScore), detail: `Forma (TSB) ${load.tsb}` });
    weighted.push({ w: 0.25, s: loadScore });
  } else {
    components.push({ name: "Carga de entreno", score: null, detail: "Necesita 3 semanas de entrenos" });
  }

  if (!weighted.length) return null;
  const totalW = weighted.reduce((a, b) => a + b.w, 0);
  const score = Math.round(weighted.reduce((a, b) => a + b.w * b.s, 0) / totalW);
  return { score, label: score >= 70 ? "Alta" : score >= 45 ? "Normal" : "Baja", components, load };
}
