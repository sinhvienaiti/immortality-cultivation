import { waitForReady } from "../limits";
import { BACKLOG_SOUNDS, CALLOUT_SOUNDS } from "../../src/audio/catalog";
import { COMPONENT_SOUNDS } from "../../src/audio/skill-library";
import { ARRAY_SOUNDS } from "../../src/audio/sword-array-v3";
import { GUARD_SOUNDS } from "../../src/audio/sword-guard-r16";
import { GUARD_V17_SOUNDS } from "../../src/audio/sword-guard-v17";
import { ICE_METEOR_SOUNDS } from "../../src/audio/ice-meteor-v13";
import { BEAST_SOUNDS, METEOR_SOUNDS, VOID_SOUNDS, BELL_SOUNDS, EARTH_SOUNDS, WATER_SOUNDS, SWORD_RAIN_SOUNDS, BUDDHA_PALM_SOUNDS, ONE_THOUGHT_SOUNDS, TEMPEST_PALMS_SOUNDS, FLAME_DECREE_SOUNDS, BLOOD_MOON_SOUNDS, FIRE_SEA_SOUNDS } from "../../src/audio/forge";
import { VAN_SOUNDS } from "../../src/audio/van-kiem-v13";
import { CRESCENT_SOUNDS } from "../../src/audio/crescent-w1";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { soundCard } from "../../src/audio/catalog";
import { createSoundHooks, RecordedCardAudio, SilentMixer, soundFor } from "../../src/audio/hooks";
import type { AudioPlayback } from "../../src/audio/hooks";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { EventOf, LocalState, World } from "../../src/content/types";
import { createWorld } from "../../src/sim/world";
import { hashWorldHex } from "../../src/sim/hash";
import { testHeader } from "../local/fakes";

const IDS = ["key-letter", "key-wrong", "key-lock", "key-word"] as const;
const ROOT = "public/assets/immortality-cultivation/audio/sfx/keys/";
const frame = (now = 1000): FrameInfo => ({ dt: 1 / 60, worldDt: 1 / 60, alpha: 0, now, local: {} as LocalState });
const progress = (result: EventOf<"word-progress">["result"], tick = 1, word = 1): EventOf<"word-progress"> =>
  ({ type: "word-progress", tick, seat: 0, word, typed: 2, result, letter: 1 });
const complete = (tick: number, word = tick): EventOf<"word-complete"> => ({
  type: "word-complete", tick, seat: 0, word, wordId: "river", text: "river", grade: "ok", errors: 0,
  keyTicks: 20, responseMs: 333, activity: "typing-skill", scored: true, hintUsed: false, channel: "typing",
});

describe("586 typing event routing", () => {
  it.each([["advance", "key-letter"], ["wrong", "key-wrong"], ["stray", "key-wrong"], ["lock", "key-lock"], ["done", "key-word"],
    ["back", null], ["asleep", null]] as const)("maps %s to %s for the local seat only", (result, id) => {
    expect(soundFor(progress(result), 0)).toBe(id);
    expect(soundFor({ ...progress(result), seat: 1 }, 0)).toBeNull();
  });
  it("voices the real sim completion once, including a legacy done report, without mutating the world", () => {
    const world = createWorld(stage, 1, testHeader()), before = hashWorldHex(world);
    const hooks = createSoundHooks({ audio: false });
    expect(soundFor(complete(10), 0)).toBe("key-word");
    expect(soundFor({ ...complete(10), seat: 1 }, 0)).toBeNull();
    hooks.onEvents([progress("done", 10, 10), complete(10)], world);
    hooks.onEvents([complete(10)], world);
    hooks.frame(world, frame());
    expect(hooks.mixer.log).toEqual(["key-word"]);
    expect(hashWorldHex(world)).toBe(before);
    hooks.dispose();
  });
  it.each([[133, true], [134, false]] as const)("uses five completion ticks across batches: last tick %s → short %s", (lastTick, short) => {
    const audio = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn() };
    const hooks = createSoundHooks({ audio }), world = createWorld(stage, 1, testHeader());
    for (const tick of [0, 33, 66, 100, lastTick]) {
      hooks.onEvents([complete(tick), { ...complete(tick), seat: 1 }], world);
      hooks.frame(world, frame(5000 + tick * 1000 / 60));
    }
    expect(audio.preload).toHaveBeenCalled();
    expect(audio.play).toHaveBeenCalledTimes(5);
    expect(audio.play.mock.calls.slice(0, 4).every(call => !call[1]?.shortTail)).toBe(true);
    expect(audio.play.mock.calls[4]![1]?.shortTail).toBe(short);
    hooks.onEvents([complete(600)], world); hooks.frame(world, frame(15000));
    expect(audio.play.mock.lastCall![1]?.shortTail).toBe(false);
    hooks.dispose();
  });
  it("keeps individual word tails when several completions share one render frame and resets for a new world", () => {
    const audio = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn() };
    const hooks = createSoundHooks({ audio });
    const world = createWorld(stage, 1, testHeader());
    hooks.onEvents([complete(0), complete(33), complete(66)], world); hooks.frame(world, frame());
    hooks.onEvents([complete(100), complete(133)], world); hooks.frame(world, frame(1200));
    expect(audio.play.mock.calls.map(call => !!call[1]?.shortTail)).toEqual([false, false, false, false, true]);
    const nextWorld = createWorld(stage, 2, testHeader());
    hooks.onEvents([complete(166)], nextWorld); hooks.frame(nextWorld, frame(1500));
    expect(audio.play.mock.lastCall![1]?.shortTail).toBe(false);
    hooks.dispose();
  });
});

describe("586 typing concurrency and priority", () => {
  it("bounds actual active playback at 15 keys/s and steals the oldest typing voice", () => {
    const alive = new Set<AudioPlayback>(), stops: ReturnType<typeof vi.fn>[] = [];
    const audio = { preload() {}, dispose() {}, play() {
      const stop = Object.assign(vi.fn(() => { alive.delete(stop); }), { isActive: () => alive.has(stop) });
      alive.add(stop); stops.push(stop); return stop;
    } };
    const mixer = new SilentMixer(32, audio);
    mixer.play("wave-warning", 0);
    for (let i = 0; i < 45; i++) {
      expect(mixer.play(IDS[i % 4]!, i * 1000 / 15)).toBe(true);
      expect(alive.size).toBeLessThanOrEqual(9);
    }
    expect(alive.size).toBe(9);
    expect(stops[0]).not.toHaveBeenCalled();
    for (const stop of stops.slice(1, -8)) expect(stop).toHaveBeenCalledOnce();
    for (const stop of stops.slice(-8)) expect(stop).not.toHaveBeenCalled();
    mixer.dispose(); expect(alive.size).toBe(0);
  });
  it("shares the eight-voice cap with trial typing, and replaces equal-priority typing at a smaller global cap", () => {
    const mixer = new SilentMixer(32, { preload() {}, dispose() {}, play: () => Object.assign(vi.fn(), { isActive: () => true }) });
    for (let i = 0; i < 12; i++) mixer.play(i % 2 ? "trial-key" : "key-letter", i * 70);
    expect(mixer.active(800)).toBe(8);
    const small = new SilentMixer(1);
    expect(small.play("key-word", 0)).toBe(true);
    expect(small.play("key-letter", 70)).toBe(true);
    expect(small.active(70)).toBe(1);
  });
  it("keeps warnings above typing, typing above skills, and skills above minor impacts", () => {
    const mixer = new SilentMixer(1);
    expect(mixer.play("beast-hit-small", 0)).toBe(true);
    expect(mixer.play("kiem-line", 1)).toBe(true);
    expect(mixer.play("key-word", 2)).toBe(true);
    expect(mixer.play("kiem-line", 3)).toBe(false);
    expect(mixer.play("wave-warning", 4)).toBe(true);
    expect(mixer.play("key-letter", 5)).toBe(false);
  });
});

class Context {
  state = "running"; currentTime = 2; destination = {};
  sources: { buffer: unknown; playbackRate: { value: number }; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  gains: { gain: { value: number } }[] = [];
  decodeAudioData = vi.fn(async (data: ArrayBuffer) => ({ duration: .1, data }));
  close = vi.fn(async () => {});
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

describe("586 recorded key playback", () => {
  it("preloads both tail pools and chooses fresh one-shots, ±3% pitch and the prescribed gains", async () => {
    const ctx = new Context(); let random = 0;
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
    const player = new RecordedCardAudio(() => ctx as unknown as AudioContext, undefined, () => random);
    player.preload(); await waitForReady(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...GUARD_V17_SOUNDS.filter(card => card.id.startsWith("sword-guard-v17:")), ...ICE_METEOR_SOUNDS, ...VAN_SOUNDS, ...BEAST_SOUNDS, ...METEOR_SOUNDS, ...VOID_SOUNDS, ...BELL_SOUNDS, ...EARTH_SOUNDS, ...WATER_SOUNDS, ...FIRE_SEA_SOUNDS, ...BLOOD_MOON_SOUNDS, ...FLAME_DECREE_SOUNDS, ...ONE_THOUGHT_SOUNDS, ...TEMPEST_PALMS_SOUNDS, ...SWORD_RAIN_SOUNDS, ...BUDDHA_PALM_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0)));
    const word = soundCard("key-word")!;
    player.play(word); random = 1 - Number.EPSILON; player.play(word);
    player.play(word, { shortTail: true }); random = 0; player.play(word, { shortTail: true });
    const fetched = vi.mocked(fetch).mock.calls.map(c => c[0]);
    const buffers = ctx.decodeAudioData.mock.calls.map(c => c[0]);
    for (const [i, source] of ctx.sources.entries()) {
      const data = (source.buffer as { data: ArrayBuffer }).data;
      const path = fetched[buffers.indexOf(data)];
      expect(String(path).includes("key-word-short-")).toBe(i >= 2);
      expect(source.playbackRate.value).toBeGreaterThanOrEqual(.96);
      expect(source.playbackRate.value).toBeLessThanOrEqual(1.04);
      expect(source.start).toHaveBeenCalledWith(2);
    }
    expect(ctx.sources.map(s => s.playbackRate.value)).toEqual([.97, 1.03, 1.03, .97]);
    expect(ctx.sources[0]!.buffer).not.toBe(ctx.sources[1]!.buffer);
    expect(ctx.sources[2]!.buffer).not.toBe(ctx.sources[3]!.buffer);
    player.play(soundCard("key-letter")!); player.play(soundCard("key-wrong")!);
    expect(ctx.gains.at(-2)!.gain.value).toBeCloseTo(10 ** (-12 / 20));
    expect(ctx.gains.at(-1)!.gain.value).toBeCloseTo(10 ** (-6 / 20));
    player.dispose(); for (const source of ctx.sources) expect(source.stop).toHaveBeenCalledOnce();
  });
});

describe("586 recorded source and export boundaries", () => {
  it("ships four distinct real PCM variants per cue and four shortened word tails, with reproducible provenance", () => {
    const manifest = JSON.parse(readFileSync(ROOT + "SOURCES.json", "utf8"));
    expect(Object.keys(manifest.sounds).sort()).toEqual([...IDS, "key-word-short"].sort());
    for (const id of [...IDS, "key-word-short"]) {
      const entries = manifest.sounds[id];
      const card = soundCard(id === "key-word-short" ? "key-word" : id)!;
      const files = id === "key-word-short" ? card.shortFiles : card.files;
      expect(card.silent).toBe(false); expect(files).toHaveLength(4);
      expect(new Set(entries.map((e: { decodedPcmSha256: string }) => e.decodedPcmSha256)).size).toBe(4);
      const limit = { "key-letter": .12, "key-wrong": .11, "key-lock": .18, "key-word": .42, "key-word-short": .25 }[id]!;
      for (const [n, e] of entries.entries()) {
        expect(files![n]).toBe("/assets/immortality-cultivation/audio/sfx/keys/" + e.file);
        const data = readFileSync(ROOT + e.file);
        expect(data.subarray(0, 4).toString()).toBe("OggS"); expect(data.includes(Buffer.from("vorbis"))).toBe(true);
        expect(createHash("sha256").update(data).digest("hex")).toBe(e.sha256);
        const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", ROOT + e.file, "-ac", "1", "-ar", "48000", "-f", "f32le", "pipe:1"]);
        expect(createHash("sha256").update(pcm).digest("hex")).toBe(e.decodedPcmSha256);
        expect(pcm.length / 4 / 48000 / .97).toBeLessThanOrEqual(limit);
        let onset = -1, sum = 0, tail = 0;
        for (let i = 0; i < pcm.length / 4; i++) {
          const value = pcm.readFloatLE(i * 4); sum += value;
          if (onset < 0 && Math.abs(value) > .001) onset = i;
          if (i >= pcm.length / 4 - 48) tail = Math.max(tail, Math.abs(value));
        }
        expect(onset).toBeGreaterThanOrEqual(0); expect(onset / 48).toBeLessThanOrEqual(10);
        expect(Math.abs(sum / (pcm.length / 4))).toBeLessThan(.001);
        expect(20 * Math.log10(Math.max(tail, 1e-10))).toBeLessThan(-55);
        expect(e.truePeakDb).toBeLessThanOrEqual(-1);
        expect(Math.abs(e.lufsM + 20)).toBeLessThanOrEqual(.5);
        expect(e.sources.length).toBeGreaterThan(0);
        const prompt = readFileSync(ROOT + e.file.replace(".ogg", ".prompt.txt"), "utf8");
        expect(prompt).toContain("Adobe Firefly");
        for (const source of e.sources) {
          expect(source.rawClipGate).toBe("PASS");
          expect(source.file).not.toMatch(/tt-sfx-(keys-silk-zither-keys|cutin-seal-stamp)\//);
          expect(createHash("sha256").update(readFileSync(source.file)).digest("hex")).toBe(source.sha256);
          expect(prompt).toContain(source.promptFile);
        }
      }
    }
    expect(readFileSync(ROOT + "LICENSE.txt", "utf8")).toContain("Adobe Firefly");
  });
  it("keeps decoded typing mixes below clipping at 15 starts/s, including repeated full word tails", () => {
    const ids = [...IDS, "key-word-short"];
    const samples = new Map<string, Float32Array[]>();
    for (const id of ids) samples.set(id, [1, 2, 3, 4].map(n => {
      const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", ROOT + id + "-" + n + ".ogg", "-ac", "1", "-ar", "48000", "-f", "f32le", "pipe:1"]);
      return Float32Array.from({ length: pcm.length / 4 }, (_, i) => pcm.readFloatLE(i * 4));
    }));
    let highestPeak = -Infinity;
    for (const pattern of [...ids, "mixed"]) for (const pitch of [.97, 1, 1.03]) {
      const mix = new Float32Array(48000 * 6);
      for (let key = 0; key < 75; key++) {
        const id = pattern === "mixed" ? ids[key % ids.length]! : pattern;
        const source = samples.get(id)![key % 4]!;
        const gain = 10 ** (soundCard(id === "key-word-short" ? "key-word" : id)!.gainDb! / 20);
        const start = Math.round(key * 48000 / 15);
        for (let i = 0; i * pitch < source.length - 1; i++) {
          const position = i * pitch, at = Math.floor(position), blend = position - at;
          mix[start + i] = mix[start + i]! + (source[at]! * (1 - blend) + source[at + 1]! * blend) * gain;
        }
      }
      const oversampled = execFileSync("ffmpeg", ["-v", "error", "-f", "f32le", "-ar", "48000", "-ac", "1", "-i", "pipe:0", "-ar", "192000", "-f", "f32le", "pipe:1"],
        { input: Buffer.from(mix.buffer), maxBuffer: 8 * 1024 * 1024 });
      let peak = 0;
      for (let i = 0; i < oversampled.length; i += 4) peak = Math.max(peak, Math.abs(oversampled.readFloatLE(i)));
      expect(peak, pattern + " at pitch " + pitch).toBeLessThan(1);
      highestPeak = Math.max(highestPeak, 20 * Math.log10(peak));
    }
    console.info("586 typing stress: 15 keys/s, 18 mixes, 4x oversampled peak", highestPeak.toFixed(2), "dBFS");
  });
});
