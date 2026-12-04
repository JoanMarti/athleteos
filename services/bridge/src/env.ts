import { z } from "zod";

/**
 * Variables de entorno validadas de forma perezosa: la app compila sin ellas
 * y solo falla (con un mensaje claro) cuando una ruta las necesita de verdad.
 */
const schema = z.object({
  APP_URL: z.string().url(),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET debe tener al menos 32 caracteres"),
  TOKEN_ENCRYPTION_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(16),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_WEBHOOK_SECRET: z.string().min(8),
  // Suunto es opcional mientras no llegue el acceso a API Zone: sin estas claves,
  // Unísono funciona solo con Google y el paso de Suunto aparece como "próximamente".
  SUUNTO_CLIENT_ID: z.string().default(""),
  SUUNTO_CLIENT_SECRET: z.string().default(""),
  SUUNTO_SUBSCRIPTION_KEY: z.string().default(""),
  SUUNTO_NOTIFICATION_SECRET: z.string().default(""),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  // La integración de Neon en Vercel crea POSTGRES_URL / DATABASE_URL; aceptamos cualquiera.
  const parsed = schema.safeParse({ ...process.env, DATABASE_URL: process.env.DATABASE_URL || process.env.POSTGRES_URL });
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Configuración incompleta. Revisa .env (${missing})`);
  }
  cached = { ...parsed.data, APP_URL: parsed.data.APP_URL.replace(/\/$/, "") };
  return cached;
}

/** ¿Están todas las variables? Sirve para mostrar un aviso en vez de un error 500. */
export function isConfigured(): boolean {
  try {
    env();
    return true;
  } catch {
    return false;
  }
}

/** ¿Hay credenciales de Suunto API Zone? */
export function suuntoEnabled(): boolean {
  try {
    const e = env();
    return !!(e.SUUNTO_CLIENT_ID && e.SUUNTO_CLIENT_SECRET && e.SUUNTO_SUBSCRIPTION_KEY && e.SUUNTO_NOTIFICATION_SECRET);
  } catch {
    return false;
  }
}

/** Para pruebas: permite reiniciar la caché tras cambiar process.env. */
export function resetEnvCache() {
  cached = null;
}
