import { expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { CleaveCues } from "../../src/audio/cloudpiercer-v3";
import { createSoundHooks, type CardAudio } from "../../src/audio/hooks";
import type { SimEvent, World } from "../../src/content/types";

it("tracks both r8 casts independently through dropped frames, including the slash at contact", () => {
  const cues = new CleaveCues();
  cues.open(10);
  expect(cues.advance(10).map(c => c.id)).toEqual(["sword-array-v3:ult-preverb-swell"]);
  cues.open(28);
  expect(cues.advance(81).map(c => c.id.split(":")[1])).toEqual(["fs-hum", "fs-whoosh-2", "ult-preverb-swell", "fs-hum"]);
  expect(cues.advance(82).map(c => [c.id.split(":")[1], c.rate])).toEqual([
    ["qislash-1", .86], ["fs-stake-1", .9], ["ult-climax-boom", 1], ["boss-phase-shockwave", 1],
  ]);
  expect(cues.advance(82)).toHaveLength(0);
  expect(cues.advance(130)).toHaveLength(7);
});

it("plays eight takes on the sim clock, never the old line sound, and cuts the voices at match end", () => {
  const line: SimEvent = { type: "skill-fx", stage: "line", skill: "nhat-tuyen-xuyen-van", tick: 0, seat: 0,
    x: 0, z: 0, toX: 0, toZ: -14, count: 1 };
  for (const end of [65, 103]) {
    const sounds: number[] = [], stop = vi.fn();
    const w = { tick: 0, phase: "wave", seats: [{}] } as unknown as World;
    const audio: CardAudio = { preload() {}, dispose() {}, play(card) {
      expect(card.id).not.toBe("kiem-line");
      if (card.id.includes("sword-array-v3:") || card.id.includes("crescent-w1:")) sounds.push(w.tick - 1);
      return Object.assign(() => stop(), { isActive: () => true });
    } };
    const hooks = createSoundHooks({ audio });
    for (let t = 0; t <= 120; t++) {
      w.tick = t + 1;
      if (t === end) w.phase = "victory";
      hooks.onEvents(t === 0 ? [line] : t === end ? [{ type: "phase", tick: t, wave: 6, phase: "victory", endsAtTick: -1 }] : [], w);
      hooks.frame(w, { now: t * 1000 / 60, alpha: 0, dt: 1 / 60, worldDt: 1 / 60 } as FrameInfo);
    }
    expect(sounds).toEqual([0, 14, 60, 72, 72, 72, 72, 102].filter(t => t < end));
    expect(stop).toHaveBeenCalled();
    hooks.dispose();
  }
});
