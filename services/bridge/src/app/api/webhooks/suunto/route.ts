import { after } from "next/server";
import { db, schema } from "@/db";
import { env, suuntoEnabled } from "@/env";
import { sha256Hex, verifySuuntoSignature } from "@/lib/crypto";
import { processEvent } from "@/lib/sync/run";

export const dynamic = "force-dynamic";

/**
 * Webhooks de Suunto. Hay que responder 2xx en menos de 2 s: solo validamos la
 * firma, guardamos el evento y lo procesamos después de responder.
 */
export async function POST(req: Request) {
  if (!suuntoEnabled()) return new Response("Suunto no configurado", { status: 503 });
  const raw = await req.text();
  if (!verifySuuntoSignature(raw, req.headers.get("x-hmac-sha256-signature"), env().SUUNTO_NOTIFICATION_SECRET)) {
    return new Response("Firma no válida", { status: 401 });
  }

  let payload: { type?: string; username?: string; workout?: { workoutKey?: string } };
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("JSON no válido", { status: 400 });
  }
  if (!payload.type || !payload.username) return new Response(null, { status: 204 });

  const dedupeKey = payload.workout?.workoutKey
    ? `${payload.type}:${payload.workout.workoutKey}`
    : `${payload.type}:${sha256Hex(raw)}`;

  const [ev] = await db()
    .insert(schema.webhookEvents)
    .values({ provider: "suunto", dedupeKey, payload })
    .onConflictDoNothing()
    .returning({ id: schema.webhookEvents.id });

  if (ev) after(() => processEvent(ev.id));
  return new Response(null, { status: 204 });
}
