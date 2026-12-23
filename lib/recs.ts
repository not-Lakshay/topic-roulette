/** Recordings and transcripts. They live in this browser (IndexedDB) and are never uploaded. */
import type { Mode } from "./modes.ts";

export type Rec = { id: string; at: number; date: string; mode: Mode; item: string; kind: "audio" | "video"; blob: Blob; sec: number; text: string; v: string; wpm?: number; fillers?: number };
let db: Promise<IDBDatabase> | null = null;
const open = () => (db ??= new Promise((ok, no) => {
  const r = indexedDB.open("spun", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("recs", { keyPath: "id" });
  r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); };
}));
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const t = (await open()).transaction("recs", mode), r = f(t.objectStore("recs"));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
}
export const recs = {
  async put(r: Rec) { await run("readwrite", (s) => s.put(r)); void navigator.storage?.persist?.(); }, // ask the browser not to clear them
  get: (id: string) => run<Rec | undefined>("readonly", (s) => s.get(id)),
  all: async () => (await run<Rec[]>("readonly", (s) => s.getAll())).sort((a, b) => a.at - b.at),
  remove: (id: string) => run("readwrite", (s) => s.delete(id)),
  clear: () => run("readwrite", (s) => s.clear()),
};
export const fileName = (r: Pick<Rec, "date" | "item" | "blob">) =>
  `${r.date}-${r.item.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}.${/mp4/.test(r.blob.type) ? (r.blob.type.startsWith("audio") ? "m4a" : "mp4") : "webm"}`;
/** Hand the file to the person: the share sheet on a phone, a download on a computer. */
export async function giveFile(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  if (/Android|iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
