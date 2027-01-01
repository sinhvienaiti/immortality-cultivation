import { waitForReady } from "../limits";
import { BACKLOG_WIRING, BACKLOG_SOUNDS, CALLOUT_SOUNDS } from "../../src/audio/catalog";
import { COMPONENT_SOUNDS } from "../../src/audio/skill-library";
import { ARRAY_SOUNDS } from "../../src/audio/sword-array-v3";
import { GUARD_SOUNDS } from "../../src/audio/sword-guard-r16";
import { GUARD_V17_SOUNDS } from "../../src/audio/sword-guard-v17";
import { ICE_METEOR_SOUNDS } from "../../src/audio/ice-meteor-v13";
import { BEAST_SOUNDS, METEOR_SOUNDS, VOID_SOUNDS, BELL_SOUNDS, EARTH_SOUNDS, WATER_SOUNDS, SWORD_RAIN_SOUNDS, BUDDHA_PALM_SOUNDS, ONE_THOUGHT_SOUNDS, TEMPEST_PALMS_SOUNDS, FLAME_DECREE_SOUNDS, BLOOD_MOON_SOUNDS, FIRE_SEA_SOUNDS } from "../../src/audio/forge";
import { VAN_SOUNDS } from "../../src/audio/van-kiem-v13";
import { CRESCENT_SOUNDS } from "../../src/audio/crescent-w1";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { SOUNDS, soundCard } from "../../src/audio/catalog";
import { createSoundHooks, RecordedCardAudio, soundFor } from "../../src/audio/hooks";
import type { EventOf, LocalState, SimEvent, World } from "../../src/content/types";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { createWorld } from "../../src/sim/world";
import { hashWorldHex } from "../../src/sim/hash";
import { testHeader } from "../local/fakes";

const IDS = ["talisman-drop-mortal", "talisman-drop-spirit", "talisman-drop-heaven", "talisman-pickup", "talisman-pouch-full",
  "realm-open", "realm-close", "scribe-voice", "trial-key", "trial-error", "trial-tick", "grade-heaven", "grade-mastery",
  "grade-adept", "grade-novice", "backlash", "talisman-seal", "talisman-burn"];
const LIMITS = [1, 1, 1, .5, .4, 1.2, .8, 1.2, .12, .25, .2, 1.6, 1.2, .8, .5, 1, .6, .8];
const info: FrameInfo = { dt: 1 / 60, worldDt: 0, alpha: 0, now: 1000, local: {} as LocalState };
const open: EventOf<"realm-open"> = { type: "realm-open", tick: 1, ownerSeat: 0, uid: 1, talisman: "cloudpiercer", quick: false, seats: [0], trialLimitMs: 12000 };
const close = (grade: EventOf<"realm-close">["grade"] = "heaven-sent"): EventOf<"realm-close"> =>
  ({ type: "realm-close", tick: 2, ownerSeat: 0, uid: 1, grade, accBps: 10000, speedBps: 12000 });
const world = () => createWorld(stage, 1, testHeader({ mode: "survival", skillMode: "talisman" }));

describe("582 recorded component library", () => {
  it("preserves eighteen realm ids, ten card ids and the four UX8 key ids", () => {
    const cards = ["card-reveal-common", "card-reveal-rare", "card-reveal-legendary", "card-pick", "card-renew", "card-pass", "proc-burn", "proc-chain", "proc-shield", "proc-heal"];
    expect(SOUNDS.filter(c => !c.silent).map(c => c.id).sort()).toEqual([...Object.keys(BACKLOG_WIRING), ...cards, ...IDS, "key-letter", "key-wrong", "key-lock", "key-word"].sort());
  });
  it("ships distinct Vorbis variants, provenance, prompts and measured levels within the time caps", () => {
    const root = "public/assets/immortality-cultivation/audio/sfx/realm/";
    const manifest = JSON.parse(readFileSync(root + "SOURCES.json", "utf8"));
    expect(Object.keys(manifest.sounds).sort()).toEqual([...IDS].sort());
    for (const [index, id] of IDS.entries()) {
      const card = soundCard(id)!;
      const entries = manifest.sounds[id] as { file: string; sha256: string; duration: number; decodedDuration: number; lufsM: number; targetLufsM: number;
        truePeakDb: number; dcPercent: number; onsetMs: number; rawLufsM: number; decodedPcmSha256: string; sources: { file: string; sha256: string; rawClipGate: string }[] }[];
      expect(entries).toHaveLength(id === "trial-key" ? 4 : 3);
      expect(new Set(entries.map(e => e.sha256)).size).toBe(entries.length);
      expect(new Set(entries.map(e => e.decodedPcmSha256)).size).toBe(entries.length);
      for (const [n, entry] of entries.entries()) {
        expect(card.files![n]).toBe("/assets/immortality-cultivation/audio/sfx/realm/" + entry.file);
        const data = readFileSync(root + entry.file);
        expect(data.subarray(0, 4).toString()).toBe("OggS");
        expect(data.includes(Buffer.from("vorbis"))).toBe(true);
        expect(createHash("sha256").update(data).digest("hex")).toBe(entry.sha256);
        expect(entry.duration / .97).toBeLessThanOrEqual(LIMITS[index]!);
        expect(entry.decodedDuration / .97).toBeLessThanOrEqual(LIMITS[index]!);
        expect(card.lengthMs).toBe(entry.duration * 1000);
        expect(Number.isFinite(entry.rawLufsM)).toBe(true);
        expect(Math.abs(entry.lufsM - entry.targetLufsM)).toBeLessThanOrEqual(.5);
        expect(entry.targetLufsM).toBe(id.startsWith("grade-") ? { "grade-heaven": -9.5, "grade-mastery": -10, "grade-adept": -11, "grade-novice": -12 }[id] : id === "backlash" ? -11 : -20);
        expect(entry.truePeakDb).toBeLessThanOrEqual(-1);
        expect(entry.dcPercent).toBeLessThan(.1);
        expect(entry.onsetMs).toBeLessThanOrEqual(2);
        const prompt = readFileSync(root + entry.file.replace(".ogg", ".prompt.txt"), "utf8");
        for (const source of entry.sources) {
          expect(source.rawClipGate).toBe("PASS");
          expect(createHash("sha256").update(readFileSync(source.file)).digest("hex")).toBe(source.sha256);
          expect(prompt).toContain(source.file.replace(".wav", ".prompt.txt"));
        }
      }
      expect(readFileSync(root + id + ".prompt.txt", "utf8")).toContain("Adobe Firefly");
    }
    expect(readFileSync(root + "LICENSE.txt", "utf8")).toContain("Adobe Firefly");
  });
});

describe("582 sim event routing", () => {
  it.each(["mortal", "spirit", "heaven"] as const)("routes drop tier %s", tier => {
    expect(soundFor({ type: "talisman-drop", tick: 1, uid: 1, talisman: "cloudpiercer", tier, x: 2, z: 3, source: "small", reason: "random" }, 0)).toBe("talisman-drop-" + tier);
  });
  it.each(["heaven-sent", "mastery", "adept", "novice", "backlash"] as const)("routes real grade %s", grade => {
    expect(soundFor(close(grade), 0)).toBe(grade === "backlash" ? grade : "grade-" + (grade === "heaven-sent" ? "heaven" : grade));
  });
  it("limits pouch, seal and burn cues to this seat", () => {
    const events: SimEvent[] = [{ type: "talisman-pickup", tick: 1, seat: 0, uid: 1 },
      { type: "talisman-swap", tick: 1, seat: 0, inUid: 1, outUid: 2 },
      { type: "talisman-seal", tick: 1, seat: 0, uid: 1 }, { type: "talisman-burn", tick: 1, seat: 0, uid: 1 }];
    for (const e of events) {
      expect(soundFor(e, 0)).toBe(e.type === "talisman-swap" ? "talisman-pickup" : e.type);
      expect(soundFor(e, 1)).toBeNull();
    }
    expect(soundFor(open, 1)).toBe("realm-open");
    expect(soundFor(close(), 1)).toBe("grade-heaven");
  });
  it("uses the nearest live eligible seat for seatless blocked events, with sim tie order", () => {
    const w = world(); w.phase = "wave";
    w.seats.push({ ...w.seats[0]!, seat: 1 });
    w.heroes = [{ x: 0, z: 0 }, { x: 0, z: 0 }] as World["heroes"];
    w.talismans!.ground.push({ uid: 1, talisman: "cloudpiercer", landTick: 0, x: 0, z: 0, expiresTick: 900, blinkFromTick: 800 });
    const blocked: EventOf<"talisman-blocked"> = { type: "talisman-blocked", tick: 1, uid: 1 };
    expect(soundFor(blocked, 0, w)).toBe("talisman-pouch-full");
    expect(soundFor(blocked, 1, w)).toBeNull();
    w.seats[0]!.downUntil = 100;
    expect(soundFor(blocked, 1, w)).toBe("talisman-pouch-full");
    w.heroes![1]!.x = 10000000;
    expect(soundFor(blocked, 1, w)).toBeNull();
    expect(soundFor(blocked, 0)).toBeNull();
  });
  it("keeps lifecycle and slot-state notices unmapped; slot results use recorded xa78 ids", () => {
    const events: SimEvent[] = [{ type: "talisman-magnet", tick: 1, seat: 0, uid: 1 }, { type: "talisman-expire", tick: 1, uid: 1 },
      { type: "talisman-replaced", tick: 1, uid: 1 }, { type: "talisman-ready", tick: 1, seat: 0, uid: 1 },
      { type: "slot-unlocked", tick: 1, seat: 0, slot: 3, uid: 1 },
      { type: "slot-upgraded", tick: 1, seat: 0, slot: 2, level: 1, gradeId: "adept" },
      { type: "slot-maxed", tick: 1, seat: 0, slot: 2, uid: 1 },
      { type: "slot-state", tick: 1, seat: 0, slot: 2, unlocked: true, level: 1, grades: ["adept"] }];
    for (const event of events) {
      const id = soundFor(event, 0);
      if (event.type === "slot-unlocked" || event.type === "slot-upgraded" || event.type === "slot-maxed") {
        expect(id).toBe(event.type); expect(soundCard(id!)!.silent).toBe(false);
      } else expect(id).toBeNull();
    }
  });
  it("retains the attracting seat until blocked even if another hero became nearer", () => {
    const w = world(); w.phase = "wave";
    w.seats.push({ ...w.seats[0]!, seat: 1 });
    w.heroes!.push({ x: 10000, z: 0 });
    w.talismans!.ground.push({ uid: 1, talisman: "cloudpiercer", landTick: 0, x: 0, z: 0, expiresTick: 900, blinkFromTick: 800 });
    const hooks = createSoundHooks({ seat: 1, audio: false });
    hooks.onEvents([{ type: "talisman-magnet", tick: 1, seat: 1, uid: 1 }, { type: "talisman-blocked", tick: 2, uid: 1 }], w);
    hooks.frame(w, info);
    expect(hooks.mixer.log).toEqual(["talisman-pickup", "talisman-pouch-full"]); hooks.dispose();
  });
  it("coalesces the swap and pickup pair and exposes the four view callbacks", () => {
    const hooks = createSoundHooks({ audio: false }), w = world();
    hooks.onEvents([{ type: "talisman-swap", tick: 1, seat: 0, inUid: 1, outUid: 2 }, { type: "talisman-pickup", tick: 1, seat: 0, uid: 1 }], w);
    hooks.playTrialKey(); hooks.playTrialError(); hooks.playTrialTick(); hooks.playScribeVoice(); hooks.frame(w, info);
    expect(hooks.mixer.log).toEqual(["talisman-pickup", "trial-key", "trial-error", "trial-tick", "scribe-voice"]);
    hooks.dispose();
  });
  it("preloads UX8 keys without changing either legacy hash", () => {
    for (const header of [testHeader(), testHeader({ mode: "survival" })]) {
      const w = createWorld(stage, 1, header), hash = hashWorldHex(w);
      const sink = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn() };
      const hooks = createSoundHooks({ audio: sink }); hooks.onEvents([], w); hooks.frame(w, info);
      expect(hashWorldHex(w)).toBe(hash);
      expect(sink.preload).toHaveBeenCalled();
      hooks.dispose();
    }
  });
});

const sourceNode = () => ({ buffer: null as unknown as AudioBuffer, playbackRate: { value: 1 }, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null as (() => void) | null });
const gainNode = () => ({ gain: { value: 1, cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() });
class Context {
  state = "running";
  currentTime = 10;
  destination = {};
  sources: ReturnType<typeof sourceNode>[] = [];
  gains: ReturnType<typeof gainNode>[] = [];
  serial = 0;
  decodeAudioData = vi.fn(async () => ({ duration: .3 + ++this.serial / 1000 }));
  resume = vi.fn(async () => { this.state = "running"; });
  close = vi.fn(async () => { this.state = "closed"; });
  createBufferSource() {
    const source = sourceNode();
    this.sources.push(source); return source;
  }
  createGain() {
    const node = gainNode();
    this.gains.push(node); return node;
  }
}
afterEach(() => vi.unstubAllGlobals());
async function setup(random = () => .5) {
  const ctx = new Context();
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
  const audio = new RecordedCardAudio(() => ctx as unknown as AudioContext, new EventTarget(), random);
  audio.preload();
  await waitForReady(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(115 + [...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...CRESCENT_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...GUARD_V17_SOUNDS.filter(card => card.id.startsWith("sword-guard-v17:")), ...ICE_METEOR_SOUNDS, ...VAN_SOUNDS, ...BEAST_SOUNDS, ...METEOR_SOUNDS, ...VOID_SOUNDS, ...BELL_SOUNDS, ...EARTH_SOUNDS, ...WATER_SOUNDS, ...FIRE_SEA_SOUNDS, ...BLOOD_MOON_SOUNDS, ...FLAME_DECREE_SOUNDS, ...ONE_THOUGHT_SOUNDS, ...TEMPEST_PALMS_SOUNDS, ...SWORD_RAIN_SOUNDS, ...BUDDHA_PALM_SOUNDS].reduce((n, card) => n + (card.files?.length ?? 0), 0)));
  return { ctx, audio, hooks: createSoundHooks({ audio }), w: world() };
}
describe("582 audio clock, bus and disposal", () => {
  it("preloads all files and schedules scribe at AudioContext +0.4, cancelling it on an early close", async () => {
    const { ctx, hooks, w } = await setup();
    hooks.onEvents([open], w); hooks.frame(w, info);
    expect(ctx.sources[0]!.start.mock.calls[0]![0]).toBe(10);
    expect(ctx.sources[1]!.start.mock.calls[0]![0]).toBe(10.4);
    hooks.onEvents([close()], w); hooks.frame(w, { ...info, now: 1001 });
    expect(ctx.sources[1]!.stop).toHaveBeenCalledOnce();
    const stinger = ctx.sources[2]!, shut = ctx.sources[3]!;
    expect(shut.start.mock.calls[0]![0]).toBeCloseTo(10 + (stinger.buffer.duration - stinger.start.mock.calls[0]![1]) / stinger.playbackRate.value);
    hooks.dispose();
  });
  it("does not cancel a scribe already sounding", async () => {
    const { ctx, hooks, w } = await setup();
    hooks.onEvents([open], w); hooks.frame(w, info); ctx.currentTime = 10.5;
    hooks.onEvents([close("backlash")], w); hooks.frame(w, { ...info, now: 1500 });
    expect(ctx.sources[1]!.stop).not.toHaveBeenCalled(); hooks.dispose();
  });
  it("cancels a queued scribe before the first frame and sequences every grade", async () => {
    const { ctx, hooks, w } = await setup();
    hooks.onEvents([open, close("novice")], w); hooks.frame(w, info);
    expect(hooks.mixer.log).toEqual(["realm-open", "grade-novice", "realm-close"]);
    expect(ctx.sources).toHaveLength(3); hooks.dispose();
  });
  it.each(["close", "victory", "defeat", "dispose"] as const)("ducks running and new world voices, restores on %s", async end => {
    const { ctx, audio, hooks, w } = await setup();
    const card = { ...soundCard("talisman-drop-mortal")!, bus: "world" as const };
    audio.play(card);
    const bus = ctx.gains.find(g => g.connect.mock.calls[0]?.[0] === ctx.destination)!;
    hooks.onEvents([open], w); hooks.frame(w, info);
    expect(bus.gain.setTargetAtTime).toHaveBeenLastCalledWith(.5, 10, .08);
    audio.play(card);
    expect(ctx.gains.filter(g => g.connect.mock.calls[0]?.[0] === bus)).toHaveLength(2);
    expect(ctx.gains.filter(g => g.gain.setTargetAtTime.mock.calls.some(c => c[0] === .5))).toHaveLength(4);
    if (end === "close") { hooks.onEvents([close()], w); hooks.frame(w, info); }
    else if (end === "dispose") hooks.dispose();
    else { w.phase = end; hooks.frame(w, info); }
    expect(bus.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 10, .08);
    if (end !== "dispose") hooks.dispose();
    for (const source of ctx.sources) expect(source.stop).toHaveBeenCalledOnce();
    expect(ctx.close).toHaveBeenCalledOnce();
  });
  it("chooses distinct variants, pitch ±3%, and a bounded source offset", async () => {
    let value = 0;
    const { audio, ctx, hooks } = await setup(() => value);
    audio.play(soundCard("trial-key")!); value = 1 - Number.EPSILON; audio.play(soundCard("trial-key")!);
    expect(ctx.sources[0]!.buffer).not.toBe(ctx.sources[1]!.buffer);
    expect(ctx.sources.map(s => s.playbackRate.value)).toEqual([.97, 1.03]);
    for (const source of ctx.sources) expect(source.start.mock.calls[0]![1]).toBeLessThanOrEqual(.003);
    hooks.dispose();
  });
  it("keeps delayed close alive beyond nominal mixer expiry and stops it on disposal", async () => {
    const { ctx, hooks, w } = await setup();
    hooks.onEvents([close()], w); hooks.frame(w, info);
    const shut = ctx.sources[1]!;
    hooks.frame(w, { ...info, now: 1800 });
    expect(shut.stop).not.toHaveBeenCalled();
    hooks.dispose(); expect(shut.stop).toHaveBeenCalledOnce();
  });
  it("uses audio time for voice expiry when a suspended device falls behind wall time", async () => {
    const { ctx, hooks, w } = await setup();
    hooks.onEvents([close()], w); hooks.frame(w, info);
    ctx.state = "suspended";
    hooks.frame(w, { ...info, now: 5000 });
    expect(ctx.sources[0]!.stop).not.toHaveBeenCalled();
    expect(ctx.sources[1]!.stop).not.toHaveBeenCalled();
    ctx.currentTime = 20; ctx.state = "running";
    hooks.frame(w, { ...info, now: 5010 });
    expect(hooks.mixer.active(5010)).toBe(0);
    hooks.dispose();
  });
});
