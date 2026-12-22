import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { ARRAY_SOUNDS } from "../../src/audio/sword-array-v3";
import { createSoundHooks, type AudioPlayback, type CardAudio } from "../../src/audio/hooks";
import type { SimEvent, World } from "../../src/content/types";

type Fx = Extract<SimEvent, { type: "skill-fx" }>;
const open: Fx = {
  type: "skill-fx", tick: 0, seat: 0, skill: "lac-kiem-tran", stage: "zone-open",
  x: 0, z: 0, toX: 0, toZ: -10, count: 0,
  array: { castTick: 0, castId: 1, stakes: [{ x: 360000, z: -600000, angleDeg: 0 }] },
};
const world = (tick: number, phase = "wave"): World => ({ tick, phase, seats: [{}] }) as unknown as World;

/** Plays a whole cast frame by frame and returns [tick, take] of every array sound, and its stop calls. */
function play(events: readonly SimEvent[], until = 540, phaseAt: (tick: number) => string = () => "wave") {
  const log: [number, string][] = [], stop = vi.fn();
  let tick = 0;
  const audio: CardAudio = { preload() {}, dispose() {}, play: card => {
    if (card.id.startsWith("sword-array-v3:")) log.push([tick, card.id.slice("sword-array-v3:".length)]); else if (card.id.startsWith("kiem-")) log.push([tick, card.id]);
    return Object.assign(() => { stop(); }, { isActive: () => true }) as AudioPlayback;
  } };
  const hooks = createSoundHooks({ audio });
  const w = world(0) as { tick: number; phase: string };
  for (tick = 0; tick < until; tick += 1) {
    w.tick = tick; w.phase = phaseAt(tick);
    hooks.onEvents(events.filter(e => e.tick === tick), w as unknown as World);
    hooks.frame(w as unknown as World, { now: tick * 1000 / 60, alpha: 0, dt: 1 / 60, worldDt: 1 / 60 } as unknown as FrameInfo);
  }
  hooks.dispose();
  return { log, stop };
}

describe("xa158c r7 sound", () => {
  it("uses recorded takes on all 32 marks, with no legacy zone cue", () => {
    for (const card of ARRAY_SOUNDS) expect(existsSync(new URL("../../public" + card.files![0], import.meta.url))).toBe(true);
    const { log } = play([open]);
    expect(log).toHaveLength(32);
    const at = (prefix: string) => log.filter(([, name]) => name.startsWith(prefix)).map(([t]) => t);
    expect(at("fs-whoosh-4")).toEqual([48, 50, 52, 54, 56, 58]);
    expect(at("fs-stake-")).toEqual([84, 86, 88, 90, 92, 94]);
    expect(at("guard-body")).toEqual(Array.from({length: 10}, (_, i) => 96 + i * 30));
    expect(at("ult-climax-boom")).toEqual([384]);
    expect(at("twin-pearl-shimmer")).toEqual([480]);
    expect(at("kiem-")).toEqual([]);
  });
  it("cuts outstanding voices and later pulses at match end", () => {
    const { log, stop } = play([open, { type: "phase", phase: "victory", wave: 6, tick: 100, endsAtTick: -1 }], 540, t => t >= 100 ? "victory" : "wave");
    expect(log.at(-1)).toEqual([96, "guard-body"]);
    expect(stop).toHaveBeenCalled();
  });
});
