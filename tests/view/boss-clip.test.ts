import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { optionsFromUrl } from "../../src/app/app";
import type { FrameInfo } from "../../src/app/contracts";
import { BOSS_ASSETS } from "../../src/content/boss-assets";
import type { BeastState, SimEvent, World } from "../../src/content/types";
import { createActors } from "../../src/view/actors";
import { bossAttackFor, BossAnimator, type BossModel } from "../../src/view/boss-model";
import type { Renderer3D } from "../../src/view/renderer";

const king = { slot: 2, serial: 100, species: "thiet-boi-lang-vuong", alive: true, freed: false, boss: true, general: false, elite: null, tier: "boss", cluster: -1, x: 0, y: 0, z: -600000, mode: "hold", seal: -1, posture: null, hardUntil: -1, slows: [] } as unknown as BeastState;
const event = { tick: 10, type: "telegraph", stage: "start", id: 7, def: "vuong-vo-xe", source: { slot: 2, serial: 100 }, strikeTick: 130 } as SimEvent;
const world = (list = [king]): World => ({ tick: 10, beasts: { list } }) as unknown as World;
const frame = { dt: 1 / 60, worldDt: 1 / 60, alpha: 0, now: 0 } as FrameInfo;
const renderer = (): Renderer3D => ({ layers: { actors: new THREE.Group(), ground: new THREE.Group(), fx: new THREE.Group() } }) as unknown as Renderer3D;

describe("boss clips and the real actors handoff", () => {
  it("requests attack only for this live boss's bossAct telegraph start, including summon", () => {
    for (const def of ["vuong-vo-xe", "vuong-thiet-boi-xung", "vuong-goi-dan"]) expect(bossAttackFor({ ...event, def } as SimEvent, king)).toBe(2);
    expect(bossAttackFor({ ...event, stage: "strike" } as SimEvent, king)).toBeNull();
    expect(bossAttackFor({ ...event, source: { slot: 2, serial: 99 } } as SimEvent, king)).toBeNull();
    expect(bossAttackFor({ ...event, source: { slot: 3, serial: 100 } } as SimEvent, king)).toBeNull();
    expect(bossAttackFor({ ...event, source: null } as SimEvent, king)).toBeNull();
  });

  it("blends idle/walk and aligns a one-shot contact with the strike, then recovers", () => {
    const root = new THREE.Group();
    const clips = ["m2m_idle", "m2m_trot", "m2m_bite"].map((name) => new THREE.AnimationClip(name, 1, [new THREE.NumberKeyframeTrack(".position[y]", [0, 0.5, 1], [0, 1, 0])]));
    const animator = new BossAnimator(root, clips, BOSS_ASSETS.baihu);
    animator.move(0); expect(animator.state).toBe("idle");
    animator.move(1); animator.update(0.25); expect(animator.state).toBe("walk");
    animator.attack(2); expect(animator.state).toBe("attack");
    animator.move(0);
    for (let i = 0; i < 120; i += 1) animator.update(1 / 60);
    // Check the active one-shot through the actual evaluated pose at its 50% contact.
    expect(root.position.y).toBeCloseTo(1, 4);
    expect(animator.attackRate).toBe(0.7);
    for (let i = 0; i < 120; i += 1) animator.update(1 / 60);
    expect(animator.state).toBe("idle");
    animator.attack(0.1);
    expect(animator.attackRate).toBe(1.4);
    animator.dispose();
  });

  it("Xuanwu's shared walk loop never restarts on an idle/walk/telegraph switch (no popped frame)", () => {
    const root = new THREE.Group();
    const clip = new THREE.AnimationClip("rigAction", 2, [new THREE.NumberKeyframeTrack(".position[y]", [0, 2], [0, 2])]);
    const animator = new BossAnimator(root, [clip], BOSS_ASSETS.xuanwu);
    animator.move(1); for (let i = 0; i < 30; i += 1) animator.update(1 / 60);
    const before = root.position.y;
    animator.move(0); animator.attack(2); animator.update(1 / 60);
    expect(root.position.y).toBeGreaterThan(before);
    expect(root.position.y - before).toBeLessThan(0.05);
    animator.dispose();
  });

  it("uses idle when walk is missing and safely cancels an attack", () => {
    const root = new THREE.Group();
    const animator = new BossAnimator(root, [new THREE.AnimationClip("m2m_idle", 1, [])], { ...BOSS_ASSETS.taotie, clips: { idle: "m2m_idle", walk: null, attack: null } });
    animator.move(2); animator.update(0.3);
    expect(animator.state).toBe("walk");
    animator.attack(1); animator.cancel(); animator.update(0.3);
    expect(animator.state).toBe("walk");
    animator.dispose();
  });

  it("keeps the placeholder on a failed GLB and disposes the crowd normally", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const load = vi.fn().mockRejectedValue(new Error("missing GLB"));
    const actors = createActors(renderer(), { loadBoss: load });
    actors.frame(world(), frame);
    await Promise.resolve();
    actors.frame(world(), frame);
    expect(actors.crowd.instances("thiet-boi-lang-vuong")).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
    actors.dispose(); warn.mockRestore();
  });

  it("swaps once after load, routes attack/cancel by serial, and never resurrects a disposed view", async () => {
    let resolve!: (model: BossModel) => void;
    const pending = new Promise<BossModel>((r) => { resolve = r; });
    const model = { root: new THREE.Group(), heightM: 2.5, reachM: 2, attack: vi.fn(), release: vi.fn(), cancel: vi.fn(), pose: vi.fn(), dispose: vi.fn() } as unknown as BossModel;
    const r = renderer();
    const actors = createActors(r, { loadBoss: () => pending });
    actors.setBossModel("baihu");
    actors.frame(world(), frame);
    actors.onEvents([event], world());
    expect(actors.crowd.instances("thiet-boi-lang-vuong")).toBe(1);
    resolve(model); await Promise.resolve();
    actors.frame(world(), frame);
    expect(actors.crowd.instances("thiet-boi-lang-vuong")).toBe(0);
    expect(model.pose).toHaveBeenCalled(); expect(model.attack).toHaveBeenCalledWith(2);
    actors.onEvents([{ ...event, stage: "strike" } as SimEvent], world());
    expect(model.attack).toHaveBeenCalledTimes(1);
    expect(model.release).toHaveBeenCalledWith("vuong-vo-xe", 7);
    actors.onEvents([{ ...event, id: 8, stage: "strike" } as SimEvent], world());
    expect(model.release).toHaveBeenCalledTimes(1);
    actors.onEvents([{ ...event, stage: "cancel" } as SimEvent], world());
    expect(model.cancel).toHaveBeenCalledTimes(1);
    actors.dispose(); expect(model.dispose).toHaveBeenCalledTimes(1);
    let finish!: (m: BossModel) => void;
    const late = createActors(renderer(), { loadBoss: () => new Promise((done) => { finish = done; }) });
    late.frame(world(), frame); late.dispose(); finish(model); await Promise.resolve();
    expect(model.dispose).toHaveBeenCalledTimes(2);
  });
});

describe("boss URL override", () => {
  it("accepts exactly the six models with an explicit flag, without changing seed or sim options", () => {
    for (const boss of Object.keys(BOSS_ASSETS)) {
      for (const dev of [true, false]) expect(optionsFromUrl("?boss=" + boss + "&seed=42", dev)).toMatchObject({ boss, seed: 42 });
    }
    for (const search of ["", "?boss=", "?boss=toString", "?boss=TAOTIE", "?boss=wolf", "?bossOnly=1"]) expect(optionsFromUrl(search, false).boss).toBeUndefined();
  });
});
