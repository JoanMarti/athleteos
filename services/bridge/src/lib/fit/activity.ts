import type { Sport } from "@/lib/sports";

/** Modelo intermedio de un entreno, independiente de TCX/FIT/APIs. */
export interface TrackPoint {
  time: Date;
  lat?: number; // grados
  lon?: number; // grados
  altitudeM?: number;
  distanceM?: number; // acumulada
  heartRate?: number;
  cadence?: number;
  speedMs?: number;
}

export interface ActivityData {
  sport: Sport;
  start: Date;
  elapsedS: number;
  timerS?: number;
  distanceM?: number;
  caloriesKcal?: number;
  avgHr?: number;
  maxHr?: number;
  ascentM?: number;
  points: TrackPoint[];
}
