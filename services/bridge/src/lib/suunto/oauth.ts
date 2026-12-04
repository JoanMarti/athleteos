import { decodeJwt } from "jose";
import { env } from "@/env";
import { fetchJson } from "@/lib/http";

const OAUTH = "https://cloudapi-oauth.suunto.com/oauth";

export function suuntoRedirectUri() {
  return `${env().APP_URL}/api/auth/suunto/callback`;
}

export function suuntoAuthUrl(state: string) {
  const p = new URLSearchParams({
    response_type: "code",
    client_id: env().SUUNTO_CLIENT_ID,
    redirect_uri: suuntoRedirectUri(),
    state,
  });
  return `${OAUTH}/authorize?${p}`;
}

export interface SuuntoTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  user?: string;
}

function basicAuth() {
  const { SUUNTO_CLIENT_ID, SUUNTO_CLIENT_SECRET } = env();
  return `Basic ${Buffer.from(`${SUUNTO_CLIENT_ID}:${SUUNTO_CLIENT_SECRET}`).toString("base64")}`;
}

export async function exchangeSuuntoCode(code: string) {
  return fetchJson<SuuntoTokenResponse>(`${OAUTH}/token`, {
    method: "POST",
    headers: { authorization: basicAuth(), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", redirect_uri: suuntoRedirectUri(), code }),
  });
}

export async function refreshSuuntoToken(refreshToken: string) {
  return fetchJson<SuuntoTokenResponse>(`${OAUTH}/token`, {
    method: "POST",
    headers: { authorization: basicAuth(), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
  });
}

export async function deauthorizeSuunto(accessToken: string) {
  await fetch(`${OAUTH}/deauthorize?client_id=${encodeURIComponent(env().SUUNTO_CLIENT_ID)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  }).catch(() => undefined);
}

/** El token de Suunto es un JWT con el nombre de usuario en el claim `user`. */
export function suuntoUsername(tok: SuuntoTokenResponse): string {
  if (tok.user) return tok.user;
  const claims = decodeJwt(tok.access_token) as { user?: string };
  if (!claims.user) throw new Error("El token de Suunto no incluye el usuario");
  return claims.user;
}
