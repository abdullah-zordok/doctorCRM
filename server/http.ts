import type { Context } from "hono";
import type { z } from "zod";
import { fieldErrors } from "../shared/schemas.js";
import type { Db } from "./db.js";
import type { clinics, users } from "./schema.js";

export type User = typeof users.$inferSelect;
export type Clinic = typeof clinics.$inferSelect;

/** Who is asking, and which clinic they may touch. Every service takes this. */
export type Actor = { db: Db; user: User; clinic: Clinic };
export type AppEnv = { Variables: { db: Db; actor: Actor } };

/** An expected failure. The screen turns the code into a sentence in the user's language. */
export class Problem extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 503,
    readonly code: string,
    readonly data?: unknown
  ) {
    super(code);
  }
}

export async function readBody<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  const json: unknown = await c.req.json().catch(() => {
    throw new Problem(400, "bad_json");
  });
  const result = schema.safeParse(json);
  if (!result.success) throw new Problem(422, "invalid", fieldErrors(result.error));
  return result.data;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function idParam(c: Context, name = "id"): string {
  const value = c.req.param(name) ?? "";
  if (!UUID.test(value)) throw new Problem(404, "not_found");
  return value;
}

export function pgCode(error: unknown): string | null {
  for (let e = error as { code?: unknown; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code)) return e.code;
  }
  return null;
}
export const isDuplicate = (error: unknown) => pgCode(error) === "23505";

export const iso = (date: Date | null) => (date ? date.toISOString() : null);
