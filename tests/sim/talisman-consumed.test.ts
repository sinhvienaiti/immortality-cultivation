/** 583: successful talismans leave the pouch and cannot be reused. */
import { describe, expect, it } from "vitest";
import { TALISMANS } from "../../src/content/data/talismans";
import { GRADES } from "../../src/content/data/talismans";
import { TALISMAN_RULES } from "../../src/content/rules";
import { dropTalisman, onTalismanWord, stepTalismans } from "../../src/sim/talismans";
import { step } from "../../src/sim/world";
import { liveWords, stepWords } from "../../src/sim/words";
import { queue, result, setup } from "./realm-fixture";
import { mmToU } from "../../src/sim/fixed";

describe("583 single-use pouch", () => {
  it.each(Object.values(TALISMANS).flatMap(t =>
    (["novice", "adept", "mastery", "heaven-sent"] as const).map(grade => [t.id, grade] as const)
  ))("consumes %s at %s exactly once, including quick guards", (id, grade) => {
    const w = setup(); const uid = queue(w, id);
    w.talismans!.pendingOpens[0] = { ...w.talismans!.pendingOpens[0]!, aim: { x: mmToU(5000), z: 0 } };
    const index = w.talismans!.pouch[0]![0]!.wordIndex;
    step(w); const row = GRADES[grade];
    step(w, [result(uid, 0, { accBps: row.accBps, speedBps: row.speedBps })]);
    expect(w.talismans!.pouch[0]).toEqual([]);
    expect(w.words.live[index]).toMatchObject({ text: "", wordId: "", deck: -1, next: -1, kitSlot: -1 });
    expect(liveWords(w, 0).some(word => word.index === index)).toBe(false);
    const events = w.events.drain();
    expect(events.filter(e => e.type === "talisman-cast")).toHaveLength(0);
    expect(events.filter(e => e.type === "slot-unlocked" || e.type === "slot-upgraded" || e.type === "slot-maxed")).toHaveLength(1);
    expect(events.filter(e => e.type === "talisman-consumed")).toEqual([{ type: "talisman-consumed", seat: 0, uid, tick: 1 }]);
    w.tick += TALISMAN_RULES.cooldown.realmMs;
    stepTalismans(w); stepWords(w); onTalismanWord(w, 0, uid);
    step(w, [result(uid)]);
    expect(w.talismans!.realm).toBeUndefined();
    expect(w.events.drain().some(e => e.type === "talisman-cast" || e.type === "talisman-consumed")).toBe(false);
  });

  it("all four attack types change only their tier slot through a settled realm", () => {
    for (const id of ["cloudpiercer", "swordfall-formation", "crescent-barrage", "celestial-sword-rain"] as const) {
      const w = setup(), uid = queue(w, id);
      step(w); step(w, [result(uid, 0, { accBps: 9500, speedBps: 9500 })]);
      const slot = TALISMAN_RULES.tierSlot[TALISMANS[id].tier];
      expect(w.talismans!.slotState[0]![slot]).toEqual({ unlocked: true, level: slot === 2 ? 1 : 0, grades: slot === 2 ? ["mastery"] : [] });
      expect(w.skills.strikes).toEqual([]); expect(w.skills.crescents ?? []).toEqual([]);
      expect(w.events.drain().some(e => e.type === "talisman-cast")).toBe(false);
    }
  });

  it("retains the first backlash and burns the second without consuming", () => {
    const w = setup(); const uid = queue(w); step(w);
    step(w, [result(uid, 0, { quit: true })]);
    expect(w.talismans!.pouch[0]![0]).toMatchObject({ uid, backlashes: 1, sealed: true });
    w.tick = w.talismans!.realmCooldownUntil; stepTalismans(w); stepWords(w);
    onTalismanWord(w, 0, uid); step(w); step(w, [result(uid, 0, { quit: true })]);
    expect(w.talismans!.pouch[0]).toEqual([]);
    const events = w.events.drain();
    expect(events.filter(e => e.type === "talisman-burn")).toHaveLength(1);
    expect(events.some(e => e.type === "talisman-consumed" || e.type === "talisman-cast")).toBe(false);
  });

  it("refills a consumed middle slot without moving its neighbours", () => {
    const w = setup();
    for (const id of ["cloudpiercer", "sword-ward", "radiant-step"] as const) {
      dropTalisman(w, id, 0, 0, "elite"); stepTalismans(w); stepWords(w);
    }
    const [left, middle, right] = w.talismans!.pouch[0]!;
    onTalismanWord(w, 0, middle!.uid); step(w); step(w, [result(middle!.uid)]);
    expect(w.talismans!.pouch[0]!.map(p => [p.uid, p.wordIndex])).toEqual([[left!.uid, left!.wordIndex], [right!.uid, right!.wordIndex]]);
    dropTalisman(w, "cloudpiercer", 0, 0, "elite"); stepTalismans(w);
    expect(w.talismans!.pouch[0]!.at(-1)!.wordIndex).toBe(middle!.wordIndex);
  });
});
