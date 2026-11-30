/**
 * View-only tints for art telegraphs, keyed by telegraph id: a boss model sets one when it picks the striker
 * (Xiangliu tints the orb lock ring by the spitting head's element). The telegraph view reads it every frame,
 * so the order the two presenters see the start event in does not matter. Never read by the sim.
 */
export const TELEGRAPH_TINTS = new Map<number, readonly [number, number, number]>();
