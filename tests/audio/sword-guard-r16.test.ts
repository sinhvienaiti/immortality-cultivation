import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { GUARD_SOUNDS, guardMarks } from "../../src/audio/sword-guard-r16";
import { createSoundHooks, type AudioPlayback, type CardAudio } from "../../src/audio/hooks";
import type { SimEvent, World } from "../../src/content/types";

type Fx = Extract<SimEvent, { type: "skill-fx" }>;
const aegis = (tick: number, stage: Fx["stage"], k = 0): Fx => ({
  type: "skill-fx", tick, seat: 0, skill: "hoi-kiem-ho-than", stage, x: 0, z: 0, toX: 0, toZ: -11, count: 1, aegis: { castId: 1, castTick: 0, k },
});
const world = (tick: number, phase = "wave"): World => ({ tick, phase, seats: [{}] }) as unknown as World;

/** Plays a cast frame by frame; returns [mark tick, take] of every guard sound (frames show the last stepped tick). */
function play(events: readonly SimEvent[], until = 1100, phaseAt: (tick: number) => string = () => "wave", sounding = true) {
  const log: [number, string][] = [], stop = vi.fn();
  let tick = 0;
  const audio: CardAudio = { preload() {}, dispose() {}, play: card => {
    const name = card.id.replace(/^sword-(array-v3|guard-r16):/, "");
    if (name !== card.id) log.push([tick - 1, name]); else if (card.id.startsWith("kiem-")) log.push([tick - 1, card.id]);
    return Object.assign(() => { stop(); }, { isActive: () => sounding }) as AudioPlayback;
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

describe("Sword Ward r16 sound", () => {
  it("ships the three new takes and keeps the lab's 50 marks", () => {
    for (const card of GUARD_SOUNDS) expect(existsSync(new URL("../../public" + card.files![0], import.meta.url))).toBe(true);
    expect(guardMarks()).toHaveLength(50);
  });

  it("plays every mark on the lab's tick, and no legacy ward cue", () => {
    // Voices end at once here, so the mixer's voice cap never hides a mark.
    const { log } = play([aegis(0, "aegis-open"), { type: "ward", stage: "start", wardId: 1, seat: 0, origin: { x: 0, z: 0 }, charges: 3, tick: 0 }], 1100, () => "wave", false);
    expect(log).toHaveLength(50);
    const at = (name: string) => log.filter(([, n]) => n === name).map(([t]) => t);
    expect(at("fs-flyby-3")).toEqual([38]); // 0.62 s = tick 37.2
    expect(at("fs-launch")).toEqual([180, 480, 780]);
    expect(at("twin-glint-shimmer")).toEqual([174, 474, 774]);
    expect(at("ult-climax-boom")).toEqual([192, 492, 792]);
    expect([...at("fs-stake-1"), ...at("fs-stake-2"), ...at("fs-stake-4")]).toEqual([192, 492, 792]);
    expect(at("confirm-stone")).toEqual([207, 507, 807]);
    expect(at("ult-close-tail")).toEqual([216, 516, 816]);
    expect(at("twin-pearl-shimmer")).toEqual([960]);
    expect(log.filter(([, n]) => n.startsWith("kiem-"))).toEqual([]);
  });

  it("drops the marks of swords a cancel took, and cuts at match end", () => {
    const { log } = play([aegis(0, "aegis-open"), aegis(300, "aegis-cancel", 1)], 1100, () => "wave", false);
    expect(log).toHaveLength(20);
    expect(log.filter(([t]) => t > 300).map(([, n]) => n)).toEqual(["twin-pearl-shimmer"]);
    const { log: early, stop } = play([aegis(0, "aegis-open"), { type: "phase", phase: "victory", wave: 6, tick: 200, endsAtTick: -1 }], 1100, t => t >= 200 ? "victory" : "wave");
    expect(early.at(-1)![0]).toBeLessThanOrEqual(200);
    expect(stop).toHaveBeenCalled();
  });
});
