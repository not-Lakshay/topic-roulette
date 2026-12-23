/** Every sound is made here from scratch: wood, string and air. No files. Silent until the first click, as browsers require. */
import { store } from "@/public/sync.js";
import type { Mode } from "./modes.ts";

let ctx: AudioContext | null = null, out: GainNode, hiss: AudioBuffer;
export const soundOn = () => store.get("ui:sound", true) as boolean;
function ac(): AudioContext | null {
  if (!soundOn()) return null;
  if (!ctx) {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = .55;
    const squash = ctx.createDynamicsCompressor(); out.connect(squash).connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
/** Call from a press so later sounds are allowed, and so waking the sound engine never stutters an animation. */
export const unlock = () => { const c = ac(); if (c) for (const n of Object.values(NOTE)) string(c, SA * n * 2); };

function noise(c: AudioContext, t: number, dur: number, vol: number, freq: number, q: number, to = freq) {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = hiss; s.loop = true;
  f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .5); s.stop(t + dur);
}
function thump(c: AudioContext, t: number, from: number, to: number, dur: number, vol: number) {
  const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
/* A plucked string: a burst of noise going round and round a short delay (Karplus-Strong). */
const strings = new Map<number, AudioBuffer>();
function string(c: AudioContext, freq: number) {
  const key = Math.round(freq); let b = strings.get(key); if (b) return b;
  const n = Math.round(c.sampleRate / freq), len = Math.round(c.sampleRate * 1.8); b = c.createBuffer(1, len, c.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  for (let i = n; i < len; i++) d[i] = (d[i - n] + d[i - n + 1 > 0 ? i - n + 1 : 0]) * .4985;
  strings.set(key, b); return b;
}
function pluck(c: AudioContext, t: number, freq: number, vol: number) {
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = string(c, freq); f.type = "lowpass"; f.frequency.value = 2600; g.gain.setValueAtTime(vol, t);
  s.connect(f).connect(g).connect(out); s.start(t);
}
/* Seven modes, seven notes. */
const SA = 146.8, NOTE: Record<Mode, number> = { speak: 1, code: 9 / 8, learn: 5 / 4, dsa: 4 / 3, design: 3 / 2, challenge: 5 / 3, interview: 15 / 8 };

export const sound = {
  /** One half-turn of the label. speed 0..1 */
  tick(speed: number) { const c = ac(); if (!c) return; const t = c.currentTime; noise(c, t, .035, .1 + .16 * speed, 1500 + 900 * speed, 5); thump(c, t, 190 + 60 * speed, 110, .05, .13); },
  /** The spindle whirring. Returns a function that takes the speed (0..1), or null to stop. */
  whirr(): (speed: number | null) => void {
    const c = ac(); if (!c) return () => {};
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = hiss; s.loop = true; f.type = "bandpass"; f.Q.value = 2.2; f.frequency.value = 160; g.gain.value = 0;
    s.connect(f).connect(g).connect(out); s.start();
    return (v) => { const t = c.currentTime; if (v === null) { g.gain.setTargetAtTime(0, t, .05); s.stop(t + .4); } else { f.frequency.setTargetAtTime(150 + 620 * v, t, .04); g.gain.setTargetAtTime(.2 * v, t, .05); } };
  },
  /** The label stops: wood, then the strings let go. */
  land(mode: Mode) { const c = ac(); if (!c) return; const t = c.currentTime, f = SA * NOTE[mode]; thump(c, t, 128, 44, .32, .8); noise(c, t, .07, .35, 420, 1.2); [f, f * 1.5, f * 2, f * 2.5, f * 3].forEach((x, i) => pluck(c, t + .03 + i * .045, x, .3 - i * .035)); },
  /** The shuttle crosses the loom. */
  shuttle() { const c = ac(); if (!c) return; const t = c.currentTime; noise(c, t, .5, .22, 500, 1.4, 2400); noise(c, t + .5, .05, .4, 1300, 3); },
  /** The row is beaten into place. */
  beat(mode: Mode) { const c = ac(); if (!c) return; const t = c.currentTime; thump(c, t, 100, 38, .42, 1); noise(c, t, .09, .5, 300, 1); pluck(c, t + .05, SA * NOTE[mode] * 2, .22); },
  /** Soft marks while talking: begin, nearly done, stop. */
  bell(high = false) { const c = ac(); if (!c) return; pluck(c, c.currentTime, high ? SA * 4 : SA * 2, .32); },
};
