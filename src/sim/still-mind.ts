/** NGO_DAO_CANH §5.3b: talisman-only, integer, replay-owned stationary defence. */
import { TALISMAN_RULES } from "../content/rules";
import type { SimEvent, StillMindSeat, World } from "../content/types";
import { emit } from "./events";
import { dist2, mmToU, within } from "./fixed";
import { pushBeast } from "./survival-seek";

const R = TALISMAN_RULES.stillMind;

/** Relax and learn intentionally use the balanced defence and push cadence. */
function stillMindPreset(world: World): "balanced" | "challenge" {
  return world.preset === "challenge" ? "challenge" : "balanced";
}

/** Observe sim output at emission, so a final key or dash also counts in its own tick. */
export function initStillMind(world: World): void {
  if (!world.talismans || !world.heroes) return;
  world.stillMind = world.heroes.map(h => ({ stillTicks: 0, layers: 0, moveTicks: 0, pulseTick: -1,
    x: h.x, z: h.z, typingTick: -R.typingTicks, dashTick: -1, sampledTick: -1,
    strikeTick: -1, strikeLayers: 0, previousTick: -1, previousLayers: 0 }));
  const push = world.events.push.bind(world.events);
  world.events.push = (event: SimEvent): void => {
    observe(world, event);
    push(event);
  };
}

function lose(world: World, seat: number, s: StillMindSeat): void {
  const had = s.layers;
  s.layers = 0; s.stillTicks = 0; s.moveTicks = 0; s.pulseTick = -1;
  if (s.strikeTick === world.tick) s.strikeLayers = 0;
  if (had > 0) emit(world, { type: "still-mind", seat, stage: "lost", layers: 0 });
}

function observe(world: World, e: SimEvent): void {
  if (!world.talismans || !("seat" in e)) return;
  const s = world.stillMind?.[e.seat];
  if (!s) return;
  if (e.type === "word-progress" && e.result !== "back") {
    const word = world.words.live[e.word];
    if (word?.seat === e.seat && word.kind === "slot" && word.slot !== null && word.slot >= 1 && word.slot <= 4) s.typingTick = e.tick;
  } else if (e.type === "cast" && typeof e.slot === "number" && e.slot >= 1 && e.slot <= 4) s.typingTick = e.tick;
  else if (e.type === "talisman-cast" && e.talisman === "radiant-step") {
    s.dashTick = e.tick;
    lose(world, e.seat, s);
  }
}

/** Runs once after this tick's casts, before incoming melee/telegraphs. */
export function stepStillMind(world: World): void {
  if (!world.talismans || !world.stillMind || !world.heroes) return;
  for (let index = 0; index < world.heroes.length; index++) {
    const hero = world.heroes[index]!, seat = world.seats[index]!.seat, s = world.stillMind[seat]!;
    if (s.sampledTick === world.tick) continue;
    const d2 = dist2(s.x, s.z, hero.x, hero.z);
    const moving = d2 >= mmToU(1) * mmToU(1);
    s.x = hero.x; s.z = hero.z; s.sampledTick = world.tick;
    const jumping = d2 > mmToU(R.dashJumpMm) * mmToU(R.dashJumpMm);
    const dashing = jumping || world.tick - s.dashTick < R.dashTicks && s.dashTick >= 0;
    const active = world.phase === "wave" || world.phase === "boss";
    if (dashing || !active || world.seats[index]!.downUntil > world.tick) lose(world, seat, s);
    else if (moving) {
      s.stillTicks = 0;
      s.moveTicks = Math.min(R.moveTicks + R.graceTicks, s.moveTicks + 1);
      if (s.moveTicks >= R.moveTicks + R.graceTicks) lose(world, seat, s);
    } else {
      s.moveTicks = 0;
      if (world.tick - s.typingTick < R.typingTicks) {
        s.stillTicks = Math.min(R.firstTicks + R.layerTicks * 2, s.stillTicks + 1);
        const layers = s.stillTicks < R.firstTicks ? 0 : Math.min(3, 1 + Math.floor((s.stillTicks - R.firstTicks) / R.layerTicks));
        if (layers > s.layers) {
          s.layers = layers;
          if (layers === 3) s.pulseTick = world.tick + R.pulseTicks[stillMindPreset(world)];
          emit(world, { type: "still-mind", seat, stage: "layer", layers });
        }
        if (s.layers === 3 && world.tick >= s.pulseTick) {
          for (const beast of world.beasts.list) if (beast.alive && within(hero.x, hero.z, beast.x, beast.z, mmToU(R.pushRadiusMm))) {
            pushBeast(world, beast, hero, mmToU(R.pushMm));
          }
          s.pulseTick = world.tick + R.pulseTicks[stillMindPreset(world)];
          emit(world, { type: "still-mind", seat, stage: "pulse", layers: 3 });
        }
      } else s.stillTicks = 0;
    }
    s.previousTick = s.strikeTick; s.previousLayers = s.strikeLayers;
    s.strikeTick = world.tick; s.strikeLayers = s.layers;
  }
}

/** The local layer pays the preceding strike before this tick moves or changes layers. */
export function stillMindReduction(world: World, seat: number, tick: number): number {
  if (!world.talismans) return 0;
  const s = world.stillMind?.[seat];
  if (!s) return 0;
  const layers = tick === s.strikeTick ? s.strikeLayers : tick === s.previousTick ? s.previousLayers : s.layers;
  return R.reductionPm[stillMindPreset(world)][layers] ?? 0;
}
