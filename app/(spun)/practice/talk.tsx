"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { dayNumber } from "@/public/sync.js";
import { sound, unlock } from "@/lib/sound";
import { prefs, type Listen } from "@/lib/state";
import { hearing, installPack, MicError, oneAtATime, Session, type Heard } from "@/lib/talk";
import type { Face } from "../label";
import { drawThread, strand } from "../thread";

/** Seconds you may run over to finish a sentence, like the grace period at a speaking club. */
const GRACE = 8;
export type Said = Heard & { typed?: boolean; video?: boolean };
const maker = () => (/Edg\//.test(navigator.userAgent) ? "Microsoft" : /Chrome\//.test(navigator.userAgent) ? "Google" : "Apple");

/** Asked once, before the first talk: who turns your voice into words? */
export function Hearing({ done }: { done: () => void }) {
  const [can, setCan] = useState<Awaited<ReturnType<typeof hearing>> | null>(null), [note, setNote] = useState("");
  useEffect(() => void hearing().then(setCan), []);
  const choose = async (l: Listen) => {
    unlock();
    if (l === "device" && can?.device !== "available") {
      setNote("Getting the language pack. This happens once and can take a minute.");
      if (!(await installPack())) return setNote("The language pack didn't download. Try again, or pick another way for now.");
    }
    prefs.put("listen", l); done();
  };
  return (
    <section className="sheet">
      <h1>How should I listen?</h1>
      <p className="lead">To tell you whether your point was clear, I need your words as text. All three choices are free.</p>
      <div className="choices">
        {can && can.device !== "unavailable" && <button onClick={() => void choose("device")}><strong>On this device</strong><span>Your browser does it right here. Your voice never leaves this computer.{can.device !== "available" && " It downloads a language pack once."}</span></button>}
        {can?.online && <button onClick={() => void choose("online")}><strong>Online, through your browser</strong><span>Your voice goes to {maker()}&apos;s speech service while you talk. No account, no cost.</span></button>}
        <button onClick={() => void choose("off")}><strong>Don&apos;t listen</strong><span>I only time you. No feedback on your words.</span></button>
      </div>
      <p className="aside" role="status">{note || "Recordings stay on this device either way. You can change this in Settings."}</p>
    </section>
  );
}

type Props = { face: Face; seconds: number; cues: [number, string][]; focus?: string | null; video?: boolean; whole?: boolean; cancel: () => void; done: (s: Said) => void };
type Stage = "opening" | "framing" | "count" | "live" | "wrapping" | "blocked" | "typing" | "timing";

/** One talk, from opening the microphone to handing over what was said. */
export function TalkView({ face, seconds, cues, focus, video, whole, cancel, done }: Props) {
  const least = Math.min(15, seconds / 2); // a few words aren't a practice
  const [stage, setStage] = useState<Stage>("opening"), [error, setError] = useState(""), [cue, setCue] = useState(cues[0][1]), [left, setLeft] = useState(seconds), [text, setText] = useState("");
  const [tall, setTall] = useState(true), [count, setCount] = useState(3), [words, setWords] = useState(""), [deaf, setDeaf] = useState("");
  const thread = useRef<HTMLCanvasElement>(null), frame = useRef<HTMLCanvasElement>(null), session = useRef<Session | null>(null), over = useRef(false), t0 = useRef(0);
  const phone = typeof navigator !== "undefined" && oneAtATime();

  const finish = useCallback(async (byClock = false) => {
    const s = session.current; if (!s || over.current) return;
    over.current = true; setStage("wrapping"); sound.bell();
    const said = await s.stop(seconds, byClock); session.current = null;
    done({ ...said, video });
  }, [done, seconds, video]);

  const begin = useCallback(() => { const s = session.current; if (!s) return; s.start(); t0.current = performance.now(); setStage("live"); sound.bell(true); }, []);

  /* paint the camera with the topic on it; this canvas is what gets recorded */
  const paint = useCallback((v: HTMLVideoElement) => {
    const cv = frame.current; if (!cv) return;
    const g = cv.getContext("2d")!, W = cv.width, H = cv.height, k = Math.max(W / (v.videoWidth || 1), H / (v.videoHeight || 1)), u = Math.min(W, H) / 720;
    g.drawImage(v, (W - v.videoWidth * k) / 2, (H - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k);
    const css = getComputedStyle(document.body), display = css.getPropertyValue("--display") || "serif", sans = css.getPropertyValue("--text") || "sans-serif";
    const pad = 40 * u, inner = 34 * u, size = (face.big.length > 60 ? 38 : face.big.length > 30 ? 46 : 58) * u, wide = (W > H ? .62 : 1) * W - pad * 2 - inner * 2;
    g.font = `800 ${size}px ${display}`; const lines: string[] = [];
    for (const w of face.big.split(" ")) { const last = lines[lines.length - 1]; if (last !== undefined && g.measureText(last + " " + w).width <= wide) lines[lines.length - 1] = last + " " + w; else lines.push(w); }
    const boxW = wide + inner * 2, boxH = lines.length * size * 1.04 + inner * 2 + 34 * u;
    g.save(); g.shadowColor = "rgb(0 0 0 / .5)"; g.shadowBlur = 30 * u; g.fillStyle = face.dye; g.fillRect(pad, pad, boxW, boxH); g.restore();
    g.strokeStyle = "rgb(30 11 29 / .5)"; g.lineWidth = 2.5 * u; g.setLineDash([9 * u, 7 * u]); g.strokeRect(pad + 9 * u, pad + 9 * u, boxW - 18 * u, boxH - 18 * u); g.setLineDash([]);
    g.fillStyle = "#1e0b1d"; g.textBaseline = "top"; g.font = `650 ${23 * u}px ${sans}`; g.fillText(`${face.small}. Day ${face.mode ? dayNumber(face.mode) : 1}`, pad + inner, pad + inner - 5 * u);
    g.font = `800 ${size}px ${display}`; lines.forEach((l, i) => g.fillText(l, pad + inner, pad + inner + 32 * u + i * size * 1.04));
    const s = session.current; if (s?.startedAt) { const gone = Math.min(1, s.seconds / seconds), y = H - 150 * u, dark = g.createLinearGradient(0, H - 220 * u, 0, H); dark.addColorStop(0, "rgb(20 6 20 / 0)"); dark.addColorStop(1, "rgb(20 6 20 / .75)"); g.fillStyle = dark; g.fillRect(0, H - 220 * u, W, 220 * u); strand(g, s.levels, { dye: face.dye, part: gone, x: pad, y, w: W - pad * 2, h: 90 * u }); }
  }, [face, seconds]);

  const open = useCallback(async () => {
    setStage("opening"); setError(""); over.current = false;
    if (!navigator.mediaDevices?.getUserMedia) { setError("This browser can't use a microphone here. It needs a secure (https) address."); return setStage("blocked"); }
    try {
      if (video && frame.current) { frame.current.width = tall ? 720 : 1280; frame.current.height = tall ? 1280 : 720; }
      const s = await Session.open({ listen: video && phone ? "off" : prefs.listen ?? "off", record: video || prefs.keep, frame: video && frame.current ? { canvas: frame.current, paint } : undefined });
      session.current?.close(); session.current = s; setDeaf(s.deaf);
      if (video) setStage("framing"); else begin();
    } catch (e) { setError(e instanceof MicError ? e.message : "The microphone didn't start."); if (!(e instanceof MicError)) console.error(e); setStage("blocked"); }
  }, [begin, paint, phone, tall, video]);
  useEffect(() => { let on = true; queueMicrotask(() => on && void open()); return () => { on = false; session.current?.close(); session.current = null; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (stage !== "live" && stage !== "timing") return;
    let raf = 0, warned = false, shown = -1; const top = { v: .06 };
    const tick = () => {
      const s = session.current, gone = stage === "timing" ? (performance.now() - t0.current) / 1000 : s?.seconds ?? 0, now = Math.max(0, Math.ceil(seconds - gone));
      if (thread.current) { const levels = s?.levels ?? []; for (let i = Math.max(0, levels.length - 3); i < levels.length; i++) top.v = Math.max(top.v, levels[i]); drawThread(thread.current, levels, { dye: face.dye, part: Math.min(1, gone / seconds), top: top.v }); }
      if (now !== shown) { shown = now; setLeft(now); const share = gone / seconds; setCue(gone >= seconds ? "Finish your sentence" : [...cues].reverse().find((c) => share >= c[0])![1]); if (s) { setWords((s.text + " " + s.interim).trim().split(/\s+/).slice(-14).join(" ")); setDeaf(s.deaf); } }
      if (!warned && seconds >= 45 && seconds - gone <= 10) { warned = true; sound.bell(true); }
      if (stage === "timing") { if (gone >= seconds) return done({ text: "", sec: seconds, target: seconds, first: 0, pauses: 0, cut: false, v: "", blob: null }); }
      else if (gone >= seconds + GRACE) return void finish(true);
      else if (gone >= seconds && s && !s.talking) return void finish();
      raf = requestAnimationFrame(tick);
    };
    tick(); return () => cancelAnimationFrame(raf);
  }, [stage, cues, face.dye, seconds, finish, done]);

  const countdown = () => { let n = 3; setCount(n); setStage("count"); sound.bell(); const t = setInterval(() => { if (--n > 0) { setCount(n); sound.bell(); } else { clearInterval(t); begin(); } }, 800); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (stage === "live" && !whole && seconds - left >= least && e.code === "Space" && !(e.target as HTMLElement).closest("a,button,input,textarea")) { e.preventDefault(); void finish(); } };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [stage, finish, whole, seconds, left, least]);
  useEffect(() => { // leaving in the middle would lose the talk
    if (stage !== "live") return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", stay); return () => removeEventListener("beforeunload", stay);
  }, [stage]);

  const live = stage === "live" || stage === "timing" || stage === "wrapping";
  return (
    <section className={"talk" + (video ? " filmed" : "")} data-stage={stage}>
      <div className="tag" style={{ "--dye": face.dye } as React.CSSProperties}><span>{face.small}</span><strong>{face.big}</strong></div>
      {video && <canvas ref={frame} className="film" data-tall={tall || undefined} width={720} height={1280} aria-label="Camera preview with your topic on it" />}

      {stage === "blocked" ? (
        <div className="stuck"><h2>I can&apos;t hear you</h2><p className="lead">{error}</p>
          <p className="acts"><button className="go" onClick={() => void open()}>Try again</button><button className="alt" onClick={() => setStage("typing")}>Type it instead</button><button className="alt" onClick={() => { t0.current = performance.now(); setStage("timing"); }}>Just time me</button></p></div>
      ) : stage === "typing" ? (
        <form className="stuck" onSubmit={(e) => { e.preventDefault(); done({ text: text.trim(), sec: seconds, target: seconds, first: 0, pauses: 0, cut: false, v: "", blob: null, typed: true }); }}>
          <label className="field"><span>{cues.map((c) => c[1]).join(". ")}.</span><textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} autoFocus /></label>
          <p className="acts"><button className="go" disabled={text.trim().split(/\s+/).length < 5}>Done</button><button type="button" className="alt" onClick={() => void open()}>Use the microphone</button></p>
        </form>
      ) : (
        <>
          <div className="cue"><p aria-live="polite">{stage === "opening" ? "Opening the microphone" : stage === "framing" ? "Get comfortable, then start" : stage === "count" ? String(count) : stage === "wrapping" ? "Listening back" : cue}</p>
            {focus && live && seconds - left < 9 && <span>This time: {focus}</span>}</div>
          <canvas ref={thread} className="voice" aria-hidden />
          <div className="foot">
            <p className="clock stitch" aria-hidden>{live ? (left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : left) : ""}</p>
            <p className="acts">
              {stage === "framing" ? <><button className="go" onClick={countdown}>Start recording</button><button className="alt" onClick={() => setTall((t) => { if (frame.current) { frame.current.width = t ? 1280 : 720; frame.current.height = t ? 720 : 1280; } return !t; })}>{tall ? "Make it wide" : "Make it tall"}</button></>
                : live && !whole && <button className="go" disabled={stage === "wrapping" || seconds - left < least} onClick={() => (stage === "timing" ? done({ text: "", sec: seconds - left, target: seconds, first: 0, pauses: 0, cut: false, v: "", blob: null }) : void finish())}>I&apos;m done</button>}
              {stage !== "wrapping" && <button className="alt" onClick={cancel}>Back</button>}
            </p>
            <p className="aside words">{deaf || (stage === "live" ? words : "")}</p>
          </div>
        </>
      )}
    </section>
  );
}
