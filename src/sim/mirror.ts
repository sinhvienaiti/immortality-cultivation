/**
 * Mirror Selves: while they stand, every slot skill the hero casts, and every word's own swords, are cast again by each self, a few ticks later, from its own ground and
 * for a share of the damage. An echo spends nothing, starts no cooldown and is never echoed. Skills that can only play once at a time
 * (the ward, Myriad Swords, the ice rain) are not echoed yet: `ECHOED` names those that are.
 */
import type { Cast, MirrorEffect, MirrorFx, SkillDef, SkillEffect, World } from "../content/types";
import { emit } from "./events";
import { mmToU, mulDiv, uToM } from "./fixed";

export interface MirrorState {
  readonly id: number;
  readonly castTick: number;
  readonly seat: number;
  readonly skill: string;
  readonly effect: Pick<MirrorEffect, "arriveTick" | "untilTick">;
  /** What the selves still have to cast. */
  readonly due: { readonly tick: number; readonly cast: Cast }[];
}
declare module "../content/types" {
  interface SkillsState { mirrors?: MirrorState[] }
}
const ECHOED: ReadonlySet<SkillEffect["kind"]> = new Set<SkillEffect["kind"]>(["forge", "crescent-barrage", "line-volley"]);

function tell(world: World, state: MirrorState, mirror: MirrorFx): void {
  const hero = world.heroes?.[world.seats.findIndex((row) => row.seat === state.seat)] ?? { x: 0, z: 0 };
  emit(world, { type: "skill-fx", seat: state.seat, skill: state.skill, stage: mirror.stage, x: uToM(hero.x), z: uToM(hero.z), toX: uToM(hero.x), toZ: uToM(hero.z), count: 3, mirror });
}
const at = (state: MirrorState) => ({ castId: state.id, castTick: state.castTick });

export function resolveMirror(world: World, cast: Cast, def: SkillDef): boolean {
  if (def.effect.kind !== "mirror" || world.skills.mirrors?.some((row) => row.seat === cast.seat)) return false;
  const { arriveTick, untilTick } = def.effect;
  const state: MirrorState = { id: world.skills.nextId++, castTick: world.tick, seat: cast.seat, skill: def.id, effect: { arriveTick, untilTick }, due: [] };
  (world.skills.mirrors ??= []).push(state);
  tell(world, state, { stage: "mirror-open", ...at(state), untilTick: world.tick + untilTick });
  return true;
}

/** `cast` was resolved by the hero: his selves take it up. `def` is the mirror skill's row. */
export function echoCast(world: World, cast: Cast, kind: SkillEffect["kind"], def: SkillDef): void {
  if (cast.echo !== undefined || !ECHOED.has(kind) || def.effect.kind !== "mirror") return;
  const state = world.skills.mirrors?.find((row) => row.seat === cast.seat), age = world.tick - (state?.castTick ?? 0);
  if (state === undefined || age < state.effect.arriveTick || age >= state.effect.untilTick) return;
  const { selves, damagePm } = def.effect;
  selves.forEach((self, i) => state.due.push({ tick: world.tick + self.delay, cast: {
    ...cast, aim: null, slotDamagePm: mulDiv(cast.slotDamagePm ?? 1000, damagePm, 1000), slotSizePm: cast.slotSizePm ?? 1000, echo: { i, dx: mmToU(self.xMm), dz: mmToU(self.zMm) },
  } }));
  tell(world, state, { stage: "mirror-call", ...at(state), delays: selves.map((self) => self.delay) });
}

/** `again` resolves an echo (skills.ts). They leave once their time is up and their last cast is out. */
export function stepMirrors(world: World, again: (cast: Cast) => void): void {
  const rows = world.skills.mirrors;
  if (rows === undefined) return;
  let keep = 0;
  for (const state of rows) {
    for (const item of state.due.filter((row) => row.tick <= world.tick)) again(item.cast);
    const rest = state.due.filter((row) => row.tick > world.tick);
    state.due.length = 0; state.due.push(...rest);
    if (world.tick - state.castTick >= state.effect.untilTick && rest.length === 0) tell(world, state, { stage: "mirror-close", ...at(state) });
    else rows[keep++] = state;
  }
  rows.length = keep;
}

export function cancelMirrors(world: World): void {
  for (const state of world.skills.mirrors ?? []) tell(world, state, { stage: "mirror-close", ...at(state) });
  if (world.skills.mirrors) world.skills.mirrors.length = 0;
}
