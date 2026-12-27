/** The field on which the sword films are tested (earthsplitter.test.ts, tidebreaker.test.ts): the game's open ground, one foe's mesh, a skill of somebody else, and a renderer that only notes what it is asked to draw. */
import * as THREE from "three";
import type { FrameInfo } from "../../src/app/contracts";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { SkillId, World } from "../../src/content/types";
import { createOpenGround } from "../../src/view/open-ground";
import { SkillLamps } from "../../src/view/skill-lamps";
import type { SkillViewHost } from "../../src/view/skills/skill-views";
import { type ForgeLook, ForgeView } from "../../src/view/skills/forge/view";

export const HERO = new THREE.Vector3(2, 0, -18);
const views: ForgeView[] = [];
export const clearField = (): void => { for (const v of views.splice(0)) v.dispose(); };
/** As much of a renderer as the picture of the ground and the half-size fire ask of it. */
function pen(shots: string[][], scene: () => THREE.Scene) {
  let target: THREE.WebGLRenderTarget | null = null;
  return { shadowMap: { autoUpdate: true }, autoClear: true, initTexture() {}, initRenderTarget() {}, getRenderTarget: () => target, setRenderTarget: (t: THREE.WebGLRenderTarget | null) => { target = t; }, getDrawingBufferSize: (v: THREE.Vector2) => v.set(1920, 1080), getClearAlpha: () => 1, getClearColor: (c: THREE.Color) => c, setClearColor() {},
    render: (what: THREE.Object3D) => { if (what === scene()) { const seen: string[] = []; what.traverseVisible(o => { if (o.name) seen.push(o.name); }); shots.push(seen); } } } as unknown as THREE.WebGLRenderer;
}
/** `skill` over the game's own open ground, on the rules' clock. The files are the test's to mock (game-assets). */
export async function filmField(skill: SkillId, look: ForgeLook, stabMm: number, reduced = false, aspect = 16 / 9) {
  const scene = new THREE.Scene(), layer = new THREE.Group(), fx = new THREE.Group(), actors = new THREE.Group(), other = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), foeMesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), ground = createOpenGround({ ...THANH_THACH_AI, arena: "open" }, { seed: 7 }), man = HERO.clone(), dims: number[] = [], shots: string[][] = [], levels = { light: 1 }, sun = new THREE.HemisphereLight(0xffffff, 0x222222, 1.5), taken: number[] = [];
  fx.name = "fx"; actors.name = "actors"; other.name = "ice"; other.renderOrder = 1; foeMesh.name = "foe"; actors.add(foeMesh); fx.add(layer, other); scene.add(ground, actors, fx, sun);
  const camera = new THREE.PerspectiveCamera(28, aspect, 1, 400); camera.position.set(0, 43, 12); camera.lookAt(0, 0, -24); camera.updateMatrixWorld();
  const lamps = new SkillLamps(scene), host = { seat: 0, layer, scene, camera, renderer: pen(shots, () => { taken.push(sun.intensity, lamps.lights[0]!.intensity); return scene; }), reduced: () => reduced, warm: async () => {}, feet: (_: number, out: THREE.Vector3) => out.copy(man), hand: (_: number, out: THREE.Vector3) => out.copy(man), stop() {}, jolt() {}, light() {}, stage: { lamps, quality: () => "high", mount() {}, unmount() {}, compiled: undefined, dim: { levels, ask: (_: string, o: { light: number }) => { dims.push(o.light); }, drop: () => { dims.push(1); } } } } as unknown as SkillViewHost;
  const view = new ForgeView(host, skill, look); views.push(view); await view.ready; const cast = { castTick: 100 }, world = { tick: 100, beasts: { list: [] }, seats: [{ seat: 0 }], skills: {} } as unknown as World;
  const start = () => { cast.castTick = world.tick; view.onEvent({ seat: 0, forge: { stage: "forge-cast", castId: 3, castTick: world.tick, x: man.x * 1000, z: man.z * 1000, toX: man.x * 1000, toZ: man.z * 1000 - stabMm } as never }, world); };
  const to = (age: number, each?: (age: number) => void) => { while (world.tick - cast.castTick < age) { world.tick++; each?.(world.tick - cast.castTick); view.frame(world, { alpha: 0, dt: 1 / 60 } as FrameInfo); } };
  const find = (name: string) => scene.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, inWorld = (p: THREE.Vector3) => scene.getObjectByName("forge-" + skill)!.localToWorld(p.clone());
  return { scene, camera, view, world, man, start, to, find, inWorld, lamps, dims, shots, other, foeMesh, levels, sun, taken };
}
