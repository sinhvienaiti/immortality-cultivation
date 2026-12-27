import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { END, GO, HIT, tick } from "../../src/content/data/dragon-clock";
import { MIRROR } from "../../src/content/data/forge";
import type { SkillId, World } from "../../src/content/types";
import { SkillLamps } from "../../src/view/skill-lamps";
import { CoilingDragon } from "../../src/view/skills/forge/coiling-dragon";
import { INK_FRAMES, InkPrint } from "../../src/view/skills/forge/ink-print";
import { ThunderDragon } from "../../src/view/skills/forge/thunder-dragon";
import type { ForgePage } from "../../src/view/skills/forge/view";
import { SKILL_VIEWS, type SkillFx, type SkillViewHost } from "../../src/view/skills/skill-views";

vi.mock("../../src/view/game-assets", () => ({
  gameImages: { loadAsync: async () => new THREE.DataTexture(new Uint8Array(4), 1, 1) },
  gameModels: { loadAsync: async () => { const scene = new THREE.Group(); scene.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial())); return { scene }; } },
}));

// The silk paints two small pictures of its own; nothing here reads them.
const paint = new Proxy({} as Record<string, unknown>, { get: (own, k: string) => own[k] ?? ((...a: number[]) => k === "getImageData" ? { data: new Uint8ClampedArray(4 * a[2]! * a[3]!) } : { addColorStop() {} }) });
vi.stubGlobal("document", { createElement: () => ({ width: 1, height: 1, getContext: () => paint }) });
vi.stubGlobal("Image", class { width = 1; height = 1; onload?: () => void; set src(_: string) { queueMicrotask(() => this.onload?.()); } async decode() {} addEventListener(_: string, f: () => void) { this.onload = f; } });

const FIGURE = 1 << 30;
/** Counts what the print asks of the renderer, and what each scene shows its camera at that moment. */
function screen(width = 640, height = 360) {
  const seen: { kind: "copy" | "figures" | "quad"; lit: number; drawn: string[] }[] = [];
  const count = (scene: THREE.Object3D, camera: THREE.Camera) => { let lit = 0; const drawn: string[] = []; scene.traverseVisible(o => { if (!o.layers.test(camera.layers)) return; if ((o as THREE.Light).isLight) lit++; else if ((o as THREE.Mesh).material) drawn.push(o.name); }); return { lit, drawn }; };
  const size = new THREE.Vector2(width, height); let target: THREE.WebGLRenderTarget | null = null;
  const renderer = {
    autoClear: true, shadowMap: { autoUpdate: true }, getDrawingBufferSize: (out: THREE.Vector2) => out.copy(size), getClearAlpha: () => 1, getClearColor: (c: THREE.Color) => c, setClearColor() {}, getRenderTarget: () => target, setRenderTarget: (t: THREE.WebGLRenderTarget | null) => { target = t; },
    copyFramebufferToTexture: () => { seen.push({ kind: "copy", lit: 0, drawn: [] }); },
    render: (scene: THREE.Object3D, camera: THREE.Camera) => { seen.push(target ? { kind: "figures", ...count(scene, camera) } : { kind: "quad", lit: 0, drawn: [] }); },
  } as unknown as THREE.WebGLRenderer;
  return { renderer, seen, size };
}
function court(low = false) {
  const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(), ground = new THREE.Group(), layer = new THREE.Group(), foe = new THREE.Group(); scene.add(ground, layer, foe, new THREE.DirectionalLight());
  // A lamp that stands inside the ground: with the ground hidden the crowd would be lit by one light less, and linked anew.
  ground.add(new THREE.PointLight()); const add = (to: THREE.Object3D, name: string, m: THREE.Material) => { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m); mesh.name = name; to.add(mesh); };
  add(ground, "floor", new THREE.MeshStandardMaterial()); add(layer, "skill", new THREE.MeshBasicMaterial()); add(foe, "body", new THREE.MeshStandardMaterial()); add(foe, "aura", new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  let draw: ((r: THREE.WebGLRenderer) => void) | null = null; const page = { scene, eye, low: () => low, alive: () => [foe], upload() {}, overlay: (o: { draw(r: THREE.WebGLRenderer): void }) => { draw = r => o.draw(r); return () => { draw = null; }; } } as unknown as ForgePage;
  return { scene, eye, page, draw: (r: THREE.WebGLRenderer) => draw?.(r), get mounted() { return draw !== null; } };
}
const COLOURS = { paper: 0xffffff, ink: 0 }, AT = new THREE.Vector3();

describe("the print of ink", () => {
  it("links and allocates before the match and lasts four frames at the blow", async () => {
    const c = court(), s = screen(), print = new InkPrint(c.page, COLOURS, false); await print.loaded; print.warm(s.renderer); expect(s.seen.map(x => x.kind)).toEqual(["copy", "figures", "quad"]); s.seen.length = 0;
    const drawn = (age: number) => { s.seen.length = 0; print.update(age / 60, AT); c.draw(s.renderer); return s.seen.length > 0; };
    for (let i = -90; i < 0; i++) expect(drawn(i), String(i)).toBe(false); for (let i = 0; i < INK_FRAMES; i++) expect(drawn(i), String(i)).toBe(true); expect(drawn(INK_FRAMES)).toBe(false);
    s.size.set(800, 450); expect(drawn(-30)).toBe(true); expect(drawn(-29)).toBe(false); // another picture size is made before the blow, once
    print.update(0, AT); print.hide(); s.seen.length = 0; c.draw(s.renderer); expect(s.seen).toEqual([]); print.dispose(); expect(c.mounted).toBe(false);
  });

  it("keeps every light of the scene and draws solid bodies only, then leaves scene and camera as they were", async () => {
    const c = court(), s = screen(), print = new InkPrint(c.page, COLOURS, false); await print.loaded; const mask = c.eye.layers.mask; print.warm(s.renderer);
    expect(s.seen[1]).toEqual({ kind: "figures", lit: 2, drawn: ["body"] }); expect(c.eye.layers.mask).toBe(mask); expect(s.renderer.shadowMap.autoUpdate).toBe(true); c.scene.traverse(o => { expect(o.layers.mask & FIGURE, o.name).toBe(0); expect(o.visible).toBe(true); });
  });

  it.each([["on Low", true, false], ["with reduced motion", false, true]] as const)("draws nothing %s", async (_, low, reduced) => {
    const c = court(low), s = screen(), print = new InkPrint(c.page, COLOURS, reduced); await print.loaded; print.warm(s.renderer); for (let i = -60; i < 8; i++) { print.update(i / 60, AT); c.draw(s.renderer); } expect(s.seen).toEqual([]);
  });
});

const views: SkillFx[] = []; afterEach(() => { for (const v of views.splice(0)) v.dispose?.(); });
async function field(id: "loi-long" | "hoa-long", second: SkillId = "hoi-kiem-ho-than") {
  const scene = new THREE.Scene(), layer = new THREE.Group(), man = new THREE.Vector3(2, 0, -18), dims: number[] = []; scene.add(layer); const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400); camera.position.set(0, 43, 12); camera.lookAt(0, 0, -24); camera.updateMatrixWorld();
  const host = { seat: 0, layer, scene, camera, reduced: () => false, warm: async () => {}, feet: (_: number, out: THREE.Vector3) => out.copy(man), hand: (_: number, out: THREE.Vector3) => out.copy(man), stop() {}, jolt() {}, light() {}, stage: { lamps: new SkillLamps(scene), quality: () => "high", mount() {}, unmount() {}, compiled: undefined, dim: { ask: (_: unknown, k: { light: number }) => { dims.push(k.light); }, drop() {}, levels: { light: 1 }, withDaylight: (f: () => void) => f() } } } as unknown as SkillViewHost;
  const view = SKILL_VIEWS[id].create(host); views.push(view); await view.ready; const cast = { seat: 0, castTick: 100 }, world = { tick: 100, beasts: { list: [] }, seats: [{ seat: 0, loadout: { skills: ["nguyet-nhan-lien-hoan", second, "frost-lance", id] } }], skills: { forge: [cast] } } as unknown as World;
  const start = (echo?: number) => { cast.castTick = world.tick; view.onEvent?.({ seat: 0, forge: { stage: "forge-cast", ...(echo === undefined ? {} : { echo }), castId: 3, castTick: world.tick, x: 2000, z: -18000, toX: 2000, toZ: -27000 } } as never, world); };
  const to = (age: number) => { while (world.tick - cast.castTick < age) { world.tick++; view.frame?.(world, { alpha: 0, dt: 1 / 60 } as FrameInfo); } };
  return { view, start, to, dims };
}
/** The dragon that is drawn when `start` casts it. */
function castOf(start: () => void): CoilingDragon { const own = CoilingDragon.prototype.cast; let made: CoilingDragon | null = null; const spy = vi.spyOn(CoilingDragon.prototype, "cast").mockImplementation(function (this: CoilingDragon, seed?: number) { made = this; own.call(this, seed); }); start(); spy.mockRestore(); return made!; }

describe("Thunder Dragon on the game's field", () => {
  it("opens its eyes in the dark before the head, sinks a cloud before the dive, and leaves nothing behind", async () => {
    const f = await field("loi-long"), own = castOf(() => f.start()) as unknown as { eyes: { mesh: THREE.Mesh }; den: { mesh: THREE.Mesh }; cloud: { mesh: THREE.Mesh }; print: { age: number }; active: boolean }; expect(own).toBeInstanceOf(ThunderDragon);
    f.to(tick(GO) - 40); expect(own.eyes.mesh.visible).toBe(false); expect(own.den.mesh.visible).toBe(true); f.to(tick(GO) - 18); expect(own.eyes.mesh.visible).toBe(true); f.to(tick(GO) + 11); expect(own.eyes.mesh.visible).toBe(false);
    f.to(tick(HIT) - 6); expect(own.cloud.mesh.visible).toBe(true); f.to(tick(HIT)); expect(own.print.age * 60).toBeCloseTo(0, 6); f.to(tick(HIT) + 12); expect(own.cloud.mesh.visible).toBe(false);
    f.to(tick(END) + 2); expect(own.active).toBe(false); for (const o of [own.eyes, own.den, own.cloud]) expect(o.mesh.visible).toBe(false); expect(own.print.age).toBe(-9);
    f.start(); f.to(tick(HIT) - 6); f.view.clear?.(false); for (const o of [own.eyes, own.den, own.cloud]) expect(o.mesh.visible).toBe(false); expect(own.print.age).toBe(-9);
  });

  it("prints and darkens for the hero's own cast only: a self beside him sends the dragon alone", async () => {
    const f = await field("loi-long", MIRROR.id as SkillId); f.start(); f.to(1); await new Promise(done => setTimeout(done, 200)); expect(castOf(() => f.start(0))).not.toBeInstanceOf(ThunderDragon);
  });

  it("leaves the other dragons as they were", async () => {
    const f = await field("hoa-long"), own = castOf(() => f.start()); expect(own).toBeInstanceOf(CoilingDragon); expect(own).not.toBeInstanceOf(ThunderDragon); expect((own as unknown as { breath: { hush: number; fade: number } }).breath).toEqual({ hush: .17, fade: .17 * .8 });
  });
});
