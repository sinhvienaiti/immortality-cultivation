// Survival cards only help skills the player holds (cards.ts offerDefs); older matches keep the whole catalogue.
import { describe, expect, it } from "vitest";
import { CARDS } from "../../src/content/data/cards";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import type { CardId, SkillSet } from "../../src/content/types";
import { offerDefs, openCardOffer } from "../../src/sim/cards";
import { msToTicks } from "../../src/sim/fixed";
import { resolveCast } from "../../src/sim/skills";
import { applyCommand } from "../../src/sim/world";
import { addBeast, at, castOf, makeWorld } from "./combat-fixture";

const SLOT_CARDS: CardId[] = ["wide-sky-volley", "piercing-thread", "lotus-ward", "tide-crescent", "heaven-seal", "echo-thread"];
const offered = (skills?: SkillSet): CardId[] => {
  const defs = offerDefs(makeWorld({ mode: "survival", skills }).world);
  return SLOT_CARDS.filter((id) => id in defs);
};

describe("card offers in a four-slot match", () => {
  it("drop the cards of a family no equipped skill has", () => {
    expect(offered(DEFAULT_SKILLS)).toEqual(["wide-sky-volley", "lotus-ward", "tide-crescent", "heaven-seal"]);
    expect(offered(["nhat-tuyen-xuyen-van", "frost-lance", "lac-kiem-tran", "nguyet-nhan-lien-hoan"])).toEqual(["wide-sky-volley", "piercing-thread", "tide-crescent", "echo-thread"]);
    // Lotus Ward needs Sword Ward itself, not only a guard.
    expect(offered(["luu-quang-bo", "frost-lance", "van-kiem", "thien-ha-kiem-vu"])).toEqual(["wide-sky-volley", "tide-crescent", "heaven-seal"]);
  });

  it("keep every other card, and older matches the catalogue itself", () => {
    const { world } = makeWorld({ mode: "survival", skills: DEFAULT_SKILLS });
    expect(Object.keys(offerDefs(world))).toEqual(Object.keys(CARDS).filter((id) => id !== "piercing-thread" && id !== "echo-thread"));
    expect(offerDefs(makeWorld({ mode: "survival" }).world)).toBe(CARDS);
  });

  it("never offer a dropped card, also after a reroll, over many seeds", () => {
    let seen = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const { world } = makeWorld({ mode: "survival", skills: DEFAULT_SKILLS, seed, phase: "break" });
      world.cards!.seenWords.push(...world.header.deck.map((word) => ({ seat: 0, wordId: word.wordId })));
      world.economy.wallets[0]!.linhSa = 10_000;
      openCardOffer(world);
      const ids = [...world.cardOffer!.ids];
      applyCommand(world, { type: "card", seat: 0, pick: world.cardOffer!.pick, choice: "renew" });
      expect(world.cardOffer!.renewsThisBreak).toBe(1);
      ids.push(...world.cardOffer!.ids);
      seen += ids.length;
      for (const id of ids) expect(["piercing-thread", "echo-thread"]).not.toContain(id);
    }
    expect(seen).toBeGreaterThan(200);
  });

  it("Tide Crescent shortens every slot4-family skill, in the slot that holds it", () => {
    const { world } = makeWorld({ mode: "survival", skills: DEFAULT_SKILLS });
    world.cards!.owned.push("tide-crescent");
    addBeast(world, "lang-dau-dan", { x: 0, z: -6 });
    expect(resolveCast(world, castOf(world, 2, { aim: at(0, -6) }))).toBe(true);
    expect(resolveCast(world, castOf(world, 4, { aim: at(0, -6) }))).toBe(true);
    expect(world.skills.seats[0]!.cooldownUntil[2]).toBe(msToTicks(10_000));
    expect(world.skills.seats[0]!.cooldownUntil[4]).toBe(msToTicks(11_000));
  });
});
