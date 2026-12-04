import { isConfigured, suuntoEnabled } from "@/env";
import { NextResponse } from "next/server";
import { randomToken } from "@/lib/crypto";
import { redirectTo } from "@/lib/guard";
import { getSessionUserId, setOauthCookie } from "@/lib/session";
import { suuntoAuthUrl } from "@/lib/suunto/oauth";

export const dynamic = "force-dynamic";

/** Conectar Suunto requiere haber entrado antes con Google. */
export async function GET(req: Request) {
  if (!isConfigured() || !suuntoEnabled()) return NextResponse.redirect(new URL("/conectar?error=no_configurado", req.url), 303);
  if (!(await getSessionUserId())) return redirectTo("/conectar", { error: "primero_google" });
  const state = randomToken(16);
  await setOauthCookie("oauth_suunto", { state });
  return NextResponse.redirect(suuntoAuthUrl(state));
}
