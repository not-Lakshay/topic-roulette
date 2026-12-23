import { ORDER } from "../public/topics.js";
import { addDays } from "../public/sync.js";
import { MODES_INFO, type Ev, type Mode } from "./modes.ts";

export type Lists = Record<Mode, string[]>;
export type Pick = { mode: Mode; item: string; why: string };
/** Days before a skipped or rough topic may come back. */
export const BACK_AFTER = 3;

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const weekday = (date: string) => new Date(date + "T12:00").toLocaleDateString("en-GB", { weekday: "long" });
const when = (date: string, today: string) => {
  const n = daysBetween(date, today);
  return n < 7 ? `on ${weekday(date)}` : n < 14 ? "last week" : `${Math.round(n / 7)} weeks ago`;
};

/** Topics that were skipped, left, or marked rough, and have waited long enough. `events` are newest first. */
export function comingBack(events: Ev[], lists: Lists, today: string) {
  const seen = new Set<string>(), out: { ev: Ev; days: number; ready: boolean }[] = [];
  for (const ev of events) {
    const key = ev.mode + "\n" + ev.item;
    if (seen.has(key) || !ev.date) continue;
    seen.add(key); // only the latest outcome of a topic counts
    const days = daysBetween(ev.date, today);
    if (ev.x?.taken && ev.status === null) continue; // still running, asked about separately
    if (ev.status === null && days < 1) continue; // today's open topic
    if ((ev.status !== "ok" || ev.x?.feel === "rough") && lists[ev.mode]?.includes(ev.item)) out.push({ ev, days, ready: days >= BACK_AFTER });
  }
  return out;
}

function weighted<T>(items: T[], weight: (t: T) => number, rnd: () => number): T {
  const w = items.map(weight);
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  return items[w.findIndex((x) => (r -= x) < 0)] ?? items[items.length - 1];
}

/** Fair, not blind: brings old topics back, leans towards avoided modes, prefers topics never seen, and says why. */
export function pick(o: { events: Ev[]; lists: Lists; used: Record<Mode, Set<string>>; today: string; only?: Mode; not?: { mode: Mode; item: string }; rnd?: () => number }): Pick | null {
  const { events, lists, used, today, only, not, rnd = Math.random } = o;
  const modes = (only ? [only] : (ORDER as Mode[])).filter((m) => lists[m]?.length);
  if (!modes.length) return null;
  const month = events.filter((e) => e.date && daysBetween(e.date, today) <= 30);
  const since = (m: Mode) => { const e = events.find((e) => e.mode === m && e.status === "ok" && e.date); return e ? daysBetween(e.date, today) : null; };
  const count = (m: Mode, s: "ok" | "no") => month.filter((e) => e.mode === m && e.status === s).length;
  const lean = (m: Mode) =>
    (1 + Math.min(since(m) ?? 21, 21) / 3) * (count(m, "no") > count(m, "ok") ? 1.4 : 1) * (m === (not ?? events[0])?.mode ? .25 : 1);

  const back = comingBack(events, lists, today).filter((b) => b.ready && modes.includes(b.ev.mode) && !(not && b.ev.item === not.item));
  if (back.length && rnd() < .5) {
    const { ev } = weighted(back, (b) => lean(b.ev.mode) * Math.min(b.days, 14), rnd), t = when(ev.date, today);
    return { mode: ev.mode, item: ev.item, why: ev.status === "ok" ? `You marked this one rough ${t}. Time for another go.` : ev.status === "no" ? `You skipped this ${t}, so it's back.` : `You got this ${t} and never did it.` };
  }

  const mode = weighted(modes, lean, rnd), name = MODES_INFO[mode].name, all = lists[mode].filter((t) => t !== not?.item);
  const unseen = all.filter((t) => !used[mode].has(t)), pool = unseen.length ? unseen : all.length ? all : lists[mode];
  const item = pool[Math.floor(rnd() * pool.length)], gap = since(mode);
  const top = (ORDER as Mode[]).map((m) => [m, month.filter((e) => e.mode === m && e.status === "ok" && daysBetween(e.date, today) < 7).length] as const).sort((a, b) => b[1] - a[1])[0];
  // with a mode chosen by hand, the reason is about the topic
  const why = !only && gap === null ? `You haven't tried ${name} here yet.`
    : !only && gap! >= 4 ? `You haven't done ${name} for ${gap} days.`
    : !only && top[0] !== mode && top[1] >= 3 ? `${MODES_INFO[top[0]].name} came up ${top[1]} times this week, so this one leans the other way.`
    : unseen.length ? `You've never had this one before.` : `You've been through all of ${name}, so it starts again.`;
  return { mode, item, why };
}

/** Days in a row. One missed day is mended by a full practice the day after, at most once in any 7 days. */
export function run(events: Ev[], today: string) {
  const any = new Set<string>(), full = new Set<string>(), mended: string[] = [];
  for (const e of events) if (e.status === "ok" && e.date) { any.add(e.date); if (e.x?.k !== "tiny") full.add(e.date); }
  const doneToday = any.has(today);
  let day = doneToday ? today : addDays(today, -1), n = 0;
  // yesterday was missed but the day before wasn't: a full practice today would still mend it
  const canMend = !doneToday && !any.has(day) && any.has(addDays(day, -1));
  if (canMend) day = addDays(day, -1);
  for (;;) {
    if (any.has(day)) n++;
    else {
      const last = mended[mended.length - 1] ?? (canMend ? addDays(today, -1) : null);
      if (!full.has(addDays(day, 1)) || !any.has(addDays(day, -1)) || (last && daysBetween(day, last) < 7)) break;
      mended.push(day);
    }
    day = addDays(day, -1);
  }
  return { n, days: any.size, doneToday, canMend, mended };
}

/** How many practice days in a row, up to today, had nothing but the 30-second version. */
export function tinyDays(events: Ev[]) {
  const byDay = new Map<string, boolean>(); // date -> only tiny?
  for (const e of events) if (e.status === "ok" && e.date) byDay.set(e.date, (byDay.get(e.date) ?? true) && e.x?.k === "tiny");
  let n = 0;
  for (const [, tiny] of [...byDay].sort((a, b) => (a[0] < b[0] ? 1 : -1))) { if (!tiny) break; n++; }
  return n;
}
/** After this many tiny days in a row, only a full one is on offer. */
export const TINY_LIMIT = 3;

/** Where today stands. `ask` = something from an earlier day that still needs its result. Every mode can have its own open topic. */
export function todayState(events: Ev[], today: string) {
  const now = events.filter((e) => e.date === today);
  return {
    ask: events.find((e) => e.x?.taken && e.status === null && e.date < today && daysBetween(e.date, today) <= 7) ?? null,
    building: now.filter((e) => e.x?.taken && e.status === null),
    open: now.filter((e) => e.status === null && !e.x?.taken),
    done: now.filter((e) => e.status === "ok"),
    respinUsed: now.some((e) => e.x?.k === "respin"),
  };
}
