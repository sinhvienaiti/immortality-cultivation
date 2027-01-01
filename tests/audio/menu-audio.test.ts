import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { RecordedCardAudio, SilentMixer, soundFor, createSoundHooks, createUiAudio, DEFAULT_SOUND_LEVELS } from "../../src/audio/hooks";
import { backlogCard, MENU_SOUNDS, soundCard } from "../../src/audio/catalog";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup() {
  vi.useFakeTimers();
  const win = new EventTarget() as Window;
  const rates: number[] = [];
  const start = vi.fn(), stop = vi.fn(), close = vi.fn();
  const fetch = vi.fn(async (file: string) => ({ ok: true, arrayBuffer: async () => file }));
  vi.stubGlobal("fetch", fetch);
  const decode = vi.fn(async (file: string) => ({ file, duration: .65 }));
  let resume!: () => void;
  const opened = vi.fn();
  const buses: { value: number }[] = [];
  vi.stubGlobal("AudioContext", class {
    state = "suspended";
    currentTime = 0;
    destination = {};
    constructor() { opened(); }
    decodeAudioData = decode;
    close = async () => { this.state = "closed"; close(); };
    resume() {
      return new Promise<void>(done => { resume = () => { this.state = "running"; done(); }; });
    }
    createGain() {
      const gain = { value: 1, cancelScheduledValues() {}, setTargetAtTime() {} };
      buses.push(gain);
      return { gain, connect() {}, disconnect() {} };
    }
    createBufferSource() {
      return { buffer: { file: "" }, playbackRate: { value: 1 }, start() { rates.push(this.playbackRate.value); start(this.buffer.file); },
        connect() {}, disconnect() {}, stop() { stop(this.buffer.file); } };
    }
  });
  const ui = createUiAudio(win, DEFAULT_SOUND_LEVELS, true, () => false);
  return { win, ui, rates, start, stop, close, opened, fetch, decode, buses,
    unlock: () => win.dispatchEvent(new Event("pointerdown")),
    resume: () => resume() };
}

it("defers previews and menu actions at idle, then plays the initiating cue once after resume", async () => {
  const t = setup();
  await vi.advanceTimersByTimeAsync(600);
  expect(t.opened).not.toHaveBeenCalled();
  expect(t.decode).not.toHaveBeenCalled();
  const ids = ["ui-back", "ui-confirm", "ui-reject", "ui-panel-open", "ui-panel-close", "ui-notify",
    "ui-skill-ready", "ui-cursor-move", "reward-tally-tick"];
  const files = ids.flatMap(id => (backlogCard(id) ?? soundCard(id))!.files!);
  expect(t.fetch.mock.calls.map(([file]) => file).sort()).toEqual(files.sort());
  t.unlock();
  t.ui.playUi("ui-panel-open");
  await vi.advanceTimersByTimeAsync(100);
  expect(t.start).not.toHaveBeenCalled();
  t.resume();
  await vi.advanceTimersByTimeAsync(0);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("ui-panel-open"));
  t.unlock();
  expect(t.opened).toHaveBeenCalledOnce();
  expect(t.fetch).toHaveBeenCalledTimes(files.length);
  expect(t.decode).toHaveBeenCalledTimes(files.length);
  t.ui.setLevels({ ...DEFAULT_SOUND_LEVELS, master: 50, ui: 30, voice: 60 });
  expect(t.buses.at(-1)?.value).toBe(.15);
  t.ui.preview("voice");
  await vi.advanceTimersByTimeAsync(0);
  expect(t.buses.at(-1)?.value).toBe(.3);
  t.ui.preview("keyboard");
  t.ui.preview("effects");
  await vi.advanceTimersByTimeAsync(0);
  expect(t.start.mock.calls.slice(1).map(([path]) => path)).toEqual([
    expect.stringContaining("scribe-voice"), expect.stringContaining("key-letter"), expect.stringContaining("/cast/"),
  ]);
  t.ui.setLevels({ ...DEFAULT_SOUND_LEVELS, muted: true });
  t.ui.preview("ui");
  t.ui.playUi("ui-back");
  expect(t.start).toHaveBeenCalledTimes(4);
  expect(t.buses[1]?.value).toBe(0);
  t.ui.dispose();
  expect(t.close).toHaveBeenCalledOnce();
});

it.each(["late", "muted", "disposed", "ready"])("handles a click before idle with delayed decoding (%s)", async mode => {
  const t = setup();
  t.decode.mockImplementation(async file => {
    await new Promise(resolve => setTimeout(resolve, mode === "late" ? 201 : 40));
    return { file, duration: .65 };
  });
  t.unlock();
  t.ui.playUi("ui-confirm");
  t.resume();
  if (mode === "muted") t.ui.setLevels({ ...DEFAULT_SOUND_LEVELS, muted: true });
  if (mode === "disposed") t.ui.dispose();
  await vi.advanceTimersByTimeAsync(600);
  expect(t.start).toHaveBeenCalledTimes(mode === "ready" ? 1 : 0);
  if (mode !== "disposed") t.ui.dispose();
  t.unlock();
  expect(t.opened).toHaveBeenCalledOnce();
  expect(t.close).toHaveBeenCalledOnce();
});

const actions = ["hover", "main-tab", "sub-tab", "select", "open", "close",
  "buy", "upgrade", "sell", "insufficient", "adjust", "equip"] as const;

it("registers twelve short paper and ink cues with different Ogg takes on the UI bus", () => {
  expect(Object.keys(MENU_SOUNDS).sort()).toEqual([...actions].sort());
  for (const name of actions) {
    const cue = MENU_SOUNDS[name];
    expect(soundCard(cue.id)).toBe(cue);
    expect(cue).toMatchObject({ bus: "ui", silent: false });
    expect(cue.lengthMs / cue.pitch[0]).toBeLessThanOrEqual(250);
    expect(cue.cooldownMs).toBeGreaterThanOrEqual(cue.lengthMs / cue.pitch[0]);
    expect(cue.files.length).toBeGreaterThanOrEqual(2);
    expect(cue.files.length).toBeLessThanOrEqual(3);
    const takes = cue.files.map(file => readFileSync("public" + file));
    for (const take of takes) expect(take.toString("ascii", 0, 4)).toBe("OggS");
    expect(takes[0]!.equals(takes[1]!)).toBe(false);
    if (name !== "hover") expect(cue.gainDb - MENU_SOUNDS.hover.gainDb).toBeGreaterThanOrEqual(9);
  }
});

it("keeps just the latest action during unlock, alternates recordings and respects mute and disposal", async () => {
  const t = setup();
  t.unlock();
  const { uiSound } = t.ui;
  uiSound("hover");
  uiSound("select");
  t.resume();
  await vi.advanceTimersByTimeAsync(1);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("/xs13/select-"));
  for (let i = 0; i < 30; i++) uiSound("select");
  expect(t.start).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(130);
  uiSound("select");
  expect(t.start).toHaveBeenCalledTimes(2);
  expect(t.start.mock.calls[1]![0]).not.toBe(t.start.mock.calls[0]![0]);
  for (const rate of t.rates) {
    expect(rate).toBeGreaterThanOrEqual(.985);
    expect(rate).toBeLessThanOrEqual(1.015);
  }
  t.ui.setLevels({ ...DEFAULT_SOUND_LEVELS, master: 50, ui: 20, effects: 0 });
  expect(t.buses[1]?.value).toBe(.1);
  for (const levels of [{ muted: true }, { master: 0 }, { ui: 0 }]) {
    t.ui.setLevels({ ...DEFAULT_SOUND_LEVELS, ...levels });
    uiSound("buy");
    expect(t.ui.mixer.log).not.toContain("menu-buy");
  }
  t.ui.setLevels(DEFAULT_SOUND_LEVELS);
  uiSound("buy");
  await vi.advanceTimersByTimeAsync(1);
  t.ui.dispose();
  await vi.advanceTimersByTimeAsync(500);
  uiSound("close");
  expect(t.start).toHaveBeenCalledTimes(3);
  expect(t.ui.mixer.log.at(-1)).toBe("menu-buy");
});

it("shares burst limits across actions and plays immediately without a match frame", () => {
  vi.useFakeTimers();
  const sink = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn() };
  const hooks = createSoundHooks({ audio: sink, reduced: () => true });
  for (let i = 0; i < 50; i++) {
    hooks.uiSound("hover");
    hooks.uiSound("adjust");
    hooks.uiSound("insufficient");
    hooks.uiSound("sell");
  }
  expect(hooks.mixer.log).toEqual(["menu-hover", "menu-adjust", "menu-insufficient"]);
  expect(sink.play).toHaveBeenLastCalledWith(MENU_SOUNDS.insufficient, { gainDb: -6 });
  vi.advanceTimersByTime(299);
  hooks.uiSound("insufficient");
  expect(sink.play).toHaveBeenCalledTimes(3);
  vi.advanceTimersByTime(1);
  hooks.uiSound("insufficient");
  expect(sink.play).toHaveBeenCalledTimes(4);
  hooks.setLevels({ ...DEFAULT_SOUND_LEVELS, ui: 0 });
  vi.advanceTimersByTime(500);
  hooks.uiSound("open");
  hooks.setLevels(DEFAULT_SOUND_LEVELS);
  hooks.dispose();
  hooks.uiSound("close");
  expect(sink.play).toHaveBeenCalledTimes(4);
});

it.each(actions)("plays both %s takes at the catalog trim and suppresses repeats within the cooldown", async name => {
  const t = setup();
  t.unlock();
  t.resume();
  await vi.advanceTimersByTimeAsync(1);
  const cue = MENU_SOUNDS[name];
  t.ui.uiSound(name);
  await vi.advanceTimersByTimeAsync(cue.cooldownMs - 1);
  t.ui.uiSound(name);
  expect(t.start).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  t.ui.uiSound(name);
  expect(t.start.mock.calls.map(([file]) => file).sort()).toEqual([...cue.files].sort());
  expect(t.buses[0]!.value).toBeCloseTo(10 ** (cue.gainDb / 20));
  expect(t.ui.mixer.stats.byBus.ui).toBe(2);
  t.ui.dispose();
});

it("xg44 cancels a queued menu action across mute and unmute during unlock", async () => {
  const t = setup();
  t.unlock();
  t.ui.uiSound("sell");
  t.ui.setLevels({ ...DEFAULT_SOUND_LEVELS, muted: true });
  await vi.advanceTimersByTimeAsync(80);
  t.ui.setLevels(DEFAULT_SOUND_LEVELS);
  t.resume();
  await vi.advanceTimersByTimeAsync(1);
  expect(t.start).not.toHaveBeenCalled();
  t.ui.uiSound("hover");
  await vi.advanceTimersByTimeAsync(250);
  t.ui.uiSound("open");
  await vi.advanceTimersByTimeAsync(1);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("/xs13/open-"));
  t.ui.dispose();
});

it.each(["menu", "battle"])("xg54 plays the first slow Settings voice sample once in %s", async mode => {
  const t = setup();
  const battle = mode === "battle" ? createSoundHooks({ deferBoss: true }) : undefined;
  const settings = battle ?? t.ui;
  t.fetch.mockImplementation(async file => {
    if (file.includes("scribe-voice")) await new Promise(resolve => setTimeout(resolve, 1800));
    return { ok: true, arrayBuffer: async () => file };
  });
  if (battle) vi.stubGlobal("window", t.win);
  if (battle) { t.ui.dispose(); void battle.preloadBoss?.(); }
  t.unlock();
  t.resume();
  settings.preview("voice");
  await vi.advanceTimersByTimeAsync(500);
  expect(t.start).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1700);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("scribe-voice"));
  const files = t.decode.mock.calls.map(([file]) => file).filter(file => file.includes("scribe-voice"));
  expect(files.length).toBe(new Set(files).size);
  battle?.dispose();
  t.ui.dispose();
});

it("xg54 retries menu files after an offline idle read, without playing stale clicks", async () => {
  const t = setup();
  t.fetch.mockImplementation(async file => ({ ok: !file.includes("ui-confirm"), arrayBuffer: async () => file }));
  await vi.advanceTimersByTimeAsync(600);
  t.unlock();
  t.resume();
  t.ui.playUi("ui-confirm");
  await vi.advanceTimersByTimeAsync(300);
  t.fetch.mockImplementation(async file => ({ ok: true, arrayBuffer: async () => file }));
  t.ui.playUi("ui-confirm");
  await vi.advanceTimersByTimeAsync(10);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("ui-confirm"));
  t.ui.dispose();
});

it.each(["repeat", "mute", "dispose"])("xg54 cancels superseded slow voice previews (%s)", async mode => {
  const t = setup();
  t.decode.mockImplementation(async file => {
    await new Promise(resolve => setTimeout(resolve, 900));
    return { file, duration: .65 };
  });
  t.unlock();
  t.resume();
  t.ui.preview("voice");
  await vi.advanceTimersByTimeAsync(400);
  if (mode === "repeat") t.ui.preview("voice");
  if (mode === "dispose") t.ui.dispose();
  if (mode === "mute") {
    t.ui.setLevels({ ...DEFAULT_SOUND_LEVELS, voice: 0 });
    t.ui.setLevels(DEFAULT_SOUND_LEVELS);
  }
  await vi.advanceTimersByTimeAsync(800);
  expect(t.start).toHaveBeenCalledTimes(mode === "repeat" ? 1 : 0);
  if (mode !== "dispose") t.ui.dispose();
});

it("xg54 starts the battle preview as soon as one variant decodes", async () => {
  const t = setup();
  vi.stubGlobal("window", t.win);
  t.ui.dispose();
  const battle = createSoundHooks({ deferBoss: true });
  let takes = 0;
  t.fetch.mockImplementation(async file => {
    if (file.includes("scribe-voice")) await new Promise(resolve => setTimeout(resolve, ++takes === 1 ? 500 : 3000));
    return { ok: true, arrayBuffer: async () => file };
  });
  void battle.preloadBoss?.();
  t.unlock();
  t.resume();
  battle.preview("voice");
  await vi.advanceTimersByTimeAsync(800);
  expect(t.start).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(3300);
  expect(t.start).toHaveBeenCalledOnce();
  battle.dispose();
});

it("xg54 retries an offline idle read on the very first gesture after reconnect", async () => {
  const t = setup();
  t.fetch.mockImplementation(async file => ({ ok: false, arrayBuffer: async () => file }));
  await vi.advanceTimersByTimeAsync(600);
  t.fetch.mockImplementation(async file => ({ ok: true, arrayBuffer: async () => file }));
  t.unlock();
  t.ui.playUi("ui-confirm");
  t.resume();
  await vi.advanceTimersByTimeAsync(50);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("ui-confirm"));
  t.ui.dispose();
});

it("opens Word Garden without menu reads and still plays its first key and confirmation", async () => {
  const t = setup();
  t.ui.dispose();
  const study = createUiAudio(t.win, DEFAULT_SOUND_LEVELS, true, () => false, false, "study");
  await vi.advanceTimersByTimeAsync(600);
  expect(t.fetch).not.toHaveBeenCalled();
  t.unlock();
  study.studyKey(false);
  t.resume();
  await vi.advanceTimersByTimeAsync(10);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("key-letter"));
  study.playUi("ui-confirm");
  await vi.advanceTimersByTimeAsync(10);
  expect(t.start).toHaveBeenLastCalledWith(expect.stringContaining("ui-confirm"));
  expect(t.fetch.mock.calls.every(([file]) => /key-letter|ui-confirm/.test(file))).toBe(true);
  study.dispose();
});

it("keeps borrowed takes and defers boss and trial audio until their loaders run", async () => {
  const t = setup();
  t.ui.dispose();
  const audio = new RecordedCardAudio(undefined, t.win, undefined, true);
  const requested = (name: string) => t.fetch.mock.calls.some(([file]) => file.includes(name));
  audio.preload();
  await audio.preloadSkills(["hoi-kiem-ho-than"]);
  await vi.advanceTimersByTimeAsync(20);
  for (const name of ["trial-key", "talisman-burn", "flyby-ice"]) expect(requested(name)).toBe(true);
  for (const name of ["meditation-", "realm-open", "flyby-fire", "buddha-palm"]) expect(requested(name)).toBe(false);
  await audio.preloadSkills(["nhu-lai"]);
  expect(requested("buddha-palm")).toBe(true);
  expect(requested("realm-open")).toBe(false);
  await audio.preloadSkills([], true);
  expect(requested("realm-open")).toBe(true);
  expect(requested("flyby-fire")).toBe(false);
  await audio.preloadBoss();
  expect(requested("flyby-fire")).toBe(true);
  const paths = t.fetch.mock.calls.map(([file]) => file);
  expect(new Set(paths).size).toBe(paths.length);
  audio.dispose();
});

it("plays the first combat take immediately and loads its variations only once", async () => {
  const t = setup();
  t.ui.dispose();
  const card = soundCard("hero-hit")!;
  const reads = () => t.fetch.mock.calls.filter(([url]) => card.files!.includes(url));
  const audio = new RecordedCardAudio(undefined, t.win, () => 0, true);
  audio.preload();
  t.unlock();
  t.resume();
  await vi.advanceTimersByTimeAsync(50);
  expect(reads()).toHaveLength(1);
  audio.play(card);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(card.files![0]);
  await vi.advanceTimersByTimeAsync(10);
  audio.play(card);
  expect(t.start).toHaveBeenLastCalledWith(card.files![1]);
  expect(reads()).toHaveLength(card.files!.length);
  audio.dispose();
});

// The mixer counts admitted requests even if the recording is unavailable.
// Observe the source itself, and hold an unrelated preload across every probe.
const hit = soundFor({ type: "player-hit", tick: 1, seat: 0, amount: 1, blocked: false, x: 0, z: 0 }, 0)!;
const hits = soundCard(hit)!.files!;
const shortKeys = soundCard("key-word")!.shortFiles!;
const drain = () => vi.advanceTimersByTimeAsync(0);

async function firstMatch(fault: "none" | "transfer" | "decode" | "offline", pool = hits, hold = false) {
  const t = setup();
  t.ui.dispose();
  const audio = new RecordedCardAudio(undefined, t.win, () => 0, true);
  const mixer = new SilentMixer(undefined, audio);
  const other = soundCard("hero-block")!.files![0]!;
  let releaseOther!: () => void, releaseTakes!: () => void;
  const stalled = new Promise<void>(done => { releaseOther = done; });
  const delayed = new Promise<void>(done => { releaseTakes = done; });
  let online = false;
  t.fetch.mockImplementation(async file => {
    if (file === other) await stalled;
    if (!online && (fault === "offline" || (fault === "transfer" && file === pool[0]))) {
      throw new TypeError("offline");
    }
    return { ok: true, arrayBuffer: async () => file };
  });
  t.decode.mockImplementation(async file => {
    if (fault === "decode" && file === pool[0]) throw new Error("decode");
    if (hold && pool.includes(file) && file !== pool[0]) await delayed;
    return { file, duration: .65, numberOfChannels: 1, length: 31200, getChannelData: () => [0] };
  });
  audio.preload();
  t.unlock();
  t.resume();
  await drain();
  expect(t.fetch).toHaveBeenCalledWith(other, expect.anything());
  expect(t.decode).not.toHaveBeenCalledWith(other);
  const counts = () => pool.map(file => [t.fetch, t.decode, t.start].map(
    spy => spy.mock.calls.filter(([url]) => url === file).length));
  const reconnect = async () => {
    online = true;
    t.win.dispatchEvent(new Event("online"));
    t.win.dispatchEvent(new Event("online"));
    await drain();
  };
  return { ...t, audio, mixer, counts, reconnect, releaseOther, releaseTakes };
}

it.each(["none", "transfer", "decode"] as const)("xg116 readies the first hit independently of another stalled cue (%s)", async fault => {
  const t = await firstMatch(fault);
  const normal = fault === "none";
  const first = normal ? hits[0] : hits[1];
  expect.soft(t.counts()).toEqual(normal ? [[1, 1, 0], [0, 0, 0], [0, 0, 0]]
    : [[1, Number(fault === "decode"), 0], [1, 1, 0], [1, 1, 0]]);
  t.mixer.play(hit, 0);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(first);
  expect(t.mixer.lastPlayback?.isActive?.()).toBe(true);
  await drain();
  t.releaseOther();
  await t.reconnect();
  expect(t.start).toHaveBeenCalledOnce();
  t.mixer.play(hit, 200);
  expect(t.start.mock.calls.map(([url]) => url)).toEqual([first, normal ? hits[1] : fault === "transfer" ? hits[0] : hits[2]]);
  expect(t.counts().map(([reads, decodes]) => [reads, decodes])).toEqual([[fault === "transfer" ? 2 : 1, 1], [1, 1], [1, 1]]);
  t.audio.dispose();
});

it.each(["transfer", "decode"] as const)("xg116 drops unready hits without interrupting the word or key (%s)", async fault => {
  const t = await firstMatch(fault, hits, true);
  const bank = t.audio.bank!;
  bank.warm(["about"], 1);
  await drain();
  const voice = bank.play(bank.find("about", 1)!, 0, vi.fn());
  t.mixer.play("key-letter", 0);
  const key = t.mixer.lastPlayback!;
  t.mixer.play(hit, 0);
  expect(t.mixer.lastPlayback).toBeUndefined();
  t.releaseTakes();
  await drain();
  expect(t.start.mock.calls.map(([file]) => file)).toEqual([expect.stringContaining("/words/about-100"), expect.stringContaining("key-letter")]);
  t.mixer.play(hit, 200);
  expect(t.start).toHaveBeenLastCalledWith(hits[1]);
  await t.reconnect();
  t.releaseOther();
  await drain();
  expect(t.start).toHaveBeenCalledTimes(3);
  t.mixer.play(hit, 400);
  expect(t.counts()).toEqual(fault === "transfer" ? [[2, 1, 1], [1, 1, 1], [1, 1, 0]] : [[1, 1, 0], [1, 1, 1], [1, 1, 1]]);
  expect(t.stop).not.toHaveBeenCalled();
  expect([voice.isActive?.(), key.isActive?.()]).toEqual([true, true]);
  t.audio.dispose();
});

it.each(["none", "transfer", "decode"] as const)("xg116 keeps short key tails independent of full tails (%s)", async fault => {
  const t = await firstMatch(fault, shortKeys, true);
  t.mixer.play("key-word", 0, { shortTail: true });
  expect(t.start).toHaveBeenCalledTimes(fault === "none" ? 1 : 0);
  t.mixer.play("key-word", 200);
  expect(t.start).toHaveBeenLastCalledWith(soundCard("key-word")!.files![0]);
  t.releaseTakes();
  await drain();
  expect(t.start).toHaveBeenCalledTimes(fault === "none" ? 2 : 1);
  t.mixer.play("key-word", 400, { shortTail: true });
  expect(t.start).toHaveBeenLastCalledWith(shortKeys[1]);
  await t.reconnect();
  t.releaseOther();
  await drain();
  t.mixer.play("key-word", 600, { shortTail: true });
  expect(t.counts()).toEqual([[fault === "transfer" ? 2 : 1, 1, fault === "none" ? 2 : fault === "transfer" ? 1 : 0],
    [1, 1, 1], [1, 1, Number(fault === "decode")], [1, 1, 0]]);
  t.audio.dispose();
});

it("xg116 retries only interrupted transfers on reconnect and never replays the offline hit", async () => {
  const t = await firstMatch("offline");
  t.mixer.play(hit, 0);
  await drain();
  expect(t.counts()).toEqual(hits.map(() => [1, 0, 0]));
  await t.reconnect();
  t.releaseOther();
  await drain();
  expect(t.counts()).toEqual(hits.map(() => [2, 1, 0]));
  t.mixer.play(hit, 200);
  expect(t.start).toHaveBeenCalledExactlyOnceWith(hits[0]);
  t.audio.dispose();
});

it.each(["mute", "dispose"])("xg116 never revives an old hit across %s during decoding", async mode => {
  const t = await firstMatch("transfer", hits, true);
  t.mixer.play("key-letter", 0);
  const typing = t.buses.at(-1)!;
  expect(typing.value).toBe(1);
  t.mixer.play(hit, 0);
  if (mode === "dispose") t.audio.dispose();
  else {
    t.audio.setLevels({ ...DEFAULT_SOUND_LEVELS, muted: true });
    expect(typing.value).toBe(0);
  }
  t.releaseTakes();
  t.releaseOther();
  await t.reconnect();
  if (mode === "mute") {
    expect(typing.value).toBe(0);
    t.audio.setLevels(DEFAULT_SOUND_LEVELS);
    expect(typing.value).toBe(1);
  }
  expect(t.start).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("key-letter"));
  t.mixer.play(hit, 200);
  expect(t.counts()).toEqual([[mode === "mute" ? 2 : 1, Number(mode === "mute"), Number(mode === "mute")], [1, 1, 0], [1, 1, 0]]);
  if (mode === "mute") t.audio.dispose();
  expect(t.close).toHaveBeenCalledOnce();
});
