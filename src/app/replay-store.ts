/** A bounded local cache of the runner's Replay, independent of the three progress generations. */
import type { Replay } from "../content/types";
import { contentHash } from "../content/rules";
import { readReplayCache, withSaveLock, writeReplayCache, type KeyStore } from "./storage";

export const MAX_REPLAYS = 5;
export const MAX_REPLAY_BYTES = 2 * 1024 * 1024;

interface Entry {
  readonly id: string;
  readonly replay: Replay;
  readonly checksum: string;
}

function entries(text: string | null): Entry[] {
  if (!text || text.length * 2 > MAX_REPLAY_BYTES) return [];
  try {
    const rows = JSON.parse(text);
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, MAX_REPLAYS).filter(row => {
      if (!row || typeof row.id !== "string") return false;
      const { id, replay, checksum } = row;
      return replay?.header?.v === 1 && replay.header.gameId === "immortality-cultivation"
        && Array.isArray(replay.body) && Array.isArray(replay.tail) && replay.tail.length > 0
        && checksum === contentHash([id, replay]);
    });
  } catch { return []; }
}

/** Newest first. A read never runs commands, pays rewards or submits learning. */
export function loadReplays(store?: KeyStore): readonly Entry[] {
  return entries(readReplayCache(store) ?? null);
}

export async function saveReplay(id: string, source: Replay, store?: KeyStore): Promise<boolean> {
  const end = source.tail.at(-1);
  if (!end) return false;
  // A retreat mid-tick has no final mark. Keep only commands covered by the last checkpoint.
  // Only carry uses key times in hashed state. Keep the legacy redaction otherwise.
  const replay: Replay = {
    header: source.header, tail: source.tail,
    body: source.body.filter(entry => entry.tick < end.tick).map(entry => source.header.carry !== 1 && "command" in entry && (entry.command.type === "key" || entry.command.type === "golden-space")
      ? { tick: entry.tick, command: { ...entry.command, ms: 0 } } : entry),
  };
  const first = JSON.stringify({ id, replay, checksum: contentHash([id, replay]) });
  if ((first.length + 2) * 2 > MAX_REPLAY_BYTES) return false;
  return withSaveLock(() => {
    const previous = readReplayCache(store);
    if (previous === undefined) return false;
    const parts = [first];
    let length = first.length + 2;
    for (const entry of entries(previous)) {
      if (entry.id === id) continue;
      const part = JSON.stringify(entry);
      length += 1 + part.length;
      if (length * 2 > MAX_REPLAY_BYTES || parts.length === MAX_REPLAYS) break;
      parts.push(part);
    }
    while (parts.length) {
      if (writeReplayCache("[" + parts.join(",") + "]", store)) return true;
      parts.pop();
    }
    return false;
  }).catch(() => false);
}
