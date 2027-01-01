/** Four lamps shared by every skill: always in the scene, only their brightness changes. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { SkillId, World } from "../../src/content/types";
import { visibleSkills } from "../../src/content/data/skill-registry";
import { createFx, type FxDeps } from "../../src/view/fx";
import type { Renderer3D } from "../../src/view/renderer";
import { SKILL_LAMPS, SkillLamps } from "../../src/view/skill-lamps";

afterEach(() => { vi.unstubAllGlobals(); });
const at = new THREE.Vector3(1, 2, 3), white = new THREE.Color(1, 1, 1);
const count = (scene: THREE.Object3D): number => { let n = 0; scene.traverseVisible(o => { if (o instanceof THREE.Light) n++; }); return n; };

describe("SkillLamps", () => {
  it("never hides a lamp, keeps an owner's lamp and turns it off to give it back", () => {
    const scene = new THREE.Scene(), lamps = new SkillLamps(scene);
    expect(count(scene)).toBe(SKILL_LAMPS);
    expect(lamps.set("a", 0, at, white, 5)).toBe(true); expect(lamps.set("a", 0, at, white, 7, 20)).toBe(true);
    expect(lamps.lights.map(l => l.intensity)).toEqual([7, 0, 0, 0]); expect(lamps.lights[0]!.distance).toBe(20);
    expect(lamps.lights[0]!.position.toArray()).toEqual([1, 2, 3]); expect(count(scene)).toBe(SKILL_LAMPS);
    lamps.set("a", 0, at, white, 7, 18, 1.76); expect([lamps.lights[0]!.distance, lamps.lights[0]!.decay]).toEqual([18, 1.76]); lamps.set("a", 0, at, white, 7); expect(lamps.lights[0]!.decay).toBe(2);
    lamps.set("a", 0, at, white, 0); expect(lamps.lights.every(l => l.intensity === 0 && l.visible)).toBe(true);
    lamps.dispose(); expect(count(scene)).toBe(0);
  });
  it("gives the weakest lamp to a stronger ask when all burn, and refuses a weaker one", () => {
    const lamps = new SkillLamps();
    for (let i = 0; i < 4; i++) lamps.set("ward", i, at, white, 10 + i);
    expect(lamps.set("galaxy", 0, at, white, 3)).toBe(false);
    expect(lamps.set("galaxy", 0, at, white, 30)).toBe(true);
    expect(lamps.lights.map(l => l.intensity)).toEqual([30, 11, 12, 13]);
    lamps.drop("ward"); expect(lamps.lights.map(l => l.intensity)).toEqual([30, 0, 0, 0]);
    lamps.clear(); expect(lamps.lights.every(l => l.intensity === 0)).toBe(true);
  });
});

describe("the number of lights", () => {
  it("is the same for every set of four visible skills, in prep, in a fight and after a clear", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const ids = visibleSkills().map(s => s.id as SkillId);
    expect(ids).toHaveLength(31);
    const sets: SkillId[][] = [];
    const n = ids.length; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) sets.push([ids[a]!, ids[b]!, ids[c]!, ids[d]!]);
    expect(sets).toHaveLength(31_465);
    const seen = new Set<number>(), leaks: number[] = [];
    // Give worker RPCs a turn without changing any of the 31,465 scenes.
    for (const [index, skills] of sets.entries()) {
      if (index % 500 === 0) await new Promise<void>(resolve => setImmediate(resolve));
      const scene = new THREE.Scene(), fxLayer = new THREE.Group(); scene.add(fxLayer);
      const renderer = { quality: "high", camera: new THREE.PerspectiveCamera(), scene, stage: { renderer: {}, size: { width: 16, height: 9 }, scene },
        layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: fxLayer } } as unknown as Renderer3D;
      const part = () => ({ show() {}, spark() {}, puff() {}, update() {}, dispose() {}, clear() {}, field: null, live: 0, ready: Promise.resolve() });
      const fx = createFx(renderer, { deps: { hitFx: part, damageNumbers: part, inkSmoke: part, swords: part } as unknown as FxDeps });
      const world = (tick: number) => ({ tick, phase: "wave", seats: [{ loadout: { skills, slot4: "lac-kiem-tran" }, runCards: [] }], beasts: { list: [] } }) as unknown as World;
      const lights = () => { seen.add(count(scene)); };
      lights();
      fx.onEvents([], world(1)); fx.frame(world(1), { dt: 1 / 60, worldDt: 1 / 60, alpha: 0, now: 16, local: {} } as unknown as FrameInfo); lights();
      fx.clear(); lights(); fx.dispose();
      if (count(scene) !== 0) leaks.push(index);
    }
    expect(leaks).toEqual([]);
    expect([...seen]).toEqual([SKILL_LAMPS]);
  });

  it("no skill view makes a light of its own: they ask stage.lamps", () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), "../../src/view/skills"), done = new Set<string>(), found: string[] = [];
    const walk = (file: string): void => {
      if (done.has(file)) return;
      done.add(file);
      const text = readFileSync(file, "utf8");
      if (/new (T(HREE)?\.)?(Point|Spot|Directional|Hemisphere|Ambient|RectArea)Light\(/.test(text)) found.push(file);
      for (const m of text.matchAll(/^(?!import type).*?(?:from |import\()"(\.[^"]+)"/gm)) { const next = join(dirname(file), m[1]! + ".ts"); if (next.startsWith(root)) walk(next); }
    };
    walk(join(root, "skill-views.ts")); walk(join(root, "light-sword/swarm.ts")); walk(join(root, "light-sword/cards.ts"));
    // Ice Meteor Rain's own lamp only enters a scene without shared lamps (the lab); ice-meteor-v13.test.ts holds the game to that.
    expect(done.size).toBeGreaterThan(10); expect(found.map(file => file.slice(root.length + 1))).toEqual(["ice-meteor-v13/meteor.ts"]);
  });
});
