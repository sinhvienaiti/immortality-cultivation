// The skill registry (owner 22/12/2026) and the guard that keeps "which skill is in this slot" in one place.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { FROST_LANCE } from "../../src/content/data/frost-lance";
import { SCHOOL_KIEM, kiemSkill } from "../../src/content/data/school-kiem";
import {
  BASE_SKILLS, DEFAULT_SKILLS, PRIORITY_SLOTS, SKILL_REGISTRY, checkSkillSet, equippedSkills, isEquipped, skillById, skillIn, skillRulesPart, slotOfSkill, visibleSkills,
} from "../../src/content/data/skill-registry";
import { VAN_KIEM } from "../../src/content/data/van-kiem";
import { SURVIVAL } from "../../src/content/rules";
import type { GuardChoice, Slot4Choice, World } from "../../src/content/types";

const ROOT = resolve(__dirname, "../..");

describe("skill registry", () => {
  it("lists the skills with the role, damage family, cooldown, words and day of the plan", () => {
    const rows = SKILL_REGISTRY.map((s) => [s.id, s.def.name, s.role, s.source, s.def.slot, s.def.cooldownMs, s.words.minLen, s.words.maxLen, s.addedOn]);
    expect(rows).toEqual([
      ["nhat-tuyen-xuyen-van", "Cloudpiercer", "attack", "slot2", 2, 6000, 4, 7, "2026-10-24"],
      ["lac-kiem-tran", "Swordfall Formation", "attack", "slot4", 4, 12_000, 4, 7, "2026-10-24"],
      ["thien-ha-kiem-vu", "Celestial Sword Rain", "energy", "slot5", 5, 0, 5, 8, "2026-10-24"],
      ["luu-quang-bo", "Radiant Step", "guard", "slot3", 3, 8000, 3, 5, "2026-10-24"],
      ["nguyet-nhan-lien-hoan", "Crescent Barrage", "attack", "slot4", 4, 11_000, 4, 7, "2026-12-16"],
      ["hoi-kiem-ho-than", "Sword Ward", "guard", "slot3", 3, 15_000, 3, 5, "2026-12-22"],
      ["frost-lance", "Frost Lance", "attack", "slot4", 4, 12_000, 4, 7, "2026-12-22"],
      ["van-kiem", "Myriad Swords", "energy", "slot5", 5, 0, 5, 8, "2026-12-22"],
      ["ngu-kiem-giang", "Bladefall", "attack", "slot4", 4, 11_000, 4, 7, "2026-12-23"],
      ["phi-kiem-tran", "Sword Flock", "attack", "slot4", 4, 14_000, 4, 7, "2026-12-23"],
      ["nhat-tuyen-khai-son", "Skycleaver", "attack", "slot2", 2, 9000, 4, 7, "2026-12-23"],
      ["nguyet-nhan-man-nguyet", "Full Moon Barrage", "attack", "slot4", 4, 11_000, 4, 7, "2026-12-23"],
      ["thien-ha-tinh-ha", "Starfall Sword Rain", "energy", "slot5", 5, 0, 5, 8, "2026-12-23"],
      ["phan-than", "Mirror Selves", "attack", "slot4", 3, 35_000, 4, 7, "2026-12-23"],
      ["hoa-long", "Ember Dragon", "energy", "slot5", 5, 0, 5, 8, "2026-12-24"],
      ["loi-long", "Thunder Dragon", "energy", "slot5", 5, 0, 5, 8, "2026-12-24"],
      ["thuy-long", "Tide Dragon", "energy", "slot5", 5, 0, 5, 8, "2026-12-24"],
      ["doc-long", "Venom Dragon", "energy", "slot5", 5, 0, 5, 8, "2026-12-24"],
      ["tho-long", "Stone Dragon", "energy", "slot5", 5, 0, 5, 8, "2026-12-24"],
      ["phi-kinh", "Sky Whale", "energy", "slot5", 5, 0, 5, 8, "2026-12-24"],
      ["thien-thach", "Meteor Fall", "energy", "slot5", 5, 0, 5, 8, "2026-12-25"],
      ["kiem-khong", "Void Sword", "energy", "slot5", 5, 0, 5, 8, "2026-12-26"],
      ["chuong-ho-the", "Heaven Bell", "energy", "slot5", 5, 0, 5, 8, "2026-12-27"],
      ["kiem-tho", "Earthsplitter", "energy", "slot5", 5, 0, 5, 8, "2026-12-28"],
      ["kiem-thuy", "Tidebreaker", "energy", "slot5", 5, 0, 5, 8, "2026-12-29"],
      ["hoa-hai", "Fire Sea", "energy", "slot5", 5, 0, 5, 8, "2026-12-30"],
      ["tram-huyet-nguyet", "Blood Moon", "energy", "slot5", 5, 0, 5, 8, "2026-12-31"],
      ["hoa-tu-quyet", "Flame Decree", "energy", "slot5", 5, 0, 5, 8, "2027-01-01"],
      ["nhat-niem", "One Thought", "energy", "slot5", 5, 0, 5, 8, "2027-01-02"],
      ["mua-kiem", "Sword Rain", "energy", "slot5", 5, 0, 5, 8, "2027-01-03"],
      ["van-phong-van", "Thousand Tempest Palms", "energy", "slot5", 5, 0, 5, 8, "2027-01-04"],
      ["nhu-lai", "Buddha Palm", "energy", "slot5", 5, 0, 5, 8, "2027-01-05"],
    ]);
    expect(skillById("hoi-kiem-ho-than").survivalCooldownMs).toBe(SURVIVAL.ward.cooldownMs);
    expect(skillById("frost-lance").def).toBe(FROST_LANCE);
    expect(BASE_SKILLS.map((s) => [s.id, s.source])).toEqual([["phi-kiem", "auto"], ["ngu-kiem-quyet", "slot1"]]);
    expect(new Set([...SKILL_REGISTRY, ...BASE_SKILLS].map((s) => s.id)).size).toBe(34);
    for (const s of SKILL_REGISTRY) expect(s.def.id).toBe(s.id);
  });

  it("offers Heaven Bell, Earthsplitter, Fire Sea and Tidebreaker, and hides Radiant Step from the player", () => {
    expect(visibleSkills()).toHaveLength(31);
    expect(visibleSkills()).toContain(skillById("nhu-lai"));
    expect(checkSkillSet(["nhu-lai", ...DEFAULT_SKILLS.slice(1)])).toBe(true);
    expect(JSON.stringify(skillRulesPart())).toContain("nhu-lai");
    expect(skillById("van-phong-van")).toMatchObject({ shortName: "Tempest Palms" });
    expect(visibleSkills().some(s => s.id === "van-phong-van")).toBe(true);
    expect(JSON.stringify(skillRulesPart())).toContain("van-phong-van");
    expect(visibleSkills().some(s => s.id === "nhat-niem")).toBe(true);
    expect(JSON.stringify(skillRulesPart())).toContain("nhat-niem");
    expect(skillById("mua-kiem")).toMatchObject({ shortName: "Storm Swords" });
    expect(visibleSkills().some(s => s.id === "mua-kiem")).toBe(true);
    expect(JSON.stringify(skillRulesPart())).toContain("mua-kiem");
    expect(visibleSkills().some(s => s.id === "hoa-tu-quyet")).toBe(true);
    expect(JSON.stringify(skillRulesPart())).toContain("hoa-tu-quyet");
    expect(visibleSkills().some(s => s.id === "tram-huyet-nguyet")).toBe(true);
    expect(JSON.stringify(skillRulesPart())).toContain("tram-huyet-nguyet");
    expect(visibleSkills().some((s) => s.id === "hoa-hai")).toBe(true);
    expect(JSON.stringify(skillRulesPart())).toContain("hoa-hai");
    expect(visibleSkills().some((s) => s.id === "kiem-thuy")).toBe(true);
    expect(JSON.stringify(skillRulesPart())).toContain("kiem-thuy");
    expect(visibleSkills().some((s) => s.id === "kiem-tho")).toBe(true);
    expect(JSON.stringify(skillRulesPart())).toContain("kiem-tho");
    expect(visibleSkills().some((s) => s.id === "chuong-ho-the")).toBe(true);
    expect(visibleSkills().some((s) => s.id === "luu-quang-bo")).toBe(false);
  });

  it("keeps the new skill out of the tables that old rules hashes read", () => {
    expect(SCHOOL_KIEM.map((s) => s.id)).not.toContain("van-kiem");
    expect(JSON.stringify(SURVIVAL)).not.toContain("van-kiem");
    expect(JSON.stringify(skillRulesPart())).toContain("van-kiem");
    // Names and icons of the picker are no rule.
    expect(JSON.stringify(skillRulesPart())).not.toContain("jewel-crest");
  });

  it("every icon is a file of the game", () => {
    for (const s of [...SKILL_REGISTRY, ...BASE_SKILLS]) expect(statSync(join(ROOT, "public/assets/immortality-cultivation/ui/slots/icons", s.icon)).size).toBeGreaterThan(10_000);
  });

  it("answers older loadouts exactly like kiemSkill", () => {
    for (const guard of ["ward", "dash"] as GuardChoice[]) for (const slot4 of [undefined, "lac-kiem-tran", "nguyet-nhan-lien-hoan", "frost-lance"] as (Slot4Choice | undefined)[]) {
      for (const slot of ["auto", 1, 2, 3, 4, 5] as const) expect(skillIn({ guard, slot4 }, slot).def, guard + slot4 + slot).toBe(kiemSkill(slot, guard, slot4));
    }
    expect(skillIn({}, 3).id).toBe("hoi-kiem-ho-than");
  });

  it("reads `skills` before guard and slot4", () => {
    const loadout = { guard: "dash", slot4: "lac-kiem-tran", skills: DEFAULT_SKILLS } as const;
    expect(PRIORITY_SLOTS.map((slot) => skillIn(loadout, slot).id)).toEqual(["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem"]);
    expect(equippedSkills(loadout).map((s) => s.id)).toEqual([...DEFAULT_SKILLS]);
    expect(slotOfSkill(loadout, "frost-lance")).toBe(4);
    expect(slotOfSkill(loadout, "lac-kiem-tran")).toBeNull();
    const world = { seats: [{ loadout }] } as unknown as World;
    expect(isEquipped(world, "van-kiem")).toBe(true);
    expect(isEquipped(world, "thien-ha-kiem-vu")).toBe(false);
    expect(isEquipped(world, "phi-kiem")).toBe(true);
    expect(isEquipped(world, "van-kiem", 3)).toBe(false);
  });

  it("checks a set: four different known skills", () => {
    expect(checkSkillSet(DEFAULT_SKILLS)).toBe(true);
    for (const bad of [undefined, null, "a,b", [], DEFAULT_SKILLS.slice(0, 3), [...DEFAULT_SKILLS, "lac-kiem-tran"], ["frost-lance", "hoi-kiem-ho-than", "frost-lance", "van-kiem"], ["ngu-kiem-quyet", "hoi-kiem-ho-than", "frost-lance", "van-kiem"]])
      expect(checkSkillSet(bad)).toBe(false);
  });

  it("carries the 26 swords and ticks of lab v13, in order", () => {
    const e = VAN_KIEM.effect;
    expect(e.swords).toHaveLength(26);
    expect([e.fullTick, e.mergeTick, e.hushTick, e.dropTick, e.hitTick, e.endTick]).toEqual([78, 251, 296, 308, 315, 474]);
    e.swords.forEach(([draw, fire, hit], k) => {
      expect(fire - draw).toBeGreaterThanOrEqual(24);
      expect(hit).toBeGreaterThan(fire);
      expect(hit).toBeLessThan(e.mergeTick);
      if (k > 0) expect(draw).toBeGreaterThan(e.swords[k - 1]![0]);
    });
    expect([e.smallRadiusMm, e.bigRadiusMm]).toEqual([3000, 11_000]);
  });
});

describe("guard: skillIn is the only way to ask what a slot holds", () => {
  /** Allowed for good: old loadouts, talisman mode, the twin-pearl trial, the lab. */
  const ALLOWED = [
    "src/content/data/school-kiem.ts", "src/content/data/skill-registry.ts", "src/sim/world.ts", "src/sim/card-word.ts", "src/sim/card-effects.ts",
    "src/sim/twin-pearl.ts", "src/view/skills/frost-lance.ts", "src/app/app.ts",
  ];
  const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.ts$/.test(name) ? [path] : [];
  });
  const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
  const hits = files(join(ROOT, "src")).map((path) => ({ path: relative(ROOT, path).split(sep).join("/"), text: code(readFileSync(path, "utf8")) }))
    .filter(({ path, text }) => !path.startsWith("src/lab/") && /loadout\??\.slot4|kiemSkill\(/.test(text));

  it("no other file reads loadout.slot4 or calls kiemSkill", () => {
    expect(hits.map((hit) => hit.path).filter((path) => !ALLOWED.includes(path))).toEqual([]);
  });

  it("no allowed file is left over", () => {
    expect(ALLOWED.filter((path) => !hits.some((hit) => hit.path === path))).toEqual([]);
  });

  it("app.ts only copies slot4 into the header", () => {
    const app = hits.find((hit) => hit.path === "src/app/app.ts")!;
    expect(app.text).not.toContain("kiemSkill(");
    expect(app.text.split("\n").filter((line) => line.includes("loadout.slot4")).map((line) => line.trim())).toEqual(["...(request.loadout.slot4 !== undefined ? { slot4: request.loadout.slot4 } : {}),"]);
  });
});
