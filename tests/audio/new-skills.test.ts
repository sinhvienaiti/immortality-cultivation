import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSoundHooks, soundFor, type AudioPlayOptions } from "../../src/audio/hooks";
import { COMPONENT_SOUNDS } from "../../src/audio/skill-library";
import { emitViewSound } from "../../src/audio/skill-cues";
import type { SoundCard } from "../../src/audio/catalog";
import type { FrameInfo } from "../../src/app/contracts";
import type { EventOf, LocalState } from "../../src/content/types";
import { createWorld } from "../../src/sim/world";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { testHeader } from "../local/fakes";
const info: FrameInfo = { now: 1000, dt: 1 / 60, worldDt: 1 / 60, alpha: 0, local: {} as LocalState };
const world = () => createWorld(THANH_THACH_AI, 1, testHeader());
const frost = (stage: EventOf<"skill-fx">["stage"], block = 0): EventOf<"skill-fx"> => ({
  type: "skill-fx", seat: 0, tick: 30 + block * 10, skill: "frost-lance", stage, x: 0, z: 0, toX: 0, toZ: 0, count: 5,
  frost: { castId: 1, castTick: 0, launchTick: 30, impactTick: 60, radiusMm: 4000, block,
    blocks: Array.from({ length: 5 }, (_, i) => ({ x: i, z: 0, impactTick: 60 + i * 10, radiusMm: 4000 })) },
});
function fixture(reduced = false) {
  const played: { card: SoundCard; options: AudioPlayOptions }[] = [];
  const hooks = createSoundHooks({ reduced: () => reduced, audio: { preload() {}, play(card, options = {}) { played.push({ card, options }); return undefined; }, dispose() {} } });
  return { hooks, played, w: world() };
}
describe("xa23 real ingredients and authoritative timing", () => {
  it("voices talisman use at the uid's actual consumption, only for its owner", () => {
    const event: EventOf<"talisman-consumed"> = {type:"talisman-consumed",tick:12,seat:0,uid:3};
    expect(soundFor(event,0)).toBe("talisman-seal"); expect(soundFor(event,1)).toBeNull();
  });
  it("ships every existing-file variant per ingredient below the true-peak ceiling", () => {
    const manifest = JSON.parse(readFileSync("public/assets/immortality-cultivation/audio/sfx/components/SOURCES.json", "utf8"));
    expect(COMPONENT_SOUNDS.length).toBe(68);
    for (const card of COMPONENT_SOUNDS) {
      const count = ["component:cast-fire", "component:cast-ash"].includes(card.id) ? 4 : 3;
      expect(card.files).toHaveLength(count);
      const entries = manifest.ingredients[card.id.slice("component:".length)];
      expect(new Set(entries.map((e: { sha256: string }) => e.sha256)).size).toBe(count);
      for (const e of entries) { expect(existsSync(e.source)).toBe(true); expect(existsSync(e.file)).toBe(true); expect(e.truePeakDb).toBeLessThanOrEqual(-1); }
    }
  });
  it("plays each frost block only at its own event, with the last impact largest", () => {
    const { hooks, played, w } = fixture();
    hooks.onEvents([frost("frost-charge")], w); hooks.frame(w, info);
    expect(played.map(p => p.card.id)).toEqual(["component:cast-ice"]);
    for (let i = 0; i < 5; i++) {
      hooks.onEvents([frost("frost-fall", i)], w); hooks.frame(w, { ...info, now: 2000 + i * 200 });
      hooks.onEvents([frost("frost-impact", i)], w); hooks.frame(w, { ...info, now: 2100 + i * 200 });
    }
    const impacts = played.filter(p => p.card.id === "component:impact-stone-ice");
    expect(impacts).toHaveLength(5); expect(played.filter(p => p.card.id === "component:flyby-ice")).toHaveLength(5);
    expect(impacts[4]!.options.gainDb).toBeGreaterThan(impacts[0]!.options.gainDb!);
    expect(impacts[4]!.options.major).toBe(true); hooks.dispose();
  });
  it("keeps boss cues on enemies, lower pitched; formation cues stay below attacks", () => {
    const { hooks, played, w } = fixture();
    for (const element of ["fire", "poison", "dark", "earth"] as const) {
      emitViewSound({ kind: "boss", phase: "charge", element });
      emitViewSound({ kind: "boss", phase: "impact", element, final: true });
    }
    emitViewSound({ kind: "formation", phase: "pulse", element: "ice", enemy: false });
    hooks.frame(w, info);
    expect(played.slice(0, -1).every(p => p.card.bus === "enemies" && p.options.rate! < 1)).toBe(true);
    expect(played.at(-1)!.card.bus).toBe("formation"); expect(played.at(-1)!.options.gainDb).toBe(-16);
    hooks.dispose(); const count = played.length;
    emitViewSound({ kind: "boss", phase: "launch", element: "fire" }); hooks.frame(w, info); expect(played).toHaveLength(count);
  });
  it("plays one recorded earth contact per footstep below attacks in both motion modes", () => {
    for (const reduced of [false, true]) {
      const f = fixture(reduced);
      emitViewSound({ kind: "footstep", element: "earth" }); f.hooks.frame(f.w, info);
      expect(f.played).toHaveLength(1);
      expect(f.played[0]!.card.id).toBe("component:impact-stone-earth");
      expect(f.played[0]!.card.bus).toBe("enemies");
      expect(f.played[0]!.options).toMatchObject({ gainDb: reduced ? -14 : -10, rate: .82, duration: .6 });
      f.hooks.frame(f.w, { ...info, now: 2000 }); expect(f.played).toHaveLength(1);
      f.hooks.dispose();
    }
  });
  it("uses the new charges for fire/ash jaws and formations, including Flame Slash's fire formation", () => {
    const { hooks, played, w } = fixture();
    for (const element of ["fire", "earth"] as const) emitViewSound({ kind: "boss", phase: "charge", element });
    for (const enemy of [false, true]) for (const element of ["fire", "ash"]) emitViewSound({ kind: "formation", phase: "open", element, enemy });
    hooks.frame(w, info);
    expect(played.map(p => p.card.id)).toEqual(Array(3).fill(["component:cast-fire", "component:cast-ash"]).flat());
    expect(played.map(p => p.card.bus)).toEqual(["enemies", "enemies", "formation", "formation", "enemies", "enemies"]);
    expect(played.map(p => p.options.gainDb)).toEqual([0, 0, -10, -10, -10, -10]);
    expect(played.map(p => p.options.rate)).toEqual([.82, .76, 1, 1, .82, .82]);
    hooks.dispose();
  });
  it("reduces density, gain and reverb while keeping the final contact", () => {
    const normal = fixture(), reduced = fixture(true);
    for (const f of [normal, reduced]) {
      f.hooks.onEvents([frost("frost-charge")], f.w); f.hooks.frame(f.w, info); f.played.length = 0;
      f.hooks.onEvents([frost("frost-impact", 0)], f.w); f.hooks.frame(f.w, { ...info, now: 2000 });
    }
    expect(reduced.played.length).toBeLessThan(normal.played.length);
    expect(reduced.played[0]!.options.gainDb).toBeLessThan(normal.played[0]!.options.gainDb!);
    expect(reduced.played[0]!.options.send).toBeLessThan(normal.played[0]!.options.send!);
    normal.hooks.dispose(); reduced.hooks.dispose();
  });
});
