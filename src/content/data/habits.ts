/** xd06 · one readable ground tell at a time, in regular open survival. */
export const HABITS = {
  version: 3, scanTicks: 15, gapTicks: 540, rangeMm: 18000, minMm: 5000,
  order: ["pounce", "tunnel", "eye", "relay", "devour"],
  rules: {
    pounce: { recoverPm: 30, species: "phong-lang", lead: 120, widthMm: 2100, leapMm: 6000, stumble: 90 },
    tunnel: { recoverPm: 15, species: "thach-thu", lead: 132, radiusMm: 3100, behindMm: 2200, slowPct: 40, slowTicks: 120 },
    eye: { recoverPm: 15, species: "nham-vien", swarm: "thach-thu", lead: 144, offsetMm: 3800, radiusMm: 1700, outerMm: 9500, hp: 8 },
    relay: { recoverPm: 15, species: "thach-thu", lead: 150, offsetMm: 3900, radiusMm: 1650, hastePct: 35, duration: 180 },
    devour: { recoverPm: 30, species: "phong-lang", lead: 180, widthMm: 2600, biteBonus: 5, duration: 300, stagger: 75 },
  },
} as const;
export type Habit = keyof typeof HABITS.rules;
