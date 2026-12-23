"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { store } from "@/public/sync.js";
import { coach, type Coached } from "@/lib/coach";
import { cuesFor, MODES_INFO, type Ev, topicOf, type Extra } from "@/lib/modes";
import { loom } from "@/lib/loom";
import { fileName, giveFile, recs } from "@/lib/recs";
import { designCheck, ENOUGH_WORDS, FIXES, followUp, review, type Review } from "@/lib/review";
import { sound, unlock } from "@/lib/sound";
import { fresh, prefs, updateSpin, useData } from "@/lib/state";
import { faceOf, type Face } from "../label";
import { Hearing, TalkView, type Said } from "./talk";

type Kind = "" | "tiny" | "20" | "video";
type Step = "work" | "accept" | "talk" | "next" | "answer" | "review" | "proof" | "twenty" | "silent";
/** The microphone was on and picked up next to nothing. */
const silent = (s: Said) => s.v !== "" && !/[4-9a-z]/.test(s.v);

export default function Practice() {
  const data = useData(), router = useRouter();
  const [ev, setEv] = useState<Ev | null>(null), [kind, setKind] = useState<Kind>(""), [step, setStep] = useState<Step | null>(null);
  const [said, setSaid] = useState<Said | null>(null), [second, setSecond] = useState<Said | null>(null), [ai, setAi] = useState<Coached | null>(null);

  useEffect(() => { // pin the topic once: later syncing must not swap it mid-talk
    if (!data || ev) return;
    const e = data.now.open ?? data.now.building; if (!e) return router.replace("/");
    const k = (new URL(location.href).searchParams.get("k") ?? "") as Kind;
    setEv(e); setKind(k); setStep(first(e, k));
  }, [data, ev, router]);
  useEffect(() => { if (ev) document.documentElement.style.setProperty("--dye", MODES_INFO[ev.mode].dye); }, [ev]);
  useEffect(() => { scrollTo(0, 0); loom.set(step === "talk" || step === "answer" ? { vis: .4, spread: 2.5 } : { vis: .2, spread: .5 }); }, [step]); // threads step back behind text

  const home = useCallback(() => router.push("/"), [router]);
  const mode = ev?.mode, tag = ev ? topicOf(ev.mode, ev.item).tag : null, topic = ev ? topicOf(ev.mode, ev.item).text : "";
  const lastFix = data?.events.find((e) => e.x?.fix && e.id !== ev?.id)?.x?.fix, focus = lastFix && lastFix in FIXES ? FIXES[lastFix as keyof typeof FIXES] : null;

  const finish = (x: Extra) => { const next = updateSpin(ev!, "ok", { taken: undefined, ...x }); fresh.id = next.id; router.push("/"); };
  const keep = useCallback(async (e: Ev, s: Said) => {
    if (!s.blob) return;
    const words = s.text.split(/\s+/).filter(Boolean).length;
    try { await recs.put({ id: e.id, at: e.at, date: e.date, mode: e.mode, item: e.item, kind: s.video ? "video" : "audio", blob: s.blob, sec: s.sec, text: s.text, v: s.v, wpm: words ? Math.round(words / (s.sec / 60)) : undefined }); } catch (err) { console.warn("recording not kept:", err); }
  }, []);

  const spoke = useCallback((s: Said) => {
    if (!ev) return;
    setSaid(s);
    if (kind && kind !== "video" && silent(s)) return setStep("silent");
    if (kind === "20") return setStep("twenty");
    void keep(ev, s);
    if (kind === "tiny") { const next = updateSpin(ev, "ok", { k: "tiny", sec: Math.round(s.sec), ...(s.v ? { v: s.v } : {}), ...(s.typed ? { note: s.text.slice(0, 200) } : {}) }); fresh.id = next.id; return router.push("/"); }
    if (prefs.ai && s.text) void coach(topic, ev.mode, s.text).then(setAi);
    setStep(ev.mode === "interview" || ev.mode === "design" ? "next" : "review");
  }, [ev, kind, keep, router, topic]);
  const answered = useCallback((s: Said) => { setSecond(s); setStep("review"); }, []);

  if (!data || !ev || !step || !mode) return null;
  const M = MODES_INFO[mode], face = faceOf(ev), enough = (s: Said | null) => !!s && s.text.split(/\s+/).length >= ENOUGH_WORDS;
  const cues = kind === "tiny" ? [[0, M.tiny]] as [number, string][] : cuesFor(mode, tag);
  const design = mode === "design" && said ? designCheck(topic, said.text) : null;
  const question = design ? design.ask : mode === "interview" && said ? ai?.followUp || followUp(topic, tag, said.text) : "";

  if ((step === "talk" || step === "answer") && prefs.listen === null) return <Hearing done={() => {}} />;
  switch (step) {
    case "talk": return <TalkView key={kind} face={face} cues={cues} seconds={kind === "tiny" ? 30 : kind === "20" ? 20 : M.talk} focus={kind === "tiny" || kind === "20" ? null : focus} whole={kind === "20"} video={kind === "video"} cancel={home} done={spoke} />;
    case "answer": return <TalkView key="answer" face={{ ...face, small: "Follow-up", big: question }} cues={[[0, "Answer it straight away"], [.6, "Finish with one clear sentence"]]} seconds={45} cancel={() => setStep("next")} done={answered} />;
    case "silent": return (
      <section className="sheet"><h1>I heard silence.</h1><p className="lead">Say anything at all, even badly. That&apos;s the whole exercise.</p>
        <p className="acts"><button className="go" onClick={() => { unlock(); setStep("talk"); }}>Try again</button><button className="alt" onClick={home}>Back</button></p></section>);
    case "twenty": return (
      <section className="sheet"><h1>You&apos;ve already started.</h1><p className="lead">That was the hard part. Keep going with this one, or swap it now.</p>
        <p className="acts"><button className="go" onClick={() => { setKind(""); setSaid(null); setStep(first(ev, "")); }}>Keep going</button><button className="alt" onClick={() => { updateSpin(ev, null, { k: "talk20", sec: 20 }); router.push("/"); }}>Swap it</button></p></section>);
    case "accept": return <Accept face={face} take={(note) => { updateSpin(ev, null, { taken: 1, ...(note ? { note } : {}) }); router.push("/"); }} back={home} />;
    case "work": return <Work ev={ev} face={face} minutes={M.work!} next={() => { unlock(); setStep(mode === "code" ? "proof" : "talk"); }} back={home} />;
    case "proof": return <Proof ev={ev} face={face} minutes={M.work!} finish={(link, note) => finish({ k: "full", link, ...(note ? { note } : {}) })} later={home} />;
    case "next": return <NextQuestion face={face} question={question} design={design} heard={enough(said)} speak={mode === "interview"} answer={() => { unlock(); setStep("answer"); }} skip={() => setStep("review")} />;
    case "review": {
      const r = enough(said) ? review(said!, topic, mode, tag, lastFix) : null, r2 = second && enough(second) ? review({ ...second, target: 45 }, question, "speak", null) : null;
      return <Feedback ev={ev} face={face} said={said!} r={r} r2={r2} ai={ai} design={design} question={second ? question : ""} finish={(feel) => finish({
        k: "full", feel, sec: Math.round((said?.sec ?? 0) + (second?.sec ?? 0)), ...(said?.v ? { v: said.v } : {}), ...(design?.missed ? { missed: design.missed } : {}),
        ...(r ? { words: r.words, point: ai?.clear ?? r.point, start: r.start, end: r.end, fix: r.fix, ...(said!.typed ? {} : { wpm: r.wpm, fillers: Math.round(r.rate * 10) / 10 }) } : {}),
      })} />;
    }
  }
}
function first(e: Ev, k: Kind): Step {
  if (k) return "talk";
  return e.mode === "challenge" ? "accept" : e.mode === "code" && e.x?.taken ? "proof" : MODES_INFO[e.mode].work ? "work" : "talk";
}

const Tag = ({ face }: { face: Face }) => <div className="tag" style={{ "--dye": face.dye } as React.CSSProperties}><span>{face.small}</span><strong>{face.big}</strong></div>;

/* ---- quiet work before the talking ---- */
type Clock = { id: string; end: number; min: number };
function useClock(ev: Ev) {
  const saved = store.get("ui:work", null) as Clock | null;
  const [clock, setClock] = useState<Clock | null>(saved?.id === ev.id ? saved : null), [now, setNow] = useState(0);
  useEffect(() => { if (!clock) return; const t = () => setNow(Date.now()); t(); const i = setInterval(t, 500); return () => clearInterval(i); }, [clock]);
  const left = clock && now ? Math.max(0, Math.ceil((clock.end - now) / 1000)) : null, over = left === 0, text = left === null ? "" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  useEffect(() => { if (over) sound.bell(true); }, [over]);
  useEffect(() => { if (!text) return; const t = document.title; document.title = over ? "Time's up" : `${text} ${MODES_INFO[ev.mode].name}`; return () => { document.title = t; }; }, [text, over, ev.mode]);
  return { left, over, text, share: clock && left !== null ? 1 - left / (clock.min * 60) : 0, start: (min: number) => { unlock(); const c = { id: ev.id, end: Date.now() + min * 60_000, min }; store.put("ui:work", c); setClock(c); } };
}
function Work({ ev, face, minutes, next, back }: { ev: Ev; face: Face; minutes: number[]; next: () => void; back: () => void }) {
  const c = useClock(ev), code = ev.mode === "code", go = (m: number) => { if (code) updateSpin(ev, null, { taken: 1 }); c.start(m); if (code) next(); };
  const ready = ev.mode === "learn" ? "Explain it back" : "Say it out loud";
  return (
    <section className="sheet work" data-mode={ev.mode} style={{ "--full": c.share } as React.CSSProperties}>
      <i className="vat" aria-hidden /><Tag face={face} />
      {c.left === null ? <>
        <h1>{code ? "How long do you have?" : ev.mode === "learn" ? "Learn it first." : "Sketch it on paper."}</h1>
        <p className="lead">{code ? "Small and ugly is fine. The link is the proof, and you can paste it tomorrow too." : ev.mode === "learn" ? "Then explain it back in a minute, as if to a friend. That's how you find out what you really understood." : "Boxes and arrows. Then you'll say the main parts out loud, and I'll ask about the one you left out."}</p>
        <p className="acts">{minutes.map((m, i) => <button key={m} className={i ? "alt" : "go"} onClick={() => go(m)}>{m} minutes</button>)}{!code && <button className="alt" onClick={next}>I&apos;m ready now</button>}<button className="alt" onClick={back}>Back</button></p>
      </> : <>
        <p className="big-clock stitch" role="timer">{c.over ? "Time" : c.text}</p>
        <p className="lead">{c.over ? "Now say it out loud, messy or not." : "This keeps counting if you switch to another tab."}</p>
        <p className="acts"><button className="go" onClick={next}>{ready}</button><button className="alt" onClick={back}>Back</button></p>
      </>}
    </section>
  );
}
function Proof({ ev, face, finish, later }: { ev: Ev; face: Face; minutes: number[]; finish: (link: string, note: string) => void; later: () => void }) {
  const c = useClock(ev), [link, setLink] = useState(ev.x?.link ?? ""), [note, setNote] = useState(""), ok = /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(link.trim());
  return (
    <section className="sheet">
      <Tag face={face} />{c.left !== null && <p className="big-clock stitch" role="timer">{c.over ? "Time" : c.text}</p>}
      <h1>Paste the link when it&apos;s up.</h1>
      <PunchCard text={link} />
      <form onSubmit={(e) => { e.preventDefault(); if (ok) finish(link.trim(), note.trim().slice(0, 200)); }}>
        <label className="field"><span>Link to what you built: a live page, a repo, a video</span><input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" maxLength={500} autoFocus /></label>
        <label className="field"><span>What broke, or what you&apos;d fix next (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} /></label>
        <p className="acts"><button className="go" disabled={!ok}>Weave it in</button><button type="button" className="alt" onClick={later}>Not finished yet</button></p>
      </form>
    </section>
  );
}
function Accept({ face, take, back }: { face: Face; take: (note: string) => void; back: () => void }) {
  const [note, setNote] = useState("");
  return (
    <section className="sheet"><Tag face={face} /><h1>When and where?</h1>
      <p className="lead">People who decide this in advance are far more likely to follow through.</p>
      <form onSubmit={(e) => { e.preventDefault(); take(note.trim().slice(0, 200)); }}>
        <label className="field"><span>For example: at 7, right after college</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} autoFocus /></label>
        <p className="acts"><button className="go">Take it on</button><button type="button" className="alt" onClick={back}>Back</button></p>
      </form></section>
  );
}

/** The first looms were programmed with punched cards. This one is punched by the link: every character is a column. */
function PunchCard({ text }: { text: string }) {
  const cols = 44, on = text.slice(-cols);
  return <svg className="card" viewBox={`0 0 ${cols * 12 + 24} 116`} aria-hidden><path d={`M14 2H${cols * 12 + 22}V114H2V16Z`} />{Array.from({ length: cols }, (_, c) => Array.from({ length: 8 }, (_, r) => <rect key={r} x={15 + c * 12} y={11 + r * 12} width={6} height={9} rx={1.5} data-on={(c < on.length && ((on.charCodeAt(c) * 37 + c * 11) >> r) & 1) || undefined} />))}</svg>;
}

/** The interviewer's next question, or the part of the design nobody mentioned. */
function NextQuestion({ face, question, design, heard, speak, answer, skip }: { face: Face; question: string; design: ReturnType<typeof designCheck> | null; heard: boolean; speak: boolean; answer: () => void; skip: () => void }) {
  useEffect(() => { // hearing the question makes it feel like a real interview
    if (!speak || !store.get("ui:sound", true) || !("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(question.replace(/[“”]/g, "")); u.lang = "en-IN"; u.rate = .98; const t = setTimeout(() => speechSynthesis.speak(u), 450);
    return () => { clearTimeout(t); speechSynthesis.cancel(); };
  }, [question, speak]);
  return (
    <section className="sheet">
      {design && heard && <p className="lead">{design.heard.length ? <>You covered {join(design.heard)}.{design.missed ? <> You never mentioned <strong>{design.missed}</strong>.</> : " You touched every main part."}</> : <>I didn&apos;t hear any of the main parts named. Start with <strong>{design.missed}</strong>.</>}</p>}
      <div className="label asked" data-size="m" style={{ "--dye": face.dye } as React.CSSProperties}><p className="label-small">{speak ? "The interviewer asks" : "The question you missed"}</p><h1 className="label-big">{question}</h1></div>
      <p className="acts"><button className="go" onClick={answer}>Answer it</button><button className="alt" onClick={skip}>Skip to feedback</button></p>
    </section>
  );
}
const join = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

/* ---- the honest part ---- */
function Feedback({ ev, face, said, r, r2, ai, design, question, finish }: { ev: Ev; face: Face; said: Said; r: Review | null; r2: Review | null; ai: Coached | null; design: ReturnType<typeof designCheck> | null; question: string; finish: (feel: "rough" | "ok" | "good") => void }) {
  const [url, setUrl] = useState(""); useEffect(() => { if (!said.blob) return; const u = URL.createObjectURL(said.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [said.blob]);
  const lines = r ? r.lines.filter((l) => !said.typed || !["Pace", "Length", "Filler words", "Start"].includes(l.label)) : [];
  return (
    <section className="sheet feedback">
      <h1>{r ? r.headline : silent(said) ? "I heard silence." : "Done. How was it?"}</h1>
      <div className="split">
        <div>
          {!r && <p className="lead">{said.text ? "That was too short to judge fairly." : prefs.listen === "off" ? "Listening is off, so this one is yours to judge. You can turn it on in Settings." : "No words came through, so I can't judge this one. Your recording is still here."}</p>}
          {ai && <p className="lead ai">{ai.point}<small>From the AI model inside your browser. Nothing was sent anywhere.</small></p>}
          <dl className="notes">
            {lines.map((l) => <div key={l.label} data-ok={l.ok}><dt>{l.label}</dt><dd>{l.text}</dd></div>)}
            {design && r && <div data-ok={!design.missed}><dt>Main parts</dt><dd>{design.missed ? `Left out: ${design.missed}.` : "You named all the main ones."}</dd></div>}
            {question && <div data-ok={r2 ? r2.point : true}><dt>Follow-up</dt><dd>{r2 ? (r2.point ? "You answered it with a clear statement." : "I didn't hear a direct answer. Say yes, no, or the thing itself first.") : "Answered."}</dd></div>}
          </dl>
        </div>
        <div>
          {r && <div className="patch" style={{ "--dye": face.dye } as React.CSSProperties}><span>One thing for next time</span><strong>{ai?.fix || r.fixText}</strong></div>}
          {url && (said.video ? <video className="replay" src={url} controls playsInline /> : <audio className="replay" src={url} controls />)}
          {said.video && said.blob && <p><button className="alt" onClick={() => void giveFile(said.blob!, fileName({ date: ev.date, item: face.big, blob: said.blob! }))}>Save the video</button></p>}
        </div>
      </div>
      <div className="rate" role="group" aria-label="How did it feel?"><p className="lead">How did it feel?</p>
        <p className="acts"><button className="go" onClick={() => finish("good")}>Good</button><button className="go" onClick={() => finish("ok")}>Fine</button><button className="go" onClick={() => finish("rough")}>Rough</button></p>
        <p className="aside">Any answer weaves it in. A rough one comes back in a few days.</p></div>
      {r && <details><summary>What I heard, and how I judge it</summary><p>{said.text}</p><p>These are rules running on this device, not a person: they listen for an opening claim, an ending, pauses, and words like “basically”. They can&apos;t tell whether your facts are right or your joke was funny. Speech to text often leaves out “um” and “uh”, so the real number of fillers may be higher.</p></details>}
    </section>
  );
}
