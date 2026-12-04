import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { TrialSheet } from "../../src/app/trial-build";
import { BACKLOG_WIRING, SOUNDS, soundCard } from "../../src/audio/catalog";
import { createSoundHooks, RecordedCardAudio, soundFor } from "../../src/audio/hooks";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { CardId, EventOf, LocalState, SimEvent, TrialKind } from "../../src/content/types";
import { hashWorldHex } from "../../src/sim/hash";
import { applyTalismanSlot } from "../../src/sim/talismans";
import { createWorld } from "../../src/sim/world";
import { buildRealmAssets, createRealmOfInsight } from "../../src/ui/realm-of-insight";
import { testHeader } from "../local/fakes";
import { TestDocument, TestNode } from "../ui/word-fx-dom";

const world = () => createWorld(stage, 1, testHeader({ mode: "survival", skillMode: "talisman" }));
const info: FrameInfo = { dt: 1 / 60, worldDt: 0, alpha: 0, now: 1000, local: {} as LocalState };
const proc = (kind: CardId, tick = 1): EventOf<"card-proc"> => ({ type: "card-proc", seat: 0, tick, kind });
const routes: { id: string; event: Extract<SimEvent, { readonly seat: number }> }[] = [
  ...[1, 2, 3].map(layers => ({ id: `still-mind-layer-${layers}`, event: { type: "still-mind" as const, tick: 1, seat: 0, stage: "layer" as const, layers } })),
  { id: "still-mind-lost", event: { type: "still-mind", tick: 1, seat: 0, stage: "lost", layers: 0 } },
  { id: "still-mind-pulse", event: { type: "still-mind", tick: 1, seat: 0, stage: "pulse", layers: 3 } },
  { id: "slot-unlocked", event: { type: "slot-unlocked", tick: 1, seat: 0, slot: 3, uid: 1 } },
  { id: "slot-upgraded", event: { type: "slot-upgraded", tick: 1, seat: 0, slot: 3, level: 1, gradeId: "mastery" } },
  { id: "slot-maxed", event: { type: "slot-maxed", tick: 1, seat: 0, slot: 3, uid: 1 } },
  ...(["echo-thread", "scholars-echo", "grand-lexicon", "shatter-armor", "scribes-blessing"] as const).map(kind => ({ id: "proc-" + kind, event: proc(kind) })),
];
const ids = [...routes.map(row => row.id), "trial-backspace", "trial-submit"];
afterEach(() => vi.unstubAllGlobals());

describe("xa78 recorded event contracts", () => {
  it.each(routes)("routes $id once, only for its seat, without changing simulation state", ({ id, event }) => {
    const w = world(), before = hashWorldHex(w), hooks = createSoundHooks({ audio: false });
    expect(soundFor(event, 0, w)).toBe(id);
    expect(soundFor({ ...event, seat: 1 }, 0, w)).toBeNull();
    hooks.onEvents([event, { ...event, seat: 1 }], w);
    hooks.frame(w, info); hooks.frame(w, { ...info, now: 1010 });
    expect(hooks.mixer.log).toEqual([id]);
    hooks.onEvents([{ ...event, tick: 2 }], w); hooks.frame(w, { ...info, now: 1020 });
    expect(hooks.mixer.log).toEqual([id, id]);
    expect(hashWorldHex(w)).toBe(before);
    hooks.dispose();
  });

  it.each(ids)("wires %s to two or three existing recorded variants", id => {
    const card = soundCard(id)!;
    expect(SOUNDS.filter(row => row.id === id)).toHaveLength(1);
    expect(card.silent).toBe(false);
    expect(card.files!.length).toBeGreaterThanOrEqual(2);
    expect(card.files!.length).toBeLessThanOrEqual(3);
    for (const file of card.files!) expect(existsSync("public" + file)).toBe(true);
    expect(BACKLOG_WIRING[id]).toBeDefined();
  });

  it("drains each recorded event and UI cue once to the playback sink", () => {
    const sink = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn() };
    const hooks = createSoundHooks({ audio: sink }), w = world();
    hooks.onEvents(routes.map(row => row.event), w);
    hooks.playTrialBackspace(); hooks.playTrialSubmit();
    hooks.frame(w, info); hooks.frame(w, info);
    expect(hooks.mixer.log).toEqual(ids);
    expect(sink.play.mock.calls.map(call => call[0].id)).toEqual(ids);
    hooks.dispose();
  });

  it("applies recorded legacy cues, major priority, reduced level and tail caps", () => {
    const calls: { id: string; options: any }[] = [];
    const sink = { preload() {}, play(card: { id: string }, options: unknown) { calls.push({ id: card.id, options }); return undefined; }, dispose() {} };
    const hooks = createSoundHooks({ audio: sink, reduced: () => true }), w = world();
    hooks.onEvents([{ type: "skill-fx", tick: 1, seat: 0, skill: "k", stage: "ultimate", x: 0, z: 0, toX: 0, toZ: 0, count: 1 },
      { type: "victory", tick: 1, stars: 3 } as SimEvent], w);
    hooks.frame(w, info);
    expect(calls.find(c => c.id === "kiem-ultimate")?.options).toMatchObject({ major: true, gainDb: -6, send: .025 });
    expect(calls.filter(c => c.id === "reward-star-award")).toHaveLength(1);
    hooks.frame(w, info);
    expect(calls.filter(c => c.id === "reward-star-award")).toHaveLength(1);
    for (const id of Object.keys(BACKLOG_WIRING)) {
      const card = soundCard(id)!;
      expect(card.silent).toBe(false);
      expect(card.files!.length).toBeGreaterThanOrEqual(2);
      for (const file of card.files!) expect(existsSync("public" + file)).toBe(true);
    }
    hooks.dispose();
  });

  it("keeps reduced backlog cues without legacy cards safe", () => {
    const hooks = createSoundHooks({ audio: false, reduced: () => true }), w = world();
    expect(() => hooks.onEvents([{ type: "linh-sa", tick: 1, reason: "kill", seat: 0, delta: 1, total: 201 }], w)).not.toThrow();
    hooks.frame(w, info);
    expect(hooks.mixer.log).toContain("reward-linh-sa-pickup");
    hooks.dispose();
  });

  it("does not enqueue trial edits while muted or replay them after unmute", () => {
    const sink = { preload: vi.fn(), play: vi.fn(), dispose: vi.fn(), setBusMuted: vi.fn() };
    const hooks = createSoundHooks({ audio: sink, keySounds: false }), w = world();
    hooks.playTrialBackspace(); hooks.playTrialSubmit(); hooks.frame(w, info);
    expect(hooks.mixer.log).toEqual([]); expect(sink.play).not.toHaveBeenCalled();
    hooks.setBusMuted("typing", false); hooks.frame(w, info);
    expect(hooks.mixer.log).toEqual([]);
    hooks.playTrialBackspace(); hooks.playTrialSubmit(); hooks.frame(w, info);
    expect(hooks.mixer.log).toEqual(["trial-backspace", "trial-submit"]);
    hooks.typedCardLetter(); hooks.setBusMuted("typing", true); hooks.frame(w, info);
    expect(sink.play).toHaveBeenCalledTimes(2);
    hooks.dispose();
  });

  it("uses result events once despite slot-state notices from real slot settlement", () => {
    const w = world(), hooks = createSoundHooks({ audio: false });
    w.events.drain();
    applyTalismanSlot(w, 0, "crescent-barrage", 1, "mastery");
    let events = w.events.drain();
    expect(events.some(e => e.type === "slot-state")).toBe(true);
    expect(events.some(e => e.type === "slot-unlocked")).toBe(true);
    hooks.onEvents(events, w); hooks.frame(w, info);
    expect(hooks.mixer.log).toEqual(["slot-unlocked"]);
    applyTalismanSlot(w, 0, "crescent-barrage", 2, "mastery");
    events = w.events.drain();
    expect(events.some(e => e.type === "slot-state")).toBe(true);
    hooks.onEvents(events, w); hooks.frame(w, { ...info, now: 1020 });
    expect(hooks.mixer.log).toEqual(["slot-unlocked", "slot-upgraded"]);
    for (const slots of w.talismans!.slotState) for (const slot of [2, 3, 4]) Object.assign(slots[slot]!, { unlocked: true, level: 3 });
    applyTalismanSlot(w, 0, "crescent-barrage", 3, "mastery");
    hooks.onEvents(w.events.drain(), w); hooks.frame(w, { ...info, now: 1040 });
    expect(hooks.mixer.log).toEqual(["slot-unlocked", "slot-upgraded", "slot-maxed"]);
    hooks.dispose();
  });

  it("voices every new proc once and preserves same-tick coalescing", () => {
    const hooks = createSoundHooks({ audio: false }), w = world();
    expect(soundFor(proc("scribes-blessing"), 0)).toBe("proc-scribes-blessing");
    for (const kind of ["scribes-blessing", "echo-thread", "scholars-echo", "grand-lexicon", "shatter-armor"] as const) {
      hooks.onEvents([proc(kind), proc(kind)], w); hooks.onEvents([proc(kind)], w);
    }
    hooks.frame(w, info);
    expect(hooks.mixer.log).toEqual(["proc-scribes-blessing", "proc-echo-thread", "proc-scholars-echo", "proc-grand-lexicon", "proc-shatter-armor"]);
    hooks.dispose();
  });
});

// Same minimal DOM port as the realm UI tests; this suite checks callbacks, not appearance.
class RealmNode extends TestNode {
  querySelectorAll(selector: string): RealmNode[] {
    const match = selector.match(/^\[data-([a-z-]+)(?:="([^"]*)")?\]$/);
    if (!match) throw Error(`unsupported test selector ${selector}`);
    const key = match[1]!.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    return this.all(n => n.dataset[key] !== undefined && (match[2] === undefined || n.dataset[key] === match[2])) as RealmNode[];
  }
  querySelector(selector: string): RealmNode | null { return this.querySelectorAll(selector)[0] ?? null; }
}
class RealmDoc extends TestDocument {
  override createElement(tag: string) { return new RealmNode(this, tag); }
}
function trial(kind: TrialKind) {
  const assets = buildRealmAssets(JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/realm/manifest.json", "utf8")));
  const doc = new RealmDoc(), host = doc.createElement("div");
  const sound = { playTrialKey: vi.fn(), playTrialError: vi.fn(), playTrialTick: vi.fn(), playScribeVoice: vi.fn(), playTrialBackspace: vi.fn(), playTrialSubmit: vi.fn() };
  const sheet: TrialSheet = { kind, limitMs: 12000, expectedMs: 8000, allowedSlips: 2,
    items: [{ prompt: "sky", answer: "sky", ...(kind === "question" ? { choices: ["sky", "sun"] } : {}) }, { prompt: "sun", answer: "sun" }] };
  let now = 0;
  const submit = vi.fn(() => true);
  const ui = createRealmOfInsight(host as unknown as HTMLElement, { assets, now: () => now, reduced: () => true, sound, submit, voiceFromEvents: true });
  ui.open({ seat: 0, uid: 1, sheet, talisman: "cloudpiercer", quick: false });
  const key = (value: string, extra: Partial<KeyboardEvent> = {}) => ui.handleKey({ key: value, ...extra } as KeyboardEvent);
  return { ui, key, sound, submit, timeout: () => { now = 12000; ui.frame(); } };
}

describe("620 view-owned trial events", () => {
  it.each(["scripture", "mend", "question", "truth"] as const)("emits an effective Backspace and each submitted item once for %s", kind => {
    const { ui, key, sound, submit } = trial(kind);
    key("Backspace"); expect(sound.playTrialBackspace).not.toHaveBeenCalled();
    key("x"); expect(sound.playTrialError).toHaveBeenCalledOnce();
    key("Backspace"); expect(sound.playTrialBackspace).toHaveBeenCalledOnce();
    key("Backspace"); expect(sound.playTrialBackspace).toHaveBeenCalledOnce();
    key("s"); key("k"); key("y");
    if (kind === "scripture") key(" ");
    expect(sound.playTrialSubmit).toHaveBeenCalledOnce();
    key("Enter"); expect(sound.playTrialSubmit).toHaveBeenCalledOnce();
    key("s"); key("u"); key("n");
    expect(sound.playTrialSubmit).toHaveBeenCalledTimes(2);
    expect(submit).toHaveBeenCalledOnce();
    key("Enter"); key("Backspace"); ui.frame();
    expect(sound.playTrialSubmit).toHaveBeenCalledTimes(2);
    expect(sound.playTrialBackspace).toHaveBeenCalledOnce();
    ui.dispose();
  });

  it("ignores composing, repeated submit, escape and timeout without inventing item submissions", () => {
    const { ui, key, sound, timeout, submit } = trial("mend");
    key("s"); key("Backspace", { isComposing: true }); key("Enter", { repeat: true });
    expect(sound.playTrialBackspace).not.toHaveBeenCalled();
    expect(sound.playTrialSubmit).not.toHaveBeenCalled();
    timeout(); expect(submit).toHaveBeenCalledOnce();
    expect(sound.playTrialSubmit).not.toHaveBeenCalled(); ui.dispose();
    const escaped = trial("truth"); escaped.key("Escape");
    expect(escaped.sound.playTrialSubmit).not.toHaveBeenCalled(); escaped.ui.dispose();
  });

  it("announces an incorrect explicit item submission once", () => {
    const { ui, key, sound } = trial("mend");
    key("x"); key("Enter"); key("Enter");
    expect(sound.playTrialSubmit).toHaveBeenCalledOnce();
    expect(sound.playTrialError).toHaveBeenCalledOnce();
    ui.dispose();
  });
});
