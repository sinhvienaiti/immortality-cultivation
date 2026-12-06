import type { Phase } from "../content/types";

/** Page-session active play time; overdue reminders wait for a safe phase. */
export function createRestReminder({ everyMs = 30 * 60_000 } = {}): {
  add(dtMs: number): void;
  take(phase: Phase): boolean;
  readonly playedMs: number;
} {
  let playedMs = 0;
  let nextAt = everyMs;
  return {
    add(dtMs) { playedMs += dtMs; },
    take(phase) {
      if (playedMs < nextAt || (phase !== "prep" && phase !== "break")) return false;
      nextAt = (Math.floor(playedMs / everyMs) + 1) * everyMs;
      return true;
    },
    get playedMs() { return playedMs; },
  };
}
