"use client";
import { useCallback, useEffect, useRef } from "react";
import { swatch } from "@/lib/draft";
import { loom } from "@/lib/loom";
import { MODES_INFO, topicOf, type Mode } from "@/lib/modes";
import { sound } from "@/lib/sound";

/** What the big cloth label says: a small line, the big line, and the dye it is made in. `thread` = colour of the threads, if not the dye. */
export type Face = { mode?: Mode; small: string; big: string; dye: string; thread?: string };
export const faceOf = (p: { mode: Mode; item: string }): Face => {
  const { text, tag } = topicOf(p.mode, p.item);
  return { mode: p.mode, small: MODES_INFO[p.mode].name + (tag ? `, ${tag}` : ""), big: text, dye: MODES_INFO[p.mode].dye };
};
const sizeOf = (s: string) => (s.length <= 8 ? "xl" : s.length <= 34 ? "l" : s.length <= 62 ? "m" : "s");
export const still = () => document.documentElement.classList.contains("calm") || matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useLabel(face: Face, busy: boolean) {
  const box = useRef<HTMLDivElement>(null), small = useRef<HTMLParagraphElement>(null), big = useRef<HTMLHeadingElement>(null), wound = useRef(0);

  const show = useCallback((f: Face) => {
    if (!box.current) return;
    small.current!.textContent = f.small; big.current!.textContent = f.big;
    box.current.dataset.size = sizeOf(f.big); box.current.style.setProperty("--dye", f.dye);
    box.current.toggleAttribute("data-woven", !!f.mode); if (f.mode) box.current.style.setProperty("--weave", swatch(f.mode));
  }, []);
  const measure = useCallback(() => {
    const el = box.current; if (!el) return;
    const top = el.offsetTop + (el.offsetParent as HTMLElement | null)!.getBoundingClientRect().top; // ignores the turning
    loom.set({ yc: (top + el.offsetHeight / 2) / innerHeight, lh: el.offsetHeight / 2 / innerHeight });
  }, []);

  useEffect(() => {
    if (busy) return;
    show(face); loom.soak(face.thread ?? face.dye); document.documentElement.style.setProperty("--dye", face.dye); measure();
  }, [busy, face.small, face.big, face.dye, show, measure]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ro = new ResizeObserver(measure); ro.observe(box.current!); addEventListener("resize", measure);
    return () => { ro.disconnect(); removeEventListener("resize", measure); };
  }, [measure]);

  /* At rest the label hangs from its threads and leans towards the pointer. */
  useEffect(() => {
    if (busy || still()) return;
    const el = box.current!; let raf = 0, x = 0, y = 0, tx = 0, ty = 0;
    const step = () => { raf = 0; x += (tx - x) * .1; y += (ty - y) * .1; el.style.transform = `perspective(1300px) rotateY(${(x + wound.current).toFixed(3)}rad) rotateX(${y.toFixed(3)}rad)`; if (Math.abs(tx - x) + Math.abs(ty - y) > .001) raf = requestAnimationFrame(step); };
    const move = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; tx = (e.clientX / innerWidth - .5) * .26; ty = -(e.clientY / innerHeight - .4) * .16; raf ||= requestAnimationFrame(step); };
    addEventListener("pointermove", move, { passive: true });
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", move); };
  }, [busy]);

  /** Pressing winds the label back a little, like pulling before a throw. */
  const press = (down: boolean) => { if (still()) return; wound.current = down ? -.34 : 0; const el = box.current!; el.style.transition = "transform .22s cubic-bezier(.2,.8,.3,1)"; el.style.transform = `perspective(1300px) rotateY(${wound.current}rad) scale(${down ? .97 : 1})`; if (down) loom.wind(-.8); else loom.release(); };

  /** Turn through all the faces and stop on the last. Resolves as it stops; it still swings for a moment after. */
  const turn = (faces: Face[], quick: boolean) => new Promise<void>((done) => {
    const el = box.current!, last = faces[faces.length - 1], n = faces.length - 1;
    el.style.transition = ""; wound.current = 0;
    const finish = () => { loom.release(); loom.soak(last.dye); document.documentElement.style.setProperty("--dye", last.dye); if (last.mode) sound.land(last.mode); };
    if (still()) { // no turning: three quiet changes, then the answer
      let i = 0; const next = () => { show(i < 3 ? faces[1 + i] : last); sound.tick(.3); if (i++ < 3) setTimeout(next, 170); else { finish(); done(); } };
      return next();
    }
    // a twisted string letting go: speeds up, slows down, swings past a little and comes back
    const A = n * Math.PI, a = quick ? 2 : 1.46, b = quick ? 1.3 : .94, whirr = sound.whirr(); let t0 = 0, shown = 0, stopped = false;
    const frame = (now: number) => {
      t0 ||= now; const t = (now - t0) / 1000, e = Math.exp(-a * t);
      const angle = A * (1 - e * (Math.cos(b * t) + (a / b) * Math.sin(b * t))), speed = Math.min(1, Math.abs(A * (a * a + b * b) / b * e * Math.sin(b * t)) / 30);
      const at = Math.max(0, Math.min(n, Math.floor((angle + Math.PI / 2) / Math.PI)));
      if (at !== shown) { shown = at; show(faces[at]); sound.tick(speed); }
      const local = angle - at * Math.PI - .34 * Math.exp(-14 * t);
      el.style.transform = `perspective(1300px) rotateY(${local.toFixed(4)}rad) scale(${(1 - speed * .1).toFixed(3)})`; // dim while it whirls: bright colours changing more than three times a second can trigger seizures
      const lit = 1 - .68 * Math.min(1, Math.max(0, (speed - .2) / .1));
      el.style.filter = `brightness(${(lit * (1 - .5 * Math.abs(Math.sin(local)))).toFixed(3)})`;
      whirr(speed);
      if (!stopped && angle >= A - .03) { stopped = true; finish(); done(); } else if (!stopped) loom.wind(angle);
      if (t < (quick ? 3.2 : 4.4)) requestAnimationFrame(frame); else { whirr(null); el.style.transform = el.style.filter = ""; measure(); }
    };
    requestAnimationFrame(frame);
  });

  const node = (
    <div ref={box} className="label" data-size="xl" style={{ "--dye": "#f4a31a" } as React.CSSProperties}>
      <p ref={small} className="label-small">Today&apos;s topic</p>
      <h1 ref={big} className="label-big">Spin</h1>
    </div>
  );
  return { node, turn, press };
}
