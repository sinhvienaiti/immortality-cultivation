import { SHOWN_PER_HP } from "../../src/view/damage-compile";
/** Ice Meteor Rain v13 in the match: fx.ts, sword-fx-bridge.ts, camera and lights (the picture itself: ice-meteor-v13.test.ts). */
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { FrostFx, SimEvent, World } from "../../src/content/types";
import { CameraPunch } from "../../src/view/camera-punch";
import { createFx, type FxDeps } from "../../src/view/fx";
import { LabShake } from "../../src/view/lab-shake";
import type { Renderer3D } from "../../src/view/renderer";
import { ScreenFx, type ScreenFxHost } from "../../src/view/screen-fx";
import type { IceMeteorHost } from "../../src/view/skills/ice-meteor-v13";
import { StillMindCool } from "../../src/view/skills/still-mind-cool";
import { SwordFxBridge } from "../../src/view/skills/sword-fx-bridge";
import { SWORD_LIGHT } from "../../src/view/skills/sword-material";

const skill = vi.hoisted(() => ({ calls: [] as unknown[][], host: null as unknown, live: 0, reduced: false }));
vi.mock("../../src/view/skills/ice-meteor-v13", () => ({ IceMeteorV13Skill: class {
  ready = Promise.resolve();
  constructor(host: unknown) { skill.host = host; }
  get live() { return skill.live; }
  charge(e: { castId: number }) { skill.live = 1; skill.calls.push(["charge", e.castId]); }
  impact(e: { k: number }) { skill.calls.push(["impact", e.k]); }
  end(e: { castId: number }) { skill.live = 0; skill.calls.push(["end", e.castId]); }
  update(...a: unknown[]) { skill.calls.push(["update", a[0], a[1], a[3]]); }
  clear(won = false) { if (!won) skill.live = 0; skill.calls.push(["clear", won]); }
  setReduced(on: boolean) { skill.reduced = on; }
  dispose() { skill.calls.push(["dispose"]); }
} }));
vi.mock("../../src/view/skills/hero-formation-view", () => ({ HeroFormationView: class { async preload() {} onEvents() {} frame() {} clear() {} dispose() {} } }));
vi.mock("../../src/view/line-volley-fx", () => ({ createLineVolleyFx: () => null }));
afterEach(() => { vi.unstubAllGlobals(); Object.assign(skill, { calls: [], host: null, live: 0, reduced: false }); });

const world = (tick: number, phase = "wave", slot4 = "frost-lance"): World => ({ tick, phase, seats: [{ loadout: { slot4 } }, { loadout: { slot4 } }], beasts: { list: [] } }) as unknown as World;
const info = (now: number, dt = 1 / 60, worldDt = dt): FrameInfo => ({ dt, worldDt, alpha: 0, now, local: {} }) as unknown as FrameInfo;
const event = (frost: Partial<FrostFx> & { stage: FrostFx["stage"] }, seat = 0): SimEvent =>
  ({ type: "skill-fx", tick: 10, seat, skill: "frost-lance", stage: frost.stage, x: 0, z: 0, toX: 0, toZ: 0, count: 0, frost: { castId: 7, castTick: 10, ...frost } }) as unknown as SimEvent;
async function make(reduced = false, slot4 = "frost-lance", show: (...a: number[]) => void = () => undefined) {
  vi.stubGlobal("document", {});
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
  const renderer = { quality: "high", camera, scene, stage: { renderer: {}, size: { width: 1920, height: 1080 }, scene },
    layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() } } as unknown as Renderer3D;
  const part = () => ({ show() {}, spark() {}, puff() {}, update() {}, dispose() {}, clear() {}, field: null, live: 0, ready: Promise.resolve() });
  const fx = createFx(renderer, { deps: { hitFx: part, damageNumbers: () => ({ ...part(), show }), inkSmoke: part, swords: part } as unknown as FxDeps, reduced: () => reduced });
  await fx.preload!(world(1, "prep", slot4));
  return { fx, scene, camera, host: () => skill.host as IceMeteorHost };
}

describe("ice meteor rain in fx.ts", () => {
  it("loads only for its loadout and follows the sim's stages; a contact is felt by its own caster only", async () => {
    const other = await make(false, "nguyet-nhan-lien-hoan-none");
    expect(skill.host).toBeNull(); other.fx.dispose();
    const { fx } = await make();
    fx.onEvents([event({ stage: "frost-charge", strikes: [{ k: 5, hitTick: 504 }] } as unknown as FrostFx), event({ stage: "frost-impact", k: 0 }), event({ stage: "frost-impact", k: 5 }, 1), event({ stage: "frost-end" })], world(11));
    fx.frame(world(11), info(100, 1 / 60, 0.01));
    expect(skill.calls).toEqual([["charge", 7], ["impact", 0], ["end", 7], ["update", 11, 0, 0.01]]);
    fx.dispose();
    expect(skill.calls.at(-1)).toEqual(["dispose"]);
  });

  it("stops the world only for the finishing blow, 70 ms, and 30 ms without shake in reduced motion", async () => {
    const run = async (reduced: boolean, ms: number, px: number) => {
      const { fx, host } = await make(reduced);
      host().slam(ms, px);
      fx.frame(world(12), info(1000));
      const stop = fx.hitStop.until - fx.hitStop.from, shake = fx.trauma.trauma;
      fx.dispose();
      return { stop, shake };
    };
    expect(await run(false, 0, 5)).toEqual({ stop: 0, shake: 0 });
    expect(await run(false, 70, 18)).toEqual({ stop: 70, shake: 0 }); // The shake is the jolt's, never the blow's on top.
    expect(await run(true, 0, 5)).toEqual({ stop: 0, shake: 0 });
    expect(await run(true, 70, 0)).toEqual({ stop: 30, shake: 0 });
  });

  /** One foe's last moments as the sim tells them: the hit, a broken posture, the death. */
  const kill = (tier: number, source = "slot4", serial = 41): SimEvent[] => [
    { type: "hit", beast: { slot: 3, serial }, amount: 9, source, seat: 0, grade: "good", tier: 2, x: 0, z: 0, hpLeft: 0 },
    { type: "posture", stage: "break", beast: { slot: 3, serial }, value: 0, max: 9 },
    { type: "death", beast: { slot: 3, serial }, by: source, x: 0, z: 0, cluster: -1, clusterDone: false, tier },
  ] as unknown as SimEvent[];
  const felt = (fx: { hitStop: { from: number; until: number }; trauma: { trauma: number } }) => ({ stop: Math.round(fx.hitStop.until - fx.hitStop.from), shake: fx.trauma.trauma });

  it("asks once a frame for the longest stop: a kill in the finisher's own frame cannot take its 70 ms", async () => {
    for (const tier of [3, 4]) {
      const { fx, host } = await make();
      fx.onEvents(kill(tier, "slot2"), world(12)); host().slam(70, 18, .46, .37);
      const request = vi.spyOn(fx.hitStop, "request");
      fx.frame(world(12), info(1000));
      expect(request).toHaveBeenCalledExactlyOnceWith(5, 1000);
      expect(felt(fx).stop).toBe(70); expect(felt(fx).shake).toBeGreaterThan(0.1); // The kill's own shake stays.
      fx.dispose();
    }
  });

  it("neither stops nor shakes for a foe the ice kills or breaks; any other skill's kill still does", async () => {
    for (const tier of [3, 4, 5]) {
      const { fx } = await make();
      const sweep = vi.spyOn(fx.hitStop, "kill");
      fx.onEvents(kill(tier), world(12)); fx.frame(world(12), info(1000));
      expect(felt(fx)).toEqual({ stop: 0, shake: 0 }); expect(sweep).not.toHaveBeenCalled();
      // The same body slot, a later foe, another skill: the ice's mark is gone.
      fx.onEvents(kill(tier, "slot2", 42), world(13)); fx.frame(world(13), info(2000));
      expect(felt(fx).stop).toBeGreaterThanOrEqual(45); expect(felt(fx).shake).toBeGreaterThan(0.2); expect(sweep).toHaveBeenCalledTimes(1);
      fx.dispose();
    }
  });

  it("feels a finishing blow that wins the match: the app clears first, then plays out the same batch", async () => {
    const win = (k: number, tick: number, of = 0) => ({ ...event({ stage: "frost-impact", k, castTick: 10 }, of), tick }) as SimEvent;
    const { fx } = await make();
    fx.onEvents([event({ stage: "frost-charge", strikes: [{ k: 5, hitTick: 504 }] } as unknown as FrostFx)], world(11));
    fx.clear(true); skill.calls.length = 0;
    fx.playOut(world(505, "victory"), info(5000), [win(40, 429), win(5, 504, 1), win(5, 504)]);
    expect(skill.calls.map(c => c[0])).toEqual(["impact", "update"]); expect(skill.calls[0]).toEqual(["impact", 5]);
    fx.playOut(world(505, "victory"), info(5016), []);
    expect(skill.calls.filter(c => c[0] === "impact")).toHaveLength(1);
    fx.clear(); skill.calls.length = 0; // Lost, or won before the finisher: nothing is live, nothing is felt.
    fx.playOut(world(505, "defeat"), info(5032), [win(5, 504)]); expect(skill.calls).toEqual([]);
    fx.dispose();
  });

  it("asks nothing of a contact beyond the view's own slam (the old T5 blow per ice block is gone)", async () => {
    const { fx } = await make();
    fx.onEvents([event({ stage: "frost-impact", k: 5 })], world(12));
    fx.frame(world(12), info(1000));
    expect(fx.hitStop.until).toBe(fx.hitStop.from); expect(fx.trauma.trauma).toBe(0);
    fx.dispose();
  });

  it("drops everything on a defeat; a win keeps a landed blast and plays it on real time", async () => {
    const { fx } = await make();
    fx.onEvents([event({ stage: "frost-charge", strikes: [{ k: 5, hitTick: 504 }] } as unknown as FrostFx)], world(11));
    fx.onEvents([], world(20, "defeat"));
    expect(skill.calls.at(-1)).toEqual(["clear", false]); expect(fx.playingOut).toBe(false);
    fx.clear();
    skill.live = 1;
    fx.clear(true); // app.ts finish("victory")
    expect(skill.calls.at(-1)).toEqual(["clear", true]); expect(fx.playingOut).toBe(true);
    fx.playOut(world(600, "victory"), info(5000, 1 / 60, 0)); // The loop is paused behind the results: worldDt 0.
    expect(skill.calls.at(-1)).toEqual(["update", 600, 0, 1 / 60]);
    skill.live = 0;
    const n = skill.calls.length;
    fx.playOut(world(600, "victory"), info(5016)); expect(skill.calls).toHaveLength(n);
    // A cast named in the same batch as the end never starts.
    fx.onEvents([event({ stage: "frost-charge", strikes: [{ k: 5, hitTick: 504 }] } as unknown as FrostFx)], world(601, "victory")); expect(skill.live).toBe(0);
    fx.dispose();
  });
});

describe("the lab's shake", () => {
  const screen = () => new ScreenFx({ composer: { passes: [], insertPass() {}, removePass() {}, addPass() {} }, composerOn: () => true, addOverlay: () => () => undefined, drawActorMask() {} } as unknown as ScreenFxHost);
  it("is ScreenFx's own, blow by blow: envelope, offset and roll, at 60 and 144 Hz", () => {
    for (const hz of [60, 144]) {
      const lab = screen(), game = new LabShake(), camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
      camera.position.set(0, 60, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      const forward = camera.getWorldDirection(new THREE.Vector3()), metres = 2 * camera.position.y / -forward.y * Math.tan(THREE.MathUtils.degToRad(14)) / 1080;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      for (let i = 0; i < 2 * hz; i += 1) {
        if (i === 3 || i === 9) for (const s of [lab, game]) s.shake(5, .14, .07);
        if (i === 12 || i === 30) for (const s of [lab, game]) s.rumble(3.6, .054);
        if (i === hz) for (const s of [lab, game]) s.shake(18, .46, .37);
        lab.update(1 / hz, camera); game.update(1 / hz, 1080);
        expect(game.px).toBeCloseTo(lab.shown.shakePx, 10);
        expect(game.offsetX * metres).toBeCloseTo((lab as unknown as { offset: THREE.Vector3 }).offset.dot(right), 9);
        expect(game.roll).toBeCloseTo(THREE.MathUtils.degToRad(lab.shown.rollDeg), 9);
      }
      expect(game.px).toBe(0);
    }
  });
  it("lasts 0.14 s for a lead, 0.054 s for a rain contact and 0.46 s for the finisher, halved with a half-height view", () => {
    const frames = (blow: (s: LabShake) => void): number => { const s = new LabShake(); blow(s); let n = 0; for (; n < 200; n += 1) { s.update(1 / 600, 540); if (s.px === 0) break; } return n / 600; };
    expect(frames(s => s.shake(5, .14, .07))).toBeCloseTo(.14, 2);
    expect(frames(s => s.rumble(3.6, .054))).toBeCloseTo(.054, 2);
    const s = new LabShake(), t = new LabShake(); let last = 0;
    s.shake(18, .46, .37); t.shake(18, .46, .37);
    for (let i = 1; i <= 60; i += 1) { s.update(1 / 100, 1080); t.update(1 / 100, 540); expect(t.offsetX).toBeCloseTo(s.offsetX / 2, 10); if (s.px > 0) last = i / 100; }
    expect(last).toBeCloseTo(.46, 1);
    s.shake(18, .46); s.clear(); s.update(1 / 60, 1080); expect([s.px, Math.abs(s.offsetX), Math.abs(s.offsetY), Math.abs(s.roll)]).toEqual([0, 0, 0, 0]);
  });
});

describe("camera punch", () => {
  const screenHost = (over: Partial<ScreenFxHost> = {}) => ({ composer: { passes: [], insertPass() {}, removePass() {}, addPass() {} }, composerOn: () => true, addOverlay: () => () => undefined, drawActorMask() {}, ...over }) as unknown as ScreenFxHost;
  it("has the lab's curve (ScreenFx.punch), including a finisher over a running lead", () => {
    const lab = new ScreenFx(screenHost()), game = new CameraPunch(), camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
    camera.position.set(0, 60, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    lab.punch(0.009, 0.12); game.hit(0.009, 0.12);
    for (let i = 0; i < 40; i += 1) {
      if (i === 4) { lab.punch(0.046, 0.34); game.hit(0.046, 0.34); }
      lab.update(1 / 60, camera); game.update(1 / 60);
      expect(game.level).toBeCloseTo(lab.shown.punch, 12);
    }
    expect(game.level).toBe(0);
  });
  it("zooms the render alone, around the shake, and leaves the projection as it was", () => {
    const punch = new CameraPunch(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
    const theirs = scene.onBeforeRender;
    punch.attach(scene, camera); punch.hit(0.046, 0.34); punch.update(0.04);
    camera.projectionMatrix.elements[8] = 0.01;
    const rest = camera.projectionMatrix.clone();
    const render = scene.onBeforeRender as () => void, done = scene.onAfterRender as () => void;
    render();
    const zoomed = new THREE.PerspectiveCamera(28 * (1 - 0.046), 16 / 9, 1, 400);
    expect(camera.projectionMatrix.elements[5]).toBeCloseTo(zoomed.projectionMatrix.elements[5]!, 10);
    expect(camera.projectionMatrix.elements[8]! / 0.01).toBeCloseTo(zoomed.projectionMatrix.elements[5]! / rest.elements[5]!, 10);
    done(); expect(camera.projectionMatrix.equals(rest)).toBe(true);
    punch.clear(); render(); expect(camera.projectionMatrix.equals(rest)).toBe(true); done();
    punch.dispose(); expect(scene.onBeforeRender).toBe(theirs);
  });
});

describe("the cast's dimming (bridge)", () => {
  function bridge() {
    const light = (intensity: number) => ({ intensity }) as THREE.Light, stage = { hemisphere: light(1.55), keyLight: light(2.1), rimLights: [light(0.7)] };
    const scene = { environmentIntensity: 0.8 }, camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
    camera.position.set(0, 60, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const b = Object.create(SwordFxBridge.prototype) as SwordFxBridge;
    const screen = new ScreenFx({ composer: { passes: [], insertPass() {}, removePass() {}, addPass() {} }, composerOn: () => true, addOverlay: () => () => undefined, drawActorMask() {},
      worldLight: (k: number) => (b as unknown as { worldLight(k: number): void }).worldLight(k) } as unknown as ScreenFxHost);
    Object.assign(b, { screen, enabled: true, dimmed: null, renderer: { stage, scene, camera } });
    return { b, screen, stage, scene, read: () => [stage.hemisphere.intensity, stage.keyLight.intensity, stage.rimLights[0]!.intensity, scene.environmentIntensity] };
  }
  const REST = [1.55, 2.1, 0.7, 0.8];
  it("dims the world's lights by 20 %, never the frame, keeps the skill swords lit, and gives every value back", () => {
    const { b, screen, read } = bridge();
    for (let i = 0; i < 30; i += 1) b.fadeWorld(1 / 60);
    expect(read()).toEqual(REST); expect(SWORD_LIGHT.value).toBe(1); // No skill but the ice rain ever asks.
    b.darkenWorld(0.2, 628 / 60);
    for (let i = 0; i < 12; i += 1) b.fadeWorld(1 / 60);
    read().forEach((v, i) => { expect(v).toBeCloseTo(REST[i]! * 0.8, 9); });
    expect(SWORD_LIGHT.value).toBeCloseTo(1.25, 9);
    expect((screen as unknown as { pass: { uniforms: { uDark: { value: number } } } }).pass.uniforms.uDark.value).toBe(0);
    for (let i = 0; i < 620; i += 1) b.fadeWorld(1 / 60);
    expect(read()).toEqual(REST); expect(SWORD_LIGHT.value).toBe(1);
  });
  it("overlaps two casts at the darker level with no bright frame between them, and lifts at once on a clear", () => {
    const { b, screen, read } = bridge(), at = (): number => read()[0]! / REST[0]!;
    b.darkenWorld(0.2, 628 / 60);
    for (let i = 0; i < 454; i += 1) b.fadeWorld(1 / 60);
    const before = at(); expect(before).toBeGreaterThan(0.8); expect(before).toBeLessThan(0.95);
    b.darkenWorld(0.2, 628 / 60);
    let last = before;
    for (let i = 0; i < 6; i += 1) { b.fadeWorld(1 / 60); expect(at()).toBeLessThanOrEqual(last + 1e-9); last = at(); }
    expect(last).toBeCloseTo(0.8, 9);
    b.darkenWorld(0, 0); expect(read()).toEqual(REST);
    b.darkenWorld(0.2, 1); for (let i = 0; i < 6; i += 1) b.fadeWorld(1 / 60);
    screen.reset(); expect(read()).toEqual(REST); expect(SWORD_LIGHT.value).toBe(1);
  });
});

it("steps the gold Still Mind pad back for the cast at draw time only, and gives it back", () => {
  const scene = new THREE.Scene(), pad = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { uAlpha: { value: 0.9 } } }));
  pad.name = "still-mind-lotus-pad-t1"; scene.add(pad);
  const cool = new StillMindCool(), rest = pad.onBeforeRender;
  const draw = (): number => { const a = [null, scene, null, pad.geometry, pad.material] as unknown as Parameters<THREE.Object3D["onBeforeRender"]>; pad.onBeforeRender(...a); const shown = pad.material.uniforms.uAlpha!.value as number; pad.onAfterRender(...a); expect(pad.material.uniforms.uAlpha!.value).toBe(0.9); return shown; };
  cool.update(scene, 0, 1 / 60); expect(pad.onBeforeRender).toBe(rest);
  let last = 0.9;
  for (let i = 0; i < 60; i += 1) { cool.update(scene, 1, 1 / 60); const now = draw(); expect(now).toBeLessThanOrEqual(last); last = now; }
  expect(last).toBeCloseTo(0.18, 2);
  for (let i = 0; i < 120; i += 1) cool.update(scene, 0, 1 / 60);
  expect(draw()).toBe(0.9);
  cool.dispose(); expect(pad.onBeforeRender).toBe(rest);
});

describe("ice meteor rain's damage numbers", () => {
  it("credits each victim immediately and adds impacts only to the cast total", async () => {
    const show = vi.fn(), { fx } = await make(false, "frost-lance", show);
    const hit = (serial: number, amount: number, k: number): SimEvent[] => [
      { type: "hit", tick: 10, seat: 0, source: "slot4", amount, grade: "perfect", tier: 2, x: 0, z: 0, beast: { slot: serial, serial } } as unknown as SimEvent,
      event({ stage: "frost-hit", k, beast: { slot: serial, serial } } as Partial<FrostFx> & { stage: "frost-hit" })];
    const blow = (k: number): SimEvent => event({ stage: "frost-impact", k, x: 2000, z: -3000 } as Partial<FrostFx> & { stage: "frost-impact" });
    fx.onEvents([blow(0), blow(5), ...hit(1, 30, 0), ...hit(2, 12, 0), ...hit(1, 7, 5), ...hit(2, 7, 5), ...hit(3, 7, 5)], world(11));
    fx.frame(world(11), info(100));
    expect(show.mock.calls.filter(c=>c[8]!==6).map(c=>[c[0],c[1] / SHOWN_PER_HP])).toEqual([[1,30],[2,12],[1,7],[2,7],[3,7]]);
    expect(show.mock.calls.filter(c=>c[8]===6).at(-1)?.[1]).toBe(63 * SHOWN_PER_HP);
    const calls=show.mock.calls.length;
    fx.frame(world(60), info(900));
    expect(show).toHaveBeenCalledTimes(calls);
    fx.dispose();
  });
});
