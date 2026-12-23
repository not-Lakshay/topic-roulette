"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { loom } from "@/lib/loom";
import { prefs, useData } from "@/lib/state";

const PAGES = [["/", "Today"], ["/cloth", "My cloth"], ["/progress", "Progress"], ["/topics", "Topics"], ["/settings", "Settings"]] as const;
/** How the threads hang on each page: where the cloth starts, how visible the threads are, how quiet they get behind text. */
const SCENES: Record<string, Parameters<typeof loom.set>[0]> = {
  "/": { vis: .62, calm: .35, spread: 9, glow: .07 },
  "/practice": { fell: 1.06, vis: .4, calm: .5, spread: 2.5, glow: .17, yc: .45, lh: .02 },
  "/cloth": { fell: .5, vis: .5, calm: .5, spread: 6, glow: .05, yc: .2, lh: .02 },
  other: { fell: 1.06, vis: .24, calm: .6, spread: .6, glow: .06, yc: .4, lh: .02 },
};

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname(), data = useData(), canvas = useRef<HTMLCanvasElement>(null);
  const calm = data ? prefs.calm : false, ground = data?.ground.hex, busy = path === "/practice";

  useEffect(() => {
    const off = loom.mount(canvas.current!);
    if (!off) document.documentElement.classList.add("no-loom");
    return off ?? undefined;
  }, []);
  useEffect(() => { loom.set(SCENES[path] ?? SCENES.other); loom.roll(0); scrollTo(0, 0); }, [path]);
  // on Today the cloth grows up from the bottom edge until it fills a strip
  const threads = data?.cloth.threads ?? 0;
  useEffect(() => {
    if (path !== "/") return;
    const fit = () => { const tabs = innerWidth <= 760 ? 62 : 0, fell = threads ? 1 - Math.min(.18, (threads * loom.cell) / innerHeight) - tabs / innerHeight : 1.06; loom.set({ fell }); document.documentElement.style.setProperty("--fell", String(fell)); };
    fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit);
  }, [path, threads]);
  useEffect(() => { if (data) loom.rows(data.cloth.bands, data.cloth.threads); }, [data?.cloth]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loom.calm(calm); document.documentElement.classList.toggle("calm", calm); }, [calm]);
  useEffect(() => { if (ground) { loom.ground(ground); document.documentElement.style.setProperty("--ground", ground); } }, [ground]);
  useEffect(() => {
    let y = scrollY;
    const pull = () => { loom.tug(scrollY - y); y = scrollY; document.documentElement.classList.toggle("scrolled", y > 24); };
    pull();
    addEventListener("scroll", pull, { passive: true });
    return () => removeEventListener("scroll", pull);
  }, []);

  return (
    <>
      <canvas ref={canvas} className="loom" aria-hidden />
      <Needle off={calm} />
      <a className="skip" href="#main">Skip to the page</a>
      <header className={busy ? "bar busy" : "bar"}>
        <Link href="/" className="brand">Spun</Link>
        {busy ? <Link href="/" className="quiet">Leave</Link> : (
          <nav aria-label="Pages">
            {PAGES.map(([href, name]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{name}</Link>)}
          </nav>
        )}
        {!busy && <Account />}
      </header>
      <main id="main">{children}</main>
    </>
  );
}

function Account() {
  const data = useData();
  if (!data) return <span className="account" />;
  if (!data.user) return <a className="account quiet" href="/signin">Sign in</a>;
  const status = data.syncing ? "Saving" : data.syncFailed ? "Not saved to your account yet, trying again" : "Saved to your account";
  return (
    <Link href="/settings" className="account" title={status}>
      <i className={data.syncing ? "dot busy" : data.syncFailed ? "dot failed" : "dot"} aria-hidden />
      <span>{(data.user.name || data.user.email).split(" ")[0]}</span><span className="unseen">{status}</span>
    </Link>
  );
}

/** The pointer pulls a short length of thread behind it. */
function Needle({ off }: { off: boolean }) {
  const path = useRef<SVGPathElement>(null);
  useEffect(() => {
    if (off || !matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    const N = 16, p = Array.from({ length: N }, () => ({ x: -99, y: -99, vx: 0, vy: 0 })); let raf = 0, x = -99, y = -99;
    const step = () => {
      raf = 0; let move = 0; p[0].x = x; p[0].y = y;
      for (let i = 1; i < N; i++) {
        const a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, len = 6.5;
        b.vx = b.vx * .86; b.vy = b.vy * .86 + .34; b.x += b.vx; b.y += b.vy;
        if (d > len) { const nx = a.x + dx / d * len, ny = a.y + dy / d * len; b.vx += (nx - b.x) * .55; b.vy += (ny - b.y) * .55; b.x = nx; b.y = ny; }
        move = Math.max(move, Math.abs(b.vx) + Math.abs(b.vy - .34));
      }
      let d = `M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
      for (let i = 1; i < N - 1; i++) d += `Q${p[i].x.toFixed(1)} ${p[i].y.toFixed(1)} ${((p[i].x + p[i + 1].x) / 2).toFixed(1)} ${((p[i].y + p[i + 1].y) / 2).toFixed(1)}`;
      path.current?.setAttribute("d", d);
      if (move > .12) raf = requestAnimationFrame(step);
    };
    const go = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; if (x < -90) p.forEach((q) => { q.x = e.clientX; q.y = e.clientY; }); x = e.clientX; y = e.clientY; raf ||= requestAnimationFrame(step); };
    const gone = () => { x = y = -99; path.current?.setAttribute("d", ""); };
    addEventListener("pointermove", go, { passive: true }); document.documentElement.addEventListener("pointerleave", gone);
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", go); document.documentElement.removeEventListener("pointerleave", gone); };
  }, [off]);
  return <svg className="needle" aria-hidden><path ref={path} /></svg>;
}
