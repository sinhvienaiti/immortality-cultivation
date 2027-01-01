/**
 * Ice Meteor Rain v14 B in the game: v13's cast with the lotus light on, and a darker field until the four flowers meet.
 * The first three tests are the lab's own (ice-meteor-v14 APPROVED-r1); the rest cover the hold, its ways out and the look seam.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { FrostChargeFx, SimEvent, World } from "../../src/content/types";
import { labPlan } from "../../src/lab/ice-meteor-v13";
import { createSkillStage } from "../../src/view/skill-stage";
import { Rand } from "../../src/view/skills/fxkit";
import { DARK, darkSeconds, HOVER_DARK, IceMeteorV13Skill, type IceMeteorHost } from "../../src/view/skills/ice-meteor-v13";
import type { Fall } from "../../src/view/skills/ice-meteor-v13/flight";
import { lotusLight } from "../../src/view/skills/ice-meteor-v13/lotus-light";
import { FINISH, IceMeteorCast } from "../../src/view/skills/ice-meteor-v13/meteor";
import type { ProjectileLookFactory } from "../../src/view/skills/ice-meteor-v13/projectile";
import { SKILL_VIEWS, type SkillViewHost } from "../../src/view/skills/skill-views";
import { fakeRenderer, inside, labCamera, stubLoaders } from "./fixtures/ice-meteor-v13-harness";

let stub: ReturnType<typeof stubLoaders>;
beforeEach(() => { stub = stubLoaders(); });
afterEach(() => stub.restore());

async function make(light: boolean, reduced = false, body?: ProjectileLookFactory) {
  const layer = new THREE.Group(), hits: number[][] = [], rng = new Rand(191);
  const fx = new IceMeteorCast({ layer, camera: labCamera(), hand: out => { out.set(.4, 1.6, -.3); }, release: () => undefined, impact: (k, x, z) => { hits.push([k, x, z]); } },
    reduced, fakeRenderer(), undefined, undefined, light ? lotusLight() : undefined, body);
  await fx.ready;
  return { fx, layer, hits, cast: () => fx.cast(labPlan(rng)) };
}
const layers = (layer: THREE.Object3D) => layer.getObjectByName("lotus-light");

describe("the lotus light", () => {
  it("draws nothing new in v13", async () => {
    const { fx, layer } = await make(false);
    expect(fx.light).toBeNull(); expect(layers(layer)).toBeUndefined(); fx.dispose();
  });

  it("keeps v13's 41 contacts, adds at most 14 draws, and is gone 0.13 s after the four flowers meet", async () => {
    const old = await make(false), now = await make(true);
    old.cast(); now.cast();
    const group = layers(now.layer)!, big = inside(now.fx).drops[5]!;
    expect(group.children.length).toBeLessThanOrEqual(14);
    for (let i = 1; i <= 672; i += 1) {
      old.fx.update(1 / 60); now.fx.update(1 / 60);
      const t = now.fx.time;
      if (t > 0 && t < big.hit) expect(group.visible, "t" + t).toBe(true);
      if (t > big.hit + .131 || t < 0) expect(group.visible, "t" + t).toBe(false);
    }
    expect(now.hits).toEqual(old.hits); expect(now.hits).toHaveLength(41);
    old.fx.dispose(); now.fx.dispose(); expect(layers(now.layer)).toBeUndefined();
  });

  it("bobs the four flowers 0.25 to 0.4 m out of step, half of it in reduced motion", async () => {
    const swing = async (reduced: boolean) => {
      const { fx, cast } = await make(true, reduced); cast();
      const flowers = (fx as unknown as { flowers: { where(t: number): THREE.Object3D }[] }).flowers, light = fx.light!;
      light.prepare([], 99);
      const out = flowers.map(f => { const y = Array.from({ length: 200 }, (_, i) => f.where(1.2 + i / 60).position.y); return { swing: (Math.max(...y) - Math.min(...y)) / 2, top: y.indexOf(Math.max(...y)) }; });
      fx.dispose(); return out;
    };
    const full = await swing(false), calm = await swing(true);
    for (const f of full) { expect(f.swing).toBeGreaterThan(.25); expect(f.swing).toBeLessThanOrEqual(.4); }
    for (const [i, f] of calm.entries()) expect(f.swing).toBeLessThan(full[i]!.swing * .62);
    expect(new Set(full.map(f => f.top)).size).toBeGreaterThan(2);
  });
});

describe("the rain's body", () => {
  it("is another factory's to draw: 40 strikes, from the launch to its own linger, the contacts unchanged", async () => {
    const calls: string[] = [], seen = new Map<Fall, number[]>();
    const plain = await make(true), other = await make(true, false, (_art, root, _camera, gain) => {
      const own = new THREE.Group(); own.name = "own"; root.add(own);
      return { gain, linger: .5, begin: () => { calls.push("begin"); }, draw: (d, t) => { const s = seen.get(d) ?? []; s.push(t); seen.set(d, s); }, clear: () => { calls.push("clear"); }, dispose: () => { calls.push("dispose"); own.removeFromParent(); } };
    });
    plain.cast(); other.cast(); calls.length = 0;
    for (let i = 1; i <= 660; i += 1) { plain.fx.update(1 / 60); other.fx.update(1 / 60); }
    expect(calls).toHaveLength(660); expect(seen.size).toBe(40);
    for (const [d, times] of seen) { expect(times[0]).toBeGreaterThanOrEqual(d.start); expect(times[0]! - d.start).toBeLessThan(1 / 59); expect(times.at(-1)! - d.hit).toBeLessThan(.5); expect(times.at(-1)! - d.hit).toBeGreaterThan(.47); }
    expect(other.hits).toEqual(plain.hits);
    other.fx.setReduced(true); expect((other.fx as unknown as { body: { gain: number } }).body.gain).toBe(.6);
    calls.length = 0; other.fx.dispose(); expect(calls).toEqual(["clear", "dispose"]); expect(other.layer.children).toHaveLength(0);
    plain.fx.dispose();
  });
});

// ── In the game ──
function charge(castTick = 0, castId = castTick): FrostChargeFx {
  return { stage: "frost-charge", castId, castTick, x: 0, z: 0, centreX: 0, centreZ: -9000,
    strikes: labPlan(new Rand(7)).map(s => ({ k: s.k, launchTick: castTick + Math.round(s.start * 60), hitTick: castTick + Math.round(s.hit * 60), flower: s.flower,
      x: Math.round(s.x * 1000), z: Math.round(s.z * 1000), radiusMm: s.k === FINISH ? 16_000 : 3100 })).sort((a, b) => a.k - b.k) };
}
async function makeSkill() {
  const calls: unknown[][] = [], layer = new THREE.Group();
  const host: IceMeteorHost = { layer, hand: out => { out.set(0, 1.2, 0); }, slam: () => undefined, rumble: () => undefined, punch: () => undefined,
    darken: (k, s) => { calls.push(["dark", k, s]); }, holdDark: (level, desat) => { calls.push(["hold", level, desat]); } };
  const skill = new IceMeteorV13Skill(host);
  await skill.ready;
  const camera = labCamera(), held = (): unknown => calls.filter(c => c[0] === "hold").at(-1)?.[1] ?? 0;
  return { skill, calls, held, to: (tick: number) => { skill.update(tick + 1, 0, camera); } };
}

describe("the darker field (v14 B)", () => {
  it("wears the lotus light in both pooled casts", async () => {
    const { skill } = await makeSkill();
    for (const cast of skill.casts) { expect(cast.light?.tune.rayLength).toBe(8.6); expect(cast.shapes.getObjectByName("lotus-light")).toBeDefined(); }
    skill.dispose();
  });

  it("holds the lab's level from the cast and gives it back on the finisher's own frame, one call each", async () => {
    const { skill, calls, held, to } = await makeSkill();
    skill.charge(charge(0));
    expect(calls).toEqual([["dark", DARK, darkSeconds(494 / 60)], ["hold", HOVER_DARK, 0]]); expect(HOVER_DARK).toBe(.45);
    for (let tick = 0; tick < 494; tick += 1) to(tick);
    expect(held()).toBe(.45);
    to(494); expect(held()).toBe(0);
    for (let tick = 495; tick <= 671; tick += 1) to(tick);
    expect(skill.live).toBe(0); expect(calls.filter(c => c[0] === "hold")).toEqual([["hold", .45, 0], ["hold", 0, 0]]);
    skill.dispose();
  });

  it("keeps two overlapping casts dark until the later one's flowers meet", async () => {
    const { skill, calls, held, to } = await makeSkill();
    skill.charge(charge(0));
    for (let tick = 0; tick < 454 + 494; tick += 1) { if (tick === 454) skill.charge(charge(454)); to(tick); expect(held(), "tick " + tick).toBe(.45); }
    to(454 + 494); expect(held()).toBe(0); expect(calls.filter(c => c[0] === "hold")).toHaveLength(2);
    // A third takes the oldest one's place: only the casts on stage count.
    skill.clear(); skill.charge(charge(2000)); skill.charge(charge(2100)); to(2150); skill.charge(charge(2200));
    to(2100 + 494); expect(held()).toBe(.45); to(2200 + 494); expect(held()).toBe(0);
    skill.dispose();
  });

  it("leaves no darkness behind on any way out", async () => {
    const ways: [string, (s: Awaited<ReturnType<typeof makeSkill>>) => void][] = [
      ["defeat", ({ skill }) => { skill.clear(); }],
      ["the sim ends the cast", ({ skill }) => { skill.end({ castId: 0 }); }],
      ["reduced motion", ({ skill }) => { skill.setReduced(true); }],
      ["a win before the finisher", ({ skill, to }) => { skill.clear(true); to(300); }],
      ["dispose", ({ skill }) => { skill.dispose(); }],
    ];
    for (const [name, leave] of ways) {
      const s = await makeSkill();
      s.skill.charge(charge(0)); s.to(299); expect(s.held(), name).toBe(.45);
      leave(s); expect(s.held(), name).toBe(0); expect(s.skill.grade, name).toBe(0);
      s.skill.dispose();
    }
    // Won on the finisher's own tick: the blast plays on in a field that has its light back.
    const s = await makeSkill();
    s.skill.charge(charge(0)); s.to(493); s.skill.clear(true); s.to(494);
    expect(s.skill.live).toBe(1); expect(s.held()).toBe(0); s.skill.dispose();
  });

  it("never darkens or regrades in reduced motion", async () => {
    const { skill, calls, to } = await makeSkill();
    skill.setReduced(true); calls.length = 0; skill.charge(charge(0));
    for (let tick = 0; tick <= 671; tick += 1) { to(tick); expect(skill.grade).toBe(0); }
    expect(calls).toEqual([]); skill.dispose();
  });

  it("wears the lab's exposure and bloom through the cast, without a jump, and none after it", async () => {
    const { skill, to } = await makeSkill(); let last = 0;
    skill.charge(charge(0));
    for (let tick = 0; tick <= 672; tick += 1) {
      to(tick); const g = skill.grade;
      expect(Math.abs(g - last)).toBeLessThan(.07); last = g;
      if (tick >= 24 && tick <= 600) expect(g, "tick " + tick).toBe(1);
    }
    expect(last).toBe(0); skill.dispose();
  });
});

it("gives the frame back exactly through the skill row: grade up with the cast, exposure 1 and bloom .55/.4 at rest", async () => {
  const scene = new THREE.Scene(), camera = labCamera(), bloom = { strength: .55, radius: .4 }, gl = { toneMappingExposure: 1 };
  const renderer = { quality: "low", camera, scene, stage: { renderer: gl, bloom, size: { width: 1920, height: 1080 }, scene }, layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() } };
  const stage = createSkillStage(renderer as never), held: number[] = [];
  const host = { seat: 0, layer: renderer.layers.fx, camera, scene, stage, reduced: () => false, hero: () => undefined, feet: () => undefined, hand: (_: number, out: THREE.Vector3) => { out.set(0, 1.2, 0); }, locate: () => false,
    light: vi.fn(), slam: vi.fn(), stop: vi.fn(), shake: vi.fn(), rumble: vi.fn(), punch: vi.fn(), darken: vi.fn(), holdDark: (level: number) => { held.push(level); }, warm: async () => undefined } as unknown as SkillViewHost;
  const fx = SKILL_VIEWS["frost-lance"].create(host);
  await fx.ready;
  const at = (tick: number, phase = "wave") => ({ tick, phase, seats: [{ loadout: { slot4: "frost-lance" } }] }) as unknown as World;
  const info = { dt: 1 / 60, worldDt: 1 / 60, alpha: 0, now: 0, local: {} } as unknown as FrameInfo;
  const start = (): void => fx.onEvent({ type: "skill-fx", tick: 0, seat: 0, skill: "frost-lance", stage: "frost-charge", frost: charge(0) } as unknown as Extract<SimEvent, { type: "skill-fx" }>, at(1));
  const read = () => [gl.toneMappingExposure, bloom.strength, bloom.radius], rest = [1, .55, .4];
  fx.frame(at(1), info); expect(read()).toEqual(rest);
  start(); fx.frame(at(201), info);
  [.72, .45, .12].forEach((v, i) => expect(read()[i]).toBeCloseTo(v, 12)); expect(held.at(-1)).toBe(.45);
  fx.frame(at(673), info); expect(read()).toEqual(rest); expect(held.at(-1)).toBe(0);
  start(); fx.frame(at(201), info); fx.clear(false); expect(read()).toEqual(rest); expect(held.at(-1)).toBe(0);
  // Won with the finisher: the blast plays out graded, then the frame is the game's again.
  start(); fx.frame(at(494), info); fx.clear(true); expect(fx.live).toBe(true);
  fx.playOut!(at(495, "victory"), info, []); expect(read()[0]).toBeCloseTo(.72, 12); expect(held.at(-1)).toBe(0);
  for (let i = 0; i < 200; i += 1) fx.playOut!(at(495, "victory"), info, []);
  expect(fx.live).toBe(false); expect(read()).toEqual(rest);
  start(); fx.frame(at(201), info); fx.dispose(); expect(read()).toEqual(rest);
});
