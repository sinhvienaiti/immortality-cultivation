import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BeastState } from "../../src/content/types";
import type { CrowdInstance } from "../../src/view/crowd";
import { createOpenGround } from "../../src/view/open-ground";
import { SkillLamps } from "../../src/view/skill-lamps";
import { BLOWS, passes, TOUCH, touchFoe } from "../../src/view/world-touch";
import { cutSlabs, EDGE, KEEP_OUT, MELTS, SLIDE, WorldCourt, type CourtHost } from "../../src/view/skills/world-court";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";

const at = new THREE.Vector3(0, 6, -27), ORANGE = new THREE.Color(1, .4, .1), made: WorldCourt[] = [];
function field(over: Partial<CourtHost> = {}) {
  const scene = new THREE.Scene(), layer = new THREE.Group(); scene.add(layer, createOpenGround({ ...THANH_THACH_AI, arena: "open" }, { seed: 7 }));
  const lamps = new SkillLamps(scene), warm = vi.fn(async () => {}), host: CourtHost = { layer, scene, stage: { lamps }, reduced: () => false, warm, ...over }, court = new WorldCourt(host); made.push(court);
  return { scene, layer, lamps, warm, court, host };
}
const beast = (serial = 3, boss = false) => ({ serial, boss: boss || undefined }) as unknown as BeastState;
const drawn = (x: number, z: number): CrowdInstance => ({ x, y: 0, z, heading: 0, clip: 0, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: 0, size: 1, lift: 0, lean: 0, knockX: 0, knockZ: 0 });
afterEach(() => { for (const c of made.splice(0)) c.dispose(); });

describe("the shared court", () => {
  it("cuts the disc without a gap: the tops add up to the ground they came from", () => {
    const g = cutSlabs(false), p = g.getAttribute("position"), n = g.getAttribute("normal"), k = g.getAttribute("aK"); let area = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) { if (n.getY(i) !== 1 || k.getX(i) !== 0 || Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) > 8) continue; a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); area += b.sub(a).cross(c.sub(a)).y / 2; }
    // Fans whose middle lies in the 16 m square: broad plates hang over its edge both ways.
    expect(Math.abs(area)).toBeGreaterThan(256 * .9); expect(Math.abs(area)).toBeLessThan(256 * 1.1); g.dispose();
  });
  it("wears the field's own maps and leaves the field alone", () => {
    const { scene, court } = field(), floor = scene.getObjectByName("ground-field") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, slabs = court.group.getObjectByName("court-slabs") as typeof floor;
    expect(slabs.material.map).toBe(floor.material.map); expect(slabs.material).not.toBe(floor.material); const freed = vi.fn(); floor.material.map!.addEventListener("dispose", freed); court.dispose(); expect(freed).not.toHaveBeenCalled();
  });
  it("works on a stage without that field, only without slabs", () => {
    const scene = new THREE.Scene(), layer = new THREE.Group(), court = new WorldCourt({ layer, scene, stage: { lamps: new SkillLamps(scene) }, reduced: () => false, warm: async () => {} }); made.push(court);
    court.burst(at, 6, 1); court.light(at, ORANGE, 6); court.frame(.2); expect(court.group.getObjectByName("court-slabs")).toBeUndefined(); expect(court.live).toBe(true);
  });
  it("is shut and dark until it is asked, and again after clear", () => {
    const { court, lamps } = field(); expect(court.group.visible).toBe(false); expect(TOUCH.uTouchAt.value.every(v => v.z === 0)).toBe(true);
    court.burst(at, 6, 1); court.draw(at, 15, 1); court.crack(at, 14, "lava"); court.light(at, ORANGE, 6); court.frame(.2);
    expect(court.group.visible).toBe(true); expect(lamps.lights.filter(l => l.intensity > 0)).toHaveLength(1); expect(TOUCH.uTouchAt.value[0]!.z).toBeGreaterThan(0);
    court.clear(); expect(court.group.visible).toBe(false); expect(lamps.lights.every(l => l.intensity === 0)).toBe(true); expect(TOUCH.uTouchAt.value.concat(TOUCH.uTouchBlow.value, TOUCH.uTouchLamp.value).every(v => v.lengthSq() === 0)).toBe(true);
  });
  it("goes home in its own time: slabs first, then the stain, then nothing", () => {
    const { court } = field(), slabs = court.group.getObjectByName("court-slabs")!, bed = court.group.getObjectByName("court-bed")!; court.burst(at, 6, 1); court.frame(1); court.clear(1); court.frame(1.5); expect(slabs.visible).toBe(true);
    court.frame(2.5); expect(slabs.visible).toBe(false); expect(bed.visible).toBe(true); court.frame(3.1); expect(court.live).toBe(false);
  });
});

describe("what it does to the foes' picture", () => {
  it("never moves one more than 0.8 m, never through the middle, and never the beast itself", () => {
    const { court } = field(); court.burst(at, 13, 2.4); court.draw(at, 15, 2);
    for (let t = 0; t < 4; t += 1 / 30) { court.frame(t); for (const d of [.5, 1.7, 3, 8, 14]) { const b = beast(), before = JSON.stringify(b), i = drawn(at.x + d, at.z); touchFoe(b, i); const moved = Math.hypot(i.knockX!, i.knockZ!); expect(moved).toBeLessThanOrEqual(SLIDE + .06); expect(d + i.knockX!).toBeGreaterThan(Math.min(d, KEEP_OUT) - .06); expect(i.x).toBe(at.x + d); expect(JSON.stringify(b)).toBe(before); } }
  });
  it("blows them out as the ring passes, then leans them in", () => {
    const { court } = field(); court.burst(at, 13, 1.7); const pass = passes(13, 5); court.frame(pass + .12); const out = drawn(at.x + 5, at.z); touchFoe(beast(), out); expect(out.knockX!).toBeGreaterThan(.2);
    court.draw(at, 15, 1); court.frame(2.5); const facing = drawn(at.x + 5, at.z); facing.heading = -Math.PI / 2; touchFoe(beast(), facing); expect(facing.knockX!).toBeLessThan(-.4); expect(facing.lean!).toBeLessThan(-.2);
  });
  it("hardly moves a boss, and nobody when no court is open", () => {
    const { court } = field(); court.draw(at, 15, 1); court.frame(1); const boss = drawn(at.x + 5, at.z); touchFoe(beast(9, true), boss); expect(Math.abs(boss.knockX!)).toBeLessThan(.2);
    court.clear(); const free = drawn(at.x + 5, at.z), same = JSON.stringify(free); touchFoe(beast(), free); expect(JSON.stringify(free)).toBe(same);
  });
  it("halves with reduced motion and never trembles", () => {
    const { court } = field({ reduced: () => true }); court.draw(at, 15, 1); court.frame(1); const a = drawn(at.x + 5, at.z), b = drawn(at.x + 5, at.z); touchFoe(beast(1), a); court.frame(1.01); touchFoe(beast(1), b); expect(a.knockZ).toBe(b.knockZ);
  });
});

describe("several courts and a long fight", () => {
  it("lets two courts move the world and keeps the third to its floor", () => {
    const { host, court } = field(), more = [new WorldCourt(host), new WorldCourt(host)]; made.push(...more); for (const c of [court, ...more]) { c.burst(at, 8, 1); c.frame(.2); }
    expect(TOUCH.uTouchAt.value.every(v => v.z > 0)).toBe(true); expect(more[1]!.live).toBe(true); court.clear(); expect(TOUCH.uTouchAt.value.filter(v => v.z > 0)).toHaveLength(1);
  });
  it("shares one cut of the ground and frees it with the last court", () => {
    const { host, court } = field(), other = new WorldCourt(host), shape = (court.group.getObjectByName("court-slabs") as THREE.Mesh).geometry, freed = vi.fn(); shape.addEventListener("dispose", freed);
    expect((other.group.getObjectByName("court-slabs") as THREE.Mesh).geometry).toBe(shape); court.dispose(); expect(freed).not.toHaveBeenCalled(); other.dispose(); expect(freed).toHaveBeenCalledOnce();
  });
  it("remembers the last bursts only, and draws no more shadows than it has room for", () => {
    const { court } = field(); for (let i = 0; i < BLOWS * 3; i++) { court.now = i * .3; court.burst(at, 8, 1); } court.light(at, ORANGE, 6); court.frame(4); for (let i = 0; i < 400; i++) touchFoe(beast(i), drawn(at.x + 3 + i % 9, at.z + 2)); court.frame(4.02);
    const quads = (court.group.getObjectByName("court-shadows") as THREE.Mesh).geometry as THREE.InstancedBufferGeometry; expect(quads.instanceCount).toBeGreaterThan(60); expect(quads.instanceCount).toBeLessThanOrEqual(180);
  });
  it("keeps a burst inside its cut, and every material has seven steps", () => {
    const { court } = field(); court.burst(at, 99, 1); court.frame(.1); expect(TOUCH.uTouchBlow.value[0]!.y).toBeLessThan(EDGE); for (const ramp of Object.values(MELTS)) expect(ramp).toHaveLength(7);
  });
});
