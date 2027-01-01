import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REVIEW_SOUNDS, soundCard } from "../../src/audio/catalog";
import { catalogue, WordBank, type Catalogue } from "../../src/audio/word-bank";
import { WordEvents } from "../../src/audio/word-events";
import { WordVoice } from "../../src/audio/word-voice";
import { createSoundHooks, DEFAULT_SOUND_LEVELS, RecordedCardAudio } from "../../src/audio/hooks";
import { createMatchRunner } from "../../src/app/match";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { chooseWord, survivalHeader } from "../../scripts/balance/survival-bot";
import type { FrameInfo } from "../../src/app/contracts";
import type { SimEvent, World } from "../../src/content/types";

const now = () => performance.now();
const advance = (ms: number) => vi.advanceTimersByTime(ms);
const word = (text: string, tick: number, seat = 0) =>
  ({ type: "word-complete", text, word: 1, seat, tick, scored: false }) as SimEvent;
beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

type Span = { start: number; end: number; issued: number; id: number; cut?: number; ended?: number };
function clock(durationMs = 1400) {
  const spans: Span[] = [];
  const ramps: { at: number; level: number; from: number }[] = [];
  const wires = new Map<object, object[]>();
  const sources: object[] = [];
  const node = () => ({
    connect(target: object) { wires.set(this, [...wires.get(this) ?? [], target]); },
    disconnect() { wires.delete(this); },
  });
  const ducked = new Set<object>();
  const ctx = {
    state: "running", destination: node(), get currentTime() { return now() / 1000; },
    createGain: () => ({ ...node(), gain: {
      value: 1, cancelScheduledValues() {}, setValueAtTime() {}, setTargetAtTime() {},
      linearRampToValueAtTime(level: number, time: number) { ducked.add(this); ramps.push({ level, at: time * 1000, from: now() }); },
    } }),
    createWaveShaper: node, createConvolver: node, createDelay: () => ({ ...node(), delayTime: {} }),
    createBiquadFilter: () => ({ ...node(), frequency: {} }), close: async () => {},
    decodeAudioData: async (bytes: ArrayBuffer) => ({ duration: durationMs / 1000, length: durationMs * 48, numberOfChannels: 1, id: bytes.byteLength }),
    createBufferSource() {
      let timer: ReturnType<typeof setTimeout>, span: Span;
      const src = {
        ...node(), onended: () => {}, buffer: { duration: 0, id: 0 }, playbackRate: { value: 1 },
        start(t: number) {
          span = { issued: now(), start: t * 1000, end: (t + src.buffer.duration) * 1000, id: src.buffer.id };
          spans.push(span);
          timer = setTimeout(() => { span.ended = now(); src.onended(); }, Math.ceil(span.end - now()));
        },
        stop(t = ctx.currentTime) {
          span.cut = now();
          span.end = Math.min(span.end, t * 1000);
          clearTimeout(timer);
          timer = setTimeout(() => { span.ended = now(); src.onended(); }, Math.ceil(span.end - now()));
        },
      };
      sources.push(src);
      return src;
    },
  };
  return { ctx: ctx as unknown as AudioContext, spans, ramps, wires, sources, ducked };
}

function machine(delay: number, loseEnd = false) {
  let overlaps = 0;
  const ends: number[] = [];
  const spoken: { text: string; at: number; rate: number; volume: number }[] = [], cancels: number[] = [];
  let current: SpeechSynthesisUtterance | undefined;
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(readonly text: string) {} });
  const local = { localService: true, lang: "en-US" };
  const synth = {
    speaking: false, pending: false,
    getVoices: () => [{ localService: false, lang: "en-US" }, { localService: true, lang: "vi" }, local],
    speak(u: SpeechSynthesisUtterance) {
      if (current) overlaps++;
      if (current || u.voice !== local) throw Error("overlap or remote voice");
      current = u;
      synth.speaking = true;
      spoken.push({ text: u.text, at: now(), rate: u.rate, volume: u.volume });
      setTimeout(() => finish(u), 1500);
    },
    cancel() {
      cancels.push(now());
      const u = current;
      if (delay) setTimeout(() => finish(u), delay);
      else finish(u);
    },
  };
  function finish(u?: SpeechSynthesisUtterance) {
    if (!u || current !== u) return;
    ends.push(now());
    current = undefined;
    synth.speaking = false;
    if (!loseEnd) u.onend?.({ type: "end" } as SpeechSynthesisEvent);
  }
  vi.stubGlobal("speechSynthesis", synth);
  return { synth, spoken, cancels, ends, get overlaps() { return overlaps; }, finish: () => finish(current) };
}

async function library() {
  const { ctx, spans, ramps } = clock();
  const catalogue: Catalogue = {};
  for (let i = 1; i <= 200; i++) {
    const take = { file: "/" + i, durationMs: 1400 };
    catalogue["word" + i] = { 1: take, 1.1: take, 1.2: take };
  }
  const bank = new WordBank(ctx, () => ctx.destination, async file => new ArrayBuffer(+file.slice(1)), catalogue, 64e6);
  bank.warm(Object.keys(catalogue), 1);
  await vi.advanceTimersByTimeAsync(0);
  const duck = vi.fn();
  const voice = new WordVoice({ bank: () => bank, volume: () => .45, enabled: () => true, duck });
  return { voice, bank, spans, ramps, duck };
}

describe("locked word loading", () => {
  const assigned = (word: number, text: string) => ({ type: "word-assigned", seat: 0, word, text }) as SimEvent;
  const progress = (result: string, typed: number) => ({ type: "word-progress", seat: 0, word: 1, result, typed }) as SimEvent;

  it.each([true, false])("distinguishes a match lock from a temporary switch (skipWordBank=%s)", async skipWordBank => {
    const { ctx, spans } = clock();
    const read = vi.fn(async () => new ArrayBuffer(1));
    const bank = new WordBank(ctx, () => ctx.destination, read);
    let enabled = false;
    const hooks = createSoundHooks({
      audio: { bank, preload() {}, play: () => undefined, dispose: () => bank.dispose() },
      pronunciation: { skipWordBank, enabled: () => !skipWordBank && enabled, blocked: () => false,
        notice() {}, deck: ["morning"], wpm: 35 },
    });
    hooks.onEvents([], { seats: [], skills: {} } as unknown as World);
    await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalledTimes(skipWordBank ? 0 : 1);
    const words = hooks.words!;
    words.observe([assigned(1, "morning"), progress("lock", 1), word("morning", 1)]);
    expect(spans).toHaveLength(0);
    enabled = true;
    expect(words.replay()).toBe(!skipWordBank);
    expect(spans).toHaveLength(skipWordBank ? 0 : 1);
    if (skipWordBank) {
      words.observe([{ type: "golden-open", seat: 0, id: 6, text: "My brother is a nurse." } as SimEvent]);
      hooks.voice!.bank?.warm(["car"], 1, true);
      expect(read).not.toHaveBeenCalled();
    }
    hooks.dispose();
  });

  function blocked() {
    const { ctx, spans } = clock();
    const reads: string[] = [];
    const bank = new WordBank(ctx, () => ctx.destination, async file => {
      reads.push(file);
      const ms = reads.length === 1 ? 10 : reads.length <= 4 ? 100 : 20;
      await new Promise(resolve => setTimeout(resolve, ms));
      return new ArrayBuffer(reads.length);
    });
    const voice = new WordVoice({ bank: () => bank, volume: () => 1, enabled: () => true });
    const words = new WordEvents(voice, 0, 60, ["young", "big", "morning", "hard"]);
    words.observe([assigned(1, "morning"), progress("lock", 1), progress("advance", 2)]);
    return { words, reads, spans };
  }

  it("uses the only free slot for the locked word despite another deal and a partial backspace", async () => {
    const { words, reads, spans } = blocked();
    words.observe([progress("back", 1), { type: "word-released", seat: 1, word: 1 } as SimEvent,
      { type: "word-released", seat: 0, word: 2 } as SimEvent, assigned(2, "hard")]);
    expect(reads).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(35);
    words.observe([word("morning", 3)]);
    expect(spans).toHaveLength(1);
    expect(reads[4]).toBe(catalogue.morning![1.1]!.file);
    await vi.advanceTimersByTimeAsync(100);
    words.observe([{ ...word("hard", 4), word: 2 } as SimEvent]);
    expect(spans).toHaveLength(2);
    expect(reads).toHaveLength(8);
    expect(new Set(reads).size).toBe(8);
  });

  it("restores the waiting deal if the lock is released before a slot opens", async () => {
    const { words, reads } = blocked();
    words.observe([assigned(2, "hard"), progress("back", 0)]);
    await vi.advanceTimersByTimeAsync(10);
    expect(reads[4]).toBe(catalogue.hard![1.1]!.file);
  });

  it.each(["back", "release", "complete", "reuse"])("drops the old preference on %s", async end => {
    const { words, reads } = blocked();
    words.observe([end === "back" ? progress("back", 0) : end === "complete" ? word("morning", 3)
      : end === "reuse" ? assigned(1, "day") : { type: "word-released", seat: 0, word: 1 } as SimEvent,
      assigned(2, "hard")]);
    await vi.advanceTimersByTimeAsync(10);
    expect(reads[4]).toBe(catalogue.hard![1.1]!.file);
  });
});

describe("word playback on the audio clock", () => {
  it.each([30, 60, 90])("schedules 200 completions at %i WPM without double starts or overlap", async wpm => {
    const { voice, spans, ramps, duck } = await library();
    const words = new WordEvents(voice, 0, wpm, []);
    for (let i = 1; i <= 200; i++) {
      advance(Math.round(60000 / wpm));
      const e = word("word" + i, i);
      const key = now();
      const progress = { type: "word-progress", seat: 0, result: "advance" } as SimEvent;
      words.observe([word("other", i, 1), ...Array(4).fill(progress), e, { ...e }]);
      expect(duck).toHaveBeenLastCalledWith(true);
      expect(spans).toHaveLength(i);
      const latest = spans.at(-1)!;
      expect(latest.id).toBe(i);
      expect(latest.issued - key).toBeLessThanOrEqual(20);
      expect(latest.start - key).toBeLessThanOrEqual(20);
      if (i > 1) {
        const previous = spans[i - 2]!;
        expect(previous.end).toBeLessThanOrEqual(latest.start);
        expect(previous.end - key).toBeLessThanOrEqual(60);
      }
    }
    advance(3000);
    expect(spans).toHaveLength(200);
    expect(duck).toHaveBeenLastCalledWith(false);
    expect(duck.mock.calls).toHaveLength(wpm === 30 ? 400 : 2);
    expect(ramps.every(r => r.level === 0 && Math.abs(r.at - r.from - 12) < .001)).toBe(true);
    expect(ramps.length).toBe(wpm === 30 ? 0 : 199);
    voice.dispose();
  });

  it("replaces scheduled starts, holds a single fade and waits for it before machine speech", async () => {
    const m = machine(80);
    const { voice, spans } = await library();
    voice.say("word1");
    advance(100);
    voice.say("word2");
    advance(4);
    voice.say("word3");
    expect(spans[1]!.end).toBeLessThan(spans[1]!.start);
    expect(spans[2]!.start).toBeCloseTo(112);
    advance(20);
    voice.say("missing");
    advance(11);
    expect(m.spoken).toHaveLength(0);
    advance(2);
    expect(m.spoken[0]!.at).toBeGreaterThanOrEqual(spans[2]!.end);
    voice.say("word4");
    advance(79);
    expect(spans).toHaveLength(3);
    advance(2);
    expect(spans).toHaveLength(4);
    voice.dispose();
  });

  it.each([
    { id: "60-269", wpm: 60, rate: 1.1, readyAt: 230 },
    { id: "90-438", wpm: 90, rate: 1.2, readyAt: 153 },
  ] as const)("keeps car playing through repeated unavailable replays ($id)", async ({ wpm, rate, readyAt }) => {
    // Relative to word completion, rounded up to the next fake-clock millisecond.
    const normal = catalogue.car![1]!;
    const duration = catalogue.car![rate]!.durationMs;
    const { ctx, spans } = clock(duration);
    const bank = new WordBank(ctx, () => ctx.destination, async file => {
      if (file === normal.file) await new Promise(resolve => setTimeout(resolve, readyAt));
      return new ArrayBuffer(file === normal.file ? 100 : rate * 100);
    });
    const warm = vi.spyOn(bank, "warm");
    const notice = vi.fn(), duck = vi.fn();
    const voice = new WordVoice({ bank: () => bank, volume: () => 1, enabled: () => true, notice, duck });
    const words = new WordEvents(voice, 0, wpm, ["car"]);
    words.preload();
    await vi.advanceTimersByTimeAsync(0);
    words.observe([word("car", 1)]);
    warm.mockClear();
    advance(100);
    expect(words.replay()).toBe(false);
    advance(25);
    expect(words.replay()).toBe(false);
    expect(warm.mock.calls).toEqual([[["car"], 1, true], [["car"], 1, true]]);
    expect(notice.mock.calls).toEqual([["No local English voice available."]]);
    expect(spans[0]!.cut).toBeUndefined();
    await vi.advanceTimersByTimeAsync(duration - 126);
    expect(bank.find("car", 1)).toBeDefined();
    expect(voice.busy).toBe(true);
    expect(duck.mock.calls).toEqual([[true]]);
    advance(1);
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ id: Math.round(rate * 100), start: 0, ended: duration });
    expect(voice.busy).toBe(false);
    expect(duck.mock.calls).toEqual([[true], [false]]);
    expect(words.replay()).toBe(true);
    expect(spans.map(s => s.id)).toEqual([Math.round(rate * 100), 100]);
    voice.dispose();
    bank.dispose();
  });

  it("still cuts the previous take for a new word without a source", async () => {
    const { voice, spans, duck } = await library();
    voice.say("word1");
    advance(100);
    expect(voice.say("missing")).toBe(false);
    expect(spans[0]!.end).toBeCloseTo(112);
    expect(duck.mock.calls).toEqual([[true], [false]]);
    voice.dispose();
  });

  it("does not replay a late decode and selects a pre-compressed take, including normal replay", async () => {
    const m = machine(0);
    const { ctx, spans } = clock();
    const read = vi.fn(async (file: string) => new ArrayBuffer(+file.slice(1)));
    const bank = new WordBank(ctx, () => ctx.destination, read, { test: {
      1: { file: "/1", durationMs: 900 }, 1.1: { file: "/2", durationMs: 810 }, 1.2: { file: "/3", durationMs: 750 },
    } });
    const voice = new WordVoice({ bank: () => bank, volume: () => .5, enabled: () => true });
    voice.say("test", 1.2);
    bank.warm(["test"], 1.1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(m.spoken).toHaveLength(1);
    expect(read).toHaveBeenCalledTimes(3);
    expect(spans).toHaveLength(0);
    for (const rate of [1.2, 1.1, 1] as const) { voice.say("test", rate); advance(1500); }
    expect(spans.map(s => s.id)).toEqual([3, 2, 1]);
    voice.dispose();
  });

  it("fades an active line before a file and defers the next line until the word ends", async () => {
    const { voice, bank, spans, ramps } = await library();
    const play = (after: number) => bank.play(bank.find("word1", 1)!, after, () => {});
    voice.callout(1, play);
    advance(50);
    voice.say("word2");
    expect(spans[0]!.end).toBeCloseTo(62);
    expect(spans[1]!.start).toBe(spans[0]!.end);
    expect(ramps.at(-1)!.level).toBe(0);
    advance(700);
    voice.callout(2, play);
    expect(spans).toHaveLength(2);
    advance(720);
    expect(spans).toHaveLength(3);
    expect(spans[2]!.start).toBeGreaterThanOrEqual(spans[1]!.end);
    voice.stop();
    advance(100);
    expect(voice.busy).toBe(false);
    voice.dispose();
  });

  it("drops expired and paused lines, even after a stale file end", async () => {
    const { voice } = await library();
    const play = vi.fn();
    voice.say("word1");
    voice.callout(1, play);
    advance(1500);
    voice.say("word2");
    advance(100);
    voice.say("word3");
    voice.callout(1, play);
    advance(30);
    expect(voice.busy).toBe(true);
    voice.stop();
    advance(2000);
    expect(play).not.toHaveBeenCalled();
    expect(voice.busy).toBe(false);
    voice.dispose();
  });

  it("routes each review take, other buses and existing reverb through ducking, bypassing Zoey", async () => {
    const { ctx, wires, sources, ramps, ducked } = clock();
    vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    const audio = new RecordedCardAudio(() => ctx, undefined, () => 0, true);
    audio.preload();
    await vi.advanceTimersByTimeAsync(0);
    audio.setLevels({ ...DEFAULT_SOUND_LEVELS, voice: 50 });
    audio.duckWords(true);
    expect(ramps.map(r => r.level)).toEqual(Array(2).fill(10 ** (-9 / 20) / 2));
    const paths = (node: object, depths = 0): number[] => {
      if (node === ctx.destination) return [depths];
      const down = ducked.has((node as GainNode).gain);
      return (wires.get(node) ?? []).flatMap(next => paths(next, depths + (down ? 1 : 0)));
    };
    for (const card of REVIEW_SOUNDS) {
      expect(soundCard(card.id)).toBe(card);
      expect(new Set(card.files).size).toBe(2);
      expect(audio.play(card)).toBeDefined();
      await vi.advanceTimersByTimeAsync(0);
      expect(paths(sources.at(-1)!)).toEqual([1]);
    }
    const sample = REVIEW_SOUNDS[0];
    for (const bus of ["music", "typing", "ambience", "warnings", "world"] as const) {
      expect(audio.play(sample, { bus, send: .1 })).toBeDefined();
      expect(paths(sources.at(-1)!)).toEqual([1, 1]);
    }
    expect(audio.play(sample, { bus: "pronunciation" })).toBeDefined();
    expect(paths(sources.at(-1)!)).toEqual([0]);
    audio.dispose();
  });

  it("ramps the dry mix and reverb return down 9 dB in 8 ms and back to unity in 140 ms", () => {
    const { ctx, ramps } = clock();
    vi.stubGlobal("fetch", async () => { throw Error("no files"); });
    const audio = new RecordedCardAudio(() => ctx, undefined, undefined, true);
    audio.preload();
    audio.duckWords(true);
    advance(50);
    audio.setLevels({ ...DEFAULT_SOUND_LEVELS, effects: 40 });
    audio.duckWords(false);
    expect(ramps).toEqual([
      ...Array(2).fill({ from: 0, level: 10 ** (-9 / 20), at: 8 }),
      ...Array(2).fill({ from: 50, level: 1, at: 190 }),
    ]);
    audio.dispose();
  });
});

describe("local speech", () => {
  const trials = [30, 60, 90].flatMap(wpm => [0, 80, 400].map(delay => ({ wpm, delay })));
  it.each(trials)("cancels immediately at $wpm WPM with $delay ms stop latency, discarding stale words", ({ wpm, delay }) => {
    const m = machine(delay, true);
    const voice = new WordVoice({ bank: () => undefined, volume: () => .35, enabled: () => true });
    const words = new WordEvents(voice, 0, wpm, []);
    const arrivals = new Map<string, number>();
    for (let i = 0; i < 200; i++) {
      advance(Math.round(60000 / wpm));
      const text = "test" + i;
      arrivals.set(text, now());
      const active = m.synth.speaking;
      const count = m.cancels.length;
      words.observe([word(text, i)]);
      if (active) {
        expect(m.cancels).toHaveLength(count + 1);
        expect(m.cancels.at(-1)! - arrivals.get(text)!).toBeLessThanOrEqual(20);
      }
    }
    advance(3000);
    expect(m.overlaps).toBe(0);
    expect(m.spoken).toHaveLength(delay === 400 && wpm !== 30 ? 100 : 200);
    expect(new Set(m.spoken.map(s => s.text)).size).toBe(m.spoken.length);
    for (const s of m.spoken) {
      expect(s.at - arrivals.get(s.text)!).toBeLessThanOrEqual(250);
      expect(s.volume).toBe(.35);
    }
    expect(voice.busy).toBe(false);
    voice.dispose();
  });

  it.each([false, true])("speaks immediately at the real last key and preserves frame order and hashes (souls %s)", souls => {
    const m = machine(0);
    const header = survivalHeader({ seed: 73, preset: "balanced", policy: "stand", bot: "standard", arena: "open",
      skills: DEFAULT_SKILLS, souls: souls ? 1 : undefined, wpm: 60 });
    const live = createMatchRunner(header), control = createMatchRunner(header);
    const voice = new WordVoice({ bank: () => undefined, volume: () => 1, enabled: () => true });
    const reader = new WordEvents(voice, 0, 60, header.deck.map(w => w.text));
    for (const runner of [live, control]) runner.send({ type: "start" });
    for (let tick = 0; tick < 300 && !chooseWord(live.world, 0); tick++) {
      live.tick(); control.tick();
    }
    const target = chooseWord(live.world, 0)!.text;
    for (const ch of target) {
      expect(m.spoken).toHaveLength(0);
      advance(100);
      for (const runner of [live, control]) runner.send({ type: "key", seat: 0, ms: now(),
        letter: ch.charCodeAt(0) - 97, origin: { x: 0, z: 0 }, aim: null });
      reader.afterKey(live.world);
    }
    expect(m.spoken.map(s => s.text)).toEqual([target]);
    expect(m.spoken[0]!.at).toBe(now());
    live.tick(); control.tick();
    expect(reader.drainFrame(live, true)).toEqual(control.drain());
    expect(live.hashes()).toEqual(control.hashes());
    expect(live.replay()).toEqual(control.replay());
    expect(m.spoken).toHaveLength(1);
    expect(reader.replay()).toBe(true);
    expect(m.spoken.map(s => s.text)).toEqual([target, target]);
    voice.dispose();
  });

  it("only keeps the newest request and recovers even with a stuck pending flag", () => {
    const m = machine(80, true);
    const voice = new WordVoice({ bank: () => undefined, volume: () => 1, enabled: () => true });
    voice.say("first");
    advance(20); voice.say("second");
    advance(20); voice.say("third");
    advance(60);
    expect(m.spoken.map(s => s.text)).toEqual(["first", "third"]);
    m.synth.pending = true;
    voice.say("expired");
    advance(2100);
    expect(m.cancels).toEqual([20, 100, 1100, 2100]);
    m.synth.pending = false;
    voice.say("fresh");
    expect(m.spoken.map(s => s.text)).toEqual(["first", "third", "fresh"]);
    voice.stop();
    advance(100);
    expect(voice.busy).toBe(false);
    voice.dispose();
  });

  it.each([250, 251])("checks the 250 ms deadline against actual silence at %i ms", delay => {
    const m = machine(delay, true);
    const duck = vi.fn();
    const voice = new WordVoice({ bank: () => undefined, volume: () => 1, enabled: () => true, duck });
    voice.say("before");
    voice.say("boundary");
    advance(260);
    expect(m.spoken.map(s => s.text)).toEqual(delay === 250 ? ["before", "boundary"] : ["before"]);
    if (delay > 250) expect(duck).toHaveBeenLastCalledWith(false);
    voice.dispose();
  });

  it("does not duck or speak with a disabled switch, zero voice level or hidden document", () => {
    const m = machine(0);
    let blocked = false, enabled = false;
    const duckWords = vi.fn();
    const hooks = createSoundHooks({ audio: { preload() {}, play: () => undefined, dispose() {}, duckWords },
      pronunciation: { enabled: () => enabled, blocked: () => blocked, notice() {}, deck: [], wpm: 30 } });
    hooks.onEvents([], { seats: [], skills: {} } as unknown as World);
    hooks.words!.observe([word("disabled", 1)]);
    enabled = true;
    hooks.setLevels({ ...DEFAULT_SOUND_LEVELS, voice: 0 });
    hooks.words!.observe([word("silent", 2)]);
    hooks.setLevels({ ...DEFAULT_SOUND_LEVELS, master: 50, voice: 30 });
    blocked = true;
    hooks.words!.observe([word("hidden", 3)]);
    expect(duckWords).not.toHaveBeenCalled();
    blocked = false;
    hooks.words!.observe([word("ready", 4)]);
    expect(m.spoken).toEqual([{ text: "ready", at: now(), rate: 1, volume: .15 }]);
    hooks.clear();
    expect(m.synth.speaking).toBe(false);
    expect(duckWords.mock.calls).toEqual([[true], [false]]);
    hooks.dispose();
  });

  it("never selects a network voice or reads an old word when voices arrive late", () => {
    const m = machine(0);
    const voices = m.synth.getVoices;
    m.synth.getVoices = () => [voices()[0]!];
    const notice = vi.fn();
    const voice = new WordVoice({ bank: () => undefined, volume: () => 1, enabled: () => true, notice });
    expect(voice.say("no")).toBe(false);
    expect(voice.say("still")).toBe(false);
    expect(notice).toHaveBeenCalledTimes(1);
    m.synth.getVoices = voices;
    voice.say("ready");
    expect(m.spoken.map(s => s.text)).toEqual(["ready"]);
    voice.dispose();
  });

  it.each([[44, 1], [45, 1.1], [74, 1.1], [75, 1.2]])("changes after two intervals at %i WPM", (wpm, expected) => {
    const m = machine(0);
    const voice = new WordVoice({ bank: () => undefined, volume: () => 1, enabled: () => true });
    const words = new WordEvents(voice, 0, 30, []);
    for (let i = 0; i < 3; i++) {
      advance(Math.floor(60000 / wpm!));
      words.study("short");
    }
    words.replay();
    expect(m.spoken.map(s => s.rate)).toEqual([1, 1, expected, 1]);
    voice.dispose();
  });

  it("uses each completed golden position once, with punctuation, edits, a hidden token and omitted spaces", () => {
    const m = machine(0);
    const voice = new WordVoice({ bank: () => undefined, volume: () => 1, enabled: () => true });
    const words = new WordEvents(voice, 0, 60, []);
    const progress = (typed: number, result = "right") => words.observe([{ type: "golden-progress", seat: 0, id: 2, result, typed } as SimEvent]);
    words.observe([{ type: "golden-open", seat: 0, id: 2, tick: 1, text: "I'll go, go.", hidden: [1], until: 50, total: 50 }]);
    progress(2); progress(3);
    expect(words.replay()).toBe(false);
    progress(4); progress(5); progress(6); progress(6, "wrong"); progress(6, "reveal");
    expect(m.spoken.map(s => s.text)).toEqual(["I'll"]);
    progress(8); progress(6, "back"); progress(8); progress(10); progress(12);
    words.observe([{ type: "golden-done", seat: 0, id: 2 } as SimEvent]);
    progress(12);
    expect(m.spoken.map(s => s.text)).toEqual(["I'll", "go", "go"]);
    voice.dispose();
  });

  it("lets the launch and wave callouts wait, expires after 800 ms and clears on mute or pause", () => {
    const m = machine(0);
    const lines: string[] = [];
    const hooks = createSoundHooks({ pronunciation: { wpm: 45, deck: [], enabled: () => true, blocked: () => false, notice() {} },
      audio: { preload() {}, dispose() {}, play(card) {
        if (card.bus !== "pronunciation") return;
        lines.push(card.id);
        return () => lines.push("stop");
      } } });
    const world = { seats: [{ loadout: { guard: "dash" } }], beasts: { list: [] }, skills: {} } as unknown as World;
    function shout(wave = false) {
      const event = wave ? { type: "wave-start" } : { type: "cast", seat: 0, slot: 1, state: "resolved" };
      hooks.onEvents([{ ...event, tick: 1 } as SimEvent], world);
      hooks.frame(world, { now: now() } as FrameInfo);
    }
    hooks.voice!.say("cast");
    shout();
    expect(lines).toEqual([]);
    advance(799); m.finish();
    expect(lines).toEqual(["callout-k1"]);
    hooks.voice!.say("cut");
    shout(true);
    advance(801); m.finish();
    expect(lines).toEqual(["callout-k1", "stop"]);
    hooks.voice!.say("wave");
    shout(true);
    advance(150); m.finish();
    expect(lines.at(-1)).toBe("ui-countdown-go");
    hooks.voice!.say("pause");
    shout(true);
    hooks.words!.pause();
    hooks.voice!.say("mute");
    shout(true);
    hooks.setLevels({ ...DEFAULT_SOUND_LEVELS, muted: true });
    expect(hooks.voice!.say("muted")).toBe(false);
    advance(3000);
    expect(lines).toEqual(["callout-k1", "stop", "ui-countdown-go", "stop"]);
    hooks.dispose();
  });
});

it("xg43 a stopped reader cannot cancel another reader after a delayed stop", () => {
  const m = machine(81);
  const reader = () => new WordVoice({ bank: () => undefined, volume: () => 1, enabled: () => true });
  const first = reader(), second = reader();
  try {
    first.say("river");
    first.stop();
    advance(81);
    expect(second.say("moon")).toBe(true);
    advance(1050);
    expect(m.cancels).toHaveLength(1);
    expect(m.synth.speaking).toBe(true);
    advance(500);
    expect(vi.getTimerCount()).toBe(0);
    expect(first.say("water")).toBe(true);
    expect(m.spoken.at(-1)?.text).toBe("water");
  } finally { first.dispose(); second.dispose(); }
});

it("xg51 falls back to local English when Opus decoding fails without WebCodecs", async () => {
  vi.stubGlobal("AudioDecoder", undefined);
  const local = machine(0), { ctx, spans } = clock();
  const decode = vi.spyOn(ctx, "decodeAudioData").mockRejectedValue(new DOMException("Opus", "EncodingError"));
  const bank = new WordBank(ctx, () => ctx.destination, async () => new ArrayBuffer(1));
  const voice = new WordVoice({ bank: () => bank, volume: () => 1, enabled: () => true });
  bank.warm(["thank"], 1);
  await vi.advanceTimersByTimeAsync(0);
  expect(decode).toHaveBeenCalledOnce();
  voice.say("thank");
  await vi.advanceTimersByTimeAsync(2000);
  expect(local.spoken.map(row => row.text)).toEqual(["thank"]);
  expect(spans).toHaveLength(0);
  voice.dispose();
});

it.each([false, true])("does not warm an exiting or muted study deck (muted=%s)", async muted => {
  const { studyVoice } = await import("../../src/audio/study-voice");
  const { defaultValue } = await import("../../src/app/storage");
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const fetch = vi.fn(async () => ({ ok: false }));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("AudioContext", class {
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    async close() {}
  });
  const study = studyVoice(doc as unknown as Document, { ...defaultValue("settings"), muted }, true, 35);
  try {
    study.prepare(["cold"]);
    doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
    expect(fetch).not.toHaveBeenCalled();
    doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "c" }));
    expect(fetch).toHaveBeenCalledTimes(muted ? 0 : 1);
  } finally {
    study.dispose();
    vi.unstubAllGlobals();
  }
});

it.each([251, 300])("xg102 a closed review leaves no stale poll after a %i ms cancel", delay => {
  const m = machine(delay);
  const reader = () => new WordVoice({ bank: () => undefined, volume: () => 1, enabled: () => true });
  const old = reader(), next = reader();
  const replacement = delay === 251;
  try {
    old.say("river");
    old.stop(); // show() stops combat before opening the listening prompt
    old.say("sun", 1, () => {
      // No gloss: review-card.show synchronously stops and reads the next card.
      old.stop();
      if (replacement) old.say("moon", 1, () => {});
    });
    if (replacement) {
      advance(252);
      expect(m.spoken.map(s => s.text)).toEqual(["river", "moon"]);
      old.stop();
    }
    advance(delay);
    next.say("water");
    advance(1100);
    if (process.env.XG102) console.log("XG102", JSON.stringify({ delay, spoken: m.spoken, cancels: m.cancels }));
    expect(m.cancels).toEqual(replacement ? [0, 252] : [0]);
    expect(m.synth.speaking).toBe(true);
    advance(500);
    expect(next.busy).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  } finally { old.dispose(); next.dispose(); }
});

it.each([false, true])("xg102 interleaves callouts, replay, reversed loads and mute (local %s)", async local => {
  const m = local ? machine(80) : undefined;
  const { ctx, spans, ramps } = clock();
  // Keep the game's two gain ramps. Only the clock, bytes and audio outputs are fake.
  vi.stubGlobal("fetch", async () => { throw Error("offline"); });
  const mix = new RecordedCardAudio(() => ctx, undefined, () => 0, true);
  mix.preload();
  const names = ["callout-k1", "river", "moon", "sun", "wind", "water"];
  const decoded: { name: string; at: number }[] = [];
  const buffer = (id: number, ms: number) => ({ id, duration: ms / 1000, length: 1, numberOfChannels: 1 }) as unknown as AudioBuffer;
  vi.spyOn(ctx, "decodeAudioData").mockImplementation(async bytes => {
    const id = bytes.byteLength, name = names[id]!;
    decoded.push({ name, at: now() });
    return buffer(id, catalogue[name]![1]!.durationMs);
  });
  const bank = new WordBank(ctx, () => ctx.destination, async file => {
    const id = names.findIndex(name => file.endsWith("/" + name + "-100.ogg"));
    await new Promise(resolve => setTimeout(resolve, [0, 1, 290, 25, 5, 200][id]));
    return new ArrayBuffer(id);
  });
  const hooks = createSoundHooks({ pronunciation: { deck: [], wpm: 35, enabled: () => true, blocked: () => false, notice() {} },
    audio: { bank, preload() {}, dispose() { bank.dispose(); mix.dispose(); },
      duckWords: active => mix.duckWords(active),
      play(card, options) {
        if (card.id === names[0]) return bank.play(buffer(0, card.lengthMs), options?.startAt ?? 0, () => {});
      } } });
  const voice = hooks.voice!, words = hooks.words!, failed = vi.fn();
  const world = { seats: [{ loadout: { guard: "dash" } }], beasts: { list: [] }, skills: {} } as unknown as World;
  const line = (tick: number) => {
    hooks.onEvents([{ type: "cast", seat: 0, slot: 1, state: "resolved", tick } as SimEvent], world);
    hooks.frame(world, { now: now() } as FrameInfo);
  };
  const samples: { at: number; event: string; words: number; lines: number }[] = [];
  const at = async (ms: number, event: string, run: () => void) => {
    await vi.advanceTimersByTimeAsync(ms - now());
    run();
    // A scheduled but still silent file occupies the word slot too.
    const scheduled = spans.filter(s => s.id && s.start > ms && s.end > s.start).length;
    samples.push({ at: now(), event, words: Number(!!voice["waiting"]) + Number(!!voice["cancelLoad"]) + scheduled,
      lines: Number(!!voice["waitingLine"]) });
  };
  const mute = (muted: boolean) => hooks.setLevels({ ...DEFAULT_SOUND_LEVELS, muted });
  const replay = () => voice.say("sun", 1, failed);
  try {
    await at(0, "line", () => { line(1); words.prepare(["river"]); });
    await at(10, "river", () => words.observe([word("river", 1)]));
    await at(13, "/ river", () => words.replay());
    await at(30, "moon", () => words.observe([word("moon", 2)]));
    await at(45, "show sun", () => { words.pause(); bank.warm(["sun", "wind"], 1, true); replay(); });
    await at(47, "/ sun", replay);
    await at(49, "line", () => line(241));
    await at(51, "button sun", replay);
    await at(72, "/ sun", replay);
    await at(80, "mute", () => mute(true));
    await at(81, "muted sun", () => expect(replay()).toBe(false));
    await at(84, "unmute + sun", () => { mute(false); replay(); });
    await at(161, "button sun", replay);
    await at(164, "/ sun", replay);
    await at(180, "mute", () => mute(true));
    await at(185, "unmute + sun", () => { mute(false); replay(); });
    await at(210, "close", () => words.pause());
    await at(213, "wind", () => words.observe([word("wind", 3)]));
    await at(215, "line", () => line(481));
    await at(2750, "show water", () => { words.pause(); voice.say("water", 1, failed); });
    await at(2755, "mute", () => mute(true));
    await at(2760, "unmute + wind", () => { mute(false); words.observe([word("wind", 4)]); });
    await at(4600, "idle", () => {});
    const audible = [
      ...spans.filter(s => s.end > s.start).map(s => ({ name: names[s.id], start: s.start, end: s.end })),
      ...m?.spoken.map((s, i) => ({ name: "tts " + s.text, start: s.at, end: m.ends[i]! })) ?? [],
    ].sort((a, b) => a.start - b.start);
    const overlap = Math.max(0, ...audible.slice(1).map((s, i) => audible[i]!.end - s.start));
    const releases = ramps.filter(r => r.level === 1);
    if (process.env.XG102) console.log("XG102", JSON.stringify({ local, names, samples, decoded, spans, audible,
      cancels: m?.cancels, overlap, ramps }));
    expect(overlap).toBeLessThan(.001);
    expect(samples.every(s => s.words <= 1 && s.lines <= 1)).toBe(true);
    expect(samples.find(s => s.at === 49)).toMatchObject({ words: 1, lines: 1 });
    expect(decoded.map(d => d.name)).toEqual(["river", "wind", "sun", "moon", "water"]);
    expect(audible.map(s => s.name)).toEqual(["callout-k1", "river", ...(local ? ["tts moon"] : ["sun"]),
      "sun", "sun", "sun", "wind", "callout-k1", ...(local ? ["tts water"] : []), "wind"]);
    expect(spans.every(s => s.ended !== undefined && (s.cut === undefined || s.end - s.cut <= 60))).toBe(true);
    expect(releases.length).toBeGreaterThan(0);
    expect(releases.at(-1)!.at).toBeCloseTo(spans.at(-1)!.ended! + 140);
    expect(failed).not.toHaveBeenCalled();
    expect(voice.busy).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  } finally { hooks.dispose(); }
});
