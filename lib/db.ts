import { neon } from "@neondatabase/serverless";
import { cleanState, legacyEvents, mergeState, type SpinEvent, type State } from "./merge";

const MAX_STATE = 200_000;
export class TooLargeError extends Error {}

function sql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

let ready: Promise<void> | null = null;
function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      const q = sql();
      await q`CREATE TABLE IF NOT EXISTS roulette_users (
        email TEXT PRIMARY KEY,
        name TEXT,
        state JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await q`ALTER TABLE roulette_users
        ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS events_migrated BOOLEAN NOT NULL DEFAULT false`;
      await q`CREATE TABLE IF NOT EXISTS roulette_events (
        email TEXT NOT NULL,
        id TEXT NOT NULL,
        mode TEXT NOT NULL,
        item TEXT NOT NULL,
        status TEXT,
        date TEXT NOT NULL,
        at_ms BIGINT NOT NULL,
        updated_ms BIGINT NOT NULL,
        PRIMARY KEY (email, id)
      )`;
      await q`ALTER TABLE roulette_events ADD COLUMN IF NOT EXISTS extra JSONB`;
    })();
    // Don't keep a failed attempt: the next request should try again.
    ready.catch(() => { ready = null; });
  }
  return ready;
}

async function upsertEvents(email: string, events: SpinEvent[]) {
  if (!events.length) return;
  await sql()`INSERT INTO roulette_events (email, id, mode, item, status, date, at_ms, updated_ms, extra)
    SELECT ${email}, e.id, e.mode, e.item, e.status, e.date, e.at, e.u, e.x
    FROM jsonb_to_recordset(${JSON.stringify(events)}::jsonb)
      AS e(id TEXT, mode TEXT, item TEXT, status TEXT, date TEXT, at BIGINT, u BIGINT, x JSONB)
    ON CONFLICT (email, id) DO UPDATE SET status = EXCLUDED.status, updated_ms = EXCLUDED.updated_ms,
      extra = COALESCE(EXCLUDED.extra, roulette_events.extra)
    WHERE EXCLUDED.updated_ms > roulette_events.updated_ms`;
}

/** Read the user's row, copying old-style history into roulette_events the first time.
    The old hist:* data stays in `state` as a backup. */
async function readUser(email: string): Promise<{ state: State; version: number } | null> {
  await ensureSchema();
  const rows = await sql()`SELECT state, version, events_migrated FROM roulette_users WHERE email = ${email}`;
  if (!rows.length) return null;
  const state = rows[0].state as State;
  if (!rows[0].events_migrated) {
    await upsertEvents(email, legacyEvents(state));
    await sql()`UPDATE roulette_users SET events_migrated = true WHERE email = ${email}`;
  }
  return { state, version: rows[0].version as number };
}

export async function loadUser(email: string) {
  const user = await readUser(email);
  const rows = await sql()`SELECT id, mode, item, status, date, at_ms, updated_ms, extra FROM roulette_events
    WHERE email = ${email} ORDER BY at_ms DESC LIMIT 5000`;
  const events = rows.map((r) => ({
    id: r.id, mode: r.mode, item: r.item, status: r.status, date: r.date, at: Number(r.at_ms), u: Number(r.updated_ms),
    ...(r.extra ? { x: r.extra } : {}),
  })) as SpinEvent[];
  return { exists: !!user, state: cleanState(user?.state), events };
}

/** Merge only what changed. `version` makes a save that raced with another device retry instead of overwriting it. */
export async function saveUser(email: string, name: string | null, patch: State, events: SpinEvent[]) {
  for (let attempt = 0; ; attempt++) {
    const user = await readUser(email);
    const next = mergeState(user?.state ?? {}, patch);
    if (JSON.stringify(cleanState(next)).length > MAX_STATE) throw new TooLargeError();
    const json = JSON.stringify(next);
    const saved = user
      ? await sql()`UPDATE roulette_users SET state = ${json}::jsonb, name = COALESCE(${name}::text, name), version = version + 1, updated_at = now()
          WHERE email = ${email} AND version = ${user.version} RETURNING version`
      : await sql()`INSERT INTO roulette_users (email, name, state, events_migrated) VALUES (${email}, ${name}, ${json}::jsonb, true)
          ON CONFLICT (email) DO NOTHING RETURNING version`;
    if (saved.length) break;
    if (attempt >= 4) throw new Error("save kept colliding with another device");
  }
  await upsertEvents(email, events);
}
