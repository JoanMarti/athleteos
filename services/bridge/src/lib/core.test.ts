import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { decrypt, encrypt, verifySuuntoSignature } from "./crypto";
import { isDuplicate, overlapRatio } from "./dedupe";
import { readiness, trainingLoad, trimp } from "./readiness";
import { localDay, mergeRows, sleepRows, suuntoDurationToMin, suuntoSleepRows } from "./sync/metrics";
import { sportFromGoogle, sportFromSuunto, sportToFit, sportToGoogle } from "./sports";
import { SUUNTO_TAG } from "./sync/fitbit-to-suunto";

describe("cifrado de tokens", () => {
  const key = Buffer.alloc(32, 7).toString("base64");
  it("cifra y descifra", () => {
    const c = encrypt("ya29.token-secreto", key);
    expect(c.startsWith("v1.")).toBe(true);
    expect(c).not.toContain("token-secreto");
    expect(decrypt(c, key)).toBe("ya29.token-secreto");
  });
  it("detecta manipulación", () => {
    const c = encrypt("abc", key).split(".");
    c[3] = Buffer.from("xyz").toString("base64url");
    expect(() => decrypt(c.join("."), key)).toThrow();
  });
});

describe("firma de webhooks de Suunto", () => {
  const body = '{"type":"WORKOUT_CREATED","username":"ana"}';
  const sig = createHmac("sha256", "secreto").update(body).digest("hex");
  it("acepta la firma correcta (también en mayúsculas)", () => {
    expect(verifySuuntoSignature(body, sig, "secreto")).toBe(true);
    expect(verifySuuntoSignature(body, sig.toUpperCase(), "secreto")).toBe(true);
  });
  it("rechaza cuerpo alterado, secreto erróneo o sin firma", () => {
    expect(verifySuuntoSignature(body + " ", sig, "secreto")).toBe(false);
    expect(verifySuuntoSignature(body, sig, "otro")).toBe(false);
    expect(verifySuuntoSignature(body, null, "secreto")).toBe(false);
  });
});

describe("duplicados", () => {
  const t = (h1: string, h2: string) => ({ start: new Date(`2026-12-01T${h1}:00Z`), end: new Date(`2026-12-01T${h2}:00Z`) });
  it("mismo entreno con ambos relojes", () => {
    expect(overlapRatio(t("07:00", "08:00"), t("07:02", "07:58"))).toBe(1);
    expect(isDuplicate(t("07:00", "08:00"), [t("07:02", "07:58")])).toBe(true);
  });
  it("entrenos distintos el mismo día", () => {
    expect(isDuplicate(t("07:00", "08:00"), [t("18:00", "19:00")])).toBe(false);
    expect(isDuplicate(t("07:00", "08:00"), [t("07:50", "09:00")])).toBe(false);
  });
});

describe("deportes", () => {
  it("mapea en ambos sentidos", () => {
    expect(sportFromGoogle("RUNNING")).toBe("running");
    expect(sportFromGoogle("ALGO_RARO")).toBe("other");
    expect(sportToGoogle("cycling")).toBe("BIKING");
    expect(sportFromSuunto(1)).toBe("running");
    expect(sportFromSuunto(9999)).toBe("other");
    expect(sportToFit("swimming_pool")).toEqual({ sport: "swimming", subSport: "lapSwimming" });
  });
});

describe("sueño", () => {
  it("convierte un sueño de Google en métricas del día en que termina (hora local)", () => {
    const rows = sleepRows({
      sleep: {
        interval: { startTime: "2026-12-01T21:30:00Z", startUtcOffset: "3600s", endTime: "2026-12-02T05:30:00Z", endUtcOffset: "3600s" },
        stages: [
          { startTime: "2026-12-01T21:30:00Z", endTime: "2026-12-01T23:00:00Z", type: "LIGHT" },
          { startTime: "2026-12-01T23:00:00Z", endTime: "2026-12-02T00:30:00Z", type: "DEEP" },
          { startTime: "2026-12-02T00:30:00Z", endTime: "2026-12-02T02:00:00Z", type: "REM" },
          { startTime: "2026-12-02T02:00:00Z", endTime: "2026-12-02T02:15:00Z", type: "AWAKE" },
        ],
        summary: { minutesAsleep: "455" },
      },
    });
    const get = (m: string) => rows.find((r) => r.metric === m)?.value;
    expect(rows[0].day).toBe("2026-12-02");
    expect(get("sleep_min")).toBe(455);
    expect(get("deep_sleep_min")).toBe(90);
    expect(get("awake_min")).toBe(15);
  });
  it("localDay respeta el desfase", () => {
    expect(localDay("2026-12-01T23:30:00Z", "3600s")).toBe("2026-12-02");
    expect(localDay("2026-12-01T23:30:00Z", "-18000s")).toBe("2026-12-01");
  });
  it("suma noche y siesta del mismo día", () => {
    expect(mergeRows([{ day: "d", metric: "sleep_min", value: 400 }, { day: "d", metric: "sleep_min", value: 30 }])[0].value).toBe(430);
  });
  it("lee el sueño de Suunto y descarta siestas", () => {
    expect(suuntoDurationToMin(27000)).toBe(450);
    expect(suuntoDurationToMin(7.5)).toBe(450);
    const rows = suuntoSleepRows([
      { timestamp: "2026-12-02T06:00:00Z", entryData: { Duration: 27000, DeepSleepDuration: 5400, AvgHRV: 58, BedtimeEnd: "2026-12-02T06:00:00Z" } },
      { timestamp: "2026-12-02T14:00:00Z", entryData: { Duration: 1800, IsNap: true } },
    ]);
    expect(rows.find((r) => r.metric === "sleep_min")?.value).toBe(450);
    expect(rows.find((r) => r.metric === "hrv_ms")?.value).toBe(58);
  });
});

describe("anti-bucle", () => {
  it("reconoce la marca que ponemos en Google", () => {
    expect("Importado desde Suunto por Unísono [suunto:abc123]".match(SUUNTO_TAG)?.[1]).toBe("abc123");
  });
});

describe("preparación", () => {
  const today = new Date("2026-12-04T08:00:00Z");
  const base = Array.from({ length: 10 }, (_, i) => ({
    day: new Date(today.getTime() - (9 - i) * 86_400_000).toISOString().slice(0, 10),
    hrvMs: 60,
    restingHr: 50,
    sleepMin: 450,
  }));

  it("TRIMP crece con la intensidad", () => {
    const easy = trimp({ start: today, durationS: 3600, avgHr: 120 }, 50, 190);
    const hard = trimp({ start: today, durationS: 3600, avgHr: 170 }, 50, 190);
    expect(hard).toBeGreaterThan(easy * 1.5);
  });

  it("buena noche y sin carga = preparación alta", () => {
    const days = [...base.slice(0, -1), { ...base.at(-1)!, hrvMs: 70, restingHr: 48, sleepMin: 480 }];
    const r = readiness(days, [], today)!;
    expect(r.label).toBe("Alta");
    expect(r.components.filter((c) => c.name !== "Carga de entreno").every((c) => c.score !== null)).toBe(true);
  });

  it("HRV baja, FC alta y mucha carga reciente = preparación baja", () => {
    const days = [...base.slice(0, -1), { ...base.at(-1)!, hrvMs: 45, restingHr: 57, sleepMin: 330 }];
    // 4 semanas de base suave y 5 días seguidos muy duros.
    const workouts = [
      ...Array.from({ length: 10 }, (_, i) => ({ start: new Date(today.getTime() - (28 - i * 2) * 86_400_000), durationS: 2400, avgHr: 130 })),
      ...Array.from({ length: 5 }, (_, i) => ({ start: new Date(today.getTime() - i * 86_400_000), durationS: 7200, avgHr: 165 })),
    ];
    const r = readiness(days, workouts, today, 192)!;
    expect(r.label).toBe("Baja");
    expect(trainingLoad(workouts, today, 50, 192).tsb).toBeLessThan(0);
  });

  it("con poco historial no puntúa la carga", () => {
    const r = readiness(base, [{ start: today, durationS: 3600, avgHr: 150 }], today)!;
    expect(r.components.find((c) => c.name === "Carga de entreno")?.score).toBeNull();
  });

  it("sin datos no inventa una puntuación", () => {
    expect(readiness([], [], today)).toBeNull();
  });
});
