"use client";
import { useEffect, useRef } from "react";

/** Draw a voice as a spun thread: thick where it was loud, thin where it paused. `part` = how much of the width is spun. */
export function drawThread(cv: HTMLCanvasElement, levels: number[], o: { dye: string; part?: number; played?: number; top?: number }) {
  const s = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  if (cv.width !== Math.round(w * s) || cv.height !== Math.round(h * s)) { cv.width = Math.round(w * s); cv.height = Math.round(h * s); }
  const g = cv.getContext("2d")!; g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, w, h);
  strand(g, levels, { ...o, x: 0, y: 0, w, h });
}
export function strand(g: CanvasRenderingContext2D, levels: number[], o: { dye: string; part?: number; played?: number; top?: number; x: number; y: number; w: number; h: number }) {
  const { w, h } = o, end = w * (o.part ?? 1), mid = h / 2, n = levels.length, top = o.top ?? Math.max(.05, ...levels);
  g.save(); g.translate(o.x, o.y); g.lineCap = "round";
  g.strokeStyle = "rgb(247 236 216 / .38)"; g.lineWidth = 2; g.setLineDash([1, 8]); g.beginPath(); g.moveTo(end + 6, mid); g.lineTo(w, mid); g.stroke(); g.setLineDash([]);
  if (end > 2) {
    const half = (x: number) => { const p = n > 1 ? (x / end) * (n - 1) : 0, i = Math.floor(p), a = levels[i] ?? 0, b = levels[i + 1] ?? a; return 1.8 + Math.sqrt(Math.min(1, (a + (b - a) * (p - i)) / top)) * (h / 2 - 3); };
    const shape = new Path2D(); shape.moveTo(0, mid);
    for (let x = 0; x <= end; x += 3) shape.lineTo(x, mid - half(x));
    for (let x = end; x >= 0; x -= 3) shape.lineTo(x, mid + half(x));
    shape.closePath(); g.fillStyle = o.dye; g.globalAlpha = o.played === undefined ? 1 : .45; g.fill(shape); g.globalAlpha = 1;
    if (o.played !== undefined) { g.save(); g.beginPath(); g.rect(0, 0, end * o.played, h); g.clip(); g.fill(shape); g.restore(); }
    g.clip(shape); g.strokeStyle = "rgb(20 6 20 / .3)"; g.lineWidth = 1.6; g.beginPath(); // the twist of the yarn
    for (let x = -h; x < end + h; x += 8) { g.moveTo(x, h); g.lineTo(x + h * .7, 0); }
    g.stroke();
  }
  g.restore();
}
export const levelsOf = (v: string) => [...v].map((c) => (parseInt(c, 36) / 35) ** 2);

export function Thread({ v, dye, played, className }: { v: string; dye: string; played?: number; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => cv.current && drawThread(cv.current, levelsOf(v), { dye, played, top: 1 });
    draw(); const ro = new ResizeObserver(draw); ro.observe(cv.current!); return () => ro.disconnect();
  }, [v, dye, played]);
  return <canvas ref={cv} className={"thread " + (className ?? "")} aria-hidden />;
}
