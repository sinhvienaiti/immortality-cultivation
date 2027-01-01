import { backstage } from "../../src/view/backstage";
import { DataTexture, RedFormat, type WebGLRenderer } from "three";
import { recoverable, releasePicture } from "../../src/view/texture-budget";
import { waitForReady } from "../limits";
/** The four-slot picker through the real app, router and match runner; WebGL and unrelated panels are stand-ins. */
import { queryObjects } from "node:v8";
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WordBank } from "../../src/audio/word-bank";
import { WordVoice } from "../../src/audio/word-voice";
import { WordEvents } from "../../src/audio/word-events";
import type { LoopHooks } from "../../src/app/loop";
import { createPageSession, optionsFromUrl, startApp, type AppOptions, type IcHandle } from "../../src/app/app";
import type { LoadoutV1 } from "../../src/app/skill-loadout";
import type { SkillSet } from "../../src/content/types";

const LOADOUT_KEY = /loadout$/;
const FOUR: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem"];
const harness = vi.hoisted(() => ({
  renderHost: {} as Partial<WebGLRenderer>,
  renderBattle: vi.fn(),
  playUi: vi.fn(),
  uiSound: vi.fn(),
  reviewAudio: undefined as undefined | (() => { voice: WordVoice; words: WordEvents }),
  realSettings: false,
  live: true,
  ultraLowered: false,
  flush: vi.fn(),
  recordReview: vi.fn(),
  questions: vi.fn(() => [] as import("../../src/app/learning").ReviewQuestion[]),
  journey: () => undefined as string | undefined,
  suggestLower: () => null as string | null,
  onMenu: () => {},
  onAgain: () => {},
  MatchMarker: class {},
  hooks: null as LoopHooks | null,
  paused: [] as boolean[],
  warmups: 0,
  lifetime: vi.fn(),
  skillsAudio: vi.fn(),
  bossAudio: vi.fn(),
  bossImage: vi.fn(),
  bossWarm: vi.fn(async () => {}),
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
  beginSceneWarmup: (_view: unknown, boss: boolean, _progress: unknown, signal: AbortSignal) => { if (harness.warm === null) return null; if (boss) return harness.bossWarm; harness.lifetime(signal); harness.warmups += 1; harness.order.push("warm"); return harness.warm; },
}));
vi.mock("../../src/view/renderer", async (original) => ({
  ...await original<typeof import("../../src/view/renderer")>(),
  createRenderer: (_host: unknown, quality: string) => ({
    quality, stage: { renderer: harness.renderHost }, get ultraLowered() { return harness.ultraLowered; },
    resetMatchResolution() { harness.ultraLowered = false; },
    info: () => ({ gpu: "test" }), setViewInsets() {}, layers: { actors: {} }, camera: harness.camera, project() {}, updateCamera: () => harness.updateCamera(), canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) }, render: harness.renderBattle, dispose() {} }),
}));
vi.mock("../../src/view/stage", () => ({
  createGreyBoxView: () => ({
    clear() {}, actors: { preloadBoss: harness.bossImage, clearFx() {}, setBossModel() {}, locate() {} }, stage: { highlightSlot() {} },
    fx: { swords: { live: 0, capacity: 0 }, playingOut: false, preload: harness.preload, releaseUnused: () => { harness.order.push("release"); return harness.release(); }, ...(harness.frameCamera ? { frameCamera: harness.frameCamera } : {}) },
    presenters: [], dispose() {},
  }),
}));
vi.mock("../../src/ui/skin", async (original) => ({ ...await original<typeof import("../../src/ui/skin")>(), applySkin() {} }));
vi.mock("../../src/app/learning", () => ({
  loadDeckSource: vi.fn(async () => ({ records: [], gloss: new Map(), dueCount: 0, fallback: true })),
  createLearning: () => ({ queue: { sent: 0, blocked: false }, flush: harness.flush, reviewQuestions: harness.questions, review: harness.recordReview, onEvents() {}, dispose() {}, wordBook: () => [], matchWords: () => [] }),
}));
// Only a talisman match loads these two.
vi.mock("../../src/app/trial-sources", () => ({ loadTrialSources: async () => ({ vocab: { entries: [], lookup: {}, partsOfSpeech: {} }, passages: [], versions: { vocabulary: 1, typingTexts: null } }) }));
vi.mock("../../src/ui/realm-of-insight", () => ({ loadRealmAssets: async () => ({}), createRealmOfInsight: () => ({ ...harness.ui(), reset() {} }) }));
vi.mock("../../src/ui/ime-banner", () => ({ createImeBanner: () => ({ show() {}, dispose() {} }) }));
vi.mock("../../src/app/quick", async original => {
  const real = await original<typeof import("../../src/app/quick")>();
  return { ...real, createQuickSettings: (options: Parameters<typeof real.createQuickSettings>[0]) =>
    harness.realSettings ? real.createQuickSettings(options) : { blocking: false, panel: null, dismiss() {}, destroy() {} } };
});
vi.mock("../../src/ui/ban-quyet", () => ({ createBanQuyet: () => harness.ui() }));
vi.mock("../../src/ui/hud", async original => ({ ...await original<typeof import("../../src/ui/hud")>(), createHud: () => ({ ...harness.ui(), notify: (text: string) => { harness.notices.push(text); } }) }));
vi.mock("../../src/ui/foe-badges", () => ({ createFoeBadges: () => harness.ui() }));
vi.mock("../../src/ui/results", () => ({ starsFor: () => 3, createResults: (_host: HTMLElement, options: { onMenu(): void; onAgain(): void; suggestLower(): string | null; journey(): string | undefined }) => {
  harness.journey = options.journey;
  harness.suggestLower = options.suggestLower;
  harness.onAgain = options.onAgain;
  harness.onMenu = options.onMenu;
  return { ...harness.ui(), marker: new harness.MatchMarker(), show() {}, hide() {} };
} }));
vi.mock("../../src/audio/hooks", async importOriginal => ({ ...await importOriginal<typeof import("../../src/audio/hooks")>(), createUiAudio: () => ({ mixer: {}, screenAmbience() {}, uiSound: harness.uiSound, studyKey() {}, playUi() {}, preview() {}, setLevels() {}, setKeySounds() {}, pause() {}, resume() {}, dispose() {} }), createSoundHooks: () => ({ ...harness.ui(), ...harness.reviewAudio?.(), preloadSkills: harness.skillsAudio, preloadBoss: harness.bossAudio, playUi: harness.playUi, uiSound: harness.uiSound, typedCardLetter() {}, playTrialBackspace() {}, playTrialSubmit() {}, setLevels() {} }) }));

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const closers: (() => void)[] = [];
beforeEach(() => {
  Object.assign(harness, { reviewAudio: undefined, realSettings: false, live: true, hooks: null, paused: [], warmups: 0, order: [], warm: null, notices: [], camera: null, updateCamera: () => {}, frameCamera: undefined, preload: vi.fn(async () => {}), release: vi.fn() });
  harness.bossWarm.mockClear();
  harness.questions.mockClear();
  harness.recordReview.mockClear();
  for (const spy of [harness.skillsAudio, harness.bossAudio, harness.bossImage, harness.lifetime]) spy.mockReset();
  vi.stubGlobal("Image", class { src = ""; });
});
afterEach(() => { closers.splice(0).forEach((close) => close()); vi.unstubAllGlobals(); });

async function boot(options: AppOptions = {}, stored?: LoadoutV1, keymap?: Record<string, string>) {
  const { window } = new JSDOM('<div id="ic-canvas"></div><div id="ic-overlay"></div><div id="ic-quyet"></div>', { url: "https://example.test/?wpm=35", pretendToBeVisual: true });
  window.focus = () => {};
  window.performance.mark = vi.fn();
  window.document.hasFocus = () => true;
  window.HTMLCanvasElement.prototype.getContext = () => null;
  vi.stubGlobal("localStorage", window.localStorage);
  vi.stubGlobal("window", window);
  if (harness.realSettings) {
    for (const name of ["document", "Event", "CustomEvent", "HTMLElement", "Node", "getComputedStyle"])
      vi.stubGlobal(name, window[name]);
    window.Element.prototype.scrollIntoView = () => {};
  }
  const writes = (): LoadoutV1[] => Object.keys(window.localStorage).filter((key) => LOADOUT_KEY.test(key)).map((key) => {
    const value = JSON.parse(window.localStorage.getItem(key)!) as { data?: LoadoutV1 } & LoadoutV1;
    return value.data ?? value;
  });
  // These profiles have met every skill: nothing enters by itself (tests/app/skill-loadout.test.ts covers that).
  if (stored || !options.four) { const { saveKey } = await import("../../src/app/storage"), { defaultLoadout } = await import("../../src/app/skill-loadout"), { SKILL_REGISTRY } = await import("../../src/content/data/skill-registry");
    saveKey("loadout", { ...(stored ?? defaultLoadout()), seen: SKILL_REGISTRY.map((entry) => entry.id) }); }
  if (keymap) {
    const { defaultValue, saveKey } = await import("../../src/app/storage");
    saveKey("settings", { ...defaultValue("settings"), keymap, textScale: 150, motion: "reduce" });
  }
  const app = startApp(window.document, { seed: 7, quality: "low", debug: true, ...options });
  closers.push(() => { app.dispose(); window.close(); });
  const handle = window.__ic as IcHandle;
  // The first boot also transforms lazy modules on a cold worker.
  await waitForReady(() => expect(handle.world()).not.toBeNull());
  const node = <T extends HTMLElement = HTMLElement>(selector: string): T => window.document.querySelector(selector) as T;
  let now = 100;
  const frame = (): void => harness.hooks!.frame({ dt: 0.016, worldDt: 0.016, alpha: 0, now: (now += 16) });
  const press = (code: string, key = code, repeat = false): void => {
    (window.document.activeElement ?? window.document.body).dispatchEvent(new window.KeyboardEvent("keydown", { code, key, repeat, bubbles: true, cancelable: true }));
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
  f.press("Enter");
  expect(w.phase).toBe("prep");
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

describe("wave start through the live router", () => {
  const question = { kind: "meaning-type", wordId: "sun", text: "sun", vi: "mặt trời", ipa: "", choices: [], answer: 0 } as const;
  function rest(f: Awaited<ReturnType<typeof boot>>, review = false) {
    const w = f.handle.world()!;
    w.waves.index = 1;
    w.phase = "break";
    w.phaseEndsAt = w.tick + 1200;
    if (review) w.events.push({ type: "wave-end", tick: w.tick, wave: 1 });
    f.frame();
    return f.node<HTMLButtonElement>(".ic-wave__enter");
  }

  describe("xg64 review across input, voice and the break", () => {
    const listen = { ...question, kind: "listening", vi: "", ipa: "/sʌn/" } as const;
    const pick = { ...question, kind: "meaning-pick", text: "moon", wordId: "moon", vi: "trăng",
      choices: ["sông", "trăng", "núi"], answer: 1 } as const;
    const type = { ...question, text: "river", wordId: "river", vi: "sông" } as const;
    afterEach(() => vi.useRealTimers());

    async function review(animated = false, offline = false, classic = false) {
      harness.realSettings = true;
      const played: string[] = [], stopped: string[] = [];
      const trace: { at: number; event: string; word: string }[] = [];
      const mark = (event: string, word: string) => {
        if (classic) trace.push({ at: performance.now(), event, word });
      };
      let delay = 400, slowWord = "", muted = false;
      harness.reviewAudio = () => {
        // Use the real catalogue, decode queue, arbiter and pause path. Substitute only I/O.
        const ctx = { state: "running", decodeAudioData: async (data: ArrayBuffer) => ({ file: new TextDecoder().decode(data), length: 1, numberOfChannels: 1 }) };
        const bank = new WordBank(ctx as unknown as AudioContext, () => { throw Error(); },
          async file => {
            await new Promise(resolve => setTimeout(resolve, !slowWord || file.endsWith("/" + slowWord + "-100.ogg") ? delay : 400));
            if (offline) throw Error("offline");
            return new TextEncoder().encode(file).buffer;
          });
        vi.spyOn(bank, "play").mockImplementation((buffer, _, done) => {
          const word = (buffer as AudioBuffer & { file: string }).file.split("/").pop()!.split("-")[0]!;
          mark("play", word);
          played.push(word);
          // Even a stopped source can report its end after the next one starts.
          setTimeout(() => { mark("ended", word); done(); }, 520);
          return () => { mark("cut", word); stopped.push(word); };
        });
        const voice = new WordVoice({ bank: () => bank, volume: () => muted ? 0 : 1, enabled: () => true });
        if (classic) {
          const say = voice.say.bind(voice);
          vi.spyOn(voice, "say").mockImplementation((text, rate, failed) => {
            mark("say", text);
            return say(text, rate, failed);
          });
        }
        return { voice, words: new WordEvents(voice, 0, 35, []), dispose() { voice.dispose(); bank.dispose(); } };
      };
      const f = await boot(classic ? { mode: "survival", souls: 1, arena: "open", preset: "balanced", four: FOUR }
        : { mode: "heart", preset: "balanced", four: FOUR }, undefined, animated ? undefined : {});
      vi.useFakeTimers();
      // JSDOM subtracts a real time origin from Node's clock. Keep both timelines positive.
      vi.spyOn(f.window.performance, "now").mockImplementation(() => 100 + performance.now());
      const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);
      const letters = (text: string) => { for (const c of text) f.press("Key" + c.toUpperCase(), c); };
      const hold = () => f.press("Enter", "Enter", true);
      const part = (name: string) => f.node<HTMLButtonElement>(".ic-lpanel__" + name);
      return { ...f, advance, letters, hold, part, played, stopped, trace, mute(value: boolean) { muted = value; }, latency(ms: number, word = "") { delay = ms; slowWord = word; } };
    }

    it("xg102 follows Classic souls through the first listening card and back to typing", async () => {
      const { chooseWord } = await import("../../scripts/balance/survival-bot");
      const learning = await import("../../src/app/learning");
      const real = await vi.importActual<typeof learning>("../../src/app/learning");
      vi.mocked(learning.loadDeckSource).mockResolvedValueOnce(await real.loadDeckSource(2, { loadEntries: async () => [] }));
      const f = await review(false, false, true);
      const world = f.handle.world()!;
      expect(world.header.souls).toBe(1);
      function typeSoul() {
        for (let tick = 0; tick < 2400 && !chooseWord(world, 0); tick++) harness.hooks!.step();
        const target = chooseWord(world, 0)!.text;
        f.letters(target);
        f.frame();
        return target;
      }
      f.latency(700);
      f.handle.send({ type: "start" });
      const before = typeSoul();
      await f.advance(10);
      f.latency(80);
      harness.questions.mockReturnValueOnce([listen]);
      rest(f, true);
      f.press("Enter");
      expect(f.handle.state().panel).toBe("review");
      await f.advance(85);
      expect(f.played).toEqual(["sun"]);
      f.press("Slash", "/");
      await f.advance(3);
      f.part("listen").click();
      expect(f.played).toEqual(["sun", "sun", "sun"]);
      expect(f.stopped).toEqual(["sun", "sun"]);
      f.letters("sun");
      f.press("Enter");
      await f.advance(900);
      f.frame();
      expect(f.body().filter(c => c?.type === "review-card")).toEqual([
        { type: "review-card", seat: 0, wordId: "sun", correct: true },
      ]);
      f.press("Enter");
      expect(f.body().at(-1)).toEqual({ type: "continue" });
      const after = typeSoul();
      await f.advance(800);
      f.press("Slash", "/");
      await f.advance(600);
      if (process.env.XG102) console.log("XG102", JSON.stringify({ before, after, trace: f.trace }));
      expect(f.trace.filter(e => e.event === "say").map(e => e.word)).toEqual([
        before, "sun", "sun", "sun", "sun", after, after,
      ]);
      expect(f.played).toEqual(["sun", "sun", "sun", "sun", after]);
    });

    it("keeps Enter on a pending listening question without a gloss while Zoey loads", async () => {
      const f = await review();
      harness.questions.mockReturnValueOnce([listen]);
      rest(f, true);
      f.press("Enter");
      f.hold();
      expect(f.body()).toEqual([]);
      expect(f.handle.state().panel).toBe("review");
      f.letters("s");
      await f.advance(450);
      expect(f.played).toEqual(["sun"]);
      expect(f.part("answer").textContent).toBe("s");
      expect(f.part("word").textContent).toBe("");
      f.letters("un");
      f.press("Enter");
      expect(f.body()).toEqual([{ type: "review-card", seat: 0, wordId: "sun", correct: true }]);
    });

    it.each([pick, type, { ...listen, vi: question.vi }])("reads a delayed $kind once at each allowed boundary", async q => {
      const f = await review();
      rest(f);
      f.handle.openReview([q]);
      const hidden = q.kind === "meaning-type";
      expect(f.part("mean").textContent).toBe(q.kind === "meaning-pick" ? "" : q.vi);
      expect(f.part("ipa").textContent).toBe(q.ipa);
      expect(f.part("word").textContent).toBe(q.kind === "meaning-pick" ? q.text : "");
      expect(f.part("listen").disabled).toBe(hidden);
      if (hidden) f.press("Slash", "/");
      await f.advance(hidden ? 10 : 450);
      expect(f.played).toEqual(hidden ? [] : [q.text]);
      expect(f.part("listen").disabled).toBe(hidden);
      if (q.kind === "meaning-pick") f.press("Digit2", "2");
      else { f.letters(q.text); f.press("Enter"); }
      f.hold();
      await f.advance(450);
      expect(f.played).toEqual(hidden ? [q.text] : [q.text, q.text]);
      expect(f.part("word").textContent).toBe(q.text);
      expect(f.part("mean").textContent).toBe(q.vi);
      expect(f.body()).toHaveLength(1);
    });

    it("credits three quick answers from the wallet once each, then needs a fresh Enter", async () => {
      const f = await review();
      const w = f.handle.world()!, wallet = w.economy.wallets[0]!;
      const before = wallet.linhSa;
      harness.questions.mockReturnValueOnce([pick, type, listen]);
      const wave = rest(f, true);
      f.press("Enter");
      for (const [i, q] of [pick, type, listen].entries()) {
        expect(f.part("step").textContent).toContain((i + 1) + " / 3");
        expect(f.part("result").textContent).toBe("");
        if (q.kind === "meaning-pick") {
          f.part("choice").focus();
          f.press("Digit2", "2");
          f.press("Digit2", "2", true);
        } else {
          expect(f.part("word").getAttribute("aria-label")).toBeNull();
          expect(f.part("word").textContent).toBe("");
          f.letters(q.text);
          f.press("Enter");
        }
        f.press("Enter");
        f.hold();
        wave.click();
        const paid = wallet.linhSa - before;
        expect(w.economy.reviewPaid).toBe(i + 1);
        expect(paid).toBe((i + 1) * w.economy.reviewPay);
        expect(f.part("purse").textContent).toBe(String(wallet.linhSa));
        expect(f.part("reward").textContent).toBe("+" + w.economy.reviewPay + " Gold");
        expect(f.body()).toHaveLength(i + 1);
        expect(harness.recordReview).toHaveBeenCalledTimes(i + 1);
        expect(harness.recordReview.mock.calls[i]![0]).toBe(q);
        await f.advance(1000);
      }
      f.frame();
      f.hold();
      expect(f.body()).toEqual([pick, type, listen].map(q => ({ type: "review-card", seat: 0, wordId: q.wordId, correct: true })));
      expect(w.phase).toBe("break");
      f.press("Enter");
      expect(f.body().slice(3)).toEqual([{ type: "continue" }]);
      expect(harness.questions).toHaveBeenCalledOnce();
    });

    it("swaps Slash and submit through Settings without exposing a meaning-type answer", async () => {
      const f = await review();
      rest(f);
      f.handle.openReview([type, pick]);
      f.letters("ri");
      f.press("F1");
      f.node("#ic-tab-controls").click();
      const submit = [...f.window.document.querySelectorAll(".ic-bindings button")]
        .find(b => b.textContent.startsWith("Start wave"));
      submit.click();
      f.press("Slash", "/");
      f.press("F1");
      f.frame();
      await f.advance(500);
      expect(f.part("answer").textContent).toBe("ri");
      expect(f.part("listen").hasAttribute("aria-keyshortcuts")).toBe(false);
      expect(f.part("submit").textContent).toContain("/");
      f.press("Enter");
      f.letters("ver");
      expect(f.played).toEqual([]);
      expect(f.body()).toEqual([]);
      f.press("Slash", "/");
      f.press("Slash", "/", true);
      expect(f.body()).toEqual([{ type: "review-card", seat: 0, wordId: "river", correct: true }]);
      expect(f.played).toEqual(["river"]);
      await f.advance(800);
      f.press("Slash", "/");
      expect(f.played).toEqual(["river", "moon"]);
      f.part("listen").click();
      expect(f.played).toEqual(["river", "moon", "moon"]);
    });

    it("holds the next listening card under Settings, then resumes it once", async () => {
      const f = await review();
      rest(f);
      f.handle.openReview([pick, listen]);
      f.press("Digit2", "2");
      f.press("F1");
      await f.advance(2000);
      f.frame();
      expect(f.handle.state().panel).toBe("settings");
      expect(f.played).toEqual([]);
      f.press("F1");
      f.frame();
      f.frame();
      expect(f.played).toEqual(["sun"]);
      expect(f.part("step").textContent).toContain("2 / 2");
      f.press("Slash", "/");
      f.press("Slash", "/", true);
      expect(f.played).toEqual(["sun", "sun"]);
    });

    it("keeps the pending review through Pause and does not submit a wake-up Enter", async () => {
      const f = await review();
      harness.questions.mockReturnValueOnce([type]);
      rest(f, true);
      f.press("Escape");
      expect(f.handle.state().panel).toBe("menu");
      f.press("Escape");
      const now = f.window.performance.now();
      const frame = (ms: number) => harness.hooks!.frame({ dt: .016, worldDt: 0, alpha: 0, now: now + ms });
      frame(1500);
      expect(harness.questions).not.toHaveBeenCalled();
      frame(3100);
      expect(harness.questions).toHaveBeenCalledOnce();
      f.letters("river");
      f.part("submit").focus();
      f.window.dispatchEvent(new f.window.Event("blur"));
      f.press("Enter");
      f.hold();
      expect(f.body()).toEqual([]);
      f.press("Enter");
      expect(f.body()).toEqual([{ type: "review-card", seat: 0, wordId: "river", correct: true }]);
    });

    it.each([pick, type, listen])("closes mid-opening on $kind and releases late pages without stealing Settings focus", async q => {
      const f = await review(true);
      const wave = rest(f);
      wave.focus();
      const drawImage = vi.fn(), close = vi.fn();
      let pages = 0;
      Object.assign(f.window, {
        fetch: async () => ({ ok: true, blob: async () => ({}) }),
        createImageBitmap: async () => {
          if (++pages > 2) await new Promise(resolve => setTimeout(resolve, 1800));
          return { close };
        },
      });
      Object.assign(f.part("film"), { getContext: () => ({ drawImage, clearRect() {} }) });
      f.handle.openReview([q]);
      await f.advance(5);
      for (let i = 0; i < 8; i++) f.frame();
      expect(drawImage.mock.calls.length).toBeGreaterThan(2);
      f.press("Escape");
      expect(f.node(".ic-lpanel").hidden).toBe(false);
      f.press("Enter");
      f.hold();
      f.press("F1");
      await f.advance(2000);
      expect(f.node(".ic-lpanel").hidden).toBe(true);
      expect(f.body()).toEqual([]);
      expect(f.played).toEqual([]);
      expect(pages).toBeGreaterThan(2);
      expect(close).toHaveBeenCalledTimes(pages);
      expect(f.window.document.activeElement.closest(".kit-qs__dialog")).not.toBeNull();
    });

    it("does not drop a partly typed listening card on an unavailable replay", async () => {
      const f = await review();
      rest(f);
      f.handle.openReview([pick, listen, type]);
      await f.advance(500);
      f.press("Digit2", "2");
      await f.advance(800);
      expect(f.played.at(-1)).toBe("sun");
      f.letters("s");
      f.mute(true);
      f.press("Slash", "/");
      expect(f.part("step").textContent).toContain("2 / 3");
      expect(f.part("answer").textContent).toBe("s");
      f.mute(false);
      f.letters("un");
      f.press("Enter");
      expect(f.body().at(-1)).toEqual({ type: "review-card", seat: 0, wordId: "sun", correct: true });
    });

    it("does not credit a wrong answer or display a reward when the break limit is reached", async () => {
      const f = await review();
      rest(f);
      const w = f.handle.world()!, wallet = w.economy.wallets[0]!;
      const before = wallet.linhSa;
      w.economy.reviewBreak = w.shop.breakId;
      w.economy.reviewPaid = 3;
      f.handle.openReview([pick, type]);
      f.press("Digit1", "1");
      expect(f.part("result").textContent).toContain("Not quite");
      await f.advance(1799);
      f.hold();
      expect(f.body()).toHaveLength(1);
      await f.advance(1);
      f.letters("river");
      f.press("Enter");
      f.hold();
      expect(f.part("result").textContent).toContain("Correct!");
      expect(f.part("reward")).toBeNull();
      expect(wallet.linhSa).toBe(before);
      expect(w.economy.reviewPaid).toBe(3);
      expect(f.body()).toHaveLength(2);
    });

    it("keeps typed letters when the initial listening download fails late", async () => {
      const f = await review(false, true);
      rest(f);
      f.handle.openReview([listen, pick]);
      f.letters("s");
      await f.advance(500);
      expect(f.part("step").textContent).toContain("1 / 2");
      expect(f.part("answer").textContent).toBe("s");
      f.letters("un");
      f.press("Enter");
      expect(f.body()).toEqual([{ type: "review-card", seat: 0, wordId: "sun", correct: true }]);
    });

    it("falls back to the gloss on a real download failure without revealing the word", async () => {
      const f = await review(false, true);
      rest(f);
      f.handle.openReview([{ ...listen, vi: question.vi }]);
      await f.advance(500);
      expect(f.part("listen").disabled).toBe(true);
      expect(f.part("mean").textContent).toBe(question.vi);
      expect(f.part("word").textContent).toBe("");
      expect(f.body()).toEqual([]);
    });

    it("coalesces rapid replays with the answer and ignores stale source endings", async () => {
      const f = await review();
      rest(f);
      f.handle.openReview([pick, type]);
      f.press("Slash", "/");
      f.press("Digit2", "2");
      await f.advance(450);
      expect(f.played).toEqual(["moon"]);
      f.press("Slash", "/");
      await f.advance(500);
      expect(f.part("step").textContent).toContain("1 / 2");
      expect(f.played).toEqual(["moon", "moon"]);
      expect(f.stopped).toEqual(["moon"]);
      await f.advance(60);
      expect(f.part("step").textContent).toContain("2 / 2");
      expect(f.stopped).toEqual(["moon"]);
    });

    it("drops a decode past the answer deadline while the next word is playing", async () => {
      const f = await review();
      rest(f);
      f.latency(5300, "river");
      f.handle.openReview([type, pick, listen]);
      f.letters("river");
      f.press("Enter");
      await f.advance(4999);
      expect(f.part("step").textContent).toContain("1 / 3");
      await f.advance(1);
      expect(f.part("step").textContent).toContain("2 / 3");
      expect(f.played).toEqual(["moon"]);
      await f.advance(530); // river decodes 300 ms into moon
      expect(f.stopped).toEqual([]);
      expect(f.played).toEqual(["moon"]);
      f.press("Digit2", "2");
      await f.advance(800);
      expect(f.part("step").textContent).toContain("3 / 3");
      expect(f.played).toEqual(["moon", "moon", "sun"]);
      expect(f.stopped).toEqual([]);
      expect(f.body()).toHaveLength(2);
    });

    it("does not let the old answer timer or old decode interrupt the restarted match", async () => {
      const f = await review();
      f.latency(1200);
      rest(f);
      f.handle.openReview([type, pick]);
      f.letters("river");
      f.press("Enter");
      await f.advance(100);
      f.latency(10);
      f.handle.restart();
      rest(f);
      f.handle.openReview([pick]);
      await f.advance(400);
      expect(f.played).toEqual(["moon"]);
      await f.advance(1300);
      expect(f.played).toEqual(["moon"]);
      expect(f.stopped).toEqual([]);
      expect(f.body()).toEqual([]);
      expect(f.part("word").textContent).toBe("moon");
    });
  });

  it.each(["relax", "learn", "balanced", "challenge"] as const)("logs the same single command by click and key in %s", async preset => {
    const f = await boot({ mode: "heart", preset, four: FOUR });
    const w = f.handle.world()!;
    const button = rest(f, true);
    expect(button.textContent).toContain(preset === "relax" || preset === "learn" ? "Continue" : "Start now");
    expect(button.querySelector("kbd")!.textContent).toBe("Enter");
    f.press("Enter");
    expect(harness.questions).toHaveBeenCalledOnce(); // empty review starts immediately
    expect(w.phase).toBe("warning");
    const end = w.phaseEndsAt;
    rest(f);
    f.press("Enter", "Enter", true);
    expect(w.phase).toBe("break");
    button.click();
    button.click();
    expect(w.phase).toBe("warning");
    expect(w.phaseEndsAt).toBe(end);
    expect(f.body()).toEqual([{ type: "continue" }, { type: "continue" }]);
  });

  it.each(["key", "click"])("opens a pending review first via %s, reserves Enter for the typed answer", async via => {
    const f = await boot({ mode: "heart", preset: "balanced", four: FOUR });
    const w = f.handle.world()!;
    harness.questions.mockReturnValueOnce([question]);
    const button = rest(f, true);
    const start = () => via === "key" ? f.press("Enter") : button.click();
    expect(harness.questions).not.toHaveBeenCalled();
    start();
    expect(f.node(".ic-lpanel").hidden).toBe(false);
    expect(harness.paused.at(-1)).toBe(true);
    f.press("KeyS", "s");
    button.click(); // stale click, while a partial word has the keyboard
    expect(f.body()).toEqual([]);
    f.press("Enter");
    expect(f.body()).toEqual([{ type: "review-card", seat: 0, wordId: "sun", correct: false }]);
    expect(w.phase).toBe("break");
    f.press("Escape");
    f.frame();
    start();
    expect(harness.questions).toHaveBeenCalledOnce();
    expect(w.phase).toBe("warning");
    expect(f.body().at(-1)).toEqual({ type: "continue" });
  });

  it("xg43 uses the saved Space answer even with a different choice focused", async () => {
    const f = await boot({ mode: "heart", preset: "balanced", four: FOUR }, undefined,
      { "item-2": "Space", ultimate: "Digit2" });
    rest(f);
    f.handle.openReview([{ ...question, kind: "meaning-pick", choices: ["trăng", "mặt trời", "sao"], answer: 1 }]);
    expect(f.node(".ic-lpanel__choices").textContent).toContain("Space");
    f.node<HTMLButtonElement>(".ic-lpanel__choice").focus();
    f.press("Space", " ");
    f.press("Space", " ", true);
    expect(f.body()).toEqual([{ type: "review-card", seat: 0, wordId: "sun", correct: true }]);
  });

  it("still opens automatically after 800 ms and pays a correct answer before continuing", async () => {
    const f = await boot({ mode: "heart", preset: "balanced", four: FOUR });
    const w = f.handle.world()!;
    harness.questions.mockReturnValueOnce([question]);
    rest(f, true);
    for (let i = 0; i < 49; i++) f.frame();
    expect(harness.questions).not.toHaveBeenCalled();
    f.frame();
    expect(f.node(".ic-lpanel").hidden).toBe(false);
    for (const key of "sun") f.press("Key" + key.toUpperCase(), key);
    expect(w.economy.reviewPaid).toBe(0);
    f.press("Enter");
    expect(f.node(".ic-lpanel__result").textContent).toContain("+" + w.economy.reviewPay);
    f.press("Escape");
    f.frame();
    f.press("Enter");
    expect(w.economy.reviewPaid).toBe(1);
    expect(w.phase).toBe("warning");
  });

  it("keeps Enter with the legacy picker even after focus moves away", async () => {
    const f = await boot({ mode: "survival", skillMode: "talisman" });
    f.trigger().click();
    f.frame();
    expect(f.node(".ic-slot4-choice").hidden).toBe(false);
    f.window.document.activeElement.blur();
    f.press("Enter");
    f.node<HTMLButtonElement>(".ic-wave__enter").click();
    expect(f.handle.world()!.phase).toBe("prep");
    expect(f.body()).not.toContainEqual({ type: "start" });
  });

  it("opens Pause on the first Escape while a soul is frozen between waves", async () => {
    const f = await boot({ mode: "survival", souls: 1, preset: "balanced", four: FOUR });
    const w = f.handle.world()!;
    rest(f);
    w.words.seats[0]!.locked = 0;
    f.press("Escape");
    expect(harness.paused.at(-1)).toBe(true);
    expect(f.node(".ic-menu-veil:not([hidden])")).not.toBeNull();
    expect(f.body()).not.toContainEqual({ type: "release", seat: 0 });
    expect(w.words.seats[0]!.locked).toBe(0);
  });

  it("respects both shops, a locked word, pause and the boss lull", async () => {
    const f = await boot({ mode: "heart", preset: "balanced", four: FOUR });
    const w = f.handle.world()!;
    const button = rest(f);
    function blocked() {
      button.click();
      f.press("Enter");
      expect(w.phase).toBe("break");
      expect(f.body()).not.toContainEqual({ type: "continue" });
    }
    w.words.seats[0]!.locked = 0;
    blocked();
    w.words.seats[0]!.locked = -1;
    const drawer = f.node<HTMLButtonElement>(".ic-shop-handle");
    drawer.click();
    expect(drawer.getAttribute("aria-expanded")).toBe("true");
    f.window.document.activeElement.blur();
    blocked();
    drawer.click();
    f.press("Backquote", "`");
    f.frame();
    expect(f.node(".ic-shopmode").hidden).toBe(false);
    expect(button.disabled).toBe(true);
    blocked();
    f.press("Backquote", "`");
    f.press("Escape");
    expect(f.node(".ic-menu-veil:not([hidden])")).not.toBeNull();
    blocked();
    f.frame();
    w.phase = "lull";
    f.press("Enter");
    button.click();
    expect(w.phase).toBe("lull");
    expect(f.body()).not.toContainEqual({ type: "continue" });
  });

  it("leaves a pending review behind the card offer and merchant", async () => {
    const { openCardOffer } = await import("../../src/sim/cards");
    const learning = await import("../../src/app/learning");
    const real = await vi.importActual<typeof learning>("../../src/app/learning");
    vi.mocked(learning.loadDeckSource).mockResolvedValueOnce(await real.loadDeckSource(2, { loadEntries: async () => [] }));
    const f = await boot({ mode: "survival", preset: "balanced", events: true, four: FOUR });
    const w = f.handle.world()!;
    const button = rest(f, true);
    w.cards!.seenWords.push(...w.header.deck.map(word => ({ seat: 0, wordId: word.wordId })));
    openCardOffer(w);
    expect(w.cardOffer).toBeDefined();
    f.press("Enter");
    button.click();
    expect(harness.questions).not.toHaveBeenCalled();
    expect(w.phase).toBe("break");
    f.handle.send({ type: "card", seat: 0, pick: w.cardOffer!.pick, choice: "pass" });
    w.runEvents!.active = { id: "merchant", wave: 1, until: 500, accepted: false, words: ["stone"], stock: [],
      targets: [], spirit: null, progress: 0, gold: 0, qiPm: 0, bought: null };
    f.press("KeyS", "s");
    f.press("Enter");
    button.click();
    expect(w.phase).toBe("break");
    expect(harness.questions).not.toHaveBeenCalled();
    w.runEvents!.active = null;
    f.press("Enter");
    expect(harness.questions).toHaveBeenCalledOnce();
    expect(w.phase).toBe("warning");
  });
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

it("suggests an easier preset after two soul defeats, isolated from Pass Defense", async () => {
  const page = createPageSession();
  const f = await boot({ ...optionsFromUrl("?mode=survival", false), page, preset: "balanced", four: FOUR });
  for (let n = 1; n <= 2; n++) {
    const w = f.handle.world()!;
    expect(w.header.souls).toBe(1);
    w.phase = "defeat";
    w.events.push({ type: "defeat", tick: w.tick, wave: 1 });
    f.frame();
    expect(harness.suggestLower()).toBe(n === 1 ? null : "relax");
    expect(page.streak.suggest(w.stage.id, "balanced")).toBeNull();
    if (n === 1) { harness.onAgain(); f.frame(); }
  }
});

it("settles Classic souls with the usual profile, rewards, goals and learning", async () => {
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
    expect(w.header.testSkill).toBeUndefined();
    harness.flush.mockClear();
    w.events.push({ type: "wave-end", tick: w.tick, wave: 1 });
    w.phase = "victory";
    w.events.push({ type: "victory", tick: w.tick, stars: 3 });
    f.frame();
    expect(harness.flush).toHaveBeenCalled();
    expect(words).toHaveBeenCalled();
    expect(remember).toHaveBeenCalled();
    for (const fn of [record, finish, save, open, grant]) expect.soft(fn).toHaveBeenCalledTimes(1);
    expect(w.header.spacedPractice).toBeDefined();
    expect(save.mock.calls[0]?.[0]).toMatchObject({ mode: "survival", souls: 1, outcome: "victory" });
    expect(save.mock.calls[0]?.[3]).toHaveProperty("goals");
    expect(update).toHaveReturnedWith(null);
    expect(harness.journey()).toBeUndefined();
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
    harness.uiSound.mockClear();
    f.trigger().click();
    f.slot(2).click(); f.skill("lac-kiem-tran").click(); f.frame();
    f.slot(4).click(); f.skill("nhat-tuyen-xuyen-van").click(); f.frame();
    expect(harness.uiSound.mock.calls.filter(([name]) => name === "equip")).toHaveLength(2);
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
    const f = await boot({}, { ...defaultLoadout(), bookViewed: true, unviewed: ["van-kiem"] });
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

describe("Cloud Glass resume through the app router", () => {
  it("counts in prep, ignores repeats and consumes an unmapped wake key", async () => {
    const f = await boot({ mode:"heart", preset:"relax", four:FOUR });
    f.window.dispatchEvent(new f.window.Event("blur"));
    expect(f.node(".ic-veil").hidden).toBe(false);
    f.press("ShiftLeft","Shift");
    expect(f.node(".ic-veil").hidden).toBe(true);
    const clock = f.node(".ic-countdown");
    const start = f.window.performance.now();
    expect(clock.textContent).toBe("3");
    for (const [elapsed, digit] of [[1050, "2"], [2050, "1"]] as const) {
      harness.hooks!.frame({ dt:.016, worldDt:0, alpha:0, now:start+elapsed });
      expect(clock.textContent).toBe(digit);
      expect(f.node("#ic-quyet").classList.contains("is-hushed")).toBe(true);
    }
    f.press("KeyA","a",true);
    expect(f.node(".ic-countdown").hidden).toBe(false);
    f.press("Escape");
    expect(f.node(".ic-countdown").hidden).toBe(true);
    expect(f.node(".ic-menu-veil").hidden).toBe(false);
    f.press("Enter");
    f.press("KeyA","a");
    expect(f.node(".ic-countdown").hidden).toBe(true);
    expect(f.body()).toEqual([]);
  });
  it("drops only the wrong wake letter, routes the correct one once and respects word locks", async () => {
    const learning = await import("../../src/app/learning");
    const real = await vi.importActual<typeof learning>("../../src/app/learning");
    vi.mocked(learning.loadDeckSource).mockResolvedValueOnce(await real.loadDeckSource(2, { loadEntries: async () => [] }));
    const f = await boot({ mode:"heart", preset:"relax", four:FOUR });
    f.press("Enter");
    const w = f.handle.world()!;
    harness.hooks!.step();
    f.frame();
    const live = w.words.live.filter(e => e.kitSlot >= 0);
    expect(live.length).toBeGreaterThan(0);
    const word = live[0]!;
    const wrong = [..."abcdefghijklmnopqrstuvwxyz"].find(c => !live.some(e=>e.text[0]===c))!;
    const key = (c:string) => f.press("Key"+c.toUpperCase(),c);
    const resume = () => { f.press("Escape"); f.press("Enter"); expect(f.node(".ic-countdown").hidden).toBe(false); };
    resume();
    key(wrong);
    expect(f.body()).toEqual([{type:"start"}]);
    expect(w.stats.wrongKeys).toBe(0);
    resume();
    key(word.text[0]!);
    expect(word.typed).toBe(1);
    f.window.dispatchEvent(new f.window.Event("blur"));
    f.press("ShiftLeft","Shift");
    key(word.text[1]!);
    expect(word.typed).toBe(2);
    expect(w.stats.keys).toBe(2);
    expect(w.stats.wrongKeys).toBe(0);
  });
});

describe("xg44 paper menus through the match router", () => {
  function menus(keymap: Record<string, string> = {}) {
    harness.realSettings = true;
    return boot({ mode: "heart", preset: "balanced", four: FOUR }, undefined, keymap);
  }

  async function classic() {
    harness.realSettings = true;
    return boot({ mode: "survival", arena: "open", souls: 1, seed: 1, preset: "balanced" }, undefined, {});
  }

  it("keeps the current Classic and its replay intact until the next battle", async () => {
    const f = await classic();
    const original = f.handle.world()!.header.wordElement;
    const next = original === "ice" ? "thunder" : "ice";
    f.press("F1");
    f.node("#ic-tab-typing").click();
    f.node('[data-setting="wordElement"]').click();
    expect(f.node(".ic-preview").textContent).toContain("Starts next battle.");
    f.node('[data-choice="' + next + '"]').click();
    expect(f.node('[data-setting="wordElement"] strong').textContent?.toLowerCase()).toBe(next);
    f.press("F1");
    expect(f.handle.world()!.header.wordElement).toBe(original);
    expect(f.handle.replay()!.header.wordElement).toBe(original);
    for (let i = 0; i < 2; ++i) {
      f.handle.restart();
      expect(f.handle.world()!.header.wordElement).toBe(next);
      expect(f.handle.replay()!.header.wordElement).toBe(next);
    }
  });

  it.each(["prep", "wave"] as const)("xg99 returns through Character once per press in %s", async phase => {
    const f = await classic();
    const w = f.handle.world()!;
    if (phase === "wave") {
      f.press("Enter");
      for (let i = 0; i < 2400 && w.phase !== "wave"; i++) harness.hooks!.step();
      f.frame();
      f.press("Escape");
    }
    expect(w.phase).toBe(phase);
    const tick = w.tick, clicks: string[] = [];
    f.window.document.addEventListener("click", (e: MouseEvent) => {
      const key = (e.target as HTMLElement).closest(".pi-link")?.getAttribute("aria-keyshortcuts");
      if (key) clicks.push(key);
    }, true);
    f.press("F1");
    for (const [key, page] of [["e", "character"], ["q", "settings"], ["q", phase === "prep" ? "skills" : "pause"]] as const) {
      f.press("Key" + key.toUpperCase(), key);
      f.press("Key" + key.toUpperCase(), key, true);
      f.frame();
      expect(f.window.document.activeElement.closest("[data-paper]")?.dataset.paper).toBe(page);
      expect(w.tick).toBe(tick);
    }
    expect(clicks).toEqual(["E", "Q", "Q"]);
  });

  it("xg99 refreshes lock reasons on the open sheet and keeps focus when phase changes", async () => {
    const f = await classic();
    const w = f.handle.world()!;
    f.press("F1"); f.press("KeyE", "e"); f.press("KeyQ", "q");
    const focus = f.window.document.activeElement;
    const skill = () => f.node('.pi-nav [data-page="skills"]');
    expect(skill().hasAttribute("aria-disabled")).toBe(false);
    w.phase = "wave"; f.frame();
    expect(skill().getAttribute("aria-disabled")).toBe("true");
    skill().dispatchEvent(new f.window.MouseEvent("mouseenter"));
    expect(f.node(".pi-note").textContent).toContain("between waves");
    w.phase = "break"; f.frame();
    expect(skill().getAttribute("aria-description")).toContain("Change skills");
    expect(f.node(".pi-note").textContent).not.toContain("between waves");
    expect(f.node('.pi-nav [data-page="shop"]').hasAttribute("aria-disabled")).toBe(false);
    w.phase = "prep"; f.frame();
    expect(skill().hasAttribute("aria-disabled")).toBe(false);
    expect(skill().hasAttribute("aria-description")).toBe(false);
    expect(f.window.document.activeElement === focus).toBe(true);
    f.press("KeyQ", "q");
    expect(f.handle.state().panel).toBe("skills");
  });

  it("xg99 ignores unflagged Q/E and Escape within a Settings composition", async () => {
    const f = await classic();
    f.press("F1");
    const focus = f.window.document.activeElement;
    focus.dispatchEvent(new f.window.CompositionEvent("compositionstart", { bubbles: true }));
    f.press("KeyE", "e"); f.press("KeyQ", "q"); f.press("Escape");
    expect(f.window.document.activeElement === focus).toBe(true);
    expect(f.handle.state().panel).toBe("settings");
    focus.dispatchEvent(new f.window.CompositionEvent("compositionend", { bubbles: true }));
    f.press("KeyE", "e");
    expect(f.handle.state().panel).toBe("character");
  });

  it("xg99 leaves Word book open for an unflagged composing key after Results", async () => {
    const results = await import("../../src/ui/results");
    const real = await vi.importActual<typeof results>("../../src/ui/results");
    const spy = vi.spyOn(results, "createResults").mockImplementationOnce(real.createResults);
    try {
      const f = await classic();
      const win = f.window as Window & typeof globalThis;
      win.HTMLDialogElement.prototype.showModal = function () { this.open = true; this.querySelector<HTMLElement>(".pb-action")?.focus(); };
      win.HTMLDialogElement.prototype.close = function () { this.open = false; };
      const w = f.handle.world()!;
      w.phase = "defeat";
      w.events.push({ type: "defeat", tick: w.tick, wave: 1 });
      f.frame();
      f.press("KeyE", "e");
      await waitForReady(() => expect(f.node('dialog[data-page="words"]')).not.toBeNull());
      win.dispatchEvent(new win.CompositionEvent("compositionstart"));
      f.press("KeyE", "e");
      expect(f.node('dialog[data-page="words"]')).not.toBeNull();
      win.dispatchEvent(new win.CompositionEvent("compositionend"));
      f.press("KeyQ", "q");
      expect(f.node("dialog.ic-progress")).toBeNull();
      expect(f.handle.state().panel).toBe("results");
    } finally { spy.mockRestore(); }
  });

  it.each(["Settings","Sound","Pause"])("xg71 activates focused %s instead of starting a wave", async name => {
    const f = await menus();
    f.node('.kit-qs__corner[aria-label="' + name + '"]').focus();
    f.press("Enter");
    expect(f.handle.state().panel).toBe(name === "Pause" ? "menu" : "settings");
    expect(f.body()).toEqual([]);
  });

  it("xg71 Escape from F1 restores the Pause row without starting a countdown", async () => {
    const f = await menus();
    f.press("Escape");
    f.press("ArrowUp");
    const previous = f.window.document.activeElement;
    f.press("F1");
    expect(f.handle.state().panel).toBe("settings");
    f.press("Escape");
    expect(f.handle.state().panel).toBe("menu");
    expect(f.window.document.activeElement === previous).toBe(true);
    expect(f.handle.state().countdown).toBe(false);
  });

  it("xg71 Settings activation does not close Skills underneath", async () => {
    const f = await menus();
    f.trigger().focus();
    f.press("Enter"); f.press("ArrowRight");
    expect(f.window.document.activeElement === f.slot(3)).toBe(true);
    f.press("F1"); f.press("Enter"); f.press("Enter");
    expect(f.panel().hidden).toBe(false);
    f.press("Escape");
    expect(f.handle.state().panel).toBe("settings");
    f.press("Escape");
    expect(f.window.document.activeElement === f.slot(3)).toBe(true);
    f.press("Escape");
    expect(f.window.document.activeElement === f.trigger()).toBe(true);
    expect(f.body()).toEqual([]);
  });

  it("xg71 unfinished composition with a missing key flag cannot cancel the countdown", async () => {
    const f = await menus();
    f.press("Escape"); f.press("Escape");
    f.window.dispatchEvent(new f.window.CompositionEvent("compositionstart"));
    f.press("KeyG","g");
    expect(f.handle.state().countdown).toBe(true);
    f.window.dispatchEvent(new f.window.CompositionEvent("compositionend"));
    f.press("KeyG","g");
    expect(f.handle.state().countdown).toBe(false);
  });

  it("xg71 rebinds Shop through Controls and uses only the new key and hint on return", async () => {
    const f = await menus();
    f.press("Escape"); f.press("ArrowDown"); f.press("Enter");
    f.press("ArrowLeft"); f.press("ArrowLeft"); f.press("Enter");
    for (let i = 0; i < 7; i++) f.press("ArrowDown");
    expect(f.window.document.activeElement.textContent).toContain("Shop mode");
    f.press("Enter"); f.press("Digit9","9"); f.press("Escape");
    expect(f.handle.state().panel).toBe("menu");
    f.press("Escape"); f.press("KeyG","g"); f.frame();
    expect(f.node(".ic-shop-handle kbd").textContent).toBe("9");
    f.press("Backquote","`");
    expect(f.handle.state().panel).toBeNull();
    f.press("Digit9","9");
    expect(f.handle.state().panel).toBe("shop");
    f.press("Escape");
    expect(f.body()).toEqual([]);
  });

  it("replays on the first Enter while the loss scene is still dark", async () => {
    const results = await import("../../src/ui/results");
    const real = await vi.importActual<typeof results>("../../src/ui/results");
    const again = vi.fn();
    const spy = vi.spyOn(results, "createResults").mockImplementationOnce((host, options) =>
      real.createResults(host, { ...options, onAgain: again, reduced: () => false }));
    try {
      const f = await menus();
      f.window.document.documentElement.dataset.motion = "full";
      const w = f.handle.world()!;
      w.phase = "defeat";
      w.events.push({ type:"defeat", tick:w.tick, wave:1 });
      f.frame();
      expect(f.node(".ic-results").dataset.scene).toBe("lose");
      f.press("Enter");
      expect(again).toHaveBeenCalledOnce();
    } finally { spy.mockRestore(); }
  });

  it("xg71 Space mapped to navigation moves focus on Results without retrying", async () => {
    const results = await import("../../src/ui/results");
    const real = await vi.importActual<typeof results>("../../src/ui/results");
    const again = vi.fn();
    const spy = vi.spyOn(results, "createResults").mockImplementationOnce((host, options) =>
      real.createResults(host, { ...options, onAgain: again }));
    try {
      const f = await menus({ "arrow-right":"Space", ultimate:"ArrowRight" });
      const w = f.handle.world()!;
      w.phase = "defeat";
      w.events.push({ type:"defeat", tick:w.tick, wave:1 });
      f.frame();
      const panel = spy.mock.results[0]!.value as ReturnType<typeof results.createResults>;
      panel.skipReveal();
      const buttons = f.node(".ic-results__foot").querySelectorAll("button");
      for (const button of buttons) button.getClientRects = () => [button.getBoundingClientRect()] as unknown as DOMRectList;
      expect(f.window.document.activeElement === buttons[0]).toBe(true);
      f.press("Space", " ");
      expect(again).not.toHaveBeenCalled();
      expect(f.window.document.activeElement === buttons[1]).toBe(true);
    } finally { spy.mockRestore(); }
  });

  it("xg71 an IME Escape cannot turn the resume countdown back into Pause", async () => {
    const f = await menus();
    f.press("Escape"); f.press("Escape");
    expect(f.handle.state().countdown).toBe(true);
    f.window.dispatchEvent(new f.window.KeyboardEvent("keydown", { key:"Escape", code:"Escape", keyCode:229 }));
    expect(f.handle.state().countdown).toBe(true);
    expect(f.handle.state().menu).toBe(false);
  });

  it("xg71 tabbing from a fresh Shop arrow before paint does not lose the new focus", async () => {
    const f = await menus();
    f.press("Backquote", "`");
    f.window.HTMLButtonElement.prototype.getClientRects = function () { return [this.getBoundingClientRect()]; };
    f.press("ArrowRight"); f.press("Tab");
    expect(f.window.document.activeElement.dataset.offer).toBe("2");
    f.frame();
    expect(f.window.document.activeElement.dataset.offer).toBe("2");
  });

  it("uses the rebound submit key on the drawer, never the erase key", async () => {
    const f = await menus({ enter: "Backspace", backspace: "Enter" });
    f.node(".ic-shop-handle").click();
    f.node('[data-ui="shop-strip"] [data-item="hoi-xuan-dan"]').focus();
    f.press("Enter");
    expect(f.body()).toEqual([]);
    f.press("Backspace");
    f.press("Backspace", "Backspace", true);
    expect(f.body()).toEqual([{ type: "buy", seat: 0, item: "hoi-xuan-dan" }]);
  });

  it("Escape dismisses the open drawer even after focus leaves its controls", async () => {
    const f = await menus();
    f.node(".ic-shop-handle").click();
    f.window.document.activeElement.blur();
    f.press("Escape");
    expect(f.node('[data-ui="shop-strip"]').hidden).toBe(true);
    expect(f.handle.state().menu).toBe(false);
    expect(f.window.document.activeElement).toBe(f.node(".ic-shop-handle"));
  });

  it("keeps Q/E routable before the next paint after a rebound shop key", async () => {
    const f = await menus({ shop: "Digit9" });
    f.press("Digit9", "9");
    f.press("KeyQ", "q");
    expect(f.handle.state().panel).toBe("menu");
    f.press("KeyE", "e");
    expect(f.handle.state().panel).toBe("shop");
    f.press("KeyQ", "q");
    expect(f.handle.state().panel).toBe("menu");
    expect(f.handle.state().countdown).toBe(false);
  });

  it("keeps focus in Settings when opened before the first Shop paint", async () => {
    const f = await menus();
    f.press("Backquote", "`");
    f.press("F1");
    f.frame();
    expect(f.handle.state().panel).toBe("settings");
    expect(f.window.document.activeElement.closest(".kit-qs__dialog") !== null).toBe(true);
    f.press("KeyE", "e");
    expect(f.handle.state().panel).toBe("character");
    f.press("KeyE", "e");
    expect(f.handle.state().panel).toBe("menu");
  });

  it("defers an automatic review until the resume countdown finishes", async () => {
    const f = await menus();
    const w = f.handle.world()!;
    harness.questions.mockReturnValueOnce([{ kind: "meaning-type", wordId: "sun", text: "sun", vi: "mặt trời", ipa: "", choices: [], answer: 0 }]);
    w.phase = "break";
    w.waves.index = 1;
    w.phaseEndsAt = w.tick + 1200;
    w.events.push({ type: "wave-end", tick: w.tick, wave: 1 });
    f.frame();
    f.press("Escape");
    f.press("Escape");
    const resume = f.window.performance.now();
    const frame = (now: number) => harness.hooks!.frame({ dt: .016, worldDt: 0, alpha: 0, now });
    frame(resume + 1100);
    expect(f.node(".ic-countdown").hidden).toBe(false);
    expect(f.node(".ic-lpanel").hidden).toBe(true);
    expect(harness.questions).not.toHaveBeenCalled();
    frame(resume + 3100);
    expect(f.node(".ic-countdown").hidden).toBe(true);
    expect(f.node(".ic-lpanel").hidden).toBe(false);
    expect(harness.questions).toHaveBeenCalledOnce();
    expect(harness.paused.at(-1)).toBe(true);
  });

  it("plays a single transition cue on Q from Shop to Pause", async () => {
    const f = await menus();
    let now = 100;
    vi.spyOn(f.window.performance, "now").mockImplementation(() => now);
    f.press("Backquote", "`");
    f.frame();
    now += 500;
    harness.playUi.mockClear();
    harness.uiSound.mockClear();
    f.press("KeyQ", "q");
    expect(f.handle.state().panel).toBe("menu");
    expect(harness.uiSound.mock.calls).toEqual([["open"]]);
    expect(harness.playUi).not.toHaveBeenCalled();
  });

  it("uses the clock of the visible shop and releases its paper after 20 trips through Settings", async () => {
    const f = await menus();
    const w = f.handle.world()!;
    w.phaseEndsAt = w.tick + 600;
    for (let i = 0; i < 20; i++) {
      f.press("Backquote", "`");
      f.frame();
      expect(f.node(".ic-shopmode .ic-shop__time").textContent).toBe("Preparation · 10 s");
      f.press("F1");
      f.frame();
      expect(harness.paused.at(-1)).toBe(true);
      f.press("Escape");
      f.frame();
      expect(harness.paused.at(-1)).toBe(false);
      f.press("Escape");
      f.frame();
      expect(f.node(".pi-nav, .pi-corners, .ic-settings")).toBeNull();
      expect(f.node(".ic-countdown").hidden).toBe(true);
    }
  });

  it("keeps Tab inside the mouse shop and gives it a named modal", async () => {
    const f = await menus();
    f.node(".ic-shop-handle").click();
    const root = f.node('[data-ui="shop-strip"]');
    for (const button of root.querySelectorAll("button")) {
      button.getClientRects = () => [button.getBoundingClientRect()] as unknown as DOMRectList;
    }
    root.querySelector<HTMLButtonElement>(".ic-shop__close")!.focus();
    f.press("Tab");
    expect(f.window.document.activeElement === root.querySelector('[role="tab"]')).toBe(true);
    expect(root.getAttribute("role")).toBe("dialog");
    expect(root.getAttribute("aria-modal")).toBe("true");
    expect(root.getAttribute("aria-label")).toBe("Shop");
  });

  it("does not let a pending arrow redraw steal Settings focus", async () => {
    const f = await menus();
    f.press("Backquote", "`");
    f.frame();
    f.press("ArrowRight");
    f.press("F1");
    f.frame();
    expect(f.window.document.activeElement.closest(".kit-qs__dialog") !== null).toBe(true);
    f.press("Escape");
    f.frame();
    expect(f.window.document.activeElement.dataset.item).toBe("loi-phu-tru");
  });

  it("uses the wake key only to lift the veil in the survival shop", async () => {
    harness.realSettings = true;
    const f = await boot({ mode: "survival", souls: 1, preset: "balanced", four: FOUR }, undefined, { shop: "Digit9" });
    f.press("Digit9", "9");
    f.frame();
    expect(f.handle.state().panel).toBe("shop");
    f.window.dispatchEvent(new f.window.Event("blur"));
    expect(harness.paused.at(-1)).toBe(true);
    f.press("KeyQ", "q");
    expect(f.handle.state().panel).toBe("shop");
    expect(f.handle.state().countdown).toBe(false);
    f.press("KeyQ", "q");
    expect(f.handle.state().panel).toBe("menu");
    f.press("KeyE", "e");
    f.frame();
    expect(f.handle.state().panel).toBe("shop");
    expect(f.body()).toEqual([]);
  });
});

it("xg60 waits for the released pixels before offering xg51 resume", async () => {
  const make = () => new DataTexture(new Uint8Array([61]), 1, 1, RedFormat);
  let finish!: (value: DataTexture) => void;
  const t = recoverable(make(), () => new Promise<DataTexture>(resolve => { finish = resolve; }));
  const props = { __version: t.version, __webglTexture: {} };
  const initTexture = vi.fn((copy: DataTexture) => {
    expect(copy).toBe(t);
    expect(copy.image.data[0]).toBe(61);
    props.__version = copy.version;
  });
  const gl = { properties: { get: () => props }, getContext: () => ({ isContextLost: () => false }), initTexture };
  harness.renderHost = gl as unknown as WebGLRenderer;
  try {
    const f = await boot({ mode: "heart", preset: "relax", four: FOUR });
    f.press("Enter");
    f.frame();
    const canvas = f.node("#ic-canvas").appendChild(f.window.document.createElement("canvas"));
    releasePicture(t, harness.renderHost as WebGLRenderer);
    const tick = f.handle.world()!.tick;
    canvas.dispatchEvent(new f.window.Event("webglcontextlost", { cancelable: true }));
    canvas.dispatchEvent(new f.window.Event("webglcontextrestored"));
    f.window.dispatchEvent(new f.window.Event("pointerdown"));
    f.frame();
    expect(f.node(".ic-veil").textContent).toContain("Waiting for graphics");
    expect(initTexture).not.toHaveBeenCalled();
    finish(make());
    await waitForReady(() => expect(f.node(".ic-veil").textContent).toContain("resume"));
    expect(initTexture).toHaveBeenCalledOnce();
    expect(t.image.data).toBeUndefined();
    expect(f.handle.world()!.tick).toBe(tick);
  } finally {
    t.dispose();
    harness.renderHost = {};
  }
});

it("xg184 routes a fresh H tap after the countdown deadline before the next frame", async () => {
  const reloads: Array<(t: DataTexture) => void> = [];
  const make = () => new DataTexture(new Uint8Array([1]), 1, 1, RedFormat);
  const picture = recoverable(make(), () => new Promise<DataTexture>(resolve => reloads.push(resolve)));
  const props = { __version: picture.version, __webglTexture: {} };
  const gl = {
    properties: { get: () => props }, getContext: () => ({ isContextLost: () => false }),
    initTexture(t: DataTexture) { props.__version = t.version; },
  } as unknown as WebGLRenderer;
  harness.renderHost = gl;
  try {
    const f = await boot({ mode: "survival", arena: "open", souls: 1, four: FOUR });
    f.press("Enter");
    harness.hooks!.step();
    f.frame();
    const canvas = f.node("#ic-canvas").appendChild(f.window.document.createElement("canvas"));
    const up = () => f.window.dispatchEvent(new f.window.KeyboardEvent("keyup", { code: "KeyH", key: "h" }));
    const keys = () => f.body().filter(c => c?.type === "key");
    let now = 500;
    f.window.performance.now = () => now;
    releasePicture(picture, gl);
    f.press("KeyH", "h");
    for (let i = 0; i < 2; i++) {
      canvas.dispatchEvent(new f.window.Event("webglcontextlost", { cancelable: true }));
      canvas.dispatchEvent(new f.window.Event("webglcontextrestored"));
    }
    reloads[0]!(make());
    await new Promise<void>(resolve => setImmediate(resolve));
    f.press("Enter");
    expect(f.node(".ic-veil").textContent).toContain("Waiting for graphics");
    reloads[1]!(make());
    await waitForReady(() => expect(f.node(".ic-veil").textContent).toContain("resume"));
    now += 279;
    up();
    expect(keys()).toEqual([]);
    f.press("Enter");
    expect(f.handle.state().countdown).toBe(true);
    now += 3010;
    expect(f.handle.state()).toMatchObject({ paused: false, loopPaused: true, countdown: false });
    f.press("KeyH", "h");
    now += 45;
    up();
    expect(keys()).toMatchObject([{ letter: 7 }]);
    expect(f.handle.state().loopPaused).toBe(true);
  } finally {
    picture.dispose();
    harness.renderHost = {};
  }
});

it("xg51 freezes a live battle until WebGL returns and the player resumes", async () => {
  const f = await boot({ mode: "heart", preset: "relax", four: FOUR });
  const canvas = f.node("#ic-canvas").appendChild(f.window.document.createElement("canvas"));
  f.press("Enter");
  f.frame();
  const world = f.handle.world()!;
  expect(world.phase).toBe("warning");
  const before = world.tick;
  const lost = () => canvas.dispatchEvent(new f.window.Event("webglcontextlost", { cancelable: true }));
  expect(lost()).toBe(false);
  f.press("KeyA", "a");
  f.window.dispatchEvent(new f.window.Event("pointerdown"));
  f.frame();
  expect(harness.paused.at(-1)).toBe(true);
  expect(f.node(".ic-veil").hidden).toBe(false);
  expect(f.node(".ic-veil").textContent).toContain("Waiting for graphics");
  expect(f.body()).toEqual([{ type: "start" }]);
  canvas.dispatchEvent(new f.window.Event("webglcontextrestored"));
  f.frame();
  expect(harness.paused.at(-1)).toBe(true);
  expect(world.tick).toBe(before);
  expect(f.node(".ic-veil").textContent).toContain("resume");
  f.press("ShiftLeft", "Shift");
  expect(f.node(".ic-countdown").textContent).toBe("3");
  harness.hooks!.frame({ dt: .016, worldDt: 0, alpha: 0, now: f.window.performance.now() + 3100 });
  expect(harness.paused.at(-1)).toBe(false);
  harness.hooks!.step();
  expect(world.tick).toBe(before + 1);
  f.app.dispose();
  expect(lost()).toBe(true);
});

it.each([false, true])("xg51 flushes learning on pagehide without blur (persisted=%s)", async persisted => {
  const f = await boot({ mode: "heart", preset: "relax", four: FOUR });
  f.press("Enter");
  f.frame();
  harness.flush.mockClear();
  f.window.dispatchEvent(new f.window.PageTransitionEvent("pagehide", { persisted }));
  expect(harness.flush).toHaveBeenCalledOnce();
  if (persisted) expect(harness.paused.at(-1)).toBe(true);
  expect(f.body()).toEqual([{ type: "start" }]);
  expect(f.handle.world()!.phase).toBe("warning");
});

it("measures an unknown soul pace once in the first break and logs the applied update", async () => {
  const { profileAt } = await import("../../src/app/typing-pace");
  const { openCardOffer } = await import("../../src/sim/cards");
  const learning = await import("../../src/app/learning");
  const real = await vi.importActual<typeof learning>("../../src/app/learning");
  vi.mocked(learning.loadDeckSource).mockResolvedValueOnce(await real.loadDeckSource(2, { loadEntries: async () => [] }));
  const onPace = vi.fn();
  const f = await boot({ mode: "survival", souls: 1, four: FOUR, preset: "balanced",
    pace: { profile: profileAt(25), unknown: true }, onPace });
  const w = f.handle.world()!;
  const before = w.seats[0]!.kPm;
  w.phase = "break";
  w.waves.index = w.waves.endedThrough = 1;
  w.phaseEndsAt = w.tick + 1200;
  w.cards!.seenWords.push(...w.header.deck.map(word => ({ seat: 0, wordId: word.wordId })));
  openCardOffer(w);
  expect(w.cardOffer).toBeDefined();
  for (let i = 0; i < 8; i++) w.events.push({ type: "word-complete", tick: w.tick, seat: 0, word: i, wordId: "word",
    text: "word", grade: "good", errors: 0, slot: 2, keyTicks: 36, responseMs: 600, activity: "typing-skill",
    scored: false, hintUsed: false, channel: "typing" });
  w.events.push({ type: "wave-end", tick: w.tick, wave: 1 });
  f.frame();
  w.events.push({ type: "wave-end", tick: w.tick, wave: 1 });
  f.frame();
  expect(w.seats[0]!.kPm).not.toBe(before);
  expect(f.body().filter(c => c?.type === "pace-update")).toEqual([{ type: "pace-update", seat: 0, kPm: w.seats[0]!.kPm }]);
  expect(onPace).toHaveBeenCalledWith(expect.objectContaining({ unknown: false }));
  expect(harness.notices.filter(s => s.startsWith("Wave 1 typing speed:"))).toHaveLength(1);
});

it("xg54 never exposes a ready arena when WebGL is lost during loading", async () => {
  let finish!: () => void;
  harness.warm = () => new Promise(resolve => { finish = resolve; });
  const f = await boot({ mode: "survival", arena: "open", four: FOUR });
  await waitForReady(() => expect(finish).toBeDefined());
  const canvas = f.node("#ic-canvas").appendChild(f.window.document.createElement("canvas"));
  canvas.dispatchEvent(new f.window.Event("webglcontextlost", { cancelable: true }));
  finish();
  await new Promise(resolve => setImmediate(resolve));
  expect(f.handle.ready).toBe(false);
  expect(f.node(".ic-veil").textContent).toContain("Waiting for graphics");
  canvas.dispatchEvent(new f.window.Event("webglcontextrestored"));
  await waitForReady(() => expect(f.handle.ready).toBe(true));
  f.frame();
  expect(harness.paused.at(-1)).toBe(true);
});

it("xg54 retires the previous load watcher during 20 restarts with the arena pending", async () => {
  harness.lifetime.mockClear();
  harness.warm = () => new Promise(() => {});
  const f = await boot({ mode: "survival", arena: "open", four: FOUR });
  for (let i = 0; i < 20; i++) f.handle.restart();
  const signals = harness.lifetime.mock.calls.map(([signal]) => signal as AbortSignal);
  expect(signals).toHaveLength(21);
  expect(signals.filter(signal => !signal.aborted)).toHaveLength(1);
  f.app.dispose();
  expect(signals.every(signal => signal.aborted)).toBe(true);
});

it.each(["cancel", "other AbortError", "compiler error"])("xg284 reports only unrelated failures after Esc: %s", async kind => {
  let reject!: (error: unknown) => void;
  harness.warm = () => new Promise<void>((_, fail) => { reject = fail; });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const f = await boot({ mode: "survival", arena: "open", four: FOUR, onHome: () => f.app.dispose() });
    await waitForReady(() => expect(reject).toBeDefined());
    const signal: AbortSignal = harness.lifetime.mock.calls[0]![0];
    harness.renderBattle.mockClear();
    f.press("Escape");
    expect(signal.aborted).toBe(true);
    const error = kind === "cancel" ? signal.reason : kind === "other AbortError"
      ? new DOMException(signal.reason.message, "AbortError") : Error("compile failed");
    reject(error);
    await new Promise(resolve => setImmediate(resolve));
    expect(harness.renderBattle).not.toHaveBeenCalled();
    if (kind === "cancel") expect(warn).not.toHaveBeenCalled();
    else {
      expect(warn).toHaveBeenCalledExactlyOnceWith("Battle prewarm failed", error);
      expect(warn.mock.calls[0]![1]).toBe(error);
    }
  } finally { warn.mockRestore(); }
});

it("xg284 treats the old signal's reason as a failure in the replacement match only", async () => {
  let rejectOld!: (error: unknown) => void;
  harness.warm = () => new Promise<void>((_, fail) => { rejectOld = fail; });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const f = await boot({ mode: "survival", arena: "open", four: FOUR });
    await waitForReady(() => expect(rejectOld).toBeDefined());
    const old: AbortSignal = harness.lifetime.mock.calls[0]![0];
    harness.renderBattle.mockClear();
    harness.warm = async () => { throw old.reason; };
    f.handle.restart();
    expect(old.aborted).toBe(true);
    await waitForReady(() => expect(f.handle.ready).toBe(true));
    expect(warn).toHaveBeenCalledExactlyOnceWith("Battle prewarm failed", old.reason);
    rejectOld(old.reason);
    await new Promise(resolve => setImmediate(resolve));
    expect(warn).toHaveBeenCalledOnce();
    expect(harness.renderBattle).toHaveBeenCalledExactlyOnceWith(0);
    expect(f.handle.ready).toBe(true);
  } finally { warn.mockRestore(); }
});

it("xg54 waits for skill audio despite an earlier image failure", async () => {
  let release!: () => void;
  harness.skillsAudio.mockReturnValueOnce(new Promise<void>(done => { release = done; }));
  harness.preload.mockRejectedValueOnce(Error("offline"));
  harness.warm = vi.fn(async () => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const f = await boot({ mode: "survival", arena: "open", four: FOUR });
    await waitForReady(() => expect(harness.skillsAudio).toHaveReturnedWith(expect.any(Promise)));
    const premature = f.handle.ready;
    release();
    await waitForReady(() => expect(f.handle.ready).toBe(true));
    expect(premature).toBe(false);
    expect(harness.warm).toHaveBeenCalledOnce();
  } finally { warn.mockRestore(); }
});

it("xg54 retains only the live match after 20 completed restarts", async () => {
  harness.MatchMarker = class {};
  harness.warm = async () => {};
  const f = await boot({ mode: "survival", arena: "open", four: FOUR });
  for (let i = 0; i < 20; i++) {
    await waitForReady(() => expect(f.handle.ready).toBe(true));
    f.handle.restart();
  }
  await waitForReady(() => expect(f.handle.ready).toBe(true));
  await new Promise<void>(done => setImmediate(done));
  expect(queryObjects(harness.MatchMarker)).toBe(1);
  harness.onMenu();
  await new Promise<void>(done => setImmediate(done));
  expect(queryObjects(harness.MatchMarker)).toBe(0);
});

it("xg54 waits for the boss entrance sound if the model fails during the last lull", async () => {
  const f = await boot({ mode: "heart", preset: "balanced", four: FOUR });
  const w = f.handle.world()!;
  expect(w.stage.boss).toBeTruthy();
  w.phase = "lull";
  w.phaseEndsAt = w.tick + 1;
  let release!: () => void;
  harness.bossAudio.mockReturnValueOnce(new Promise<void>(done => { release = done; }));
  harness.bossImage.mockRejectedValueOnce(Error("offline"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    harness.hooks!.step();
    await new Promise<void>(done => setImmediate(done));
    expect(harness.bossImage).toHaveBeenCalled();
    const premature = f.handle.ready;
    release();
    await waitForReady(() => expect(f.handle.ready).toBe(true));
    expect(premature).toBe(false);
  } finally { warn.mockRestore(); }
});

it("xg115 keeps yielding for input and panels across a Classic restart, then restores one idle callback", async () => {
  const f = await boot({ mode: "survival", arena: "open", four: FOUR });
  const now = vi.spyOn(f.window.performance, "now").mockReturnValue(1000);
  const player = backstage.player;
  expect(player()).toBe(false);
  f.press("KeyA", "a");
  now.mockReturnValue(1249);
  expect(player()).toBe(true);
  now.mockReturnValue(1250);
  expect(player()).toBe(false);
  f.handle.restart();
  expect(backstage.player).toBe(player);
  f.press("Escape");
  now.mockReturnValue(2000);
  expect(f.handle.state().panel).toBe("menu");
  expect(backstage.player()).toBe(true);
  now.mockRestore();
  f.app.dispose();
  const idle = backstage.player;
  expect(idle()).toBe(false);
  const next = await boot({ mode: "survival", arena: "open", four: FOUR });
  next.app.dispose();
  next.app.dispose();
  expect(backstage.player).toBe(idle);
});

it("xg115 closing an older app twice preserves the new player and urgent boss load", async () => {
  const old = await boot({ mode: "survival", arena: "open", four: FOUR });
  const current = await boot({ mode: "survival", arena: "open", four: FOUR });
  const player = backstage.player;
  const w = current.handle.world()!;
  w.phase = "lull";
  w.waves.index = w.waves.total;
  current.frame();
  expect(backstage.urgent).toBe(true);
  old.app.dispose();
  old.app.dispose();
  expect(backstage.player).toBe(player);
  expect(backstage.urgent).toBe(true);
  current.press("KeyA", "a");
  expect(backstage.player()).toBe(true);
  current.handle.restart();
  expect(backstage.urgent).toBe(false);
  current.app.dispose();
  expect(backstage.player()).toBe(false);
});

it("keeps the king out of Classic opening and joins one scheduled job at the last lull", async () => {
  harness.warm = async () => { harness.order.push("arena"); };
  const f = await boot({ mode: "survival", arena: "open", four: FOUR });
  await waitForReady(() => expect(f.handle.ready).toBe(true));
  const w = f.handle.world()!;
  w.phase = "wave";
  w.waves.index = 1;
  for (let i = 0; i < 30; i++) f.frame();
  expect(harness.bossImage).not.toHaveBeenCalled();
  expect(harness.bossAudio).not.toHaveBeenCalled();
  w.waves.index = w.waves.total - 1;
  for (let i = 0; i < 30; i++) f.frame();
  w.waves.index = w.waves.total;
  w.phase = "lull";
  w.phaseEndsAt = w.tick + 1;
  harness.hooks!.step();
  await waitForReady(() => expect(f.handle.ready).toBe(true));
  expect(f.window.performance.mark).toHaveBeenCalledWith("boss-warm");
  expect(harness.bossWarm).toHaveBeenCalledOnce();
  expect(harness.bossAudio).toHaveBeenCalledOnce();
  expect(harness.bossImage).toHaveBeenCalledOnce();
});

describe("Character through the live router", () => {
  it("pauses with the real loadout, isolates panel input and goes back to Pause", async () => {
    const f = await boot({mode:"survival",four:FOUR});
    f.press("Escape");
    harness.renderBattle.mockClear();
    f.node<HTMLButtonElement>('.ic-menu-veil [data-page="character"]').click();
    f.frame();
    expect(f.node(".ic-character").hidden).toBe(false);
    expect(harness.paused.at(-1)).toBe(true);
    f.press("Digit2","2");
    expect(f.node(".ch-info").textContent).toContain("Slot 2");
    f.press("KeyC","c");
    expect(f.node(".ch-info").textContent).toContain("Glass Meridian");
    f.press("KeyD","d");
    expect(f.node(".ch-stats").textContent).toContain("Error-free words");
    f.press("Escape");
    f.press("Escape");
    expect(harness.renderBattle).not.toHaveBeenCalled();
    expect(f.node(".ic-character").hidden).toBe(true);
    f.frame();
    expect(harness.renderBattle).toHaveBeenCalledOnce();
    expect(f.node(".ic-menu-veil").hidden).toBe(false);
    expect(f.body()).toEqual([]);
  });
  it.each(["card", "boss"] as const)("keeps a deferred H out of the next Classic soul input context (%s)", async boundary => {
    const f = await boot({ mode: "survival", arena: "open", souls: 1, four: FOUR });
    f.press("Enter");
    harness.hooks!.step();
    f.frame();
    const w = f.handle.world()!;
    let now = 500;
    f.window.performance.now = () => now;
    const up = () => f.window.dispatchEvent(new f.window.KeyboardEvent("keyup", { code: "KeyH", key: "h" }));
    const letters = () => (f.handle.state().router as { letters: number }).letters;
    w.phase = boundary === "card" ? "wave" : "lull";
    expect(f.handle.state().banQuyetLive).toBe(boundary === "card");
    f.press("KeyH", "h");
    if (boundary === "card") {
      w.phase = "lull";
      w.cardOffer = { seat: 0, pick: 6, renewsThisBreak: 0, ids: ["jade-dew", "iron-skin", "swift-brush"],
        words: [{ wordId: "house", text: "house" }, { wordId: "thing", text: "thing" }, { wordId: "white", text: "white" }] };
    } else {
      w.phase = "boss";
      f.frame();
    }
    now += 279;
    up();
    expect(letters()).toBe(0);
    expect(f.body().filter(c => c?.type === "key")).toEqual([]);
    expect(w.stats.keys).toBe(0);
    expect(w.words.seats[0]!.locked).toBe(-1);
    if (boundary === "boss") {
      f.press("KeyH", "h");
      now += 279;
      up();
      expect(letters()).toBe(1);
      expect(f.body().filter(c => c?.type === "key")).toMatchObject([{ letter: 7 }]);
    }
  });

  it("keeps H taps in order, ignores repeats and cancels an unfinished hold on blur", async () => {
    const f = await boot({mode:"survival",four:FOUR});
    f.press("Enter");
    const w = f.handle.world()!;
    w.phase = "wave";
    f.frame();
    const up = () => f.window.dispatchEvent(new f.window.KeyboardEvent("keyup",{key:"h",code:"KeyH"}));
    const letters = () => f.body().flatMap(c => c?.type === "key" ? [c.letter] : []);
    f.press("KeyH","h");
    f.press("KeyH","h",true);
    expect(letters()).toEqual([]);
    f.press("KeyI","i");
    up();
    expect(letters()).toEqual([7,8]);
    f.press("KeyH","h");
    up();
    expect(letters()).toEqual([7,8,7]);
    f.press("KeyH","h");
    f.window.dispatchEvent(new f.window.Event("blur"));
    up();
    expect(letters()).toEqual([7,8,7]);
  });
});

describe("xg204 Classic H delivery", () => {
  async function classic() {
    const f = await boot({ mode: "survival", arena: "open", souls: 1, four: FOUR });
    f.press("Enter");
    harness.hooks!.step();
    f.frame();
    let now = 1000;
    f.window.performance.now = () => now;
    function key(key: string, stamp: number, received: number, options: KeyboardEventInit = {}) {
      now = received;
      const event = new f.window.KeyboardEvent(key === "up" ? "keyup" : "keydown", {
        code: key === "o" ? "KeyO" : "KeyH", key: key === "up" ? "h" : key, ...options,
      });
      Object.defineProperty(event, "timeStamp", { value: stamp });
      f.window.dispatchEvent(event);
    }
    const draw = (at: number) => { now = at; f.frame(); };
    const letters = () => f.body().flatMap(c => c?.type === "key" ? [[c.letter, c.ms]] : []);
    return { f, key, draw, letters, peek: f.node(".ch-peek") };
  }

  it.each([false, true])("keeps a 104.6 ms tap delivered 175.4 ms late (draw %s)", async drawFirst => {
    const { f, key, draw, letters, peek } = await classic();
    key("h", 1000, 1000);
    harness.hooks!.step();
    if (drawFirst) {
      draw(1279.99);
      expect(peek.hidden).toBe(true);
      draw(1280);
      expect(peek.hidden).toBe(false);
    }
    key("up", 1104.6, 1280);
    expect(peek.hidden).toBe(true);
    expect(letters()).toEqual([[7, 1000]]);
    expect(f.handle.replay()!.body.at(-1)!.tick).toBe(f.handle.world()!.tick);
  });

  it.each([279.99, 280, 280.01, 350])("uses the strict hold boundary at %s ms despite late keydown", async held => {
    const { key, letters } = await classic();
    key("h", 1000, 1077);
    key("up", 1000 + held, 1000 + held);
    expect(letters()).toEqual(held < 280 ? [[7, 1000]] : []);
  });

  it("orders H before a delayed O even after a frame, skipping IME and repeats", async () => {
    const { key, draw, letters, peek } = await classic();
    key("h", 1000, 1000);
    key("h", 1040, 1040, { repeat: true });
    key("o", 1060, 1060, { isComposing: true });
    key("o", 1100, 1100, { repeat: true });
    draw(1280);
    expect(letters()).toEqual([]);
    key("o", 1203, 1280);
    expect(letters()).toEqual([[7, 1000], [14, 1280]]);
    key("up", 1360, 1360);
    expect(letters()).toEqual([[7, 1000], [14, 1280]]);
    expect(peek.hidden).toBe(true);
  });

  it("settles a hold on the first other key even if release has no usable stamp", async () => {
    const { key, letters } = await classic();
    key("h", 1000, 1100);
    key("o", 1280, 1280);
    key("up", 0, 1290);
    expect(letters()).toEqual([[14, 1280]]);
  });

  it.each([0, NaN, Infinity, 899, 1_800_000_000_000])("falls back to both receipt times for end stamp %s", async stamp => {
    const { key, letters } = await classic();
    key("h", 900, 1000);
    key("up", stamp, 1279);
    expect(letters()).toEqual([[7, 900]]);
    key("h", 1900, 2000);
    key("up", stamp, 2280);
    expect(letters()).toEqual([[7, 900]]);
  });

  it.each([0, NaN, Infinity])("uses receipt time for a missing or invalid down stamp %s", async stamp => {
    const { key, letters } = await classic();
    key("h", stamp, 1000);
    key("up", 1100, 1279);
    key("h", stamp, 2000);
    key("up", 2100, 2280);
    expect(letters()).toEqual([[7, 1000]]);
  });

  it("logs the epoch press on the page clock even when a reversed release needs receipt times", async () => {
    const { f, key, letters } = await classic();
    const origin = f.window.performance.timeOrigin;
    key("o", origin + 900, 1077);
    key("h", origin + 925, 1077);
    key("up", origin + 920, 1100);
    // Delivery can batch two keys. Preserve H's press even when it precedes O's receipt.
    expect(letters()).toEqual([[14, 1077], [7, 925]]);
  });

  it.each([1001, Number.MAX_VALUE])("uses H-down receipt for a future stamp %s", async stamp => {
    const { key, letters } = await classic();
    key("h", stamp, 1000);
    key("up", 1100, 1200);
    expect(letters()).toEqual([[7, 1000]]);
  });

  it("rejects epoch stamps outside the page lifetime at keydown", async () => {
    const { f, key, letters } = await classic();
    const origin = f.window.performance.timeOrigin;
    key("h", origin - 1, 1000);
    key("up", origin + 1100, 1150);
    key("h", origin + 2001, 2000);
    key("up", origin + 2100, 2150);
    expect(letters()).toEqual([[7, 1000], [7, 2000]]);
  });

  it("uses matching epoch stamps and leaves a real hold visible through other keys", async () => {
    const { f, key, draw, letters, peek } = await classic();
    const start = f.window.performance.timeOrigin + 900;
    key("h", start, 1000);
    key("up", start + 100, 1310);
    expect(letters()).toEqual([[7, 900]]);
    key("h", 2000, 2000);
    draw(2280);
    key("o", 2280, 2300);
    expect(peek.hidden).toBe(false);
    key("up", 2320, 2320);
    expect(peek.hidden).toBe(true);
    expect(letters()).toEqual([[7, 900], [14, 2300]]);
  });

  it.each(["break", "defeat"] as const)("discards a pending tap on a %s frame", async phase => {
    const { f, key, draw, letters, peek } = await classic();
    key("h", 1000, 1000);
    f.handle.world()!.phase = phase;
    draw(1280);
    expect(peek.hidden).toBe(true);
    key("up", 1100, 1290);
    expect(letters()).toEqual([]);
  });
});

it("keeps the last Classic element across the menu and draws a different one on every restart", async () => {
  const page = createPageSession();
  page.previousElement = "fire";
  const f = await boot({ mode: "survival", arena: "open", souls: 1, seed: 1, four: FOUR, page });
  let previous: string | undefined = "fire";
  for (let i = 0; i < 10; ++i) {
    if (i) f.handle.restart();
    const element = f.handle.world()!.header.wordElement;
    expect(["fire", "ice", "thunder"]).toContain(element);
    expect(element).not.toBe(previous);
    expect(page.previousElement).toBe(element);
    expect(f.handle.replay()!.header.wordElement).toBe(element);
    previous = element;
  }
});
