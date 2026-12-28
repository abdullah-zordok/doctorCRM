import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "./db.js";
import * as schema from "./schema.js";

/** Local and test database. No path means it lives in memory only. */
export async function openLocal(path?: string): Promise<Db> {
  if (path) mkdirSync(dirname(path), { recursive: true });
  const db = drizzle(new PGlite(path), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db as unknown as Db;
}
