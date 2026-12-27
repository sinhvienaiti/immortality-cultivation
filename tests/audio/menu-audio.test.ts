import { afterEach, expect, it, vi } from "vitest";
import { createUiAudio, DEFAULT_SOUND_LEVELS } from "../../src/audio/hooks";
import { backlogCard, soundCard } from "../../src/audio/catalog";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup() {
  vi.useFakeTimers();
  const win = new EventTarget() as Window;
  const start = vi.fn(), close = vi.fn();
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
      return { buffer: { file: "" }, playbackRate: { value: 1 }, start() { start(this.buffer.file); },
        connect() {}, disconnect() {}, stop() {} };
    }
  });
  const ui = createUiAudio(win, DEFAULT_SOUND_LEVELS, true, () => false);
  return { ui, start, close, opened, fetch, decode, buses,
    unlock: () => win.dispatchEvent(new Event("pointerdown")),
    resume: () => resume() };
}

it("fetches only UI and preview recordings at idle, then plays the initiating cue once after resume", async () => {
  const t = setup();
  await vi.advanceTimersByTimeAsync(600);
  expect(t.opened).not.toHaveBeenCalled();
  expect(t.decode).not.toHaveBeenCalled();
  const ids = ["ui-back", "ui-confirm", "ui-reject", "ui-panel-open", "ui-panel-close", "ui-notify",
    "ui-skill-ready", "ui-cursor-move", "reward-tally-tick", "key-letter", "kiem-auto", "scribe-voice"];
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
  expect(t.buses.at(-1)?.value).toBe(.3);
  t.ui.preview("keyboard");
  t.ui.preview("effects");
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
