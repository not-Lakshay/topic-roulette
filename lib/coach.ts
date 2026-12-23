/** An optional second opinion from the small AI model built into Chrome (Gemini Nano). It runs on this device:
    free, and nothing is sent anywhere. Off until it's turned on in Settings, because Chrome has to download it once. */
import type { Mode } from "./modes.ts";

export type Coached = { point: string; clear: boolean; fix: string; followUp: string };
type Session = { prompt(text: string, o?: object): Promise<string>; destroy(): void };
type LM = { availability(o: object): Promise<"unavailable" | "downloadable" | "downloading" | "available">; create(o: object): Promise<Session> };
const model = () => (globalThis as unknown as { LanguageModel?: LM }).LanguageModel;
const LANG = { expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: ["en"] }] };

export const coachReady = async () => { try { return (await model()?.availability(LANG)) ?? "unavailable"; } catch { return "unavailable"; } };
/** Must be called from a click. Reports how much has been downloaded, 0 to 1. */
export async function coachDownload(progress: (share: number) => void) {
  const s = await model()!.create({ ...LANG, monitor: (m: EventTarget) => m.addEventListener("downloadprogress", (e) => progress((e as ProgressEvent).loaded)) });
  s.destroy();
}
const SHAPE = { type: "object", required: ["point", "clear", "fix", "followUp"], additionalProperties: false, properties: { point: { type: "string" }, clear: { type: "boolean" }, fix: { type: "string" }, followUp: { type: "string" } } };
export async function coach(topic: string, mode: Mode, text: string): Promise<Coached | null> {
  try {
    if ((await coachReady()) !== "available") return null;
    const s = await model()!.create({ ...LANG, initialPrompts: [{ role: "system", content: "You coach a student who practises speaking without preparation. Be honest, specific and kind. Use short plain sentences and talk to them as 'you'. Never invent things they didn't say. The transcript comes from speech recognition, so ignore spelling and punctuation." }] });
    const ask = `${mode === "interview" ? "Interview question" : "Topic"}: ${topic}\n\nTranscript:\n${text.slice(0, 4000)}\n\npoint: one or two sentences saying what their main point was and whether it came through.\nclear: true if a listener would know their main point.\nfix: the single most useful thing to change next time, in under 20 words.\nfollowUp: the question a real interviewer would ask next, about something they actually said.`;
    const answer = await Promise.race([s.prompt(ask, { responseConstraint: SHAPE }), new Promise<null>((r) => setTimeout(() => r(null), 25_000))]);
    s.destroy(); return answer ? (JSON.parse(answer) as Coached) : null;
  } catch (e) { console.warn("coach:", e); return null; }
}
