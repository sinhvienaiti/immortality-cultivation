import { describe, expect, it } from "vitest";
import { createMatchRunner, rebuild } from "../../src/app/match";
import { createReplayHeader, type MatchRequest } from "../../src/app/app";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { SimCommand, TrialKind } from "../../src/content/types";
import { applyCommand, createWorld, runLog } from "../../src/sim/world";
import { hashWorld, hex32 } from "../../src/sim/hash";
import { drawTrial } from "../../src/sim/realm";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

const grant = { type: "dev-grant-talisman", seat: 0, talisman: "cloudpiercer" } as const;
const next = { type: "dev-next-trial", kind: "mend" } as const;
const header = (devTools = true) => testHeader({ mode: "survival", skillMode: "talisman", deck: coldDeck(), ...(devTools ? { devTools: true } : {}) });
const live = () => {
  const r = createMatchRunner(header()); r.send({ type: "start" });
  for (let i = 0; i < 400 && !r.world.words.awake[0]; i++) r.tick();
  r.drain(); return r;
};
describe("603 dev realm commands", () => {
  it.each([{}, { mode: "survival" }, { mode: "survival", skillMode: "talisman" }] as const)("rejects without a capability and preserves world bytes: %j", options => {
    const h = testHeader(options), w = createWorld(stage, h.seed, h);
    w.events.drain();
    const before = hex32(hashWorld(w));
    applyCommand(w, grant); applyCommand(w, next);
    expect(hex32(hashWorld(w))).toBe(before);
    expect(w.events.drain()).toEqual([
      { type: "rejected", command: grant.type, reason: "command", tick: 0 },
      { type: "rejected", command: next.type, reason: "command", tick: 0 },
    ]);
  });
  it("omits absent/false devTools from header bytes and rules", () => {
    const request: MatchRequest = { seed: 7, stage, preset: "balanced", pacing: true, loadout: { guard: "ward", tamPhap: "kiem-tam" }, profile: { e: 35, a: 950, cv: 250 }, records: [], level: 1, dueCount: 0, nowMs: 0 };
    const a = createReplayHeader(request, coldDeck(), 0, 1000, "00000000");
    expect(JSON.stringify(createReplayHeader({ ...request, devTools: false }, coldDeck(), 0, 1000, "00000000"))).toBe(JSON.stringify(a));
    const b = createReplayHeader({ ...request, devTools: true }, coldDeck(), 0, 1000, "00000000");
    expect(b).toEqual({ ...a, devTools: true }); expect(b.rulesHash).toBe(a.rulesHash);
  });
  it("grants a real trigger without drawing either talisman stream, then opens through keys", () => {
    const r = live(), s = r.world.talismans!;
    const rng = [s.rng.state, s.trialRng.state];
    r.send(grant); r.send(next);
    expect(s.pouch[0]).toHaveLength(1); expect(s.nextUid).toBe(2);
    const item = s.pouch[0]![0]!, entry = r.world.words.live[item.wordIndex]!;
    expect(entry.text.length).toBeGreaterThan(0);
    expect([s.rng.state, s.trialRng.state]).toEqual(rng);
    for (const c of entry.text) r.send({ type: "key", seat: 0, letter: c.charCodeAt(0) - 97, ms: 0, origin: { x: 0, z: 0 }, aim: null });
    r.tick(); expect(s.realm?.kind).toBe("mend");
    expect(r.drain().some(e => e.type === "realm-open")).toBe(true);
  });
  it.each(["scripture", "mend", "question", "truth"] as TrialKind[])("uses %s once, even after the same last kind", kind => {
    const r = live(), s = r.world.talismans!; s.lastTrialKind = kind;
    r.send({ type: "dev-next-trial", kind });
    expect(drawTrial(r.world, "mortal", false)?.kind).toBe(kind);
    expect(drawTrial(r.world, "mortal", false)?.kind).not.toBe(kind);
  });
  it("keeps every ordinary trial draw when overriding to its naturally selected kind", () => {
    const h = header(), a = createWorld(stage, h.seed, h), b = createWorld(stage, h.seed, h);
    const natural = drawTrial(a, "heaven", false)!;
    applyCommand(b, { type: "dev-next-trial", kind: natural.kind });
    expect(drawTrial(b, "heaven", false)).toEqual(natural);
    expect(hex32(hashWorld(b))).toBe(hex32(hashWorld(a)));
  });
  it("can select a dev trial from the ordinary slot-one-seen fallback pool", () => {
    const h = { ...header(), deck: coldDeck().map(w => ({ ...w, group: "new" as const, assumed: false })) };
    const w = createWorld(stage, h.seed, h); w.talismans!.slot1Seen.push(0, 1, 2);
    applyCommand(w, { type: "dev-next-trial", kind: "mend" });
    expect(drawTrial(w, "mortal", false)?.kind).toBe("mend");
  });
  it("falls back and reports Truth without eligible words", () => {
    const h = { ...header(), deck: coldDeck().filter(w => w.text.length < 4) };
    const w = createWorld(stage, h.seed, h);
    applyCommand(w, { type: "dev-next-trial", kind: "truth" });
    expect(drawTrial(w, "mortal", false)?.kind).not.toBe("truth");
    expect(w.events.drain()).toContainEqual({ type: "rejected", command: "dev-next-trial", reason: "truth-pool", tick: 0 });
  });
  it("rejects full pouch and active cooldown without allocating a uid", () => {
    const r = live(), s = r.world.talismans!;
    for (let i = 0; i < s.pouchSize[0]!; i++) r.send(grant);
    const uid = s.nextUid, before = r.hashes().world; r.send(grant);
    expect(s.nextUid).toBe(uid); expect(r.hashes().world).toBe(before);
    s.realmCooldownUntil = r.world.tick + 100; r.send(grant);
    expect(s.nextUid).toBe(uid);
  });
  it.each(["heart", "survival"] as const)("keeps unflagged %s live ticks identical with rejected dev commands", mode => {
    const h = testHeader({ mode, deck: coldDeck() }), a = createMatchRunner(h), b = createMatchRunner(h);
    a.send(grant); a.send(next); a.tick(); b.tick(); expect(a.hashes()).toEqual(b.hashes());
    expect(Object.hasOwn(a.world.talismans ?? {}, "devNextTrial")).toBe(false);
  });
  it("rejects both commands in an open realm through the runner", () => {
    const r = live(); r.send(grant);
    const p = r.world.talismans!.pouch[0]![0]!;
    for (const c of r.world.words.live[p.wordIndex]!.text) r.send({ type: "key", seat: 0, letter: c.charCodeAt(0) - 97, ms: 0, origin: { x: 0, z: 0 }, aim: null });
    r.tick(); expect(r.world.talismans!.realm).toBeDefined(); r.drain();
    const before = r.hashes(); r.send(grant); r.send(next);
    expect(r.hashes()).toEqual(before);
    expect(r.drain().filter(e => e.type === "rejected").map(e => e.command)).toEqual([grant.type, next.type]);
    expect(rebuild(r.header, r.log, r.world.tick, r.localStepped).hashes()).toEqual(before);
  });
  it("hashes the pending override and consumes it without leaving a property", () => {
    const r = live(), before = r.hashes().world; r.send(next);
    expect(r.hashes().world).not.toBe(before);
    drawTrial(r.world, "spirit", false);
    expect(Object.hasOwn(r.world.talismans!, "devNextTrial")).toBe(false);
  });
  it("replays pending override and grants through live/runLog/rebuild and JSON codec", () => {
    const r = live(); r.send(grant); r.send(next);
    const encoded = JSON.stringify(r.replay()), decoded = JSON.parse(encoded);
    expect(JSON.stringify(decoded)).toBe(encoded);
    expect(decoded.body.filter((e: { command?: SimCommand }) => e.command?.type.startsWith("dev-"))).toHaveLength(2);
    expect(rebuild(r.header, decoded.body, r.world.tick, r.localStepped).hashes()).toEqual(r.hashes());
    r.tick();
    expect(hex32(hashWorld(runLog(r.header, r.log, r.world.tick).world))).toBe(r.hashes().world);
    expect(rebuild(r.header, r.log, r.world.tick, r.localStepped).hashes()).toEqual(r.hashes());
  });
});
