import * as T from "three";
import { expect, it, vi } from "vitest";
import { createFx, type FxDeps } from "../../src/view/fx";
import { gameImages } from "../../src/view/game-assets";
import { linkBehind } from "../../src/view/prewarm";
import { createSkillStage } from "../../src/view/skill-stage";
import { SKILL_VIEWS } from "../../src/view/skills/skill-views";
import { makeWorld } from "../sim/combat-fixture";
import { arena, fixtures } from "./lifecycle/exit";
import { openSkill } from "./lifecycle/open-skill";
import { openFilms } from "./lifecycle/films";

fixtures();

it("does not wait for an unsignalled fence on abort", async () => {
  const f = arena(), abort = new AbortController(), del = vi.fn();
  let polls = 0;
  const context = { fenceSync: () => ({}), flush() { abort.abort(); }, deleteSync: del, isContextLost: () => false,
    SIGNALED: 1, getSyncParameter: () => Number(++polls >= 4) };
  Object.assign(f.gl, { getContext: () => context });
  vi.stubGlobal("requestAnimationFrame", (done: FrameRequestCallback) => setTimeout(() => done(performance.now()), 0));
  try {
    await linkBehind(f.renderer, new T.Group(), abort.signal);
    expect(polls).toBe(0);
    expect(del).toHaveBeenCalledOnce();
  } finally { Reflect.deleteProperty(globalThis, "requestAnimationFrame"); f.dispose(); }
});

it("does not propagate a retired skill rejection to the next loadout", async () => {
  const f = arena();
  f.stage.dispose();
  const part = () => ({ dispose() {}, clear() {}, show() {} });
  const fx = createFx(f.renderer, { deps: { hitFx: part, damageNumbers: part, inkSmoke: part, swords: part } as unknown as FxDeps });
  const { world } = makeWorld({ mode: "survival" });
  const pick = world.seats[0]!, initial = pick.loadout;
  const row = SKILL_VIEWS["thien-thach"];
  let fail!: () => void;
  const promise = new Promise<void>((_, reject) => { fail = () => reject(Error("retired")); });
  const spy = vi.spyOn(row, "create").mockImplementationOnce(h => ({ ...SKILL_VIEWS["luu-quang-bo"].create(h), ready: promise }));
  try {
    pick.loadout = { ...initial, skills: ["thien-thach", "lac-kiem-tran", "luu-quang-bo", "hoi-kiem-ho-than"] };
    const job = fx.preload!(world);
    expect(spy).toHaveBeenCalledOnce();
    pick.loadout = initial;
    fx.releaseUnused!(world);
    expect(fx.skillFx?.("thien-thach")).toBeNull();
    fail();
    await expect(job).resolves.toBeUndefined();
  } finally { spy.mockRestore(); fx.dispose(); f.dispose(); }
});

it("clears Tempest Palms before its brush arrives", async () => {
  const f = arena(), image = gameImages.loadAsync;
  let resume!: () => void, started!: () => void;
  const wait = new Promise<void>(r => { resume = r; });
  const seen = new Promise<void>(r => { started = r; });
  const spy = vi.spyOn(gameImages, "loadAsync").mockImplementation(async url => {
    if (url.endsWith("/palms/cracked-brush-burst-mask.png")) { started(); await wait; }
    return image(url);
  });
  const view = openSkill(f, "van-phong-van");
  try {
    await seen;
    expect(() => view.fx.clear(false)).not.toThrow();
  } finally { resume(); await view.ready; spy.mockRestore(); view.close(); f.dispose(); }
});

it("disposes all film passes once when the stage lacks a composer", async () => {
  const f = arena();
  f.stage.dispose();
  Object.assign(f.renderer.stage, { composer: undefined });
  const stage = createSkillStage(f.renderer), mounted = vi.spyOn(stage, "mount");
  const view = openFilms(f);
  try {
    await view.ready;
    const calls = mounted.mock.calls.map(([pass]) => vi.spyOn(pass, "dispose"));
    stage.dispose();
    view.close();
    expect(calls).toHaveLength(3);
    for (const call of calls) expect(call).toHaveBeenCalledOnce();
  } finally { stage.dispose(); f.dispose(); }
});
