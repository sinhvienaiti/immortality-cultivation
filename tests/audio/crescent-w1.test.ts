import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { CRESCENT_MARKS, CRESCENT_SOUNDS } from "../../src/audio/crescent-w1";
import { createSoundHooks, type AudioPlayback, type CardAudio } from "../../src/audio/hooks";
import type { SimEvent, World } from "../../src/content/types";

type Fx = Extract<SimEvent, { type: "skill-fx" }>;
const LAUNCH = [51, 102, 153, 204, 255, 306];
const fx = (stage: Fx["stage"], tick: number, shot: number, more: object = {}): Fx => ({
  type: "skill-fx", tick, seat: 0, skill: "nguyet-nhan-lien-hoan", stage, x: 0, z: 0, toX: 0, toZ: -10, count: 1,
  crescent: { castId: 7, castTick: 0, shot, wave: shot, angleMdeg: 0, launchTick: LAUNCH[Math.max(0, shot)]!, widthMm: 25_000, sizePm: 1000, dirX1e6: 0, dirZ1e6: -1_000_000, ...more },
});
const world = (tick: number, phase = "wave"): World => ({ tick, phase, seats: [{}] }) as unknown as World;

/** Plays a whole cast frame by frame and returns [tick, take] of every crescent sound, and its stop calls. */
function play(events: readonly SimEvent[], until = 540, phaseAt: (tick: number) => string = () => "wave") {
  const log: [number, string][] = [], stop = vi.fn();
  let tick = 0;
  const audio: CardAudio = { preload() {}, dispose() {}, play: card => {
    if (card.id.startsWith("crescent-w1:")) log.push([tick, card.id.slice(12)]); else if (card.id.startsWith("kiem-")) log.push([tick, card.id]);
    return Object.assign(() => { stop(); }, { isActive: () => true }) as AudioPlayback;
  } };
  const hooks = createSoundHooks({ audio });
  const w = world(0) as { tick: number; phase: string };
  for (tick = 0; tick < until; tick += 1) {
    w.tick = tick; w.phase = phaseAt(tick);
    hooks.onEvents(events.filter(e => e.tick === tick), w as unknown as World);
    hooks.frame(w as unknown as World, { now: tick * 1000 / 60, alpha: 0, dt: 1 / 60, worldDt: 1 / 60 } as unknown as FrameInfo);
  }
  hooks.dispose();
  return { log, stop };
}
const cast = (skip: readonly number[] = []): SimEvent[] => [fx("crescent-charge", 0, -1), ...LAUNCH.flatMap((t, shot) => skip.includes(shot) ? [] : [fx("crescent-launch", t, shot)])];
const at = (log: readonly [number, string][], take: string): number[] => log.filter(([, t]) => t === take).map(([t]) => t);

describe("Crescent Barrage w1 sound", () => {
  it("has a recorded file behind every take", () => {
    for (const card of CRESCENT_SOUNDS) for (const file of card.files!) {
      expect(file).toMatch(/^\/assets\/immortality-cultivation\/audio\/sfx\/crescent-w1\/[\w-]+\.ogg$/);
      expect(existsSync(new URL("../../public" + file, import.meta.url)), file).toBe(true);
    }
  });
  it("follows the lab's marks: charge, each launch, the giant's wind-up and the fire, with no old sword cue", () => {
    const { log } = play(cast());
    expect(at(log, "hum")).toEqual([0, 276]);
    expect(at(log, "preverb")).toEqual([0, 276]);
    expect([1, 2, 3, 4].flatMap(n => at(log, "whoosh-" + n)).sort((a, b) => a - b)).toEqual(LAUNCH);
    expect(at(log, "launch")).toEqual([306]);
    expect(at(log, "fire-whoosh")).toEqual([324]);
    expect(at(log, "fire-breath")).toHaveLength(2);
    expect(at(log, "shimmer")).toEqual([372]);
    expect(at(log, "close-tail")).toEqual([402]);
    expect(log.some(([, id]) => id.startsWith("kiem-"))).toBe(false);
  });
  it("cuts flesh at most every three ticks", () => {
    const hits = [60, 60, 61, 62, 63, 64, 66].map((tick, k) => fx("crescent-hit", tick, 0, { beast: { slot: k, serial: k } }));
    const { log } = play([...cast(), ...hits], 80);
    expect(log.filter(([, id]) => id.startsWith("flesh")).map(([t]) => t)).toEqual([60, 63, 66]);
  });
  it("drops every mark of a sweep that was called off", () => {
    const { log } = play([...cast([5]), fx("crescent-end", 240, 5, { cancelled: true })]);
    for (const take of ["launch", "fire-whoosh", "fire-breath", "shimmer", "close-tail"]) expect(at(log, take)).toEqual([]);
    expect(at(log, "hum")).toEqual([0]);
  });
  it("goes silent at once when the Realm opens or the match ends", () => {
    const open = { type: "realm-open", tick: 60, seat: 0 } as unknown as SimEvent;
    expect(play([...cast(), open], 62).stop.mock.calls.length).toBeGreaterThanOrEqual(5);
    const lost = play(cast(), 540, t => t < 120 ? "wave" : "defeat");
    expect(lost.log.every(([t]) => t < 120 || LAUNCH.includes(t))).toBe(true);
    expect(CRESCENT_MARKS.length).toBe(13);
  });
});
