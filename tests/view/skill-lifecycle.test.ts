import { sharedResources } from "./lifecycle/shared";
import { expressions, frameHash, sample } from "./lifecycle/measure";
import * as T from "three";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { DEFAULT_SKILLS, SKILL_REGISTRY, skillById } from "../../src/content/data/skill-registry";
import type { SkillId, SkillSet } from "../../src/content/types";
import { onCastResolved } from "../../src/local/dash";
import { createLocal, stepMove } from "../../src/local/player";
import { playerPoint } from "../../src/view/player-view";
import { castTestSkill } from "../../src/sim/cast";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { SKILL_VIEWS } from "../../src/view/skills/skill-views";
import { SwordFxBridge } from "../../src/view/skills/sword-fx-bridge";
import { createSwords } from "../../src/view/swords";
import { THANH_THACH_AI, addBeast, advance, at, castOf, makeWorld } from "../sim/combat-fixture";
import { field, installFiles, Ledger } from "./lifecycle/field";

let restore: () => void;
beforeAll(() => { restore = installFiles(); });
afterAll(() => restore());

beforeEach(() => {
  if (process.env.SKILL_MEASURE !== "matrix") return;
  let seed = 282;
  const random = Math.random;
  Math.random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  return () => { Math.random = random; };
});

const ids = SKILL_REGISTRY.map(s => s.id as SkillId);
const runs = Number(process.env.SKILL_RUNS ?? 3);
const empty = { programs: 0, geometry: 0, material: 0, texture: 0, target: 0, objects: 0, lights: 0, voices: 0, listeners: 0, timers: 0, passes: 0 };
const dash = "luu-quang-bo", rain = "thien-ha-kiem-vu";
function lengthOf(id: SkillId) {
  const e = skillById(id).def.effect;
  if (e.kind === "mirror") return e.untilTick;
  if ("endTick" in e) return e.endTick;
  return SKILL_VIEWS[id].backdropTicks || (id === dash ? 18 : 372);
}
function worldOf(id: SkillId, tick = 0, nextId?: number) {
  const skills = [id, ...DEFAULT_SKILLS.filter(s => s !== id)].slice(0, 4) as unknown as SkillSet;
  const { world, sink } = makeWorld({ mode: "survival", skills: id === "nhu-lai" ? DEFAULT_SKILLS : skills });
  world.heroes![0]!.x = world.heroes![0]!.z = 0;
  for (let i = 0; i < 6; i++) {
    const b = addBeast(world, "nham-vien", { x: i % 3 - 1, z: -6 - i }); b.hp = b.hpMax = 1_000_000;
  }
  world.tick = tick;
  if (nextId !== undefined) world.skills.nextId = nextId;
  if (id === "nhu-lai") {
    Object.assign(world.header, { testSkill: id });
    castTestSkill(world, 0);
    return { world, sink };
  }
  world.seats[0]!.chanNguyenPm = 100_000;
  const cast = castOf(world, 2, { aim: at(0, -10) });
  if (!resolveCast(world, cast)) throw Error("No cast " + id);
  world.seats[0]!.chanNguyenPm = 0; // Exclude the unrelated UI gauge-full cue, which rings over results.
  sink.push({ type: "cast", state: "resolved", tick: world.tick, skill: id, slot: 2, seat: 0,
    actionId: cast.actionId, wordId: cast.wordId, origin: cast.origin });
  return { world, sink };
}

async function session(id: SkillId, abortAt?: number) {
  const f = field(), { host, layer, stage, gpu } = f;
  const fx = SKILL_VIEWS[id].create(host);
  const bridge = id === rain ? new SwordFxBridge(f.renderer, { seat: 0, reduced: host.reduced, shake() {}, hitStop() {}, dim: stage.dim }) : null;
  const swords = bridge ? createSwords(f.renderer, 60) : null;
  const end = lengthOf(id);
  let draws = 0;
  // Exercise the two competing post passes in both load orders (xa259).
  const otherId = id === "hoa-tu-quyet" ? "thien-thach" : id === "thien-thach" ? "hoa-tu-quyet" :
    id === "nhat-tuyen-xuyen-van" ? "lac-kiem-tran" : "nhat-tuyen-xuyen-van";
  const second = new T.Group();
  const orderPair = id === "thien-thach" || id === "hoa-tu-quyet";
  const originalPasses = new Set(f.initialPasses);
  const mainPasses = new Set<typeof f.passes[number]>();
  let duration = 0;
  async function cast(fraction = 1, measure = "", overlap = false, recast = 0) {
    const pair = overlap ? { ...worldOf(otherId), fx: SKILL_VIEWS[otherId].create({ ...host, layer: second }) } : null;
    // SoundHooks.clear() ends its match permanently. Give each fresh world
    // a live presenter, and keep the voice/listener ledger across all casts.
    const audio = f.audio(), previousPlays = f.plays;
    let together = false;
    let counter: ReturnType<typeof expressions> | undefined;
    let finish: Awaited<ReturnType<typeof sample>> | undefined;
    try {
      if (pair) {
        host.scene.add(second);
        await pair.fx.ready;
        if (orderPair && process.env.SKILL_LOG) console.log("ORDER", id, f.passes
          .map(p => originalPasses.has(p) ? "stage" : mainPasses.has(p) ? id : otherId).join(" > "));
      }
      const { world, sink } = worldOf(id);
      const repeatAt = Math.round(duration * recast);
      const limit = recast ? repeatAt + 32 : measure === "profile" || measure === "count" ? 600 : fraction < 1 ? Math.round(end * fraction) : end + 120;
      const local = createLocal(0, THANH_THACH_AI, world.gPm, "survival");
      const start = playerPoint(local);
      const info = { alpha: 0, local } as FrameInfo;
      const frames: string[] = [];
      if (measure === "profile") finish = await sample();
      if (measure === "count") counter = expressions();
      let drawn = false, active = false;
      let repeat: ReturnType<typeof worldOf> | undefined;
      for (let i = 0; i < limit;) {
        if (recast && i === repeatAt) {
          if (!active) throw Error(id + " ended before recast at " + recast + " tick " + i + "/" + duration);
          // Feed the same view a second event stream with a fresh cast id.
          // This also exercises views whose solo sim refuses a second cast.
          repeat = worldOf(id, i, world.skills.nextId);
          drawn = false;
        }
        const n = Math.min(measure ? 1 : 8, limit - i, i < repeatAt ? repeatAt - i : Infinity);
        counter?.tick(i);
        advance(world, n, [stepSkills]); i += n;
        const events = sink.drain();
        if (repeat) {
          advance(repeat.world, n, [stepSkills]);
          events.push(...repeat.sink.drain());
        }
        Object.assign(info, { dt: n / 60, worldDt: n / 60, now: i * 1000 / 60 });
        f.clock(info.now);
        if (pair) {
          advance(pair.world, n, [stepSkills]);
          const otherEvents = pair.sink.drain();
          for (const e of otherEvents) {
            if (e.type === "skill-fx" && e.skill === otherId) pair.fx.onEvent(e, pair.world);
            if (e.type === "hit" && e.skill === otherId) pair.fx.onHit?.(e, 1);
          }
          audio.onEvents(otherEvents, pair.world);
          pair.fx.frame(pair.world, info);
        }
        for (const event of events) {
          if (id === dash && event.type === "cast") onCastResolved(local, event, "dash");
          if (event.type === "skill-fx" && event.skill === id) fx.onEvent(event, world);
          if (event.type === "hit" && event.skill === id) fx.onHit?.(event, 1);
        }
        audio.onEvents(events, world); audio.frame(world, info);
        if (bridge && swords) { bridge.onEvents(events, world); swords.update(info.dt); bridge.frame(world, info, swords); }
        fx.frame(world, info); fx.frameCamera?.(host.camera, world, 0); stage.frame();
        let moved = false;
        if (id === dash) {
          for (let k = 0; k < n; k++) { stepMove(local, THANH_THACH_AI); local.tick++; }
          const p = playerPoint(local), hero = host.hero(0)!;
          hero.position.set(p.x, 0, p.z);
          moved = p.x !== start.x || p.z !== start.z;
        }
        f.draw();
        const current = id === dash ? moved && f.drew(host.hero(0)!) : f.drew(layer);
        active = fx.live || current;
        if (!recast && !overlap && !measure && fraction === 1 && active) duration = Math.min(i, end);
        drawn ||= current;
        if (pair && current && f.drew(second)) together = true;
        if (measure === "matrix") frames.push(frameHash(host.scene, host.camera, f.passes, f.offscreen));
      }
      if (finish) { const bytes = await finish(); finish = undefined; console.log("SAMPLE", id, JSON.stringify(bytes)); }
      if (frames.length) console.log("MATRIX", id, JSON.stringify(frames));
      if (fraction === 1 && !measure && f.plays === previousPlays) throw Error("No sound " + id);
      if (drawn) draws++;
      if (pair && !together) throw Error("No overlapping draw " + id);
      if (!drawn) throw Error("No draw " + id + " " + fraction);
      if (fraction === 1 && !measure && !recast && fx.live) throw Error("Still live " + id + " " + limit);
      pair?.fx.clear(false); fx.clear(false); bridge?.clear(); swords?.clear(); audio.clear(); stage.frame();
      if (fx.live || pair?.fx.live || f.counts().voices) throw Error("Still active after clear " + id + " " + fraction + " " + JSON.stringify(f.counts()));
      for (const p of f.passes) f.scanPass(p);
      await Promise.resolve();
    } finally {
      if (finish) await finish();
      audio.dispose();
      pair?.fx.dispose(); second.removeFromParent();
      counter?.stop(id);
    }
    return f.counts();
  }
  try {
    await Promise.all([fx.ready, bridge?.ready(), swords?.ready]);
    if (process.env.SKILL_MEASURE) await cast(1, process.env.SKILL_MEASURE);
    else if (abortAt !== undefined) await cast(abortAt);
    else {
      for (const p of f.passes) mainPasses.add(p);
      const first = await cast();
      const shared = await sharedResources(id);
      async function again(part = 1) {
        const counts = await cast(part);
        const next = await sharedResources(id);
        expect(next.length).toBe(shared.length);
        const changed: number[] = [];
        next.forEach((resource, i) => { if (resource !== shared[i]) changed.push(i); });
        expect(changed, id + " changed cache indices").toEqual([]);
        return counts;
      }
      if (process.env.SKILL_LOG) console.log("FIRST", id, JSON.stringify(first));
      for (let i = 1; i < runs; i++) expect(await again(), id + " #" + (i + 1)).toEqual(first);
      for (const part of [.1, .5, .9]) expect(await again(part), id + " " + part).toEqual(first);
      const before = new Map(gpu.live);
      const both = await cast(1, "", true);
      for (const [r, name] of before) if (!gpu.live.has(r)) throw Error(id + " lost " + name);
      // A new borrower can introduce another stage-owned object. Every
      // private count must still match, and stage teardown must free both.
      const { isShared } = await import("../../src/view/match-resources");
      Object.assign(both, gpu.counts(r => !before.has(r) && isShared(r)));
      expect(both, id + " overlap").toEqual(first);
      let pooled;
      for (const part of [.3, .6, .95]) {
        const counts = await cast(1, "", false, part);
        pooled ??= counts;
        expect(counts, id + " recast " + part).toEqual(pooled);
      }
      if (process.env.SKILL_LOG) console.log("LIVE", id, draws, f.plays, JSON.stringify(first));
    }
    if (process.env.SKILL_LEAK) {
      const mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
      layer.add(mesh); f.gl.render(layer, host.camera);
      mesh.removeFromParent(); mesh.material.dispose(); // deliberately omit geometry.dispose()
    }
  } finally {
    fx.dispose(); bridge?.dispose(); swords?.dispose(); f.dispose(); await Promise.resolve();
  }

  if (process.env.SKILL_LOG && !process.env.SKILL_MEASURE) console.log("END", id, abortAt ?? "full", JSON.stringify(f.counts()));
  const last = f.counts();
  if (Object.values(last).some(Boolean)) console.log("LEFT", id, JSON.stringify(last), gpu.details().join(", "));
  expect(last, id + " teardown " + (abortAt ?? "full")).toEqual(empty);
}
it("rejects a detached mesh whose geometry was not freed", () => {
  const gpu = new Ledger(), mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  gpu.visit(mesh); mesh.removeFromParent(); mesh.material.dispose();
  expect(gpu.counts().geometry).toBe(1); mesh.geometry.dispose(); expect(gpu.counts().geometry).toBe(0);
});
it("counts rebound samplers and rejects hidden or empty draws", () => {
  const gpu = new Ledger(), map = new T.Texture();
  const mesh = new T.Mesh(new T.BoxGeometry(), new T.ShaderMaterial({ uniforms: { map: { value: map } } }));
  mesh.material.visible = false;
  expect(gpu.visit(mesh)).toBe(false);
  mesh.material.visible = true; mesh.geometry.setDrawRange(0, 0);
  expect(gpu.visit(mesh)).toBe(false);
  mesh.geometry.setDrawRange(0, 6);
  expect(gpu.visit(mesh)).toBe(true);
  const next = new T.Texture();
  mesh.material.uniforms.map!.value = next;
  gpu.visit(mesh);
  expect(gpu.counts().texture).toBe(2);
  next.dispose(); map.dispose(); mesh.material.dispose(); mesh.geometry.dispose();
  expect(gpu.live.size).toBe(0);
});
it.each(ids)("skill lifetime %s", async id => {
  await session(id);
  // Also end the entire match at each cut, without a subsequent cast to sweep it up.
  if (runs >= 20 && !process.env.SKILL_MEASURE) for (const part of [.1, .5, .9]) await session(id, part);
});

// All views share the same stage as in fx.releaseUnused. Keep a snapshot per
// borrower, including aliases already resident when that borrower was loaded.
it("keeps every surviving skill resident in both orders", async () => {
  if (process.env.SKILL_MEASURE) return;
  const f = field(), { host, gpu } = f;
  // Both openings consume the same eight-tick input. Only the simulated
  // scene is read twice. Recreate every borrower, local state and GPU ledger.
  function snapshot(id: SkillId) {
    const { world, sink } = worldOf(id);
    advance(world, 8, [stepSkills]);
    return { world, events: sink.drain() };
  }
  const snapshots = new Map<SkillId, ReturnType<typeof snapshot>>();
  async function open(id: SkillId) {
    const layer = new T.Group();
    host.scene.add(layer);
    const initial = new Set(f.passes);
    const used: typeof gpu.live = new Map();
    const renderer = { ...f.renderer, layers: { ...f.renderer.layers, fx: layer } };
    // Also capture direct renderer calls during prepareWater, including
    // off-screen scenes which never pass through host.warm or the layer.
    const existing = new WeakSet<T.Object3D>();
    host.scene.traverse(o => existing.add(o));
    gpu.existing = existing;
    gpu.record = used;
    try {
      const fx = SKILL_VIEWS[id].create({ ...host, layer });
      const bridge = id === rain ? new SwordFxBridge(renderer, { seat: 0, reduced: host.reduced, shake() {}, hitStop() {}, dim: host.stage.dim }) : null;
      const swords = bridge ? createSwords(renderer, 60) : null;
      await Promise.all([fx.ready, bridge?.ready(), swords?.ready]);
      const input = snapshots.get(id) ?? snapshot(id);
      snapshots.set(id, input);
      const { world, events } = input;
      const local = createLocal(0, THANH_THACH_AI, world.gPm, "survival");
      const info = { alpha: 0, local, dt: 8 / 60, worldDt: 8 / 60, now: 8000 / 60 } as FrameInfo;
      for (const event of events) {
        if (event.type === "skill-fx" && event.skill === id) fx.onEvent(event, world);
        if (id === dash && event.type === "cast") onCastResolved(local, event, "dash");
      }
      if (bridge && swords) { bridge.onEvents(events, world); swords.update(info.dt); bridge.frame(world, info, swords); }
      fx.frame(world, info);
      layer.traverse(o => gpu.visit(o, true));
      for (const p of f.passes) if (!initial.has(p)) f.scanPass(p);
      for (const r of used.keys()) if (!gpu.live.has(r)) used.delete(r);
      return { used, close() { fx.dispose(); bridge?.dispose(); swords?.dispose(); layer.removeFromParent(); } };
    } finally {
      gpu.record = undefined;
      gpu.existing = undefined;
    }
  }
  const views = new Map<SkillId, Awaited<ReturnType<typeof open>>>();
  let pairs = 0;
  const losses: string[] = [];
  try {
    for (const id of ids) views.set(id, await open(id));
    if (process.env.SKILL_LOG) for (const [r, at] of gpu.live) {
      const borrowers = ids.filter(id => views.get(id)!.used.has(r));
      if (borrowers.length > 1) console.log("BORROW", r.constructor.name, at, r instanceof T.Texture ? r.name || r.image?.width : "", borrowers.join(","));
    }
    for (const id of ids) {
      const closing = views.get(id)!;
      views.delete(id);
      closing.close();
      await Promise.resolve();
      const lost: typeof gpu.live = new Map();
      for (const [other, { used }] of views) {
        pairs++;
        for (const [r, at] of used) if (!gpu.live.has(r)) {
          losses.push(other + " lost " + at + " when closing " + id);
          lost.set(r, at);
        }
      }
      for (const [r, at] of lost) gpu.track(r, at);
      views.set(id, await open(id));
    }
  } finally {
    for (const view of views.values()) view.close();
    f.dispose();
    await Promise.resolve();
  }
  console.log("PAIRS", pairs, "RELOADS", gpu.reloads, "LOSSES", losses.length);
  expect(pairs).toBe(ids.length * (ids.length - 1));
  expect(losses).toEqual([]);
  expect(gpu.reloads).toBe(0);
  expect(f.counts()).toEqual(empty);
});

it("releases the shared pool exactly once on each of 20 match exits", async () => {
  if (process.env.SKILL_MEASURE) return;
  const { isShared } = await import("../../src/view/match-resources");
  for (let i = 0; i < 20; i++) {
    const f = field();
    // Two real borrowers of the same shock front and grain, plus the 3D volume.
    const views = [SKILL_VIEWS["hoa-hai"].create(f.host), SKILL_VIEWS["phi-kiem-tran"].create(f.host)];
    const watched = new Map<Parameters<Ledger["track"]>[0], number>();
    try {
      await Promise.all(views.map(view => view.ready));
      for (const pass of f.passes) f.scanPass(pass);
      const counts = f.gpu.counts();
      for (const n of [counts.geometry, counts.texture, counts.target, f.gpu.programCount]) expect(n).toBeGreaterThan(0);
      for (const r of f.gpu.live.keys()) if (isShared(r) || r === Ledger.triangle) {
        watched.set(r, 0);
        r.addEventListener("dispose", count);
      }
      function count(event: { target: Parameters<Ledger["track"]>[0] }) {
        watched.set(event.target, watched.get(event.target)! + 1);
      }
      try {
        for (const view of views) view.dispose();
        expect(watched.size).toBeGreaterThan(1);
        expect([...watched.values()].every(n => n === 0)).toBe(true);
        f.stage.dispose();
        f.stage.dispose();
        await Promise.resolve();
        expect([...watched.values()].every(n => n === 1)).toBe(true);
      } finally {
        for (const r of watched.keys()) r.removeEventListener("dispose", count);
      }
    } finally {
      for (const view of views) view.dispose();
      f.dispose();
    }
    expect(f.counts(), "match " + (i + 1)).toEqual(empty);
  }
});

it("keeps the ground and disc maps borrowed by compiled slab shaders", async () => {
  const { fieldPaving, FieldDisc } = await import("../../src/view/skills/forge/lab/field");
  const { disposeParts } = await import("../../src/view/dispose-tree");
  const scene = new T.Scene();
  const maps = Array.from({ length: 5 }, () => new T.Texture());
  const [map, normalMap, roughnessMap, discMap, glow] = maps;
  const floor = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial({ map, normalMap, roughnessMap }));
  const disc = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial({ map: discMap, emissiveMap: glow }));
  floor.name = "ground-field"; disc.name = "open-formation-disc";
  scene.add(floor, disc);
  let freed = 0;
  for (const t of maps) t.addEventListener("dispose", () => freed++);
  const paving = fieldPaving(scene)!, ring = FieldDisc.find(scene)!;
  disposeParts([], [paving.material], { get: () => ({ uniforms: ring.uniforms }) });
  expect(freed).toBe(0);
  for (const m of [floor, disc]) { m.geometry.dispose(); m.material.dispose(); }
  for (const t of maps) t.dispose();
  expect(freed).toBe(5);
});

it("releases cached blade maps and overlays once across stage and renderer teardown", async () => {
  if (process.env.SKILL_MEASURE) return;
  const { releaseBladeMaterials } = await import("../../src/view/blade-cache");
  for (let i = 0; i < 2; i++) {
    const f = field();
    const resources = new Set(await sharedResources(rain));
    let freed = 0;
    const count = () => { freed++; };
    for (const r of resources) r.addEventListener("dispose", count);
    try {
      f.dispose();
      expect(freed).toBe(resources.size);
      releaseBladeMaterials();
      expect(freed).toBe(resources.size);
    } finally {
      for (const r of resources) r.removeEventListener("dispose", count);
    }
  }
});
