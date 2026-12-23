/** Honest feedback on a talk, worked out from the words and the clock. Runs on the device; nothing is sent anywhere. */
import type { Mode } from "./modes.ts";

export type Talk = {
  /** everything that was heard, or "" when nobody was listening */
  text: string;
  sec: number; target: number;
  /** seconds of silence before the first sound, and silences over 2 s after it */
  first: number; pauses: number;
  /** still talking when the clock stopped it */
  cut: boolean;
};
type Fix = keyof typeof FIXES;
export type Line = { ok: boolean; label: string; text: string };
export type Review = {
  words: number; wpm: number; fillers: number; rate: number;
  point: boolean; start: boolean; end: boolean;
  headline: string; lines: Line[]; fix: Fix; fixText: string;
};

export const FIXES = {
  longer: "Keep going until the time is up. When you run dry, say “for example” and tell a tiny story.",
  point: "Put your opinion in the very first sentence: “I think … because …”.",
  define: "Start with what it is, in one plain sentence, before anything else.",
  needs: "Start with who uses it and what it must do. Then draw the boxes.",
  steps: "Think out loud in steps: “first”, “then”, “so”. They judge the method more than the answer.",
  end: "Finish by saying your point again in one sentence. Then stop.",
  start: "Skip the warm-up. Make your first words the point itself.",
  fillers: "When you feel a filler coming, close your mouth and leave a gap instead.",
  slower: "Slow down. Take a breath at the end of every sentence.",
  faster: "Pick up the pace, as if you're telling a friend good news.",
  mine: "Say “I” for what you did yourself, and keep “we” for the team.",
  result: "End the story with how it turned out, with a number if you can.",
  limits: "Name one case where it's the wrong choice. That's what shows you understand it.",
  example: "Add one real example, with a name, a place or a number in it.",
  pauses: "When you get stuck, repeat your last sentence and carry on from there.",
  polish: "Nothing is broken. Next time, make the same point in fewer words.",
};

const FILLERS: [string, RegExp][] = [
  ["um", /\b(?:um+|umm+|uh+|uhm+|erm?|hmm+|ah+)\b/g], ["you know", /\byou know\b(?! (?:what|how|why|that|the|where|who))/g], ["I mean", /\bi mean\b/g],
  ["basically", /\bbasically\b/g], ["actually", /\bactually\b/g], ["literally", /\bliterally\b/g], ["obviously", /\bobviously\b/g], ["honestly", /\bhonestly\b/g],
  ["kind of", /\bkind of\b(?! (?:a|person|people|thing|food|music|work))/g], ["sort of", /\bsort of\b/g], ["and stuff", /\b(?:and stuff|and all|stuff like that|or something|things like that)\b/g],
  ["okay so", /\bok(?:ay)? so\b/g], ["yeah", /\byeah\b/g], ["matlab", /\b(?:matlab|yaar)\b/g],
  ["like", /(?<!\b(?:would|i|you|we|they|to|really|also|not|do|don't|doesn't|didn't|people|feels?|looks?|sounds?|seems?|something|things|who|what's|places?) )\blike\b(?! (?:to|that|this|these|a|an|the|my|your|his|her|their|our|it|them|me|him|you|when|how|if|in|for)\b)/g],
];
const STOP = new Set("a an and are as at be been but by can could did do does for from had has have he her him his how i if in into is it its just me more most my no not of on one or our out she should so some than that the their them then there these they this those to too up us very was way we were what when where which who why will with would you your about tell describe explain time thing things make makes made get got like really hr ever never could someone something anyone people people's day today year years lot much many first best worst every everyone".split(" "));
const list = (t: string) => t.toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}']+/gu) ?? [];
const stem = (w: string) => w.replace(/'s$/, "").replace(/(?:ings?|ed|es|s|ly|e)$/, "");
const keys = (t: string) => new Set(list(t).filter((w) => w.length > 2 && !STOP.has(w)).map(stem).filter((w) => w.length > 1));
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;

const CLAIM = /\b(?:i (?:\w+ )?(?:think|believe|feel|love|hate|prefer|disagree|agree|would|want|wish|learned|learnt|realised|realized)|my (?:point|view|answer|opinion|take|favou?rite|biggest|advice)|should(?:n't)?|must|never|always|deserves?|needs? to|matters?|better|worse|best|worst|overrated|underrated|important|useless|the (?:reason|truth|problem|answer|point) is|we need|nobody|is (?:not |actually |really )?(?:a|an|the|about|just|more|less)|are (?:not |actually |really )?(?:a|the|about|just|more|less))\b/;
const DEFINES = /\b(?:is|are|means|lets|allows|helps|works? by|stands for|used (?:to|for|when)|way (?:to|of)|idea is|we (?:use|keep|store)|you (?:use|keep|store))\b/;
const WARMUP = /^(?:um+|uh+|ok(?:ay)?|hello|hi|hey|good (?:morning|evening|afternoon)|yeah|well|alright|all right|so (?:um+|uh+|basically|today|yeah|my topic|the topic|hello|hi)|today (?:i'm|i am|i will|i'll|we)|my topic|the topic|(?:i'm|i am) (?:going to|gonna) (?:talk|speak|tell))\b/;
const CLOSING = /\b(?:that's why|that is why|this is why|which is why|in short|to sum up|overall|in conclusion|to conclude|finally|in the end|at the end of the day|so (?:yes|i (?:think|believe|would|say)|my|the next time|remember)|the point is|thank you|and that's (?:it|what|how)|so that's)\b/;
const EXAMPLE = /\b(?:for example|for instance|such as|like when|imagine|last (?:year|week|month|summer|semester|night)|when i was|i remember|one time|one day|the other day|in my (?:project|college|hostel|school|team|internship)|suppose|let's say)\b/;
const NUMBER = /\b(?:\d+|two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|lakh|million|percent|half|twice|double)\b/;
const RESULT = /\b(?:as a result|in the end|finally|ended up|turned out|which meant|because of that|so we (?:got|won|finished|shipped)|we (?:won|finished|shipped|launched|delivered)|i (?:finished|fixed|got|managed|learned|learnt)|it worked|worked out|improved|reduced|increased|saved)\b/;
const LIMITS = /\b(?:but|however|downside|drawback|trade ?-?off|instead|except|unless|not (?:good|great|useful|ideal)|slower|expensive|costs?|wrong choice|problem with)\b/;
const NEEDS = /\b(?:users?|people|customers?|must|should|needs? to|has to|lets?|allows?|per (?:second|day)|million|thousand)\b/;
const STEPS = /\b(?:first|then|next|so|if|assume|suppose|because|means|total|equals|roughly|about)\b/g;
const COST = /\b(?:o of|big o|linear|constant|log(?:arithmic)?|quadratic|n squared|time complexity|space|memory|faster|slower)\b/;

export function review(t: Talk, topic: string, mode: Mode, tag: string | null, last?: string): Review {
  const text = t.text.toLowerCase().replace(/[’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
  const words = list(text), n = words.length, wpm = Math.round(n / (Math.max(5, t.sec - t.first) / 60));
  const found = FILLERS.map(([name, re]) => [name, (text.match(re) ?? []).length] as const).filter((f) => f[1]).sort((a, b) => b[1] - a[1]);
  const fillers = found.reduce((a, f) => a + f[1], 0), rate = fillers / (t.sec / 60);
  const raw = t.text.trim().split(/\s+/), opening = words.slice(0, 32).join(" "), closing = words.slice(-28).join(" ");
  const topicKeys = keys(topic), openKeys = keys(opening), named = topicKeys.size < 2 || shared(topicKeys, openKeys) > 0;
  const technical = mode === "dsa" || mode === "learn" || tag === "Core CS";
  const design = mode === "design", puzzle = tag === "Puzzle", steps = (text.match(STEPS) ?? []).length;
  const claim = (technical ? DEFINES : design ? NEEDS : CLAIM).exec(opening), point = puzzle ? steps >= 3 : !!claim && (named || design);
  const warm = WARMUP.exec(text), start = !warm && t.first <= 4;
  const phrase = CLOSING.test(closing), echo = n > 50 && shared(new Set([...topicKeys, ...openKeys]), keys(closing)) >= 2, end = (phrase || echo) && !(t.cut && !phrase);
  const share = t.sec / t.target, long = share >= .85;
  const we = (text.match(/\bwe\b/g) ?? []).length, me = (text.match(/\b(?:i|i'm|i'd|i've|my)\b/g) ?? []).length;
  const quote = (a: number, b: number) => `“${raw.slice(a, b).join(" ")}${b < raw.length ? " …" : ""}”`;

  const story = tag === "HR" || tag === "Project";
  const checks = {
    longer: long, point, define: point, needs: point, steps: point, end, start, fillers: rate <= 4.5, slower: wpm <= 165, faster: wpm >= 100,
    mine: we < 3 || me >= we, result: RESULT.test(text), limits: LIMITS.test(text), example: EXAMPLE.test(text) || NUMBER.test(text), pauses: t.pauses < 3, polish: true,
  } satisfies Record<Fix, boolean>;

  const lines: Line[] = [
    { ok: point, label: technical ? "What it is" : design ? "What it must do" : puzzle ? "Your method" : "Your point", text: puzzle ? (point ? "I could follow your steps." : "I couldn't follow your steps. Say “first”, “then”, “so” out loud.")
      : design ? (point ? `You began with what it has to do: ${quote(0, 14)}` : `You jumped in before saying who it's for or what it must do: ${quote(0, 12)}`)
      : point ? `Clear, and early: ${quote(0, 14)}`
      : claim ? `You said something definite, but not about the topic yet: ${quote(0, 14)}`
      : technical ? `I listened for one plain sentence saying what it is and didn't hear it. You began: ${quote(0, 12)}`
      : `I listened for an opinion in your first few sentences and didn't hear one. You began: ${quote(0, 12)}` },
    { ok: start, label: "Start", text: warm ? `You warmed up first: ${quote(0, Math.min(5, raw.length))}` : t.first > 4 ? `It took you ${Math.round(t.first)} seconds to begin.` : "Straight in, no warm-up." },
    { ok: end, label: "End", text: end ? `It had an ending: ${quote(Math.max(0, raw.length - 12), raw.length)}` : t.cut ? "The clock cut you off before you could wrap up." : `It just stopped: ${quote(Math.max(0, raw.length - 9), raw.length)}` },
    { ok: checks.fillers, label: "Filler words", text: fillers === 1 ? `Just one: “${found[0][0]}”.` : fillers
      ? `${fillers} of them, about ${rate < 1 ? "one" : Math.round(rate)} a minute: ${found.slice(0, 3).map(([w, c]) => `${w} ×${c}`).join(", ")}. ${rate <= 2.5 ? "Hardly noticeable." : rate <= 4.5 ? "Around average." : "People start to notice after about five."}`
      : "None that I could hear." },
    { ok: checks.slower && checks.faster, label: "Pace", text: `${wpm} words a minute. ${wpm > 185 ? "Too fast to follow." : wpm > 165 ? "A bit fast." : wpm < 80 ? "Very slow, with long gaps." : wpm < 100 ? "On the slow side." : "Easy to follow."}` },
  ];
  if (!long) lines.push({ ok: false, label: "Length", text: `You stopped after ${Math.round(t.sec)} of ${t.target} seconds.` });
  if (story) {
    if (!checks.mine) lines.push({ ok: false, label: "Your part", text: `You said “we” ${we} times and “I” ${me}. I couldn't tell what you did yourself.` });
    lines.push({ ok: checks.result, label: "Result", text: checks.result ? "You said how it turned out." : "I didn't hear how it turned out." });
  }
  if (mode === "dsa") lines.push({ ok: COST.test(text), label: "Cost", text: COST.test(text) ? "You said what it costs." : "You didn't mention time or memory." });
  else if (technical) lines.push({ ok: checks.limits, label: "Limits", text: checks.limits ? "You named a limit or a trade-off." : "I didn't hear when it's the wrong choice." });

  const order: Fix[] = [...(share < .6 ? ["longer" as const] : []), technical ? "define" : design ? "needs" : puzzle ? "steps" : "point", "end", "start", "fillers", "slower", "faster", ...(story ? ["mine", "result"] as const : technical ? ["limits"] as const : []), "longer", "example", "pauses", "polish"];
  let fix = order.find((f) => !checks[f])!;
  // last time's advice comes back first if it still isn't fixed
  if (last && last in checks && !checks[last as Fix] && order.includes(last as Fix)) fix = last as Fix;
  if (last && last in checks && last !== "polish") lines.unshift({ ok: checks[last as Fix], label: "Last time's fix", text: checks[last as Fix] ? `Done. You were asked to: ${FIXES[last as Fix]}` : `Not yet. ${FIXES[last as Fix]}` });

  const good = [point, start, end, checks.fillers, checks.slower && checks.faster].filter(Boolean).length;
  const headline = point && end && good >= 4 ? "That held together." : point && !end ? "Good point. It needed an ending." : !point && end ? (design || puzzle ? "It ended well, but the start was hard to follow." : "It ended well, but I missed your point.") : good <= 2 ? "Rough one. You still did it." : point ? (design || puzzle || technical ? "I could follow you." : "Your point came through.") : technical ? "I never heard what it is." : design || puzzle ? "Hard to follow at the start." : "I couldn't find your point.";
  return { words: n, wpm, fillers, rate, point, start, end, headline, lines, fix, fixText: FIXES[fix] };
}
/** Under this many words there is nothing fair to say. */
export const ENOUGH_WORDS = 12;

/* ================= WHAT AN INTERVIEWER ASKS NEXT ================= */
const NEXT: [RegExp, string][] = [
  [/tell me about yourself|walk me through your resume/i, "Of everything you just mentioned, what are you proudest of, and why that one?"],
  [/why should we hire/i, "The next person will say the same. What can you do that they probably can't?"],
  [/fail|mistake|missed a deadline|fell apart|let someone down/i, "What did it cost the other people involved, and what did you do about that?"],
  [/5 years/i, "What are you doing this month to get there?"],
  [/strength|weakness/i, "When did that weakness last cause a real problem?"],
  [/why this company|know about our company/i, "If you could change one thing about our product, what would it be?"],
  [/conflict|disagree|difficult|unfair|angry/i, "How would the other person tell this story?"],
  [/outside of studies/i, "What has it taught you that would help you at work?"],
  [/pressure|deadline|too much to do|prioriti/i, "What did you decide not to do?"],
  [/relocate|shifts|bond/i, "What would make you leave in the first year?"],
  [/salary|offers/i, "What if we offered twenty percent less?"],
  [/gap|low score/i, "What did you change after that semester?"],
  [/questions for us/i, "Which answer would make you turn us down?"],
  [/higher studies/i, "So if an admission letter comes in March, do you leave?"],
  [/leadership|led without/i, "Who disagreed with you, and what did you do about it?"],
  [/engineering|branch/i, "What have you built that proves it?"],
  [/motivates|friends say|not on your resume/i, "Give me one moment from this year that shows it."],
  [/tcp|udp|handshake/i, "A video call starts losing packets. Which one do you want, and what happens to the lost ones?"],
  [/deadlock|livelock/i, "Which of the four conditions would you break in practice, and what does that cost you?"],
  [/index/i, "Then why not index every column?"],
  [/paging|virtual memory|segmentation|thrashing/i, "Talk me through a page fault, step by step."],
  [/oop|inherit|overrid|overload|virtual function/i, "Which part of that is decided while the program runs, and how?"],
  [/rest|graphql/i, "How would you cache the answers?"],
  [/thread|process\b|mutex|semaphore|race|context switch/i, "Two threads add one to the same number. What can you end up with, and why?"],
  [/url into the browser|dns/i, "Which of those steps would you cache, and for how long?"],
  [/acid|transaction|isolation/i, "Which of those would you relax for a like counter?"],
  [/normalis|foreign key|primary key/i, "When would you break that rule on purpose?"],
  [/nosql|database did you use|database design/i, "What would make you switch to the other kind?"],
  [/osi|subnet/i, "Where in that picture does HTTPS sit?"],
  [/https|encrypt|password|jwt|web token|cookies|sessions/i, "Someone copies that token from a shared laptop. Now what?"],
  [/hash/i, "What happens to lookups when the table is nearly full?"],
  [/heap|stack|garbage|pointer/i, "How would you notice a memory leak in a program that's already running?"],
  [/join|query|truncate|having|views/i, "The table grows to a hundred million rows. What gets slow first?"],
  [/array|linked list|bfs|dfs|sort|tree/i, "Which one is kinder to the processor's cache, and why does that matter?"],
  [/cach|cdn/i, "The data changes. How does the cache find out?"],
  [/container|deploy|ci |pipeline/i, "The new version is broken in production. What do you do in the first five minutes?"],
  [/solid|singleton|pattern|injection/i, "When does following that make the code worse?"],
];
const GENERAL: Record<string, string[]> = {
  HR: ["What would you do differently if it happened again tomorrow?", "What was the hardest moment in that, and what did you do next?"],
  "Core CS": ["Where would that go wrong in a real system?", "How would you explain that to someone who has never written code?"],
  Project: ["What would break first with a hundred times the users?", "If you had two more weeks, what would you fix first?"],
  Puzzle: ["How do you know there isn't a better answer?", "Now make the numbers ten times bigger. Does your method still work?"],
};
export function followUp(topic: string, tag: string | null, text: string): string {
  const t = text.toLowerCase(), we = (t.match(/\bwe\b/g) ?? []).length, me = (t.match(/\b(?:i|i'm|i'd|i've|my)\b/g) ?? []).length;
  const story = tag === "HR" || tag === "Project";
  if (story && we >= 4 && we > me) return "You said “we” a lot. What exactly did you do yourself?";
  if (tag !== "Puzzle") for (const [re, q] of NEXT) if (re.test(topic)) return q;
  if (story && t && !RESULT.test(t)) return "And how did it turn out in the end?";
  if (story && t && !NUMBER.test(t)) return "Can you put a number on that?";
  const g = GENERAL[tag ?? "HR"] ?? GENERAL.HR;
  return g[topic.length % g.length];
}

/* ================= SYSTEM DESIGN: WHAT WAS LEFT OUT ================= */
type Part = { name: string; heard: RegExp; ask: string; for?: RegExp };
const PARTS: Part[] = [
  { name: "classes", for: /\(oop|elevator|vending|snake|timetable|parking lot/i, heard: /\b(?:class|classes|object|interface|inherit|enum|state machine)\b/i, ask: "Which class owns the rule that is most likely to change?" },
  { name: "delivery", for: /chat|messag|whatsapp|slack|comment|inbox/i, heard: /\b(?:web ?sockets?|socket|push|poll|real.?time|offline|deliver)/i, ask: "The other person is offline. Where does the message wait, and how does it arrive in the right order?" },
  { name: "paying once", for: /pay|wallet|upi|bank|billing|expense|ledger|coupon|loan|never do the same/i, heard: /\b(?:idempoten|twice|double|ledger|transaction|duplicate)/i, ask: "Someone taps Pay twice on a slow connection. How do you charge them once?" },
  { name: "the last seat", for: /book|ticket|hotel|airbnb|reserv|appointment|sale|inventory|stock|cart|commerce/i, heard: /\b(?:lock|hold|reserv|double.?book|race|oversell|expire)/i, ask: "Two people want the last one at the same second. What does each of them see?" },
  { name: "who is nearby", for: /uber|cab|ride|delivery|courier|map|location|surge/i, heard: /\b(?:geo|grid|quad|nearby|location|gps|nearest)/i, ask: "How do you find the nearest drivers without checking every single one?" },
  { name: "building the feed", for: /feed|instagram|twitter|stories|news|trending|hashtag/i, heard: /\b(?:fan.?out|timeline|rank|pull|precompute|follow)/i, ask: "Someone with ten million followers posts. What happens in the next second?" },
  { name: "big files", for: /video|stream|youtube|netflix|music|spotify|podcast|photo|image|file|drive|dropbox/i, heard: /\b(?:cdn|chunk|transcod|compress|blob|s3|object stor|thumbnail)/i, ask: "Where do the actual files live, and how do they reach someone on a slow phone?" },
  { name: "the index", for: /search|typeahead|autocomplete|crawler|q&a|log/i, heard: /\b(?:index|trie|inverted|rank|prefix)/i, ask: "What do you prepare in advance so that a search doesn't read everything?" },
  { name: "two edits at once", for: /docs|collab|whiteboard|sync|playlist|calendar/i, heard: /\b(?:conflict|merge|crdt|operational|last write|version)/i, ask: "Two people change the same thing at the same moment. Who wins, and does the other one know?" },
  { name: "short names that never clash", for: /url|link|pastebin|unique id/i, heard: /\b(?:hash|base ?6|collision|unique|counter|random)/i, ask: "How do you make sure two links never get the same short code?" },
  { name: "counting fast", for: /leaderboard|score|counter|likes|analytics|metric|click|rate limiter|poll|vot/i, heard: /\b(?:sorted|aggregat|batch|approximat|window|bucket|counter|increment)/i, ask: "A million people tap at once. How do you count them without locking one row?" },
  { name: "failure", heard: /\b(?:fail|retr(?:y|ies)|idempoten|goes down|is down|timeout|backup|replica|crash)/i, ask: "One server dies at nine in the evening. What do people notice?" },
  { name: "where the data lives", heard: /\b(?:database|sql|postgres|mongo|table|storage|store|cassandra|dynamo)/i, ask: "What exactly do you store, and which lookup has to be fast?" },
  { name: "how big it gets", heard: /\b(?:million|thousand|lakh|crore|scale|traffic|per second|users)/i, ask: "How many people use this in its busiest minute, and which part feels it first?" },
  { name: "a cache", heard: /\b(?:cache|cached|caching|redis|memcache|cdn|in memory)/i, ask: "Which reads repeat the most, and what would you keep in memory for them?" },
  { name: "work that can wait", heard: /\b(?:queue|kafka|rabbit|async|background|worker|later)/i, ask: "Which step could happen a few seconds later without anyone minding?" },
  { name: "the first request", heard: /\b(?:api|endpoint|request|client|rest|graphql|server)/i, ask: "What does the very first request look like, and what comes back?" },
  { name: "abuse", heard: /\b(?:auth|login|token|rate limit|abuse|encrypt|permission|secur|spam|cheat)/i, ask: "How would someone misuse this, and what stops them?" },
  { name: "knowing it broke", heard: /\b(?:monitor|alert|log|metric|dashboard)/i, ask: "How do you find out it's broken before your users tell you?" },
];
/** Which main parts were said out loud, and the most important one that wasn't. */
export function designCheck(topic: string, text: string) {
  const parts = PARTS.filter((p) => !p.for || p.for.test(topic));
  const heard = parts.filter((p) => p.heard.test(text)), missed = parts.find((p) => !p.heard.test(text));
  return { heard: heard.map((p) => p.name), missed: missed?.name ?? null, ask: missed?.ask ?? "Your busiest customer asks for one feature that breaks this design. What is it?" };
}
