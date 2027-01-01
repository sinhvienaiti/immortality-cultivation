import { afterEach, expect, it, vi } from "vitest";
import { loadDeckSource } from "../../src/app/learning";
import { lookupSpirits } from "../../src/app/reward-battle";
import { GAME_ID } from "../../src/content/rules";
import { LEARNING_ERROR_MESSAGE, LEARNING_LOOKUP_MESSAGE, LEARNING_QUERY_RESULT_MESSAGE,
  PARENT_ORIGIN, REQUEST_ID_PATTERN } from "../../src/kit/learning/contract";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function portal() {
  // A coarse clock in this test only. Expire individual requests by hand.
  vi.spyOn(Date, "now").mockReturnValue(1800000000000);
  vi.stubGlobal("localStorage", undefined);
  const listeners = new Set<(event: unknown) => void>();
  const timers = new Set<() => void>();
  const sent: string[] = [];
  const parent = {
    postMessage(message: { type: string; requestId: string }, origin: string) {
      expect(origin).toBe(PARENT_ORIGIN);
      expect(message.type).toBe(LEARNING_LOOKUP_MESSAGE);
      expect(message.requestId.startsWith(GAME_ID + "-")).toBe(true);
      expect(message.requestId).toMatch(REQUEST_ID_PATTERN);
      sent.push(message.requestId);
    },
  };
  vi.stubGlobal("window", {
    parent,
    addEventListener: (_: string, fn: (event: unknown) => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: (event: unknown) => void) => listeners.delete(fn),
    setTimeout(fn: () => void, ms: number) {
      expect(ms).toBe(2000);
      timers.add(fn);
      return fn;
    },
    clearTimeout: (fn: () => void) => timers.delete(fn),
  });
  function reply(index: number, result: unknown, origin = PARENT_ORIGIN, source: object = parent) {
    const data = { requestId: sent[index], type: result === null ? LEARNING_ERROR_MESSAGE : LEARNING_QUERY_RESULT_MESSAGE, result };
    for (const read of listeners) read({ data, origin, source });
  }
  function expire() {
    const [first] = timers;
    timers.delete(first!);
    first!();
  }
  return { reply, expire, sent, timers, idle: () => expect([timers.size, listeners.size]).toEqual([0, 0]) };
}

const bird = [{ entityId: "bird", mastery: 72, nextReviewAt: new Date(1000).toISOString() }];

it.each([0, 1])("isolates two overlapping snapshots when reply %i arrives first", async first => {
  const p = portal();
  const a = lookupSpirits(["bird"], 999);
  const b = lookupSpirits(["bird"], 1000);
  p.reply(first, [], "https://other.invalid");
  p.reply(first, [], PARENT_ORIGIN, {});
  expect(p.timers.size).toBe(2);
  p.reply(first, first ? bird : []);
  await (first ? b : a);
  expect(p.timers.size).toBe(1);
  p.reply(1 - first, first ? [] : bird);
  expect(await a).toEqual({});
  expect(await b).toMatchObject({ bird: { mastery: 72, due: true } });
  p.idle();
});

it("keeps a deck lookup separate from a failed reward lookup", async () => {
  const p = portal();
  const deck = loadDeckSource(1, { nowMs: 999, loadEntries: async () =>
    [{ id: "bird", en: "bird", vi: "", ipa: "", level: 1 }] });
  await Promise.resolve();
  const reward = lookupSpirits(["bird"], 1000);
  expect(p.sent).toHaveLength(2);
  p.reply(1, null);
  expect(await reward).toBeNull();
  expect(p.timers.size).toBe(1);
  p.reply(0, bird);
  expect((await deck).records[0]).toMatchObject({ mastery: 72, group: "known" });
  p.idle();
});

it("ignores late results and duplicate errors after disposal and immediate reopen", async () => {
  const p = portal();
  const old = lookupSpirits(["bird"], 999);
  p.expire();
  expect(await old).toBeNull();
  p.idle();
  const next = lookupSpirits(["bird"], 999);
  p.reply(0, []);
  expect(p.timers.size).toBe(1);
  p.reply(1, bird);
  expect(await next).toMatchObject({ bird: { due: false } });
  p.idle();
  const last = lookupSpirits(["bird"], 999);
  p.reply(1, null);
  expect(p.timers.size).toBe(1);
  p.reply(2, []);
  expect(await last).toEqual({});
  expect(new Set(p.sent).size).toBe(3);
  p.idle();
});
