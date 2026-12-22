import { auth } from "@/auth";
import { loadUser, saveUser, TooLargeError } from "@/lib/db";
import { cleanEvents, cleanState, MAX_EVENTS_PER_SAVE } from "@/lib/merge";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await loadUser(session.user.email));
}

/** Body: { state: only the keys that changed, events: only the spins that changed }. Replies with the merged result. */
export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: { state?: unknown; events?: unknown } | null;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  // Tabs still running the old page send their whole state; refuse that so they can't overwrite newer data.
  if (!body || typeof body !== "object" || !("state" in body) || !Array.isArray(body.events)) return NextResponse.json({ error: "bad state" }, { status: 400 });
  if (body.events.length > MAX_EVENTS_PER_SAVE) return NextResponse.json({ error: "too many events" }, { status: 413 });
  try {
    await saveUser(session.user.email, session.user.name ?? null, cleanState(body.state), cleanEvents(body.events));
  } catch (e) {
    if (e instanceof TooLargeError) return NextResponse.json({ error: "too large" }, { status: 413 });
    throw e;
  }
  return NextResponse.json(await loadUser(session.user.email));
}
