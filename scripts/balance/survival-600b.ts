/** Ticket 600b: read-only diagnostics. These values never enter the sim or verdict. */
export const slotTypingShares = (keys: readonly number[]): number[] => {
  const total = keys.reduce((a, b) => a + b, 0);
  return keys.map(n => total ? 100 * n / total : 0);
};
export function trialFailure(score: { timedOut: boolean; slips: number }, allowed: number): "none" | "timeout" | "errors" | "both" {
  return score.timedOut ? score.slips > allowed ? "both" : "timeout" : score.slips > allowed ? "errors" : "none";
}
