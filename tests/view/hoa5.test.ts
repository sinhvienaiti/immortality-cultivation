import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PerspectiveCamera, Scene, Texture, TextureLoader, Vector3 } from "three";
import { soulHit } from "../../src/view/souls/absorb-times";
import { soulBurst } from "../../src/view/souls/field";
import { FlameField } from "../../src/view/souls/hoa5-field";
import { Arc, coming, Flame, homing, KNOTS } from "../../src/view/souls/hoa5-flame";
import { soulPose, SoulProjection } from "../../src/ui/soul-layout";

const dt = 1 / 60, cam = new PerspectiveCamera(28, 16 / 9, 1, 400);
cam.position.set(0, 35, 31); cam.lookAt(0, 0, -7.5); cam.updateMatrixWorld();
let field: FlameField;
const make = <T extends FlameField>(f: T) => { f.projection.set(cam, 1920, 1080); f.qi.face(cam); return f; };
beforeEach(() => { vi.spyOn(TextureLoader.prototype, "load").mockImplementation(() => new Texture()); field = make(new FlameField(new Scene(), () => {})); });
afterEach(() => { field.dispose(); vi.restoreAllMocks(); });
function pose(x: number, z: number, wx = x + 1, wy = 1.8, wz = z, letters = 4) {
  const p = soulPose();
  p.source.set(x, 0, z); p.rest.set(wx, wy, wz); p.centre.copy(p.rest); p.emWidth = letters * .67 + .6; p.placed = true; field.projection.project(p, wx, wy, wz);
  return p;
}
const word = (text: string) => ({ text, font: "%", offsets: Float32Array.from(text, (_, i) => (i - (text.length - 1) / 2) * .56) });
const busy = () => field["flames"].filter(f => f.key).length;
const sound = () => [field.layer.fire, field.layer.body, field.layer.sparks, field.layer.pools].every(b => b.count <= b.max && b.parts.every(p => (p.array as Float32Array).subarray(0, b.count * p.itemSize).every(Number.isFinite)));
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;

it("flies one bend and never stops on the way", () => {
  for (const pace of [coming, homing]) { let was = -1; for (let k = 0; k <= 1.0001; k += .02) { const s = pace(k); expect(s).toBeGreaterThan(was); was = s; } expect(pace(1)).toBeCloseTo(1, 5); }
  const arc = new Arc().lay(0, 0, 5, 1, .6, .5); let x = 0, y = 0;
  for (let i = 1; i <= 20; i++) { arc.at(i / 20); expect(Math.hypot(arc.x - x, arc.y - y)).toBeCloseTo(arc.length / 20, 1); x = arc.x; y = arc.y; }
});
it("lays its tail where it has been, and stands up when it rests", () => {
  const c = new SoulProjection().set(cam, 1920, 1080), f = new Flame().light(.3, -5, 1, -4, -1, 0, 0), out = new Float32Array(KNOTS * 2);
  for (let i = 1; i <= 40; i++) f.go(-5 + i * .15, 1, -4, dt);
  expect(f.lay(out, 0, 2, c, 0, 0)).toBeCloseTo(2, 5);
  for (let i = 0; i < KNOTS; i++) { expect(out[i * 2]).toBeCloseTo(-(i + 1) * .25, 1); expect(Math.abs(out[i * 2 + 1]!)).toBeLessThan(.05); }
  f.airy = true; for (let i = 0; i < 60; i++) f.go(1, 1, -4, dt);
  f.lay(out, 0, 1.2, c, 0, 0);
  expect(out[KNOTS * 2 - 1]).toBeGreaterThan(1.1); expect(Math.abs(out[KNOTS * 2 - 2]!)).toBeLessThan(.2);
});
it("turns no more than 70 degrees to any word, runs to its end, and stays there as the same flame", () => {
  let id = 1;
  for (const text of ["cat", "book", "kingdom"]) for (const [dx, dy, dz] of [[0, 1.8, 0], [.4, 4.2, 0], [4, 1.8, -2], [-5, 3, 1], [1, 1.8, 6], [-2, 1.8, -7], [6, 1.8, 3]] as const) for (const sky of [false, true]) {
    const p = pose(-1, -5, -1 + dx, dy, -5 + dz, text.length), w = word(text), way: number[][] = [], q = { x: 0, y: 0 }; id++;
    let key = 0;
    for (let t = 0; t < 1.6; t += dt) {
      field.begin(dt); p.elapsed = t; field.orb(p, sky, 1, false, 1, id, w); field.end();
      const f = field["lamps"].find(l => l.id === id)!.flame!; key ||= f.key; expect(f.key).toBe(key);
      const m = field.projection.vp.elements, k = 1 / (m[3]! * f.x + m[7]! * f.y + m[11]! * f.z + m[15]!); q.x = (m[0]! * f.x + m[4]! * f.y + m[8]! * f.z + m[12]!) * k * 960; q.y = (m[1]! * f.x + m[5]! * f.y + m[9]! * f.z + m[13]!) * k * 540; way.push([q.x, q.y]);
    }
    let turned = 0, last: number | null = null;
    for (let i = 1; i < way.length; i++) { const x = way[i]![0]! - way[i - 1]![0]!, y = way[i]![1]! - way[i - 1]![1]!; if (Math.hypot(x, y) < .4) continue; const a = Math.atan2(y, x); if (last !== null) { expect(angle(last, a)).toBeLessThan(6); turned += angle(last, a); } last = a; }
    expect(turned).toBeLessThan(70);
    const lamp = field["lamps"].find(l => l.id === id)!, em = p.em / p.ppm, end = way.at(-1)![0]! - (p.x - 960);
    expect(Math.abs(end) / p.ppm / em).toBeCloseTo(w.offsets.at(-1)! + .66, 1); expect(lamp.front).toBeGreaterThan(1.4);
  }
});
it("sends six words and four homecomings on their way inside its pools, and gives every flame back", () => {
  const poses = Array.from({ length: 6 }, (_, i) => pose(-12 + i * 5, -6)), hero = { x: 2, z: 4 }, chest = new Vector3(2, 1.05, 4), w = word("book");
  for (let t = 0; t < 1.5; t += dt) { field.begin(dt); poses.forEach((p, i) => { p.elapsed = t; field.orb(p, false, 1, false, 1, i, w); }); field.end(); expect(sound()).toBe(true); }
  expect(busy()).toBe(6);
  const bursts = Array.from({ length: 4 }, (_, i) => Object.assign(soulBurst(), { id: i, start: 0, w: 3.4, h: 1.8, em: .9, drops: 5 + i, hit: soulHit(i * 5) }));
  bursts.forEach((b, i) => b.at.copy(poses[i]!.centre));
  let near = Infinity;
  for (let ms = 0; ms < 1200; ms += 1000 / 60) {
    field.begin(dt); for (const i of [4, 5]) field.orb(poses[i]!, false, 1, false, 1, i, w);
    for (const b of bursts) field.burst(b, ms, hero, 1);
    if (ms < bursts[0]!.hit.hit) near = Math.min(near, ...field["homes"][0]!.flames.map(f => f ? new Vector3(f.x, f.y, f.z).distanceTo(chest) : 99));
    field.end(); expect(sound()).toBe(true); expect(field.layer.fire.count).toBeLessThan(field.layer.fire.max); expect(field.layer.body.count).toBeLessThan(field.layer.body.max);
  }
  expect(near).toBeLessThan(1.2); expect(busy()).toBe(2);
  for (let i = 0; i < 60; i++) { field.begin(dt); field.end(); }
  expect(busy()).toBe(0); expect(field.layer.body.count + field.layer.fire.count).toBe(0);
});
it("with reduced motion only one still flame and a light", () => {
  const p = pose(-6, -5);
  for (let t = 0; t < 1.5; t += dt) { field.begin(dt); p.elapsed = t; field.orb(p, false, 1, true, 1, 5, word("book")); field.end(); }
  expect(field.layer.fire.count).toBe(1); expect(field.layer.body.count).toBe(0); expect(field.formed(5)).toBe(1); expect(busy()).toBe(0);
});
