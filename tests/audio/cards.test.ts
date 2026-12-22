import { BACKLOG_SOUNDS, CALLOUT_SOUNDS } from "../../src/audio/catalog";
import { COMPONENT_SOUNDS } from "../../src/audio/skill-library";
import { ARRAY_SOUNDS } from "../../src/audio/sword-array-v3";
import { GUARD_SOUNDS } from "../../src/audio/sword-guard-r16";
import { ICE_METEOR_SOUNDS } from "../../src/audio/ice-meteor-v13";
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

  it("keeps passive modifiers silent and coalesces sim/local shield reports in one tick", () => {
    expect(soundFor({ type: "card-proc", seat: 0, tick: 1, kind: "piercing-thread" }, 0)).toBeNull();
    const world = createWorld(stage, 1, testHeader({ mode: "survival" }));
    const hooks = createSoundHooks({ audio: false });
    const proc = (kind: CardId, tick = 1): EventOf<"card-proc"> => ({ type: "card-proc", tick, kind, seat: 0 });
    hooks.onEvents([proc("rhythm-step"), proc("unbroken-barrier")], world);
    hooks.onEvents([proc("rhythm-step")], world);
    hooks.frame(world, info); hooks.frame(world, info);
    expect(hooks.mixer.log).toEqual(["proc-shield"]);
    hooks.onEvents([proc("rhythm-step", 2)], world); hooks.frame(world, { ...info, now: 1020 });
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
    expect(fetch).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...ICE_METEOR_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0));
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...ICE_METEOR_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0)));
    player.play(soundCard("card-pick")!);
    expect(ctx.sources).toHaveLength(0);
    gestures.dispatchEvent(new Event("keydown"));
    await vi.waitFor(() => expect(ctx.resume).toHaveBeenCalledTimes(1));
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
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...ICE_METEOR_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0)));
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
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...ICE_METEOR_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0)));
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
