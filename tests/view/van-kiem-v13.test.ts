/** Myriad Swords drawn from the real sim: no picture before its tick, the camera and the world's light always given back. */
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { VAN_KIEM } from "../../src/content/data/van-kiem";
import type { SimEvent } from "../../src/content/types";
import { stepSkills } from "../../src/sim/skills";
import { cancelVanKiem } from "../../src/sim/van-kiem";
import { LabShake } from "../../src/view/lab-shake";
import { OPEN_GROUND_EXTENT } from "../../src/view/open-ground";
import { placeFrontCamera } from "../../src/view/renderer";
import { createSkillStage } from "../../src/view/skill-stage";
import { Flares, Sparks } from "../../src/view/skills/light-sword/kit";
import { SKILL_VIEWS, type SkillViewHost } from "../../src/view/skills/skill-views";
import { heldLead, LEAD_MAX, VanKiemV13 } from "../../src/view/skills/van-kiem-v13";
import { END, GalaxyCast } from "../../src/view/skills/van-kiem-v13/galaxy";
import { CARDS, VAN_SWORDS, type Card, type VanAssets } from "../../src/view/skills/van-kiem-v13/kit";
import { addBeast, at, castOf, makeWorld } from "../sim/combat-fixture";
import { applyCommand } from "../../src/sim/world";

const E = VAN_KIEM.effect, camera = (): THREE.PerspectiveCamera => { const c = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400); placeFrontCamera(c); c.updateMatrixWorld(); return c; };
afterEach(() => vi.restoreAllMocks());

function assets() {
  const freed = new Set<unknown>(), made: unknown[] = [];
  const own = <T extends THREE.Texture | THREE.BufferGeometry | THREE.Material>(x: T): T => { made.push(x); (x as THREE.Texture).addEventListener("dispose", () => freed.add(x)); return x; };
  const map = (): THREE.Texture => own(new THREE.DataTexture(new Uint8Array(4), 1, 1));
  const blades = VAN_SWORDS.map(() => ({ geometry: own(new THREE.BoxGeometry(.03, 1, .1)), far: own(new THREE.BoxGeometry(.03, 1, .1)), half: .05, guard: .75, width: .1, map: map(), tones: [.1, .5] as const }));
  const cards = Object.fromEntries((Object.keys(CARDS) as Card[]).map(k => [k, map() as THREE.Texture])) as Record<Card, THREE.Texture>;
  const mineral = map(), parts = ["a", "b", "c"].map(name => ({ name, geometry: own(new THREE.BoxGeometry()), material: own(new THREE.MeshStandardMaterial()) }));
  const stones = { parts, mineral, maps: [], dispose: () => { for (const p of parts) { p.geometry.dispose(); p.material.dispose(); } mineral.dispose(); } };
  const all: VanAssets = { blades, cards, stones, textures: [], dispose() { for (const b of blades) { b.geometry.dispose(); b.far.dispose(); b.map.dispose(); } for (const c of Object.values(cards)) c.dispose(); stones.dispose(); } };
  return { all, freed, made };
}
interface Options { readonly foes?: readonly (readonly [number, number])[]; readonly reduced?: boolean; readonly ownSeat?: number }
// The first stage builds the real deterministic grain. Subsequent stages
// own separate textures and uniforms, sharing only the read-only source.
let grain: THREE.Texture | null = null;
async function stageUp({ foes = [[0, -9], [6, -12], [-6, -11], [3, -14], [-3, -8]], reduced = false, ownSeat = 0 }: Options = {}) {
  const { world, sink } = makeWorld({ mode: "survival", skills: DEFAULT_SKILLS });
  world.heroes![0]!.x = 0; world.heroes![0]!.z = 0;
  for (const [x, z] of foes) { const b = addBeast(world, "nham-vien", { x, z }); b.hp = b.hpMax = 1_000_000; }
  const cam = camera(), scene = new THREE.Scene(), fxLayer = new THREE.Group(), gl = { toneMappingExposure: 1 }, bloom = { strength: .55, radius: .4 };
  scene.background = new THREE.Color(.4, .5, .6);
  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x444444, 2);
  const renderer = { quality: "low", camera: cam, scene, stage: { renderer: gl, bloom, hemisphere, size: { width: 1920, height: 1080 }, scene }, layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: fxLayer } };
  const stage = createSkillStage(renderer as never), jolts: (readonly [number, number, number, number])[] = [], stops: number[] = [];
  let ms = 0, isReduced = reduced;
  const host = { seat: ownSeat, layer: fxLayer, camera: cam, scene, stage, reduced: () => isReduced, warm: async () => undefined,
    jolt: (px: number, s: number, roll = 0) => { jolts.push([world.tick - 1, px, s, roll]); }, stop: (v: number) => { stops.push(v); } } as unknown as SkillViewHost;
  if (grain) stage.noise.uniform.value = grain.clone();
  const loadedAssets = assets(), view = new VanKiemV13(host, async () => loadedAssets.all, () => ms);
  await view.ready;
  grain ??= stage.noise.uniform.value;
  world.seats[0]!.chanNguyenPm = 100_000; world.casts.prepared[0] = castOf(world, 5, { actionId: 900 });
  const start = world.tick; let seen = sink.all.length;
  applyCommand(world, { type: "ultimate", seat: 0, origin: at(0, 0), aim: null });
  /** One sim step, then its events to the view (as the app does). */
  const step = (): void => { stepSkills(world); world.tick += 1; };
  const hand = (): SimEvent[] => { const list = sink.all.slice(seen); seen = sink.all.length; return list; };
  const frame = (alpha = 0, dt = 1 / 60, worldDt = dt): void => {
    ms += dt * 1000;
    placeFrontCamera(cam); cam.updateMatrixWorld();
    view.frameCamera(cam, world, alpha, world.phase === "victory" || world.phase === "defeat");
    for (const e of hand()) if (e.type === "skill-fx" && e.van) view.onEvent(e.van, e.seat);
    view.update(world, alpha, dt, worldDt);
  };
  const to = (tick: number): void => { while (world.tick - 1 - start < tick) { step(); frame(); } };
  const rest = (): void => {
    expect(gl.toneMappingExposure).toBe(1); expect([bloom.strength, bloom.radius]).toEqual([.55, .4]); expect(hemisphere.intensity).toBe(2);
    expect((scene.background as THREE.Color).toArray()).toEqual([.4, .5, .6].map(v => expect.closeTo(v, 12)));
    expect(stage.lamps.lights.every(l => l.intensity === 0)).toBe(true); expect(fxLayer.children.every(o => !o.visible)).toBe(true);
  };
  const home = (): number => { const play = camera(); return play.position.distanceTo(cam.position) + play.quaternion.angleTo(cam.quaternion); };
  return { world, view, cam, step, frame, to, rest, home, hand, jolts, stops, stage, start, gl, hemisphere, fxLayer, scene, freed: loadedAssets.freed, made: loadedAssets.made, setReduced: (on: boolean) => { isReduced = on; view.setReduced(on); }, ms: () => ms };
}
const cast = (view: VanKiemV13): GalaxyCast => view.casts[0]!;

describe("the picture keeps the sim's clock", () => {
  it("draws each contact on its tick, flies to the sim's points and ends clean after 474 ticks", async () => {
    const s = await stageUp(), strikes: number[] = [], fires: number[] = [];
    const strike = vi.spyOn(GalaxyCast.prototype, "strike").mockImplementation(function (this: GalaxyCast, k) { strikes[k] = s.world.tick - 1 - s.start; this.shots[k]!.planted = true; });
    const fire = vi.spyOn(GalaxyCast.prototype, "fire"); s.to(1);
    expect(s.view.live).toBe(1);
    for (let tick = 2; tick <= E.endTick; tick++) {
      s.to(tick);
      for (const shot of cast(s.view).shots) if (shot.slot >= 0 && tick < 315) {
        const [, f, h] = E.swords[shot.id]!;
        expect(shot.clock * 60).toBeCloseTo(tick, 6);
        if (tick === f) fires[shot.id] = tick;
        if (tick < h) expect(shot.planted).toBe(false);
      }
      if (tick === 314) expect(cast(s.view).landed).toBe(false);
      if (tick === 315) { expect(cast(s.view).landed).toBe(true); expect(cast(s.view).clock).toBeCloseTo(5.25, 9); }
    }
    expect(strikes).toEqual(E.swords.map(r => r[2])); expect(fires).toEqual(E.swords.map(r => r[1]));
    expect(strike).toHaveBeenCalledTimes(26); expect(fire).toHaveBeenCalledTimes(26);
    expect(END * 60).toBe(474); expect(s.view.live).toBe(0); s.rest(); s.view.dispose();
  });

  it("runs on through a hit stop by 75 ms at most, and never shows a shot, a contact or the last blow early", async () => {
    const s = await stageUp(); let last = 0, most = 0;
    // A stop every 15 ticks: 70 ms of real time while the world crawls.
    for (let tick = 1; tick <= 400; tick++) {
      s.step(); s.frame();
      if (tick % 15 === 0) for (let i = 0; i < 4; i++) s.frame(.02 * i, 1 / 60, .05 / 60);
      for (const a of [.35, .7]) s.frame(a, 1 / 180);
      const c = cast(s.view), sim = (tick + .7) / 60;
      expect(c.clock).toBeGreaterThanOrEqual(last - 1e-9); last = c.clock;
      most = Math.max(most, c.clock - sim);
      if (tick < E.mergeTick) expect(c.clock * 60).toBeLessThan(E.mergeTick); else if (tick < E.hitTick) expect(c.clock * 60).toBeLessThan(E.hitTick);
      for (const shot of c.shots) if (shot.slot >= 0) { const [, f, h] = E.swords[shot.id]!; if (tick < f) expect(shot.clock * 60).toBeLessThan(f); else if (tick < h) expect(shot.clock * 60).toBeLessThan(h); }
    }
    expect(most).toBeGreaterThan(.05); expect(most).toBeLessThanOrEqual(LEAD_MAX + 1e-9);
    expect(heldLead(LEAD_MAX, 0)).toBe(0); expect(heldLead(.2, 9)).toBe(LEAD_MAX); s.view.dispose();
  });

  it("stands still while the game is paused", async () => {
    const s = await stageUp(); s.to(200); const t = cast(s.view).clock;
    for (let i = 0; i < 60; i++) s.frame(0, 1 / 60, 0);
    expect(cast(s.view).clock).toBe(t); s.view.dispose();
  });

  it("throws the same sparks at 60 and at 120 Hz", async () => {
    const count = async (parts: number) => {
      const emit = vi.spyOn(Sparks.prototype, "emit"), s = await stageUp();
      for (let tick = 1; tick <= 330; tick++) { s.step(); for (let i = 0; i < parts; i++) s.frame(i / parts, 1 / 60 / parts); }
      const births = emit.mock.calls.map(c => c[0]); emit.mockRestore(); s.view.dispose();
      return births.length;
    };
    const slow = await count(1);
    expect(slow).toBeGreaterThan(3000); expect(await count(2)).toBe(slow);
  });

  it("holds the white core of the last blow for two frames at 60 Hz", async () => {
    for (const alpha of [0, .5, .9]) {
      const add = vi.spyOn(Flares.prototype, "add"), s = await stageUp(); let white = 0;
      for (let tick = 1; tick <= 330; tick++) { s.step(); add.mockClear(); s.frame(alpha); if (add.mock.calls.some(c => c[0] === 1 && c[2] === 3.9 && c[3] > 1)) white++; }
      expect(white).toBeGreaterThan(0); expect(white).toBeLessThanOrEqual(2); add.mockRestore(); s.view.dispose();
    }
  });

  it("shakes and stops as the film: only the great blow stops the world, only the caster feels it", async () => {
    const s = await stageUp(); s.to(330);
    expect(s.jolts.map(([, px, sec]) => [px, sec])).toEqual([[2, .16], [2.6, .13], [2.6, .13], ...Array.from({ length: 24 }, () => [1.5, .13]), [16, .55]]);
    expect(s.jolts.at(-1)).toEqual([s.start + 315, 16, .55, .28]); expect(s.stops).toEqual([70]); s.view.dispose();
    const other = await stageUp({ ownSeat: 1 }); other.to(330);
    expect(other.view.live).toBe(1); expect(other.jolts).toEqual([]); expect(other.stops).toEqual([]); expect(other.home()).toBeLessThan(1e-6); other.view.dispose();
    const shake = new LabShake(); for (let i = 0; i < 20; i++) shake.jolt(1.5, .13); shake.update(0, 1080); expect(shake.px).toBeCloseTo(1.5, 6);
  });

  it("lets swords fly at foes beside and behind the hero, with room to fly", async () => {
    const s = await stageUp({ foes: [[8, 4], [-9, 3], [0, 10], [5, 9]] }); s.to(250);
    for (const shot of cast(s.view).shots) { expect(shot.slot).toBeGreaterThanOrEqual(0); expect(shot.course.d.distanceTo(shot.end)).toBeGreaterThan(5); expect(shot.course.d.distanceTo(shot.land)).toBeLessThan(1e-9); }
    expect(new Set(cast(s.view).shots.map(x => x.slot)).size).toBe(26); s.view.dispose();
  });
});

describe("every way out gives the camera and the light back", () => {
  const LOW = 75; // the camera is right down
  const settle = async (s: Awaited<ReturnType<typeof stageUp>>) => { let last = s.view.lowered; for (let i = 0; i < 18; i++) { s.frame(); expect(s.view.lowered).toBeLessThanOrEqual(last); last = s.view.lowered; } };
  it("goes down in ticks 4–146 and is home for the rest of a whole cast", async () => {
    const s = await stageUp(); let lowest = 99;
    for (let tick = 1; tick <= E.endTick; tick++) { s.to(tick); if (tick <= 3 || tick >= 147) expect(s.home(), "tick " + tick).toBeLessThan(1e-6); lowest = Math.min(lowest, s.cam.position.y); }
    expect(lowest).toBeCloseTo(35 * Math.sin(34 * Math.PI / 180), 1); s.view.dispose();
  });
  it("lets the dark take the north end of the ground while the camera is down, and leaves the fog alone else", async () => {
    const s = await stageUp(); (s.world as { stage: object }).stage = { ...s.world.stage, arena: "open" };
    const seen: number[][] = [], fog = s.scene.fog = new THREE.Fog(0, 58.8, 192.8);
    for (let tick = 1; tick <= 160; tick++) { s.to(tick); seen.push([fog.near, fog.far]); }
    const edge = new THREE.Vector3(0, 0, OPEN_GROUND_EXTENT.minZ);
    expect(seen[0]).toEqual([58.8, 192.8]); expect(seen[159]).toEqual([58.8, 192.8]);
    const low = await stageUp(); (low.world as { stage: object }).stage = { ...low.world.stage, arena: "open" }; low.scene.fog = fog; low.to(LOW);
   
    expect(fog.far).toBeCloseTo(-edge.applyMatrix4(low.cam.matrixWorld.clone().invert()).z, 4); low.view.dispose(); expect([fog.near, fog.far]).toEqual([58.8, 192.8]); s.view.dispose();
  });
  it("comes home within .3 s of a clear, a loss, a win, reduced motion and a cut-short cast", async () => {
    const ways: Record<string, (s: Awaited<ReturnType<typeof stageUp>>) => void> = {
      clear: s => s.view.clear(false),
      defeat: s => { (s.world as { phase: string }).phase = "defeat"; s.view.clear(false); },
      victory: s => { (s.world as { phase: string }).phase = "victory"; s.view.clear(true); s.view.playOut(s.world, 1 / 60, []); },
      reduced: s => s.setReduced(true),
      cancelled: s => cancelVanKiem(s.world),
    };
    for (const [name, leave] of Object.entries(ways)) {
      const s = await stageUp(); s.to(LOW); expect(s.home(), name).toBeGreaterThan(12);
      leave(s); await settle(s);
      expect(s.home(), name).toBeLessThan(1e-6); expect(s.view.lowered, name).toBe(0);
      if (name !== "reduced") { expect(s.view.live, name).toBe(0); s.rest(); }
      s.view.dispose();
    }
  });
  it("never lowers it in reduced motion, and stops the world for the last blow only", async () => {
    const s = await stageUp({ reduced: true });
    for (let tick = 1; tick <= 330; tick++) { s.to(tick); expect(s.home()).toBeLessThan(1e-6); }
    expect(s.jolts).toEqual([]); expect(s.stops).toEqual([70]); s.view.dispose();
  });
  it("bends no air and blurs nothing in reduced motion, the last blast included, and bends it again when that is switched off", async () => {
    const bent = async (reduced: boolean) => {
      const s = await stageUp({ reduced }), client = (cast(s.view) as unknown as { refract: { warp: THREE.Group; blurAmount: number; lamps: number } }).refract;
      let warps = 0, blur = 0, lamps = 0;
      for (let tick = 1; tick <= 400; tick++) { s.to(tick); warps += client.warp.children.filter(o => o.visible).length; blur = Math.max(blur, client.blurAmount); lamps = Math.max(lamps, client.lamps); }
      return { s, client, warps, blur, lamps };
    };
    const full = await bent(false), calm = await bent(true);
    expect(full.warps).toBeGreaterThan(100); expect(full.blur).toBeGreaterThan(0);
    expect([calm.warps, calm.blur]).toEqual([0, 0]); expect(calm.lamps).toBe(full.lamps); // the light on the paving stays
    full.s.view.dispose(); calm.s.view.dispose();
    const s = await stageUp({ reduced: true }), { client } = { client: (cast(s.view) as unknown as { refract: { warp: THREE.Group } }).refract };
    s.to(200); s.setReduced(false); s.to(201); expect(client.warp.children.some(o => o.visible)).toBe(true); s.view.dispose();
  });
  it("wears the film's darkness and gives it back after the aftermath", async () => {
    const s = await stageUp(); s.to(60);
    expect(s.hemisphere.intensity).toBeCloseTo(2 * .17, 9); expect(s.stage.dim.levels).toMatchObject({ props: .061, sky: expect.closeTo(.04, 9), grade: 1 });
    expect(s.gl.toneMappingExposure).toBeCloseTo(.72, 9); s.to(E.endTick); s.rest(); s.view.dispose();
  });
  it("plays the aftermath of a winning last blow to its end, and drops a cast won before it", async () => {
    const s = await stageUp(); s.to(314); s.step();
    (s.world as { phase: string }).phase = "victory"; s.view.clear(true);
    // The app hands the last step's events out only here.
    s.view.playOut(s.world, 1 / 60, s.hand()); expect(cast(s.view).landed).toBe(true); expect(s.view.landed).toBe(true); expect(s.stops).toEqual([70]);
    let frames = 1; while (s.view.live && frames < 400) { s.view.playOut(s.world, 1 / 60, []); frames++; }
    expect(Math.abs(frames - 160)).toBeLessThanOrEqual(1); s.rest(); s.view.dispose();
    const early = await stageUp(); early.to(200); (early.world as { phase: string }).phase = "victory"; early.view.clear(true); early.view.playOut(early.world, 1 / 60, []);
    expect(early.view.live).toBe(0); early.rest(); early.view.dispose();
  });
  it("leaves no mesh, geometry, material or texture behind", async () => {
    const s = await stageUp(); s.to(320);
    const things = new Set<{ addEventListener(type: "dispose", f: () => void): void }>(), gone = new Set<unknown>();
    s.fxLayer.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { things.add(m.geometry); things.add(m.material as THREE.Material); } });
    for (const t of things) t.addEventListener("dispose", () => gone.add(t));
    expect(things.size).toBeGreaterThan(30); s.view.dispose();
    expect(gone.size).toBe(things.size); expect(s.freed.size).toBe(s.made.length); expect(s.fxLayer.children).toHaveLength(0); s.rest(); s.view.dispose();
  });
  it("frees files that arrive after the match is gone", async () => {
    const late = assets(), s = await stageUp(); let arrive!: (a: VanAssets) => void;
    const view = new VanKiemV13({ seat: 0, layer: s.fxLayer, camera: s.cam, stage: s.stage, reduced: () => false } as unknown as SkillViewHost, () => new Promise(r => { arrive = r; }));
    view.dispose(); arrive(late.all); await view.ready; expect(late.freed.size).toBe(late.made.length); s.view.dispose();
  });
});

it("has its row: the raise, one clip, its own picture and a pale blue flash", () => {
  expect(SKILL_VIEWS["van-kiem"]).toMatchObject({ heroMove: "k5", heroClips: ["ult"], backdropTicks: 474, ownFx: true, kills: "own", hitTint: [.52, .73, .9] });
  expect(SKILL_VIEWS["van-kiem"].create.name).not.toBe("quiet");
});
