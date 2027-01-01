/** A bounded local cache of the runner's Replay, independent of the three progress generations. */
import type { Replay } from "../content/types";
import { contentHash } from "../content/rules";
import { migrate, readReplayCache, rewardStore, withSaveLock, writeReplayCache, type KeyStore, type SaveV2 } from "./storage";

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

interface RetryOrder {
  readonly endedMs: number;
  readonly prior?: ReadonlySet<string>;
}

// Read under the replay lock: another page can finish between settlement and
// this write. loadKey would also apply in-memory operations and may quarantine.
function laterFinishes(id: string, retry: RetryOrder, store?: KeyStore) {
  const { read } = rewardStore(store);
  let latest: SaveV2 | undefined;
  for (const key of ["save", "save.bak", "save.bak2"]) {
    const text = read(key);
    const save = text && migrate("save", text, true);
    if (save && (!latest || save.revision > latest.revision)) latest = save;
  }
  const later = new Set<string>();
  if (retry.endedMs > 0 && latest?.recent.some(m => m.id === id && m.endedMs === retry.endedMs)) {
    for (const row of latest.recent) {
      if (row.endedMs > retry.endedMs && !retry.prior?.has(row.id)) later.add(row.id);
    }
  }
  return later;
}

export async function saveReplay(id: string, source: Replay, store?: KeyStore,
  ahead?: ReadonlySet<string>, retry?: RetryOrder): Promise<boolean> {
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
    const rows = entries(previous);
    // Preserve cache order and the existing move-to-front rule for explicit replacements.
    let index = 0;
    if (retry && rows.length) {
      const later = laterFinishes(id, retry, store);
      // A promoted entry can precede a newer match. Protect the whole prefix
      // through that match, including when a quota failure truncates the tail.
      let kept = 0;
      for (const row of rows) {
        if (row.id === id) continue;
        kept++;
        if (ahead?.has(row.id) || later.has(row.id)) index = kept;
      }
    } else if (ahead?.size && !rows.some(row => row.id === id)) {
      for (const row of rows) {
        if (!ahead.has(row.id)) break;
        index++;
      }
    }
    const parts: string[] = [];
    let length = first.length + 2;
    for (const entry of rows) {
      if (entry.id === id) continue;
      const part = JSON.stringify(entry);
      length += 1 + part.length;
      if (length * 2 > MAX_REPLAY_BYTES || parts.length === MAX_REPLAYS - 1) break;
      parts.push(part);
    }
    // Never sacrifice a newer replay to fit a delayed one, even on quota retries.
    if (parts.length < index) return false;
    parts.splice(index, 0, first);
    while (parts.length > index) {
      if (writeReplayCache("[" + parts.join(",") + "]", store)) return true;
      parts.pop();
    }
    return false;
  }).catch(() => false);
}
