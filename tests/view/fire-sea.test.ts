import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { FIRE_SEA, FIRE_SEA_SCALE } from "../../src/content/data/fire-sea";
import * as law from "../../src/content/data/fire-sea-clock";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { BeastState, World } from "../../src/content/types";
import { TINT, type CrowdInstance } from "../../src/view/crowd";
import { createOpenGround } from "../../src/view/open-ground";
import { SkillLamps } from "../../src/view/skill-lamps";
import type { SkillViewHost } from "../../src/view/skills/skill-views";
import { SKILL_VIEWS } from "../../src/view/skills/skill-views";
import { SEA_LOOK } from "../../src/view/skills/forge/sea-look";
import type { FireSea } from "../../src/view/skills/forge/sea/fire-sea";
import { BREAK, WELLS } from "../../src/view/skills/forge/sea/fire-sea-melt";
import { FOOT, SPREAD, WALL } from "../../src/view/skills/forge/sea/fire-sea-storm";
import { ForgeView, type ForgePage } from "../../src/view/skills/forge/view";
import { TOUCH, touchFallen, touchFoe } from "../../src/view/world-touch";

vi.mock("../../src/view/game-assets", () => ({
  gameImages: { loadAsync: async () => new THREE.DataTexture(new Uint8Array(4), 1, 1) },
  gameModels: { loadAsync: async () => { const scene = new THREE.Group(); scene.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }))); return { scene }; } },
}));

const { END, HIT, tickOf } = law, U = 60_000, MAN = new THREE.Vector3(2, 0, -18), views: ForgeView[] = [];
afterEach(() => { for (const v of views.splice(0)) v.dispose(); });

async function field(reduced = false) {
  const scene = new THREE.Scene(), layer = new THREE.Group(), ground = createOpenGround({ ...THANH_THACH_AI, arena: "open" }, { seed: 7 }); scene.add(layer, ground);
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400); camera.position.set(0, 61.8, 15); camera.lookAt(0, 0, -27.5); /* the play camera of the open field, as measured in the page */ camera.updateMatrixWorld();
  const lamps = new SkillLamps(scene), man = MAN.clone(), dims: number[] = [], host = { seat: 0, layer, scene, camera, reduced: () => reduced, warm: async () => {}, feet: (_: number, out: THREE.Vector3) => out.copy(man), hand: (_: number, out: THREE.Vector3) => out.copy(man), stop() {}, jolt() {}, light() {}, stage: { lamps, quality: () => "high", mount() {}, unmount() {}, compiled: undefined, dim: { ask: (_: unknown, k: { light: number }) => { dims.push(k.light); }, drop() { dims.push(1); } } } } as unknown as SkillViewHost;
  const view = new ForgeView(host, "hoa-hai", SEA_LOOK); views.push(view); await view.ready; const world = { tick: 100, beasts: { list: [] as unknown[] }, seats: [{ seat: 0 }], skills: {} } as unknown as World; let at = 100;
  const start = (castId = 3) => { at = world.tick; view.onEvent({ seat: 0, forge: { stage: "forge-cast", castId, castTick: at, x: man.x * 1000, z: man.z * 1000, toX: man.x * 1000, toZ: man.z * 1000 } } as never, world); };
  const to = (age: number, each?: () => void) => { while (world.tick - at < age) { world.tick++; view.frame(world, { alpha: 0, dt: 1 / 60 } as FrameInfo); each?.(); } };
  const find = (name: string) => { const o = scene.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; if (!o) throw Error("no " + name); return o; };
  return { scene, camera, ground, view, world, man, start, to, find, lamps, dims, sea: view.inner as FireSea, frame: find("forge-hoa-hai") };
}
const drawn = (x: number, z: number) => ({ x, z, size: 1, heading: 0, tint: TINT.none, tintMix: 0, knockX: 0, knockZ: 0, lift: 0, lean: 0 }) as unknown as CrowdInstance;
/** The middle of the court: 8.45 m ahead of him to the north. */
const MID = { x: MAN.x, z: MAN.z - 6.5 * FIRE_SEA_SCALE };

describe("Fire Sea on the game's field", () => {
  it("reads its times and its size from the law, and lasts as long", () => {
    expect(SEA_LOOK.scale).toBe(FIRE_SEA_SCALE); expect(SKILL_VIEWS["hoa-hai"].backdropTicks).toBe(tickOf(END));
    // As the film counted them, from the blow.
    expect(BREAK).toBeCloseTo(1.77, 9); expect(WALL[0]).toBeCloseTo(.3, 9); expect(WALL[1]).toBeCloseTo(.94, 9); expect(SPREAD[0]).toBeCloseTo(.64, 9); expect(SPREAD[1]).toBeCloseTo(1.56, 9);
    expect(WELLS.map(([at, force]) => [+at.toFixed(9), force])).toEqual([[1.42, 1], [2.17, .55]]);
  });

  it("keeps the law's clock from the cast to the end, and breaks out where the law strikes", async () => {
    const { view, sea, start, to, frame, find } = await field(); start(); expect(frame.position.toArray()).toEqual([MAN.x, 0, MAN.z]); expect(frame.scale.x).toBe(FIRE_SEA_SCALE);
    for (const age of [30, 180, 286, 500]) { to(age); expect(sea.clock * 60).toBeCloseTo(age, 6); }
    const bowl = find("fire-bowl").material.uniforms, foot = (bowl.uFoot!.value as THREE.Vector3).clone(), vent = bowl.uVent!.value as THREE.Vector4, mouth = frame.localToWorld(new THREE.Vector3(foot.x + vent.x, 0, foot.z + vent.y)), blow = FIRE_SEA.effect.strikes.find(s => s.tick === tickOf(law.BREAK))!;
    expect(frame.localToWorld(foot).toArray().map(v => +v.toFixed(6))).toEqual([MID.x, 0, +MID.z.toFixed(6)]);
    expect(mouth.x - MID.x).toBeCloseTo(blow.acrossMm! / 1000, 2); expect(MID.z - mouth.z).toBeCloseTo(blow.alongMm! / 1000, 2); expect(vent.w).toBe(FOOT.tear);
    to(539); expect(view.live).toBe(true); to(542); expect(view.live).toBe(false);
  });

  it("is thrown the same way every time, as in the film that was passed", async () => {
    const { view, start, to, find } = await field(), seeds: unknown[] = []; for (const id of [3, 11]) { start(id); to(200); seeds.push([...(find("fire-bowl").material.uniforms.uSplash!.value as THREE.Vector4[]).flatMap(v => v.toArray())].join()); view.clear(false); } expect(seeds[0]).toBe(seeds[1]);
  });

  it("gives the disc, the plants and the lamps back, at its end and when it is stopped", async () => {
    const { scene, view, sea, start, to, find, lamps, dims } = await field(), disc = scene.getObjectByName("open-formation-disc")!, parts = ["fire-bowl", "fire-slabs", "fire-shadows", "fire-spill", "fire-soft"];
    const whole = () => { expect(disc.visible).toBe(true); expect(sea.group.visible).toBe(false); for (const n of parts.filter(n => n !== "fire-spill")) expect(find(n).visible, n).toBe(false); expect(sea.apart.children.some(o => o.visible)).toBe(false); expect(lamps.lights.every(l => l.intensity === 0)).toBe(true); expect(dims.at(-1)).toBe(1); for (const u of [TOUCH.uTouchAt, TOUCH.uTouchBlow, TOUCH.uTouchLamp, TOUCH.uTouchGone]) expect(u.value.every(v => v.lengthSq() === 0)).toBe(true); };
    start(); to(120); expect(disc.visible).toBe(false); expect(find("fire-slabs").visible).toBe(true); expect(lamps.lights.some(l => l.intensity > 0)).toBe(true); view.clear(false); whole();
    start(); to(330); expect(TOUCH.uTouchGone.value.some(v => v.w === 1)).toBe(true); to(tickOf(END) + 2); expect(TOUCH.uTouchGone.value.some(v => v.w > 0)).toBe(false); whole();
  });

  it("draws foes on the burning court black, throws and burns those who fall there, and touches nobody else", async () => {
    const { start, to, world, view } = await field(), foe = { serial: 7, boss: false } as unknown as BeastState, live = (x: number, z: number) => { const d = drawn(x, z); touchFoe(foe, d); return d; };
    start(); to(tickOf(HIT) - 2); expect(live(MID.x + 4, MID.z).tint).toBe(TINT.none); to(tickOf(HIT) + 30);
    const black = live(MID.x + 4, MID.z), far = live(MID.x + 30, MID.z); expect(black.tint).toBe(TINT.soot); expect(black.tintMix).toBeGreaterThan(.9); expect(far.tint).toBe(TINT.none); expect(far.knockX).toBe(0);
    const dead = drawn(MID.x + 4, MID.z); expect(touchFallen(9, .5, .2, dead)).toBe(true); expect(dead.tint).toBe(TINT.soot); expect(dead.knockX).toBeGreaterThan(1); // struck down by the blow: thrown on outwards
    const later = drawn(MID.x + 4, MID.z); expect(touchFallen(10, .05, 0, later)).toBe(true); expect(later.knockX).toBe(0); // it fell on the hot floor
    expect(touchFallen(11, .1, 0, drawn(MID.x + 30, MID.z))).toBe(false);
    to(500); expect(live(MID.x + 4, MID.z).tintMix).toBeLessThan(black.tintMix!); view.clear(false); void world; expect(live(MID.x + 4, MID.z).tint).toBe(TINT.none); expect(touchFallen(12, .1, 0, drawn(MID.x, MID.z))).toBe(false);
  });

  it("stays where it was cast while he walks: the crust is low under his feet, and foes stand on the swell everywhere else", async () => {
    const { start, to, man, find, frame } = await field(), foe = { serial: 7, boss: false } as unknown as BeastState, lift = (x: number, z: number) => { const d = drawn(x, z); touchFoe(foe, d); return d.lift ?? 0; };
    start(); to(120); const u = find("fire-bowl").material.uniforms, foot = (u.uFoot!.value as THREE.Vector3).clone(); expect((u.uMan!.value as THREE.Vector3).length()).toBeCloseTo(0, 6);
    man.x += 5.2; to(tickOf(law.BREAK) - 2); expect(frame.position.x).toBe(MAN.x); expect(u.uFoot!.value).toEqual(foot); expect((u.uMan!.value as THREE.Vector3).x).toBeCloseTo(4, 6); expect((u.uHero!.value as THREE.Vector3).x).toBe(0);
    expect(lift(MID.x, MID.z)).toBeGreaterThan(3); expect(lift(man.x, man.z)).toBeLessThan(.25); expect(lift(MID.x + 30, MID.z)).toBeLessThan(.01); to(tickOf(law.BREAK) + 4); expect(lift(MID.x, MID.z)).toBeLessThan(1);
  });

  it("hangs as high as in the film, and lower only where the picture has no room for it", async () => {
    const { start, to, find, man, scene, camera } = await field(), heart = () => (find("fire-heart").material.uniforms.centre!.value as THREE.Vector3).y; start(); to(172); expect(Math.abs(heart() - 10.5)).toBeLessThan(.06); // it shivers a little to(tickOf(END) + 2);
    man.z = -28; start(); to(172); const low = heart(); expect(low).toBeLessThan(8); expect(low).toBeGreaterThan(2.5); expect(new THREE.Vector3(man.x, (low + 3) * FIRE_SEA_SCALE, man.z - 6.5 * FIRE_SEA_SCALE).project(camera).y).toBeLessThan(.95); void scene;
  });

  it("draws its fire again if another skill has put the scene's hook back as it was", async () => {
    const { scene, sea, start, to } = await field(), was = scene.onBeforeRender; sea.prepareWater({ getDrawingBufferSize: (v: THREE.Vector2) => v.set(64, 36), getRenderTarget: () => null, getClearAlpha: () => 1, getClearColor() {}, setClearColor() {}, setRenderTarget() {}, render() {}, autoClear: true } as unknown as THREE.WebGLRenderer);
    const mine = scene.onBeforeRender; expect(mine).not.toBe(was); scene.onBeforeRender = was; start(); to(40); expect(scene.onBeforeRender).not.toBe(was); sea.dispose(); expect(scene.onBeforeRender).toBe(was);
  });

  it("burns one court only: beside a self of the hero nothing is drawn, and it ends with the law", () => {
    const parent = new THREE.Group(), self = SEA_LOOK.make(parent, { echo: true } as unknown as ForgePage, "", false); self.cast(1); expect(self.active).toBe(true); expect(parent.children[0]!.children).toHaveLength(0);
    for (let i = 0; i < tickOf(END) - 1; i++) self.update(1 / 60); expect(self.active).toBe(true); self.update(2 / 60); expect(self.active).toBe(false);
  });
});
