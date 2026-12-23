"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ORDER } from "@/public/topics.js";
import { store } from "@/public/sync.js";
import { coachDownload, coachReady } from "@/lib/coach";
import { giveFile, recs, type Rec } from "@/lib/recs";
import { sound } from "@/lib/sound";
import { prefs, useData } from "@/lib/state";
import { Hearing } from "../practice/talk";

const LISTEN = { device: "On this device. Your voice never leaves it.", online: "Online, through your browser's own speech service. Free.", off: "Off. I only time you." };
export default function Settings() {
  const data = useData(), [all, setAll] = useState<Rec[]>([]), [sure, setSure] = useState(false), [choosing, setChoosing] = useState(false), [ai, setAi] = useState(""), [note, setNote] = useState(""), [time, setTime] = useState("20:00");
  useEffect(() => { recs.all().then(setAll, () => {}); void coachReady().then(setAi); }, []);
  if (!data) return null;
  if (choosing) return <Hearing done={() => setChoosing(false)} />;
  const mb = all.reduce((a, r) => a + r.blob.size, 0) / 1e6, soundOn = store.get("ui:sound", true) as boolean;

  async function turnOnAi() {
    if (prefs.ai) return prefs.put("ai", false);
    try { if (ai !== "available") { setNote("Chrome is downloading its AI model. Keep this page open."); await coachDownload((p) => setNote(`Downloading Chrome's AI model: ${Math.round(p * 100)}%`)); setAi("available"); } prefs.put("ai", true); setNote(""); }
    catch { setNote("That didn't work. Chrome needs about 22 GB of free disk space for this."); }
  }
  const reminder = () => {
    const d = data.date.replaceAll("-", ""), t = time.replace(":", "") + "00";
    void giveFile(new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Spun//EN", "BEGIN:VEVENT", `UID:spun-daily@${location.host}`, `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T${t}`, "DURATION:PT5M", "RRULE:FREQ=DAILY", "SUMMARY:Spin today's topic", `DESCRIPTION:One spin. One minute. ${location.origin}`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Spin today's topic", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n")], { type: "text/calendar" }), "spun-every-day.ics");
  };
  const exportAll = () => void giveFile(new Blob([JSON.stringify(Object.fromEntries(ORDER.map((m: string) => [m, { list: store.get("list:" + m, null), day: store.get("day:" + m, null), history: store.get("hist:" + m, []) }])), null, 2)], { type: "application/json" }), `spun-${data.date}.json`);

  return (
    <div className="page settings">
      <h1>Settings</h1>
      <Row title="Look" text="Your topics, history and streaks are the same in both."><span className="on">New look</span><a className="alt" href="/look/basic">Go back to basic</a></Row>
      <Row title="Listening" text={prefs.listen ? LISTEN[prefs.listen] : "Not chosen yet. I'll ask before your first talk."}><button className="alt" onClick={() => setChoosing(true)}>Change</button></Row>
      <Row title="Sharper feedback" text={ai === "unavailable" ? "Needs the AI model built into Chrome on a computer. This browser doesn't have it, so the built-in rules are used." : "Uses the small AI model inside Chrome to judge your point. Free, private, nothing is sent. It's a big download, once."}>{ai !== "unavailable" && ai && <Switch on={prefs.ai} flip={() => void turnOnAi()} name="Sharper feedback" />}</Row>
      {note && <p className="aside" role="status">{note}</p>}
      <Row title="Sound" text="The spindle, the strings and the beat of the loom."><Switch on={soundOn} flip={() => { prefs.put("sound", !soundOn); if (!soundOn) sound.beat("speak"); }} name="Sound" /></Row>
      <Row title="Calm motion" text="No turning, swaying or flying. Also follows your device's reduced-motion setting."><Switch on={prefs.calm} flip={() => prefs.put("calm", !prefs.calm)} name="Calm motion" /></Row>
      <Row title="Daily reminder" text="Adds a repeating reminder to your own calendar."><input type="time" aria-label="Reminder time" value={time} onChange={(e) => setTime(e.target.value)} /><button className="alt" onClick={reminder}>Add to calendar</button></Row>
      {prefs.cue && <Row title="Your plan" text={`You practise ${prefs.cue}.`}><button className="alt" onClick={() => prefs.put("cue", null)}>Change it after your next row</button></Row>}
      <Row title="Keep recordings" text={all.length ? `${all.length} on this device, ${mb < 1 ? "under 1" : Math.round(mb)} MB. They are never uploaded.` : "Kept on this device only, never uploaded. A phone can't listen and record at once, so there it records only when listening is off."}>
        <Switch on={prefs.keep} flip={() => prefs.put("keep", !prefs.keep)} name="Keep recordings" />
        {all.length > 0 && (sure ? <><button className="alt danger" onClick={() => void recs.clear().then(() => { setAll([]); setSure(false); })}>Yes, delete all {all.length} for good</button><button className="alt" onClick={() => setSure(false)}>Keep them</button></> : <button className="alt" onClick={() => setSure(true)}>Delete all</button>)}</Row>
      <Row title="Your data" text="Topics, history and streaks as one file."><button className="alt" onClick={exportAll}>Export</button></Row>
      <Row title="Account" text={data.user ? `Signed in as ${data.user.email}. ${data.syncFailed ? "The last save didn't go through; it keeps trying." : "Everything is saved."}` : "Signed out. Everything stays in this browser. Sign in to have it on every device."}>
        {data.user ? <form method="post" action="/signout"><button className="alt">Sign out</button></form> : <a className="alt" href="/signin">Sign in with Google</a>}</Row>
    </div>
  );
}
const Row = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => <section className="setting"><div><h2>{title}</h2><p>{text}</p></div><div className="acts">{children}</div></section>;
const Switch = ({ on, flip, name }: { on: boolean; flip: () => void; name: string }) => <button role="switch" aria-checked={on} aria-label={name} className="switch" onClick={flip}><i aria-hidden /><span>{on ? "On" : "Off"}</span></button>;
