import { NextResponse } from "next/server";

/** Remember which version of the site this browser wants. next.config.ts reads the cookie. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const basic = (await params).name === "basic";
  // A relative Location keeps working behind any host or proxy.
  const res = new NextResponse(null, { status: 303, headers: { location: "/", "cache-control": "no-store" } });
  res.cookies.set("look", basic ? "basic" : "new", { path: "/", maxAge: 31536000, sameSite: "lax" });
  return res;
}
