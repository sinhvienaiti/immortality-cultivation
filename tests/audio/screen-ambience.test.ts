import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { createUiAudio, DEFAULT_SOUND_LEVELS } from "../../src/audio/hooks";
import { PRONUNCIATION_EVENT } from "../../src/kit/speech/speech";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(focus = true) {
  vi.useFakeTimers();
  const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => focus });
  const win = Object.assign(new EventTarget(), { document: doc });
  const requests: string[] = [];
  const get = vi.fn(async (_file: string) => true);
  vi.stubGlobal("fetch", async (file: string) => {
    if (file.includes("/ambience/")) {
      requests.push(file);
      if (!await get(file)) return { ok: false };
    }
    return { ok: true, arrayBuffer: async () => file };
  });
  const gain = () => ({
    gain: {
      value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(), cancelAndHoldAtTime: vi.fn(), setTargetAtTime: vi.fn(),
    },
    connect: vi.fn(), disconnect: vi.fn(),
  });
  type Node = ReturnType<typeof gain>;
  const source = () => ({
    loop: false, buffer: "", start: vi.fn(), stop: vi.fn(), onended: () => {},
    connect: vi.fn((_node: Node) => {}), disconnect: vi.fn(),
  });
  const nodes: Node[] = [], sources: ReturnType<typeof source>[] = [];
  const decode = vi.fn(async (file: string) => file);
  const clock = { now: 3 };
  vi.stubGlobal("AudioContext", class {
    state = "running";
    get currentTime() { return clock.now; }
    destination = {};
    close = async () => { this.state = "closed"; };
    decodeAudioData = (file: string) => file.includes("/ambience/") ? decode(file) : Promise.resolve(file);
    createGain() { const n = gain(); nodes.push(n); return n; }
    createBufferSource() { const n = source(); sources.push(n); return n; }
  });
  const ui = createUiAudio(win as unknown as Window, DEFAULT_SOUND_LEVELS, true, () => false);
  const fire = (event: string) => win.dispatchEvent(new Event(event));
  const voice = (active: boolean) => win.dispatchEvent(new CustomEvent(PRONUNCIATION_EVENT, { detail: { active } }));
  const visibility = (hidden: boolean, focused: boolean) => {
    focus = focused;
    doc.hidden = hidden;
    doc.dispatchEvent(new Event("visibilitychange"));
  };
  return { ui, fire, voice, visibility, get, decode, sources, nodes, requests, clock,
    tick: () => vi.advanceTimersByTimeAsync(0), unlock: () => fire("pointerdown") };
}

it("does no work before the gesture, loops each shipped Ogg once and ignores repeats", async () => {
  const t = setup();
  t.ui.screenAmbience("skills");
  t.ui.screenAmbience("shop");
  await t.tick();
  expect(t.requests).toEqual([]);
  t.unlock();
  for (const name of ["shop", "skills", "settings", "pause", "character", "victory", "defeat", "retreat", "goals", "realm"] as const) {
    t.ui.screenAmbience(name);
    await t.tick();
    t.ui.screenAmbience(name);
    const file = "/assets/immortality-cultivation/audio/ambience/" + (name === "defeat" ? "reeds-defeat" : name) + ".ogg";
    expect(readFileSync("public" + file).subarray(0, 4).toString()).toBe("OggS");
    expect(t.sources.at(-1)).toMatchObject({ buffer: file, loop: true });
    expect(t.sources.at(-1)!.start).toHaveBeenCalledExactlyOnceWith(3);
  }
  expect(t.requests).toHaveLength(10);
  expect(t.sources).toHaveLength(10);
  t.ui.dispose();
});

it("fades for 600 ms both ways, holds interrupted ramps and keeps only the latest tail across rapid swaps", async () => {
  const t = setup();
  t.unlock();
  t.ui.screenAmbience("goals");
  await t.tick();
  const first = t.sources[0]!, fade = first.connect.mock.calls[0]![0];
  expect(fade.gain.setValueAtTime).toHaveBeenCalledWith(0, 3);
  expect(fade.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, 3.6);
  t.clock.now = 3.25;
  t.ui.screenAmbience("skills");
  expect(fade.gain.cancelAndHoldAtTime).toHaveBeenCalledWith(3.25);
  expect(fade.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 3.85);
  expect(first.stop).toHaveBeenCalledExactlyOnceWith(3.85);
  await t.tick();
  t.ui.screenAmbience("shop");
  await t.tick();
  expect(first.stop.mock.calls).toEqual([[3.85], []]);
  expect(t.sources[1]!.stop).toHaveBeenCalledExactlyOnceWith(3.85);
  expect(t.sources[2]!.stop).not.toHaveBeenCalled();
  first.onended();
  expect(fade.disconnect).toHaveBeenCalledOnce();
  t.ui.screenAmbience(null);
  expect(t.sources.at(-1)!.stop).toHaveBeenCalledWith(3.85);
  t.ui.dispose();
});

it("uses ambience levels and gives music and Zoey independent headroom", async () => {
  const t = setup();
  t.unlock();
  t.ui.screenAmbience("shop");
  t.voice(true);
  await t.tick();
  const [mix, bus] = t.nodes;
  expect(mix!.gain.value).toBeCloseTo(10 ** (-31 / 20), 5);
  t.ui.setLevels({ ...DEFAULT_SOUND_LEVELS, music: 0, master: 50, effects: 40 });
  expect(bus!.gain.value).toBe(.2);
  expect(mix!.gain.setTargetAtTime).toHaveBeenLastCalledWith(10 ** (-25 / 20), 3, .004);
  t.voice(false);
  expect(mix!.gain.setTargetAtTime).toHaveBeenLastCalledWith(10 ** (-13 / 20), 3, .09);
  t.ui.setLevels({ ...DEFAULT_SOUND_LEVELS, muted: true });
  expect(bus!.gain.value).toBe(0);
  t.ui.setLevels(DEFAULT_SOUND_LEVELS);
  expect(bus!.gain.value).toBe(1);
  expect(mix!.gain.setTargetAtTime).toHaveBeenLastCalledWith(10 ** (-19 / 20), 3, .09);
  t.ui.dispose();
});

it("silences both sides on blur and restarts just the requested bed when visible and focused", async () => {
  const t = setup(false);
  t.ui.screenAmbience("character");
  t.unlock();
  await t.tick();
  expect(t.requests).toHaveLength(0);
  t.fire("focus");
  await t.tick();
  t.ui.screenAmbience("pause");
  await t.tick();
  t.fire("blur");
  for (const s of t.sources) expect(s.stop).toHaveBeenLastCalledWith();
  t.visibility(true, false);
  t.fire("focus");
  t.visibility(false, false);
  expect(t.sources).toHaveLength(2);
  t.fire("focus");
  t.fire("focus");
  expect(t.sources).toHaveLength(3);
  expect(t.sources[2]!.buffer).toContain("pause.ogg");
  expect(t.requests).toHaveLength(2);
  t.visibility(true, false);
  expect(t.sources[2]!.stop).toHaveBeenCalledExactlyOnceWith();
  t.ui.dispose();
  t.visibility(false, true);
  t.fire("focus");
  expect(t.sources).toHaveLength(3);
});

it.each(["switch", "blur", "leave", "dispose"])("discards a late decode after %s", async action => {
  const t = setup();
  let finish!: () => void;
  t.decode.mockImplementationOnce(file => new Promise(resolve => { finish = () => resolve(file); }));
  t.unlock();
  t.ui.screenAmbience("realm");
  await t.tick();
  if (action === "switch") t.ui.screenAmbience("settings");
  if (action === "blur") t.fire("blur");
  if (action === "leave") t.ui.screenAmbience(null);
  if (action === "dispose") t.ui.dispose();
  finish();
  await t.tick();
  expect(t.sources.map(s => s.buffer)).toEqual(action === "switch" ? [expect.stringContaining("settings.ogg")] : []);
  if (action !== "dispose") t.ui.dispose();
});

it("can retry a missing recording without a fallback sound", async () => {
  const t = setup();
  t.get.mockResolvedValueOnce(false);
  t.unlock();
  t.ui.screenAmbience("realm");
  await t.tick();
  expect(t.sources).toHaveLength(0);
  t.ui.screenAmbience("realm");
  await t.tick();
  expect(t.sources).toHaveLength(1);
  t.ui.dispose();
  expect(t.sources[0]!.stop).toHaveBeenCalledOnce();
});
