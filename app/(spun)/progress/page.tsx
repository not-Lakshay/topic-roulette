"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MODES_INFO, topicOf, type Ev } from "@/lib/modes";
import { daysBetween } from "@/lib/pick";
import { recs, type Rec } from "@/lib/recs";
import { useData } from "@/lib/state";
import { niceDate } from "../cloth/dates";
import { Player } from "../player";

type Talk = { e: Ev; ago: number };
type Measure = { name: string; get: (e: Ev) => number | boolean | undefined; unit: string; good?: [number, number]; scale?: [number, number]; zone?: string; say: { better: string; worse: string; same: string } };
const MEASURES: Measure[] = [
  { name: "Clear point", get: (e) => e.x?.point, unit: "of talks", say: { better: "Your point comes through more often.", worse: "Your point got lost more often.", same: "About as clear as before." } },
  { name: "Proper ending", get: (e) => e.x?.end, unit: "of talks", say: { better: "You finish on purpose more often.", worse: "More talks just stopped.", same: "You end about as well as before." } },
  { name: "Filler words", get: (e) => e.x?.fillers, unit: "a minute", good: [0, 2.5], scale: [0, 10], zone: "Shaded: hardly noticeable", say: { better: "Fewer fillers than last month.", worse: "More fillers than last month.", same: "About the same as last month." } },
  { name: "Pace", get: (e) => e.x?.wpm, unit: "words a minute", good: [110, 160], scale: [70, 220], zone: "Shaded: easy to follow", say: { better: "Closer to a comfortable pace.", worse: "Further from a comfortable pace.", same: "Steady." } },
];
const NEED = 3;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

function compare(m: Measure, now: Talk[], before: Talk[]) {
  const nums = (t: Talk[]) => t.map(({ e }) => m.get(e)).filter((v) => v !== undefined).map(Number);
  const a = nums(now), b = nums(before); if (!a.length) return null;
  const n = mean(a), p = b.length ? mean(b) : null, yes = !m.good;
  const off = (v: number) => (yes ? 1 - v : Math.max(m.good![0] - v, v - m.good![1], 0) / (m.name === "Pace" ? 20 : 1.4)); // how far from good
  const d = p === null ? 0 : off(p) - off(n), verdict = p === null ? null : d > .1 ? "better" as const : d < -.1 ? "worse" as const : "same" as const;
  const show = (v: number) => (yes ? `${Math.round(v * 100)}%` : m.name === "Pace" ? String(Math.round(v)) : v.toFixed(1));
  return { now: show(n), before: p === null ? null : show(p), verdict };
}

export default function Progress() {
  const data = useData(), [all, setAll] = useState<Rec[] | null>(null);
  useEffect(() => { recs.all().then(setAll, () => setAll([])); }, []);
  const talks = useMemo<Talk[]>(() => (data?.events ?? []).filter((e) => e.status === "ok" && e.x?.point !== undefined && e.date).map((e) => ({ e, ago: daysBetween(e.date, data!.date) })), [data]);
  if (!data) return null;
  const now = talks.filter((t) => t.ago < 7), before = talks.filter((t) => t.ago >= 7 && t.ago < 37), rows = MEASURES.map((m) => ({ m, c: compare(m, now, before) }));
  const up = rows.filter((r) => r.c?.verdict === "better").length, down = rows.filter((r) => r.c?.verdict === "worse").length, ready = now.length > 0 && before.length > 0;
  const first = all?.[0], last = all && all.length > 1 ? all[all.length - 1] : undefined;

  return (
    <div className="page">
      <h1>{!talks.length ? "Nothing to compare yet" : !ready ? "Your starting point" : up > down ? "You're getting better" : up < down ? "A harder week" : "Holding steady"}</h1>
      <p className="lead">{!talks.length ? "Finish a Speak or Interview topic with listening on, and this page starts measuring."
        : !now.length ? "No talks this week. One today and you can compare it with last month."
        : !ready ? `${now.length} ${now.length === 1 ? "talk" : "talks"} this week. Once there are older ones, I'll put them side by side.`
        : `${now.length} ${now.length === 1 ? "talk" : "talks"} this week against ${before.length} in the month before.${now.length < NEED ? " That's few, so read it loosely." : ""}`}</p>
      {!data.now.done.length && <p className="acts"><Link className="go" href={talks.length ? "/" : "/?from=speak"}>{talks.length ? "Do today's topic" : "Spin a Speak topic"}</Link></p>}

      {talks.length > 0 && <section className="measures">{rows.map(({ m, c }) => c && (
        <article key={m.name}>
          <div><h2>{m.name}</h2><p>{c.verdict ? m.say[c.verdict] : "First week of numbers."}</p></div>
          <p className="now"><strong>{c.now}</strong> {m.unit}{c.before && <span>was {c.before}</span>}</p>
          <Strip m={m} talks={talks.filter((t) => t.ago < 37)} />
        </article>))}</section>}
      {talks.length > 0 && <details><summary>Show the numbers as a table</summary><div className="scroll"><table><thead><tr><th>Date</th><th>Topic</th>{MEASURES.map((m) => <th key={m.name}>{m.name}</th>)}</tr></thead><tbody>
        {talks.slice(0, 60).map(({ e }) => <tr key={e.id}><td>{niceDate(e.date)}</td><td>{topicOf(e.mode, e.item).text}</td>{MEASURES.map((m) => { const v = m.get(e); return <td key={m.name}>{v === undefined ? "–" : typeof v === "boolean" ? (v ? "Yes" : "No") : v}</td>; })}</tr>)}</tbody></table></div></details>}

      <section className="hear">
        <h2>{last ? "Hear the difference" : "Your voice, then and now"}</h2>
        {!all ? null : !first ? <p className="lead">No recordings on this device yet. Your next talk is kept here, and only here.</p> : (
          <div className="pair"><Side title="Your first" rec={first} />{last ? <Side title="Your latest" rec={last} /> : <p className="lead empty">Your latest one will sit here after the next talk.</p>}</div>)}
      </section>
    </div>
  );
}
function Side({ title, rec }: { title: string; rec: Rec }) {
  return <article><p className="aside">{title}, {niceDate(rec.date)}. {MODES_INFO[rec.mode].name}{rec.wpm ? `, ${rec.wpm} words a minute` : ""}</p><h3>{topicOf(rec.mode, rec.item).text}</h3><Player rec={rec} /></article>;
}

/** Every talk of the last five weeks as one dot; the band is where you want to be. This week is bright. */
function Strip({ m, talks }: { m: Measure; talks: Talk[] }) {
  const [on, setOn] = useState<Talk | null>(null), W = 340, H = 104, L = 4, B = 82;
  const x = (t: Talk, i: number) => W - L - 8 - (t.ago / 37) * (W - 2 * L - 16) - ((i % 3) - 1) * 3, y = (v: number) => 8 + (1 - Math.min(1, Math.max(0, (v - m.scale![0]) / (m.scale![1] - m.scale![0])))) * (B - 14);
  const text = (t: Talk) => { const v = m.get(t.e); return `${niceDate(t.e.date)}, ${topicOf(t.e.mode, t.e.item).text}: ${typeof v === "boolean" ? (v ? "yes" : "no") : `${v} ${m.unit}`}`; };
  return (
    <figure className="strip">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${m.name} for each talk over the last five weeks`} onPointerLeave={() => setOn(null)}>
        {m.good && <rect x={L} width={W - 2 * L} y={y(m.good[1])} height={y(m.good[0]) - y(m.good[1])} className="zone" />}
        <line x1={L} x2={W - L} y1={B} y2={B} /><text x={L} y={H - 3}>5 weeks ago</text><text x={W - L} y={H - 3} textAnchor="end">today</text>
        {talks.map((t, i) => { const v = m.get(t.e); if (v === undefined) return null; const cx = x(t, i), cy = typeof v === "boolean" ? (v ? 24 : 58) : y(v); return (
          <g key={t.e.id} data-new={t.ago < 7} data-no={v === false || undefined} onPointerEnter={() => setOn(t)}><circle cx={cx} cy={cy} r={12} className="hit" /><circle cx={cx} cy={cy} r={on === t ? 6.5 : 4.5} /></g>); })}
        {!m.good && <><text x={L} y={12}>yes</text><text x={L} y={46}>no</text></>}
      </svg>
      <figcaption>{on ? text(on) : m.zone ?? "Filled: yes. Hollow: no."}</figcaption>
    </figure>
  );
}
