import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import * as lawClock from "../../src/content/data/bell-clock";
import { BELL_SCALE } from "../../src/content/data/heaven-bell";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { World } from "../../src/content/types";
import { createOpenGround } from "../../src/view/open-ground";
import { SkillLamps } from "../../src/view/skill-lamps";
import type { SkillViewHost } from "../../src/view/skills/skill-views";
import { SKILL_VIEWS } from "../../src/view/skills/skill-views";
import { BELL_LOOK } from "../../src/view/skills/forge/bell-look";
import type { HeavenBell } from "../../src/view/skills/forge/bell/heaven-bell";
import * as filmClock from "../../src/view/skills/forge/bell/heaven-bell-clock";
import { ForgeView, type ForgePage } from "../../src/view/skills/forge/view";
import { TOUCH } from "../../src/view/world-touch";

vi.mock("../../src/view/game-assets", () => ({
  gameImages: { loadAsync: async () => new THREE.DataTexture(new Uint8Array(4), 1, 1) },
  gameModels: { loadAsync: async () => { const scene = new THREE.Group(); scene.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial())); return { scene }; } },
}));

const { BURST, BURST_AT, END_AT, LAND, STAND, STAY, tickOf } = lawClock, WAIT = tickOf(STAY), U = 60_000, views: ForgeView[] = [];
afterEach(() => { for (const v of views.splice(0)) v.dispose(); });

async function field() {
  const scene = new THREE.Scene(), layer = new THREE.Group(), ground = createOpenGround({ ...THANH_THACH_AI, arena: "open" }, { seed: 7 }), man = new THREE.Vector3(2, 0, -18), jolts: number[] = []; scene.add(layer, ground);
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400); camera.position.set(0, 43, 12); camera.lookAt(0, 0, -24); camera.updateMatrixWorld();
  const lamps = new SkillLamps(scene), host = { seat: 0, layer, scene, camera, reduced: () => false, warm: async () => {}, feet: (_: number, out: THREE.Vector3) => out.copy(man), hand: (_: number, out: THREE.Vector3) => out.copy(man), stop() {}, jolt: (px: number) => { jolts.push(px); }, light() {}, stage: { lamps, quality: () => "high", mount() {}, unmount() {}, compiled: undefined, dim: { ask() {}, drop() {} } } } as unknown as SkillViewHost;
  const view = new ForgeView(host, "chuong-ho-the", BELL_LOOK); views.push(view); await view.ready; const cast = { seat: 0, bellGuard: true, castTick: 100 }, foe = { alive: true, slot: 0, serial: 7, x: 4 * U, z: -18 * U, tier: "small" };
  const world = { tick: 100, beasts: { list: [foe] }, seats: [{ seat: 0 }], skills: { forge: [cast] }, survival: { biteAt: [[-1]], slots: [[7]] } } as unknown as World;
  const start = () => { cast.castTick = world.tick; view.onEvent({ seat: 0, forge: { stage: "forge-cast", castId: 3, castTick: world.tick, x: man.x * 1000, z: man.z * 1000, toX: man.x * 1000, toZ: man.z * 1000 } }, world); };
  const to = (age: number, each?: (age: number) => void) => { while (world.tick - cast.castTick < age) { world.tick++; each?.(world.tick - cast.castTick); view.frame(world, { alpha: 0, dt: 1 / 60 } as FrameInfo); } };
  const find = (name: string) => scene.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, frame = scene.getObjectByName("forge-chuong-ho-the")!, bell = (view.inner as { bell: HeavenBell }).bell;
  /** Where the broken stones lie in the world. */
  const breaks = () => frame.localToWorld((find("bell-hole").material.uniforms.uFoot!.value as THREE.Vector3).clone());
  return { scene, ground, view, world, man, start, to, find, frame, bell, breaks, lamps, jolts };
}

const veilCracks = (bell: HeavenBell) => bell.veil.wounds[2]!.w;

describe("Heaven Bell on the game's field", () => {
  it("keeps one clock and one size for the film and the law, and plays to its end", () => {
    expect(filmClock.BURST).toBe(BURST); expect(filmClock.LANCE).toBe(lawClock.LANCE); expect(BELL_LOOK.scale).toBe(BELL_SCALE); expect(SKILL_VIEWS["chuong-ho-the"].backdropTicks).toBe(tickOf(END_AT));
  });

  it("goes with him while it stands, leaves the breaks on the ground, and bursts where he is", async () => {
    const { view, man, start, to, frame, breaks } = await field(); start(); to(60); expect(breaks().x).toBeCloseTo(2, 5);
    to(300, () => { man.x += .05; }); expect(man.x).toBeCloseTo(14, 5); expect(frame.position.x).toBeCloseTo(14, 5); expect(breaks().x).toBeCloseTo(2, 4); expect(breaks().z).toBeCloseTo(-18, 4);
    to(tickOf(BURST_AT) + 1); expect(breaks().x).toBeCloseTo(14, 4); const at = frame.position.clone(); to(3734, () => { man.z -= .05; }); expect(frame.position).toEqual(at); expect(breaks().x).toBeCloseTo(14, 4);
    const gem = new THREE.Vector3(); (view.inner as { bell: HeavenBell }).bell.gemAt(gem); frame.localToWorld(gem); expect(gem.x).toBeCloseTo(man.x, 1); expect(Math.abs(gem.z - man.z)).toBeLessThan(1.6);
  });

  it("stands still for three ticks at the heaviest blow while the rules' clock runs on, and has caught up when it drinks", async () => {
    const { view, start, to, bell } = await field(), inner = view.inner as { clock: number }; start(); to(WAIT + 314); const at = bell.clock; to(WAIT + 316); expect(bell.clock).toBe(at); expect(inner.clock * 60).toBeCloseTo(WAIT + 316, 5);
    to(WAIT + tickOf(lawClock.CALL) + 1); expect(bell.clock).toBeCloseTo(inner.clock - STAY, 6); expect(bell.age).toBeCloseTo(inner.clock, 6); to(tickOf(END_AT) + 2); expect(view.live).toBe(false);
  });

  it("thins to glass over a whole court while it stands, and is itself again when the lance flies; the siege keeps its own film time", async () => {
    const { start, to, bell, find } = await field(), u = bell.veil.u, pass = () => (bell as unknown as { frame: { pass: { enabled: boolean } } }).frame.pass.enabled; start(); to(tickOf(LAND)); const full = u.uGain!.value as number; expect(pass()).toBe(true);
    to(900); expect(u.uGain!.value).toBeLessThan(full * .5); expect(u.uCalm!.value).toBe(1); expect(pass()).toBe(false); expect(find("bell-hole").visible).toBe(false); expect(bell.siegeClock).toBeLessThan(lawClock.LANCE.begin); expect(veilCracks(bell)).toBe(0);
    to(tickOf(STAND.to) - 5); expect(veilCracks(bell)).toBeGreaterThan(1); to(tickOf(STAND.to) + 20); expect(bell.siegeClock * 60).toBeCloseTo(160, 4); to(tickOf(STAND.go)); expect(u.uCalm!.value).toBeCloseTo(0, 5); expect(u.uGain!.value).toBeCloseTo(full, 5); expect(bell.siegeClock).toBeCloseTo(bell.clock, 6); expect(pass()).toBe(true);
  });

  it("gives the ground, the painted disc, the plants and the lamps back, at its end and when it is stopped", async () => {
    const { scene, ground, view, start, to, find, lamps } = await field(), floor = scene.getObjectByName("ground-field")!, disc = scene.getObjectByName("open-formation-disc")!, whole = () => { expect(floor.renderOrder).toBe(0); expect(disc.visible).toBe(true); for (const n of ["bell-hole", "bell-melt", "bell-slabs", "bell-shadows"]) expect(find(n).visible, n).toBe(false); expect(find("heaven-bell-skill").visible).toBe(false); expect(find("bell-siege").visible).toBe(false); expect(lamps.lights.every(l => l.intensity === 0)).toBe(true); expect(TOUCH.uTouchAt.value.every(v => v.lengthSq() === 0)).toBe(true); };
    start(); to(120); expect(floor.renderOrder).toBe(-5); expect(disc.visible).toBe(false); expect(find("bell-slabs").visible).toBe(true); expect(find("bell-slabs").material.uniforms).toBeUndefined(); view.clear(false); whole();
    start(); to(400); /* it stands: the court is play's again */ expect(floor.renderOrder).toBe(0); expect(disc.visible).toBe(true); for (const n of ["bell-hole", "bell-slabs", "bell-shadows"]) expect(find(n).visible, n).toBe(false); expect(TOUCH.uTouchAt.value.every(v => v.lengthSq() === 0)).toBe(true); to(WAIT + 330); expect(lamps.lights.some(l => l.intensity > 0)).toBe(true); expect(TOUCH.uTouchAt.value.some(v => v.z > 0)).toBe(true); to(tickOf(END_AT) + 2); whole(); expect(ground.parent).toBe(scene);
  });

  it("answers a real bite with a small ring only while the rules guard him, at most four a second, and is silent once the siege is on", async () => {
    const { view, world, start, to, bell, jolts } = await field(), hits: number[] = [], bite = (age: number) => { if (age % 6 === 0) view.onEvent({ seat: 0, forge: { stage: "forge-block", castId: 3, castTick: 100, x: 4000, z: -18000 } }, world); }; start();
    const own = bell.answer.bind(bell); vi.spyOn(bell, "answer").mockImplementation((...a) => { const n = jolts.length, ok = own(...a); if (ok) hits.push(world.tick - 100); expect(jolts).toHaveLength(n); return ok; });
    to(tickOf(LAND) - 1, bite); expect(hits).toEqual([]); to(600, bite); expect(hits.length).toBeGreaterThan(8); to(tickOf(BURST_AT) + 40, bite);
    for (let i = 1; i < hits.length; i++) expect(hits[i]! - hits[i - 1]!).toBeGreaterThanOrEqual(15);
    expect(Math.max(...hits)).toBeLessThan(tickOf(STAND.to));
    expect(bell.audit.blows).toHaveLength(4); // the siege's own (the claw takes hold from two sides), no more
  });

  it("answers a strike from afar for its own seat only", async () => {
    const { view, world, start, to, bell } = await field(); start(); to(170); const spy = vi.spyOn(bell, "answer"); view.onBlock(1, world); expect(spy).not.toHaveBeenCalled(); view.onBlock(0, world); expect(spy).toHaveBeenCalledTimes(1); expect(spy.mock.calls[0]![0]).toBeCloseTo(0, 5); // the foe stands to the right
    to(1400); view.onBlock(0, world); expect(spy).toHaveBeenCalledTimes(2); to(tickOf(BURST_AT) + 5); view.onBlock(0, world); expect(spy).toHaveBeenCalledTimes(2);
  });

  it("cracks along the seams it will break on, from where it was struck: none before 0.70, more at each stage, reaching the lip near its end", async () => {
    const { bell, world, start, to } = await field(), cast = world.skills.forge![0]! as unknown as { id: number; wall: { full: number; armour: number } }, C = (bell as unknown as { cracks: { order: Float32Array; s: Float32Array; n: number } }).cracks, u = bell.veil.u;
    const wait = (at: number, worn: number) => { Object.assign(cast, { id: 3, wall: { full: 1000, armour: 1000 - worn } }); to(at); let k = 0; for (let i = 0; i < C.n; i++) if (C.order[i]! < u.uRift!.value) k++; return k; };
    start(); expect(wait(400, 690)).toBe(0); const a = wait(520, 710), b = wait(640, 860), c = wait(760, 960); console.log(a, b, c, C.n, u.uRift!.value);
    expect(a).toBeGreaterThan(20); expect(b).toBeGreaterThan(a * 2); expect(c).toBeGreaterThan(b); expect([...C.s].some((s, i) => s < .3 && C.order[i]! < u.uRift!.value)).toBe(true);
  });

  it("rings one bell only: beside a self of the hero nothing is drawn, and it ends with the law", () => {
    const parent = new THREE.Group(), self = BELL_LOOK.make(parent, { echo: true } as unknown as ForgePage, "", false); self.cast(1); expect(self.active).toBe(true); expect(parent.children[0]!.children).toHaveLength(0);
    for (let i = 0; i < tickOf(END_AT) - 1; i++) self.update(1 / 60); expect(self.active).toBe(true); self.update(2 / 60); expect(self.active).toBe(false);
  });
});
