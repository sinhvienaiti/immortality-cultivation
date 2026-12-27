import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PerspectiveCamera, Scene, Texture, TextureLoader, Vector3 } from "three";
import { soulHit } from "../../src/view/souls/absorb-times";
import { soulBurst } from "../../src/view/souls/field";
import { FlameField } from "../../src/view/souls/hoa5-field";
import type { Flame } from "../../src/view/souls/hoa5-flame";
import { FlameField6, HOA6 } from "../../src/view/souls/hoa6-field";
import { homing6 } from "../../src/view/souls/hoa6-flame";
import { soulPose } from "../../src/ui/soul-layout";

const dt = 1 / 60, cam = new PerspectiveCamera(28, 16 / 9, 1, 400);
cam.position.set(0, 35, 31); cam.lookAt(0, 0, -7.5); cam.updateMatrixWorld();
const make = <T extends FlameField>(f: T) => { f.projection.set(cam, 1920, 1080); f.qi.face(cam); return f; };
let field: FlameField6, old: FlameField, id = 0;
beforeEach(() => { vi.spyOn(TextureLoader.prototype, "load").mockImplementation(() => new Texture()); field = make(new FlameField6(new Scene(), () => {})); old = make(new FlameField(new Scene(), () => {})); });
afterEach(() => { field.dispose(); old.dispose(); vi.restoreAllMocks(); });
const word = (text: string) => ({ text, font: "%", offsets: Float32Array.from(text, (_, i) => (i - (text.length - 1) / 2) * .56) });
const px = (o: { x: number; y: number; z: number }) => { const p = soulPose(); field.projection.project(p, o.x, o.y, o.z); return p; };
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;
function pose(x: number, z: number, wx: number, wy: number, wz: number, letters: number) {
  const p = soulPose();
  p.source.set(x, 0, z); p.rest.set(wx, wy, wz); p.centre.copy(p.rest); p.emWidth = letters * .67 + .6; p.placed = true; field.projection.project(p, wx, wy, wz);
  return p;
}
/** A wolf's word, `dx`, `dy`, `dz` from the body: where the flame is each frame, and when the word is whole. */
function come(f: FlameField, text: string, dx: number, dy: number, dz: number) {
  const p = pose(-3, -4, -3 + dx, dy, -4 + dz, text.length), w = word(text), way: { x: number; y: number }[] = []; let whole = 0, key = 0; id++;
  f.fallen(id, -3, -4, .99, 1.1);
  for (let t = 0; t < 1.6; t += dt) {
    f.begin(dt); p.elapsed = t; f.orb(p, false, 1, false, 1, id, w); if (!whole && f.formed(id) >= .999) whole = t; f.end();
    const l = f["lamps"].find(l => l.id === id)!; key ||= l.flame!.key; expect(l.flame!.key).toBe(key); way.push(px(l.flame!));
  }
  let turned = 0, sharp = 0, long = 0, last: number | null = null;
  for (let i = 1; i < 72; i++) { const x = way[i]!.x - way[i - 1]!.x, y = way[i]!.y - way[i - 1]!.y, d = Math.hypot(x, y); long += d; if (d < 1) continue; const a = Math.atan2(y, x); if (last !== null) { turned += angle(last, a); sharp = Math.max(sharp, angle(last, a)); } last = a; }
  return { p, w, turned, sharp, long, whole, end: way.at(-1)!, lamp: f["lamps"].find(l => l.id === id)! };
}

it("curls round a word right over its body, long enough to be seen, and is no later than round 5", () => {
  for (const text of ["cat", "book", "kingdom"]) for (const dy of [1.8, 3, 4.2]) {
    const now = come(field, text, 0, dy, 0), was = come(old, text, 0, dy, 0);
    expect(now.long).toBeGreaterThan(255); expect(now.turned).toBeLessThanOrEqual(201); expect(now.sharp).toBeLessThan(6);
    expect(now.whole).toBeLessThanOrEqual(was.whole + 1e-6);
  }
});
it("unrolls little by little as the word lies further off, and is round 5's bend far away", () => {
  let was = 999;
  for (let d = 0; d <= 5; d += .25) { const { turned, sharp } = come(field, "book", -d, 1.8, 0); expect(turned).toBeLessThan(was + 3); expect(was - turned).toBeLessThan(d ? 45 : 999); expect(sharp).toBeLessThan(6); was = turned; if (d >= HOA6.far) expect(turned).toBeLessThan(70); }
});
it("leaves its lamp at the first letter wherever it came from", () => {
  for (const text of ["cat", "kingdom"]) for (const [dx, dy, dz] of [[0, 1.8, 0], [4, 1.8, -2], [-5, 3, 1], [1, 1.8, 6], [-2, 1.8, -7], [2, 1.8, 0]] as const) {
    const { p, w, end, lamp } = come(field, text, dx, dy, dz), em = p.em;
    expect((end.x - p.x) / em).toBeCloseTo(w.offsets[0]! - .68, 0); expect(Math.abs(end.x - p.x)).toBeGreaterThan(-w.offsets[0]! * em); expect(lamp.front).toBeGreaterThan(1.4);
  }
});
it("goes home as flames of different size, tail first, without a leap, and leaves nothing hanging", () => {
  for (const [text, chain] of [["cat", 0], ["book", 0], ["kingdom", 12]] as const) {
    const { p, w } = come(field, text, 4, 1.8, -2), me = id, chest = { x: 1.5, z: 3 }, b = Object.assign(soulBurst(), { id: me, start: 0, w: 3.4, h: 1.8, em: p.em / p.ppm, drops: text.length + 2, hit: soulHit(chain) }), steps = new Map<Flame, { x: number; y: number }[]>();
    b.at.copy(p.centre);
    for (const typed of [1, w.text.length - 1]) for (let i = 0; i < 9; i++) { field.begin(dt); field.orb(p, false, 1, false, 1, me, w, true, typed); field.end(); }
    let home: FlameField["homes"][number] | undefined;
    for (let ms = 0; ms < 1100; ms += 1000 / 60) {
      field.begin(dt); field.burst(b, ms, chest, 1);
      home ??= field["homes"].find(h => h.id === me)!;
      if (ms < b.hit.hit) for (const f of home.flames) if (f) { const l = steps.get(f) ?? []; l.push(px(f)); steps.set(f, l); }
      if (ms > b.hit.hit + HOA6.clear * 1000 + 20) for (const [e, n, of] of [[field.layer["bits"], 14, field.layer["bitOf"]], [field.layer["embers"], 10, field.layer["emberOf"]]] as const) for (let i = 0; i < of.length; i++) if (of[i]) expect(e[i * n + 6]).toBeGreaterThanOrEqual(e[i * n + 7]!);
      field.end();
    }
    const sizes = [...home!.size.subarray(0, home!.n)].sort((x, y) => y - x);
    for (let i = 1; i < sizes.length; i++) { expect(sizes[i - 1]! / sizes[i]!).toBeGreaterThan(1.2); expect(sizes[i - 1]! / sizes[i]!).toBeLessThan(1.35); }
    for (const l of steps.values()) { let was = 0; for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i]!.x - l[i - 1]!.x, l[i]!.y - l[i - 1]!.y); if (was > 3) expect(d / was).toBeLessThan(1.3); was = d; } }
  }
  expect(field["flames"].filter(f => f.key).length).toBe(0);
});
it("a soul has its tongue behind it on the first frame it is seen", () => {
  const { p, w } = come(field, "book", 4, 1.8, -2), me = id, b = Object.assign(soulBurst(), { id: me, start: 0, w: 3.4, h: 1.8, em: p.em / p.ppm, drops: 6, hit: soulHit(0) }), out = new Float32Array(16); void w;
  b.at.copy(p.centre); field.begin(dt); field.burst(b, 0, { x: 1.5, z: 3 }, 1);
  const home = field["homes"].find(h => h.id === me)!, to = field["chest"] as Vector3, { right, up } = field.qi;
  for (const f of home.flames) if (f) {
    const long = f.lay(out, 0, 1, field.projection, 0, 0), d = to.clone().sub(f as unknown as Vector3), way = Math.atan2(d.dot(up), d.dot(right));
    expect(long).toBeCloseTo(1, 5); expect(angle(Math.atan2(-out[15]!, -out[14]!), way)).toBeLessThan(36);
  }
  field.end();
});
it("goes home without a leap, near or far, in the shortest time it is given", () => { for (const far of [4, 7, 12]) { let was = 0, step = 0; for (let i = 1; i <= 16; i++) { const s = homing6(i / 16, far), d = s - was; if (step) expect(d / step).toBeLessThan(1.3); step = d; was = s; } expect(was).toBeCloseTo(1, 5); } });
