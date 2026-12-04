import { fetchJson, fetchWithRetry, HttpError } from "@/lib/http";

/**
 * Cliente mínimo de la Google Health API v4 (sucesora de la Fitbit Web API).
 * Referencia: https://developers.google.com/health/reference/rest
 */
const BASE = "https://health.googleapis.com/v4";

export interface SessionInterval {
  startTime: string;
  startUtcOffset?: string; // p. ej. "3600s"
  endTime: string;
  endUtcOffset?: string;
}

export interface GExercise {
  interval: SessionInterval;
  exerciseType: string;
  displayName?: string;
  activeDuration?: string; // "1800s"
  metricsSummary?: {
    caloriesKcal?: number;
    distanceMillimeters?: number;
    steps?: string;
    averageHeartRateBeatsPerMinute?: string;
    elevationGainMillimeters?: number;
    averageSpeedMillimetersPerSecond?: number;
  };
  notes?: string;
}

export interface GDataSource {
  recordingMethod?: string;
  platform?: string;
  application?: { packageName?: string; [k: string]: unknown };
  device?: Record<string, unknown>;
}

export interface GDataPoint {
  name?: string; // users/{id}/dataTypes/{type}/dataPoints/{id}
  dataSource?: GDataSource;
  exercise?: GExercise;
  sleep?: {
    interval: SessionInterval;
    type?: string;
    stages?: Array<{ startTime: string; endTime: string; type: "LIGHT" | "DEEP" | "REM" | "AWAKE" | string }>;
    summary?: { minutesAsleep?: string; minutesAwake?: string; minutesInSleepPeriod?: string };
  };
  dailyRestingHeartRate?: { date: GDate | string; beatsPerMinute: string | number };
  dailyHeartRateVariability?: {
    date: GDate | string;
    averageHeartRateVariabilityMilliseconds?: number;
    deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds?: number;
  };
  dailyOxygenSaturation?: { date: GDate | string; [k: string]: unknown };
  weight?: { sampleTime: { physicalTime?: string; [k: string]: unknown } | string; weightGrams: number };
  [k: string]: unknown;
}

export interface GDate {
  year: number;
  month: number;
  day: number;
}

export function dataPointId(name: string | undefined): string | null {
  return name?.split("/").pop() ?? null;
}

/** "2026-12-04" a partir de un google.type.Date o una cadena. */
export function gDateToIso(d: GDate | string): string {
  if (typeof d === "string") return d.slice(0, 10);
  return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}

export class GoogleHealthClient {
  constructor(private accessToken: string) {}

  private headers(extra: Record<string, string> = {}) {
    return { authorization: `Bearer ${this.accessToken}`, ...extra };
  }

  async getIdentity(): Promise<{ healthUserId: string; legacyUserId?: string }> {
    return fetchJson(`${BASE}/users/me/identity`, { headers: this.headers() });
  }

  /** Lista todos los puntos de un tipo con un filtro AIP-160, siguiendo la paginación. */
  async list(dataType: string, filter: string, maxPages = 10): Promise<GDataPoint[]> {
    const out: GDataPoint[] = [];
    let pageToken: string | undefined;
    for (let i = 0; i < maxPages; i++) {
      const p = new URLSearchParams({ filter });
      if (pageToken) p.set("pageToken", pageToken);
      const res = await fetchJson<{ dataPoints?: GDataPoint[]; nextPageToken?: string }>(
        `${BASE}/users/me/dataTypes/${dataType}/dataPoints?${p}`,
        { headers: this.headers() },
      );
      out.push(...(res.dataPoints ?? []));
      pageToken = res.nextPageToken || undefined;
      if (!pageToken) break;
    }
    return out;
  }

  async getDataPoint(dataType: string, id: string): Promise<GDataPoint> {
    return fetchJson(`${BASE}/users/me/dataTypes/${dataType}/dataPoints/${encodeURIComponent(id)}`, {
      headers: this.headers(),
    });
  }

  /** TCX con muestras (FC, GPS...). Devuelve null si el entreno no tiene detalle exportable. */
  async exportExerciseTcx(id: string): Promise<string | null> {
    const url = `${BASE}/users/me/dataTypes/exercise/dataPoints/${encodeURIComponent(id)}:exportExerciseTcx?alt=media&partialData=true`;
    const res = await fetchWithRetry(url, { headers: this.headers() });
    if (res.status === 404 || res.status === 400) return null;
    const text = await res.text();
    if (!res.ok) throw new HttpError(res.status, url, text);
    return text;
  }

  /** Crea un punto de datos. La API devuelve una Operation. */
  async create(dataType: string, dataPoint: GDataPoint): Promise<{ name?: string; done?: boolean; response?: GDataPoint }> {
    return fetchJson(`${BASE}/users/me/dataTypes/${dataType}/dataPoints`, {
      method: "POST",
      headers: this.headers({ "content-type": "application/json" }),
      body: JSON.stringify(dataPoint),
    });
  }
}

/** Duración de Google ("3600s") a segundos. */
export function parseDurationS(d: string | undefined): number | null {
  if (!d) return null;
  const n = Number(d.replace(/s$/, ""));
  return Number.isFinite(n) ? n : null;
}
