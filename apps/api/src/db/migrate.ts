import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL required");
const conn = postgres(url, { max: 1 });
await migrate(drizzle(conn), {
  migrationsFolder:
    process.env.MIGRATIONS_DIR ?? new URL("../../drizzle", import.meta.url).pathname,
});
await conn.end();
console.log("migrations applied");
