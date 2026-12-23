// Self-check for the rules behind the site: npm run check. Run it after editing topics, the picker or the review.
import assert from "node:assert/strict";
import { MODES, ORDER, POOL, POOL_START } from "../public/topics.js";
import { addDays } from "../public/sync.js";
import { cleanEvents, mergeDay } from "../lib/merge.ts";
import { comingBack, pick, run, tinyDays, todayState } from "../lib/pick.ts";
import { designCheck, followUp, review } from "../lib/review.ts";

/* ---- topics: no repeats, right tags ---- */
assert.deepEqual([...ORDER].sort(), Object.keys(MODES).sort(), "ORDER and MODES differ");
let ends = Infinity;
for (const m of ORDER) {
  const all = [...MODES[m].list, ...POOL[m]], tags = MODES[m].tags;
  assert.equal(new Set(all.map((t) => t.toLowerCase())).size, all.length, `${m}: the same topic appears twice`);
  if (tags) for (const t of all) assert.ok(tags.some((g) => t.endsWith(" · " + g)), `${m}: "${t}" has no tag`);
  assert.ok(all.every((t) => t.length <= 120 && !/undefined|\{x\}/.test(t)), `${m}: a topic is broken`);
  ends = Math.min(ends, POOL_START + (Math.floor(POOL[m].length / 5) - 1) * 6048e5);
}

/* ---- picker ---- */
const T = "2026-12-23", ago = (n) => addDays(T, -n), id = () => Math.random().toString(36);
const ev = (mode, item, status, days, x) => ({ id: id(), mode, item, status, date: ago(days), at: -days, u: 0, x });
const lists = Object.fromEntries(ORDER.map((m) => [m, MODES[m].list])), none = () => Object.fromEntries(ORDER.map((m) => [m, new Set()]));
const S = MODES.speak.list, spins = (o, n = 4000) => Array.from({ length: n }, () => pick({ lists, used: none(), today: T, events: [], ...o }));
const share = (ps, f) => ps.filter(f).length / ps.length;

const avoids = [...Array(6)].map((_, i) => ev("speak", S[i], "ok", i + 1)).concat(ORDER.filter((m) => m !== "learn").map((m) => ev(m, MODES[m].list[9], "ok", 1)));
assert.ok(share(spins({ events: avoids }), (p) => p.mode === "learn") > .4, "should lean towards a mode that is being avoided");
assert.ok(new Set(spins({}).map((p) => p.mode)).size === 7, "every mode must be possible");
const skipped = [ev("speak", S[3], "no", 2)];
assert.equal(share(spins({ events: skipped, used: { ...none(), speak: new Set([S[3]]) } }), (p) => p.item === S[3]), 0, "a skipped topic must rest for a few days");
const old = [ev("speak", S[3], "no", 4)], used = { ...none(), speak: new Set([S[3]]) };
const back = spins({ events: old, used }).filter((p) => p.item === S[3]);
assert.ok(back.length > 1500 && back[0].why.includes("skipped"), "a skipped topic must come back and say so");
assert.equal(comingBack([ev("speak", S[3], "ok", 0, { feel: "good" }), ...old], lists, T).length, 0, "done since: no need to bring it back");
assert.equal(comingBack([ev("speak", S[5], "ok", 5, { feel: "rough" })], lists, T).length, 1, "rough topics come back");
assert.equal(comingBack([ev("speak", "deleted by me", "no", 5)], lists, T).length, 0, "topics deleted from the list stay deleted");
assert.ok(spins({ not: { mode: "speak", item: S[0] }, only: "speak" }).every((p) => p.item !== S[0] && p.mode === "speak"), "a re-spin never repeats the topic");
assert.ok(spins({ only: "dsa", used: { ...none(), dsa: new Set(lists.dsa) } }, 50).every((p) => p.item), "a finished list starts again");

/* ---- days in a row ---- */
const days = (...n) => n.map((d) => ev("speak", S[d % 40], "ok", d));
assert.equal(run(days(0, 1, 2), T).n, 3);
assert.equal(run(days(1, 2, 3), T).n, 3, "today isn't over yet");
assert.deepEqual([run(days(0, 2, 3), T).n, run(days(0, 2, 3), T).mended], [3, [ago(1)]], "one missed day is mended by a full practice");
assert.equal(run([ev("speak", S[0], "ok", 0, { k: "tiny" }), ...days(2, 3)], T).n, 1, "a tiny one doesn't mend");
assert.equal(run(days(0, 3, 4), T).n, 1, "two missed days in a row end it");
assert.equal(run(days(0, 2, 4, 5), T).n, 2, "only one mend a week");
assert.ok(run(days(2, 3), T).canMend && run(days(2, 3), T).n === 2);
assert.equal(tinyDays([0, 1, 2].map((d) => ev("speak", S[d], "ok", d, { k: "tiny" })).concat(days(3))), 3);
assert.equal(todayState([ev("challenge", "Cold shower", null, 1, { taken: 1 })], T).ask?.item, "Cold shower");

/* ---- the review tells a good talk from a bad one ---- */
const talk = (text, o) => ({ text, sec: 60, target: 60, first: 1, pauses: 0, cut: false, ...o });
const good = review(talk("I think walking is better than the gym because you will really do it. Walking needs no money and no plan, you just open the door. For example last year I paid for a gym for six months and went four times, but I walked to college every single day and lost three kilos without noticing. My friend tried the same thing in Pune and now he takes his calls outside. The gym is great if you love it, most of us don't, and a plan you skip is not a plan at all. It also clears your head, and some of my best ideas arrived on the way back from a tea stall. That's why I say walking beats the gym."), "Why we should all walk more", "speak", null);
assert.ok(good.point && good.start && good.end && good.fillers === 0, JSON.stringify(good));
const bad = review(talk("okay so um basically today I am going to talk about like walking and you know basically it is like something that um people do and uh I mean there are many things and actually it is basically good and stuff so um yeah and then you know", { sec: 34, pauses: 4 }), "Why we should all walk more", "speak", null);
assert.ok(!bad.start && !bad.end && bad.rate > 8 && bad.fix === "longer", JSON.stringify(bad));
assert.equal(review(talk("I like tea and I would like to go there because people like it. It looks like a palace."), "Tea", "speak", null).fillers, 0, "normal uses of “like” are not fillers");
assert.ok(review(talk(Array(230).fill("word").join(" ")), "x", "speak", null).lines.some((l) => l.label === "Pace" && !l.ok), "230 words a minute is too fast");
assert.ok(review(talk("Say ten million users open this every day so it must be fast. The app calls an api, the server checks a cache"), "Rate limiter", "design", null).point, "a design starts with what it must do");
assert.ok(review(talk("First I weigh three against three. If they balance then the odd one is outside, so I take the last two and weigh them"), "8 balls", "interview", "Puzzle").point, "a puzzle is judged on its steps");
assert.match(followUp("Describe a time you failed", "HR", "I failed a test"), /cost the other people/);
assert.match(followUp("Tell me about a time you took a risk", "HR", "we did it and we planned and we made we we"), /you do yourself/);
assert.equal(designCheck("Payment system (UPI)", "users send a request to the server and we store it in a database").missed, "paying once");

/* ---- what the server accepts ---- */
const [clean] = cleanEvents([{ id: "a", mode: "speak", item: "t", status: "ok", date: T, at: 1, u: 1, x: { wpm: 140 } }]);
assert.deepEqual(clean.x, { wpm: 140 });
assert.equal(cleanEvents([{ id: "a", mode: "speak", item: "t", x: { note: "z".repeat(5000) } }])[0].x, undefined, "oversized extras are dropped, the spin is kept");
assert.deepEqual(mergeDay({ n: 4, last: ago(1), streak: 3 }, { n: 4, last: T, streak: 1 }), { n: 5, last: T, streak: 4, set: 0 });

console.log(`ok: ${ORDER.length} modes, new topics every week until at least ${new Date(ends).toISOString().slice(0, 10)}`);
