import { app } from "../server/app.js";
import { type Db, useDb } from "../server/db.js";
import { openLocal } from "../server/local-db.js";

/** A fresh, real Postgres in memory for each test file. */
export async function freshDb(): Promise<Db> {
  const db = await openLocal();
  useDb(db);
  return db;
}

/** A browser stand-in: keeps its cookie and reads the JSON. */
export function browser() {
  let cookie = "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
    const response = await app.request(`http://localhost/api${path}`, {
      method,
      headers: { "content-type": "application/json", "x-rifq": "1", ...(cookie ? { cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const set = response.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0] ?? "";
    return { status: response.status, body: await response.json() };
  }
  return {
    get: (path: string) => call("GET", path),
    post: (path: string, body: unknown = {}, headers?: Record<string, string>) => call("POST", path, body, headers),
    put: (path: string, body: unknown) => call("PUT", path, body),
    patch: (path: string, body: unknown) => call("PATCH", path, body),
    delete: (path: string) => call("DELETE", path),
    get cookie() {
      return cookie;
    },
    set cookie(value: string) {
      cookie = value;
    }
  };
}

export async function demo(role: "doctor" | "reception" = "doctor") {
  const b = browser();
  const r = await b.post("/demo", { role });
  if (r.status !== 200) throw new Error(`demo failed: ${r.status} ${JSON.stringify(r.body)}`);
  return b;
}

export const PERSON = { nameAr: "سارة أحمد التجربة", phone: "0555123456", gender: "f", birthDate: "1990-05-01", isCitizen: true } as const;

/** The next free time in the coming days. */
export async function freeSlot(b: ReturnType<typeof browser>, skip = 0): Promise<string> {
  const { addDays, dayOf } = await import("../shared/time.js");
  for (let i = 1; i < 6; i++) {
    const { body } = await b.get(`/slots?day=${addDays(dayOf(new Date()), i)}`);
    const open = (body as { startsAt: string; taken: boolean }[]).filter((s) => !s.taken);
    if (open[skip]) return open[skip].startsAt;
  }
  throw new Error("no free slot");
}
