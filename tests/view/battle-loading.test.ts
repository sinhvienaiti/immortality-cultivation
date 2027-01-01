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

function deferredAudio(events?: EventTarget) {
  const ctx = {
    destination: {},
    createGain: () => ({ gain: { cancelScheduledValues() {}, setTargetAtTime() {} }, connect() {}, disconnect() {} }),
    async decodeAudioData(data: ArrayBuffer) {
      if (!data.byteLength) throw new DOMException("codec", "EncodingError");
      return { duration: 1 };
    },
    close: async () => {},
  };
  return new RecordedCardAudio(() => ctx as unknown as AudioContext, events, undefined, true);
}

it("loads only selected skill audio, joining repeated calls from prep", async () => {
  const files: string[] = [];
  vi.stubGlobal("fetch", async (file: string) => {
    files.push(file);
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
  });
  const audio = deferredAudio();
  audio.preload();
  await audio.preloadSkills(["nguyet-nhan-man-nguyet"]);
  const ice = () => files.filter(file => file.startsWith(ICE_METEOR_SOUND_ROOT));
  expect(ice()).toHaveLength(0);
  await Promise.all([audio.preloadSkills(["frost-lance"]), audio.preloadSkills(["frost-lance"])]);
  expect(ice().length).toBeGreaterThan(0);
  expect(ice().length).toBe(new Set(ice()).size);
  audio.dispose();
});

it("xg51 retries only the interrupted skill sound on the next preload, even without WebCodecs", async () => {
  vi.stubGlobal("AudioDecoder", undefined);
  vi.stubGlobal("VideoDecoder", undefined);
  const counts = new Map<string, number>();
  let interrupted = "";
  vi.stubGlobal("fetch", async (file: string) => {
    if (file.startsWith(ICE_METEOR_SOUND_ROOT)) {
      counts.set(file, (counts.get(file) ?? 0) + 1);
      if (!interrupted) { interrupted = file; throw new TypeError("offline"); }
    }
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
  });
  const audio = deferredAudio();
  try {
    audio.preload();
    await audio.preloadSkills(["frost-lance"]);
    await Promise.all([audio.preloadSkills(["frost-lance"]), audio.preloadSkills(["frost-lance"])]);
    expect(counts.get(interrupted)).toBe(2);
    counts.delete(interrupted);
    expect(new Set(counts.values())).toEqual(new Set([1]));
  } finally { audio.dispose(); }
});

it("xg51 releases a failed image and shares the next successful request", async () => {
  const { loadPixels } = await import("../../src/view/asset-cache");
  const read = vi.fn().mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValue({ ok: true, blob: async () => new Blob() });
  vi.stubGlobal("fetch", read);
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const load = () => new Promise<boolean>(resolve => {
    const texture = loadPixels("/xg51.png", () => { texture.dispose(); resolve(true); }, () => resolve(false));
  });
  expect(await load()).toBe(false);
  expect(await Promise.all([load(), load()])).toEqual([true, true]);
  expect(read).toHaveBeenCalledTimes(2);
});

it("xg51 restores missing boss sounds on reconnect without retrying decoded or unsupported files", async () => {
  const events = new EventTarget(), reads = new Map<string, number>();
  let missing = "";
  vi.stubGlobal("fetch", async (file: string) => {
    if (/boss|xiangliu|taotie/.test(file)) {
      reads.set(file, (reads.get(file) ?? 0) + 1);
      if (!missing) { missing = file; throw new TypeError("offline"); }
    }
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(file === missing ? 1 : 0) };
  });
  const audio = deferredAudio(events);
  try {
    audio.preload();
    await audio.preloadBoss();
    events.dispatchEvent(new Event("online"));
    await new Promise(resolve => setImmediate(resolve));
    expect(reads.get(missing)).toBe(2);
    reads.delete(missing);
    expect(new Set(reads.values())).toEqual(new Set([1]));
  } finally { audio.dispose(); }
});

it("xg54 retries interrupted boss takes on a fresh preload without an online event", async () => {
  const reads = new Map<string, number>();
  let missing = "";
  vi.stubGlobal("fetch", async (file: string) => {
    if (/boss|xiangliu|taotie/.test(file)) {
      reads.set(file, (reads.get(file) ?? 0) + 1);
      if (!missing) { missing = file; throw Error("offline"); }
    }
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
  });
  const audio = deferredAudio();
  try {
    audio.preload();
    await audio.preloadBoss();
    await Promise.all([audio.preloadBoss(), audio.preloadBoss()]);
    expect(reads.get(missing)).toBe(2);
    reads.delete(missing);
    expect(new Set(reads.values())).toEqual(new Set([1]));
  } finally { audio.dispose(); }
});
