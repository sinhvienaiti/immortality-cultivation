// Source: coiling-dragon/APPROVED-five-r2/coiling-dragon.ts (seconds, 60 Hz).
export const GO = 110 / 60, TRAVEL = 7.4, HIT = GO + TRAVEL, END = HIT + 5.9;
export const RING = 8.2, BLAST = 14, COIL = 2.2, DIVE = .3, CONTACT = 1.5;
export const tick = (s: number) => Math.round(60 * s);
export const turns: number[] = [];
for (let s = GO + COIL; s < HIT - DIVE; s += CONTACT) turns.push(tick(s));
