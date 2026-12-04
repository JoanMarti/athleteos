import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { redirectTo, sameOrigin } from "@/lib/guard";
import { getSessionUserId } from "@/lib/session";
import { syncUser } from "@/lib/sync/run";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Botón "Sincronizar ahora" del panel (máximo una vez cada 5 minutos). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Origen no permitido", { status: 403 });
  const userId = await getSessionUserId();
  if (!userId) return redirectTo("/conectar");

  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, userId));
  if (user?.lastManualSyncAt && Date.now() - user.lastManualSyncAt.getTime() < 5 * 60_000) {
    return redirectTo("/panel", { aviso: "espera" });
  }
  await db().update(schema.users).set({ lastManualSyncAt: new Date() }).where(eq(schema.users.id, userId));
  const result = await syncUser(userId, 7);
  return redirectTo("/panel", result.errors.length ? { aviso: "parcial" } : { ok: "sync" });
}
