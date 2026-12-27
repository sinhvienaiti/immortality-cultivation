// Four-slot matches (owner 22/12/2026): the locked hashes, and a whole match whose skills changed in prep. Full matches: scripts/balance/four-skills-golden.ts.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FOUR_CASES, FOUR_PATH, fourEntry, type FourEntry } from "../../scripts/balance/four-skills-golden";
import { ultimateTarget } from "../../scripts/balance/bot-skills";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { DEFAULT_SKILLS, visibleSkills } from "../../src/content/data/skill-registry";
import { quantizeOrigin } from "../../src/content/rules";
import type { SkillSet } from "../../src/content/types";

const fixture = JSON.parse(readFileSync(FOUR_PATH, "utf8")) as { cases: { run: FourEntry }[] };

describe("four-slot golden", () => {
  it("covers every skill a player can pick", () => {
    expect([...new Set(FOUR_CASES.flatMap((c) => c.skills!))].sort()).toEqual(visibleSkills().map((s) => s.id).sort());
  });
  for (const [index, options] of FOUR_CASES.entries()) it(`${options.policy}, seed ${options.seed}: the first 3600 ticks`, () => {
    const now = fourEntry(options, 3600), want = fixture.cases[index]!.run;
    expect(now.header).toEqual(want.header); expect(now.checkpoints).toHaveLength(6);
    expect(now.checkpoints).toEqual(want.checkpoints.filter((p) => p.tick <= 3600));
  }, 60_000);

  it("records a match whose skills changed in prep, all four cast, and replays it to the same hashes", () => {
    const picked: SkillSet = ["van-kiem", "frost-lance", "hoi-kiem-ho-than", "nhat-tuyen-xuyen-van"];
    const header = survivalHeader({ ...FOUR_CASES[0]!, skills: DEFAULT_SKILLS }), runner = createMatchRunner(header);
    const cast = new Set<string>();
    runner.send({ type: "loadout", seat: 0, guard: header.loadout.guard, tamPhap: header.loadout.tamPhap, skills: picked });
    runner.send({ type: "start" });
    let until = 20_000;
    while (runner.world.tick < until && !runner.finished) {
      const w = runner.world;
      if (w.tick % 8 === 0) {
        const offer = w.cardOffer;
        // Finish the word that is begun; else the ready slot not cast yet, the later one first.
        const words = w.words.live.filter((x) => (x.state === "ready" || x.state === "typing") && x.text.length > x.typed);
        const word = words.find((x) => x.typed > 0) ?? [...words].sort((a, b) => Number(b.slot) - Number(a.slot)).find((x) => typeof x.slot === "number" && x.slot > 1 && !cast.has(picked[x.slot - 2]!)) ?? words[0];
        if (offer) runner.send({ type: "card", seat: 0, pick: offer.pick, choice: "pass" });
        else if (w.casts.prepared[0] && ultimateTarget(w, 0, quantizeOrigin(runner.local))) runner.send({ type: "ultimate", seat: 0, origin: quantizeOrigin(runner.local), aim: null });
        else if (word) runner.send({ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97, ms: w.tick * 16, origin: quantizeOrigin(runner.local), aim: null });
      }
      runner.tick();
      for (const e of runner.world.events.lastTick()) {
        if (e.type === "cast" && e.state === "resolved" && typeof e.slot === "number" && e.slot > 1) cast.add(picked[e.slot - 2]!);
        if (e.type === "skill-fx" && e.van?.stage === "van-charge") cast.add("van-kiem");
      }
      // 13 s after the last of the four: its foes fell and the slots went round again.
      if (cast.size === 4 && until === 20_000) until = runner.world.tick + 800;
    }
    runner.stop();
    expect(runner.header.loadout.skills).toEqual(DEFAULT_SKILLS); expect(runner.world.seats[0]!.loadout.skills).toEqual(picked);
    expect([...cast].sort()).toEqual([...picked].sort());
    expect(replayCheck(runner)).toMatchObject({ same: true, official: { same: true } });
  }, 60_000);
});
