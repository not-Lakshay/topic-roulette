import { splitItem } from "../public/sync.js";
import type { SpinEvent } from "./merge.ts";

export type Mode = "speak" | "code" | "learn" | "dsa" | "design" | "challenge" | "interview";
/** What the new look stores with a spin. Everything is optional: rows made in the basic look have none of it. */
export type Extra = {
  /** full or tiny practice; respin = swapped with the free re-spin; talk20 = talked 20 seconds to earn another spin */
  k?: "full" | "tiny" | "respin" | "talk20";
  /** accepted, result comes later (a challenge, a build) */
  taken?: 1;
  /** came from "Surprise me" */
  any?: 1;
  feel?: "rough" | "ok" | "good";
  sec?: number; words?: number; wpm?: number; fillers?: number;
  point?: boolean; start?: boolean; end?: boolean; fix?: string;
  /** loudness of the talk over time, 0-9a-z per step: this becomes the pattern of the row */
  v?: string;
  link?: string; note?: string; missed?: string;
};
export type Ev = Omit<SpinEvent, "mode" | "x"> & { mode: Mode; x?: Extra };

type Info = {
  name: string; dye: string;
  /** what this mode is made of: its character in one line */
  yarn: string;
  what: string; start: string;
  /** seconds to talk, and what to say when (share of the time gone, words) */
  talk: number; cues: [number, string][];
  /** minutes of quiet work before talking or showing proof */
  work?: number[];
  tiny: string;
};
export const MODES_INFO: Record<Mode, Info> = {
  speak: {
    name: "Speak", dye: "#f4a31a", yarn: "Raw silk. Your voice is the pattern.", what: "60 seconds, no preparation", start: "Start talking", talk: 60,
    cues: [[0, "Say your point first"], [.2, "Why do you think so?"], [.45, "Give one example"], [.8, "Say your point again, then stop"]],
    tiny: "Say your point and one reason.",
  },
  code: {
    name: "Vibe Code", dye: "#a57bf5", yarn: "Punch cards. The first looms were programmed too.", what: "Build it, then paste the link", start: "Start building", talk: 60, work: [25, 60],
    cues: [[0, "What does it do?"], [.4, "Who is it for?"], [.7, "What would you build first?"]],
    tiny: "Say what it does and the first thing you'd build.",
  },
  learn: {
    name: "Learn", dye: "#93b84c", yarn: "Ikat. The colour soaks in before anything is woven.", what: "Learn it, then explain it back", start: "Start learning", talk: 60, work: [10, 25],
    cues: [[0, "What is it, in one line?"], [.2, "Explain it like I'm new to this"], [.55, "Give one example"], [.8, "What still confuses you?"]],
    tiny: "Say one thing you know about it and one thing you don't.",
  },
  dsa: {
    name: "DSA", dye: "#f0512d", yarn: "Herringbone. One idea, turned over and over.", what: "One idea out loud, no code", start: "Start explaining", talk: 60,
    cues: [[0, "What's the idea, in one line?"], [.25, "Why does it work?"], [.5, "What does it cost?"], [.75, "When would you use it?"]],
    tiny: "Name the idea and when you'd use it.",
  },
  design: {
    name: "System Design", dye: "#3cb0c4", yarn: "Drafting grid. Plan first, thread after.", what: "Sketch it, then say the main parts", start: "Start sketching", talk: 90, work: [10, 15],
    cues: [[0, "What must it do, for how many people?"], [.2, "Name the main parts"], [.5, "Follow one request through them"], [.8, "What breaks first?"]],
    tiny: "Name the first three parts you'd draw.",
  },
  challenge: {
    name: "Challenge", dye: "#eedcb8", yarn: "Plain rope. Undyed, rough, strong.", what: "Take it on today, report back tomorrow", start: "I'll do it", talk: 30,
    cues: [[0, "When will you do it?"], [.5, "Where will you be?"]],
    tiny: "Say out loud when and where you'll do it.",
  },
  interview: {
    name: "Interview", dye: "#ee4a86", yarn: "Pinstripe. Pressed and ready.", what: "Answer out loud, then a follow-up", start: "Start answering", talk: 90,
    cues: [[0, "Set the scene in one sentence"], [.2, "What did you do? Say I, not we"], [.6, "How did it turn out?"], [.85, "What did it teach you?"]],
    tiny: "Answer in two sentences.",
  },
};
/** Interview questions of other kinds need other prompts. */
const INTERVIEW_CUES: Record<string, [number, string][]> = {
  "Core CS": [[0, "What is it, in one line?"], [.2, "How does it work?"], [.5, "Give an example"], [.8, "When would you not use it?"]],
  Project: [[0, "What does it do, and for whom?"], [.2, "What was your part?"], [.5, "The hardest problem"], [.8, "The result"]],
  Puzzle: [[0, "Say what you're assuming"], [.2, "Think out loud, step by step"], [.6, "Check it"], [.85, "Say your answer clearly"]],
};
export const cuesFor = (mode: Mode, tag: string | null) => (mode === "interview" && tag && INTERVIEW_CUES[tag]) || (tag === "HR" ? MODES_INFO.interview : MODES_INFO[mode]).cues;
/** A topic without its markings: "3Sum · Medium" is 3Sum, tagged Medium; "HR: Why this company?" is tagged HR. */
export function topicOf(mode: Mode, item: string): { text: string; tag: string | null } {
  const s = splitItem(mode, item) as { text: string; tag: string | null };
  return s.text.startsWith("HR: ") ? { text: s.text.slice(4), tag: "HR" } : s;
}

/** Finished rows make up a length of cloth; each new length gets a new ground colour, and so does the site. */
export const LENGTH = 30;
export const GROUNDS = [{ name: "lac", hex: "#1f0c22" }, { name: "peacock", hex: "#05231f" }, { name: "indigo", hex: "#10153a" }];
export const groundFor = (row: number) => GROUNDS[Math.floor(Math.max(0, row) / LENGTH) % GROUNDS.length];
