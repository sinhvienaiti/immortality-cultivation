import { waitForReady } from "../limits";
/** The four-slot picker through the real app, router and match runner; WebGL and unrelated panels are stand-ins. */
import { queryObjects } from "node:v8";
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LoopHooks } from "../../src/app/loop";
import { createPageSession, optionsFromUrl, startApp, type AppOptions, type IcHandle } from "../../src/app/app";
import type { LoadoutV1 } from "../../src/app/skill-loadout";
import type { SkillSet } from "../../src/content/types";

const LOADOUT_KEY = /loadout$/;
const FOUR: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem"];
const harness = vi.hoisted(() => ({
  live: true,
  ultraLowered: false,
  flush: vi.fn(),
  journey: () => undefined as string | undefined,
  onMenu: () => {},
  onAgain: () => {},
  MatchMarker: class {},
  hooks: null as LoopHooks | null,
  paused: [] as boolean[],
  warmups: 0,
  /** Set: `beginSceneWarmup` hands out warms that finish when this resolves. */
  warm: null as null | (() => Promise<void>),
  preload: null as unknown as ReturnType<typeof vi.fn>,
  release: null as unknown as ReturnType<typeof vi.fn>,
  /** Releases and warm-ups as they were asked for. */
  order: [] as string[],
  notices: [] as string[],
  camera: null as null | { updateMatrixWorld(): void },
  updateCamera: () => {},
  frameCamera: undefined as undefined | ((camera: unknown) => void),
  ui: () => ({ onEvents() {}, frame() {}, dispose() {}, isOpen: false, clear() {}, close() {}, open() {} }),
}));
vi.mock("../../src/app/skill-loadout", async (original) => {
  const real = await original<typeof import("../../src/app/skill-loadout")>();
  return { ...real, get FOUR_SKILLS_LIVE() { return harness.live; } };
});
vi.mock("../../src/app/loop", () => ({
  createLoop: (hooks: LoopHooks) => {
    harness.hooks = hooks;
    return { start() {}, stop() {}, setPaused: (on: boolean) => { harness.paused.push(on); }, get paused() { return harness.paused.at(-1) ?? false; }, steps: 0 };
  },
}));
vi.mock("../../src/view/prewarm", () => ({
  beginSceneWarmup: () => { if (harness.warm === null) return null; harness.warmups += 1; harness.order.push("warm"); return harness.warm; },
}));
vi.mock("../../src/view/boss-warmup", () => ({ bossWarmup: () => ({ urgent: false, promote: async () => {}, schedule() {}, cancel() {} }) }));
vi.mock("../../src/view/renderer", async (original) => ({
  ...await original<typeof import("../../src/view/renderer")>(),
  createRenderer: (_host: unknown, quality: string) => ({
    quality, stage: { renderer: {} }, get ultraLowered() { return harness.ultraLowered; },
    resetMatchResolution() { harness.ultraLowered = false; },
    info: () => ({ gpu: "test" }), setViewInsets() {}, layers: { actors: {} }, camera: harness.camera, project() {}, updateCamera: () => harness.updateCamera(), canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) }, render() {}, dispose() {} }),
}));
vi.mock("../../src/view/stage", () => ({
  createGreyBoxView: () => ({
    clear() {}, actors: { clearFx() {}, setBossModel() {}, locate() {} }, stage: { highlightSlot() {} },
    fx: { playingOut: false, preload: harness.preload, releaseUnused: () => { harness.order.push("release"); return harness.release(); }, ...(harness.frameCamera ? { frameCamera: harness.frameCamera } : {}) },
    presenters: [], dispose() {},
  }),
}));
vi.mock("../../src/ui/skin", async (original) => ({ ...await original<typeof import("../../src/ui/skin")>(), applySkin() {} }));
vi.mock("../../src/app/learning", () => ({
  loadDeckSource: vi.fn(async () => ({ records: [], gloss: new Map(), dueCount: 0, fallback: true })),
  createLearning: () => ({ flush: harness.flush, onEvents() {}, dispose() {}, wordBook: () => [], matchWords: () => [] }),
}));
// Only a talisman match loads these two.
vi.mock("../../src/app/trial-sources", () => ({ loadTrialSources: async () => ({ vocab: { entries: [], lookup: {}, partsOfSpeech: {} }, passages: [], versions: { vocabulary: 1, typingTexts: null } }) }));
vi.mock("../../src/ui/realm-of-insight", () => ({ loadRealmAssets: async () => ({}), createRealmOfInsight: () => ({ ...harness.ui(), reset() {} }) }));
vi.mock("../../src/ui/ime-banner", () => ({ createImeBanner: () => ({ dispose() {} }) }));
vi.mock("../../src/app/quick", () => ({ createQuickSettings: () => ({ blocking: false, panel: null, destroy() {} }) }));
vi.mock("../../src/ui/ban-quyet", () => ({ createBanQuyet: () => harness.ui() }));
vi.mock("../../src/ui/hud", async original => ({ ...await original<typeof import("../../src/ui/hud")>(), createHud: () => ({ ...harness.ui(), notify: (text: string) => { harness.notices.push(text); } }) }));
vi.mock("../../src/ui/foe-badges", () => ({ createFoeBadges: () => harness.ui() }));
vi.mock("../../src/ui/review-card", () => ({ createReviewCard: () => harness.ui() }));
vi.mock("../../src/ui/results", () => ({ starsFor: () => 3, createResults: (_host: HTMLElement, options: { onMenu(): void; onAgain(): void; journey(): string | undefined }) => {
  harness.journey = options.journey;
  harness.onAgain = options.onAgain;
  harness.onMenu = options.onMenu;
  return { ...harness.ui(), marker: new harness.MatchMarker(), show() {}, hide() {} };
} }));
vi.mock("../../src/audio/hooks", async importOriginal => ({ ...await importOriginal<typeof import("../../src/audio/hooks")>(), createUiAudio: () => ({ mixer: {}, playUi() {}, preview() {}, setLevels() {}, setKeySounds() {}, pause() {}, resume() {}, dispose() {} }), createSoundHooks: () => ({ ...harness.ui(), playUi() {}, setLevels() {} }) }));

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const closers: (() => void)[] = [];
beforeEach(() => {
  Object.assign(harness, { live: true, hooks: null, paused: [], warmups: 0, order: [], warm: null, notices: [], camera: null, updateCamera: () => {}, frameCamera: undefined, preload: vi.fn(async () => {}), release: vi.fn() });
  vi.stubGlobal("Image", class { src = ""; });
});
afterEach(() => { closers.splice(0).forEach((close) => close()); vi.unstubAllGlobals(); });

async function boot(options: AppOptions = {}, stored?: LoadoutV1) {
  const { window } = new JSDOM('<div id="ic-canvas"></div><div id="ic-overlay"></div><div id="ic-quyet"></div>', { url: "https://example.test/?wpm=35", pretendToBeVisual: true });
  window.focus = () => {};
  window.document.hasFocus = () => true;
  window.HTMLCanvasElement.prototype.getContext = () => null;
  vi.stubGlobal("localStorage", window.localStorage);
  vi.stubGlobal("window", window);
  const writes = (): LoadoutV1[] => Object.keys(window.localStorage).filter((key) => LOADOUT_KEY.test(key)).map((key) => {
    const value = JSON.parse(window.localStorage.getItem(key)!) as { data?: LoadoutV1 } & LoadoutV1;
    return value.data ?? value;
  });
  // These profiles have met every skill: nothing enters by itself (tests/app/skill-loadout.test.ts covers that).
  if (stored || !options.four) { const { saveKey } = await import("../../src/app/storage"), { defaultLoadout } = await import("../../src/app/skill-loadout"), { SKILL_REGISTRY } = await import("../../src/content/data/skill-registry");
    saveKey("loadout", { ...(stored ?? defaultLoadout()), seen: SKILL_REGISTRY.map((entry) => entry.id) }); }
  const app = startApp(window.document, { seed: 7, quality: "low", debug: true, ...options });
  closers.push(() => { app.dispose(); window.close(); });
  const handle = window.__ic as IcHandle;
  // The first boot also transforms lazy modules on a cold worker.
  await waitForReady(() => expect(handle.world()).not.toBeNull());
  const node = <T extends HTMLElement = HTMLElement>(selector: string): T => window.document.querySelector(selector) as T;
  let now = 100;
  const frame = (): void => harness.hooks!.frame({ dt: 0.016, worldDt: 0.016, alpha: 0, now: (now += 16) });
  const press = (code: string, key = code): void => {
    (window.document.activeElement ?? window.document.body).dispatchEvent(new window.KeyboardEvent("keydown", { code, key, bubbles: true, cancelable: true }));
  };
  const skills = () => handle.world()!.seats[0]!.loadout.skills;
  const body = () => handle.replay()!.body.map((entry) => ("command" in entry ? entry.command : null));
  frame();
  return { window, app, handle, node, frame, press, skills, body, writes,
    trigger: () => node<HTMLButtonElement>(".ic-change-skill"), panel: () => node(".ic-loadout"),
    slot: (n: number) => node<HTMLButtonElement>('[data-pick-slot="' + n + '"]'), skill: (id: string) => node<HTMLButtonElement>('[data-pick-skill="' + id + '"]') };
}

it("routes forecast clicks through Enter, respecting the open picker and the current phase", async () => {
  const f = await boot({ mode: "heart", preset: "relax", four: FOUR });
  const button = f.node<HTMLButtonElement>(".ic-wave__enter");
  const w = f.handle.world()!;
  expect(button.hidden).toBe(false);
  f.trigger().click();
  expect(f.panel().hidden).toBe(false);
  button.click();
  expect(w.phase).toBe("prep");
  // An outside click closes the picker in the document capture phase.
  expect(f.panel().hidden).toBe(true);
  f.frame();
  button.click();
  button.click(); // a second click before the next frame sees the warning
  expect(w.phase).toBe("warning");
  expect(f.body()).toEqual([{ type: "start" }]);
  w.waves.index = 1;
  w.phase = "break";
  f.frame();
  expect(button.textContent).toContain("Continue");
  button.click();
  expect(w.phase).toBe("warning");
  expect(f.body().at(-1)).toEqual({ type: "continue" });
});

it("announces the Ultra fallback once per match and waits ten more seconds to suggest High", async () => {
  const f = await boot({ quality: "ultra", four: FOUR });
  f.handle.world()!.phase = "wave";
  const message = "Resolution lowered to keep the game smooth";
  const hints = () => harness.notices.filter(text => text.includes("try High"));
  const slowFrame = (i: number) => harness.hooks!.frame({
    dt: .02, worldDt: .02, alpha: 0, now: 200 + 20 * i + (i % 10 === 0 ? 12 : 0),
  });
  for (let i = 0; i < 510; i++) slowFrame(i);
  expect(hints()).toHaveLength(0);
  harness.ultraLowered = true;
  for (let i = 510; i < 1010; i++) slowFrame(i);
  expect(harness.notices.filter(text => text === message)).toHaveLength(1);
  expect(hints()).toHaveLength(0);
  slowFrame(1010);
  expect(hints()).toHaveLength(1);
  harness.notices.length = 0;
  f.handle.restart();
  f.frame();
  expect(harness.ultraLowered).toBe(false);
  expect(hints()).toHaveLength(0);
  harness.ultraLowered = true;
  f.frame();
  expect(harness.notices.filter(text => text === message)).toHaveLength(1);
});

it("keeps only learning and labels results for the Classic soul trial", async () => {
  const pace = await import("../../src/app/typing-pace");
  const saves = await import("../../src/app/save");
  const book = await import("../../src/app/garden-book");
  const rewards = await import("../../src/app/reward-battle");
  const mastery = await import("../../src/app/mastery");
  const open = vi.spyOn(rewards, "openBattle");
  const effort = mastery.trackEffort(0);
  const grant = vi.spyOn(effort, "finish");
  const track = vi.spyOn(mastery, "trackEffort").mockReturnValueOnce(effort);
  const page = createPageSession();
  const record = vi.spyOn(page.streak, "record");
  const finish = vi.spyOn(pace, "finishMatch");
  const update = vi.spyOn(pace, "paceUpdateAfterWave1");
  const save = vi.spyOn(saves, "saveFinishedMatch");
  const words = vi.spyOn(saves, "saveNewWords");
  const remember = vi.spyOn(book, "rememberBook");
  try {
    const f = await boot({ page, mode: "survival", souls: 1, auto: "kiem-hoan", debug: false, four: FOUR,
      pace: { profile: pace.profileAt(35), unknown: true } });
    const w = f.handle.world()!;
    expect(w.header.souls).toBe(1);
    expect(w.header.evenHits).toBe(1);
    expect(w.header.loadout.auto).toBe("kiem-hoan");
    harness.flush.mockClear();
    w.events.push({ type: "wave-end", tick: w.tick, wave: 1 });
    w.phase = "victory";
    w.events.push({ type: "victory", tick: w.tick, stars: 3 });
    f.frame();
    expect(harness.flush).toHaveBeenCalled();
    expect(words).toHaveBeenCalled();
    expect(remember).toHaveBeenCalled();
    for (const fn of [record, update, finish, save, open, grant]) expect.soft(fn).not.toHaveBeenCalled();
    expect(harness.journey()).toBe("Trial match");
  } finally {
    for (const fn of [record, update, finish, save, words, remember, open, grant, track]) fn.mockRestore();
  }
});

describe("Bluestone results in the app", () => {
  it("keeps all four choices through a retry, the next five victories and a final replay", async () => {
    // jsdom has neither Web Locks nor IndexedDB. Give this one tab the save lock.
    vi.stubGlobal("navigator", { locks: { request: async (_: string, write: () => unknown) => write() } });
    const { loadKey } = await import("../../src/app/storage");
    const f = await boot({ mode: "chapter-1", battle: 6, four: FOUR, debug: false });
    expect(f.handle.world()!.header.devTools).toBeUndefined();
    function finish(outcome: "victory" | "defeat") {
      const w = f.handle.world()!;
      w.phase = outcome;
      w.events.push(outcome === "victory" ? { type: outcome, tick: w.tick, stars: 3 } :
        { type: outcome, tick: w.tick, wave: 1 });
      f.frame();
      harness.onAgain();
      f.frame();
    }
    expect(f.handle.world()!.stage.battle).toBe(1);
    finish("defeat");
    for (let n = 1; n <= 6; n++) {
      expect(f.handle.world()!.stage.battle).toBe(n);
      expect(f.skills()).toEqual(FOUR);
      finish("victory");
      await waitForReady(() => expect(loadKey("save").value.unlocks).toHaveLength(n));
    }
    expect(f.handle.world()!.stage.battle).toBe(6);
    expect(loadKey("save").value.unlocks).toEqual([1, 2, 3, 4, 5, 6].map(n => "bluestone-pass-" + n));
  });
});

it.each([true, false])("passes carry from URL to the running match and replay (enabled=%s)", async enabled => {
  const { handle } = await boot(optionsFromUrl(enabled ? "?carry=1" : "", true));
  expect(handle.world()!.words.carry?.length).toBe(enabled ? 1 : undefined);
  expect(handle.replay()!.header.carry).toBe(enabled ? 1 : undefined);
});

describe("short sessions in the app", () => {
  it("starts the chosen room on the final fork letter with one changed slot and a fresh world", async () => {
    const learning = await import("../../src/app/learning");
    const real = await vi.importActual<typeof learning>("../../src/app/learning");
    vi.mocked(learning.loadDeckSource).mockResolvedValueOnce(await real.loadDeckSource(2, { loadEntries: async () => [] }));
    const f = await boot({ mode: "hidden-paths", four: FOUR });
    const paths = f.app.paths!;
    const first = f.handle.world()!;
    const a = first.header.activity!;
    if (a.id !== "hidden-paths") throw new Error();
    const { summarizeMatch } = await import("../../src/app/progress");
    const { selectMode } = await import("../../src/content/data/stage-m0a");
    const summary = summarizeMatch(first, selectMode(a.id), 0, "victory", 0, new Set(), a.runId + ":1", 1);
    paths.finish(a, summary, Array.from({ length: 3 }, () => ({ total: 0, good: 0, slots: [] })), []);
    const set: SkillSet = ["lac-kiem-tran", FOUR[1], FOUR[2], FOUR[3]];
    expect(paths.prepareSkills(set)).toBe(true);
    expect(paths.prepareSkills([set[0], "nhat-tuyen-xuyen-van", set[2], set[3]])).toBe(false);
    f.press("KeyR", "r");
    expect(paths.buffer).toBe("");
    expect(f.handle.world()).toBe(first);
    harness.onAgain(); // Continue clears the battle before the fork accepts letters.
    expect(f.handle.world()).toBeNull();
    expect(f.node(".path-study").textContent).toContain("Grove");
    for (const key of "ris") f.press("Key" + key.toUpperCase(), key);
    expect(paths.buffer).toBe("ris");
    f.press("KeyK", "k");
    expect(f.handle.world()).not.toBe(first);
    expect(f.handle.world()!.header).toMatchObject({ seed: 28, activity: { room: 2, seals: 1 }, loadout: { skills: set } });
    expect(f.body()).toEqual([{ type: "start" }]);
    expect(f.writes()).toEqual([]);
  });

  it.each(["twin-tide", "daily-trial", "king-hunt", "hidden-paths"] as const)("starts %s from the fallback deck and retries without changing the kit", async mode => {
    const learning = await import("../../src/app/learning");
    const real = await vi.importActual<typeof learning>("../../src/app/learning");
    const fallback = await real.loadDeckSource(2, { loadEntries: async () => [] });
    if (mode === "twin-tide") {
      vi.mocked(learning.loadDeckSource).mockResolvedValueOnce({ ...fallback, fallback: false, records: fallback.records.slice(0, 1) });
    }
    vi.mocked(learning.loadDeckSource).mockResolvedValueOnce(fallback);
    const f = await boot({ mode, threshold: 75, four: FOUR });
    const first = f.handle.replay()!.header;
    expect(first.activity).toMatchObject({ id: mode, attempt: 1 });
    expect(first.newWordAllowance).toBe(0);
    expect(first.deck).toHaveLength(40);
    expect(f.handle.world()!.phase).toBe("warning");
    expect(f.body()).toContainEqual({ type: "start" });
    if (mode === "daily-trial") expect(first.activity).toMatchObject({ threshold: 75, day: first.seed });
    else expect(first.seed).toBe(mode === "king-hunt" ? 107 : mode === "hidden-paths" ? 17 : 7);
    f.handle.restart();
    f.frame();
    expect(f.handle.replay()!.header).toMatchObject({ seed: first.seed, activity: { id: mode, attempt: 2 } });
    expect(f.skills()).toEqual(FOUR);
    expect(f.writes()).toEqual([]);
  });
});

describe("four-slot picker in the app", () => {
  it("releases the last match while the pace card is open, before another frame", async () => {
    harness.MatchMarker = class {};
    const { handle } = await boot();
    expect(queryObjects(harness.MatchMarker)).toBe(1);
    harness.onMenu();
    expect(handle.state().paceCard).toBe(true);
    await new Promise<void>(done => setImmediate(done));
    expect(queryObjects(harness.MatchMarker)).toBe(0);
  });

  it("pauses the loop on Escape before the next simulation step", async () => {
    const f = await boot();
    f.handle.send({ type: "start" });
    harness.hooks!.step(); f.frame();
    expect(harness.paused.at(-1)).toBe(false);
    f.press("Escape");
    expect(f.node(".ic-menu-veil:not([hidden])")).not.toBeNull();
    expect(harness.paused.at(-1)).toBe(true);
  });

  it("takes two picks in a row, logs both, and the replay plays them back", async () => {
    const f = await boot();
    expect(f.skills()).toEqual(FOUR);
    expect(f.node(".ic-slot4-choice")).toBeNull();
    f.trigger().click();
    f.slot(2).click(); f.skill("lac-kiem-tran").click(); f.frame();
    f.slot(4).click(); f.skill("nhat-tuyen-xuyen-van").click(); f.frame();
    const want = ["lac-kiem-tran", "hoi-kiem-ho-than", "nhat-tuyen-xuyen-van", "van-kiem"];
    expect(f.skills()).toEqual(want);
    expect(f.body()).toMatchObject([{ type: "loadout", skills: ["lac-kiem-tran", "hoi-kiem-ho-than", "frost-lance", "van-kiem"] }, { type: "loadout", skills: want }]);
    expect(f.handle.replay()!.header.loadout.skills).toEqual(FOUR);
    expect(f.writes().some((save) => save.slots.map((slot) => slot.id).join() === want.join())).toBe(true);
    f.press("Escape"); f.frame();
    expect(f.handle.send({ type: "start" })).toBe(true);
    for (let i = 0; i < 120; i += 1) harness.hooks!.step();
    expect(f.handle.replayCheck()!.same).toBe(true);
    // The next match opens with the saved four.
    f.handle.restart(); f.frame();
    expect(f.skills()).toEqual(want);
  });

  it("warms the scene once, after the panel closed, however many picks; picks during a warm still count", async () => {
    let finish: () => void = () => {};
    harness.warm = () => new Promise((resolve) => { finish = resolve; });
    const f = await boot();
    const settle = async (): Promise<void> => { await waitForReady(() => { finish(); f.frame(); expect(f.handle.ready).toBe(true); }); };
    await settle();
    harness.order.length = 0;
    const booted = harness.warmups, loads = harness.preload.mock.calls.length;
    f.trigger().click();
    f.slot(2).click(); f.skill("lac-kiem-tran").click(); f.frame();
    f.slot(5).click(); f.skill("thien-ha-kiem-vu").click(); f.frame();
    expect(f.skills()).toEqual(["lac-kiem-tran", "hoi-kiem-ho-than", "frost-lance", "thien-ha-kiem-vu"]);
    expect(harness.preload.mock.calls.length).toBe(loads);
    expect(harness.warmups).toBe(booted);
    expect(harness.release).not.toHaveBeenCalled();
    f.press("Escape"); f.frame(); f.frame();
    expect(harness.preload.mock.calls.length).toBe(loads + 1);
    expect(harness.warmups).toBe(booted + 1);
    // What the player took out leaves before the scene is warmed, never after it: the fight draws the scene that was warmed.
    expect(harness.order).toEqual(["release", "warm"]);
    expect(f.handle.ready).toBe(false);
    // Open again while it still compiles: the pick is taken, and warmed later.
    f.trigger().click(); f.slot(2).click(); f.skill("nhat-tuyen-xuyen-van").click(); f.frame();
    expect(f.skills()![0]).toBe("nhat-tuyen-xuyen-van");
    f.press("Escape"); f.frame();
    expect(harness.warmups).toBe(booted + 1);
    await settle();
    f.frame();
    await settle();
    expect(harness.warmups).toBe(booted + 2);
    expect(harness.order).toEqual(["release", "warm", "release", "warm"]);
    f.handle.send({ type: "start" }); harness.hooks!.step(); f.frame(); f.frame();
    expect(harness.release).toHaveBeenCalledTimes(2);
    expect(harness.warmups).toBe(booted + 2);
  });

  it("asks again each frame until a view that was still on screen is gone", async () => {
    harness.release = vi.fn(() => false);
    const f = await boot();
    f.trigger().click(); f.slot(4).click(); f.skill("lac-kiem-tran").click(); f.press("Escape");
    f.frame(); f.frame(); f.frame();
    expect(harness.release).toHaveBeenCalledTimes(3);
    harness.release.mockReturnValue(true); f.frame(); f.frame(); f.frame();
    expect(harness.release).toHaveBeenCalledTimes(4);
  });

  it("warms once, after the release, when prep ends with the picker still open", async () => {
    let finish: () => void = () => {};
    harness.warm = () => new Promise((resolve) => { finish = resolve; });
    const f = await boot();
    await waitForReady(() => { finish(); f.frame(); expect(f.handle.ready).toBe(true); });
    harness.order.length = 0; const booted = harness.warmups;
    f.trigger().click(); f.slot(4).click(); f.skill("lac-kiem-tran").click(); f.frame();
    expect(harness.order).toEqual([]);
    f.handle.world()!.phase = "warning"; f.frame();
    expect(harness.order).toEqual(["release", "warm"]); expect(harness.warmups).toBe(booted + 1);
    expect(f.handle.ready).toBe(false);
  });


  it("stops the loop while open and holds Enter, item keys, letters and the shop key back", async () => {
    const f = await boot();
    f.frame();
    expect(harness.paused.at(-1)).toBe(false);
    f.trigger().focus(); f.press("Enter");
    expect(f.panel().hidden).toBe(false);
    expect(harness.paused.at(-1)).toBe(true);
    f.frame();
    expect(harness.paused.at(-1)).toBe(true);
    for (const [code, key] of [["Digit1", "1"], ["Digit2", "2"], ["Digit3", "3"], ["KeyA", "a"], ["Backquote", "`"]] as const) f.press(code, key);
    expect(f.body()).toEqual([]);
    expect(f.handle.action("item-1")).toBe(true);
    expect(f.body()).toEqual([]);
    // Enter chooses the slot, then the skill; it never starts the match.
    f.press("Enter"); f.press("Enter"); f.frame();
    expect(f.skills()).toEqual(["ngu-kiem-giang", ...FOUR.slice(1)]);
    f.window.document.activeElement.blur(); f.press("Enter"); f.frame();
    expect(f.handle.world()!.phase).toBe("prep");
    f.press("Tab");
    expect(f.panel().contains(f.window.document.activeElement)).toBe(true);
    f.press("Escape"); f.frame();
    expect(f.panel().hidden).toBe(true);
    expect(f.node(".ic-menu-veil:not([hidden])")).toBeNull();
    expect(harness.paused.at(-1)).toBe(false);
    f.window.document.activeElement.blur(); f.press("Enter");
    expect(f.handle.world()!.phase).not.toBe("prep");
  });

  it("changes places and saves only what the sim holds", async () => {
    const f = await boot();
    f.trigger().click(); f.slot(2).click(); f.skill("van-kiem").click();
    expect(f.skills()).toEqual(["van-kiem", "hoi-kiem-ho-than", "frost-lance", "nguyet-nhan-lien-hoan"]);
    const saved = JSON.stringify(f.writes());
    // The sim refuses from here on: the panel is still open, the phase is not prep any more.
    f.handle.world()!.phase = "warning";
    f.slot(3).click(); f.skill("lac-kiem-tran").click();
    expect(f.skills()).toEqual(["van-kiem", "hoi-kiem-ho-than", "frost-lance", "nguyet-nhan-lien-hoan"]);
    expect(JSON.stringify(f.writes())).toBe(saved);
  });

  it("tells about a skill that entered by itself until the picker closed", async () => {
    const { defaultLoadout } = await import("../../src/app/skill-loadout");
    const f = await boot({}, { ...defaultLoadout(), unviewed: ["van-kiem"] });
    f.frame();
    expect(harness.notices).toContain("New skill: Myriad Swords, now in slot 5");
    f.trigger().click(); f.frame();
    expect(f.writes()[0]!.unviewed).toEqual(["van-kiem"]);
    f.press("Escape"); f.frame();
    expect(f.writes().some((save) => save.unviewed.length === 0)).toBe(true);
    expect(f.node(".ic-change-skill .ic-loadout__new").hidden).toBe(true);
  });

  it("?four= plays and picks without touching the saved choice, also after a restart", async () => {
    harness.live = false;
    const f = await boot({ four: ["frost-lance", "hoi-kiem-ho-than", "lac-kiem-tran", "van-kiem"] });
    expect(f.skills()).toEqual(["frost-lance", "hoi-kiem-ho-than", "lac-kiem-tran", "van-kiem"]);
    f.trigger().click(); f.slot(2).click(); f.skill("nguyet-nhan-lien-hoan").click(); f.press("Escape"); f.frame();
    expect(f.writes()).toEqual([]);
    f.handle.restart(); f.frame();
    expect(f.skills()![0]).toBe("nguyet-nhan-lien-hoan");
  });

  it("shows in survival too; matches without four slots keep the old slot-4 panel", async () => {
    const f = await boot({ mode: "survival" });
    expect(f.node(".ic-loadout")).not.toBeNull();
    harness.live = false;
    const g = await boot();
    expect(g.skills()).toBeUndefined();
    expect(g.node(".ic-loadout")).toBeNull();
    expect(g.node(".ic-slot4-choice")).not.toBeNull();
  });

  it("asks the sim for the slow lotus rain in every four-slot match, never in a talisman one", async () => {
    for (const mode of [undefined, "survival"] as const) {
      const f = await boot(mode ? { mode } : {});
      expect(f.handle.world()!.header.iceRain).toBe("lotus");
      expect(f.handle.replay()!.header.iceRain).toBe("lotus");
    }
    const old = await boot({ mode: "survival", skillMode: "talisman" });
    expect(old.handle.world()!.header.skillMode).toBe("talisman");
    expect(old.handle.world()!.header).not.toHaveProperty("iceRain");
  });

  it("lets a skill lower the camera; a mouse that has not moved keeps aiming where it did", async () => {
    const { PerspectiveCamera } = await import("three");
    const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 500);
    const pose = (y: number, z: number): void => { camera.position.set(0, y, z); camera.lookAt(0, 0, -8); camera.updateMatrixWorld(); };
    let low = false;
    harness.camera = camera;
    harness.updateCamera = () => pose(30, 24);
    harness.frameCamera = () => { if (low) pose(6, 14); };
    const f = await boot();
    f.handle.send({ type: "start" });
    for (let i = 0; i < 2400 && f.handle.world()!.phase !== "wave"; i += 1) harness.hooks!.step();
    const mouse = (x: number, y: number): void => { f.node("#ic-canvas").dispatchEvent(new f.window.MouseEvent("mousemove", { clientX: x, clientY: y })); };
    const aim = (): { x: number; z: number } => {
      f.frame(); f.press("KeyZ", "z");
      const last = f.body().at(-1) as { type: string; aim: { x: number; z: number } | null };
      expect(last.type).toBe("key");
      return last.aim!;
    };
    mouse(700, 420);
    const before = aim();
    expect(before).not.toBeNull();
    low = true;
    expect(aim()).toEqual(before);
    expect(camera.position.y).toBe(6);
    mouse(701, 420);
    expect(Math.hypot(aim().x - before.x, aim().z - before.z)).toBeGreaterThan(1000);
    low = false; mouse(700, 420);
    expect(aim()).toEqual(before);
  });
});

it("retains practice, defeat streak and rest time when a new app uses the same page", async () => {
  const { createPageSession } = await import("../../src/app/app");
  const rewards = await import("../../src/app/reward-battle");
  const mastery = await import("../../src/app/mastery");
  const open = vi.spyOn(rewards, "openBattle");
  const effort = mastery.trackEffort(0);
  const grant = vi.spyOn(effort, "finish");
  const track = vi.spyOn(mastery, "trackEffort").mockReturnValueOnce(effort);
  const page = createPageSession();
  page.mistakes.set("cold", 1);
  page.restReminder.add(30 * 60_000);
  const first = await boot({page});
  const world = first.handle.world()!;
  page.streak.record(world.stage.id, "defeat");
  world.phase = "defeat";
  world.events.push({type:"defeat",tick:world.tick,wave:1});
  first.frame();
  first.app.dispose();
  await boot({page});
  expect(page.streak.suggest(world.stage.id,"balanced")).toBe("relax");
  expect(page.mistakes.has("cold")).toBe(true);
  expect(page.restReminder.playedMs).toBeGreaterThanOrEqual(30 * 60_000);
});
