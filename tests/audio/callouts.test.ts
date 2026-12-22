import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { busLevel, calloutFor, CALLOUT_DUCK, createSoundHooks, DEFAULT_SOUND_LEVELS, type AudioPlayback, type AudioPlayOptions } from "../../src/audio/hooks";
import { CALLOUT_SOUNDS } from "../../src/audio/catalog";
import type { LocalState, SimEvent, World } from "../../src/content/types";

/** xa108: the four approved callouts play from existing sim events, own seat only, one at a time. */

const cast = (tick: number, slot: 1 | 2 | 3 | 4 | 5, seat = 0, state: "resolved" | "held" = "resolved"): SimEvent =>
  ({ type: "cast", tick, state, seat, slot, actionId: tick, wordId: "w", origin: { x: 0, z: 0 } }) as SimEvent;
const ult = (tick: number, seat = 0): SimEvent =>
  ({ type: "skill-fx", tick, seat, skill: "ult", stage: "ultimate", x: 0, z: 0, toX: 0, toZ: 0, count: 1 }) as SimEvent;
const world = (twin = false, guard: "dash" | "ward" = "dash") => ({
  tick: 0, seats: [{ loadout: { guard } }, { loadout: { guard } }], beasts: { list: [] },
  skills: twin ? { twinPearl: { casts: [] } } : {},
}) as unknown as World;
const info = (now: number): FrameInfo => ({ dt: 1 / 60, worldDt: 1 / 60, alpha: 0, now, local: {} as LocalState });

/** A fake sink whose playbacks stay active until `end` (ms of the test clock). */
function fixture(reduced = false) {
  let clock = 0;
  const played: { id: string; options: AudioPlayOptions; stopped: boolean }[] = [];
  const hooks = createSoundHooks({ reduced: () => reduced, audio: { preload() {}, dispose() {}, play(card, options = {}) {
    if (!card.id.startsWith("callout-")) return undefined;
    const entry = { id: card.id, options, stopped: false }, end = clock + card.lengthMs;
    played.push(entry);
    return Object.assign(() => { entry.stopped = true; }, { isActive: () => !entry.stopped && clock < end, durationMs: card.lengthMs }) as AudioPlayback;
  } } });
  const step = (events: SimEvent[], w: World, now: number) => { clock = now; hooks.onEvents(events, w); hooks.frame(w, info(now)); };
  return { hooks, played, step };
}

describe("xa108 callouts", () => {
  it("maps existing events to the four ids for the own seat only", () => {
    expect(calloutFor(cast(1, 1), 0, world())).toBe("callout-k1");
    expect(calloutFor(cast(1, 3), 0, world())).toBe("callout-dash");
    expect(calloutFor(cast(1, 3), 0, world(false, "ward"))).toBeNull();
    expect(calloutFor(ult(1), 0, world())).toBe("callout-ult");
    expect(calloutFor(cast(1, 2), 0, world(true))).toBe("callout-twin");
    expect(calloutFor(cast(1, 2), 0, world(false))).toBeNull();
    expect(calloutFor(cast(1, 1, 0, "held"), 0, world())).toBeNull();
    for (const e of [cast(1, 1, 1), cast(1, 3, 1), ult(1, 1), cast(1, 2, 1)]) expect(calloutFor(e, 0, world(true))).toBeNull();
  });

  it("ships two mastered takes per id on the voice (pronunciation) bus at top priority", () => {
    expect(CALLOUT_SOUNDS.map(card => card.id)).toEqual(["callout-k1", "callout-dash", "callout-ult", "callout-twin"]);
    for (const card of CALLOUT_SOUNDS) {
      expect(card.bus).toBe("pronunciation");
      expect(card.priority).toBe(1);
      expect(card.files).toHaveLength(2);
      expect(card.pitch).toEqual([.98, 1.02]);
    }
  });

  it("does not play for another seat", () => {
    const { hooks, played, step } = fixture();
    step([cast(1, 1, 1), ult(2, 1), cast(3, 3, 1)], world(), 1000);
    expect(played).toEqual([]);
    hooks.dispose();
  });

  it("holds k1 to once per 4 s and dash to once per 3 s of sim time", () => {
    const { hooks, played, step } = fixture(), w = world();
    step([cast(0, 1)], w, 0);
    step([cast(200, 1)], w, 5000);
    step([cast(240, 1)], w, 10000);
    step([cast(300, 3)], w, 15000);
    step([cast(470, 3)], w, 20000);
    step([cast(480, 3)], w, 25000);
    expect(played.map(p => p.id)).toEqual(["callout-k1", "callout-k1", "callout-dash", "callout-dash"]);
    hooks.dispose();
  });

  it("never stacks two callouts; only a higher rank cuts the sounding one", () => {
    const { hooks, played, step } = fixture(), w = world(true);
    step([cast(0, 3)], w, 0);                 // dash starts
    step([cast(10, 1)], w, 200);              // k1 is lower: dropped
    step([ult(20)], w, 400);                  // ult cuts dash
    step([ult(30), cast(40, 2)], w, 600);     // a second ult volley and twin: equal rank, dropped
    expect(played.map(p => p.id)).toEqual(["callout-dash", "callout-ult"]);
    expect(played[0]!.stopped).toBe(true);
    step([cast(400, 2)], w, 5000);            // after the line ends, twin plays
    expect(played.map(p => p.id)).toEqual(["callout-dash", "callout-ult", "callout-twin"]);
    hooks.dispose();
  });

  it("asks the mix to duck while the line plays and drops 6 dB when reduced", () => {
    const full = fixture(), reduced = fixture(true);
    full.step([ult(1)], world(), 0); reduced.step([ult(1)], world(), 0);
    expect(full.played[0]!.options.duck).toBe(CALLOUT_DUCK);
    expect(CALLOUT_DUCK).toBe(.7);
    expect(full.played[0]!.options.gainDb).toBe(0);
    expect(reduced.played[0]!.options.gainDb).toBe(-6);
    full.hooks.dispose(); reduced.hooks.dispose();
  });

  it("follows the voice slider: voice 0 silences the bus", () => {
    expect(busLevel({ ...DEFAULT_SOUND_LEVELS, voice: 0 }, "pronunciation")).toBe(0);
    expect(busLevel({ ...DEFAULT_SOUND_LEVELS, voice: 50 }, "pronunciation")).toBe(.5);
    expect(busLevel({ ...DEFAULT_SOUND_LEVELS, voice: 0 }, "self")).toBe(1);
  });
});
