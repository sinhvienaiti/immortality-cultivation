import { waitForReady } from "../limits";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSoundHooks, RecordedCardAudio } from "../../src/audio/hooks";
import { soundCard } from "../../src/audio/catalog";

class Context {
  state = "suspended"; currentTime = 2; destination = {};
  readonly buses: { gain: { value: number; cancelScheduledValues: ReturnType<typeof vi.fn>; setTargetAtTime: ReturnType<typeof vi.fn> } }[] = [];
  decodeAudioData = vi.fn(async () => ({ duration: .1 }));
  close = vi.fn(async () => {});
  createBufferSource() { return { buffer: null, playbackRate: { value: 1 }, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() }; }
  createGain() {
    const gain = { value: 1, cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn((value: number) => { gain.value = value; }) };
    const node = { gain, connect: vi.fn(), disconnect: vi.fn() }; this.buses.push(node); return node;
  }
}
afterEach(() => vi.unstubAllGlobals());

describe("593 Key sounds typing bus", () => {
  it("keeps mute before context/bus creation, across realm open/close, and allows unmute without touching other buses", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
    const ctx = new Context();
    const audio = new RecordedCardAudio(() => ctx as unknown as AudioContext);
    audio.setBusMuted("typing", true);
    audio.preload(); await waitForReady(() => expect(ctx.decodeAudioData).toHaveBeenCalled());
    ctx.state = "running";
    audio.play(soundCard("key-letter")!);
    const typing = ctx.buses.at(-1)!;
    expect(typing.gain.value).toBe(0);
    audio.setRealmOpen(true); expect(typing.gain.value).toBe(0);
    audio.setRealmOpen(false); expect(typing.gain.value).toBe(0);
    audio.setBusMuted("typing", false); expect(typing.gain.value).toBe(1);
    const other = ctx.buses.filter(bus => bus !== typing).map(bus => bus.gain.value);
    audio.setBusMuted("typing", true); expect(typing.gain.value).toBe(0);
    expect(ctx.buses.filter(bus => bus !== typing).map(bus => bus.gain.value)).toEqual(other);
    audio.dispose();
  });

  it("retains the app setting while the hooks lazily instantiate their sink", () => {
    const audio = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn(), setBusMuted: vi.fn() };
    const hooks = createSoundHooks({ audio });
    hooks.setBusMuted("typing", true);
    hooks.typedCardLetter();
    hooks.frame({ phase: "wave" } as Parameters<typeof hooks.frame>[0], { now: 0 } as Parameters<typeof hooks.frame>[1]);
    expect(audio.setBusMuted).toHaveBeenCalledWith("typing", true);
    expect(audio.setBusMuted.mock.invocationCallOrder[0]).toBeLessThan(audio.preload.mock.invocationCallOrder[0]!);
    hooks.setBusMuted("typing", false); expect(audio.setBusMuted).toHaveBeenLastCalledWith("typing", false);
    hooks.dispose();
  });

  it("applies a saved Off option before the first audio preload", () => {
    const audio = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn(), setBusMuted: vi.fn() };
    const hooks = createSoundHooks({ audio, keySounds: false });
    hooks.frame({ phase: "wave" } as Parameters<typeof hooks.frame>[0], { now: 0 } as Parameters<typeof hooks.frame>[1]);
    expect(audio.setBusMuted).toHaveBeenCalledWith("typing", true);
    expect(audio.setBusMuted.mock.invocationCallOrder[0]).toBeLessThan(audio.preload.mock.invocationCallOrder[0]!);
    hooks.dispose();
  });
});
