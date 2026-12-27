import { afterEach, expect, it, vi } from "vitest";
import { CompressedTexture } from "three";
import type { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { shareTranscodes } from "../../src/view/basis-pool";
import { RecordedCardAudio } from "../../src/audio/hooks";
import { ICE_METEOR_SOUND_ROOT } from "../../src/audio/ice-meteor-v13";
import { wantedSkills } from "../../src/app/battle-skills";
import type { World } from "../../src/content/types";

afterEach(() => vi.unstubAllGlobals());

it("shares identical standalone and embedded maps while preserving sampler ownership", async () => {
  const parse = vi.fn((_buffer, done) => done(new CompressedTexture([], 1, 1)));
  const loader = { parse } as unknown as KTX2Loader;
  shareTranscodes(loader);
  shareTranscodes(loader);
  const read = (data: ArrayBuffer) => new Promise<CompressedTexture>((done, fail) => loader.parse(data, done, fail));
  const a = new Uint8Array([1, 2, 3]).buffer;
  const [one, two, three] = await Promise.all([read(a), read(a), read(a.slice(0))]);
  const four = await read(a.slice(0));
  expect(parse).toHaveBeenCalledOnce();
  expect(one).not.toBe(two);
  one.flipY = true;
  one.dispose();
  expect(three.flipY).toBe(false);
  expect(four.source).toBe(one.source);
  await read(new Uint8Array([1, 2, 4]).buffer);
  expect(parse).toHaveBeenCalledTimes(2);
});

it("retries a failed transcode with fresh bytes", async () => {
  const parse = vi.fn((_buffer, done, _error) => done(new CompressedTexture([], 1, 1)))
    .mockImplementationOnce((_buffer, _done, error) => error(Error("bad map")));
  const loader = { parse } as unknown as KTX2Loader;
  shareTranscodes(loader);
  const read = () => new Promise<CompressedTexture>((done, fail) => loader.parse(new ArrayBuffer(4), done, fail));
  await expect(read()).rejects.toThrow("bad map");
  await expect(read()).resolves.toBeInstanceOf(CompressedTexture);
});

it.each(["echo-thread", "scholars-echo"])("only adds Cloudpiercer when %s is taken", id => {
  const skills = ["phan-than", "nguyet-nhan-man-nguyet", "ngu-kiem-giang", "thien-ha-tinh-ha"];
  const owned: string[] = [];
  const world = { seats: [{ loadout: { skills } }], cards: { owned }, header: { mode: "survival" } } as unknown as World;
  expect([...wantedSkills(world)]).toEqual(skills);
  owned.push(id);
  expect([...wantedSkills(world)]).toEqual([...skills, "nhat-tuyen-xuyen-van"]);
});

it("loads only selected skill audio, joining repeated calls from prep", async () => {
  const files: string[] = [];
  vi.stubGlobal("fetch", async (file: string) => {
    files.push(file);
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
  });
  const ctx = { destination: {}, createGain: () => ({ gain: { cancelScheduledValues() {}, setTargetAtTime() {} }, connect() {}, disconnect() {} }), decodeAudioData: async () => ({ duration: 1 }), close: async () => {} };
  const audio = new RecordedCardAudio(() => ctx as unknown as AudioContext, undefined, undefined, true);
  audio.preload();
  await audio.preloadSkills(["nguyet-nhan-man-nguyet"]);
  const ice = () => files.filter(file => file.startsWith(ICE_METEOR_SOUND_ROOT));
  expect(ice()).toHaveLength(0);
  await Promise.all([audio.preloadSkills(["frost-lance"]), audio.preloadSkills(["frost-lance"])]);
  expect(ice().length).toBeGreaterThan(0);
  expect(ice().length).toBe(new Set(ice()).size);
  audio.dispose();
});
