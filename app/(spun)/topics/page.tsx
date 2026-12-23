"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { MODES, ORDER, POOL } from "@/public/topics.js";
import { dayNumber, store, streak } from "@/public/sync.js";
import { MODES_INFO, topicOf, type Mode } from "@/lib/modes";
import { BACK_AFTER, comingBack } from "@/lib/pick";
import { changed, useData } from "@/lib/state";

const ROLL = ORDER as Mode[];
export default function Topics() {
  const data = useData(), [m, setM] = useState<Mode>("speak"), [text, setText] = useState(""), [tag, setTag] = useState(""), [gone, setGone] = useState<{ list: string[]; item: string } | null>(null);
  useEffect(() => { const q = new URL(location.href).searchParams.get("m") as Mode; if (ROLL.includes(q)) setM(q); }, []);
  useEffect(() => { document.documentElement.style.setProperty("--dye", MODES_INFO[m].dye); }, [m]);
  if (!data) return null;
  const M = MODES_INFO[m], list = data.lists[m], tags = (MODES[m] as { tags?: string[] }).tags, back = comingBack(data.events, data.lists, data.date).filter((b) => b.ev.mode === m).sort((a, b) => b.days - a.days);
  const did = new Set(data.events.filter((e) => e.mode === m && e.status === "ok").map((e) => e.item)), week = new Set((POOL[m] as string[]).slice(Math.max(0, store.get("got:" + m, 0) - 5), store.get("got:" + m, 0)));
  const returning = new Set(back.map((b) => b.ev.item)), run = streak(m);
  // the same two keys the basic look saves, so both show the same list; `got` keeps removed topics from coming back
  const save = (l: string[]) => { store.set("list:" + m, l); store.set("got:" + m, store.get("got:" + m, 0)); changed(); };
  const add = () => { const t = text.trim() + (tags ? " · " + (tag || tags[0]) : ""); if (!text.trim()) return; if (!list.includes(t)) save([t, ...list]); setText(""); };

  return (
    <div className="page topics">
      <nav className="modes" aria-label="Modes">{ROLL.map((k) => <button key={k} aria-pressed={k === m} style={{ "--c": MODES_INFO[k].dye } as React.CSSProperties} onClick={() => { setM(k); setGone(null); setTag(""); }}>{MODES_INFO[k].name}</button>)}</nav>
      <h1>{M.name}</h1>
      <p className="lead">{M.yarn} {did.size ? `${did.size} of ${list.length} topics done. Day ${dayNumber(m)}${run > 1 ? `, ${run} in a row` : ""}.` : `${list.length} topics, none done yet.`}</p>
      <p className="acts"><Link className="go" href={`/?from=${m}`}>Spin from {M.name}</Link></p>

      {back.length > 0 && <section><h2>Coming back</h2><p className="aside">Skipped or rough topics rest for {BACK_AFTER} days, then return.</p>
        <ul className="rows">{back.slice(0, 12).map((b) => <li key={b.ev.id}><span>{topicOf(m, b.ev.item).text}</span><em>{b.ready ? "Ready" : `In ${BACK_AFTER - b.days} ${BACK_AFTER - b.days === 1 ? "day" : "days"}`}</em></li>)}</ul></section>}

      <section><h2>All topics</h2><p className="aside">Five new ones arrive every week, without repeats.</p>
        <form className="add" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <label className="field"><span>Add your own</span><input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} /></label>
          {tags && <label className="field"><span>Kind</span><select value={tag || tags[0]} onChange={(e) => setTag(e.target.value)}>{tags.map((t) => <option key={t}>{t}</option>)}</select></label>}
          <button className="alt" disabled={!text.trim()}>Add</button>
        </form>
        {gone && <p className="aside" role="status">Removed “{topicOf(m, gone.item).text}”. <button className="alt small" onClick={() => { save(gone.list); setGone(null); }}>Undo</button></p>}
        <ul className="rows">{list.map((t) => { const s = topicOf(m, t); return (
          <li key={t}><span>{s.text}</span><em>{did.has(t) ? "Done" : returning.has(t) ? "Coming back" : week.has(t) ? "New this week" : s.tag ?? ""}</em>
            <button aria-label={`Remove ${s.text}`} onClick={() => { setGone({ list, item: t }); save(list.filter((x) => x !== t)); }}><svg viewBox="0 0 20 20" aria-hidden><path d="M4 4l12 12M16 4L4 16" /></svg></button></li>); })}</ul>
      </section>
    </div>
  );
}
