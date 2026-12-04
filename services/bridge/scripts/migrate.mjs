// Aplica las migraciones de drizzle/ antes del build si hay base de datos configurada.
// Sin DATABASE_URL (p. ej. un build de prueba) no hace nada y el build sigue.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.log("[migrate] Sin DATABASE_URL: se omiten las migraciones.");
  process.exit(0);
}

const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  console.log("[migrate] Migraciones aplicadas.");
} finally {
  await client.end();
}
