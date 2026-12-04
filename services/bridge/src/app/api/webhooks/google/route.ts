import { after } from "next/server";
import { db, schema } from "@/db";
import { env } from "@/env";
import { safeEqual, sha256Hex } from "@/lib/crypto";
import { processEvent } from "@/lib/sync/run";

export const dynamic = "force-dynamic";

/**
 * Webhooks de Google Health API. Google envía en `Authorization` el secreto que
 * definiste al crear el subscriber. La verificación inicial espera 201 con el
 * secreto correcto y 401/403 sin él.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const authorized = safeEqual(auth, env().GOOGLE_WEBHOOK_SECRET);
  const raw = await req.text();

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("JSON no válido", { status: authorized ? 400 : 401 });
  }

  if (!Array.isArray(body) && (body as { type?: string })?.type === "verification") {
    return new Response(null, { status: authorized ? 201 : 401 });
  }
  if (!authorized) return new Response("No autorizado", { status: 401 });

  const items = (Array.isArray(body) ? body : [body]) as Array<{ data?: Record<string, unknown> }>;
  const ids: string[] = [];
  for (const item of items) {
    const data = item?.data;
    if (!data?.healthUserId || !data.dataType) continue;
    const [ev] = await db()
      .insert(schema.webhookEvents)
      .values({ provider: "google", dedupeKey: sha256Hex(JSON.stringify(data)), payload: data })
      .onConflictDoNothing()
      .returning({ id: schema.webhookEvents.id });
    if (ev) ids.push(ev.id);
  }

  after(async () => {
    for (const id of ids) await processEvent(id);
  });
  return new Response(null, { status: 204 });
}
