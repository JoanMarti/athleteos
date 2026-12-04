import { and, eq } from "drizzle-orm";
import { env } from "@/env";
import { db, schema } from "@/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { refreshGoogleToken } from "@/lib/google/oauth";
import { refreshSuuntoToken } from "@/lib/suunto/oauth";
import { GoogleHealthClient } from "@/lib/google/health";
import { SuuntoClient } from "@/lib/suunto/api";

type Provider = "google" | "suunto";

export async function saveConnection(input: {
  userId: string;
  provider: Provider;
  externalUserId: string;
  accessToken: string;
  refreshToken?: string | null;
  expiresInS: number;
  scopes?: string | null;
}) {
  const key = env().TOKEN_ENCRYPTION_KEY;
  const values = {
    userId: input.userId,
    provider: input.provider,
    externalUserId: input.externalUserId,
    accessTokenEnc: encrypt(input.accessToken, key),
    refreshTokenEnc: input.refreshToken ? encrypt(input.refreshToken, key) : null,
    expiresAt: new Date(Date.now() + input.expiresInS * 1000),
    scopes: input.scopes ?? null,
    status: "active" as const,
    lastError: null,
    updatedAt: new Date(),
  };
  await db()
    .insert(schema.connections)
    .values(values)
    .onConflictDoUpdate({
      target: [schema.connections.userId, schema.connections.provider],
      set: {
        ...values,
        // Google solo devuelve refresh_token la primera vez: no machacar uno existente con null.
        refreshTokenEnc: values.refreshTokenEnc ?? undefined,
      },
    });
}

export async function getConnection(userId: string, provider: Provider) {
  const [row] = await db()
    .select()
    .from(schema.connections)
    .where(and(eq(schema.connections.userId, userId), eq(schema.connections.provider, provider)));
  return row ?? null;
}

/** Token de acceso válido; lo renueva si caduca en menos de 5 minutos. */
export async function getAccessToken(userId: string, provider: Provider): Promise<string> {
  const conn = await getConnection(userId, provider);
  if (!conn || conn.status === "revoked") throw new Error(`Cuenta ${provider} no conectada`);
  const key = env().TOKEN_ENCRYPTION_KEY;
  if (conn.expiresAt.getTime() - Date.now() > 5 * 60_000) return decrypt(conn.accessTokenEnc, key);
  if (!conn.refreshTokenEnc) throw new Error(`La conexión ${provider} ha caducado: vuelve a conectarla`);

  try {
    const refresh = decrypt(conn.refreshTokenEnc, key);
    const tok = provider === "google" ? await refreshGoogleToken(refresh) : await refreshSuuntoToken(refresh);
    await db()
      .update(schema.connections)
      .set({
        accessTokenEnc: encrypt(tok.access_token, key),
        refreshTokenEnc: tok.refresh_token ? encrypt(tok.refresh_token, key) : conn.refreshTokenEnc,
        expiresAt: new Date(Date.now() + tok.expires_in * 1000),
        status: "active",
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(schema.connections.id, conn.id));
    return tok.access_token;
  } catch (err) {
    await db()
      .update(schema.connections)
      .set({ status: "error", lastError: String(err).slice(0, 500), updatedAt: new Date() })
      .where(eq(schema.connections.id, conn.id));
    throw err;
  }
}

export async function googleClient(userId: string) {
  return new GoogleHealthClient(await getAccessToken(userId, "google"));
}

export async function suuntoClient(userId: string) {
  return new SuuntoClient(await getAccessToken(userId, "suunto"));
}

export async function userIdByExternal(provider: Provider, externalUserId: string): Promise<string | null> {
  const [row] = await db()
    .select({ userId: schema.connections.userId })
    .from(schema.connections)
    .where(and(eq(schema.connections.provider, provider), eq(schema.connections.externalUserId, externalUserId)));
  return row?.userId ?? null;
}
