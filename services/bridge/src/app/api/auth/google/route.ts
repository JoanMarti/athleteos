import { isConfigured } from "@/env";
import { NextResponse } from "next/server";
import { pkceChallenge, randomToken } from "@/lib/crypto";
import { googleAuthUrl } from "@/lib/google/oauth";
import { setOauthCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Inicia el inicio de sesión con Google + permisos de Google Health. */
export async function GET(req: Request) {
  if (!isConfigured()) return NextResponse.redirect(new URL("/conectar?error=no_configurado", req.url), 303);
  const state = randomToken(16);
  const verifier = randomToken(48);
  await setOauthCookie("oauth_google", { state, verifier });
  return NextResponse.redirect(googleAuthUrl(state, pkceChallenge(verifier)));
}
