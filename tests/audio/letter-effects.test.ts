import { waitForReady } from "../limits";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LETTER_AUDIO, LETTER_SOUNDS } from "../../src/audio/letter-effects";
import { createSoundHooks, RecordedCardAudio, SilentMixer } from "../../src/audio/hooks";
import type { AudioPlayback } from "../../src/audio/hooks";
import { soundCard } from "../../src/audio/catalog";
import { createWordFlight } from "../../src/ui/word-flight";
import { TestDocument } from "../ui/word-fx-dom";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("xa59 letter departure audio", () => {
  it("voices only accepted departures once, with the selected effect, and stays silent when visual effects are Off", () => {
    const doc = new TestDocument(), host = doc.createElement("main"), word = doc.createElement("span"), play = vi.fn();
    let effects: "full" | "off" = "full";
    const flight = createWordFlight(host as unknown as HTMLElement, () => effects, () => "petals", () => "classic", play);
    const release = { seat: 0, key: "slot-1", generation: 1, actionId: 1, text: "a", direction: "attack" as const };
    flight.capture(release, word as unknown as HTMLElement, [], 10);
    flight.capture(release, word as unknown as HTMLElement, [], 10);
    expect(play.mock.calls).toEqual([["petals"]]);
    effects = "off";
    flight.capture({ ...release, actionId: 2 }, word as unknown as HTMLElement, [], 20);
    flight.dispose(); effects = "full";
    flight.capture({ ...release, actionId: 3 }, word as unknown as HTMLElement, [], 30);
    expect(play).toHaveBeenCalledOnce();
  });

  it("keeps at most three actual effect voices without stealing keys, including two-layer recipes at 8 keys/s", () => {
    let now = 0, peak = 0;
    const voices = new Map<AudioPlayback, { end: number; letter: boolean }>();
    const audio = { preload() {}, dispose() {}, play(_card: unknown, cue: { tag?: string } = {}) {
      const stop = Object.assign(vi.fn(() => { voices.delete(stop); }), { isActive: () => voices.has(stop) && now < voices.get(stop)!.end });
      voices.set(stop, { end: now + 220, letter: cue.tag === "letter" });
      peak = Math.max(peak, [...voices.values()].filter(v => v.letter && v.end > now).length);
      return stop;
    } };
    const mixer = new SilentMixer(32, audio);
    for (let n = 0; n < 64; n++) {
      now = n * 125;
      expect(mixer.play("key-letter", now)).toBe(true);
      for (const layer of LETTER_AUDIO.petals) mixer.play("letter:" + layer.component, now, { tag: "letter" });
      expect([...voices.values()].filter(v => v.letter && v.end > now).length).toBeLessThanOrEqual(3);
    }
    expect(peak).toBe(3);
    mixer.dispose(); expect(voices.size).toBe(0);
  });

  it("drops the butterfly wing layer per owner 07/12 and keeps a -25 dB light glint", () => {
    expect(LETTER_AUDIO.butterflies.some(l => l.component === "cast-wind")).toBe(false);
    expect(LETTER_AUDIO.butterflies).toEqual([{ component: "world-close-light", offset: .08, duration: .14, gainDb: -25 }]);
  });

  it("honours Key sounds before preload and after live toggles, uses source jitter and reduces motion audio", () => {
    vi.spyOn(Math, "random").mockReturnValue(.5);
    const audio = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn(), setBusMuted: vi.fn() };
    const hooks = createSoundHooks({ audio, keySounds: false, reduced: () => true });
    hooks.playLetterEffect("petals"); expect(audio.play).not.toHaveBeenCalled();
    hooks.setBusMuted("typing", false); hooks.playLetterEffect("petals");
    expect(audio.play).toHaveBeenCalledTimes(2);
    for (const [n, call] of audio.play.mock.calls.entries()) {
      expect(call[0].bus).toBe("typing");
      expect(call[1]).toMatchObject({ tag: "letter", offset: LETTER_AUDIO.petals[n]!.offset + .006, gainDb: LETTER_AUDIO.petals[n]!.gainDb - 6 });
    }
    hooks.setBusMuted("typing", true); hooks.playLetterEffect("fade");
    expect(audio.play).toHaveBeenCalledTimes(2); hooks.dispose();
  });

  it("caps decoded peaks, applies ducking below the shared typing bus, varies takes and pitch, and disposes", async () => {
    const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; playbackRate: { value: number }; buffer: unknown }[] = [];
    const gains: { gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> }; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
    const ctx = {
      state: "running", currentTime: 2, destination: {}, close: vi.fn(async () => {}),
      decodeAudioData: vi.fn(async () => ({ duration: 2, numberOfChannels: 1, getChannelData: () => new Float32Array([-.9, .8]) })),
      createBufferSource: () => { const node = { start: vi.fn(), stop: vi.fn(), playbackRate: { value: 1 }, buffer: null, connect: vi.fn(), disconnect: vi.fn() }; sources.push(node); return node; },
      createGain: () => { const node = { gain: { value: 1, setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() }; gains.push(node); return node; },
    };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
    let random = 0;
    const player = new RecordedCardAudio(() => ctx as unknown as AudioContext, undefined, () => random);
    player.preload(); await waitForReady(() => expect(ctx.decodeAudioData).toHaveBeenCalled());
    const takes: { file: string; gain: number }[] = [];
    player.onTake = take => takes.push(take);
    for (let n = 0; n < 4; n++) { random = n / 4; player.play(LETTER_SOUNDS[0]!, { tag: "letter", duration: .17, gainDb: 0, offset: .025, fadeSeconds: .008 }); }
    expect(new Set(takes.map(t => t.file)).size).toBeGreaterThanOrEqual(3);
    for (const t of takes) expect(t.gain * .9).toBeLessThanOrEqual(10 ** (-36 / 20) + 1e-9);
    for (const source of sources) {
      expect(source.playbackRate.value).toBeGreaterThanOrEqual(.97); expect(source.playbackRate.value).toBeLessThanOrEqual(1.03);
      expect(source.start).toHaveBeenCalledWith(2, .025, .17);
    }
    const duck = gains.find(g => g.gain.setTargetAtTime.mock.calls.some(c => c[0] === .7))!;
    const parent = duck.connect.mock.calls[0]![0];
    player.setBusMuted("typing", true);
    expect(parent.gain.setTargetAtTime).toHaveBeenCalledWith(0, 2, .01);
    player.play(soundCard("key-letter")!);
    expect(gains.at(-1)!.connect).toHaveBeenCalledWith(parent);
    player.dispose(); expect(duck.disconnect).toHaveBeenCalledOnce();
    for (const source of sources) expect(source.stop).toHaveBeenCalledOnce();
  });
});
