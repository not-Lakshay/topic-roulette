"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Band } from "@/lib/draft";
import { loom } from "@/lib/loom";
import { LENGTH, MODES_INFO, topicOf, type Ev } from "@/lib/modes";
import { giveFile, recs, type Rec } from "@/lib/recs";
import { useData, type Data } from "@/lib/state";
import { Player } from "../player";
import { niceDate } from "./dates";

const words = (e: Ev) => topicOf(e.mode, e.item).text as string;

export default function Cloth() {
  const data = useData(), [open, setOpen] = useState<Ev | null>(null), [list, setList] = useState(false), [flat, setFlat] = useState(false), head = useRef<HTMLDivElement>(null);
  const bands = data?.cloth.bands ?? [], C = loom.cell, height = (data?.cloth.threads ?? 0) * C;

  // the canvas stays put; scrolling moves the cloth through it
  useEffect(() => {
    if (!data || list) { loom.set({ fell: 1.06 }); loom.jump(); return; }
    const move = () => { const top = head.current ? head.current.offsetHeight : 300, y = top - scrollY; loom.set({ fell: Math.max(0, y) / innerHeight }); loom.jump(); loom.roll(Math.max(0, -y)); };
    move(); addEventListener("scroll", move, { passive: true }); addEventListener("resize", move);
    return () => { removeEventListener("scroll", move); removeEventListener("resize", move); };
  }, [data, list]);
  useEffect(() => { if (document.documentElement.classList.contains("no-loom")) { setFlat(true); setList(true); } }, []); // no graphics here: the list says it all
  if (!data) return null;
  const n = data.rows.length, first = data.rows.find((r) => r.date)?.date;

  return (
    <div className="cloth">
      <div ref={head} className="cloth-head">
        <h1>{n === 0 ? "Nothing woven yet" : n === 1 ? "One row" : `${n} rows`}</h1>
        <p className="lead">{n === 0 ? "Every topic you finish becomes a row here, and it stays."
          : <>{first && `Since ${niceDate(first)}. `}{data.days.days} {data.days.days === 1 ? "day" : "days"} of practice{data.days.mended.length > 0 && `, ${data.days.mended.length} mended`}. {LENGTH - (n % LENGTH)} to go until {n < LENGTH ? "your first length is" : "this length is"} finished.</>}</p>
        <p className="acts">
          {!data.now.done.length && <Link className="go" href="/">{n ? "Weave today's row" : "Spin the first one"}</Link>}
          {n > 0 && !flat && <button className={data.now.done.length ? "go" : "alt"} onClick={async () => { const b = await loom.picture(); if (b) await giveFile(b, `my-cloth-${n}-rows.png`); }}>Save a picture</button>}
          {data.events.length > 0 && !flat && <button className="alt" aria-pressed={list} onClick={() => setList(!list)}>{list ? "Show the cloth" : "Show as a list"}</button>}
        </p>
      </div>
      {list ? <History data={data} open={setOpen} /> : (
        <ol className="bands" style={{ height }}>
          {bands.map((b, i) => <BandRow key={b.ev.id} b={b} cell={C} fresh={i === 0 || bands[i - 1].ev.date !== b.ev.date} open={() => setOpen(b.ev)} />)}
        </ol>
      )}
      {open && <Detail e={open} close={() => setOpen(null)} />}
    </div>
  );
}

function BandRow({ b, cell, fresh, open }: { b: Band; cell: number; fresh: boolean; open: () => void }) {
  return (
    <li style={{ top: b.top * cell, height: b.threads * cell, "--dye": MODES_INFO[b.ev.mode]?.dye } as React.CSSProperties}>
      <button onClick={open} aria-label={`${niceDate(b.ev.date)}, ${MODES_INFO[b.ev.mode]?.name}: ${words(b.ev)}`}>
        {fresh && <time dateTime={b.ev.date || undefined}>{b.ev.date ? new Date(b.ev.date + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "–"}</time>}
        <span>{words(b.ev)}</span>
      </button>
    </li>
  );
}

const RESULT = { ok: "Done", no: "Skipped" } as const;
function History({ data, open }: { data: Data; open: (e: Ev) => void }) {
  const byDay = useMemo(() => { const m = new Map<string, Ev[]>(); for (const e of data.events) m.set(e.date, [...(m.get(e.date) ?? []), e]); return [...m]; }, [data.events]);
  return (
    <div className="history">
      {byDay.map(([d, list]) => (
        <section key={d}><h2>{niceDate(d)}</h2><ul>
          {list.map((e) => <li key={e.id} data-status={e.status ?? "open"} style={{ "--dye": MODES_INFO[e.mode]?.dye } as React.CSSProperties}><button onClick={() => open(e)}><b>{MODES_INFO[e.mode]?.name}</b><span>{words(e)}</span><em>{e.status ? RESULT[e.status] : e.x?.taken ? "Under way" : "Not done"}</em></button></li>)}
        </ul></section>
      ))}
    </div>
  );
}

function Detail({ e, close }: { e: Ev; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [rec, setRec] = useState<Rec | null | undefined>(undefined), x = e.x ?? {}, M = MODES_INFO[e.mode];
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); }, []); // every way out is the dialog's own close(), which hands the focus back
  useEffect(() => { recs.get(e.id).then((r) => setRec(r ?? null), () => setRec(null)); }, [e.id]);
  const link = x.link && /^https?:\/\//i.test(x.link) ? x.link : null;
  const facts = [x.k === "tiny" && "30-second version", x.sec && x.k !== "tiny" && `${x.sec} seconds`, x.wpm && `${x.wpm} words a minute`, x.fillers !== undefined && `${x.fillers} fillers a minute`, x.feel && { rough: "Felt rough", ok: "Felt fine", good: "Felt good" }[x.feel]].filter(Boolean);
  return (
    <dialog ref={box} className="detail" style={{ "--dye": M.dye } as React.CSSProperties} onClose={close} onClick={(ev) => ev.target === box.current && box.current.close()}>
      <div>
        <div className="tag"><span>{M.name}, {niceDate(e.date)}</span><strong>{words(e)}</strong></div>
        <p className="aside">{e.status === "ok" ? M.yarn : e.status === "no" ? "Skipped. It comes back on its own." : "Picked, not done."}</p>
        {facts.length > 0 && <p>{facts.join(" · ")}</p>}
        {link && <p><a href={link} target="_blank" rel="noreferrer">{link.replace(/^https?:\/\//, "").slice(0, 60)}</a></p>}
        {x.note && <p>“{x.note}”</p>}
        {x.missed && <p>Left out of the design: {x.missed}.</p>}
        {rec && <Player rec={rec} />}
        {rec === null && (x.wpm || x.v) && <p className="aside">The recording isn&apos;t on this device.</p>}
        <p className="acts"><button className="go" onClick={() => box.current!.close()}>Close</button><button className="alt" onClick={async (ev) => { const b = ev.currentTarget; await navigator.clipboard.writeText(`${location.origin}/?m=${e.mode}&t=${encodeURIComponent(e.item)}`); b.textContent = "Link copied"; }}>Copy a link to this topic</button></p>
      </div>
    </dialog>
  );
}
