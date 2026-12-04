import { and, eq, ne } from "drizzle-orm";
import { after } from "next/server";
import { suuntoEnabled } from "@/env";
import { syncUser } from "@/lib/sync/run";
import { db, schema } from "@/db";
import { safeEqual } from "@/lib/crypto";
import { redirectTo } from "@/lib/guard";
import { exchangeGoogleCode, profileFromIdToken } from "@/lib/google/oauth";
import { GoogleHealthClient } from "@/lib/google/health";
import { createSession, readOauthCookie } from "@/lib/session";
import { saveConnection } from "@/lib/tokens";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const saved = await readOauthCookie("oauth_google");
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code");

  if (url.searchParams.get("error")) return redirectTo("/conectar", { error: "google_cancelado" });
  if (!saved || !code || !safeEqual(saved.state, state)) return redirectTo("/conectar", { error: "google_estado" });

  try {
    const tok = await exchangeGoogleCode(code, saved.verifier);
    if (!tok.id_token) throw new Error("Google no devolvió id_token");
    const profile = profileFromIdToken(tok.id_token);

    const granted = new Set(tok.scope.split(" "));
    const needed = ["googlehealth.activity_and_fitness.readonly", "googlehealth.profile.readonly"];
    if (!needed.every((n) => [...granted].some((g) => g.endsWith(n)))) {
      return redirectTo("/conectar", { error: "google_permisos" });
    }

    const identity = await new GoogleHealthClient(tok.access_token).getIdentity();

    const [user] = await db()
      .insert(schema.users)
      .values({ email: profile.email, name: profile.name })
      .onConflictDoUpdate({ target: schema.users.email, set: { name: profile.name ?? undefined } })
      .returning();

    // Si este healthUserId estaba ligado a otro usuario (cuenta antigua), lo movemos.
    await db()
      .delete(schema.connections)
      .where(
        and(
          eq(schema.connections.provider, "google"),
          eq(schema.connections.externalUserId, identity.healthUserId),
          ne(schema.connections.userId, user.id),
        ),
      );

    await saveConnection({
      userId: user.id,
      provider: "google",
      externalUserId: identity.healthUserId,
      accessToken: tok.access_token,
      refreshToken: tok.refresh_token,
      expiresInS: tok.expires_in,
      scopes: tok.scope,
    });
    await createSession(user.id);
    // Primera lectura de los últimos 14 días en segundo plano.
    after(() => syncUser(user.id, 14).catch((e) => console.error("[sync inicial google]", e)));
    return suuntoEnabled() ? redirectTo("/conectar", { ok: "google" }) : redirectTo("/panel", { ok: "google_solo" });
  } catch (err) {
    console.error("[google callback]", err);
    return redirectTo("/conectar", { error: "google_fallo" });
  }
}
