/** Ice Meteor Rain v13 end to end without a GPU: a real sim cast drives the real fx and actors views, tick by tick. */
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import type { SimEvent } from "../../src/content/types";
import { createActors } from "../../src/view/actors";
import { createFx, type FxDeps } from "../../src/view/fx";
import type { Renderer3D } from "../../src/view/renderer";
import { addBeast, advance, at, castOf, makeWorld } from "../sim/combat-fixture";
import { labCamera, stubLoaders } from "./fixtures/ice-meteor-v13-harness";

vi.mock("../../src/view/skills/hero-formation-view", () => ({ HeroFormationView: class { async preload() {} onEvents() {} frame() {} clear() {} dispose() {} } }));
vi.mock("../../src/view/line-volley-fx", () => ({ createLineVolleyFx: () => null }));
let stub: ReturnType<typeof stubLoaders>;
beforeEach(() => { stub = stubLoaders(); });
afterEach(() => { stub.restore(); vi.unstubAllGlobals(); });

async function setup() {
  const { world } = makeWorld({ mode: "survival" });
  world.seats[0]!.loadout = { ...world.seats[0]!.loadout, slot4: "frost-lance" };
  for (const hero of world.heroes ?? []) { hero.x = 0; hero.z = 0; }
  for (let i = 0; i < 12; i += 1) { const b = addBeast(world, "thach-thu", { x: -5 + (i % 6) * 2, z: -8 - 3 * Math.floor(i / 6) }); b.hp = b.hpMax = 1e8; }
  const scene = new THREE.Scene(), camera = labCamera(), rest = camera.projectionMatrix.clone();
  const layers = { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() }; scene.add(layers.ground, layers.actors, layers.fx);
  const renderer = { quality: "high", camera, scene, layers, stage: { renderer: {}, size: { width: 1920, height: 1080 }, scene } } as unknown as Renderer3D;
  const actors = createActors(renderer, { capacity: 64, moteTexture: new THREE.Texture() });
  vi.stubGlobal("document", {});
  const part = () => ({ show() {}, spark() {}, puff() {}, update() {}, dispose() {}, clear() {}, field: null, live: 0, ready: Promise.resolve() });
  const fx = createFx(renderer, { deps: { hitFx: part, damageNumbers: part, inkSmoke: part, swords: part } as unknown as FxDeps, locate: actors.locate.bind(actors) });
  await fx.preload!(world);
  vi.unstubAllGlobals();
  /** Shake: the projection's shift, as px of a 1080p view. */
  const shift = (): number => Math.hypot(camera.projectionMatrix.elements[8]! * 960, camera.projectionMatrix.elements[9]! * 540);
  /** Zoom the render alone gets, over the frame's own projection. */
  const zoom = (): number => { const plain = camera.projectionMatrix.elements[5]!; (scene.onBeforeRender as () => void)(); const k = camera.projectionMatrix.elements[5]! / plain; (scene.onAfterRender as () => void)(); expect(camera.projectionMatrix.elements[5]).toBe(plain); return k; };
  const cast = (): void => { world.skills.seats[0]!.cooldownUntil[4] = 0; expect(resolveCast(world, castOf(world, 4, { origin: at(0, 0), aim: at(0, -9) }))).toBe(true); };
  return { world, scene, camera, rest, layers, actors, fx, shift, zoom, cast };
}
const frameInfo = (n: number): FrameInfo => ({ dt: 1 / 60, worldDt: 1 / 60, alpha: 0, now: 1000 + n * 1000 / 60, local: {} }) as unknown as FrameInfo;

it("plays two casts 454 ticks apart, contacts on their sim ticks, foes thrown without a jump, and leaves nothing behind", async () => {
  const { world, camera, rest, layers, actors, fx, shift, zoom, cast } = await setup();
  const drawn = new Map<number, { x: number; z: number; lift: number }>(), set = actors.crowd.set.bind(actors.crowd);
  let jump = 0, hop = 0;
  vi.spyOn(actors.crowd, "set").mockImplementation((id, s) => {
    const now = { x: s.x + (s.knockX ?? 0), z: s.z + (s.knockZ ?? 0), lift: s.lift ?? 0 }, was = drawn.get(id);
    if (was) jump = Math.max(jump, Math.hypot(now.x - was.x, now.z - was.z)); hop = Math.max(hop, now.lift);
    drawn.set(id, now); set(id, s);
  });
  const stops: number[] = [], shakes: number[] = [], start = world.tick; let lastStop = 0, contacts = 0, zoomed = 0;
  world.events.drain();
  for (let n = 0; n < 454 + 690; n += 1) {
    if (n === 0 || n === 454) cast();
    advance(world, 1, [stepSkills]);
    const events = world.events.drain() as SimEvent[], info = frameInfo(n);
    contacts += events.filter(e => e.type === "skill-fx" && e.stage === "frost-impact").length;
    camera.updateProjectionMatrix();
    for (const v of [actors, fx]) v.onEvents(events, world);
    for (const v of [actors, fx]) v.frame(world, info);
    if (fx.hitStop.from !== lastStop) { lastStop = fx.hitStop.from; stops.push(world.tick - 1 - start, Math.round(fx.hitStop.until - fx.hitStop.from)); }
    shakes.push(shift());
    if (zoom() > 1.02) zoomed += 1;
  }
  expect(contacts).toBe(82);
  expect(stops).toEqual([494, 70, 454 + 494, 70]); // One hit stop a cast, on the finishing blow's own tick.
  expect(Math.max(...shakes.slice(0, 60))).toBe(0); expect(Math.max(...shakes.slice(494, 510))).toBeGreaterThan(Math.max(...shakes.slice(120, 440)));
  // The rain shakes blow by blow, as in the lab (the shared jolt held the screen for 227 of these 303 frames); the finisher for 0.46 s.
  const rain = shakes.slice(117, 420).filter(px => px > 0).length;
  console.info("rain frames shaken", rain, "of 303; finisher", shakes.slice(494, 540).filter(px => px > 0).length, "frames, peak px", Math.max(...shakes.slice(494, 540)).toFixed(1));
  expect(rain).toBeGreaterThan(60); expect(rain).toBeLessThan(170);
  expect(shakes.slice(454 + 494 + 28).every(px => px === 0)).toBe(true); expect(Math.max(...shakes)).toBeLessThanOrEqual(19);
  expect(zoomed).toBeGreaterThan(8);
  expect(hop).toBeGreaterThan(0.8); expect(hop).toBeLessThan(2);
  expect(jump).toBeLessThan(0.45); // The finish throws a body 1.76 m over 0.12 s: at most ~0.37 m a frame.
  expect(fx.playingOut).toBe(false);
  fx.dispose(); actors.dispose();
  expect(layers.fx.children).toHaveLength(0);
  camera.updateProjectionMatrix(); expect(camera.projectionMatrix.equals(rest)).toBe(true);
});

it("shakes and zooms for a finishing blow that wins the match on its own tick, in the app's order", async () => {
  const { world, actors, fx, shift, zoom, cast } = await setup();
  world.events.drain(); cast();
  let peak = 0, zoomed = 0, shaken = 0, n = 0;
  for (; n <= 494; n += 1) {
    advance(world, 1, [stepSkills]);
    const events = world.events.drain() as SimEvent[];
    if (n < 494) { for (const v of [actors, fx]) v.onEvents(events, world); for (const v of [actors, fx]) v.frame(world, frameInfo(n)); continue; }
    // app.ts: follow() → finish() clears the scene, then only the panels get the batch; fx gets it through playOut.
    expect(events.some(e => e.type === "skill-fx" && e.stage === "frost-impact")).toBe(true);
    expect(shift()).toBe(0);
    world.phase = "victory"; actors.clear(); fx.clear(true);
    expect(fx.playingOut).toBe(true);
    fx.playOut(world, frameInfo(n), events);
  }
  for (; fx.playingOut && n < 900; n += 1) { peak = Math.max(peak, shift()); if (shift() > 0) shaken += 1; if (zoom() > 1.02) zoomed += 1; fx.playOut(world, frameInfo(n), []); }
  expect(peak).toBeGreaterThan(6); expect(shaken).toBeGreaterThan(15); expect(shaken).toBeLessThanOrEqual(28); expect(zoomed).toBeGreaterThan(4);
  expect(n).toBeGreaterThan(640); expect(n).toBeLessThan(700); // The aftermath still ends by itself.
  fx.dispose(); actors.dispose();
});

it("holds the gold pad back and the foes' cold edge up for the whole slow lotus rain, then lets both go", async () => {
  const { world, scene, actors, fx, cast } = await setup();
  Object.assign(world.header, { iceRain: "lotus" });
  const pad = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { uAlpha: { value: 1 } } }));
  pad.name = "still-mind-lotus-pad-t1"; scene.add(pad);
  const padAlpha = (): number => { const a = [null, scene, null, pad.geometry, pad.material] as unknown as Parameters<THREE.Object3D["onBeforeRender"]>; pad.onBeforeRender(...a); const shown = pad.material.uniforms.uAlpha!.value as number; pad.onAfterRender(...a); return shown; };
  const rim = new Map<number, number>(), set = actors.crowd.set.bind(actors.crowd);
  vi.spyOn(actors.crowd, "set").mockImplementation((id, s) => { rim.set(id, s.rimCold ?? 0); set(id, s); });
  world.events.drain(); cast();
  const seen = new Map<number, { pad: number; low: number; high: number }>();
  for (let n = 0; n <= 800; n += 1) {
    advance(world, 1, [stepSkills]);
    const events = world.events.drain() as SimEvent[];
    for (const v of [actors, fx]) v.onEvents(events, world);
    for (const v of [actors, fx]) v.frame(world, frameInfo(n));
    seen.set(n, { pad: padAlpha(), low: Math.min(...rim.values()), high: Math.max(...rim.values()) });
  }
  expect(rim.size).toBe(12);
  // The edge stays until 1.37 s after the burst (tick 564); the ice glaze alone gives at most 0.45.
  for (const n of [400, 640]) expect(seen.get(n)!.low, "rim at " + n).toBeGreaterThan(0.6);
  expect(seen.get(725)!.high).toBe(0);
  // Back only over the cast's last 40 ticks: 701 to 741.
  for (const n of [400, 690]) expect(seen.get(n)!.pad, "pad at " + n).toBeCloseTo(0.2, 2);
  expect(seen.get(800)!.pad).toBeGreaterThan(0.99);
  fx.dispose(); actors.dispose();
});
