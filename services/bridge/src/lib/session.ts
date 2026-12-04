import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { env } from "@/env";

const COOKIE = "unisono_session";
const MAX_AGE_S = 60 * 60 * 24 * 30;

function key() {
  return new TextEncoder().encode(env().SESSION_SECRET);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(key());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: env().APP_URL.startsWith("https://"),
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_S,
  });
}

/** Devuelve el id de usuario de la sesión, o null si no hay sesión válida. */
export async function getSessionUserId(): Promise<string | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

/** Cookie corta para el flujo OAuth (state + PKCE), firmada para que no se pueda alterar. */
export async function setOauthCookie(name: string, value: Record<string, string>) {
  const token = await new SignJWT(value)
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("10m")
    .sign(key());
  const jar = await cookies();
  jar.set(name, token, {
    httpOnly: true,
    secure: env().APP_URL.startsWith("https://"),
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 600,
  });
}

export async function readOauthCookie(name: string): Promise<Record<string, string> | null> {
  const jar = await cookies();
  const token = jar.get(name)?.value;
  jar.delete({ name, path: "/api/auth" });
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload as Record<string, string>;
  } catch {
    return null;
  }
}
