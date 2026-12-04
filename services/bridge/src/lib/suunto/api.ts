import { env } from "@/env";
import { fetchJson, fetchWithRetry, HttpError } from "@/lib/http";

/**
 * Cliente de Suunto Cloud API (API Zone). Todas las llamadas llevan el token del
 * usuario y la clave de suscripción de la app. Límite en desarrollo: 10/min, 200/semana.
 */
const BASE = "https://cloudapi.suunto.com";

/** Resumen de entreno tal como llega en el webhook WORKOUT_CREATED y en /v3/workouts. */
export interface SuuntoWorkout {
  workoutKey: string;
  activityId: number;
  startTime: number; // epoch ms
  totalTime: number; // segundos
  totalDistance?: number; // metros
  energyConsumption?: number; // kcal
  stepCount?: number;
  totalAscent?: number;
  totalDescent?: number;
  avgSpeed?: number; // m/s
  maxSpeed?: number;
  timeOffsetInMinutes?: number;
  hrdata?: { workoutAvgHR?: number; workoutMaxHR?: number };
}

export interface SuuntoSleepSample {
  timestamp: string;
  entryData: {
    Duration?: number;
    DeepSleepDuration?: number;
    LightSleepDuration?: number;
    REMSleepDuration?: number;
    HRAvg?: number;
    HRMin?: number;
    SleepQualityScore?: number;
    AvgHRV?: number;
    MaxSpo2?: number;
    BedtimeStart?: string;
    BedtimeEnd?: string;
    IsNap?: boolean;
    DateTime?: string;
    [k: string]: unknown;
  };
}

export type UploadStatus = "NEW" | "ACCEPTED" | "PROCESSED" | "ERROR";

export class SuuntoClient {
  constructor(private accessToken: string) {}

  private headers(extra: Record<string, string> = {}) {
    return {
      authorization: `Bearer ${this.accessToken}`,
      "Ocp-Apim-Subscription-Key": env().SUUNTO_SUBSCRIPTION_KEY,
      ...extra,
    };
  }

  async listWorkouts(sinceMs: number, untilMs: number, limit = 50): Promise<SuuntoWorkout[]> {
    const p = new URLSearchParams({ since: String(sinceMs), until: String(untilMs), limit: String(limit), offset: "0" });
    const res = await fetchJson<{ payload?: SuuntoWorkout[] } | SuuntoWorkout[]>(`${BASE}/v3/workouts?${p}`, {
      headers: this.headers(),
    });
    return Array.isArray(res) ? res : (res.payload ?? []);
  }

  /** Sueño 24/7. Máximo 28 días por petición. */
  async sleep(fromMs: number, toMs: number): Promise<SuuntoSleepSample[]> {
    const p = new URLSearchParams({ from: String(fromMs), to: String(toMs) });
    const res = await fetchJson<SuuntoSleepSample[] | { samples?: SuuntoSleepSample[] }>(
      `${BASE}/247samples/sleep?${p}`,
      { headers: this.headers() },
    );
    return Array.isArray(res) ? res : (res.samples ?? []);
  }

  /**
   * Sube un FIT en tres pasos: iniciar -> PUT al almacenamiento -> consultar estado.
   * Devuelve el id de la subida; el workoutKey llega cuando el estado es PROCESSED.
   */
  async uploadFit(fit: Uint8Array, opts: { description?: string; notifyUser?: boolean } = {}): Promise<string> {
    const init = await fetchJson<{ id: string; url: string; method?: string; headers?: Record<string, string> }>(
      `${BASE}/v2/upload`,
      {
        method: "POST",
        headers: this.headers({ "content-type": "application/json" }),
        body: JSON.stringify({
          description: opts.description ?? "",
          comment: "Importado por Unísono desde Fitbit",
          notifyUser: opts.notifyUser ?? true,
          privacy: "DEFAULT",
        }),
      },
    );
    const put = await fetchWithRetry(init.url, {
      method: init.method ?? "PUT",
      headers: { "x-ms-blob-type": "BlockBlob", ...(init.headers ?? {}) },
      body: Buffer.from(fit),
    });
    if (put.status !== 201 && !put.ok) throw new HttpError(put.status, init.url, await put.text());
    return init.id;
  }

  async uploadStatus(uploadId: string): Promise<{ status: UploadStatus; workoutKey?: string; message?: string }> {
    return fetchJson(`${BASE}/v2/upload/${encodeURIComponent(uploadId)}`, { headers: this.headers() });
  }
}
