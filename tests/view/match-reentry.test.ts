import { Vector3 } from "three";
import { LIVELY } from "../../src/app/storage";
import { stepWords } from "../../src/sim/words";
import { createBanQuyet } from "../../src/ui/ban-quyet";
import { DamageNumbers, type WordLayout } from "../../src/view/damage-numbers";
import { projectPoint } from "../../src/view/renderer";
import { makeWorld as wordWorld } from "../typing/world-fixture";
import { TestDocument } from "../ui/word-fx-dom";
import { expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { SkillSet } from "../../src/content/types";
import { createLocal } from "../../src/local/player";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { createActors } from "../../src/view/actors";
import { createFx, LANE1_FX, type FxDeps } from "../../src/view/fx";
import * as boss from "../../src/view/taotie-boss";
import { gameImages } from "../../src/view/game-assets";
import { THANH_THACH_AI, addBeast, advance, at, castOf, makeWorld } from "../sim/combat-fixture";
import { arena, fixtures, type Field } from "./lifecycle/exit";

fixtures();

function latch() {
  let release!: () => void;
  const done = new Promise<void>(r => { release = r; });
  return { done, release };
}

function match(f: Field, direct: boolean) {
  const skills: SkillSet = ["thien-thach", "luu-quang-bo", "hoi-kiem-ho-than", "lac-kiem-tran"];
  const { world, sink } = makeWorld({ mode: "survival", skills });
  world.heroes![0]!.x = world.heroes![0]!.z = 0;
  world.seats[0]!.chanNguyenPm = 100_000;
  const local = createLocal(0, THANH_THACH_AI, world.gPm, "survival");
  const info = { alpha: 0, local, dt: 1/60, worldDt: 1/60, now: 0 } as FrameInfo;
  const actors = createActors(f.renderer, { capacity: 8, hitReactions: false, mode: "procedural" });
  const part = () => ({ show() {}, spark() {}, puff() {}, update() {}, clear() {}, dispose() {}, live: 0, ready: Promise.resolve() });
  const fx = createFx(f.renderer, { locate: actors.locate.bind(actors),
    deps: { hitFx: part, damageNumbers: part, inkSmoke: part, swords: part } as unknown as FxDeps });
  const spawn = () => { addBeast(world, "taotie", { x: 0, z: -7 }); actors.frame(world, info); };
  if (direct) spawn();
  const ready = Promise.all([fx.preload!(world), direct ? undefined : actors.preloadBoss!(world, "taotie")]);
  return {
    ready,
    play() {
      if (!direct) spawn();
      expect(resolveCast(world, castOf(world, 2, { aim: at(0, -10) }))).toBe(true);
      let body = 0, meteor = 0;
      for (let frame = 1; frame <= 36; frame++) {
        advance(world, 1, [stepSkills]);
        const events = sink.drain();
        for (const view of [actors, fx]) view.onEvents(events, world);
        for (const view of [actors, fx]) view.frame(world, { ...info, now: frame * 1000/60 });
        f.draw();
        const root = f.renderer.layers.actors.getObjectByName("boss-taotie-approved-31-bones");
        const group = f.layer.getObjectByName("meteor-fall");
        if (root && f.drew(root)) body++;
        if (group && f.drew(group)) meteor++;
      }
      expect(body, "boss").toBeGreaterThan(0);
      expect(meteor, "skill").toBeGreaterThan(0);
    },
    close() {
      const seat = world.seats[0]!;
      seat.loadout = { ...seat.loadout, skills: ["van-kiem", ...skills.slice(1)] as unknown as SkillSet };
      fx.releaseUnused!(world);
      fx.clear(false); actors.clear();
      fx.dispose(); actors.dispose();
    },
  };
}

for (const direct of [false, true]) it("reopens three times on one renderer, " + (direct ? "direct" : "preload"), async () => {
  const f = arena();
  f.stage.dispose();
  const before = f.counts(), gate = latch();
  const old: Promise<unknown>[] = [];
  const load = boss.loadTaotieModel, image = gameImages.loadAsync;
  const jobs: Promise<boss.TaotieModel>[] = [];
  let delayed = true, minerals = 0;
  const bodies = vi.spyOn(boss, "loadTaotieModel").mockImplementation((...args) => {
    const job = (delayed ? gate.done : Promise.resolve()).then(() => load(...args));
    jobs.push(job);
    return job;
  });
  const maps = vi.spyOn(gameImages, "loadAsync").mockImplementation(async url => {
    if (delayed && url.includes("Rock030_2K-JPG_Color")) { minerals++; await gate.done; }
    return image(url);
  });
  let current = match(f, direct);
  try {
    for (let n = 1; n <= 3; n++) {
      await vi.waitFor(() => { expect(jobs).toHaveLength(n); expect(minerals).toBe(n); }, { timeout: 8000, interval: 5 });
      old.push(current.ready);
      if (n === 3) delayed = false;
      const start = performance.now();
      current.close();
      current = match(f, direct);
      expect(performance.now() - start).toBeLessThan(100);
    }
    await vi.waitFor(() => expect(jobs).toHaveLength(4));
    await current.ready;
    await jobs[3];
    gate.release();
    await Promise.all([...old, ...jobs]);
    await new Promise(resolve => setImmediate(resolve));
    expect(f.layer.children.filter(c => c.name === "taotie-films")).toHaveLength(1);
    current.play();
  } finally {
    gate.release();
    current.close();
    await Promise.allSettled([...old, current.ready, ...jobs]);
    bodies.mockRestore(); maps.mockRestore(); f.dispose();
  }
  expect(f.counts().objects).toBe(before.objects);
  expect(f.counts().passes).toBe(before.passes);
  expect(f.counts().listeners).toBe(before.listeners);
}, 60_000);

it("returns the damage overlay and living words to baseline across ten matches", async () => {
  const f = arena(), doc = new TestDocument(), host = doc.createElement("main");
  const scratch = new Vector3();
  const project: typeof f.renderer.project = (x, y, z, out) => projectPoint(f.renderer.camera, 1280, 720, x, y, z, out, scratch);
  Object.assign(f.renderer, { project });
  f.stage.dispose();
  const before = f.counts();
  try {
    for (let i = 0; i < 10; i++) {
      const { world } = wordWorld({ phase: "wave" });
      const living = LIVELY[i % LIVELY.length]!;
      let layout: WordLayout | null = null;
      const bar = createBanQuyet(host as unknown as HTMLElement, 0, {
        livingText: () => living, onWordLayout: value => { layout = value; },
      });
      const numbers = new DamageNumbers(f.renderer);
      let fx: ReturnType<typeof createFx> | undefined;
      try {
        stepWords(world);
        for (const now of [0, 300, 350]) {
          bar.onEvents(world.events.drain(), world);
          bar.frame(world, { now, local: { hp: 100, hpMax: 100 } } as FrameInfo);
        }
        expect(host.all(n => n.classList.contains("ic-lively-ink")).length, living).toBeGreaterThan(0);
        expect(layout).not.toBeNull();
        const read = vi.fn(() => layout);
        numbers.configure("full", false, 1, read);
        const prior = new Set(f.gpu.live.keys());
        await numbers.warm(f.gl);
        numbers.show(1, 123, 1, 1, -3, 2);
        numbers.update(1 / 60);
        numbers.draw(f.gl, 1280, 720);
        expect(read).toHaveBeenCalled();
        const atlas = [...f.gpu.live.keys()].filter(r => !prior.has(r));
        expect(atlas.map(r => r.constructor.name).sort()).toEqual(["InstancedBufferGeometry", "ShaderMaterial", "Texture"]);
        const released = atlas.map(r => {
          const count = vi.fn();
          r.addEventListener("dispose", count);
          return count;
        });
        let blades: Promise<void> | undefined;
        fx = createFx(f.renderer, { deps: {
          damageNumbers: () => numbers,
          swords(...args) {
            const pool = LANE1_FX.swords(...args);
            blades = pool.ready;
            return pool;
          },
        } });
        await blades;
        f.draw();
        fx.clear(false);
        expect(numbers.debugPoolCounts().live).toBe(0);
        fx.dispose();
        for (const count of released) expect(count).toHaveBeenCalledTimes(1);
        numbers.dispose();
        await numbers.warm(f.gl);
        for (const count of released) expect(count).toHaveBeenCalledTimes(1);
      } finally {
        bar.dispose();
        fx?.dispose();
        numbers.dispose();
      }
      expect(host.children).toHaveLength(0);
      expect(layout).toBeNull();
      expect(f.counts(), "match " + (i + 1) + ": " + f.gpu.details().join(", ")).toEqual(before);
    }
  } finally { f.dispose(); }
});
