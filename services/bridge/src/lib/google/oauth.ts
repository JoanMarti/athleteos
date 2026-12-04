import { decodeJwt } from "jose";
import { env } from "@/env";
import { fetchJson } from "@/lib/http";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";

const H = "https://www.googleapis.com/auth/googlehealth";

/**
 * Scopes mínimos. Todos los de Google Health son "Restricted":
 * para salir de modo prueba hace falta la revisión de seguridad de Google.
 */
export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  `${H}.profile.readonly`, // getIdentity -> healthUserId
  `${H}.activity_and_fitness.readonly`, // entrenos, pasos
  `${H}.activity_and_fitness.writeonly`, // escribir entrenos de Suunto
  `${H}.health_metrics_and_measurements.readonly`, // HRV, FC reposo, SpO2, peso
  `${H}.sleep.readonly`,
  `${H}.location.readonly`, // necesario para exportExerciseTcx (GPS)
];

export function googleRedirectUri() {
  return `${env().APP_URL}/api/auth/google/callback`;
}

export function googleAuthUrl(state: string, codeChallenge: string) {
  const p = new URLSearchParams({
    client_id: env().GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  return `${AUTH_URL}?${p}`;
}

export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  id_token?: string;
}

export async function exchangeGoogleCode(code: string, verifier: string) {
  return fetchJson<GoogleTokenResponse>(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      code_verifier: verifier,
      client_id: env().GOOGLE_CLIENT_ID,
      client_secret: env().GOOGLE_CLIENT_SECRET,
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
}

export async function refreshGoogleToken(refreshToken: string) {
  return fetchJson<GoogleTokenResponse>(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: env().GOOGLE_CLIENT_ID,
      client_secret: env().GOOGLE_CLIENT_SECRET,
      grant_type: "refresh_token",
    }),
  });
}

export async function revokeGoogleToken(token: string) {
  await fetch(REVOKE_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch(() => undefined);
}

/** El id_token llega directamente del endpoint de tokens por TLS, así que basta con decodificarlo. */
export function profileFromIdToken(idToken: string) {
  const claims = decodeJwt(idToken) as { email?: string; name?: string; email_verified?: boolean };
  if (!claims.email || claims.email_verified === false) throw new Error("La cuenta de Google no tiene un email verificado");
  return { email: claims.email.toLowerCase(), name: claims.name ?? null };
}
