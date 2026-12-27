import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { createInputRouter } from "../../src/app/input-router";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { wantedSkills } from "../../src/app/battle-skills";
import { DEFAULT_SKILLS, skillRulesPart, visibleSkills } from "../../src/content/data/skill-registry";
import { BUDDHA_PALM, END, TOUCH } from "../../src/content/data/buddha-palm";
import { TEMPEST_PALMS } from "../../src/content/data/tempest-palms";

const header = (souls?: 1) => survivalHeader({ seed: 19, arena: "open", preset: "balanced", policy: "stand",
  bot: "standard", skills: DEFAULT_SKILLS, wpm: 35, souls });

it("Digit6 takes priority over soul items, casts once for free and replays the single impact", () => {
  for (const souls of [undefined, 1] as const) {
    const m = createMatchRunner({ ...header(souls), testSkill: "nhu-lai" });
    const w = m.world, keys = new EventTarget();
    const router = createInputRouter(keys as unknown as Window, { command: c => m.send(c), local() {} },
      { seat: 0, origin: () => w.heroes![0]!, banQuyetLive: () => true, souls: () => !!souls, testSkill: () => w.header.testSkill });
    m.send({ type: "start" });
    for (let i = 0; i < 420; ++i) m.tick();
    const stock = () => [w.seats[0]!.chanNguyenPm, w.souls?.[0]?.balance, w.souls?.[0]?.readyAt];
    const before = stock();
    const press = (repeat = false) => keys.dispatchEvent(Object.assign(new Event("keydown"), { code: "Digit6", key: "6", repeat }));
    press(); press(true); press();
    expect(m.log.slice(-2).map(e => "command" in e && e.command.type)).toEqual(["test-cast", "test-cast"]);
    expect(w.skills.forge).toHaveLength(1);
    expect(wantedSkills(w)).toContain("nhu-lai");
    expect(stock()).toEqual(before);
    const start = w.tick, herd = w.beasts.list.filter(b => b.alive);
    expect(herd.length).toBeGreaterThan(0);
    expect(herd.every(b => b.hardUntil >= start + TOUCH)).toBe(true);
    const hits = [];
    for (let i = 0; i < 900; ++i) {
      m.tick();
      for (const e of m.drain()) if (e.type === "skill-fx" && e.skill === "nhu-lai" && e.forge?.stage === "forge-strike") hits.push([e.tick - start, e.forge.great]);
    }
    expect(hits).toEqual([[364, true]]);
    expect(BUDDHA_PALM.effect.strikes[0]).toMatchObject({ radiusMm: 26000, w100: TEMPEST_PALMS.effect.strikes.reduce((n,b) => n + b.w100, 0) });
    expect(w.tick).toBeGreaterThan(start + END);
    expect(w.skills.forge).toHaveLength(0);
    press(); m.tick();
    expect(w.skills.forge).toHaveLength(1);
    expect(replayCheck(m)).toMatchObject({ same: true, official: { same: true } });
    router.dispose();
  }
});

it("unflagged survival retains the exact pre-trial replay bytes for both bars", () => {
  expect(JSON.stringify(skillRulesPart())).not.toContain("nhu-lai");
  expect(visibleSkills().some(s => s.id === "nhu-lai")).toBe(false);
  // Recorded from the clean xa301 base, including the header, command stream and hash tail.
  for (const [souls, digest] of [[undefined, "55850de017414caac3ec7b480715c4db46db08194c138f5bd9300625ad6bd5e9"],
    [1, "61ced61bb748f659c8609ea871491112ba6a6db588964f1153753c951fa54e06"]] as const) {
    const m = createMatchRunner(header(souls));
    expect(wantedSkills(m.world)).not.toContain("nhu-lai");
    m.send({ type: "start" });
    for (let i = 0; i < 1200; ++i) m.tick();
    expect(createHash("sha256").update(JSON.stringify(m.replay())).digest("hex")).toBe(digest);
  }
});
