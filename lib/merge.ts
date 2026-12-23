/** Pure sync rules, kept apart from the database so they are easy to test. */
export type State = Record<string, unknown>;
export type Status = "ok" | "no" | null;
/** One spin. `at` = when it happened, `u` = when it last changed (both ms).
    `x` = what the new look adds: scores, proof, the pattern of the row. Never a recording or a transcript. */
export type SpinEvent = { id: string; mode: string; item: string; status: Status; date: string; at: number; u: number; x?: Record<string, unknown> };
/** `last` = last day with a Done, `set` = when the day number was last typed in by hand. */
export type Day = { n: number; last: string | null; streak: number; set?: number };

export const MAX_EVENTS_PER_SAVE = 200;
const MAX_EXTRA = 2000;
const STATE_KEY = /^(list|used|day|got):[a-z]+$/;

export function cleanState(input: unknown): State {
  const out: State = {};
  if (input && typeof input === "object" && !Array.isArray(input))
    for (const [k, v] of Object.entries(input)) if (STATE_KEY.test(k)) out[k] = v;
  return out;
}

export function cleanEvents(input: unknown): SpinEvent[] {
  if (!Array.isArray(input)) return [];
  const byId = new Map<string, SpinEvent>();
  for (const e of input) {
    if (!e || typeof e.id !== "string" || !e.id || e.id.length > 600 || typeof e.item !== "string") continue;
    if (typeof e.mode !== "string" || !/^[a-z]{1,30}$/.test(e.mode)) continue;
    byId.set(e.id, {
      id: e.id, mode: e.mode, item: e.item.slice(0, 500),
      status: e.status === "ok" || e.status === "no" ? e.status : null,
      date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : "",
      at: Number.isSafeInteger(e.at) ? e.at : 0, u: Number.isSafeInteger(e.u) ? e.u : 0,
      ...(e.x && typeof e.x === "object" && !Array.isArray(e.x) && JSON.stringify(e.x).length <= MAX_EXTRA ? { x: e.x } : {}),
    });
  }
  return [...byId.values()];
}

/** History used to live inside the state as hist:<mode>. The browser builds the same ids, so nothing is imported twice. */
export function legacyEvents(state: State): SpinEvent[] {
  const out: unknown[] = [];
  for (const [key, val] of Object.entries(state)) {
    if (!key.startsWith("hist:") || !Array.isArray(val)) continue;
    const mode = key.slice(5);
    val.forEach((h, i) => {
      if (h && typeof h.t === "string")
        out.push({ id: `old:${mode}:${h.t.slice(0, 500)}`, mode, item: h.t, status: h.s, date: h.d, at: (Date.parse(h.d) || 0) + val.length - i, u: 0 });
    });
  }
  return cleanEvents(out);
}

const asDay = (v: unknown): Day | null => {
  const d = v as Day | null;
  return d && typeof d === "object" && Number.isFinite(d.n) ? { ...d, last: d.last || null, streak: d.streak || 0 } : null;
};
const nextDate = (d: string) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);

/** Combine day counters from two devices without losing progress from either. */
export function mergeDay(savedRaw: unknown, incomingRaw: unknown): Day | null {
  const saved = asDay(savedRaw), incoming = asDay(incomingRaw);
  if (!saved || !incoming) return incoming ?? saved;
  const a = saved.last ?? "", b = incoming.last ?? "";
  const newer = b >= a ? incoming : saved;
  let n = Math.max(saved.n, incoming.n), streak = newer.streak;
  if (a === b) streak = Math.max(saved.streak, incoming.streak);
  else if (a && b > a) {
    n = Math.max(incoming.n, saved.n + 1);
    if (nextDate(a) === b) streak = Math.max(streak, saved.streak + 1);
  }
  const s = saved.set ?? 0, i = incoming.set ?? 0;
  if (i > s) n = incoming.n; // typed by hand on this device, so it wins
  return { n, last: newer.last, streak, set: Math.max(s, i) };
}

export function mergeState(saved: State, patch: State): State {
  const out = { ...saved };
  for (const [k, v] of Object.entries(patch)) out[k] = k.startsWith("day:") ? mergeDay(saved[k], v) : v;
  return out;
}
