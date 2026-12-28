import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { env } from "./env.js";
import * as schema from "./schema.js";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let current: Promise<Db> | null = null;

/**
 * Postgres in production. Without DATABASE_URL, a real Postgres engine running
 * inside Node (PGlite) keeps local work and tests on the same SQL.
 */
export function getDb(): Promise<Db> {
  current ??= open();
  return current;
}

async function open(): Promise<Db> {
  if (env.databaseUrl) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    // Pooled connections do not keep prepared statements.
    const client = postgres(env.databaseUrl, { prepare: false, max: 5, idle_timeout: 20, connect_timeout: 15 });
    return drizzle(client, { schema }) as unknown as Db;
  }
  if (env.isVercel) throw new Error("DATABASE_URL is not set");
  const { openLocal } = await import("./local-db.js");
  return openLocal(".data/pg");
}

export function useDb(db: Db) {
  current = Promise.resolve(db);
}
