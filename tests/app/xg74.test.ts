import { expect, it } from "vitest";
import { loadDeckSource, parseLookup } from "../../src/app/learning";
import { createNewWordLedger } from "../../src/typing/new-word-ledger";
import { newWordAllowance } from "../../src/app/app";

const midnight = "2026-03-02T00:00:00+07:00";
const nowMs = Date.parse(midnight);
const entry = (en: string) => ({ en, id: en, level: 1, vi: "", ipa: "" });
const entries = Array.from({ length: 401 }, (_, i) =>
  entry("zz" + String.fromCharCode(97 + Math.floor(i / 26), 97 + i % 26)));
const due = { mastery: 79, nextReviewAt: midnight };

it("counts due words past the portal limit and preserves the final word's retry and recall", async () => {
  const calls: string[][] = [];
  const source = await loadDeckSource(1, {
    nowMs, excludeMature: true,
    loadEntries: async () => [entry("gun"), entry("two words"), entry(" ZZAA "), ...entries],
    lookup: async ids => {
      calls.push([...ids]);
      return { items: ids.flatMap(entityId => {
        if (entityId === entries[400]!.en) return [{ entityId, ...due, lastWrongAt: midnight,
          recentSamples: [{ activityType: "listening", result: "correct", hintUsed: false }] }];
        return entityId < entries[80]!.en ? [{ entityId, ...due }] : [];
      }) };
    },
  });
  expect(calls.map(c => c.length)).toEqual([200, 200, 1]);
  expect(calls.flat()).toEqual(entries.map(e => e.en));
  expect(source.dueCount).toBe(81);
  expect(newWordAllowance(8, source.dueCount)).toBe(4);
  expect(source.records[200]?.group).toBe("new");
  expect(source.records.at(-1)).toMatchObject({ group: "due", mastery: 79, retry: true, recalls: 1 });
});

it("keeps successful batches on both sides of a failed lookup", async () => {
  const source = await loadDeckSource(1, { nowMs, loadEntries: async () => entries, lookup: async ids => {
    if (ids.includes(entries[200]!.en)) throw Error("timeout");
    return ids.map(entityId => ({ entityId, mastery: 98 }));
  } });
  expect([0, 200, 400].map(i => source.records[i]!.group)).toEqual(["known", "new", "known"]);
  expect(source.records).toHaveLength(entries.length);
});

it("does not request an extra empty batch for an exact multiple", async () => {
  const calls: number[] = [];
  await loadDeckSource(1, { nowMs, loadEntries: async () => entries.slice(0, 400),
    lookup: async ids => { calls.push(ids.length); return []; } });
  expect(calls).toEqual([200, 200]);
});

it("uses elapsed time across midnight, time zones and the spring clock change", () => {
  const ledger = createNewWordLedger({ v: 1, entries: [] });
  ledger.take("river", Date.parse("2026-03-01T23:50:00+07:00"), "slot4");
  expect(ledger.remaining(Date.parse("2026-03-01T09:00:00-08:00"))).toBe(7);
  expect(ledger.remaining(Date.parse("2026-03-01T17:10:00Z"))).toBe(8);
  const record = [{ entityId: "river", nextReviewAt: "2026-03-08T03:00:00-04:00" }];
  expect(parseLookup(record, Date.parse("2026-03-08T01:59:59.999-05:00")).get("river")?.due).toBe(false);
  expect(parseLookup(record, Date.parse("2026-03-08T14:00:00+07:00")).get("river")?.due).toBe(true);
});
