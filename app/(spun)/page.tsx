"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ORDER } from "@/public/topics.js";
import { loom, SHUTTLE } from "@/lib/loom";
import { LENGTH, MODES_INFO, type Ev, topicOf, type Mode } from "@/lib/modes";
import { daysBetween, pick, TINY_LIMIT, type Pick } from "@/lib/pick";
import { sound, unlock } from "@/lib/sound";
import { addSpin, fresh, prefs, updateSpin, useData, whyOf, type Data } from "@/lib/state";
import { faceOf, useLabel, type Face } from "./label";

const REST: Face = { small: "Today's topic", big: "Spin", dye: "#f4a31a", thread: "#a3917d" };
const ROLL = ORDER as Mode[];

/** The faces that fly past: real topics from every mode, so you can see what could have come. */
function passing(d: Data, n: number, only?: Mode): Face[] {
  return Array.from({ length: n }, (_, i) => { const m = only ?? ROLL[(i * 3 + 1) % ROLL.length], l = d.lists[m]; return l.length ? faceOf({ mode: m, item: l[Math.floor(Math.random() * l.length)] }) : REST; });
}

/** The cloth grows up from the bottom edge to fill a strip, but it always leaves room for the words. */
function useStrip(threads: number) {
  const stage = useRef<HTMLDivElement>(null), under = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fit = () => {
      if (!stage.current || !under.current) return; // already leaving
      const phone = innerWidth <= 760, tabs = phone ? 62 : 0, words = (phone ? 58 : 72) + stage.current.offsetHeight + under.current.offsetHeight + 44;
      const strip = Math.min(innerHeight * .18, threads * loom.cell, innerHeight - tabs - words), fell = strip < 24 ? 1.06 : 1 - (strip + tabs) / innerHeight;
      loom.set({ fell }); document.documentElement.style.setProperty("--fell", fell.toFixed(4));
    };
    const ro = new ResizeObserver(fit); ro.observe(stage.current!); ro.observe(under.current!); addEventListener("resize", fit); fit();
    return () => { ro.disconnect(); removeEventListener("resize", fit); };
  }, [threads]);
  return { stage, under };
}

export default function Today() {
  const data = useData(), router = useRouter();
  const [busy, setBusy] = useState(false), [only, setOnly] = useState<Mode | "">(""), [linked, setLinked] = useState<Pick | null>(null);
  const [weaving, setWeaving] = useState<Ev | null>(null), [flying, setFlying] = useState(false), [again, setAgain] = useState(false);
  const news = useRef<HTMLParagraphElement>(null), { stage, under } = useStrip(data?.cloth.threads ?? 0);

  // a shared link: /?m=speak&t=Some topic (made by either look, now or years ago)
  useEffect(() => {
    const q = new URL(location.href).searchParams, m = q.get("m") as Mode, t = q.get("t");
    if (t && ROLL.includes(m)) setLinked({ mode: m, item: t.slice(0, 500), why: "This one came from a link." });
    const from = q.get("from") as Mode; if (ROLL.includes(from)) { setOnly(from); setAgain(true); history.replaceState(null, "", "/"); }
  }, []);

  // back from practice: weave the row that was just finished
  useEffect(() => {
    if (!data || !fresh.id) return;
    const e = data.rows.find((r) => r.id === fresh.id); fresh.id = null; if (!e) return;
    setWeaving(e); setFlying(true); sound.shuttle();
    const land = setTimeout(() => setFlying(false), SHUTTLE + 500);
    void loom.beat().then(() => { sound.beat(e.mode); setFlying(false); });
    return () => clearTimeout(land);
  }, [data]);

  const now = data?.now, ask = !weaving && now?.ask, open = !weaving && !linked && (now?.open ?? (again ? null : now?.building)), rowCount = data?.rows.length ?? 0;
  const finished = !!now?.done.length && !again;
  const face: Face = weaving ? { ...faceOf(weaving), small: `Row ${rowCount} is in` }
    : linked ? faceOf(linked)
    : ask ? { ...faceOf(ask), small: daysBetween(ask.date, data!.date) === 1 ? "Yesterday you took on" : "You took on" }
    : open ? faceOf(open)
    : finished ? { small: "Today is woven", big: rowCount === 1 ? "Your first row" : `${rowCount} rows`, dye: MODES_INFO[now!.done[0].mode].dye }
    : REST;
  const label = useLabel(face, busy);
  const canSpin = !!data && !busy && !weaving && !linked && !ask && !open && !finished;

  async function spin(swap?: Ev) {
    if (!data || busy) return;
    unlock();
    const chosen = pick({ events: data.events, lists: data.lists, used: data.used, today: data.date, only: only || undefined, not: swap });
    if (!chosen) return;
    setBusy(true); setAgain(false);
    if (swap) updateSpin(swap, "no", { k: swap.x?.k === "talk20" ? "talk20" : "respin" });
    addSpin(chosen); // written down before the label stops, so reloading can't dodge it
    await label.turn([face, ...passing(data, swap ? 6 : 12, only || undefined), faceOf(chosen)], !!swap);
    setBusy(false);
    if (news.current) news.current.textContent = `${MODES_INFO[chosen.mode].name}: ${topicOf(chosen.mode, chosen.item).text}`;
  }
  function begin(kind = "") {
    unlock();
    if (linked) { addSpin(linked); history.replaceState(null, "", "/"); setLinked(null); }
    router.push("/practice" + kind);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("a,button,input,select,textarea")) return;
      e.preventDefault(); if (canSpin) void spin();
    };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  });

  return (
    <div className="today">
      <div ref={stage} className="stage">
        {label.node}
        {canSpin && <button className="spin-hit" onClick={() => void spin()} onPointerDown={() => { unlock(); label.press(true); }} onPointerUp={() => label.press(false)} onPointerLeave={(e) => e.buttons && label.press(false)}><span className="unseen">Spin for today&apos;s topic</span></button>}
      </div>
      {flying && <i className="shuttle" aria-hidden />}
      <p ref={news} className="unseen" aria-live="polite" />
      <div ref={under} className="under" data-busy={busy || !data || undefined}>
        {!data || busy || flying ? null
          : weaving ? <Woven data={data} e={weaving} more={() => { setWeaving(null); setAgain(true); }} />
          : linked ? <Offer data={data} why={linked.why} mode={linked.mode} begin={begin} instead={() => { history.replaceState(null, "", "/"); setLinked(null); setAgain(true); }} />
          : ask ? <Ask key={ask.id} e={ask} data={data} />
          : open ? <Offer data={data} why={whyOf(open)} mode={open.mode} begin={begin} building={open === now?.building} more={() => setAgain(true)} swap={now?.respinUsed ? undefined : () => void spin(open)} talked={open.x?.k === "talk20" ? () => void spin(open) : undefined} />
          : finished ? <Finished data={data} more={() => setAgain(true)} />
          : <Rest data={data} only={only} setOnly={setOnly} />}
      </div>
    </div>
  );
}

/** Modes that start with talking, so they can be filmed straight away. */
const TALKS: Mode[] = ["speak", "interview", "dsa"];
const rowsLeft = (n: number) => LENGTH - (n % LENGTH);

function Rest({ data, only, setOnly }: { data: Data; only: Mode | ""; setOnly: (m: Mode | "") => void }) {
  const { days, rows } = data, cue = prefs.cue;
  return (
    <>
      <p className="lead">{rows.length === 0 ? "One spin picks your topic. Do it, and it becomes the first row of your cloth."
        : days.canMend ? "You missed yesterday. A full practice today mends it."
        : days.n > 1 ? `${days.n} days in a row. Today's thread is ready.`
        : "Today's thread is ready."}</p>
      <p className="aside">
        {cue && <span>Your plan: {cue}.</span>}
        <label>From <select value={only} onChange={(e) => setOnly(e.target.value as Mode | "")}><option value="">all seven modes</option>{ROLL.map((m) => <option key={m} value={m}>{MODES_INFO[m].name} only</option>)}</select></label>
      </p>
    </>
  );
}

function Offer({ data, why, mode, begin, swap, talked, building, more, instead }: { more?: () => void; instead?: () => void; data: Data; why: string | null; mode: Mode; begin: (k?: string) => void; swap?: () => void; talked?: () => void; building?: boolean }) {
  const M = MODES_INFO[mode], noTiny = data.tinyDays >= TINY_LIMIT;
  if (building && mode === "challenge") return <><p className="lead">You took this on. I&apos;ll ask you tomorrow how it went.</p><p className="acts"><button className="go" onClick={more}>Spin another for now</button><Link className="alt" href="/cloth">See your cloth</Link></p></>;
  if (building) return <><p className="lead">You&apos;re building this. Paste the link when it&apos;s up.</p><p className="acts"><button className="go" onClick={() => begin()}>Paste the link</button><button className="alt" onClick={more}>Spin another for now</button></p></>;
  return (
    <>
      <p className="lead">{talked ? "You talked for 20 seconds. Spin again, or do it after all." : why ?? "Picked earlier today."}</p>
      <p className="acts">
        {talked && <button className="go" onClick={talked}>Spin again</button>}
        <button className={talked ? "alt" : "go"} onClick={() => begin()} autoFocus={!talked}>{talked ? "Do this one after all" : M.start}</button>
        {!noTiny && !talked && <button className="alt" onClick={() => begin("?k=tiny")}>30-second version</button>}
        {talked ? null
          : instead ? <button className="alt" onClick={instead}>Spin my own instead</button>
          : swap ? <button className="alt" onPointerDown={unlock} onClick={swap}>Swap it once</button>
          : <button className="alt" onClick={() => begin("?k=20")}>Swap: talk 20 seconds first</button>}
      </p>
      <p className="aside">{noTiny ? `${data.tinyDays} small days in a row. Today's needs to be a full one, even a bad one.` : M.what + "."}{TALKS.includes(mode) && !talked && <button className="alt small" onClick={() => begin("?k=video")}>Film it with the topic on screen</button>}</p>
    </>
  );
}

/** Yesterday's promise: how did it go? */
function Ask({ e, data }: { e: Ev; data: Data }) {
  const [note, setNote] = useState(""), code = e.mode === "code";
  const answer = (feel: "good" | "rough" | null) => {
    unlock();
    const x = { taken: undefined, k: "full" as const, ...(code ? { link: note.trim() } : note.trim() ? { note: note.trim().slice(0, 200) } : {}) };
    const next = updateSpin(e, feel ? "ok" : "no", feel ? { ...x, feel } : { taken: undefined });
    if (feel) fresh.id = next.id;
  };
  const url = /^https?:\/\/\S+\.\S+/.test(note.trim());
  return (
    <>
      <p className="lead">{code ? "Did you ship it?" : "How did it go?"}</p>
      <label className="field"><span>{code ? "Link to what you built" : "One line about it, if you like"}</span><input value={note} onChange={(ev) => setNote(ev.target.value)} type={code ? "url" : "text"} inputMode={code ? "url" : undefined} placeholder={code ? "https://" : ""} maxLength={300} /></label>
      <p className="acts">
        <button className="go" disabled={code && !url} onClick={() => answer("good")}>{code ? "Weave it in" : "I did it"}</button>
        {!code && <button className="alt" onClick={() => answer("rough")}>Partly</button>}
        <button className="alt" onClick={() => answer(null)}>{code ? "Let it go" : "I didn't"}</button>
      </p>
      <p className="aside">{daysBetween(e.date, data.date) > 1 ? "It's been a few days. " : ""}Then you can spin for today.</p>
    </>
  );
}

function Woven({ data, e, more }: { data: Data; e: Ev; more: () => void }) {
  const n = data.rows.length, left = rowsLeft(n);
  return (
    <>
      <p className="lead">{e.x?.k === "tiny" ? "A thin one, and it counts." : n === 1 ? "That's the first row of your cloth." : n % LENGTH === 0 ? `That finishes a length of ${LENGTH}. The next one gets a new colour.` : `${left} more ${left === 1 ? "row" : "rows"} to finish this length.`}</p>
      <p className="acts"><Link className="go" href="/cloth">See your cloth</Link>{data.now.ask ? <button className="alt" onClick={more}>One thing from before</button> : <button className="alt" onClick={more}>Spin another</button>}</p>
      <Plan />
    </>
  );
}
function Finished({ data, more }: { data: Data; more: () => void }) {
  return (
    <>
      <p className="lead">{data.days.n > 1 ? `${data.days.n} days in a row.` : "Done for today."} Come back tomorrow.</p>
      <p className="acts"><Link className="go" href="/cloth">See your cloth</Link><button className="alt" onClick={more}>Spin another</button></p>
      <Plan />
    </>
  );
}

const CUES = ["after breakfast", "after classes", "after dinner", "before bed"];
/** People who decide when they'll do a thing are far more likely to do it. */
function Plan() {
  const cue = prefs.cue;
  if (cue) return <p className="aside">Tomorrow, {cue}.</p>;
  return <p className="aside plan">When will you do tomorrow&apos;s? {CUES.map((c) => <button key={c} className="chip" onClick={() => prefs.put("cue", c)}>{c[0].toUpperCase() + c.slice(1)}</button>)}</p>;
}
