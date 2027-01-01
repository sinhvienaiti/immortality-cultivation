import { SHOWN_PER_HP } from "../../src/view/damage-compile";
import { waitForReady } from "../limits";
/** One row per skill: what the game loads, whom an event reaches, what the hero does (skills3-ingame B6). */
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { SimEvent, SkillId, World } from "../../src/content/types";
import { SKILL_REGISTRY } from "../../src/content/data/skill-registry";
import { mToU } from "../../src/sim/fixed";
import { SKILL_AUDIO } from "../../src/audio/skill-sounds";
import { createFx, type FxDeps } from "../../src/view/fx";
import type { Renderer3D } from "../../src/view/renderer";
import { heroMoveOf, hitSkill, SKILL_VIEWS, SkillActivity } from "../../src/view/skills/skill-views";
import { SwordFxBridge } from "../../src/view/skills/sword-fx-bridge";

const log = vi.hoisted(() => ({ calls: [] as unknown[][], fail: new Set<string>(), live: new Set<string>() }));
const fake = vi.hoisted(() => (name: string) => class {
  ready: Promise<void>;
  constructor(readonly host: { time?: number }) { log.calls.push([name, "new"]); this.ready = log.fail.has(name) ? Promise.reject(Error(name)) : Promise.resolve(); }
  get live() { return log.live.has(name) ? 1 : 0; }
  setReduced() {}
  open() { log.calls.push([name, "open"]); } hit(_e: unknown, y: number) { log.calls.push([name, "hit", y]); }
  onEvent(e: { stage: string }) { log.calls.push([name, e.stage]); }
  charge() { log.calls.push([name, "charge"]); } impact() { log.calls.push([name, "impact"]); } end() {}
  frame(w: { tick: number }) { log.calls.push([name, "frame", w.tick]); }
  update(t?: number) { log.calls.push([name, "update", t ?? this.host.time]); }
  clear() {} dispose() { log.calls.push([name, "dispose"]); }
});
vi.mock("../../src/view/skills/cloudpiercer-v3", () => ({ CloudpiercerV3: fake("nhat-tuyen-xuyen-van") }));
vi.mock("../../src/view/skills/sword-array-v3", () => ({ SwordArrayV3: fake("lac-kiem-tran") }));
vi.mock("../../src/view/skills/sword-guard-v17", () => ({ SwordGuardV17: fake("hoi-kiem-ho-than") }));
vi.mock("../../src/view/skills/crescent-barrage-w1", () => ({ CrescentBarrageW1: fake("nguyet-nhan-lien-hoan") }));
vi.mock("../../src/view/skills/van-kiem-v13", () => ({ VanKiemV13: fake("van-kiem") }));
vi.mock("../../src/view/skills/ice-meteor-v13", () => ({ IceMeteorV13Skill: fake("frost-lance") }));
vi.mock("../../src/view/skills/hero-formation-view", () => ({ HeroFormationView: class { async preload() {} onEvents() {} frame() {} clear() {} dispose() {} } }));
vi.mock("../../src/view/line-volley-fx", () => ({ createLineVolleyFx: () => null }));
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); log.calls.length = 0; log.fail.clear(); log.live.clear(); });

const world = (skills: readonly string[] | null, tick = 10, more: object = {}): World =>
  ({ tick, phase: "wave", header: { mode: "survival", skillMode: "slots" }, seats: [{ loadout: skills ? { skills, slot4: "lac-kiem-tran" } : {}, runCards: [] }], beasts: { list: [] }, ...more }) as unknown as World;
const info = { dt: 1 / 60, worldDt: 1 / 60, alpha: .5, now: 100, local: {} } as unknown as FrameInfo;
const fxEvent = (skill: SkillId, stage: string): SimEvent => ({ type: "skill-fx", tick: 10, seat: 0, skill, stage, x: 0, z: 0, toX: 0, toZ: 1, count: 1 }) as unknown as SimEvent;
function make(show: () => void = () => {}, webgl = true) {
  vi.stubGlobal("document", {});
  const scene = new THREE.Scene(), spark = vi.fn(), part = () => ({ show, spark, puff() {}, volley: () => 0, update() {}, dispose() {}, clear() {}, field: null, live: 0, ready: Promise.resolve() });
  // getContext without a composer: the skills load, the bridge does not (its import is not what is tested here).
  const renderer = { quality: "high", camera: new THREE.PerspectiveCamera(), scene, stage: { renderer: webgl ? { getContext() {} } : {}, size: { width: 16, height: 9 }, scene },
    layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() } } as unknown as Renderer3D;
  vi.spyOn(SwordFxBridge.prototype, "ready").mockResolvedValue();
  return { fx: createFx(renderer, { deps: { hitFx: part, damageNumbers: part, inkSmoke: part, swords: part } as unknown as FxDeps }), spark };
}
const settle = async (fx: ReturnType<typeof make>["fx"], w: World) => { fx.onEvents([], w); await waitForReady(() => { for (const id of ids(fx)) expect(fx.skillFx(id)!.inner !== null || SKILL_VIEWS[id].create.name === "quiet").toBe(true); }); };
const ids = (fx: ReturnType<typeof make>["fx"]): SkillId[] => (Object.keys(SKILL_VIEWS) as SkillId[]).filter(id => fx.skillFx(id) !== null);

describe("skill rows", () => {
  it("every registry skill has a view row and a sound row, and no row is left over", () => {
    const want = SKILL_REGISTRY.map(s => s.id).sort();
    expect(Object.keys(SKILL_VIEWS).sort()).toEqual(want); expect(Object.keys(SKILL_AUDIO).sort()).toEqual(want);
    for (const row of Object.values(SKILL_VIEWS)) { expect(row.hitTint?.every(v => v <= .9) ?? true).toBe(true); expect(row.heroClips?.length ?? 1).toBeGreaterThan(0); }
  });
  it("does not compile when a skill has no view row or no sound row (a ninth skill needs its registry row and these two)", () => {
    type Nine = SkillId | "skill-9";
    // @ts-expect-error the view row of skill-9 is missing
    const views: Readonly<Record<Nine, (typeof SKILL_VIEWS)[SkillId]>> = SKILL_VIEWS;
    // @ts-expect-error the sound row of skill-9 is missing
    const sounds: Readonly<Record<Nine, (typeof SKILL_AUDIO)[SkillId]>> = SKILL_AUDIO;
    expect([views["skill-9"], sounds["skill-9"]]).toEqual([undefined, undefined]);
  });
  it("keeps the hero's moves: one per skill, the plain gesture for seals", () => {
    expect(["phi-kiem", "ngu-kiem-quyet", ...SKILL_REGISTRY.map(s => s.id)].map(id => id + ":" + heroMoveOf(id)).filter(s => !s.startsWith("phi-kiem:"))).toEqual(
      ["ngu-kiem-quyet:k1", ...SKILL_REGISTRY.map(s => s.id + ":" + SKILL_VIEWS[s.id as SkillId].heroMove)]);
    expect([heroMoveOf(undefined), heroMoveOf("hoi-kiem-ho-than"), heroMoveOf("luu-quang-bo"), heroMoveOf("frost-lance"), heroMoveOf("nguyet-nhan-lien-hoan")]).toEqual(["k9", "guard", "dash", "k5", "k4"]);
  });
  it("reads who dealt a hit from the event; old records from their loadout, new ones never by family", () => {
    expect(hitSkill({ skill: "van-kiem", source: "slot4" }, { slot4: "lac-kiem-tran" })).toBe("van-kiem");
    expect(hitSkill({ source: "slot4" }, {})).toBe("lac-kiem-tran"); expect(hitSkill({ source: "slot4" }, { slot4: "frost-lance" })).toBe("frost-lance");
    expect(hitSkill({ source: "slot3" }, {})).toBe("hoi-kiem-ho-than");
    expect(hitSkill({ source: "slot4" }, { skills: ["van-kiem", "frost-lance", "lac-kiem-tran", "hoi-kiem-ho-than"] })).toBeUndefined();
  });
  it("activeSkills holds each skill for its own time and forgets on clear", () => {
    const on = new SkillActivity();
    on.cast("van-kiem", 100); on.cast("nguyet-nhan-lien-hoan", 90); on.cast("frost-lance", 100); on.cast("phi-kiem", 100);
    expect(on.activeSkills(101)).toEqual(["van-kiem", "nguyet-nhan-lien-hoan", "phi-kiem"]);
    expect(on.activeSkills(573)).toEqual(["van-kiem", "nguyet-nhan-lien-hoan"]); expect(on.activeSkills(574)).toEqual(["nguyet-nhan-lien-hoan"]);
    expect(on.active(600)).toBe(false); on.cast("van-kiem", 700); on.clear(); expect(on.active(701)).toBe(false);
  });
});

describe("fx.ts loops over the rows", () => {
  it("loads the equipped skills only, sends each event to its own view and draws them on their clocks", async () => {
    const { fx, spark } = make(), w = world(["frost-lance", "hoi-kiem-ho-than", "nguyet-nhan-lien-hoan", "van-kiem"]);
    await settle(fx, w);
    expect(ids(fx).sort()).toEqual(["frost-lance", "hoi-kiem-ho-than", "nguyet-nhan-lien-hoan", "van-kiem"]);
    log.calls.length = 0;
    const hit = (skill: SkillId, source: string): SimEvent => ({ type: "hit", skill, beast: { slot: 1, serial: 3 }, amount: 5, source, seat: 0, grade: "good", tier: 2, x: 0, z: 0, hpLeft: 1 }) as unknown as SimEvent;
    fx.onEvents([fxEvent("hoi-kiem-ho-than", "aegis-start"), fxEvent("nguyet-nhan-lien-hoan", "crescent-launch"), fxEvent("van-kiem", "van-charge"),
      hit("hoi-kiem-ho-than", "slot3"), hit("frost-lance", "slot4"), hit("van-kiem", "slot4")], w);
    expect(log.calls).toEqual([["hoi-kiem-ho-than", "aegis-start"], ["nguyet-nhan-lien-hoan", "crescent-launch"]]);
    expect(spark).not.toHaveBeenCalled(); // each draws its own contact
    fx.onEvents([hit("thien-ha-kiem-vu", "slot5")], w); expect(spark).toHaveBeenCalledTimes(1);
    log.calls.length = 0; fx.frame(w, info);
    expect(log.calls).toEqual(expect.arrayContaining([["hoi-kiem-ho-than", "frame", 10], ["nguyet-nhan-lien-hoan", "update", 10.5 / 60], ["frost-lance", "update", 10]]));
    fx.dispose(); expect(log.calls.filter(c => c[1] === "dispose")).toHaveLength(4);
  });

  it("drops a skill taken out in prep, brings the cloudpiercer for talismans and old loadouts", async () => {
    const { fx } = make(); await settle(fx, world(["frost-lance", "hoi-kiem-ho-than", "nguyet-nhan-lien-hoan", "van-kiem"]));
    const next = world(["lac-kiem-tran", "hoi-kiem-ho-than", "thien-ha-kiem-vu", "van-kiem"]);
    fx.releaseUnused(next); expect(log.calls.filter(c => c[1] === "dispose").map(c => c[0]).sort()).toEqual(["frost-lance", "nguyet-nhan-lien-hoan"]);
    await settle(fx, next); expect(ids(fx).sort()).toEqual(["hoi-kiem-ho-than", "lac-kiem-tran", "thien-ha-kiem-vu", "van-kiem"]);
    fx.dispose();
    const old = make().fx; await settle(old, world(null)); expect(ids(old).sort()).toEqual(["hoi-kiem-ho-than", "lac-kiem-tran", "nhat-tuyen-xuyen-van", "thien-ha-kiem-vu"]); old.dispose();
    const cards = make().fx; await settle(cards, world(["frost-lance", "van-kiem", "thien-ha-kiem-vu", "nguyet-nhan-lien-hoan"], 10, { talismans: { ground: [] } }));
    for (const id of ["nhat-tuyen-xuyen-van", "lac-kiem-tran", "hoi-kiem-ho-than"] as const) expect(cards.skillFx(id)).not.toBeNull();
    cards.dispose();
  });

  it("xg104 keeps prep waiting for the other slot when a skill fails, then retries only the missing view", async () => {
    // Both views support a host without WebGL. Leave the sword bridge out of this load.
    const { fx } = make(undefined, false);
    const w = world(["frost-lance", "hoi-kiem-ho-than", "nguyet-nhan-lien-hoan", "van-kiem"], 0, { phase: "prep" });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let finish!: () => void;
    const ready = new Promise<void>(resolve => { finish = resolve; });
    const slow = vi.spyOn(SKILL_VIEWS["nguyet-nhan-lien-hoan"], "create").mockImplementationOnce(host =>
      ({ ...SKILL_VIEWS["luu-quang-bo"].create(host), ready }));
    log.fail.add("frost-lance");
    const settled = vi.fn();
    const load = fx.preload!(w).then(settled, settled);
    const held = fx.skillFx("nguyet-nhan-lien-hoan");
    await vi.dynamicImportSettled();
    expect(log.calls).toContainEqual(["frost-lance", "dispose"]);
    expect(settled).not.toHaveBeenCalled();
    finish();
    await load;
    expect(settled).toHaveBeenCalledWith(expect.objectContaining({ message: "frost-lance" }));
    log.fail.clear();
    await fx.preload!(w);
    expect(fx.skillFx("frost-lance")).not.toBeNull();
    expect(fx.skillFx("nguyet-nhan-lien-hoan")).toBe(held);
    expect(slow).toHaveBeenCalledOnce();
    fx.dispose();
  });

  it("tries a skill again after a failed load, and never builds one after dispose", async () => {
    let now = 0; vi.spyOn(performance, "now").mockImplementation(() => now);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined), { fx } = make(), w = world(["lac-kiem-tran", "hoi-kiem-ho-than", "van-kiem", "thien-ha-kiem-vu"]);
    log.fail.add("lac-kiem-tran"); fx.onEvents([], w);
    await waitForReady(() => expect(fx.skillFx("lac-kiem-tran")).toBeNull()); expect(warn).toHaveBeenCalled(); expect(log.calls).toContainEqual(["lac-kiem-tran", "dispose"]);
    log.fail.clear(); now = 1000; await settle(fx, w); expect(fx.skillFx("lac-kiem-tran")).not.toBeNull(); fx.dispose();
    log.calls.length = 0; const late = make().fx; late.onEvents([], w); late.dispose(); await vi.dynamicImportSettled();
    expect(log.calls.filter(c => c[1] === "new")).toEqual([]);
  });

  it("asks a missing file five times in 15 s, not every frame, and once more when the set is loaded anew", async () => {
    let now = 0; vi.spyOn(performance, "now").mockImplementation(() => now);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined), { fx } = make(), w = world(["lac-kiem-tran", "hoi-kiem-ho-than", "van-kiem", "thien-ha-kiem-vu"]);
    const tries = (): number => log.calls.filter(c => c[0] === "lac-kiem-tran" && c[1] === "new").length, made: number[] = [];
    log.fail.add("lac-kiem-tran");
    for (let frame = 0; frame <= 40 * 10; frame++) {
      now = frame * 100;
      const before = tries();
      fx.onEvents([], w);
      await vi.dynamicImportSettled();
      if (tries() > before) made.push(now);
    }
    expect(made).toEqual([0, 1000, 3000, 7000, 15000]);
    expect(warn).toHaveBeenCalledTimes(5); expect(fx.skillFx("van-kiem")).not.toBeNull();
    log.fail.clear(); fx.preload!(w).catch(() => { /* the bridge needs a real document */ }); await waitForReady(() => expect(tries()).toBe(6)); await settle(fx, w);
    expect(fx.skillFx("lac-kiem-tran")).not.toBeNull(); fx.dispose();
  });

  it("keeps an unused view while it is on screen and says so; the next ask drops it", async () => {
    const { fx } = make(), next = world(["lac-kiem-tran", "hoi-kiem-ho-than", "thien-ha-kiem-vu", "van-kiem"]); await settle(fx, world(["frost-lance", "hoi-kiem-ho-than", "thien-ha-kiem-vu", "van-kiem"]));
    log.live.add("frost-lance"); expect(fx.releaseUnused(next)).toBe(false); expect(fx.skillFx("frost-lance")).not.toBeNull();
    log.live.clear(); expect(fx.releaseUnused(next)).toBe(true); expect(fx.skillFx("frost-lance")).toBeNull(); expect(fx.releaseUnused(next)).toBe(true); fx.dispose();
  });

  it("keeps each Myriad Swords target through the volley and great sword", async () => {
    const show = vi.fn(), { fx } = make(show), one = world(["frost-lance", "hoi-kiem-ho-than", "nguyet-nhan-lien-hoan", "van-kiem"]), w = (tick: number): World => Object.assign(one, { tick });
    const land = (tick: number, k: number, x: number, ...hits: number[]): SimEvent[] => [
      { type: "skill-fx", skill: "van-kiem", stage: "van-impact", tick, seat: 0, x: 0, z: 0, toX: 0, toZ: 0, count: 0, van: { stage: "van-impact", castId: 7, castTick: 0, k, x: x * 1000, z: -8000 } } as unknown as SimEvent,
      ...hits.map((amount, i) => ({ type: "hit", skill: "van-kiem", tick, beast: { slot: i, serial: i }, amount, source: "slot5", seat: 0, grade: "perfect", tier: 2, x: 0, z: 0 }) as unknown as SimEvent)];
    fx.onEvents([...land(126, 0, 1, 10), ...land(141, 1, 2, 30, 20), ...land(156, 2, 3, 15)], w(157));
    fx.onEvents(land(163, 3, 4, 5), w(164));
    fx.onEvents(land(315, 26, 6, 100, 50), w(316));
    expect(show.mock.calls.filter(c=>c[8]!==6).map(c=>[c[0],c[1] / SHOWN_PER_HP])).toEqual([[0,10],[0,30],[1,20],[0,15],[0,5],[0,100],[1,50]]);
    expect(show.mock.calls.filter(c=>c[8]===6).at(-1)?.[1]).toBe(230 * SHOWN_PER_HP);
    expect(new Set(show.mock.calls.map(c=>c[7])).size).toBe(1);
    fx.dispose();
  });

  it("lets a skill on stage move the camera and play out after a win; a clear drops what it asked of the stage", async () => {
    const { fx } = make(), w = world(["frost-lance", "hoi-kiem-ho-than", "nguyet-nhan-lien-hoan", "van-kiem"]); await settle(fx, w);
    const move = vi.fn(); Object.assign(fx.skillFx("van-kiem")!, { frameCamera: move });
    const camera = new THREE.PerspectiveCamera(); fx.frameCamera(camera, w, .25); expect(move).toHaveBeenCalledWith(camera, w, .25);
    fx.skillStage.dim.ask("frost", { light: .5, grade: 1 }); fx.skillStage.lamps.set("frost", 0, new THREE.Vector3(), new THREE.Color(), 4);
    log.live.add("frost-lance"); expect(fx.castCost).toBe(61); expect(fx.playingOut).toBe(true);
    log.live.add("van-kiem"); expect(fx.castCost).toBe(62);
    log.live.delete("van-kiem");
    fx.clear(true); expect(fx.skillStage.dim.levels.light).toBe(.5); // the landed cast plays on in the dark
    log.live.clear(); fx.clear(false); expect(fx.castCost).toBe(0); expect(fx.playingOut).toBe(false);
    expect(fx.skillStage.dim.levels).toEqual({ light: 1, props: 1, sky: 1, grade: 0, ward: 1 }); expect(fx.skillStage.lamps.lights.every(l => l.intensity === 0)).toBe(true);
    fx.dispose();
  });
});

it("fires the soul swords from a Clear sentence's cast origin without a soul-word", () => {
  const fire = vi.fn(), from = new THREE.Vector3();
  const bridge = Object.create(SwordFxBridge.prototype) as SwordFxBridge;
  const strike = { actionId: 7, seat: 0, source: "slot1", tick: 16, at: { x: 0, z: 0 }, to: { x: mToU(6), z: 0 } };
  const w = world(null, 10, { header: { souls: 1 }, skills: { strikes: [strike] } });
  Object.assign(bridge, {
    enabled: true, options: { seat: 0, reduced: () => false }, targets: {}, pending: [], rain: {},
    souls: [{ ready: true, from, fx: { fire, update() {} } }], nextSoul: 0,
    sampleCaster() {}, yieldBackdrop() {}, activity: new SkillActivity(), renderer: {},
    fx: { updateWorld(_: number, draw: () => void) { draw(); }, rainWorld() {} },
    screen: { advance() {}, update() {} }, aura: { begin() {}, end() {} }, stage: { begin() {}, update() {} },
    ground: { update() {} }, marks: { update() {} }, seen: [], wasSeen: [],
  });
  bridge.onEvents([{ type: "cast", state: "resolved", tick: 10, seat: 0, slot: 1, actionId: 7,
    wordId: "golden-4", origin: { x: mToU(2), z: mToU(-3) } }], w);
  bridge.frame(w, info, {} as Parameters<SwordFxBridge["frame"]>[2]);
  expect(fire).toHaveBeenCalledWith(expect.objectContaining({ fromX: 2, fromZ: -3, hits: [.1] }));
  expect(from).toMatchObject({ x: 2, z: -3 });
});

describe("the idle ward yields (bridge)", () => {
  type Yield = { yieldBackdrop(tick: number, charging: boolean, dt: number): void; dim: { levels: { ward: number } }; activity: SkillActivity };
  const bridge = (loadout: object) => {
    const b = Object.create(SwordFxBridge.prototype) as object;
    Object.assign(b, { renderer: {}, options: { seat: 0 }, world: { seats: [{ loadout }] }, activity: new SkillActivity(), backdrop: 1 });
    return b as Yield;
  };
  const run = (b: Yield, tick: number, charging = false) => { for (let i = 0; i < 240; i++) b.yieldBackdrop(tick, charging, 1 / 60); return b.dim.levels.ward; };
  it("rests at .06, lower under a word or a skill, and old matches keep theirs: bright with Crescent, else none", () => {
    const skills = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem"];
    const b = bridge({ skills, slot4: "nguyet-nhan-lien-hoan" });
    expect(run(b, 1)).toBe(.06); expect(run(b, 2, true)).toBe(.025); expect(run(b, 3)).toBe(.06);
    b.activity.cast("van-kiem", 10); expect(run(b, 11)).toBe(.025); expect(run(b, 484)).toBe(.06);
    const old = bridge({ slot4: "nguyet-nhan-lien-hoan" }); expect(run(old, 1)).toBe(1); expect(run(old, 1, true)).toBe(.18);
    const hidden = bridge({ slot4: "lac-kiem-tran" }); expect(run(hidden, 1)).toBe(0); expect(run(hidden, 1, true)).toBe(0); // it was invisible there
  });
});
