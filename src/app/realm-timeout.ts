/** Real-time deadline only; the sim receives ordinary replayable results. */
import { TALISMAN_RULES } from "../content/rules";
import type { TalismanRealm, TrialResult, World } from "../content/types";

export function createRealmTimeout(): { update(world: World, nowMs: number, send: (cmd: TrialResult) => boolean, hasResult?: (seat: number) => boolean): void } {
  let current: TalismanRealm | undefined;
  let openedAt = 0;
  const sent = new Set<number>();
  return {
    update(world, nowMs, send, hasResult) {
      const realm = world.talismans?.realm;
      if (current !== realm) { current = realm; openedAt = nowMs; sent.clear(); }
      if (!realm || nowMs < openedAt + realm.trialLimitMs + TALISMAN_RULES.team.waitExtraMs) return;
      for (const seat of realm.waitingSeats) {
        if (realm.results[seat] || hasResult?.(seat) || sent.has(seat)) continue;
        send({ type: "trial-result", seat, uid: realm.uid, accBps: 0, speedBps: 0, questionErrors: 0, slips: 0, timedOut: true, quit: false, keysDigest: "00000000" });
        sent.add(seat);
      }
    },
  };
}
