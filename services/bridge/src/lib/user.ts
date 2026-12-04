import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSessionUserId } from "@/lib/session";

/** Usuario de la sesión con sus conexiones, o null. */
export async function currentUser() {
  const id = await getSessionUserId();
  if (!id) return null;
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, id));
  if (!user) return null;
  const conns = await db().select().from(schema.connections).where(eq(schema.connections.userId, id));
  return {
    ...user,
    google: conns.find((c) => c.provider === "google") ?? null,
    suunto: conns.find((c) => c.provider === "suunto") ?? null,
  };
}
