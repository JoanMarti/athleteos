import { XMLParser } from "fast-xml-parser";
import type { TrackPoint } from "./activity";

/** Resultado de leer un TCX exportado por Google Health (antes Fitbit). */
export interface ParsedTcx {
  tcxSport?: string;
  start?: Date;
  totalTimeS: number;
  distanceM?: number;
  caloriesKcal?: number;
  avgHr?: number;
  maxHr?: number;
  points: TrackPoint[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  removeNSPrefix: true,
  parseTagValue: true,
  isArray: (name) => ["Activity", "Lap", "Track", "Trackpoint"].includes(name),
});

const num = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

export function parseTcx(xml: string): ParsedTcx {
  const doc = parser.parse(xml);
  const activity = doc?.TrainingCenterDatabase?.Activities?.Activity?.[0];
  if (!activity) return { totalTimeS: 0, points: [] };

  const laps: any[] = activity.Lap ?? [];
  let totalTimeS = 0;
  let distanceM = 0;
  let calories = 0;
  let maxHr: number | undefined;
  let hrWeighted = 0;
  let hrTime = 0;
  const points: TrackPoint[] = [];

  for (const lap of laps) {
    const t = num(lap.TotalTimeSeconds) ?? 0;
    totalTimeS += t;
    distanceM += num(lap.DistanceMeters) ?? 0;
    calories += num(lap.Calories) ?? 0;
    const lapAvg = num(lap.AverageHeartRateBpm?.Value);
    if (lapAvg !== undefined && t > 0) {
      hrWeighted += lapAvg * t;
      hrTime += t;
    }
    const lapMax = num(lap.MaximumHeartRateBpm?.Value);
    if (lapMax !== undefined) maxHr = Math.max(maxHr ?? 0, lapMax);

    for (const track of lap.Track ?? []) {
      for (const tp of track.Trackpoint ?? []) {
        const time = tp.Time ? new Date(tp.Time) : null;
        if (!time || Number.isNaN(time.getTime())) continue;
        points.push({
          time,
          lat: num(tp.Position?.LatitudeDegrees),
          lon: num(tp.Position?.LongitudeDegrees),
          altitudeM: num(tp.AltitudeMeters),
          distanceM: num(tp.DistanceMeters),
          heartRate: num(tp.HeartRateBpm?.Value),
          cadence: num(tp.Cadence) ?? num(tp.Extensions?.TPX?.RunCadence),
          speedMs: num(tp.Extensions?.TPX?.Speed),
        });
      }
    }
  }

  points.sort((a, b) => a.time.getTime() - b.time.getTime());

  // Si las vueltas no traen FC media/máxima, la calculamos con las muestras.
  const hrs = points.map((p) => p.heartRate).filter((h): h is number => h !== undefined && h > 0);
  const avgHr = hrTime > 0 ? Math.round(hrWeighted / hrTime) : hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : undefined;
  if (maxHr === undefined && hrs.length) maxHr = Math.max(...hrs);

  const startAttr = activity.Id ?? laps[0]?.["@StartTime"];
  const start = startAttr ? new Date(startAttr) : points[0]?.time;

  return {
    tcxSport: activity["@Sport"],
    start: start && !Number.isNaN(start.getTime()) ? start : undefined,
    totalTimeS,
    distanceM: distanceM || undefined,
    caloriesKcal: calories || undefined,
    avgHr,
    maxHr,
    points,
  };
}
