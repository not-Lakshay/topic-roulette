/** One talk: the microphone, the words, the recording. */
import type { Talk } from "./review.ts";
import type { Listen } from "./state.ts";

/* ---- turning speech into text: the browser's own recogniser ---- */
type Result = { isFinal: boolean; 0: { transcript: string } };
interface Recogniser {
  lang: string; continuous: boolean; interimResults: boolean; processLocally?: boolean; start(track?: MediaStreamTrack): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<Result> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
}
type RecogniserClass = { new (): Recogniser; available?(o: object): Promise<"available" | "downloadable" | "downloading" | "unavailable">; install?(o: object): Promise<boolean> };
const recogniser = () => { const w = window as unknown as Record<string, RecogniserClass | undefined>; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };
const LANG = "en-IN", LOCAL = { langs: [LANG], processLocally: true };

/** What this browser can do: on the device itself, or through the browser maker's online service. */
export async function hearing(): Promise<{ device: "available" | "downloadable" | "downloading" | "unavailable"; online: boolean }> {
  const R = recogniser(); let device: "available" | "downloadable" | "downloading" | "unavailable" = "unavailable";
  try { device = (await R?.available?.(LOCAL)) ?? "unavailable"; } catch { /* older browsers: not possible */ }
  return { device, online: !!R };
}
/** Fetch the language pack once. Must be called from a click. */
export const installPack = async () => { try { return !!(await recogniser()?.install?.(LOCAL)); } catch { return false; } };

/** Phones let only one thing use the microphone at a time. */
export const oneAtATime = () => /Android|iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));

export type Heard = Talk & { v: string; blob: Blob | null };
export type Frame = { canvas: HTMLCanvasElement; paint: (video: HTMLVideoElement) => void };
const STEP = 100; // ms between loudness samples

export class MicError extends Error {}
export class Session {
  level = 0; levels: number[] = []; text = ""; interim = ""; startedAt = 0;
  /** why there are no words, if listening was wanted but failed */
  deaf = "";
  private stream: MediaStream | null = null; private ctx: AudioContext | null = null; private timer = 0; private paintTimer = 0;
  private rec: Recogniser | null = null; private recorder: MediaRecorder | null = null; private parts: Blob[] = []; private running = false; private voiced: boolean[] = [];

  /** Ask for the microphone (and camera) and get everything ready. */
  static async open(o: { listen: Listen; record: boolean; frame?: Frame; tall?: boolean }): Promise<Session> {
    const s = new Session(), R = o.listen === "off" ? undefined : recogniser();
    const share = !(oneAtATime() && R && !o.record); // on a phone, listening gets the microphone to itself
    if (share) {
      try {
        s.stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: o.frame ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" } : false,
        });
      } catch (e) {
        const n = (e as Error).name;
        throw new MicError(n === "NotAllowedError" ? `The ${o.frame ? "camera or microphone" : "microphone"} is blocked. Allow it from the icon in the address bar, then try again.` : n === "NotFoundError" ? `I can't find a ${o.frame ? "camera and microphone" : "microphone"} on this device.` : n === "NotReadableError" ? "Another app is using the microphone. Close it and try again." : "The microphone didn't start.");
      }
      s.ctx = new AudioContext(); const an = s.ctx.createAnalyser(); an.fftSize = 1024; s.ctx.createMediaStreamSource(new MediaStream(s.stream.getAudioTracks())).connect(an);
      const buf = new Float32Array(an.fftSize); let floor = .01;
      s.timer = window.setInterval(() => {
        an.getFloatTimeDomainData(buf); let sum = 0; for (const x of buf) sum += x * x;
        const rms = Math.sqrt(sum / buf.length); floor = Math.min(floor * 1.004 + .00002, Math.max(.0008, rms)); s.level = rms;
        if (s.running) { s.levels.push(rms); s.voiced.push(rms > floor * 2.6 + .006); }
      }, STEP);
      if (o.record && "MediaRecorder" in window) {
        let source = s.stream;
        if (o.frame) {
          const video = document.createElement("video"); video.srcObject = s.stream; video.muted = true; video.playsInline = true; await video.play();
          const { canvas, paint } = o.frame, tick = () => { paint(video); s.paintTimer = requestAnimationFrame(tick); }; tick();
          source = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...s.stream.getAudioTracks()]);
        }
        const types = o.frame ? ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"] : ["audio/webm;codecs=opus", "audio/mp4"];
        const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
        s.recorder = new MediaRecorder(source, { mimeType, audioBitsPerSecond: o.frame ? 128_000 : 48_000, videoBitsPerSecond: 3_500_000 });
        s.recorder.ondataavailable = (e) => { if (e.data.size) s.parts.push(e.data); };
      }
    }
    if (R) s.listen(R, o.listen === "device"); else if (o.listen !== "off") s.deaf = "This browser can't turn speech into text. Chrome, Edge and Safari can.";
    return s;
  }
  private listen(R: RecogniserClass, local: boolean) {
    const r = (this.rec = new R()); r.lang = LANG; r.continuous = true; r.interimResults = true; if (local) r.processLocally = true;
    r.onresult = (e) => {
      this.interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (e.results[i].isFinal) this.text = (this.text + " " + t).trim(); else this.interim += " " + t; }
      if (!this.stream && this.running) { this.level = .12; } // a phone gives no loudness while listening, so show that words arrive
    };
    r.onerror = (e) => { if (e.error === "no-speech" || e.error === "aborted") return; this.deaf = e.error === "network" ? "The online speech service didn't answer." : e.error === "language-not-supported" ? "The language pack isn't on this device yet. You can add it in Settings." : e.error === "not-allowed" || e.error === "service-not-allowed" ? "Speech to text is blocked in this browser." : "Speech to text stopped working."; };
    r.onend = () => { if (this.running && !this.deaf) setTimeout(() => { if (this.running) this.hear(); }, 120); };
  }
  /** Give it the very audio being recorded, so it never opens a second microphone of its own. Older browsers ignore this. */
  private hear() { try { this.rec?.start(this.stream?.getAudioTracks()[0]); } catch { /* already going */ } }
  start() {
    this.running = true; this.startedAt = performance.now(); this.levels = []; this.voiced = [];
    this.hear();
    this.recorder?.start(1000);
    if (!this.stream) this.timer = window.setInterval(() => { this.levels.push(this.level); this.voiced.push(this.level > .02); this.level *= .82; }, STEP);
  }
  get seconds() { return this.startedAt ? (performance.now() - this.startedAt) / 1000 : 0; }
  get talking() { return this.voiced.slice(-6).some(Boolean); }

  /** `cut` = the clock ended it, not the speaker. */
  async stop(target: number, cut: boolean): Promise<Heard> {
    const sec = this.seconds; cut &&= this.talking; this.running = false;
    const recorded = new Promise<void>((ok) => { if (!this.recorder || this.recorder.state === "inactive") return ok(); this.recorder.onstop = () => ok(); this.recorder.stop(); });
    // the last words arrive a moment after the end
    const heard = new Promise<void>((ok) => { if (!this.rec || this.deaf) return ok(); this.rec.onend = () => ok(); setTimeout(ok, 1600); try { this.rec.stop(); } catch { ok(); } });
    await Promise.all([recorded, heard]);
    const text = (this.text + " " + this.interim).trim(), type = this.recorder?.mimeType || this.parts[0]?.type || "";
    const from = this.voiced.findIndex((v, i) => v && this.voiced[i + 1]), to = this.voiced.lastIndexOf(true);
    let pauses = 0, quiet = 0;
    for (let i = Math.max(0, from); i <= to; i++) { if (this.voiced[i]) quiet = 0; else if (++quiet === 2000 / STEP) pauses++; }
    this.close();
    return { text, sec, target, first: from < 0 ? sec : from * STEP / 1000, pauses, cut, v: squeeze(this.levels), blob: this.parts.length ? new Blob(this.parts, { type }) : null };
  }
  close() {
    this.running = false; clearInterval(this.timer); cancelAnimationFrame(this.paintTimer);
    try { this.rec?.abort(); } catch { /* not started */ }
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.stream?.getTracks().forEach((t) => t.stop()); void this.ctx?.close().catch(() => {}); this.stream = null; this.ctx = null;
  }
  /** Did the microphone pick up a voice at all? */
  get heardVoice() { return this.voiced.filter(Boolean).length >= 5; }
}

/** The loudness of the whole talk in 48 characters: the pattern of the row. */
export function squeeze(levels: number[], n = 48): string {
  if (levels.length < 4) return "";
  const top = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * .97)] || 1;
  return Array.from({ length: n }, (_, i) => {
    const part = levels.slice(Math.floor((i / n) * levels.length), Math.max(Math.floor(((i + 1) / n) * levels.length), Math.floor((i / n) * levels.length) + 1));
    return Math.round(Math.sqrt(Math.min(1, part.reduce((a, b) => a + b, 0) / part.length / top)) * 35).toString(36);
  }).join("");
}
