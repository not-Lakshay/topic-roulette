"use client";
import { useEffect, useRef } from "react";
import { MODES, ORDER } from "@/public/topics.js";
import { MODES_INFO, type Mode } from "@/lib/modes";
import { still } from "./label";

/** "" = surprise me. */
const LIST = [...(ORDER as Mode[]), ""] as (Mode | "")[];
const nameOf = (m: Mode | "") => (m ? MODES[m].label : "Surprise me");
const dyeOf = (m: Mode | "") => (m ? MODES_INFO[m].dye : undefined);

/** What the spin is for. One name fills the bar at a time: scroll, swipe, or use the arrows to move to the next.
    `reveal` replaces "Surprise me" once a surprise has landed. */
export function TopicBar({ value, choose, reveal, locked }: { value: Mode | ""; choose: (m: Mode | "") => void; reveal?: Mode; locked: boolean }) {
  const rail = useRef<HTMLDivElement>(null), byHand = useRef(false), used = useRef(false), at = LIST.indexOf(value), n = LIST.length;
  const now = useRef({ at, choose, locked }); now.current = { at, choose, locked };
  const nearest = () => { const r = rail.current; return r ? Math.round(r.scrollLeft / r.clientWidth) : now.current.at; };
  const show = (i: number, smooth: boolean) => {
    const r = rail.current; if (!r) return; // already leaving
    byHand.current = false; r.scrollTo({ left: i * r.clientWidth, behavior: smooth && !still() && Math.abs(i - nearest()) < 4 ? "smooth" : "instant" }); // from the last to the first it just changes
  };
  const take = (i: number) => { used.current = true; now.current.at = i; now.current.choose(LIST[i]); }; // noted at once, so a second quick click counts from here
  const step = (d: number) => { if (!now.current.locked) { byHand.current = false; take((now.current.at + d + n) % n); } };

  // a finger's own swipe is already on its way there, so leave it alone; and nothing slides until the bar has been used
  useEffect(() => { if (!byHand.current || nearest() !== at) show(at, used.current); }, [at]);
  useEffect(() => {
    const r = rail.current!;
    // Only a finger chooses by position. A slide that the arrows started must never pick the name it happens to be passing.
    const finger = () => { byHand.current = true; };
    const moved = () => { const i = nearest(); if (byHand.current && i !== now.current.at && !now.current.locked) take(i); };
    // One name per touchpad flick or wheel click, whichever way it points. The glide after a flick is ignored, a new push isn't.
    let t0 = 0, d0 = 0, low = 0, sum = 0, armed = true, free = 0;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // zooming
      e.preventDefault();
      const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX, size = Math.abs(d), t = e.timeStamp, wait = t < free; // when it was made, not when a busy page got to it
      if (t - t0 > 160) { armed = true; sum = 0; }
      else if (!wait && (size > low * 2 + 10 || (size >= 60 && d === d0))) armed = true;
      low = wait ? size : Math.min(low, size); t0 = t; d0 = d; sum += d;
      if (!armed || wait || Math.abs(sum) < 20) return;
      armed = false; sum = 0; free = t + 250; step(Math.sign(d));
    };
    const key = (e: KeyboardEvent) => { if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("input,select,textarea")) return; e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); };
    const fit = new ResizeObserver(() => show(now.current.at, false)); fit.observe(r);
    r.addEventListener("touchstart", finger, { passive: true }); r.addEventListener("scroll", moved, { passive: true }); r.addEventListener("wheel", wheel, { passive: false }); addEventListener("keydown", key);
    return () => { fit.disconnect(); r.removeEventListener("touchstart", finger); r.removeEventListener("scroll", moved); r.removeEventListener("wheel", wheel); removeEventListener("keydown", key); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const arrow = (d: 1 | -1) => <button onClick={() => step(d)} disabled={locked} aria-label={`${d < 0 ? "Previous" : "Next"}: ${nameOf(LIST[(at + d + n) % n])}`}><svg viewBox="0 0 24 24" aria-hidden><path d={d < 0 ? "M15 4l-8 8 8 8" : "M9 4l8 8-8 8"} /></svg></button>;
  return (
    <nav className="topic-bar" aria-label="What to spin for" data-locked={locked || undefined}>
      {arrow(-1)}
      <div ref={rail} className="rail" aria-live="polite">{LIST.map((m) => <span key={m} aria-hidden={m !== value} style={{ color: dyeOf(m === "" && reveal ? reveal : m) }}>{m === "" && reveal ? nameOf(reveal) : nameOf(m)}</span>)}</div>
      {arrow(1)}
      <p aria-hidden>{LIST.map((m, i) => <i key={m} data-on={i === at || undefined} />)}</p>
    </nav>
  );
}
