import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { Db } from "./db.js";
import { type AppEnv, Problem } from "./http.js";
import { clinics, sessions, users } from "./schema.js";

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const COOKIE = "rifq_session";
const SESSION_DAYS = 7;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await scrypt(password, salt, 32)).toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt = "", hash = ""] = stored.split(".");
  const expected = Buffer.from(hash, "base64url");
  const actual = await scrypt(password, Buffer.from(salt, "base64url"), 32);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(c: Context, db: Db, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400
  });
}

export async function endSession(c: Context, db: Db) {
  const token = getCookie(c, COOKIE);
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  deleteCookie(c, COOKIE, { path: "/" });
}

/**
 * Hands the current session to another person (the demo's two roles). The session itself stays,
 * so a request already on its way when the role changes is not answered with "signed out".
 */
export async function switchSession(c: Context, db: Db, userId: string) {
  const token = getCookie(c, COOKIE);
  if (token) await db.update(sessions).set({ userId }).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function findActor(c: Context, db: Db) {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const now = new Date();
  const [row] = await db
    .select({ user: users, clinic: clinics })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(clinics, eq(clinics.id, users.clinicId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now), eq(users.isActive, true)))
    .limit(1);
  if (!row || (row.clinic.expiresAt && row.clinic.expiresAt <= now)) return null;
  return { db, user: row.user, clinic: row.clinic };
}

export const signedIn = createMiddleware<AppEnv>(async (c, next) => {
  const actor = await findActor(c, c.get("db"));
  if (!actor) throw new Problem(401, "signed_out");
  c.set("actor", actor);
  await next();
});

export const doctorOnly = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get("actor").user.role !== "doctor") throw new Problem(403, "doctor_only");
  await next();
});

/** A short, irreversible stand-in for the caller's address, used only for limits. */
export function callerKey(c: Context): string {
  const ip = c.req.header("x-real-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return createHash("sha256").update(ip).digest("hex").slice(0, 16);
}
