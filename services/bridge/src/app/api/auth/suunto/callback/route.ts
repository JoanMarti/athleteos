import { and, eq, ne } from "drizzle-orm";
import { after } from "next/server";
import { db, schema } from "@/db";
import { safeEqual } from "@/lib/crypto";
import { redirectTo } from "@/lib/guard";
import { getSessionUserId, readOauthCookie } from "@/lib/session";
import { exchangeSuuntoCode, suuntoUsername } from "@/lib/suunto/oauth";
import { saveConnection } from "@/lib/tokens";
import { syncUser } from "@/lib/sync/run";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return redirectTo("/conectar", { error: "primero_google" });

  const url = new URL(req.url);
  const saved = await readOauthCookie("oauth_suunto");
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error")) return redirectTo("/conectar", { error: "suunto_cancelado" });
  if (!saved || !code || !safeEqual(saved.state, url.searchParams.get("state") ?? "")) {
    return redirectTo("/conectar", { error: "suunto_estado" });
  }

  try {
    const tok = await exchangeSuuntoCode(code);
    const username = suuntoUsername(tok);
    // Una cuenta Suunto solo puede estar ligada a un usuario de Unísono.
    await db()
      .delete(schema.connections)
      .where(and(eq(schema.connections.provider, "suunto"), eq(schema.connections.externalUserId, username), ne(schema.connections.userId, userId)));
    await saveConnection({
      userId,
      provider: "suunto",
      externalUserId: username,
      accessToken: tok.access_token,
      refreshToken: tok.refresh_token,
      expiresInS: tok.expires_in,
    });
    // Primera sincronización (últimos 14 días) en segundo plano.
    after(() => syncUser(userId, 14).catch((e) => console.error("[sync inicial]", e)));
    return redirectTo("/panel", { ok: "suunto" });
  } catch (err) {
    console.error("[suunto callback]", err);
    return redirectTo("/conectar", { error: "suunto_fallo" });
  }
}
