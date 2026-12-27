import { existsSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { SimEvent, World } from "../../src/content/types";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { createSkillStage } from "../../src/view/skill-stage";
import { OPEN_ARENA } from "../../src/content/open-arena";
import { viewInsets } from "../../src/ui/screen-zones";
import { hiddenPx, openArenaPanLimits, placeOpenArenaCamera, type Renderer3D } from "../../src/view/renderer";
import type { SkillViewHost } from "../../src/view/skills/skill-views";
import { GUARD_V17_ART, GUARD_V17_CASTS, GUARD_V17_END, GUARD_V17_LAG, GuardV17Cast, SwordGuardV17, type GuardV17Assets } from "../../src/view/skills/sword-guard-v17";
import { ROCK_ART, rockShapes } from "../../src/view/skills/sword-guard-v17/rocks";
import { addBeast, advance, at, castOf, makeWorld } from "../sim/combat-fixture";

type Fx = Extract<SimEvent, { type: "skill-fx" }>;
const FRAME = 1 / 60, STEP = { dt: FRAME, worldDt: FRAME, alpha: 0, now: 0 };

function makeHost(feet = new THREE.Vector3(), reduced = false) {
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
  camera.position.set(0, 61.6, 43.1); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
  const scene = new THREE.Scene(), stops: number[] = [], shakes: [number, number, number][] = [];
  const stage = createSkillStage({ stage: {}, scene, camera, quality: "high", layers: {} } as unknown as Renderer3D);
  const host = { seat: 0, layer: new THREE.Group(), camera, scene, stage, reduced: () => reduced,
    feet: (_s: number, out: THREE.Vector3) => { out.copy(feet); },
    stop: (ms: number) => { stops.push(ms); }, shake: (px: number, s: number, roll = 0) => { shakes.push([px, s, roll]); },
    warm: async () => {} } as unknown as SkillViewHost;
  return { host, stage, stops, shakes };
}
function makeAssets(): GuardV17Assets {
  const texture = () => { const t = new THREE.Texture(); t.image = { width: 64, height: 64 }; return t; };
  return {
    maps: { fault: texture(), fault2: texture(), branch: texture(), scar: texture(), smoke: texture() },
    swords: [0, 1, 2].map(() => ({ map: texture(), tones: [.1, .6] as [number, number], shape: { geometry: new THREE.BoxGeometry(.04, 1, .12), half: .06, guard: .76, width: .24 } })),
    rocks: rockShapes([0, 1, 2].map(i => ({ name: "r" + i, geometry: new THREE.BoxGeometry(), material: new THREE.MeshStandardMaterial() })), null),
  };
}
// The first stage builds the real deterministic grain. Subsequent stages
// own separate textures and uniforms, sharing only the read-only source.
let grain: THREE.Texture | null = null;
async function makeView(options: { feet?: THREE.Vector3; reduced?: boolean } = {}) {
  const made = makeHost(options.feet, options.reduced);
  if (grain) made.stage.noise.uniform.value = grain.clone();
  const view = new SwordGuardV17(made.host, async () => makeAssets());
  await view.ready;
  grain ??= made.stage.noise.uniform.value;
  const casts = (view as unknown as { casts: GuardV17Cast[] }).casts;
  return { ...made, view, casts };
}
type Made = Awaited<ReturnType<typeof makeView>>;

/** A real sim cast (`act` may do more on a tick); its aegis events in order. */
function simCast(ticks: number, act?: (w: World, tick: number) => void, mode: "heart" | "survival" = "heart"): Fx[] {
  const { world, of } = makeWorld({ mode });
  for (const hero of world.heroes ?? []) { hero.x = 0; hero.z = 0; }
  for (let i = 0; i < 6; i += 1) { const b = addBeast(world, "thach-thu", { x: -2 + i * .6, z: -11 }); b.hp = b.hpMax = 1e8; }
  expect(resolveCast(world, castOf(world, 3, { origin: at(0, 0) }))).toBe(true);
  for (let k = 0; k < ticks; k += 1) { act?.(world, k); advance(world, 1, [stepSkills]); }
  return of("skill-fx").filter(e => e.skill === "hoi-kiem-ho-than");
}
const worldAt = (tick: number): World => ({ tick: tick + 1, phase: "wave" }) as unknown as World;
/** Hands events out on their tick and draws `rate` frames a tick, the first right on it. */
function drive({ view }: Made, events: readonly Fx[], from: number, until: number, each?: (tick: number) => void, rate = 1) {
  for (let tick = from; tick <= until; tick += 1) {
    for (const e of events) if (e.tick === tick) view.onEvent(e);
    for (let i = 0; i < rate; i += 1) view.frame(worldAt(tick), { ...STEP, dt: FRAME / rate, worldDt: FRAME / rate, alpha: i / rate } as never);
    each?.(tick);
  }
}
const bladesOf = (cast: GuardV17Cast) => cast.group.children.filter(o => o.name === "aegis17-blade");
/** Counts what a cast throws and draws. */
function spy(cast: GuardV17Cast) {
  const inner = cast as unknown as { sparks: { emit: (...a: number[]) => void }; flares: { add: (...a: unknown[]) => void }; cards: Record<string, { ground: (...a: unknown[]) => void; billboard: (...a: unknown[]) => void }>; waves: { set: (at: unknown, axis: unknown, o: { r: number }) => void }[] };
  const emitted: number[][] = [], widths: Record<string, number[]> = {}, rings: number[][] = [[], [], []];
  const emit = inner.sparks.emit.bind(inner.sparks);
  inner.sparks.emit = (...a) => { emitted.push(a); emit(...a); };
  for (const [name, pool] of Object.entries(inner.cards)) {
    const ground = pool.ground.bind(pool), billboard = pool.billboard.bind(pool);
    pool.ground = (...a) => { (widths[name] ??= []).push(a[1] as number); ground(...a); };
    pool.billboard = (...a) => { (widths[name] ??= []).push(a[2] as number); billboard(...a); };
  }
  inner.waves.forEach((wave, k) => { const set = wave.set.bind(wave); wave.set = (p, axis, o) => { rings[k]!.push(o.r); set(p, axis, o); }; });
  return { emitted, widths, rings };
}

describe("Sword Ward v17 view", () => {
  it("ships every file it loads", () => {
    for (const url of [...GUARD_V17_ART.swords, ...GUARD_V17_ART.cards, ...ROCK_ART.models, ROCK_ART.mineral]) expect(existsSync(new URL("../../public" + url, import.meta.url)), url).toBe(true);
  });

  it("makes contact on the sim's contact tick, at the sim's points, and shakes as the lab did", async () => {
    const made = await makeView(), events = simCast(800), strikes = events.filter(e => e.stage === "aegis-strike"), cast = made.casts[0]!;
    const seen: number[] = [], shook: [number, number][] = [], states: Record<number, string[]> = {};
    drive(made, events, 0, 1040, tick => {
      cast.impacts.forEach((hit, k) => { if (hit.time >= 0) seen[k] ??= tick; });
      while (shook.length < made.shakes.length) shook.push([tick, made.shakes[shook.length]![0]]);
      if ([30, 70, 90, 175, 186, 200, 500, 800, 1030].includes(tick)) states[tick] = [...cast.state];
    });
    expect(strikes.map(e => e.tick)).toEqual([192, 492, 792]);
    strikes.forEach((e, k) => expect(Math.abs(seen[k]! - e.tick)).toBeLessThanOrEqual(1));
    expect(cast.impacts.map(i => [i.land.x, i.land.z])).toEqual(strikes.map(e => [e.toX, e.toZ]));
    expect(shook).toEqual([[184, 1.6], [192, 9], [484, 1.6], [492, 9], [784, 5], [792, 20]]);
    expect(made.shakes.filter(([px]) => px > 6)).toEqual([[9, .38, .2], [9, .38, .2], [20, .6, .34]]);
    expect(made.stops).toEqual([60, 60, 75]);
    const count = (tick: number, state: string) => states[tick]!.filter(s => s === state).length;
    expect(count(30, "emerge")).toBe(3); expect(count(70, "detach")).toBe(1); expect(count(90 + 85, "quiet")).toBe(1); expect(count(186, "fly")).toBe(1);
    expect(count(200, "planted")).toBe(1); expect(count(500, "planted")).toBe(1); expect(count(800, "planted")).toBe(1); expect(count(1030, "gone")).toBe(3);
    expect(cast.rubble.minClearance).toBeGreaterThanOrEqual(2.5);
    drive(made, [], 1041, Math.ceil(GUARD_V17_END * 60) + GUARD_V17_LAG);
    expect([made.view.live, cast.group.visible, made.stage.dim.levels.light, made.stage.dim.levels.grade]).toEqual([false, false, 1, 0]);
  });

  it("keeps the last blow for the royal blade", async () => {
    const made = await makeView(), cast = made.casts[0]!;
    drive(made, simCast(800), 0, 700);
    expect((cast as unknown as { launchOf: number[] }).launchOf[2]).toBe(2);
  });

  it("holds the sword on its first target and turns to the sim's aim at tick 171", async () => {
    const made = await makeView(), events = simCast(200).map(e => e.stage === "aegis-aim" ? { ...e, toX: e.toX + 2 } : e), cast = made.casts[0]!;
    const charge = events.find(e => e.stage === "aegis-charge")!, target = (cast as unknown as { target: THREE.Vector3[] }).target[0]!;
    drive(made, events, 0, 170); expect(target.x).toBe(charge.toX);
    drive(made, [], 171, 171); expect(target.x).toBeCloseTo(events.find(e => e.stage === "aegis-aim")!.toX, 6);
  });

  it("draws each blast at the sim's radius: 8.5, 8.5, 11 m, and linearly wider with it", async () => {
    const events = simCast(800), strikes = events.filter(e => e.stage === "aegis-strike");
    expect(strikes.map(e => e.radiusM)).toEqual([8.5, 8.5, 11]);
    const record = async (k: number) => {
      const made = await makeView(), log = spy(made.casts[0]!);
      drive(made, events.map(e => e.stage === "aegis-strike" ? { ...e, radiusM: e.radiusM! * k } : e), 0, 1000);
      expect(made.casts[0]!.scale.every(s => Math.abs(s - k) < 1e-6)).toBe(true);
      return log;
    };
    const base = await record(1), wide = await record(1.3);
    // The wave front stands 1 m out when it is born and runs the whole radius.
    expect(base.rings.map(r => Math.max(...r))).toEqual([9.5, 9.5, 12].map(r => expect.closeTo(r, 1)));
    expect(wide.rings.map(r => (Math.max(...r) - 1) / 1.3)).toEqual([8.5, 8.5, 11].map(r => expect.closeTo(r, 1)));
    for (const name of ["fault", "fault2", "branch", "scar"]) {
      expect(base.widths[name]!.length).toBe(wide.widths[name]!.length);
      base.widths[name]!.forEach((w, i) => expect(wide.widths[name]![i]! / w).toBeCloseTo(1.3, 6));
    }
  });

  it.each([[60, 0], [170, 0], [181, 1]])("a cancel at tick %i leaves %i swords to land and fades the rest", async (tick, landed) => {
    const made = await makeView(), cast = made.casts[0]!;
    const events = simCast(800, (w, now) => { if (now === tick) w.seats[0]!.downUntil = w.tick + 2000; });
    const cancel = events.find(e => e.stage === "aegis-cancel")!;
    expect(cancel.aegis!.k).toBe(landed);
    drive(made, events, 0, cancel.tick + 10);
    const others = () => cast.state.filter(s => s === "fade").length;
    expect(others()).toBe(3 - landed); expect(bladesOf(cast).filter(b => b.visible).length).toBe(3);
    drive(made, events, cancel.tick + 11, cancel.tick + 40);
    expect(others()).toBe(0); expect(bladesOf(cast).filter(b => b.visible).length).toBe(landed);
    expect(cast.impacts.filter(i => i.time >= 0).length).toBe(landed); expect(made.stops.length).toBe(landed);
    // Its light goes with it, well before the length of a whole cast.
    drive(made, events, cancel.tick + 41, landed ? 192 + 240 : cancel.tick + 90);
    expect([made.view.live, made.stage.dim.levels.light]).toEqual([false, 1]);
  });

  it("two casts overlap on their own swords; a third takes the oldest one's", async () => {
    const made = await makeView(), first = simCast(800), again = (id: number, tick: number): Fx[] => first.map(e => ({ ...e, tick: e.tick + tick, aegis: { ...e.aegis!, castId: id, castTick: tick } }));
    const id = first[0]!.aegis!.castId, [a, b] = made.casts as [GuardV17Cast, GuardV17Cast];
    expect(made.casts.length).toBe(GUARD_V17_CASTS);
    const cut: Fx = { ...first[0]!, stage: "aegis-cancel", tick: 300, aegis: { ...first[0]!.aegis!, k: 1 } };
    const all = [...first.filter(e => e.tick < 300), cut, ...again(id + 1, 300).filter(e => e.tick < 420), ...again(id + 2, 420)];
    drive(made, all, 0, 400);
    expect([made.view.casting, a.castId, b.castId]).toEqual([2, id, id + 1]);
    expect(a.impacts[0]!.time).toBeGreaterThan(0); expect(b.clock).toBeCloseTo((400 - 300 - GUARD_V17_LAG) / 60, 9);
    drive(made, all, 401, 440);
    expect([made.view.casting, a.castId, b.castId]).toEqual([2, id + 2, id + 1]);
    expect(a.impacts.every(i => i.time < 0)).toBe(true); expect(a.clock).toBeCloseTo((440 - 420 - GUARD_V17_LAG) / 60, 9);
    drive(made, all, 441, 420 + 192);
    expect(a.impacts[0]!.time).toBeGreaterThan(0);
  });

  it("throws the same sparks at 60 and 120 Hz, and none twice over a pause", async () => {
    const events = simCast(800), run = async (rate: number, pause: boolean) => {
      const made = await makeView(), log = spy(made.casts[0]!);
      drive(made, events, 0, 300, undefined, rate);
      if (pause) for (let i = 0; i < 60; i += 1) made.view.frame(worldAt(300), { ...STEP, worldDt: 0 } as never);
      const clock = made.casts[0]!.clock;
      drive(made, events, 301, 850, undefined, rate);
      return { emitted: log.emitted, clock };
    };
    const base = await run(1, false), fast = await run(2, false), paused = await run(1, true);
    expect(fast.emitted.length).toBe(base.emitted.length); expect(paused.emitted).toEqual(base.emitted); expect(paused.clock).toBe(base.clock);
    fast.emitted.forEach((row, i) => row.forEach((v, j) => expect(v).toBeCloseTo(base.emitted[i]![j]!, 5)));
  });

  it("moves on through a hit stop, gives the lead back before the next charge, and never runs past the sim's events", async () => {
    const made = await makeView(), events = simCast(800), cast = made.casts[0]!, lead = () => (cast as unknown as { lead: number }).lead;
    drive(made, events, 0, 192);
    let before = cast.clock;
    // 70 ms of stop: the world creeps at 5 %.
    for (let i = 1; i <= 4; i += 1) { made.view.frame(worldAt(192), { ...STEP, worldDt: FRAME * .05, alpha: i * .05 } as never); expect(cast.clock - before).toBeGreaterThan(FRAME * .9); before = cast.clock; }
    expect(lead()).toBeGreaterThan(.06); expect(lead() * 60).toBeLessThan(GUARD_V17_LAG);
    drive(made, events, 193, 359);
    expect(lead()).toBe(0); expect(cast.clock).toBeCloseTo((359 - GUARD_V17_LAG) / 60, 9);
  });

  it("a win lets a landed cast play out on real time and drops one that has not landed; a loss clears", async () => {
    const events = simCast(800), info = STEP as never;
    const cut = (tick: number, k: number): Fx => ({ ...events[0]!, stage: "aegis-cancel", tick, aegis: { ...events[0]!.aegis!, k } });
    // The winning blow is the first blast: it reaches the view with the first playOut.
    const won = await makeView();
    drive(won, events, 0, 191); won.view.clear(true); won.view.clear(true);
    expect(won.view.live).toBe(true);
    won.view.playOut(worldAt(192), info, [...events.filter(e => e.tick === 192), cut(192, 1)]);
    expect([won.view.live, won.view.landed]).toEqual([true, true]);
    let frames = 0;
    while (won.view.live && frames < 2000) { won.view.playOut(worldAt(192), info, []); frames += 1; }
    expect(won.casts[0]!.impacts.filter(i => i.time >= 0).length).toBe(1);
    expect(frames).toBeGreaterThan(235); expect(frames).toBeLessThan(250);
    expect(won.stage.dim.levels.light).toBe(1);

    const early = await makeView();
    drive(early, events, 0, 150); early.view.clear(true); early.view.playOut(worldAt(150), info, [cut(150, 0)]);
    expect([early.view.live, early.stage.dim.levels.light]).toEqual([false, 1]);

    const lost = await makeView();
    drive(lost, events, 0, 250); expect(lost.stage.dim.levels.light).toBeLessThan(.6);
    lost.view.clear(false);
    expect([lost.view.live, lost.stage.dim.levels.light, lost.stage.dim.levels.grade, lost.stage.lamps.lights.every(l => l.intensity === 0)]).toEqual([false, 1, 0, true]);
  });

  it("reduced motion: the world still dims, no bent air, no blur, fewer sparks", async () => {
    const events = simCast(800), full = await makeView(), calm = await makeView({ reduced: true });
    const count = [full, calm].map(made => {
      const log = spy(made.casts[0]!), client = (made.casts[0] as unknown as { client: { warp: THREE.Group; blurAmount: number } }).client;
      let warps = 0, blur = 0, dark = 1;
      drive(made, events, 0, 850, () => { warps += client.warp.children.filter(o => o.visible).length; blur = Math.max(blur, client.blurAmount); dark = Math.min(dark, made.stage.dim.levels.light); });
      return { warps, blur, dark, sparks: log.emitted.length };
    });
    expect(count[0]!.warps).toBeGreaterThan(0); expect(count[0]!.blur).toBeGreaterThan(.2); expect(count[0]!.dark).toBeCloseTo(.19, 6);
    expect(count[1]).toMatchObject({ warps: 0, blur: 0 }); expect(count[1]!.dark).toBeCloseTo(.19, 6); expect(count[1]!.sparks).toBeLessThan(count[0]!.sparks / 2);
  });

  it("another seat's ward is drawn but shakes nothing here; survival follows the feet", async () => {
    const feet = new THREE.Vector3(3, 0, 2), made = await makeView({ feet }), events = simCast(300, undefined, "survival").map(e => ({ ...e, seat: 1 }));
    expect(events[0]!.aegis!.follow).toBe(true);
    drive(made, events, 0, 60); expect([made.casts[0]!.origin.x, made.casts[0]!.origin.z]).toEqual([3, 2]);
    feet.set(5, 0, 1); drive(made, events, 61, 200);
    expect([made.casts[0]!.origin.x, made.casts[0]!.origin.z]).toEqual([5, 1]);
    expect(made.casts[0]!.impacts[0]!.time).toBeGreaterThan(0); expect([made.stops, made.shakes]).toEqual([[], []]);
  });

  describe("where a sword gathers in the game", () => {
    /** The play camera at home, or as far south as it goes; the hero stands south of home until her feet meet the word bar. */
    const place = (width: number, height: number, south = false) => {
      const camera = new THREE.PerspectiveCamera(28, width / height, 1, 400), bands = viewInsets(width, height), scratch = new THREE.Vector3(), pan = openArenaPanLimits(width / height), at = new THREE.Vector3();
      placeOpenArenaCamera(camera, { x: 0, z: south ? pan.maxZ - pan.homeZ : 0 }); camera.updateMatrixWorld(true);
      const hidden = (p: THREE.Vector3, radius: number) => hiddenPx(camera, width, height, bands, p, radius, scratch);
      let lowest = OPEN_ARENA.hero.zMm / 1000 + (south ? pan.maxZ - pan.homeZ : 0);
      while (hidden(at.set(0, 0, lowest + .1), 0) === 0) lowest += .1;
      return { hidden, home: OPEN_ARENA.hero.zMm / 1000 + (south ? pan.maxZ - pan.homeZ : 0), lowest };
    };
    type Inner = { origin: THREE.Vector3; gather: THREE.Vector3[]; aim: THREE.Vector3[]; placeOf: number[]; next: number; planBearing(k: number, at: { x: number; z: number }): number; guardOf(i: number, p: THREE.Vector3, d: THREE.Vector3, len: number, out: THREE.Vector3): THREE.Vector3 };
    const guardAt = (cast: Inner, k: number) => cast.guardOf(k === 2 ? 2 : 0, cast.gather[k]!.clone().addScaledVector(cast.aim[k]!, k === 2 ? -1.15 : -.85), cast.aim[k]!, k === 2 ? 7.2 : 5.6, new THREE.Vector3());

    it.each([[1920, 1080], [1366, 768], [2560, 1440]])("shows every guard at %i × %i with the hero anywhere down to the south edge of the view", async (width, height) => {
      const made = await makeView(), cast = made.casts[0] as unknown as Inner, lost: string[] = [];
      let moved = 0;
      for (const { hidden, home, lowest } of [place(width, height), place(width, height, true)]) for (const z of [home - 6, home, (home + lowest) / 2, lowest]) for (const x of [-8, 0, 8]) for (const k of [0, 1, 2]) for (let a = -90; a <= 90; a += 10) {
        (made.host as { hidden?: unknown }).hidden = hidden; cast.origin.set(x, 0, z); cast.placeOf.fill(0);
        cast.planBearing(k, { x: x + 9 * Math.sin(a * Math.PI / 180), z: z - 9 * Math.cos(a * Math.PI / 180) });
        if (cast.placeOf[k]) moved += 1;
        const px = hidden(guardAt(cast, k), .6);
        if (px > 0) lost.push([x, z, k, a, Math.round(px)].join(" "));
      }
      expect(lost).toEqual([]); expect(moved).toBeGreaterThan(0);
    });
    it("keeps the film's place wherever that shows, and without a view to ask", async () => {
      const made = await makeView(), cast = made.casts[0] as unknown as Inner, bearings: number[] = [];
      for (const hidden of [undefined, () => 0]) { (made.host as { hidden?: unknown }).hidden = hidden; bearings.push(cast.planBearing(2, { x: 3, z: -9 })); expect(cast.placeOf).toEqual([0, 0, 0]); }
      expect(bearings[0]).toBe(bearings[1]);
      // Clear of the bar: straight ahead from the middle of the field, first and second sword and the royal blade's own side.
      (made.host as { hidden?: unknown }).hidden = place(1920, 1080).hidden; cast.origin.set(0, 0, -20);
      for (const k of [0, 1, 2]) cast.planBearing(k, { x: 0, z: -30 });
      expect(cast.placeOf).toEqual([0, 0, 0]);
    });
    it("plays a whole cast from the south edge with all three guards in view at the launch, and stays on its side once planned", async () => {
      const { hidden, lowest } = place(1920, 1080, true), feet = new THREE.Vector3(0, 0, lowest), made = await makeView({ feet }), cast = made.casts[0] as unknown as Inner;
      (made.host as { hidden?: unknown }).hidden = hidden;
      const events = simCast(800, undefined, "survival"), sides: number[][] = [[], [], []];
      drive(made, events, 0, 700, () => { for (const k of [0, 1, 2]) if (made.view.live) sides[k]!.push(cast.placeOf[k]!); });
      for (const k of [0, 1, 2]) {
        expect(hidden(guardAt(cast, k), .6)).toBe(0);
        expect(sides[k]!.filter((side, i) => i > 0 && side !== sides[k]![i - 1]).length).toBeLessThanOrEqual(1);
      }
      expect([...(cast as unknown as { launchOf: number[] }).launchOf].sort()).toEqual([0, 1, 2]);
    });
  });

  it("dispose gives everything back, also when a file is missing", async () => {
    const made = await makeView(); drive(made, simCast(300), 0, 250);
    made.view.dispose(); made.view.dispose();
    expect([made.host.layer.children.length, made.stage.dim.levels.light, made.stage.lamps.lights.every(l => l.intensity === 0)]).toEqual([0, 1, true]);
    const { host, stage } = makeHost(), release = vi.spyOn(stage.textures, "release");
    const broken = new SwordGuardV17(host, async (_h, held) => { held.push("a.png"); throw Error("missing"); });
    await expect(broken.ready).rejects.toThrow("missing"); broken.dispose();
    expect(release).toHaveBeenCalledWith("a.png");
  });
});

describe("the rocks' maps", () => {
  it("are freed with the rocks: 21 MB stayed on the card after every match (24/12/2026)", () => {
    const map = new THREE.Texture(), normalMap = new THREE.Texture(), mineral = new THREE.Texture(), gone: THREE.Texture[] = [];
    for (const texture of [map, normalMap, mineral]) texture.addEventListener("dispose", () => gone.push(texture));
    rockShapes([{ name: "boulder", geometry: new THREE.BoxGeometry(), material: new THREE.MeshStandardMaterial({ map, normalMap }) }], mineral).dispose();
    expect(new Set(gone)).toEqual(new Set([map, normalMap, mineral]));
  });
});
