import { NextResponse } from "next/server";
import { env } from "@/env";

/** Protección CSRF para formularios POST: el Origin debe ser nuestra propia web. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  return !!origin && origin === new URL(env().APP_URL).origin;
}

export function redirectTo(path: string, params?: Record<string, string>) {
  const url = new URL(path, env().APP_URL);
  for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
  return NextResponse.redirect(url, { status: 303 });
}
