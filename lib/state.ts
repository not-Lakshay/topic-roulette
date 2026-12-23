"use client";
/** Everything the pages show, read from the same saved data as the basic look. */
import { useSyncExternalStore } from "react";
import { ORDER } from "@/public/topics.js";
import { bumpDay, readTopics, saveEvent, store, sync, today, uid } from "@/public/sync.js";
import { layOut } from "./draft.ts";
import { GROUNDS, groundFor, type Ev, type Extra, type Mode } from "./modes.ts";
import { run, tinyDays, todayState, type Lists, type Pick } from "./pick.ts";

function build() {
  const lists = {} as Lists, used = {} as Record<Mode, Set<string>>, events: Ev[] = [];
  for (const m of ORDER as Mode[]) {
    lists[m] = readTopics(m).topics;
    used[m] = new Set(store.get("used:" + m, []) as string[]);
    events.push(...(store.get("hist:" + m, []) as Ev[]));
  }
  events.sort((a, b) => b.at - a.at);
  const date = today(), days = run(events, date), rows = events.filter((e) => e.status === "ok").reverse();
  return {
    events, lists, used, date, days, rows, cloth: layOut(rows, days.mended), now: todayState(events, date), tinyDays: tinyDays(events),
    ground: rows.length ? groundFor(rows.length - 1) : GROUNDS[0],
    user: sync.user as { email: string; name: string | null; image: string | null } | null, syncing: sync.busy as boolean, syncFailed: sync.failed as boolean,
  };
}
export type Data = ReturnType<typeof build>;

let data: Data | null = null, started = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
export function changed() { data = null; tell(); }
sync.onData = sync.onStatus = changed;

/** Once per visit: turn old history into rows, then meet the account. */
function start() {
  if (started) return;
  started = true;
  sync.upgrade();
  void sync.init();
  addEventListener("storage", changed); // another tab, maybe the basic look
  document.addEventListener("visibilitychange", () => { if (!document.hidden) changed(); }); // it may be a new day
}
const subscribe = (f: () => void) => { listeners.add(f); start(); return () => void listeners.delete(f); };
const snapshot = () => { if (!started && typeof window !== "undefined") sync.upgrade(); return (data ??= build()); };
/** null while the page is still being drawn on the server. */
export const useData = () => useSyncExternalStore(subscribe, snapshot, () => null);

/* ---- what you can do ---- */
export function addSpin(p: Pick, x: Extra = {}): Ev {
  const now = Date.now(), e: Ev = { id: uid(), mode: p.mode, item: p.item, status: null, date: today(), at: now, u: now, x };
  const list = readTopics(p.mode).topics as string[], used = store.get("used:" + p.mode, []) as string[];
  const left = list.some((t) => t !== p.item && !used.includes(t));
  store.set("used:" + p.mode, left ? [...new Set([...used, p.item])] : [p.item]); // been through the whole list: start again
  store.put("ui:why", { id: e.id, why: p.why });
  saveEvent(e); changed(); return e;
}
export const whyOf = (e: Ev) => { const w = store.get("ui:why", null) as { id: string; why: string } | null; return w?.id === e.id ? w.why : null; };
export function updateSpin(e: Ev, status: Ev["status"], x: Extra = {}): Ev {
  const next: Ev = { ...e, status, x: { ...e.x, ...x }, u: Math.max(Date.now(), e.u + 1) };
  saveEvent(next);
  if (status === "ok") bumpDay(next.mode, next.date || today());
  changed(); return next;
}

/* ---- settings that belong to this device only ---- */
export type Listen = "device" | "online" | "off";
export const prefs = {
  get calm() { return store.get("ui:calm", false) as boolean; },
  get listen() { return store.get("ui:listen", null) as Listen | null; },
  get ai() { return store.get("ui:ai", false) as boolean; },
  get keep() { return store.get("ui:keep", true) as boolean; },
  /** What the spin is for; "" = surprise me. */
  get mode() { return store.get("ui:mode", "speak") as Mode | ""; },
  get cue() { return store.get("ui:cue", null) as string | null; },
  put(k: "calm" | "listen" | "ai" | "cue" | "sound" | "keep" | "mode", v: unknown) { store.put("ui:" + k, v); if (data) data = { ...data }; tell(); }, // the history is the same, so nothing is worked out again
};

/** The row that was just finished, so Today can weave it in front of you. */
export const fresh: { id: string | null } = { id: null };
