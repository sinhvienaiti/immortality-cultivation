import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GUARD_SOUNDS, GuardCues, guardMarks } from "../../src/audio/sword-guard-r16";
import type { SimEvent } from "../../src/content/types";

type Fx = Extract<SimEvent, { type: "skill-fx" }>;
const aegis = (tick: number, stage: Fx["stage"], k = 0): Fx => ({
  type: "skill-fx", tick, seat: 0, skill: "hoi-kiem-ho-than", stage, x: 0, z: 0, toX: 0, toZ: -11, count: 1, aegis: { castId: 1, castTick: 0, k },
});
/** r16 left the game for v17 on 22/12/2026 (skill-sounds.ts) and stays in the library: its marks are read from its own cues. */
function play(events: readonly Fx[], until = 1100) {
  const log: [number, string][] = [], cues = new GuardCues();
  for (let tick = 0; tick < until; tick += 1) {
    for (const event of events) if (event.tick === tick) cues.onEvent(event);
    for (const cue of cues.advance(tick)) log.push([tick, cue.id.replace(/^sword-(array-v3|guard-r16):/, "")]);
  }
  return { log, cues };
}

describe("Sword Ward r16 sound", () => {
  it("ships the three new takes and keeps the lab's 50 marks", () => {
    for (const card of GUARD_SOUNDS) expect(existsSync(new URL("../../public" + card.files![0], import.meta.url))).toBe(true);
    expect(guardMarks()).toHaveLength(50);
  });

  it("plays every mark on the lab's tick", () => {
    const { log } = play([aegis(0, "aegis-open")]);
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
  });

  it("drops the marks of swords a cancel took, and all of them on clear", () => {
    const { log, cues } = play([aegis(0, "aegis-open"), aegis(300, "aegis-cancel", 1)]);
    expect(log).toHaveLength(20);
    expect(log.filter(([t]) => t > 300).map(([, n]) => n)).toEqual(["twin-pearl-shimmer"]);
    cues.onEvent(aegis(0, "aegis-open")); cues.clear();
    expect(cues.advance(1000)).toEqual([]);
  });
});
