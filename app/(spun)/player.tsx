"use client";
import { useEffect, useRef, useState } from "react";
import { MODES_INFO } from "@/lib/modes";
import { fileName, giveFile, type Rec } from "@/lib/recs";
import { Thread } from "./thread";

/** A recording as its own thread. It colours in as it plays; click anywhere on it to jump. */
export function Player({ rec }: { rec: Rec }) {
  const media = useRef<HTMLVideoElement>(null), [url, setUrl] = useState(""), [on, setOn] = useState(false), [at, setAt] = useState(0);
  useEffect(() => { const u = URL.createObjectURL(rec.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [rec.blob]);
  useEffect(() => { if (!on) return; let raf = 0; const t = () => { if (media.current) setAt(Math.min(1, media.current.currentTime / rec.sec)); raf = requestAnimationFrame(t); }; t(); return () => cancelAnimationFrame(raf); }, [on, rec.sec]);
  const toggle = () => { const m = media.current; if (!m) return; if (m.paused) void m.play(); else m.pause(); };
  return (
    <div className="player">
      {url && <video ref={media} src={url} hidden={rec.kind === "audio"} playsInline onPlay={() => { document.querySelectorAll("video").forEach((v) => v !== media.current && v.pause()); setOn(true); }} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0); }} />}
      <button className="play" onClick={toggle} aria-label={on ? "Pause" : "Play"}><svg viewBox="0 0 24 24" aria-hidden>{on ? <path d="M6 4h4v16H6zM14 4h4v16h-4z" /> : <path d="M7 4l14 8-14 8z" />}</svg></button>
      <div className="seek" onClick={(e) => { const m = media.current, r = e.currentTarget.getBoundingClientRect(), p = (e.clientX - r.left) / r.width; if (m) { m.currentTime = p * rec.sec; setAt(p); } }}><Thread v={rec.v || "88888888"} dye={MODES_INFO[rec.mode].dye} played={on || at ? at : undefined} /></div>
      <button className="alt small" onClick={() => void giveFile(rec.blob, fileName(rec))}>Save</button>
    </div>
  );
}
