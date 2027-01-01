import { STYLE } from "../../src/kit/feedback/numbers";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { ScreenPoint } from "../../src/app/contracts";
import type { Overlay, Renderer3D } from "../../src/view/renderer";
import { tintOf } from "../../src/view/damage-atlas";
import { DamageCompiler, SHOWN_PER_HP } from "../../src/view/damage-compile";
import { DamageNumbers, GOLD_CAP, Kind, PACK_CAP, type Pack } from "../../src/view/damage-numbers";
/** The renderer parts the skill numbers touch: a projector over a 1600 × 900 view (the field's default) and overlays. */
function fakeRenderer(): Renderer3D {
  const overlays: Overlay[] = [];
  const project = (x: number, y: number, z: number, out: ScreenPoint): ScreenPoint => {
    out.x = 800 + x * 38;
    out.y = 560 - y * 30 + z * 26;
    out.visible = true;
    return out;
  };
  return {
    layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() },
    project,
    addOverlay: (overlay: Overlay) => {
      overlays.push(overlay);
      return () => overlays.splice(overlays.indexOf(overlay), 1);
    },
  } as unknown as Renderer3D;
}
describe("one bounded damage pass", () => {
  for (const [quality, cap] of [
    ["low", 20],
    ["medium", 40],
    ["high", 64],
    ["ultra", 64],
  ] as const) {
    it(quality + " keeps the highest priority labels within budget", () => {
      const n = new DamageNumbers({ ...fakeRenderer(), quality });
      const compiler = new DamageCompiler(n);
      for (let i = 0; i < 80; i++) compiler.add(1, i, 100 + i, true, i % 10, 1, -Math.floor(i / 10), 0xffffff, 1, 0, false, true);
      expect(n.live + PACK_CAP[quality]).toBe(cap);
      n.update(1 / 60);
      const packs = n.packs.filter((p) => p.live && p.fall < 0);
      expect(packs.length).toBeLessThanOrEqual(PACK_CAP[quality]);
      expect(packs.filter((p) => p.gold).length).toBeLessThanOrEqual(GOLD_CAP);
      expect(n.rows.find((r) => r.live && r.kind === Kind.Total)).toMatchObject({ value: 11160, count: 80 });
      expect(n.rows.filter((r) => r.live && r.kind === Kind.Skill).every((r) => r.crit)).toBe(true);
    });
  }
  it("tells all fifty victims and follows moving word boxes with no re-read of the DOM", () => {
    const n = new DamageNumbers(fakeRenderer());
    const layout = { slots: [], pouch: [], extras: [{ x: 500, y: 410, w: 480, h: 80 }] };
    n.configure("full", false, 1, () => layout);
    const compiler = new DamageCompiler(n);
    for (let i = 0; i < 50; i++)
      compiler.add(7, i, 30 + i, i < 10, ((i % 10) - 5) * 3, 1, -Math.floor(i / 10) * 3, 0xffffff, 1, 0, false, true);
    const clear = (r: { x: number; y: number; width: number; height: number }) => {
      const box = layout.extras[0]!;
      return r.x + r.width / 2 <= box.x || r.x - r.width / 2 >= box.x + box.w || r.y + r.height / 2 <= box.y || r.y - r.height / 2 >= box.y + box.h;
    };
    const told = new Set<number>();
    for (let frame = 0; frame < 12; frame++) {
      layout.extras[0]!.y += 5;
      n.update(1 / 60);
      n.layout(1600, 900);
      const packs = n.packs.filter((p) => p.live && p.visible);
      expect(packs.filter((p) => p.fall < 0).length).toBeLessThanOrEqual(PACK_CAP.high);
      for (const r of n.rows.filter((r) => r.live && r.visible && r.kind !== Kind.Total)) {
        told.add(r.target);
        expect(clear(r)).toBe(true);
      }
      for (const p of packs) {
        for (let i = 0; i < p.n; i++) told.add(p.members[i]!);
        expect(clear(p)).toBe(true);
      }
    }
    expect(told.size).toBe(50);
  });
  it("respects Off, Simple, reduced motion, font size and healing after revival", () => {
    const n = new DamageNumbers(fakeRenderer());
    n.configure("off");
    n.show(1, 5, 1, 1, 1, 0);
    expect(n.live).toBe(0);
    n.configure("simple", true, 1.5);
    n.show(1, 5, 1, 1, 1, 4, 1, 1, Kind.Skill);
    n.layout(1920, 1080);
    const r = n.rows[0]!;
    expect(r.kind).toBe(Kind.Small);
    expect(r.size).toBeCloseTo(36, 0);
    const x = r.x;
    n.update(0.2);
    n.layout(1920, 1080);
    expect(r.x).toBe(x);
    expect(n.packs.some((p) => p.live)).toBe(false);
    n.configure("full");
    for (const hp of [0, 50, 54, 60]) {
      n.player({ x: 0, z: 0, hp, down: hp === 0 } as import("../../src/content/types").LocalState);
      n.update(0.28);
    }
    expect(n.live).toBe(1);
    expect(n.rows[0]).toMatchObject({ kind: Kind.Heal, value: 10 });
  });
});

it("reads static keepouts at most four times per second except on resize", () => {
  let reads = 0;
  const doc = {
    querySelectorAll() {
      reads++;
      return [];
    },
  };
  const n = new DamageNumbers({ ...fakeRenderer(), canvas: { ownerDocument: doc } } as unknown as Renderer3D);
  for (let f = 0; f < 60; f++) {
    n.update(1 / 60);
    n.layout(1920, 1080);
  }
  expect(reads).toBe(4);
  n.layout(1280, 720);
  expect(reads).toBe(5);
});

const born = (n: DamageNumbers): Pack[] => n.packs.filter((p) => p.live);
const step = (n: DamageNumbers, frames = 1) => {
  for (let i = 0; i < frames; i++) {
    n.update(1 / 60);
    n.layout(1920, 1080);
  }
};

it("adds a crowd up in one number, throws the small ones round it, and starts another for foes further off", () => {
  const n = new DamageNumbers(fakeRenderer());
  for (let i = 0; i < 6; i++) n.show(i, 100 + i, Math.cos(i) * 1.5, 1, Math.sin(i) * 1.5, 2, 0, 1, Kind.Skill);
  for (let i = 6; i < 9; i++) n.show(i, 50, 9 + i * 0.3, 1, 0, 2, 0, 1, Kind.Skill);
  n.show(20, 77, 1, 1, 0, 2, 0, 1, Kind.Skill, undefined, 2);
  step(n, 14);
  expect(born(n).map((p) => [p.n, p.value])).toEqual([[6, 615], [3, 150], [1, 77]]);
  const [crowd] = born(n);
  const small = n.rows.filter((r) => r.live && r.visible && r.pack === crowd);
  expect(small).toHaveLength(6);
  for (const r of small) {
    expect(r.size).toBeLessThan(30);
    expect(Math.abs(r.x - crowd!.x) > crowd!.units * crowd!.rest * 0.4 || Math.abs(r.y - crowd!.y) > crowd!.rest * 0.5).toBe(true);
  }
  // Thrown clear, a foe still counts with its crowd while the same cast goes on; to another cast it is alone.
  n.show(0, 10, 7, 1, 7, 2, 0, 1, Kind.Skill);
  expect(crowd!.value).toBe(625);
  expect(born(n)).toHaveLength(3);
  // An elite's number is its own, and the small one behind it is not repeated.
  expect(n.rows.find((r) => r.live && r.target === 20)!.visible).toBe(false);
});

it("lands white and oversized, rests by weight, swells on a beat, then breaks from the left", () => {
  const n = new DamageNumbers(fakeRenderer());
  n.meanHp = 300;
  n.show(1, 300, 4, 1, 0, 1, 0, 5, Kind.Skill);
  n.show(2, 300, 5, 1, 0, 1, 0, 5, Kind.Skill);
  const p = n.packs[0]!;
  step(n);
  expect(p.pop).toBeCloseTo(1.6);
  expect(p.heat).toBe(1);
  expect(p.ghostSize / p.rest).toBeCloseTo(2.6);
  step(n, 10);
  expect(p.pop).toBeCloseTo(1);
  expect(p.ghost).toBe(0);
  const light = p.rest;
  expect(light).toBeGreaterThan(58);
  expect(light).toBeLessThan(110);
  n.show(1, 900, 4, 1, 0, 1, 0, 5, Kind.Skill);
  step(n);
  expect(p.pop).toBeCloseTo(1.12);
  expect(p.value).toBe(1500);
  step(n, 20);
  expect(p.rest).toBeGreaterThan(light);
  let last = -Infinity;
  for (let i = 0; i < 90 && p.live; i++) {
    step(n);
    if (p.fall < 0 || !p.live) continue;
    expect(p.front).toBeGreaterThan(last);
    last = p.front;
  }
  expect(p.live).toBe(false);
});

it("gives gold to the strongest number of a cast, on top of one third more size, and keeps it rare", () => {
  const n = new DamageNumbers(fakeRenderer());
  for (let k = 0; k < 6; k++) for (let i = 0; i < 3; i++) n.show(k * 10 + i, 100 + k * 40, k * 7 - 18 + i * 0.4, 1, 0, 3, STYLE.crit, 1, Kind.Skill);
  step(n, 14);
  const gold = born(n).filter((p) => p.gold);
  expect(gold.map((p) => p.value)).toEqual([900]);
  expect(gold[0]!.rest).toBeGreaterThan(Math.max(...born(n).filter((p) => !p.gold).map((p) => p.rest)));
  expect(gold[0]!.rest).toBeLessThanOrEqual(122);
  for (let k = 0; k < 6; k++) n.show(100 + k, 300, k * 7 - 18, 1, -8, 3, STYLE.crit, 10 + k, Kind.Skill);
  step(n);
  expect(born(n).filter((p) => p.gold)).toHaveLength(GOLD_CAP);
});

it("keeps big numbers apart, off the hero and off a boss", () => {
  const n = new DamageNumbers(fakeRenderer());
  n.player({ x: 0, z: 0, hp: 100, down: false } as import("../../src/content/types").LocalState);
  n.guard({ beasts: { list: [{ alive: true, boss: true, x: 0, z: -6 * 60000 }] } } as unknown as import("../../src/content/types").World);
  for (let k = 0; k < 9; k++) n.show(k, 200 + k, ((k % 3) - 1) * 3.2, 1, -Math.floor(k / 3) * 3.2, 2, 0, 1, Kind.Skill);
  step(n, 24);
  const packs = born(n);
  expect(packs).toHaveLength(9);
  for (const a of packs) {
    expect(Math.abs(a.x - 800) < a.width / 2 && Math.abs(a.y - 560) < a.height / 2).toBe(false);
    for (const b of packs) if (a !== b) {
      const dx = (a.width + b.width) / 2 - Math.abs(a.x - b.x), dy = (a.height + b.height) / 2 - Math.abs(a.y - b.y);
      expect(dx > 0 && dy > 0 ? (dx * dy) / Math.min(a.width * a.height, b.width * b.height) : 0).toBeLessThan(0.12);
    }
  }
});

it("shows three separate gold crits on coincident elites from frame 12 on", () => {
  const n = new DamageNumbers(fakeRenderer());
  for (let i = 0; i < 3; i++) n.show(i, 500, 5, 1, -5, 3, STYLE.crit, i + 1, Kind.Skill, undefined, 2);
  for (let frame = 1; frame <= 54; frame++) {
    step(n);
    const gold = born(n).filter((p) => p.gold && p.visible);
    expect(gold).toHaveLength(3);
    if (frame < 12) continue;
    for (const [i, a] of gold.entries()) for (const b of gold.slice(i + 1)) {
      const dx = Math.max(0, (a.width + b.width) / 2 - Math.abs(a.x - b.x));
      const dy = Math.max(0, (a.height + b.height) / 2 - Math.abs(a.y - b.y));
      expect(dx * dy / Math.min(a.width * a.height, b.width * b.height)).toBeLessThan(0.12);
    }
  }
});

const fire = 0xff9053, ice = 0x82deff;

it("never rolls the displayed total backwards or past ten simultaneous and twenty later hits", () => {
  const n = new DamageNumbers(fakeRenderer());
  const compiler = new DamageCompiler(n);
  let sum = 0, shown = 0;
  for (let frame = 0; frame < 56; frame++) {
    const hits = frame === 0 ? 10 : frame >= 8 && frame < 48 && frame % 2 === 0 ? 1 : 0;
    for (let i = 0; i < hits; i++) {
      const amount = 10 * SHOWN_PER_HP;
      compiler.add(1, i, amount, false, 0, 1, 0, fire, 0, 0, false, true);
      sum += amount;
    }
    step(n);
    const total = n.rows.find((r) => r.live && r.visible && r.kind === Kind.Total)!;
    expect(total.value).toBe(sum);
    const digits = Number(total.codes.slice(0, total.suffix).join(""));
    expect(digits).toBeGreaterThanOrEqual(shown);
    expect(digits).toBeLessThanOrEqual(sum);
    shown = digits;
    if (frame === 7 || frame === 55) expect(shown).toBe(sum);
  }
});

it("counts ambient damage in the pack's leading element without changing the last skill", () => {
  const n = new DamageNumbers(fakeRenderer());
  const hit = (value: number, color: number, cast: number, kind = Kind.Skill) => {
    n.show(1, value, 2, 1, 0, 1, 0, cast, kind, color);
    step(n);
    return born(n)[0]!;
  };
  hit(5000, fire, 1);
  const p = hit(50, ice, 2);
  expect(p.tint).toBe(tintOf(fire));
  expect(p.cast).toBe(2);
  expect(hit(4950, ice, 3, Kind.Small).tint).toBe(tintOf(fire));
  expect(hit(1, ice, 3, Kind.Small).tint).toBe(tintOf(ice));
  expect(p.cast).toBe(2);
  expect(hit(1, fire, 4).tint).toBe(tintOf(ice));
  hit(100, ice, 4);
  n.clear();
  expect(hit(1, fire, 5).tint).toBe(tintOf(fire));
  expect(hit(2, ice, 6).tint).toBe(tintOf(ice));
});

it("credits the whole release by element even before its total appears and resets on reuse", () => {
  const n = new DamageNumbers(fakeRenderer());
  const compiler = new DamageCompiler(n);
  const add = (target: number, value: number, color: number) => {
    compiler.add(7, target, value, false, target * 8, 1, 0, color, 0, 0, false, false);
    step(n);
  };
  const total = () => n.rows.find((r) => r.live && r.kind === Kind.Total);
  add(1, 5000, fire);
  expect(total()).toBeUndefined();
  add(2, 50, ice);
  expect(total()!.tint).toBe(tintOf(fire));
  add(2, 4950, ice);
  expect(total()!.tint).toBe(tintOf(fire));
  add(2, 1, ice);
  expect(total()!.tint).toBe(tintOf(ice));
  add(1, 1, fire);
  expect(total()!.tint).toBe(tintOf(ice));
  add(2, 100, ice);
  n.clear();
  compiler.reset();
  add(1, 2, fire);
  add(2, 1, ice);
  expect(total()!.tint).toBe(tintOf(fire));
});

it("slides the projected anchor six metres with a boss during one cast", () => {
  const n = new DamageNumbers(fakeRenderer());
  const hit = (x: number) => n.show(1, 100, x, 1, -6, 2, 0, 7, Kind.Skill, fire, 3);
  // Cross the point where a newly born label would choose the opposite side.
  hit(7);
  step(n);
  const p = born(n)[0]!;
  let last = 800 + 7 * 38;
  expect(p.ax).toBe(last);
  step(n, 12);
  let lastX = p.x;
  hit(13);
  for (let frame = 1; frame <= 9; frame++) {
    step(n);
    expect(p.ax - last).toBeGreaterThanOrEqual(0);
    expect(p.ax - last).toBeLessThan(60);
    expect(Math.abs(p.x - lastX)).toBeLessThan(60);
    if (frame <= 5) expect(p.ax).toBeLessThan(800 + 13 * 38);
    lastX = p.x;
    last = p.ax;
  }
  expect(p.ax).toBeCloseTo(800 + 13 * 38);
  expect(born(n)).toHaveLength(1);
  expect(p).toMatchObject({ n: 1, value: 200, wx: 7 });
});

it("averages the latest positions once per foe without moving the grouping centre", () => {
  const n = new DamageNumbers(fakeRenderer());
  n.show(1, 100, 2, 1, 0, 2, 0, 7, Kind.Skill);
  n.show(2, 100, 4, 1, 0, 2, 0, 7, Kind.Skill);
  step(n);
  const p = born(n)[0]!;
  expect(p.ax).toBe(800 + 3 * 38);
  n.show(2, 100, 10, 3, 6, 2, 0, 7, Kind.Skill);
  n.show(2, 100, 8, 3, 4, 2, 0, 7, Kind.Skill);
  step(n, 9);
  expect(p.ax).toBeCloseTo(800 + 5 * 38);
  expect(p.ay).toBeCloseTo(560 - 2 * 30 + 2 * 26);
  expect(p).toMatchObject({ n: 2, wx: 3, wz: 0, spread: 1 });
});

it("rolls to the exact sum and makes nothing new per frame", () => {
  const n = new DamageNumbers(fakeRenderer());
  let sum = 0;
  for (let f = 0; f < 240; f++) {
    for (let i = 0; i < 5; i++) {
      const v = 10 + ((f * 7 + i * 13) % 90);
      sum += v;
      n.show(1, v, 0, 1, 0, 2, 0, 1, Kind.Skill, undefined, 3);
    }
    step(n);
    expect(born(n)).toHaveLength(1);
  }
  const p = n.packs.find((p) => p.live)!;
  expect(p.value).toBe(sum);
  expect(p.count).toBe(1200);
  expect(n.packs).toHaveLength(20);
});
