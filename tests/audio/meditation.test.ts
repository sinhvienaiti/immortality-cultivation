import { describe, expect, it, vi } from "vitest";
import { createWorld } from "../../src/sim/world";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { testHeader } from "../local/fakes";
import type { FrameInfo } from "../../src/app/contracts";
import type { LocalState } from "../../src/content/types";
import { MeditationAudio } from "../../src/audio/meditation";
import { createSoundHooks, type AudioPlayOptions } from "../../src/audio/hooks";
import type { SoundCard } from "../../src/audio/catalog";
import type { SessionEvent } from "../../src/tinh-tu/sim/session";

function fixture(reduced = false) {
  const played: { id: string; options: AudioPlayOptions }[] = [];
  const stop = vi.fn(), dispose = vi.fn();
  const sink = { preload() {}, dispose, play(card: SoundCard, options: AudioPlayOptions = {}) {
    played.push({ id: card.id, options });
    return Object.assign(stop, { durationMs: 4000, isActive: () => false });
  } };
  return { audio: new MeditationAudio(sink, () => reduced), played, stop, dispose, sink };
}
const spawn = (kind: "minh" | "thuong" | "tam-ma", tick: number): SessionEvent => ({ type: "spawn", kind, tick, serial: tick, word: 0, point: 0 });
const wrongPick: SessionEvent = { type: "done", tick: 90, serial: 45, kind: "tam-ma", word: 0,
  text: "interest", errors: 0, totalTicks: 40, meaningShown: false, labelled: false, first: true };
const end = (completed: boolean): SessionEvent => ({ type: "end", tick: 3600, result: { completed, score: completed ? 80 : 0, minh: 6, thuong: 5, wrong: 0 } });

describe("Tĩnh Tu presentation audio", () => {
  it("uses drained spawns, with no enlightenment for session completion alone", () => {
    const f = fixture();
    f.audio.start(0); f.audio.events([spawn("minh", 30), spawn("thuong", 31), spawn("tam-ma", 32), wrongPick], 1500);
    expect(f.played.map(p => p.id)).toEqual(["meditation-leaf-arrive", "meditation-heart-demon"]);
    f.audio.events([end(false)], 60_000);
    f.audio.events([spawn("minh", 3650)], 61_000);
    expect(f.played).toHaveLength(2);
    f.audio.start(62_000); f.audio.events([end(true)], 122_000);
    expect(f.played).toHaveLength(2);
    f.audio.dispose();
  });
  it("does not reveal a demon at spawn, and sounds only a completed wrong choice", () => {
    const f = fixture(); f.audio.start(0); f.audio.events([spawn("tam-ma", 30)], 500);
    expect(f.played.map(p => p.id)).toEqual(["meditation-leaf-arrive"]);
    f.audio.events([wrongPick], 1500);
    expect(f.played.at(-1)?.id).toBe("meditation-heart-demon");
    f.audio.dispose();
  });
  it("owns one water source, stops on exit and never catches up missed loops", () => {
    const f = fixture();
    f.audio.start(0); f.audio.frame(0); f.audio.frame(10); f.audio.frame(90_000);
    expect(f.played.map(p => p.id)).toEqual(["meditation-water-loop", "meditation-water-loop"]);
    f.audio.stop(); expect(f.stop).toHaveBeenCalled();
    f.audio.frame(100_000); expect(f.played).toHaveLength(2);
    f.audio.dispose(); f.audio.start(101_000); f.audio.cue("ui-confirm", 101_000);
    expect(f.dispose).toHaveBeenCalledOnce(); expect(f.played).toHaveLength(2);
  });
  it("reduces gain, tails and leaf density while preserving wrong-pick feedback", () => {
    const f = fixture(true);
    f.audio.start(0); f.audio.events([spawn("minh", 1), spawn("thuong", 20), spawn("tam-ma", 21), wrongPick], 1500); f.audio.frame(1000);
    expect(f.played.map(p => p.id)).toEqual(["meditation-leaf-arrive", "meditation-heart-demon", "meditation-water-loop"]);
    expect(f.played.every(p => p.options.gainDb === -6)).toBe(true);
    expect(f.played[0]!.options.duration).toBe(.6);
    expect(f.played[2]!.options.fadeSeconds).toBe(.08);
    f.audio.dispose();
  });
  it("plays accepted UI feedback without waiting for a simulation frame, including reduced", () => {
    const f = fixture(), hooks = createSoundHooks({ audio: f.sink, reduced: () => true });
    hooks.playUi("ui-panel-open"); hooks.playUi("ui-confirm");
    expect(f.played.map(p => p.id)).toEqual(["ui-panel-open", "ui-confirm"]);
    expect(f.played.every(p => p.options.gainDb === -6)).toBe(true);
    hooks.dispose(); f.audio.dispose();
  });
});


it("signals only cooldown-to-ready edges for ordinary skills, without writing state", () => {
  const f = fixture(), hooks = createSoundHooks({ audio: f.sink }), w = createWorld(THANH_THACH_AI, 1, testHeader());
  const info: FrameInfo = { now: 0, dt: 1 / 60, worldDt: 0, alpha: 0, local: {} as LocalState };
  const word = w.words.live[w.words.seats[0]!.slots[1]!]!;
  word.state = "cooldown"; hooks.frame(w, info);
  word.state = "ready";
  const before = JSON.stringify(w);
  hooks.frame(w, { ...info, now: 1000 }); hooks.frame(w, { ...info, now: 2000 });
  expect(JSON.stringify(w)).toBe(before);
  expect(f.played.filter(p => p.id === "ui-skill-ready")).toHaveLength(1);
  hooks.dispose(); f.audio.dispose();
});
