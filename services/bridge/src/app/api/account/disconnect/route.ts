import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/env";
import { decrypt } from "@/lib/crypto";
import { redirectTo, sameOrigin } from "@/lib/guard";
import { getSessionUserId } from "@/lib/session";
import { deauthorizeSuunto } from "@/lib/suunto/oauth";
import { getConnection } from "@/lib/tokens";

/** Desconecta Suunto (revoca el acceso en Suunto y borra los tokens). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Origen no permitido", { status: 403 });
  const userId = await getSessionUserId();
  if (!userId) return redirectTo("/conectar");
  const conn = await getConnection(userId, "suunto");
  if (conn) {
    await deauthorizeSuunto(decrypt(conn.accessTokenEnc, env().TOKEN_ENCRYPTION_KEY));
    await db()
      .delete(schema.connections)
      .where(and(eq(schema.connections.userId, userId), eq(schema.connections.provider, "suunto")));
  }
  return redirectTo("/conectar", { ok: "suunto_desconectado" });
}
