import { env } from "@/env";
import { safeEqual } from "@/lib/crypto";
import { processQueue, syncAllUsers } from "@/lib/sync/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Tarea programada (Vercel Cron la llama una vez al día con `Authorization: Bearer CRON_SECRET`).
 * Reintenta la cola de webhooks y hace una pasada de seguridad por todos los usuarios.
 */
export async function GET(req: Request) {
  if (!safeEqual(req.headers.get("authorization") ?? "", `Bearer ${env().CRON_SECRET}`)) {
    return new Response("No autorizado", { status: 401 });
  }
  const queued = await processQueue();
  const users = await syncAllUsers(3);
  return Response.json({ queued, users: Object.keys(users).length });
}
