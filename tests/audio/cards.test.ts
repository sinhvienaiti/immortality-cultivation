import { waitForReady } from "../limits";
import { BACKLOG_SOUNDS, CALLOUT_SOUNDS } from "../../src/audio/catalog";
import { COMPONENT_SOUNDS } from "../../src/audio/skill-library";
import { ARRAY_SOUNDS } from "../../src/audio/sword-array-v3";
import { GUARD_SOUNDS } from "../../src/audio/sword-guard-r16";
import { GUARD_V17_SOUNDS } from "../../src/audio/sword-guard-v17";
import { ICE_METEOR_SOUNDS } from "../../src/audio/ice-meteor-v13";
import { BEAST_SOUNDS, METEOR_SOUNDS, VOID_SOUNDS, BELL_SOUNDS, EARTH_SOUNDS, WATER_SOUNDS, SWORD_RAIN_SOUNDS, BUDDHA_PALM_SOUNDS, ONE_THOUGHT_SOUNDS, TEMPEST_PALMS_SOUNDS, FLAME_DECREE_SOUNDS, BLOOD_MOON_SOUNDS, FIRE_SEA_SOUNDS, ForgeCues } from "../../src/audio/forge";
import { VAN_SOUNDS } from "../../src/audio/van-kiem-v13";
import { CRESCENT_SOUNDS } from "../../src/audio/crescent-w1";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { soundCard, SOUNDS } from "../../src/audio/catalog";
import { createSoundHooks, RecordedCardAudio, SilentMixer, soundFor } from "../../src/audio/hooks";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { CardId, EventOf, LocalState, World } from "../../src/content/types";
import { createWorld } from "../../src/sim/world";
import { hashWorldHex } from "../../src/sim/hash";
import { testHeader } from "../local/fakes";

const IDS = ["card-reveal-common", "card-reveal-rare", "card-reveal-legendary", "card-pick", "card-renew", "card-pass", "proc-burn", "proc-chain", "proc-shield", "proc-heal"];
const info: FrameInfo = { dt: 1 / 60, worldDt: 1 / 60, alpha: 0, now: 1000, local: {} as LocalState };
const offer = (ids: EventOf<"card-offer">["ids"], seat = 0): EventOf<"card-offer"> => ({ type: "card-offer", tick: 1, seat, pick: 1, ids, words: [
  { wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" },
], renewsThisBreak: 0 });

describe("558 recorded wave-card library", () => {
  it("has four distinct recorded OGG files per cue, exact source hashes and prompts", () => {
    const root = "public/assets/immortality-cultivation/audio/sfx/cards/";
    const manifest = JSON.parse(readFileSync(root + "manifest.json", "utf8"));
    expect(Object.keys(manifest.sounds).sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      const card = soundCard(id)!;
      const entries = manifest.sounds[id] as { file: string; sha256: string; duration: number; lufsM: number; truePeakDb: number;
        dcPercent: number; onsetMs: number; sources: { file: string; sha256: string; rawClipGate: string }[] }[];
      expect(card.files).toHaveLength(4);
      expect(new Set(entries.map(e => e.sha256)).size).toBe(4);
      for (const [i, e] of entries.entries()) {
        expect(card.files![i]).toBe("/assets/immortality-cultivation/audio/sfx/cards/" + e.file);
        const data = readFileSync(root + e.file);
        expect(data.subarray(0, 4).toString()).toBe("OggS");
        expect(data.includes(Buffer.from("vorbis"))).toBe(true);
        expect(createHash("sha256").update(data).digest("hex")).toBe(e.sha256);
        expect(e.duration * 1000).toBe(card.lengthMs);
        expect(e.lufsM).toBeGreaterThanOrEqual(-20.5);
        expect(e.lufsM).toBeLessThanOrEqual(-19.5);
        expect(e.truePeakDb).toBeLessThanOrEqual(-1);
        expect(e.dcPercent).toBeLessThan(.1);
        expect(e.onsetMs).toBeLessThanOrEqual(2);
        const limit = id.startsWith("proc-") ? .5 : id.startsWith("card-reveal-") ? 1.2 : .8;
        expect(e.duration / .97).toBeLessThanOrEqual(limit);
        const prompt = readFileSync(root + e.file.replace(".ogg", ".prompt.txt"), "utf8");
        expect(prompt).toContain("Adobe Firefly");
        for (const source of e.sources) {
          expect(source.rawClipGate).toBe("PASS");
          expect(manifest.excludedSources.map((s: { file: string }) => s.file)).not.toContain(source.file);
          expect(createHash("sha256").update(readFileSync(source.file)).digest("hex")).toBe(source.sha256);
          expect(prompt).toContain(source.file.replace(".wav", ".prompt.txt"));
        }
      }
    }
  });
});

describe("558 event routing", () => {
  it.each([
    [["jade-dew", "piercing-thread", "iron-skin"], "common"],
    [["jade-dew", "arcing-qi", "iron-skin"], "rare"],
    [["grand-lexicon", "arcing-qi", "iron-skin"], "legendary"],
  ] as const)("reveals by the highest rarity in %j", (ids, rarity) => {
    expect(soundFor(offer([...ids]), 0)).toBe("card-reveal-" + rarity);
    expect(soundFor(offer([...ids], 1), 0)).toBeNull();
  });

  it("routes the command acknowledgements once and ignores other seats", () => {
    const events = [
      { tick: 1, type: "card-pick", seat: 0, pick: 1, id: "jade-dew", wordId: "river" },
      { tick: 1, type: "card-renew", seat: 0, pick: 1, cost: 25, renewsTotal: 1, renewsThisBreak: 1 },
      { tick: 1, type: "card-pass", seat: 0, pick: 1, linhSa: 30 },
    ] as const;
    for (const event of events) {
      expect(soundFor(event, 0)).toBe(event.type);
      expect(soundFor({ ...event, seat: 1 }, 0)).toBeNull();
    }
  });

  it.each([
    ["ember-ink", "burn"], ["arcing-qi", "chain"], ["storm-verse", "chain"],
    ["rhythm-step", "shield"], ["unbroken-barrier", "shield"], ["golden-body-seal", "shield"], ["eternal-flow", "shield"],
    ["jade-dew", "heal"], ["blood-drinker", "heal"], ["rest-pavilion", "heal"],
  ] as const)("maps real C4 kind %s to proc-%s", (kind, suffix) => {
    expect(soundFor({ type: "card-proc", seat: 0, tick: 1, kind }, 0)).toBe("proc-" + suffix);
    expect(soundFor({ type: "card-proc", seat: 1, tick: 1, kind }, 0)).toBeNull();
  });

  it.each([[false, 12], [true, 18]] as const)("keeps passive modifiers silent and groups shield reports (reduced=%s, gap=%i ticks)", (reduced, gap) => {
    expect(soundFor({ type: "card-proc", seat: 0, tick: 1, kind: "piercing-thread" }, 0)).toBeNull();
    const world = createWorld(stage, 1, testHeader({ mode: "survival" }));
    const hooks = createSoundHooks({ audio: false, reduced: () => reduced });
    const proc = (kind: CardId, tick = 1): EventOf<"card-proc"> => ({ type: "card-proc", tick, kind, seat: 0 });
    hooks.onEvents([proc("rhythm-step"), proc("unbroken-barrier")], world);
    hooks.onEvents([proc("rhythm-step")], world);
    hooks.frame(world, info); hooks.frame(world, info);
    expect(hooks.mixer.log).toEqual(["proc-shield"]);
    hooks.onEvents([proc("rhythm-step", 2)], world); hooks.frame(world, { ...info, now: 1020 });
    expect(hooks.mixer.log).toEqual(["proc-shield"]);
    // A suppressed report must not restart the quiet interval measured from tick 1.
    hooks.onEvents([proc("unbroken-barrier", gap)], world); hooks.frame(world, { ...info, now: 1600 });
    expect(hooks.mixer.log).toEqual(["proc-shield"]);
    hooks.onEvents([proc("rhythm-step", gap + 1)], world); hooks.frame(world, { ...info, now: 1620 });
    expect(hooks.mixer.log).toEqual(["proc-shield", "proc-shield"]);
    hooks.dispose();
  });

  it("shares the typing ids for view-owned card letters without changing heart state or hash", () => {
    const heart = createWorld(stage, 1, testHeader());
    const before = hashWorldHex(heart);
    const audio = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn() };
    const hooks = createSoundHooks({ audio });
    hooks.typedCardLetter(); hooks.typedCardLetter(true);
    hooks.onEvents([], heart); hooks.frame(heart, info);
    expect(hooks.mixer.log).toEqual(["key-letter", "key-wrong"]);
    expect(audio.preload).toHaveBeenCalled();
    expect(heart).not.toHaveProperty("cards"); expect(heart).not.toHaveProperty("cardOffer");
    expect(hashWorldHex(heart)).toBe(before);
    hooks.dispose();
  });

  it("stops a stolen recorded voice and releases all voices on disposal", () => {
    const stop = vi.fn();
    const mixer = new SilentMixer(1, { preload() {}, play: () => stop, dispose() {} });
    expect(mixer.play("proc-burn", 0)).toBe(true);
    expect(mixer.play("card-pick", 10)).toBe(true);
    expect(stop).toHaveBeenCalledTimes(1);
    mixer.dispose(); expect(stop).toHaveBeenCalledTimes(2);
    expect(mixer.active(10)).toBe(0);
  });
});

class FakeContext {
  state = "suspended";
  currentTime = 2;
  destination = {};
  sources: { buffer: unknown; playbackRate: { value: number }; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; onended?: () => void }[] = [];
  gains: { gain: { value: number; cancelScheduledValues: ReturnType<typeof vi.fn>; setTargetAtTime: ReturnType<typeof vi.fn> }; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
  decodeAudioData = vi.fn(async (_data: ArrayBuffer) => ({ duration: .46 }));
  resume = vi.fn(async () => { this.state = "running"; });
  close = vi.fn(async () => { this.state = "closed"; });
  createBufferSource() {
    const source = { buffer: null as unknown, playbackRate: { value: 1 }, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    this.sources.push(source); return source;
  }
  createGain() {
    const gain = { gain: { value: 1, cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
    this.gains.push(gain); return gain;
  }
}
afterEach(() => vi.unstubAllGlobals());

describe("558 recorded playback lifecycle", () => {
  function setup(random = () => 0) {
    const ctx = new FakeContext(), gestures = new EventTarget();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    const player = new RecordedCardAudio(() => ctx as unknown as AudioContext, gestures, random);
    player.preload();
    return { player, ctx, gestures };
  }
  it("preloads the 40 card, 55 realm and 20 key files, resumes on gesture, skips locked cues and never replays them late", async () => {
    const { player, ctx, gestures } = setup();
    player.preload();
    expect(fetch).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...GUARD_V17_SOUNDS.filter(card => card.id.startsWith("sword-guard-v17:")), ...ICE_METEOR_SOUNDS, ...VAN_SOUNDS, ...BEAST_SOUNDS, ...METEOR_SOUNDS, ...VOID_SOUNDS, ...BELL_SOUNDS, ...EARTH_SOUNDS, ...WATER_SOUNDS, ...FIRE_SEA_SOUNDS, ...BLOOD_MOON_SOUNDS, ...FLAME_DECREE_SOUNDS, ...ONE_THOUGHT_SOUNDS, ...TEMPEST_PALMS_SOUNDS, ...SWORD_RAIN_SOUNDS, ...BUDDHA_PALM_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0));
    await waitForReady(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...GUARD_V17_SOUNDS.filter(card => card.id.startsWith("sword-guard-v17:")), ...ICE_METEOR_SOUNDS, ...VAN_SOUNDS, ...BEAST_SOUNDS, ...METEOR_SOUNDS, ...VOID_SOUNDS, ...BELL_SOUNDS, ...EARTH_SOUNDS, ...WATER_SOUNDS, ...FIRE_SEA_SOUNDS, ...BLOOD_MOON_SOUNDS, ...FLAME_DECREE_SOUNDS, ...ONE_THOUGHT_SOUNDS, ...TEMPEST_PALMS_SOUNDS, ...SWORD_RAIN_SOUNDS, ...BUDDHA_PALM_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0)));
    player.play(soundCard("card-pick")!);
    expect(ctx.sources).toHaveLength(0);
    gestures.dispatchEvent(new Event("keydown"));
    await waitForReady(() => expect(ctx.resume).toHaveBeenCalledTimes(1));
    expect(ctx.sources).toHaveLength(0);
    player.play(soundCard("card-pick")!);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0]!.start).toHaveBeenCalledWith(2);
    player.play(soundCard("key-letter")!);
    expect(ctx.sources).toHaveLength(2);
    player.dispose();
    for (const source of ctx.sources) expect(source.stop).toHaveBeenCalledOnce(); expect(ctx.close).toHaveBeenCalledOnce();
    gestures.dispatchEvent(new Event("pointerdown")); expect(ctx.resume).toHaveBeenCalledTimes(1);
  });
  it("makes new one-shot nodes, avoids an immediate repeat and confines pitch to ±3%", async () => {
    let next = 0;
    const { player, ctx, gestures } = setup(() => next);
    await waitForReady(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...GUARD_V17_SOUNDS.filter(card => card.id.startsWith("sword-guard-v17:")), ...ICE_METEOR_SOUNDS, ...VAN_SOUNDS, ...BEAST_SOUNDS, ...METEOR_SOUNDS, ...VOID_SOUNDS, ...BELL_SOUNDS, ...EARTH_SOUNDS, ...WATER_SOUNDS, ...FIRE_SEA_SOUNDS, ...BLOOD_MOON_SOUNDS, ...FLAME_DECREE_SOUNDS, ...ONE_THOUGHT_SOUNDS, ...TEMPEST_PALMS_SOUNDS, ...SWORD_RAIN_SOUNDS, ...BUDDHA_PALM_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0)));
    gestures.dispatchEvent(new Event("pointerdown"));
    player.play(soundCard("proc-burn")!);
    next = 1 - Number.EPSILON;
    player.play(soundCard("proc-burn")!);
    expect(ctx.sources[0]).not.toBe(ctx.sources[1]);
    expect(ctx.sources[0]!.buffer).not.toBe(ctx.sources[1]!.buffer);
    expect(ctx.sources.map(s => s.playbackRate.value)).toEqual([.97, 1.03]);
    expect(ctx.gains[0]!.gain.value).toBeCloseTo(10 ** (-10 / 20));
    player.dispose();
  });
  it("preloads and uses all four fire/ash takes without adjacent repeats at ±3% pitch", async () => {
    let next = 0;
    const { player, ctx, gestures } = setup(() => next);
    await waitForReady(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...GUARD_V17_SOUNDS.filter(card => card.id.startsWith("sword-guard-v17:")), ...ICE_METEOR_SOUNDS, ...VAN_SOUNDS, ...BEAST_SOUNDS, ...METEOR_SOUNDS, ...VOID_SOUNDS, ...BELL_SOUNDS, ...EARTH_SOUNDS, ...WATER_SOUNDS, ...FIRE_SEA_SOUNDS, ...BLOOD_MOON_SOUNDS, ...FLAME_DECREE_SOUNDS, ...ONE_THOUGHT_SOUNDS, ...TEMPEST_PALMS_SOUNDS, ...SWORD_RAIN_SOUNDS, ...BUDDHA_PALM_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0)));
    gestures.dispatchEvent(new Event("pointerdown"));
    const takes: { file: string; rate: number }[] = [];
    player.onTake = take => takes.push(take);
    for (const id of ["component:cast-fire", "component:cast-ash"]) {
      const card = COMPONENT_SOUNDS.find(card => card.id === id)!;
      for (const value of [0, .34, 1 - Number.EPSILON, 0, 0]) { next = value; player.play(card); }
      const group = takes.slice(-5);
      expect(new Set(group.map(t => t.file)).size).toBe(4);
      for (let i = 0; i < group.length; i++) {
        expect(group[i]!.rate).toBeGreaterThanOrEqual(.97); expect(group[i]!.rate).toBeLessThanOrEqual(1.03);
        if (i) expect(group[i]!.file).not.toBe(group[i - 1]!.file);
      }
    }
    player.dispose();
  });
  it("handles missing files and aborted loads without any alternate sound source", async () => {
    const { player, ctx, gestures } = setup();
    player.dispose();
    await new Promise(resolve => setTimeout(resolve, 0));
    gestures.dispatchEvent(new Event("keydown"));
    expect(ctx.resume).not.toHaveBeenCalled();
    expect(player.play(soundCard("card-pick")!)).toBeUndefined();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false })));
    const missing = new RecordedCardAudio(() => ctx as unknown as AudioContext, gestures);
    missing.preload();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(missing.play(soundCard("card-pick")!)).toBeUndefined();
    missing.dispose();
    expect(SOUNDS.filter(c => c.files).every(c => !c.silent)).toBe(true);
  });
});

it("Heaven Bell fits its 97 film cues and the 14 of the minute it stands into the low voice budget, including the fist and the returning pearl", () => {
  const mixer = new SilentMixer(16, {
    preload() {}, dispose() {},
    play(card, options) {
      const durationMs = Math.min(card.lengthMs, (options?.duration ?? Infinity) * 1000) / (options?.rate ?? 1);
      return Object.assign(() => {}, { durationMs });
    },
  });
  const cues = new ForgeCues("chuong-ho-the"), ticks: number[] = [];
  cues.onEvent({ stage: "forge-cast", castId: 1, castTick: 0, x: 0, z: 0, toX: 0, toZ: 0 });
  for (let tick = 0; tick <= 3808; tick++) for (const cue of cues.advance(tick)) {
    expect(cue.id).toMatch(/^heaven-bell:/);
    mixer.play(cue.id, tick * 1000 / 60, cue);
    ticks.push(tick);
  }
  expect(ticks.filter(t => t === 3599)).toHaveLength(7);
  expect(ticks.filter(t => t > 155 && t < 3374)).toEqual([750, 750, 1350, 1350, 1950, 1950, 2550, 2550, 3134, 3134, 3194, 3254, 3254, 3320]);
  expect(ticks.at(-1)).toBe(3784);
  expect(mixer.stats).toMatchObject({ requested: 111, voiced: 111, dropped: 0 });
  // A blow it stops: a short toll, three in a second at most, a heavy one deeper; nothing before it stands or once the siege is on.
  cues.clear(); cues.onEvent({ stage: "forge-cast", castId: 2, castTick: 0, x: 0, z: 0, toX: 0, toZ: 0 });
  expect(cues.blocked(100, true)).toEqual([]);
  let rang = 0; for (let tick = 1200; tick < 1260; tick++) if (cues.blocked(tick, false).length) rang++;
  expect(rang).toBe(3);
  expect(cues.blocked(1400, true)).toHaveLength(2); expect(cues.blocked(1500, false)[0]!.gainDb).toBeLessThan(cues.blocked(1600, true)[1]!.gainDb);
  expect(cues.blocked(3400, true)).toEqual([]);
});

it("plays all 32 Earthsplitter cues on the film clock within the low voice budget", () => {
  const mixer = new SilentMixer(16, {
    preload() {}, dispose() {},
    play(card, options) {
      const durationMs = Math.min(card.lengthMs, (options?.duration ?? Infinity) * 1000) / (options?.rate ?? 1);
      return Object.assign(() => {}, { durationMs });
    },
  });
  const cues = new ForgeCues("kiem-tho"), major: number[] = [], ticks: number[] = [];
  cues.onEvent({ stage: "forge-cast", castId: 1, castTick: 0, x: 0, z: 0, toX: 0, toZ: -10530 });
  for (let tick = 0; tick <= 507; tick++) for (const cue of cues.advance(tick)) {
    expect(cue.id).toMatch(/^earthsplitter:/);
    mixer.play(cue.id, tick * 1000 / 60, cue);
    ticks.push(tick);
    if (cue.major) major.push(tick);
  }
  expect(major).toEqual([240, 240, 240, 241]);
  expect(ticks).toEqual([0, 1, 8, 26, 59, 90, 104, 133, 137, 137, 137, 141, 143, 153, 174, 193, 194,
    240, 240, 240, 241, 274, 281, 282, 290, 296, 296, 308, 335, 408, 446, 466]);
  expect(mixer.stats).toMatchObject({ requested: 32, voiced: 32, dropped: 0 });
});

it("plays the 31 Tidebreaker film cues and the spill at 4.95 s within the low voice budget", () => {
  const mixer = new SilentMixer(16, {
    preload() {}, dispose() {},
    play(card, options) {
      const durationMs = Math.min(card.lengthMs, (options?.duration ?? Infinity) * 1000) / (options?.rate ?? 1);
      return Object.assign(() => {}, { durationMs });
    },
  });
  const cues = new ForgeCues("kiem-thuy"), major: number[] = [], ticks: number[] = [];
  cues.onEvent({ stage: "forge-cast", castId: 1, castTick: 0, x: 0, z: 0, toX: 0, toZ: -7150 });
  for (let tick = 0; tick <= 492; tick++) for (const cue of cues.advance(tick)) {
    expect(cue.id).toMatch(/^tidebreaker:/);
    if (tick === 297) expect(cue.id).toBe("tidebreaker:water-wave-2");
    mixer.play(cue.id, tick * 1000 / 60, cue);
    ticks.push(tick);
    if (cue.major) major.push(tick);
  }
  expect(major).toEqual([145, 145, 145, 145, 145]);
  expect(ticks).toEqual([1, 10, 18, 25, 55, 62, 68, 74, 76, 82, 92, 102, 141, 145, 145, 145, 145, 145,
    149, 153, 220, 236, 238, 241, 264, 265, 273, 295, 297, 347, 354, 444]);
  expect(mixer.stats).toMatchObject({ requested: 32, voiced: 32, dropped: 0 });
});

it("plays every Fire Sea cue with the four impact layers one tick ahead of contact", () => {
  const mixer = new SilentMixer(16, {
    preload() {}, dispose() {},
    play(card, options) {
      const durationMs = Math.min(card.lengthMs, (options?.duration ?? Infinity) * 1000) / (options?.rate ?? 1);
      return Object.assign(() => {}, { durationMs });
    },
  });
  const cues = new ForgeCues("hoa-hai"), major: number[] = [], ticks: number[] = [];
  cues.onEvent({ stage: "forge-cast", castId: 1, castTick: 0, x: 0, z: 0, toX: 0, toZ: -8450 });
  for (let tick = 0; tick <= 540; tick++) for (const cue of cues.advance(tick)) {
    expect(cue.id).toMatch(/^fire-sea:/);
    mixer.play(cue.id, tick * 1000 / 60, cue);
    ticks.push(tick);
    if (cue.major) major.push(tick);
  }
  expect(major).toEqual([179, 179, 179]);
  expect([0, 29, 73, 117, 172, 179, 286].map(t => ticks.filter(k => k === t).length)).toEqual([3, 4, 4, 4, 2, 4, 5]);
  expect(ticks.at(-1)).toBe(464);
  expect(mixer.stats).toMatchObject({ requested: 95, voiced: 95, dropped: 0 });
});

it("plays all 77 Blood Moon marks, clearing the hall before the crack and keeping eleven spear sounds", () => {
  const mixer = new SilentMixer(16, {
    preload() {}, dispose() {},
    play(card, options) {
      const durationMs = Math.min(card.lengthMs, (options?.duration ?? Infinity) * 1000) / (options?.rate ?? 1);
      return Object.assign(() => {}, { durationMs });
    },
  });
  const cues = new ForgeCues("tram-huyet-nguyet"), ticks: number[] = [];
  cues.onEvent({ stage: "forge-cast", castId: 1, castTick: 0, x: 0, z: 0, toX: 0, toZ: -7020 });
  for (let tick = 0; tick <= 546; tick++) for (const cue of cues.advance(tick)) {
    expect(cue.id).toMatch(/^blood-moon:/);
    if (tick < 274) {
      expect(cue.send).toBe(0);
      expect(tick + 60 * cue.duration! / cue.rate).toBeLessThanOrEqual(258);
    }
    if (tick === 274) expect(cue.id).toContain("crack");
    mixer.play(cue.id, tick * 1000 / 60, cue);
    if (!cue.id.includes("blood-wave")) ticks.push(tick);
  }
  expect(ticks.filter(t => t >= 258 && t < 310)).toEqual([274, 276, 276, 276, 276, 280, 282, 286, 286, 289, 291, 292, 294, 296, 298, 302]);
  expect(mixer.stats).toMatchObject({ requested: 77, voiced: 77, dropped: 0 });
});

it("plays all four Flame Decree cuts and eruptions without losing the last wave", () => {
  const mixer = new SilentMixer(16, {
    preload() {}, dispose() {},
    play(card, options) {
      const durationMs = Math.min(card.lengthMs, (options?.duration ?? Infinity) * 1000) / (options?.rate ?? 1);
      return Object.assign(() => {}, { durationMs });
    },
  });
  const cues = new ForgeCues("hoa-tu-quyet"), ticks: number[] = [], major: number[] = [];
  cues.onEvent({ stage: "forge-cast", castId: 1, castTick: 0, x: 0, z: 0, toX: 0, toZ: -9100 });
  for (let tick = 0; tick <= 640; tick++) for (const cue of cues.advance(tick)) {
    expect(cue.id).toMatch(/^flame-decree:/);
    mixer.play(cue.id, tick * 1000 / 60, cue);
    ticks.push(tick);
    if (cue.major) major.push(tick);
  }
  expect(major).toEqual([344]);
  expect([72, 108, 147, 202, 291, 301, 312, 329, 344].map(t => ticks.filter(k => k === t).length)).toEqual([3, 2, 4, 4, 3, 3, 4, 4, 4]);
  expect(ticks.at(-1)).toBe(593);
  expect(mixer.stats).toMatchObject({ requested: 65, voiced: 65, dropped: 0 });
});

it("voices One Thought through the fall and repair on the 16-voice mixer", () => {
  const mixer = new SilentMixer(16, {
    preload() {}, dispose() {},
    play(card, options) {
      const durationMs = Math.min(card.lengthMs, (options?.duration ?? Infinity) * 1000) / (options?.rate ?? 1);
      return Object.assign(() => {}, { durationMs });
    },
  });
  const cues = new ForgeCues("nhat-niem"), ticks: number[] = [], major: number[] = [];
  cues.onEvent({ stage: "forge-cast", castId: 1, castTick: 0, x: 0, z: 0, toX: 0, toZ: -14582 });
  for (let tick = 0; tick <= 912; tick++) for (const cue of cues.advance(tick)) {
    expect(cue.id).toMatch(/^one-thought:/);
    mixer.play(cue.id, tick * 1000 / 60, cue);
    ticks.push(tick);
    if (cue.major) major.push(tick);
  }
  expect(ticks).toEqual(expect.arrayContaining([0, 60, 73, 95, 115, 127, 142, 154, 168, 196, 521, 522, 523, 524, 525, 527, 663, 693, 755]));
  expect(major).toEqual([274, 274, 274, 275, 276]);
  expect(mixer.stats).toMatchObject({ requested: 63, voiced: 63, dropped: 0 });
});

it("voices Thousand Tempest Palms from the charge through both presses on the 16-voice mixer", () => {
  const mixer = new SilentMixer(16, {
    preload() {}, dispose() {},
    play(card, options) {
      const durationMs = Math.min(card.lengthMs, (options?.duration ?? Infinity) * 1000) / (options?.rate ?? 1);
      return Object.assign(() => {}, { durationMs });
    },
  });
  const cues = new ForgeCues("van-phong-van"), ticks: number[] = [], major: number[] = [];
  cues.onEvent({ stage: "forge-cast", castId: 1, castTick: 0, x: 0, z: 0, toX: 0, toZ: -10400 });
  for (let tick = 0; tick <= 855; tick++) for (const cue of cues.advance(tick)) {
    expect(cue.id).toMatch(/^tempest-palms:/);
    mixer.play(cue.id, tick * 1000 / 60, cue);
    ticks.push(tick);
    if (cue.major) major.push(tick);
  }
  expect(ticks).toEqual(expect.arrayContaining([0, 116, 147, 178, 344, 366, 410, 432, 448, 451, 468, 492, 513, 573, 679]));
  expect(ticks.filter(t => t === 478)).toHaveLength(2);
  expect(major).toEqual([447, 448, 448, 448, 451]);
  expect(mixer.stats).toMatchObject({ requested: 82, voiced: 82, dropped: 0 });
});

it("voices the three gusts, lightning, plunge and dying fire of Sword Rain on 16 voices", () => {
  const mixer = new SilentMixer(16, {
    preload() {}, dispose() {},
    play(card, options) {
      const durationMs = Math.min(card.lengthMs, (options?.duration ?? Infinity) * 1000) / (options?.rate ?? 1);
      return Object.assign(() => {}, { durationMs });
    },
  });
  const cues = new ForgeCues("mua-kiem"), ticks: number[] = [], major: number[] = [];
  cues.onEvent({ stage: "forge-cast", castId: 1, castTick: 0, x: 0, z: 0, toX: 0, toZ: -9360 });
  for (let tick = 0; tick <= 723; tick++) for (const cue of cues.advance(tick)) {
    expect(cue.id).toMatch(/^sword-rain:/);
    mixer.play(cue.id, tick * 1000 / 60, cue);
    ticks.push(tick);
    if (cue.major) major.push(tick);
  }
  expect(ticks).toEqual(expect.arrayContaining([0, 142, 154, 173, 185, 204, 216, 241, 299, 389, 427, 553, 588]));
  expect(major).toEqual([397, 397, 397, 397, 397, 397, 397, 397, 398, 398, 398, 399, 400]);
  expect(mixer.stats).toMatchObject({ requested: 81, voiced: 81, dropped: 0 });
});
