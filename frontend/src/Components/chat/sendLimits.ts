import type { ApiSendLimits } from "../../services/chatService";

// The server accepts a limited number of messages and files per minute. A refused request is shown
// as an error in the browser console, so the chat counts its own sends and stops just before.
// The count is kept in localStorage so every tab of the browser shares it.

export type SendKind = "text" | "upload";

interface Entry {
  id: string;
  at: number;
  // Sent but not answered yet: it counts, and its time is set when the answer comes.
  pending?: boolean;
}

type Log = Record<SendKind, Entry[]>;

const STORAGE_KEY = "chat.sendLog";
// Extra wait on top of the server window: the server dated each send a little before we did.
const MARGIN_MS = 1500;

let limits: Record<SendKind, { max: number; windowMs: number }> = {
  text: { max: 30, windowMs: 60_000 },
  upload: { max: 15, windowMs: 10 * 60_000 },
};
let memoryLog: Log = { text: [], upload: [] };

function isEntry(value: unknown): value is Entry {
  return !!value && typeof (value as Entry).id === "string" && Number.isFinite((value as Entry).at);
}

function readLog(): Log {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Log> | null;
    if (saved) {
      memoryLog = {
        text: Array.isArray(saved.text) ? saved.text.filter(isEntry) : [],
        upload: Array.isArray(saved.upload) ? saved.upload.filter(isEntry) : [],
      };
    }
  } catch {
    // Unreadable or blocked storage: keep what this tab knows.
  }
  return memoryLog;
}

function writeLog(log: Log) {
  memoryLog = log;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(log));
  } catch {
    // Private mode or full storage: this tab is still protected.
  }
}

function stillCounted(kind: SendKind, entries: Entry[], now: number): Entry[] {
  return entries.filter((entry) => now - entry.at < limits[kind].windowMs + MARGIN_MS);
}

/** Takes the server's own count (when the chat opens, or after it refused a send anyway). */
export function syncSendLimits(server: ApiSendLimits) {
  const now = Date.now();
  const log = readLog();
  const next: Log = { text: [], upload: [] };
  for (const kind of ["text", "upload"] as const) {
    const { max, windowMs, recentAges } = server[kind];
    limits = { ...limits, [kind]: { max, windowMs } };
    const confirmed = recentAges.map((age, index) => ({ id: `server-${index}`, at: now - age }));
    // Sends still waiting for their answer may not be in the server count yet.
    const pending = log[kind].filter((entry) => entry.pending && now - entry.at < 60_000);
    next[kind] = [...confirmed, ...pending];
  }
  writeLog(next);
}

/** Reserves a place for one send, or says how long to wait. */
export function reserveSend(kind: SendKind): { ok: true; id: string } | { ok: false; waitMs: number } {
  const now = Date.now();
  const log = readLog();
  const entries = stillCounted(kind, log[kind], now);
  if (entries.length >= limits[kind].max) {
    const oldest = Math.min(...entries.map((entry) => entry.at));
    return { ok: false, waitMs: Math.max(0, oldest + limits[kind].windowMs + MARGIN_MS - now) };
  }
  const id = `${now}-${Math.random().toString(36).slice(2)}`;
  writeLog({ ...log, [kind]: [...entries, { id, at: now, pending: true }] });
  return { ok: true, id };
}

/**
 * Room for `wanted` sends at once (several files sent together): how many can start now,
 * and how long until all `wanted` can. waitMs is Infinity when `wanted` is over the limit itself.
 */
export function sendRoom(kind: SendKind, wanted: number): { left: number; waitMs: number; max: number } {
  const now = Date.now();
  const entries = stillCounted(kind, readLog()[kind], now).sort((a, b) => a.at - b.at);
  const { max, windowMs } = limits[kind];
  const left = Math.max(0, max - entries.length);
  if (wanted <= left) return { left, waitMs: 0, max };
  if (wanted > max) return { left, waitMs: Infinity, max };
  // The oldest sends leave the window first: wait until enough of them are gone.
  const lastToExpire = entries[wanted - left - 1];
  return { left, waitMs: Math.max(0, lastToExpire.at + windowMs + MARGIN_MS - now), max };
}

/** counted: the server counted this send (it was saved, or the answer was lost on the way). */
export function finishSend(kind: SendKind, id: string, counted: boolean) {
  const log = readLog();
  const entries = counted
    ? log[kind].map((entry) => (entry.id === id ? { id, at: Date.now() } : entry))
    : log[kind].filter((entry) => entry.id !== id);
  writeLog({ ...log, [kind]: entries });
}
