import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/env";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __unisonoDb?: DB };

/** Conexión única por proceso (sobrevive al hot reload en desarrollo). */
export function db(): DB {
  if (!globalForDb.__unisonoDb) {
    const client = postgres(env().DATABASE_URL, { max: 5, prepare: false });
    globalForDb.__unisonoDb = drizzle(client, { schema });
  }
  return globalForDb.__unisonoDb;
}

export { schema };
