import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { createInputRouter } from "../../src/app/input-router";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { wantedSkills } from "../../src/app/battle-skills";
import { DEFAULT_SKILLS, skillRulesPart, visibleSkills } from "../../src/content/data/skill-registry";
import { END, PRESS, TOUCH } from "../../src/content/data/buddha-palm";

const header = (souls?: 1) => survivalHeader({ seed: 19, arena: "open", preset: "balanced", policy: "stand",
  bot: "standard", skills: DEFAULT_SKILLS, wpm: 35, souls });

it("DEV shortcut (Shift+6 for souls), casts once for free and replays impact, wave and press", () => {
  for (const souls of [undefined, 1] as const) {
    const m = createMatchRunner({ ...header(souls), testSkill: "nhu-lai" });
    const w = m.world, keys = new EventTarget();
    const router = createInputRouter(keys as unknown as Window, { command: c => m.send(c), local() {} },
      { seat: 0, origin: () => w.heroes![0]!, banQuyetLive: () => true, souls: () => !!souls, testSkill: () => w.header.testSkill });
    m.send({ type: "start" });
    for (let i = 0; i < 420; ++i) m.tick();
    const stock = () => [w.seats[0]!.chanNguyenPm, w.souls?.[0]?.balance, w.souls?.[0]?.readyAt];
    const before = stock();
    const press = (repeat = false) => keys.dispatchEvent(Object.assign(new Event("keydown"), { code: "Digit6", key: "6", shiftKey: !!souls, repeat }));
    press(); press(true); press();
    expect(m.log.slice(-2).map(e => "command" in e && e.command.type)).toEqual(["test-cast", "test-cast"]);
    expect(w.skills.forge).toHaveLength(1);
    expect(wantedSkills(w)).toContain("nhu-lai");
    expect(stock()).toEqual(before);
    const start = w.tick, herd = w.beasts.list.filter(b => b.alive);
    expect(herd.length).toBeGreaterThan(0);
    const centre = w.skills.forge![0]!.centre;
    for (const b of herd) {
      const inside = Math.hypot(b.x - centre.x, b.z - centre.z) <= 26 * 60000;
      expect(b.hardUntil >= start + TOUCH).toBe(inside && !b.general && !b.boss);
    }
    const hits = [];
    for (let i = 0; i < 900; ++i) {
      m.tick();
      for (const e of m.drain()) if (e.type === "skill-fx" && e.skill === "nhu-lai" && e.forge?.stage === "forge-strike") hits.push([e.tick - start, e.forge.great]);
    }
    expect(hits).toEqual([[TOUCH, true], [TOUCH, undefined], [PRESS, undefined]]);
    expect(w.tick).toBeGreaterThan(start + END);
    expect(w.skills.forge).toHaveLength(0);
    press(); m.tick();
    expect(w.skills.forge).toHaveLength(1);
    expect(replayCheck(m)).toMatchObject({ same: true, official: { same: true } });
    router.dispose();
  }
});

it("preserves the xa301 Classic replay and the three-slot soul replay without the test skill", () => {
  expect(JSON.stringify(skillRulesPart())).toContain("nhu-lai");
  expect(visibleSkills().some(s => s.id === "nhu-lai")).toBe(true);
  // Normalise only the rule ID. Classic retains xa301. The third pouch slot changes
  // the soul world hash even when empty, so pin that replay separately.
  for (const [souls, digest] of [[undefined, "55850de017414caac3ec7b480715c4db46db08194c138f5bd9300625ad6bd5e9"],
    [1, "bb7c1f1af25b7c0d4bb0e24748e1d113af11261f64045d93e41025a33697e52a"]] as const) {
    const m = createMatchRunner(header(souls));
    expect(m.world.consumables.seats[0]!.slots).toHaveLength(souls ? 3 : 2);
    expect(wantedSkills(m.world)).not.toContain("nhu-lai");
    m.send({ type: "start" });
    for (let i = 0; i < 1200; ++i) m.tick();
    const replay = m.replay();
    const rulesHash = souls ? "88560702" : "e81dd0e9";
    expect(replay.header.rulesHash).not.toBe(rulesHash);
    const prior = { ...replay, header: { ...replay.header, rulesHash } };
    expect(createHash("sha256").update(JSON.stringify(prior)).digest("hex")).toBe(digest);
  }
});
