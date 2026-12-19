export interface DebugEntry {
  ts: string;
  tag: string;
  detail: string;
}

const MAX_ENTRIES = 25;
const entries: DebugEntry[] = [];

export function addDebugLog(tag: string, detail: string): void {
  const now = new Date();
  const ts = now.toISOString().slice(11, 19);
  entries.push({ ts, tag, detail });
  if (entries.length > MAX_ENTRIES) {
    entries.splice(0, entries.length - MAX_ENTRIES);
  }
}

export function getDebugLogText(): string {
  return entries.map((e) => `[${e.ts}] ${e.tag}: ${e.detail}`).join('\n');
}
