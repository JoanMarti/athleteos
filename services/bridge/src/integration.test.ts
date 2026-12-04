/**
 * Prueba de punta a punta contra un PostgreSQL real con las APIs de Google y Suunto simuladas.
 * Se ejecuta solo si existe TEST_DATABASE_URL (p. ej. postgres://postgres@localhost:5433/unisono).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

const DB_URL = process.env.TEST_DATABASE_URL;
const pending: Promise<unknown>[] = [];

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    pending.push(Promise.resolve().then(fn));
  },
}));

Object.assign(process.env, {
  APP_URL: "https://unisono.test",
  DATABASE_URL: DB_URL ?? "postgres://x",
  SESSION_SECRET: "s".repeat(40),
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
  CRON_SECRET: "c".repeat(20),
  GOOGLE_CLIENT_ID: "gid",
  GOOGLE_CLIENT_SECRET: "gsecret",
  GOOGLE_WEBHOOK_SECRET: "Bearer google-hook-secret",
  SUUNTO_CLIENT_ID: "sid",
  SUUNTO_CLIENT_SECRET: "ssecret",
  SUUNTO_SUBSCRIPTION_KEY: "subkey",
  SUUNTO_NOTIFICATION_SECRET: "suunto-hook-secret",
});

type Call = { method: string; url: string; body?: string };
let calls: Call[] = [];
let googleExercises: unknown[] = [];
let uploadStatus = "ACCEPTED";

function mockFetch() {
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? "GET";
    calls.push({ method, url, body: typeof init.body === "string" ? init.body : undefined });
    const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

    if (url.includes("health.googleapis.com") && url.includes("/dataTypes/exercise/dataPoints") && method === "POST")
      return json({ name: "operations/op1", done: true, response: { name: "users/me/dataTypes/exercise/dataPoints/g-mirror-1" } });
    if (url.includes(":exportExerciseTcx")) return new Response("", { status: 404 });
    if (url.includes("/dataTypes/exercise/dataPoints?")) return json({ dataPoints: googleExercises });
    if (url.includes("health.googleapis.com")) return json({ dataPoints: [] });
    if (url === "https://cloudapi.suunto.com/v2/upload" && method === "POST")
      return json({ id: "up-1", url: "https://blob.suunto.test/up-1", method: "PUT", headers: { "x-ms-blob-type": "BlockBlob" } });
    if (url.startsWith("https://blob.suunto.test/")) return new Response(null, { status: 201 });
    if (url.startsWith("https://cloudapi.suunto.com/v2/upload/up-1"))
      return json({ status: uploadStatus, workoutKey: uploadStatus === "PROCESSED" ? "s-from-fitbit" : undefined });
    if (url.includes("cloudapi.suunto.com")) return json({ payload: [] });
    return new Response("no mock", { status: 500 });
  });
}

const sign = (body: string) => createHmac("sha256", "suunto-hook-secret").update(body).digest("hex");
const flush = async () => {
  while (pending.length) await pending.shift();
};

describe.skipIf(!DB_URL)("integración Unísono", () => {
  let userId: string;
  let mod: {
    db: typeof import("@/db");
    suuntoHook: typeof import("@/app/api/webhooks/suunto/route");
    googleHook: typeof import("@/app/api/webhooks/google/route");
    tokens: typeof import("@/lib/tokens");
    f2s: typeof import("@/lib/sync/fitbit-to-suunto");
  };

  beforeAll(async () => {
    mod = {
      db: await import("@/db"),
      suuntoHook: await import("@/app/api/webhooks/suunto/route"),
      googleHook: await import("@/app/api/webhooks/google/route"),
      tokens: await import("@/lib/tokens"),
      f2s: await import("@/lib/sync/fitbit-to-suunto"),
    };
    const d = mod.db.db();
    await d.delete(mod.db.schema.users);
    await d.delete(mod.db.schema.webhookEvents);
    const [u] = await d.insert(mod.db.schema.users).values({ email: "ana@example.com", name: "Ana" }).returning();
    userId = u.id;
    await mod.tokens.saveConnection({ userId, provider: "google", externalUserId: "health-ana", accessToken: "g-at", refreshToken: "g-rt", expiresInS: 3600 });
    await mod.tokens.saveConnection({ userId, provider: "suunto", externalUserId: "ana_suunto", accessToken: "s-at", refreshToken: "s-rt", expiresInS: 3600 });
  });

  beforeEach(() => {
    calls = [];
    mockFetch();
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
  });

  it("los tokens se guardan cifrados", async () => {
    const [c] = await mod.db.db().select().from(mod.db.schema.connections);
    expect(c.accessTokenEnc).not.toContain("-at");
    expect(await mod.tokens.getAccessToken(userId, "suunto")).toBe("s-at");
  });

  it("rechaza webhooks de Suunto sin firma válida", async () => {
    const res = await mod.suuntoHook.POST(new Request("https://x/api/webhooks/suunto", { method: "POST", body: "{}", headers: { "x-hmac-sha256-signature": "00" } }));
    expect(res.status).toBe(401);
  });

  it("Suunto -> Google: un entreno nuevo de Suunto se escribe en Google Health", async () => {
    const body = JSON.stringify({
      type: "WORKOUT_CREATED",
      username: "ana_suunto",
      workout: {
        workoutKey: "s-run-1",
        activityId: 1,
        startTime: Date.parse("2026-12-03T07:00:00Z"),
        totalTime: 3600,
        totalDistance: 10000,
        energyConsumption: 650,
        timeOffsetInMinutes: 60,
        hrdata: { workoutAvgHR: 148, workoutMaxHR: 171 },
      },
    });
    const res = await mod.suuntoHook.POST(new Request("https://x/api/webhooks/suunto", { method: "POST", body, headers: { "x-hmac-sha256-signature": sign(body) } }));
    expect(res.status).toBe(204);
    await flush();

    const create = calls.find((c) => c.method === "POST" && c.url.includes("health.googleapis.com"));
    expect(create).toBeTruthy();
    const dp = JSON.parse(create!.body!);
    expect(dp.exercise.exerciseType).toBe("RUNNING");
    expect(dp.exercise.interval.startUtcOffset).toBe("3600s");
    expect(dp.exercise.metricsSummary.distanceMillimeters).toBe(10_000_000);
    expect(dp.exercise.notes).toContain("[suunto:s-run-1]");

    // Repetir el mismo webhook no duplica nada (cola idempotente).
    calls = [];
    await mod.suuntoHook.POST(new Request("https://x/api/webhooks/suunto", { method: "POST", body, headers: { "x-hmac-sha256-signature": sign(body) } }));
    await flush();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("verificación del subscriber de Google: 201 con secreto, 401 sin él", async () => {
    const ok = await mod.googleHook.POST(new Request("https://x", { method: "POST", body: '{"type":"verification"}', headers: { authorization: "Bearer google-hook-secret" } }));
    const ko = await mod.googleHook.POST(new Request("https://x", { method: "POST", body: '{"type":"verification"}' }));
    expect(ok.status).toBe(201);
    expect(ko.status).toBe(401);
  });

  it("Google -> Suunto: sube el entreno de Fitbit, ignora la copia y el duplicado", async () => {
    googleExercises = [
      // Original de Fitbit (gimnasio por la tarde): debe subirse a Suunto.
      {
        name: "users/health-ana/dataTypes/exercise/dataPoints/g-gym-1",
        exercise: {
          interval: { startTime: "2026-12-03T17:00:00Z", startUtcOffset: "3600s", endTime: "2026-12-03T17:45:00Z", endUtcOffset: "3600s" },
          exerciseType: "WEIGHTLIFTING",
          displayName: "Pesas",
          metricsSummary: { caloriesKcal: 280, averageHeartRateBeatsPerMinute: "112" },
        },
      },
      // La copia que escribimos desde Suunto: no debe volver a Suunto.
      {
        name: "users/health-ana/dataTypes/exercise/dataPoints/g-mirror-1",
        exercise: {
          interval: { startTime: "2026-12-03T07:00:00Z", endTime: "2026-12-03T08:00:00Z" },
          exerciseType: "RUNNING",
          notes: "Importado desde Suunto por Unísono [suunto:s-run-1]",
        },
      },
      // La misma carrera grabada también con el Fitbit: duplicado.
      {
        name: "users/health-ana/dataTypes/exercise/dataPoints/g-run-dup",
        exercise: {
          interval: { startTime: "2026-12-03T07:01:00Z", endTime: "2026-12-03T07:59:00Z" },
          exerciseType: "RUNNING",
        },
      },
    ];
    const body = JSON.stringify([
      {
        data: {
          version: "1",
          healthUserId: "health-ana",
          operation: "UPSERT",
          dataType: "exercise",
          intervals: [{ civilIso8601TimeInterval: { startTime: "2026-12-03T08:00:00", endTime: "2026-12-03T18:45:00" } }],
        },
      },
    ]);
    const res = await mod.googleHook.POST(new Request("https://x", { method: "POST", body, headers: { authorization: "Bearer google-hook-secret" } }));
    expect(res.status).toBe(204);
    await flush();

    const inits = calls.filter((c) => c.url === "https://cloudapi.suunto.com/v2/upload");
    expect(inits).toHaveLength(1);
    expect(calls.some((c) => c.url.startsWith("https://blob.suunto.test/") && c.method === "PUT")).toBe(true);

    const links = await mod.db.db().select().from(mod.db.schema.syncLinks);
    const by = (id: string) => links.find((l) => l.sourceId === id);
    expect(by("g-gym-1")?.status).toBe("uploading");
    expect(by("g-run-dup")?.status).toBe("skipped_duplicate");
    expect(by("g-mirror-1")).toBeUndefined();
  });

  it("el webhook de Suunto de nuestra propia subida no rebota a Google", async () => {
    const body = JSON.stringify({
      type: "WORKOUT_CREATED",
      username: "ana_suunto",
      workout: { workoutKey: "s-from-fitbit", activityId: 20, startTime: Date.parse("2026-12-03T17:00:00Z"), totalTime: 2700 },
    });
    await mod.suuntoHook.POST(new Request("https://x/api/webhooks/suunto", { method: "POST", body, headers: { "x-hmac-sha256-signature": sign(body) } }));
    await flush();
    expect(calls.some((c) => c.method === "POST" && c.url.includes("health.googleapis.com"))).toBe(false);

    const links = await mod.db.db().select().from(mod.db.schema.syncLinks);
    expect(links.find((l) => l.sourceId === "g-gym-1")).toMatchObject({ status: "done", targetId: "s-from-fitbit" });
  });

  it("consulta de subidas pendientes marca PROCESSED como hecho", async () => {
    // Nueva subida pendiente sin webhook todavía.
    googleExercises = [
      {
        name: "users/health-ana/dataTypes/exercise/dataPoints/g-walk-1",
        exercise: { interval: { startTime: "2026-12-02T12:00:00Z", endTime: "2026-12-02T12:40:00Z" }, exerciseType: "WALKING" },
      },
    ];
    await mod.f2s.syncGoogleExercise(userId, googleExercises[0] as never);
    uploadStatus = "PROCESSED";
    await mod.f2s.pollSuuntoUploads(userId);
    const links = await mod.db.db().select().from(mod.db.schema.syncLinks);
    expect(links.find((l) => l.sourceId === "g-walk-1")).toMatchObject({ status: "done", targetId: "s-from-fitbit" });
  });
});
