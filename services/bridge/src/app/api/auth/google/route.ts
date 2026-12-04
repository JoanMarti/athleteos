import { NextResponse } from "next/server";
import { pkceChallenge, randomToken } from "@/lib/crypto";
import { googleAuthUrl } from "@/lib/google/oauth";
import { setOauthCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Inicia el inicio de sesión con Google + permisos de Google Health. */
export async function GET() {
  const state = randomToken(16);
  const verifier = randomToken(48);
  await setOauthCookie("oauth_google", { state, verifier });
  return NextResponse.redirect(googleAuthUrl(state, pkceChallenge(verifier)));
}
