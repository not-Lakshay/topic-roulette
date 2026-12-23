/** Turns finished topics into cloth: which colour shows at every crossing of threads. No drawing here, only the pattern. */
import { LENGTH, MODES_INFO, groundFor, type Ev, type Mode } from "./modes.ts";

export type Band = { ev: Ev; row: number; top: number; threads: number; mended: boolean; border: boolean };
const PLAIN = 1, FULL = 11, TINY = 3, MEND = 3, BORDER = 9;

/** Lay the rows out, newest at the top. `rows` are oldest first. */
export function layOut(rows: Ev[], mended: string[]): { bands: Band[]; threads: number } {
  const fixed = new Set(mended), bands: Band[] = [];
  let top = 0;
  for (let row = rows.length - 1; row >= 0; row--) {
    const ev = rows[row], older = rows[row - 1];
    const patched = !!older && older.date !== ev.date && [...fixed].some((d) => d < ev.date && d > older.date);
    const border = (row + 1) % LENGTH === 0;
    const threads = 2 * PLAIN + (ev.x?.k === "tiny" ? TINY : FULL) + (patched ? MEND : 0) + (border ? BORDER : 0);
    bands.push({ ev, row, top, threads, mended: patched, border });
    top += threads;
  }
  return { bands, threads: top };
}

const seedOf = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rand = (seed: number, i: number) => { let h = Math.imul(seed ^ Math.imul(i + 1, 374761393), 668265263); h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t);

/** Loudness along the row: the real voice if there is one, otherwise a shape that belongs to this topic alone. */
export function shapeOf(ev: Ev): (p: number) => number {
  const v = ev.x?.v;
  if (v && v.length > 3) {
    const a = [...v].map((c) => parseInt(c, 36) / 35);
    return (p) => { const x = Math.min(.9999, Math.max(0, p)) * (a.length - 1), i = Math.floor(x); return a[i] + ((a[i + 1] ?? a[i]) - a[i]) * (x - i); };
  }
  const s = seedOf(ev.item + ev.date), f = [2 + rand(s, 1) * 3, 5 + rand(s, 2) * 6, 13 + rand(s, 3) * 9], q = [rand(s, 4), rand(s, 5), rand(s, 6)].map((x) => x * 6.283);
  return (p) => .56 + .22 * Math.sin(p * 6.283 * f[0] + q[0]) + .14 * Math.sin(p * 6.283 * f[1] + q[1]) + .08 * Math.sin(p * 6.283 * f[2] + q[2]);
}

/** Does the coloured thread show at column c, pattern thread r of n? Each mode has its own weave. */
function shows(ev: Ev, c: number, r: number, n: number, loud: number, seed: number): boolean {
  const d = Math.abs(r - (n - 1) / 2) / (n / 2), inside = d <= Math.max(.16, loud); // 0 in the middle, 1 at the edge
  if (n < 5) return d < .3 || (inside && (c + r) % 2 === 0);
  switch (ev.mode) {
    case "speak": return inside;
    case "interview": return inside && c % 4 !== 3;
    case "code": { const k = c % 26; return k < 23 && d <= .35 + .75 * loud && rand(seed, (Math.floor(c / 26) * 31 + Math.floor((k + 1) / 2)) * 16 + r) > .46; }
    case "learn": { const k = Math.abs(((c + Math.floor(rand(seed, r) * 4)) % 30) - 15) / 15; return k + d * .9 < .45 + .55 * loud; }
    case "dsa": { const flip = Math.floor(c / 12) % 2 ? 1 : -1; return (((c + flip * r) % 6) + 6) % 6 < 3 && d <= .4 + .7 * loud; }
    case "design": {
      const unit = 34, i = Math.floor(c / unit), k = c % unit, w = 13 + Math.floor(rand(seed, i) * 13), h = .45 + .55 * rand(seed, i + 99);
      if (k >= w) return d < .1; // the line between two boxes
      const edge = k < 2 || k >= w - 2 || d > h - .22;
      return d <= h && (edge || (c + r) % 3 === 0);
    }
    default: return (((c + Math.round(r * 1.5)) % 11) + 11) % 11 < 7 && d < .96; // challenge: rope
  }
}

/** Paint `count` threads starting at thread `from`, `cols` wide. Alpha says which thread is on top: 255 across, 0 down. */
export function paint(bands: Band[], cols: number, from: number, count: number): Uint8Array {
  const out = new Uint8Array(cols * count * 4), cream = rgb("#eedcb8"), gold = rgb("#f4a31a");
  let b = bands.findIndex((x) => x.top + x.threads > from);
  if (b < 0) return out;
  for (; b < bands.length && bands[b].top < from + count; b++) {
    const { ev, row, top, threads, mended, border } = bands[b];
    const seed = seedOf(ev.id + ev.item), shape = shapeOf(ev), dye = rgb(MODES_INFO[ev.mode]?.dye ?? "#eedcb8");
    const ground = rgb(groundFor(row).hex), down = mix(ground, cream, .2), across = mix(ground, cream, .1);
    const at = border ? BORDER : 0, n = ev.x?.k === "tiny" ? TINY : FULL;
    for (let t = Math.max(0, from - top); t < threads && top + t < from + count; t++) {
      const r = t - at - PLAIN, inPattern = r >= 0 && r < n, stitch = mended && t === at + 2 * PLAIN + n + 1, stripe = border && t < BORDER;
      const wobble = .9 + rand(seed, t) * .2, o0 = (top + t - from) * cols * 4;
      for (let c = 0; c < cols; c++) {
        let col = across, up = (c + t) & 1;
        if (c < 3 || c >= cols - 3) { col = cream; up = (c + t) & 1; }
        else if (stripe) { col = t % 4 === 1 ? dye : t % 4 === 3 ? cream : across; up = t % 2 ? ((c + t) % 5 ? 1 : 0) : up; }
        else if (stitch) { if (c % 12 < 7) { col = gold; up = 1; } }
        else if (inPattern && shows(ev, c, r, n, shape((c - 3) / (cols - 6)), seed)) { col = dye; up = (c + r * 2) % 7 ? 1 : 0; }
        const src = up ? col : down, o = o0 + c * 4;
        out[o] = Math.min(255, src[0] * wobble); out[o + 1] = Math.min(255, src[1] * wobble); out[o + 2] = Math.min(255, src[2] * wobble); out[o + 3] = up ? 255 : 0;
      }
    }
  }
  return out;
}

/** A mode's weave on its own, as a small picture for labels: threads run downwards, one pixel per crossing. */
const swatches = new Map<string, string>();
export function swatch(mode: Mode): string {
  const had = swatches.get(mode); if (had) return had;
  const L = mode === "design" ? 68 : mode === "code" ? 52 : mode === "learn" ? 60 : 66, cv = document.createElement("canvas"); cv.width = FULL; cv.height = L;
  const g = cv.getContext("2d")!, ev = { mode, item: mode, x: {} } as Ev; g.fillStyle = "#1e0b1d";
  for (let c = 0; c < L; c++) for (let r = 0; r < FULL; r++) if (shows(ev, c, r, FULL, mode === "speak" || mode === "interview" ? .62 + .38 * Math.sin((c / L) * 6.283 * 3) : 1, 7)) g.fillRect(r, c, 1, 1);
  const url = `url(${cv.toDataURL()})`; swatches.set(mode, url); return url;
}
