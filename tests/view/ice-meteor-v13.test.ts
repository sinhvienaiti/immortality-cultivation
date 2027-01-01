import { waitForReady } from "../limits";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { FROST_LANCE } from "../../src/content/data/frost-lance";
import type { FrostChargeFx, FrostFx, SimEvent, World } from "../../src/content/types";
import { labPlan, rain as labRain } from "../../src/lab/ice-meteor-v13";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { createFx, type FxDeps } from "../../src/view/fx";
import type { Renderer3D } from "../../src/view/renderer";
import { Rand } from "../../src/view/skills/fxkit";
import { darkSeconds, gamePlan, ICE_CASTS, IceMeteorV13Skill, type IceMeteorHost } from "../../src/view/skills/ice-meteor-v13";
import { FINISH, IceMeteorCast } from "../../src/view/skills/ice-meteor-v13/meteor";
import { addBeast, advance, at, castOf, makeWorld } from "../sim/combat-fixture";
import { digest, fakeRenderer, inside, labCamera, labCasts, stubLoaders } from "./fixtures/ice-meteor-v13-harness";
import { LAB_CASTS, LAB_REDUCED_FRAMES } from "./fixtures/ice-meteor-v13-lab";

const HAND = new THREE.Vector3(.6, 1.7, -18.4);
let stub: ReturnType<typeof stubLoaders>;
beforeEach(() => { stub = stubLoaders(); });
afterEach(() => stub.restore());

/** A real sim cast: its frost events by the tick they were made on. */
function simCast(ticks = 700, mode: "heart" | "survival" = "survival"): { charge: FrostChargeFx; events: { tick: number; frost: FrostFx }[] } {
  const { world, of } = makeWorld({ mode });
  world.seats[0]!.loadout = { ...world.seats[0]!.loadout, slot4: "frost-lance" };
  for (const hero of world.heroes ?? []) { hero.x = 0; hero.z = 0; }
  for (let i = 0; i < 6; i += 1) { const b = addBeast(world, "thach-thu", { x: -2 + i * .6, z: -9 }); b.hp = b.hpMax = 1e8; }
  expect(resolveCast(world, castOf(world, 4, { origin: at(0, 0), aim: at(0, -9) }))).toBe(true);
  advance(world, ticks, [stepSkills]);
  const events = (of("skill-fx") as Extract<SimEvent, { type: "skill-fx" }>[]).filter(e => e.frost).map(e => ({ tick: e.tick, frost: e.frost! }));
  return { charge: events[0]!.frost as FrostChargeFx, events };
}
/** The lab's grid as the sim would send it, around `centre`, cast at `castTick`. */
function charge(castTick = 1000, centre: readonly [number, number] = [12, -31], castId = castTick): FrostChargeFx {
  return { stage: "frost-charge", castId, castTick, x: centre[0] * 1000, z: (centre[1] + 9) * 1000, centreX: centre[0] * 1000, centreZ: centre[1] * 1000,
    strikes: labPlan(new Rand(7)).map(s => ({ k: s.k, launchTick: castTick + Math.round(s.start * 60), hitTick: castTick + Math.round(s.hit * 60), flower: s.flower,
      x: Math.round((s.x + centre[0]) * 1000), z: Math.round((s.z + centre[1] + 9) * 1000), radiusMm: s.k === FINISH ? 16_000 : 3100 })).sort((a, b) => a.k - b.k) };
}
async function makeSkill(over: Partial<IceMeteorHost> = {}) {
  const calls: (string | number)[][] = [], layer = new THREE.Group();
  const skill = new IceMeteorV13Skill({ layer, hand: out => { out.copy(HAND); }, slam: (ms, px, ...rest) => { calls.push(["slam", ms, px, ...rest] as (string | number)[]); }, rumble: (px, s) => { calls.push(["rumble", px, s]); },
    punch: (share, s) => { calls.push(["punch", share, s]); }, darken: (k, s) => { calls.push(["dark", k, s]); }, ...over });
  await skill.ready;
  return { skill, layer, calls };
}
/** The lab camera, moved with the cast's root. */
function cameraAt(x: number, z: number): THREE.PerspectiveCamera { const c = labCamera(); c.position.x += x; c.position.z += z; c.updateMatrixWorld(true); return c; }
const batch = (cast: IceMeteorCast, name: string) => inside(cast).art.batches.find(b => b.mesh.name === name)!.mesh;
const places = (mesh: THREE.InstancedMesh): THREE.Vector3[] => { mesh.updateWorldMatrix(true, false); const m = new THREE.Matrix4(); return Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, m); return new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld); }); };

describe("Ice Meteor Rain v13: the approved picture", () => {
  it("draws the lab's two consecutive casts exactly as before the move: strikes, callbacks, every instance", async () => {
    expect(await labCasts()).toEqual(LAB_CASTS);
    expect((await labCasts(true)).map(c => c.frames)).toEqual(LAB_REDUCED_FRAMES);
  });

  it("wears the lab's first look in the game: same seeds and sizes, the sim's places", () => {
    const e = charge(), plan = gamePlan(e, new Rand(191));
    expect(plan).toHaveLength(41);
    for (const s of plan) {
      const lab = LAB_CASTS[0]!.strikes[s.k]!, sent = e.strikes[s.k]!;
      expect([s.start, s.hit, s.seed, s.size].every((v, i) => Math.abs(v - lab[i]!) < 1e-8), "k" + s.k).toBe(true);
      expect(s.x + 12).toBeCloseTo(sent.x / 1000, 9); expect(s.z - 31 + 9).toBeCloseTo(sent.z / 1000, 9);
    }
  });

  it("takes the lab's grid and beats from the content, and a real sim cast fits the plan", () => {
    const f = FROST_LANCE.effect;
    expect(f.rain).toEqual(labRain);
    expect([f.releaseTick, f.fallTicks, f.finishLaunch, f.finishTick, f.endTick, f.rainRadiusMm, f.finishRadiusMm]).toEqual([69, 48, 420, 494, 671, 3100, 16_000]);
    const { charge: e } = simCast(1), plan = gamePlan(e, new Rand(191));
    expect(plan.map(s => s.k).sort((a, b) => a - b)).toEqual(Array.from({ length: 41 }, (_, k) => k));
    for (const s of plan) {
      const lab = LAB_CASTS[0]!.strikes[s.k]!;
      expect([s.start, s.hit].every((v, i) => Math.abs(v - lab[i]!) < 1e-8), "k" + s.k).toBe(true);
      // Same cell of the grid: both jitters are at most 0.86 m.
      expect(Math.abs(s.x - lab[4]!)).toBeLessThan(1.73); expect(Math.abs(s.z - lab[5]!)).toBeLessThan(1.73);
    }
  });

  it("shows the same picture anywhere on the field", () => {
    const rig = (x: number, z: number) => {
      const layer = new THREE.Group(), seen: number[][] = [];
      const cast = new IceMeteorCast({ layer, camera: cameraAt(x, z), hand: out => { out.set(x + .4, 1.6, z - .3); }, release: () => undefined, impact: (k, ix, iz) => { seen.push([k, ix - x, iz - z]); } }, false, fakeRenderer());
      cast.group.position.set(x, 0, z);
      return { cast, seen };
    };
    const home = rig(0, 0), away = rig(12, -22), plan = labPlan(new Rand(191));
    return Promise.all([home.cast.ready, away.cast.ready]).then(() => {
      home.cast.cast(plan); away.cast.cast(plan);
      for (let tick = 1; tick <= 671; tick += 1) {
        home.cast.update(1 / 60); away.cast.update(1 / 60);
        if (![40, 110, 300, 495, 520, 600].includes(tick)) continue;
        for (const [i, a] of inside(home.cast).art.batches.entries()) {
          const b = inside(away.cast).art.batches[i]!.mesh;
          expect(b.count, a.mesh.name + tick).toBe(a.mesh.count);
          let worst = 0;
          for (let n = 0; n < a.mesh.count * 16; n += 1) worst = Math.max(worst, Math.abs(a.mesh.instanceMatrix.array[n]! - b.instanceMatrix.array[n]!));
          expect(worst, a.mesh.name + tick).toBeLessThan(1e-3);
        }
      }
      expect(home.seen).toHaveLength(41);
      for (const [i, s] of home.seen.entries()) for (const [j, v] of s.entries()) expect(away.seen[i]![j]).toBeCloseTo(v, 6);
      home.cast.dispose(); away.cast.dispose();
    });
  });
});

describe("Ice Meteor Rain v13 in the game", () => {
  it("reads only shipped files: no lab code, no art-src, no unseeded random", () => {
    const dir = new URL("../../src/view/skills/", import.meta.url);
    for (const file of ["ice-meteor-v13.ts", ...readdirSync(new URL("ice-meteor-v13/", dir)).map(f => "ice-meteor-v13/" + f)]) {
      const code = readFileSync(new URL(file, dir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      for (const banned of ["/lab/", "art-src", "Math.random", "ice-meteor-rain-fx"]) expect(code.includes(banned), file + " " + banned).toBe(false);
    }
  });

  it("asks for 21 maps and 2 stones once for both casts, and each file ships", async () => {
    const { skill } = await makeSkill();
    expect(skill.capacity).toBe(ICE_CASTS);
    expect(stub.urls).toHaveLength(23); expect(new Set(stub.urls).size).toBe(23);
    for (const url of stub.urls) expect(existsSync(new URL("../../public" + url, import.meta.url)), url).toBe(true);
    skill.dispose();
  });

  it("links both casts before the match, without counting a lamp twice", async () => {
    const seen: { lamps: number; own: number; hidden: number; textures: number }[] = [];
    const layer = new THREE.Group();
    const count = (root: THREE.Object3D, test: (o: THREE.Object3D) => boolean): number => { let n = 0; root.traverse(o => { if (test(o)) n += 1; }); return n; };
    const { skill } = await makeSkill({ layer, warm: async (object, textures) => {
      seen.push({ lamps: count(layer, o => o instanceof THREE.PointLight), own: count(object, o => o instanceof THREE.PointLight), hidden: count(object, o => !o.visible), textures: textures?.length ?? 0 });
    } });
    expect(seen).toEqual([{ lamps: 2, own: 0, hidden: 0, textures: 21 }, { lamps: 2, own: 0, hidden: 0, textures: 0 }]);
    // Idle: nothing drawn, but the groups stay visible so the light count never changes.
    for (const cast of skill.casts) { expect(cast.group.visible).toBe(true); let drawn = 0; cast.shapes.traverseVisible(o => { if ((o as THREE.Mesh).isMesh) drawn += 1; }); expect(drawn).toBe(0); } // v14's layers hide by their own group.
    skill.dispose();
  });

  it("burns through the shared lamps when the host has them: the same light, none of its own in the scene, out after every end", async () => {
    const layer = new THREE.Group(), lit = new Map<number, unknown[]>(), camera = cameraAt(12, -22);
    const { skill } = await makeSkill({ layer, lamp: (i, at, colour, power, distance, decay) => { lit.set(i, [at.toArray(), colour.getHex(), power, distance, decay]); } });
    let lights = 0; layer.traverse(o => { if (o instanceof THREE.Light) lights += 1; }); expect(lights).toBe(0);
    const e = charge(); skill.charge(e);
    let peak = 0;
    for (let tick = 1030; tick <= 1720; tick += 1) {
      skill.update(tick, 0, camera);
      const { lamp } = inside(skill.casts[0]!), at = lamp.position.clone().add(skill.casts[0]!.group.position);
      if (skill.live) expect(lit.get(0)).toEqual([at.toArray(), 0x78dfff, lamp.intensity, 18, 1.76]);
      peak = Math.max(peak, lit.get(0)![2] as number);
    }
    expect(peak).toBeCloseTo(104, 0); expect(skill.live).toBe(0); expect(lit.get(0)![2]).toBe(0);
    skill.charge(e); skill.update(1060, 0, camera); expect(lit.get(0)![2]).toBeGreaterThan(0); skill.clear(); expect(lit.get(0)![2]).toBe(0);
    skill.charge(e); skill.update(1060, 0, camera); skill.dispose(); expect(lit.get(0)![2]).toBe(0);
  });

  it("the scene's light count is one number: before the view, warm, in a cast, and after Frost Lance is swapped out", async () => {
    vi.stubGlobal("document", {}); vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const scene = new THREE.Scene(), layer = new THREE.Group(), camera = cameraAt(0, -22); scene.add(layer);
    const renderer = { quality: "high", camera, scene, stage: { renderer: { ...fakeRenderer(), compileAsync: async () => undefined }, size: { width: 1920, height: 1080 }, scene },
      layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: layer } } as unknown as Renderer3D;
    const part = () => ({ show() {}, spark() {}, puff() {}, volley: () => 0, update() {}, dispose() {}, clear() {}, field: null, live: 0, ready: Promise.resolve() });
    const fx = createFx(renderer, { deps: { hitFx: part, damageNumbers: part, inkSmoke: part, swords: part } as unknown as FxDeps });
    const world = (tick: number, third: string): World => ({ tick, phase: "wave", header: { mode: "survival" }, seats: [{ loadout: { skills: ["nhat-tuyen-xuyen-van", "thien-ha-kiem-vu", third, "lac-kiem-tran"] }, runCards: [] }], beasts: { list: [] } }) as unknown as World;
    const lights = (): number => { let n = 0; scene.traverseVisible(o => { if (o instanceof THREE.Light) n += 1; }); return n; }, before = lights(), seen = new Set<number>();
    const lit = (): number => { let sum = 0; scene.traverse(o => { if (o instanceof THREE.PointLight) sum += o.intensity; }); return sum; };
    fx.onEvents([], world(990, "frost-lance")); await waitForReady(() => { expect(fx.skillFx("frost-lance")?.inner).toBeTruthy(); });
    await (fx.skillFx("frost-lance") as unknown as { ready: Promise<void> }).ready; seen.add(lights());
    let peak = 0;
    fx.onEvents([{ type: "skill-fx", tick: 1000, seat: 0, skill: "frost-lance", stage: "frost-charge", x: 0, z: 0, toX: 0, toZ: 0, count: 0, frost: charge() } as unknown as SimEvent], world(1000, "frost-lance"));
    for (let tick = 1000; tick < 1700; tick += 5) { fx.frame(world(tick, "frost-lance"), { dt: 1 / 12, worldDt: 1 / 12, alpha: 0, now: tick * 16.7, local: {} } as unknown as FrameInfo); seen.add(lights()); peak = Math.max(peak, lit()); }
    expect(peak).toBeGreaterThan(50); expect(lit()).toBe(0); // the cast did light the scene
    expect(fx.releaseUnused(world(1701, "van-kiem"))).toBe(true); seen.add(lights()); expect(fx.skillFx("frost-lance")).toBeNull();
    fx.frame(world(1702, "van-kiem"), { dt: 1 / 60, worldDt: 1 / 60, alpha: 0, now: 3e4, local: {} } as unknown as FrameInfo); seen.add(lights());
    expect([...seen]).toEqual([before]); fx.dispose(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  });

  it("gathers at the hero's hand and snows inside the frame around a far centre (12, −31)", async () => {
    const { skill } = await makeSkill(), e = charge(), camera = cameraAt(12, -22);
    const palm = new THREE.Vector3(11.4, 1.5, -20.6);
    skill.charge(e, out => { out.copy(palm); });
    const cast = skill.casts[0]!;
    skill.update(1031, 0, camera);
    expect(places(batch(cast, "xa191/haze")).some(p => p.distanceTo(palm) < 1e-3)).toBe(true);
    expect(places(batch(cast, "xa191/reflection")).some(p => Math.hypot(p.x - palm.x, p.z - palm.z) < 1e-3)).toBe(true);
    for (let tick = 1032; tick <= 1540; tick += 1) skill.update(tick, 0, camera);
    const snow = places(batch(cast, "xa195/snowfall"));
    expect(snow.length).toBeGreaterThan(400);
    for (const p of snow) { const v = p.clone().applyMatrix4(camera.matrixWorldInverse); expect(v.z).toBeLessThan(-5); v.applyMatrix4(camera.projectionMatrix); expect(Math.max(Math.abs(v.x), Math.abs(v.y))).toBeLessThan(1.15); }
    const finish = e.strikes[FINISH]!, lamp = inside(cast).lamp.getWorldPosition(new THREE.Vector3());
    expect(lamp.x).toBeCloseTo(finish.x / 1000, 6); expect(lamp.z).toBeCloseTo(finish.z / 1000, 6);
    skill.dispose();
  });

  it("never shows a contact before the sim's frost-impact, at 60, 120 or 144 Hz, and keeps sub-frame time", async () => {
    const { events } = simCast();
    const hits = new Map(events.flatMap(e => e.frost.stage === "frost-impact" ? [[e.frost.k, e.tick] as const] : []));
    expect(hits.size).toBe(41);
    const { skill } = await makeSkill(), camera = labCamera(), cast = skill.casts[0]!;
    for (const perTick of [1, 2, 2.4]) {
      const start = events[0]!;
      skill.clear(); skill.charge(start.frost as FrostChargeFx);
      const base = start.tick, shown = new Map<number, number>();
      let before = -1;
      for (let frame = 0; ; frame += 1) {
        const clock = frame / perTick, ran = base + Math.floor(clock + 1e-9), alpha = Math.max(0, clock - Math.floor(clock + 1e-9));
        if (ran >= base + 671) break;
        skill.update(ran + 1, alpha, camera);
        expect(cast.time).toBeCloseTo(clock / 60, 9); expect(cast.time).toBeGreaterThan(before - 1e-12); before = cast.time;
        for (const [k, tick] of hits) if (!shown.has(k) && cast.time >= inside(cast).drops[k]!.hit) { shown.set(k, ran); expect(ran, "k" + k).toBeGreaterThanOrEqual(tick); }
      }
      for (const [k, tick] of hits) expect(shown.get(k), "k" + k + " at " + perTick).toBe(tick);
    }
    skill.dispose();
  });

  // Capture the solo control once. Cache numbers and digests only, never
  // retain a live skill or renderer across the per-test loader teardown.
  let solo: ReturnType<typeof recordSolo> | undefined;
  async function recordSolo() {
    const { skill, calls } = await makeSkill(), camera = labCamera();
    skill.charge(charge(0));
    const dark = calls.splice(0);
    let frame500 = "";
    const at: number[] = [];
    for (let tick = 0; tick < 671; tick += 1) {
      skill.update(tick + 1, 0, camera);
      if (tick === 500) frame500 = digest(skill.casts[0]!);
      if (calls.splice(0).some(c => c[0] === "slam" && c[1] === 0 && c[2] === 2.1)) at.push(tick);
    }
    const idle = digest(skill.casts[1]!);
    skill.impact({ k: 0, castId: 0 }); skill.impact({ k: 6, castId: 0 }); skill.impact({ k: FINISH, castId: 0 });
    const impacts = calls.splice(0);
    skill.setReduced(true); calls.length = 0;
    skill.charge(charge(2000)); for (let tick = 2000; tick < 2460; tick += 1) skill.update(tick + 1, 0, camera);
    skill.impact({ k: 0, castId: 0 }); skill.impact({ k: 6, castId: 0 }); skill.impact({ k: FINISH, castId: 0 });
    const reduced = calls.slice();
    skill.dispose();
    return { dark, at, impacts, reduced, frame500, idle };
  }

  it("shakes like the lab: contacts from the sim, launches from the picture, one hit-stop", async () => {
    const { dark, at, impacts, reduced } = await (solo ??= recordSolo());
    expect(dark).toEqual([["dark", .2, darkSeconds(494 / 60)]]);
    expect(at.slice(0, 5)).toEqual([69, 109, 146, 180, 211]); expect(Math.abs(at[5]! - 448)).toBeLessThanOrEqual(1); expect(at).toHaveLength(6);
    expect(impacts).toEqual([["slam", 0, 6.5, .16, .10], ["punch", .009, .12], ["rumble", 4.2, .075], ["slam", 70, 18, .46, .37], ["punch", .046, .34]]);
    expect(reduced).toEqual([["slam", 70, 0]]);
  });

  it("flashes the summit for one drawn frame, even while a hit-stop holds the clock", async () => {
    const { skill } = await makeSkill(), camera = labCamera(), summit = batch(skill.casts[0]!, "xa191/summit");
    skill.charge(charge(0));
    skill.update(494, .9, camera); expect(summit.count).toBe(0);
    skill.update(495, 0, camera); expect(summit.count).toBe(1);
    skill.update(495, 0, camera); expect(summit.count).toBe(0);
    skill.dispose();
  });

  it("overlaps two casts 454 ticks apart, each like it would look alone, and reuses the oldest for a third", async () => {
    const alone = await (solo ??= recordSolo());
    const { skill } = await makeSkill(), camera = labCamera();
    skill.charge(charge(0));
    for (let tick = 0; tick < 671; tick += 1) {
      if (tick === 454) skill.charge(charge(454));
      skill.update(tick + 1, 0, camera);
      if (tick === 500) { expect(skill.live).toBe(2); expect(digest(skill.casts[0]!)).toBe(alone.frame500); }
    }
    skill.update(672, 0, camera);
    expect(skill.live).toBe(1); expect(digest(skill.casts[0]!)).toBe(alone.idle);
    skill.charge(charge(700)); expect(skill.live).toBe(2);
    skill.charge(charge(720)); expect(skill.live).toBe(2);
    skill.update(721, 0, camera); expect(skill.casts[1]!.time).toBe(0);
    skill.end({ castId: 720 }); expect(skill.live).toBe(1);
    skill.dispose();
  });

  it("clears on defeat; a victory keeps only a cast whose finisher has landed and plays it out on world time", async () => {
    const { skill, calls } = await makeSkill(), camera = labCamera();
    skill.charge(charge(0)); skill.update(300, 0, camera);
    skill.clear(); expect(skill.live).toBe(0); expect(calls.at(-1)).toEqual(["dark", 0, 0]);
    // The finisher kills the boss: the victory arrives with the frost-impact, before this frame is drawn.
    skill.charge(charge(0)); skill.charge(charge(454)); skill.update(494, 0, camera);
    skill.clear(true); skill.update(495, .5, camera, 1 / 60);
    expect(skill.live).toBe(1);
    const cast = skill.casts[0]!;
    let frames = 0;
    for (; skill.live && frames < 400; frames += 1) { skill.clear(true); skill.update(495, (frames % 3) / 3, camera, 1 / 60); }
    expect(frames).toBeGreaterThan(170); expect(frames).toBeLessThan(180); expect(cast.time).toBe(-1);
    // Won before the finisher: gone at the next frame, light back.
    skill.charge(charge(0)); skill.update(301, 0, camera); calls.length = 0;
    skill.clear(true); skill.update(301, 0, camera);
    expect(skill.live).toBe(0); expect(calls).toEqual([["dark", 0, 0]]);
    skill.dispose();
  });

  it("uploads only live instances", async () => {
    const { skill } = await makeSkill(), camera = labCamera(), cast = skill.casts[0]!;
    skill.charge(charge(0)); skill.update(31, 0, camera);
    const snow = batch(cast, "xa191/snow");
    expect(snow.count).toBeGreaterThan(0); expect(snow.count).toBeLessThan(snow.instanceMatrix.count);
    expect(snow.instanceMatrix.updateRanges).toEqual([{ start: 0, count: snow.count * 16 }]);
    skill.dispose();
  });

  it("disposes the shared maps and stones once, also when it goes while loading", async () => {
    const disposed: THREE.Texture[] = [], original = THREE.Texture.prototype.dispose;
    THREE.Texture.prototype.dispose = function () { disposed.push(this); original.call(this); };
    try {
      const { skill, layer } = await makeSkill();
      disposed.length = 0; skill.dispose(); skill.dispose();
      // The 21 shared files, and the grain each cast's lotus light builds for itself (v14).
      const made = disposed.filter(t => t instanceof THREE.DataTexture);
      expect(made).toHaveLength(ICE_CASTS); expect(disposed).toHaveLength(21 + ICE_CASTS); expect(new Set(disposed).size).toBe(21 + ICE_CASTS); expect(layer.children).toHaveLength(0);
      const early = new IceMeteorV13Skill({ layer, hand: () => undefined, slam: () => undefined, rumble: () => undefined, punch: () => undefined, darken: () => undefined });
      early.dispose(); await early.ready;
      expect(early.capacity).toBe(0); expect(layer.children).toHaveLength(0);
    } finally { THREE.Texture.prototype.dispose = original; }
  });
});
