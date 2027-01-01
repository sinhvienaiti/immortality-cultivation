import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_SOUND_LEVELS as levels } from "../../src/audio/hooks";
import { SCENES, Soundscape } from "../../src/audio/soundscape";
import { PRONUNCIATION_EVENT } from "../../src/kit/speech/speech";
import { PARENT_ORIGIN, SHARED_MUSIC_MESSAGE } from "../../src/kit/learning/contract";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

function setup() {
  vi.useFakeTimers();
  const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true });
  const win = Object.assign(new EventTarget(), { document: doc, parent: {} });
  const decode = vi.fn(async (file: string) => file);
  const gain = () => ({ value: 1, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(), cancelAndHoldAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() });
  class Node {
    gain = gain();
    next?: Node;
    connect(node: Node) { this.next = node; }
    disconnect() { this.next = undefined; }
  }
  class Voice extends Node {
    buffer = "";
    loop = false;
    start = vi.fn();
    stop = vi.fn();
    get fade() { return this.next!.gain; }
    get output() { return this.next!.next!.gain; }
  }
  const voices: Voice[] = [];
  const close = vi.fn(async () => {});
  const resume = vi.fn(async () => {});
  const contexts: { state: string }[] = [];
  vi.stubGlobal("AudioContext", class {
    constructor() { contexts.push(this); }
    resume = resume;
    currentTime = 2;
    state = "running";
    destination = new Node();
    decodeAudioData = decode;
    createGain() { return new Node(); }
    createBufferSource() { const v = new Voice(); voices.push(v); return v; }
    close = close;
  });
  vi.stubGlobal("fetch", async (file: string) => ({ ok: true, arrayBuffer: async () => file }));
  const sound = new Soundscape(win as unknown as Window, levels);
  const tick = () => vi.advanceTimersByTimeAsync(0);
  const fire = (event: string) => win.dispatchEvent(new Event(event));
  const unlock = () => { fire("keydown"); return tick(); };
  return { sound, tick, fire, unlock, win, doc, voices, decode, close, contexts, resume };
}

it.each(["focus", "visibilitychange", "pageshow"])("resumes an unlocked suspended context on %s", async event => {
  const t = setup();
  const restore = () => event === "visibilitychange" ? t.doc.dispatchEvent(new Event(event)) : t.fire(event);
  restore();
  expect(t.contexts).toHaveLength(0);
  t.sound.play("wave");
  await t.unlock();
  const ctx = t.contexts[0]!;
  if (event === "pageshow") t.win.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
  else t.fire("blur");
  ctx.state = "suspended";
  t.doc.hidden = true;
  restore();
  expect(t.resume).not.toHaveBeenCalled();
  t.doc.hidden = false;
  t.resume.mockImplementationOnce(async () => { ctx.state = "running"; });
  restore();
  await t.tick();
  expect(t.resume).toHaveBeenCalledOnce();
  expect(t.contexts).toHaveLength(1);
  expect(t.voices.slice(2).map(v => v.buffer.split("/").pop())).toEqual(["tide.ogg", "amb-pass-wind.ogg"]);
  t.sound.dispose();
});

it("ships an Ogg for each channel of every scene", () => {
  for (const [track,, bed] of Object.values(SCENES)) {
    for (const path of ["music/" + track, "ambience/" + bed]) {
      expect(readFileSync("public/assets/immortality-cultivation/audio/" + path + ".ogg").toString("ascii", 0, 4)).toBe("OggS");
    }
  }
});

it("unlocks once and reuses the loop from warning to wave and through repeated frames", async () => {
  const t = setup();
  t.sound.play("warning");
  expect(t.decode).not.toHaveBeenCalled();
  await t.unlock();
  t.sound.play("wave");
  t.sound.play("wave");
  await t.unlock();
  expect(t.voices).toHaveLength(2);
  const [music, wind] = t.voices;
  expect(music!.buffer).toContain("tide.ogg");
  expect(wind!.buffer).toContain("pass-wind.ogg");
  expect(music!.fade.linearRampToValueAtTime).toHaveBeenCalledWith(10 ** (-13/20), 3.2);
  expect(wind!.fade.linearRampToValueAtTime).toHaveBeenCalledWith(10 ** (-14/20), 2.6);
  expect(t.voices.every(v => v.loop)).toBe(true);
  t.sound.dispose();
});

it("holds a slow replacement, cancels stale decodes and resumes the latest phase after a sheet", async () => {
  const t = setup();
  await t.unlock();
  let finish!: () => void;
  t.decode.mockImplementationOnce(file => new Promise(resolve => { finish = () => resolve(file); }));
  t.sound.play("wave");
  await t.tick();
  expect(t.voices[0]!.stop).not.toHaveBeenCalled();
  t.sound.overlay("shop");
  t.sound.play("boss");
  finish();
  await t.tick();
  expect(t.voices.map(v => v.buffer.split("/").pop())).toEqual(["mist.ogg", "amb-pass-wind.ogg", "shop.ogg"]);
  expect(t.voices[1]!.stop).toHaveBeenCalledWith(2.6);
  t.sound.overlay(null);
  await t.tick();
  expect(t.voices[0]!.stop).toHaveBeenCalledWith(3.2);
  expect(t.voices.slice(-2).map(v => v.buffer.split("/").pop())).toEqual(["king.ogg", "amb-formation-hum.ogg"]);
  t.sound.dispose();
});

it.each(["home", "prep"] as const)("releases defeat on the effective %s command even if wind never decodes", async dest => {
  const t = setup();
  t.sound.play("defeat");
  await t.unlock();
  const [mist, fire] = t.voices;
  expect(fire!.buffer).toContain("reeds-defeat.ogg");
  t.sound.overlay("defeat");
  t.sound.play(dest);
  expect(fire!.stop).not.toHaveBeenCalled();

  t.decode.mockImplementationOnce(() => new Promise<string>(() => {}));
  t.sound.overlay(null);
  expect(fire!.fade.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 2.6);
  expect(fire!.stop).toHaveBeenCalledExactlyOnceWith(2.6);
  await t.tick();
  expect(t.decode).toHaveBeenLastCalledWith(expect.stringContaining("amb-pass-wind.ogg"));
  t.sound.play(dest);
  t.sound.setLevels({ ...levels, muted: true });
  t.sound.setLevels(levels);
  expect(fire!.stop).toHaveBeenCalledOnce();
  expect(mist!.stop).not.toHaveBeenCalled();
  expect(t.voices).toHaveLength(2);
  t.sound.dispose();
});

it("keeps the actual non-defeat bed while a pending defeat request is superseded", async () => {
  const t = setup();
  await t.unlock();
  const wind = t.voices[1]!;
  let finish!: () => void;
  t.decode.mockImplementationOnce(file => new Promise(resolve => { finish = () => resolve(file); }));
  t.sound.play("defeat");
  await t.tick();
  t.decode.mockImplementationOnce(() => new Promise<string>(() => {}));
  t.sound.play("garden");
  finish();
  await t.tick();
  expect(wind.stop).not.toHaveBeenCalled();
  expect(t.voices).toHaveLength(2);
  t.sound.dispose();
});

it("starts a fresh defeat source on return and ignores the cancelled wind decode", async () => {
  const t = setup();
  t.sound.play("defeat");
  await t.unlock();
  const first = t.voices[1]!;
  let finish!: () => void;
  t.decode.mockImplementationOnce(file => new Promise(resolve => { finish = () => resolve(file); }));
  t.sound.play("home");
  await t.tick();
  t.sound.play("defeat");
  finish();
  await t.tick();
  expect(first.stop).toHaveBeenCalledExactlyOnceWith(2.6);
  expect(t.voices).toHaveLength(3);
  expect(t.voices[2]!.buffer).toBe(first.buffer);
  expect(t.voices[2]!.stop).not.toHaveBeenCalled();
  t.sound.dispose();
});

it("honours both sliders, mute, master, Zoey and only trusted portal music", async () => {
  const t = setup();
  await t.unlock();
  const [music, bed] = t.voices.map(v => v.output);
  t.sound.setLevels({ ...levels, master: 50, music: 40, effects: 60 });
  const target = (node: typeof music) => node!.setTargetAtTime.mock.lastCall![0];
  expect(target(music)).toBe(.2);
  expect(target(bed)).toBe(.3);
  const voice = (active: boolean) => t.win.dispatchEvent(new CustomEvent(PRONUNCIATION_EVENT, { detail:{active} }));
  voice(true);
  expect(target(music)).toBeCloseTo(.2 * 10 ** (-12/20), 5);
  expect(target(bed)).toBeCloseTo(.3 * 10 ** (-12/20), 5);
  voice(false);
  expect(target(bed)).toBe(.3);
  const portal = (origin: string, playing: boolean) => t.win.dispatchEvent(Object.assign(new Event("message"),
    { origin, source:t.win.parent, data:{type:SHARED_MUSIC_MESSAGE, playing} }));
  portal("https://example.org", true);
  expect(music!.setValueAtTime).not.toHaveBeenCalled();
  portal(PARENT_ORIGIN, true);
  expect(music!.setValueAtTime).toHaveBeenCalledWith(0, 2);
  expect(bed!.setValueAtTime).not.toHaveBeenCalled();
  portal(PARENT_ORIGIN, false);
  expect(target(music)).toBe(.2);
  t.sound.setLevels({ ...levels, muted:true });
  for (const node of [music, bed]) expect(node!.setValueAtTime).toHaveBeenCalledWith(0, 2);
  t.sound.dispose();
});

it("stops both sides of a fade, recovers on focus and cancels all work on disposal", async () => {
  const t = setup();
  await t.unlock();
  t.sound.play("boss");
  await t.tick();
  t.fire("blur");
  expect(t.voices).toHaveLength(4);
  for (const v of t.voices) expect(v.stop).toHaveBeenLastCalledWith();
  t.doc.hidden = true;
  t.fire("focus");
  t.sound.play("defeat");
  await t.tick();
  expect(t.voices).toHaveLength(4);
  t.doc.hidden = false;
  t.doc.dispatchEvent(new Event("visibilitychange"));
  await t.tick();
  expect(t.voices.at(-1)!.buffer).toContain("reeds-defeat.ogg");
  t.sound.play("wave");
  t.sound.dispose();
  await t.unlock();
  expect(t.voices).toHaveLength(6);
  expect(t.close).toHaveBeenCalledOnce();
});

it("unlocks on the first gesture but loads only the selected scene after paint", async () => {
  const t = setup();
  let paint!: () => void, idle!: () => void;
  Object.assign(t.win, {
    requestAnimationFrame: (fn: () => void) => { paint = fn; },
    requestIdleCallback: (fn: () => void) => { idle = fn; },
  });
  t.fire("pointerdown");
  t.fire("click");
  t.sound.play("garden");
  paint();
  await t.tick();
  expect(t.decode).not.toHaveBeenCalled();
  idle();
  await t.tick();
  expect(t.voices.map(v => v.buffer.split("/").pop())).toEqual(["mist.ogg", "amb-pass-birds.ogg"]);
  t.sound.dispose();
});

it("does not load delayed loops after disposal", async () => {
  const t = setup();
  let paint!: () => void;
  Object.assign(t.win, { requestAnimationFrame: (fn: () => void) => { paint = fn; } });
  t.fire("keydown");
  t.sound.dispose();
  paint();
  await t.tick();
  expect(t.decode).not.toHaveBeenCalled();
  expect(t.close).toHaveBeenCalledOnce();
});

it("reuses the two compressed beds on Garden returns, including a late first decode", async () => {
  const t = setup();
  const reads: string[] = [];
  vi.stubGlobal("fetch", async (file: string) => {
    reads.push(file);
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode(file).buffer };
  });
  let finish!: () => void;
  t.decode.mockImplementation(async data => {
    const bytes = data as unknown as ArrayBuffer;
    const file = new TextDecoder().decode(bytes);
    structuredClone(bytes, { transfer: [bytes] });
    if (file.endsWith("birds.ogg") && !finish) await new Promise<void>(done => { finish = done; });
    return file;
  });
  t.sound.play("garden");
  await t.unlock();
  for (const screen of ["home", "garden"] as const) {
    t.sound.play(screen);
    await t.tick();
  }
  finish();
  await t.tick();
  expect(t.decode).toHaveBeenCalledTimes(3);
  t.sound.play("home");
  await t.tick();
  t.sound.play("garden");
  await t.tick();
  expect(t.voices.map(v => v.buffer.split("/").pop())).toEqual([
    "mist.ogg", "amb-pass-wind.ogg", "amb-pass-birds.ogg", "amb-pass-wind.ogg", "amb-pass-birds.ogg",
  ]);
  expect(reads.map(file => file.split("/").pop())).toEqual(["mist.ogg", "amb-pass-birds.ogg", "amb-pass-wind.ogg"]);
  t.sound.dispose();
});

it("retries a failed Garden decode on return", async () => {
  const t = setup();
  const reads = vi.fn(async (file: string) => ({ ok: true, arrayBuffer: async () => file }));
  vi.stubGlobal("fetch", reads);
  t.decode.mockImplementationOnce(async file => file).mockRejectedValueOnce(new Error("bad Ogg"));
  t.sound.play("garden");
  await t.unlock();
  t.sound.play("home");
  await t.tick();
  t.sound.play("garden");
  await t.tick();
  expect(reads.mock.calls.filter(([file]) => file.endsWith("birds.ogg"))).toHaveLength(2);
  expect(t.voices.at(-1)?.buffer).toContain("birds.ogg");
  t.sound.dispose();
});

it("loads the track only on retreat, follows Music/Mute and stops before the next decode", async () => {
  const { retreatClocks } = await import("../../src/audio/retreat-clock");
  const t = setup();
  const win = Object.assign(t.win, { performance }) as unknown as Window;
  const read = () => retreatClocks.get(win)?.();
  expect(read()).toBeNull();
  await t.unlock();
  expect(t.voices.some(v => v.buffer.includes("mountains-and-rivers"))).toBe(false);
  t.sound.play("retreat");
  await t.tick();
  const track = t.voices.find(v => v.buffer.includes("mountains-and-rivers"))!;
  expect(track.start).toHaveBeenCalledTimes(1);
  expect(track.loop).toBe(true);
  expect(track.fade.linearRampToValueAtTime).toHaveBeenCalledWith(1, 3.5);
  expect(t.voices.some(v => v.buffer.endsWith("/ambience/retreat.ogg"))).toBe(true);
  expect(t.voices.some(v => v.buffer.includes("birds"))).toBe(false);
  expect(read()).toBeTypeOf("number");
  t.sound.setLevels({ ...levels, music: 0 });
  expect(read()).toBeNull();
  t.sound.setLevels({ ...levels, muted: true });
  expect(read()).toBeNull();
  t.sound.setLevels(levels);
  expect(read()).toBeTypeOf("number");
  t.sound.play("home");
  expect(read()).toBeNull();
  expect(track.stop).toHaveBeenCalledWith(2.6);
  expect(track.fade.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 2.6);
  t.sound.dispose();
  expect(read()).toBeUndefined();
});
