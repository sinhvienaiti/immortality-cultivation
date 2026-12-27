/** The one clock of Thiên Quan Hộ Thể, round 14 (Claude, 24/12/2026; docs/work/tasks/chuong-r14.md), read by the bell and by the foes that try it.
 * One sentence: a bright pearl pours a golden bell round him that floats and turns, demons try to break it, it shears them off with its own turning, at last the
 * pearl is struck, the bell bursts along its turn and its light goes home into him. Each line below happens BECAUSE of the one before it. 60 ticks a second. */
const T = (tick: number) => tick / 60;
/** The pearl leaves his breast … hangs in its place and takes fire. */
export const RISE = T(2), LIT = T(34);
/** Because it burns, gold melts from it and runs down … until the bell is whole. It comes to rest floating, already turning, and tolls once. */
export const POUR = T(38), LAND = T(150);
/** The foes, each after the last has failed. Lance: gathers, flies, lands. */
export const LANCE = { begin: T(140), go: T(187), hit: T(198) } as const;
/** Claw: the smoke of the broken lance rolls back, gathers, is a hand; it closes, grips: the turning stops. The bell strains back, then wrenches itself round and its edge shears the claw off; it is smoke. */
export const CLAW = { begin: T(200), close: T(226), hit: T(240), wind: T(251), shear: T(262), torn: T(273), gone: T(294) } as const;
/** Fist: the same hand, thrown up and back on its arm (from CLAW.shear), drawn back in one arc while the fingers close … held four ticks … driven down on the pearl in five: the heaviest blow. The bell
 * is driven down. */
export const MASS = { begin: T(268), hold: T(304), go: T(308), hit: T(313) } as const;
/** Everything stands still for three ticks from here (one tick after the blow); by CALL the skill has caught up, so what follows keeps its time. */
export const STILL = { at: T(314), long: T(3) } as const;
/** It cannot hold the force, so it draws it in: light and smoke run into the pearl … one dark breath. */
export const CALL = T(329), BREATH = T(362);
/** So it bursts. */
export const BURST = T(366);
/** The pearl still lives, so it calls its gold home while the last pieces still slide … all of it is in the pearl: it flashes, a ring of light goes over the
 * court and the breaks close behind it; it sinks into him; he glows for a breath. */
export const HOME = T(436), MET = T(522), SINK = T(531), GONE = T(551), END = T(574);
/** Round 15 (owner, 26/12/2026: "chiêu hộ thể nên dài và lâu hơn, khoảng 1'"): the film above is played in two halves and between them the bell STANDS. The film
 * runs to HOLD (whole, tolled, at rest; the lance not yet flown), waits there STAY seconds while the bell guards him, and goes on to its end. The lance gathers in
 * the last breath of the waiting, so the siege has the length and the look it always had. */
export const HOLD = T(186), STAY = T(3234);
/** The same marks on the clock of the rules, seconds after the cast: the light falters … the siege begins … the bell bursts, on the minute … all is home. */
export const STAND = { from: LAND, to: LANCE.begin + STAY, warn: LANCE.begin + STAY - T(240), go: HOLD + STAY } as const;
export const SHEAR_AT = CLAW.shear + STAY, BURST_AT = BURST + STAY, HOME_AT = HOME + STAY, END_AT = END + STAY;
/** While it stands: one soft toll and one wave of light every ten seconds (picture and sound only). */
export const TOLLS: readonly number[] = [1, 2, 3, 4].map(i => LAND + 10 * i);
/** The film's own time at `s` seconds after the cast. */
export const filmOf = (s: number): number => s <= HOLD ? s : Math.max(HOLD, s - STAY);

/** World metres to one of the bell's; how high its lip floats over the court (m); its turning while it stands, radians a second: one turn in eight seconds. */
export const SIZE = 1.16, HOVER = .88, TURN = .785;

/** The film has 18 lead-in frames. Bell.cast() starts its own clock at zero. */
export const tickOf = (seconds: number): number => Math.round(60 * seconds);
