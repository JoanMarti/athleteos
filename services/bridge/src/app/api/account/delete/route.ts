import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/env";
import { decrypt } from "@/lib/crypto";
import { redirectTo, sameOrigin } from "@/lib/guard";
import { revokeGoogleToken } from "@/lib/google/oauth";
import { destroySession, getSessionUserId } from "@/lib/session";
import { deauthorizeSuunto } from "@/lib/suunto/oauth";

/**
 * Borrado de cuenta (RGPD art. 17): revoca los permisos en Google y Suunto y elimina
 * todos los datos del usuario (las tablas dependientes se borran en cascada).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Origen no permitido", { status: 403 });
  const userId = await getSessionUserId();
  if (!userId) return redirectTo("/");

  const key = env().TOKEN_ENCRYPTION_KEY;
  const conns = await db().select().from(schema.connections).where(eq(schema.connections.userId, userId));
  for (const c of conns) {
    const token = decrypt(c.refreshTokenEnc ?? c.accessTokenEnc, key);
    if (c.provider === "google") await revokeGoogleToken(token);
    else await deauthorizeSuunto(decrypt(c.accessTokenEnc, key));
  }
  await db().delete(schema.users).where(eq(schema.users.id, userId));
  await destroySession();
  return redirectTo("/", { ok: "cuenta_borrada" });
}
