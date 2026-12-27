import { describe, expect, it } from "vitest";
import { collect, vietnamese, type Copy } from "../../scripts/text/collect";

const rows = collect();
const allowedNames = new Map([
  ["src/content/data/boss.ts", "Thiết Bối Lang Vương"],
  ["src/content/data/stage-m0a.ts", "Thanh Thạch Ải"],
]);
function languageError(row: Copy) {
  if (row.role === "gloss" && row.file === "src/content/data/trial-set.ts") return false;
  if (row.role === "learning-note" && row.file === "src/tinh-tu/sim/topics.ts") return false;
  if (row.role === "proper-name" && allowedNames.get(row.file) === row.text) return false;
  if (row.file === "src/content/data/goals.ts" && row.role === "description" && row.text === "Defeat Thiết Bối Lang Vương and win.") return false;
  if (row.file === "src/content/data/hunt.ts" && row.role === "catalogue" && row.text === "Thiết Bối Lang Vương") return false;
  if (row.file === "src/ui/hud.ts" && row.role === "UI" && row.text === "Thiết Bối Lang Vương") return false;
  return vietnamese.test(row.text);
}

// Content also contains prompts for future screens. Guard those separately from mounted UI.
const glossary = /\b(?:coins?|hp|health points?|hit points?|mana|spells?(?! the word)|rounds?|cool downs?|foes?|enem(?:y|ies)|rerolls?|stages?|match(?:es)?|insight realm|know-how|relaxed|skill slots? bar|spirit sand|clean words?|slay beasts|blessings?)\b/i;
const display = rows.filter(r => ["UI", "blurb", "description", "filter"].includes(r.role));
function drift(text: string) {
  return glossary.test(text) || /\bgold\b|\b(?:Word Book|Review Card)\b/.test(text);
}

describe("player copy on both entry points", () => {
  it("covers HTML, HUD, glossary, learning and data-backed UI", () => {
    const texts = new Set(rows.map(r => r.text));
    for (const label of ["Immortality Cultivation", "Immortality Cultivation · Meditation", "Meditation Hall",
      "Session results ·", "Check the pronunciation and meaning. Type each word once.", "New words", "Not enough Gold", "Type the Cleanse word",
      "Controls", "Sword", "×1", "Beasts in", "Gold", "Health", "Wave", "Skills ·", "Sword Ward", "Iron ward", "Realm of Insight",
      "Escape cannot be changed.", "{p.item} / {words.length} words", "Choose a card", "No trial errors: the skill gains 18% damage for 20 s."]) {
      expect(texts.has(label), label).toBe(true);
    }
    for (const [file, text] of [
      ["src/app/app.ts", "Could not load this mode."],
      ["src/content/data/hunt.ts", "Practice on Relax"],
      ["src/app/mastery.ts", "On the Sigil Path: type an ultimate word. Cast a basic, attack or guard skill. Release the ultimate to regain 3 energy. Twice per wave."],
      ["src/ui/settings/rows.ts", "Choose what happens when you hit a letter."],
      ["src/ui/settings/rows.ts", "Choose how words move while they wait."],
      ["src/ui/run-cards.ts", "Preparing cards…"],
      ["src/ui/run-cards.ts", "Backspace to erase · Esc to clear"],
    ]) expect(rows.some(r => r.file === file && r.text === text), text).toBe(true);
    expect(rows.some(r => /\/(lab|lookdev|bench)\/|debug\.ts/.test(r.file))).toBe(false);
    expect(rows.some(r => r.file === "src/app/app.ts" && r.text === "skills")).toBe(false);
    for (const devOnly of ["Wave goal · +8 Gold", "Pick one", "Best 5s · Wave", "3 clean words · Next sword ×2"])
      expect(texts.has(devOnly), devOnly).toBe(false);
    expect(rows.every(r => r.line > 0 && r.screen)).toBe(true);
  });
  it("reserves Vietnamese for meanings, study notes and D50 proper names", () => {
    expect(rows.filter(languageError)).toEqual([]);
    expect(languageError({ ...display[0]!, role: "gloss", text: "Vàng" })).toBe(true);
    expect(languageError({ ...display[0]!, text: "Chọn" })).toBe(true);
  });
  it("locks existing exceptions to the glossary by file and text", () => {
    expect(display.filter(r => drift(r.text)).map(({ file, text }) => [file, text])).toEqual([
      ["src/app/app.ts", "Trial match"],
      ["src/app/mastery.ts", "Follow the freeze with an attack before enemies can move."],
      ["src/app/mastery.ts", "Line up enemies so one sword pierces them all."],
      ["src/app/mastery.ts", "Keep enemies near the stakes for repeated hits."],
      ["src/app/mastery.ts", "Align the narrow first strike with the strongest enemy."],
      ["src/app/mastery.ts", "Place the slowing field where several enemies will cross."],
      ["src/app/mastery.ts", "Fill your energy before preparing this spell."],
      ["src/app/mastery.ts", "Resolve a regular spell before pressing Space."],
      ["src/app/mastery.ts", "Release before the break or the stored spell fades."],
      ["src/content/data/goals.ts", "Break an enemy's guard."],
      ["src/content/data/goals.ts", "Type two clean words after a mistake or ten clean words in a row in one wave."],
      ["src/content/data/goals.ts", "Defeat three summoned enemies."],
      ["src/ui/runaway-dev.ts", "Type a word to catch it. Match three in one group to sweep nearby runners. Esc pauses."],
      ["src/ui/shop-view.ts", "and wounds foes"],
      ["src/ui/shop-view.ts", "nearby foes"],
      ["src/ui/shop-view.ts", "a nearby foe"],
      ["src/ui/shop-view.ts", "foes at range"],
    ]);
    const names = rows.filter(r => r.role === "name" || r.role === "shortName");
    expect(names.filter(r => drift(r.text) && r.text !== "Scribe's Blessing")).toEqual([]);
    for (const old of ["Coins", "HP", "Spell", "Round", "cool down", "foe", "Enemies", "Insight Realm", "Not enough gold"]) expect(drift(old)).toBe(true);
    expect(rows.filter(r => r.role === "catalogue" && drift(r.text)).map(r => r.text)).toEqual([
      "Enemies deal 30% more damage. Win and use two different skills at Good or better in each of the last two waves for two seals.",
      "Enemies",
    ]);
  });
  it("limits settings and control labels to three words", async () => {
    const { rows: tabs, TABS } = await import("../../src/ui/settings/rows");
    const { ACTION_LABELS } = await import("../../src/ui/settings/model");
    const { MENU_ITEMS, PRESET_LABELS } = await import("../../src/ui/menu");
    const { PACE_PRESETS } = await import("../../src/app/typing-pace");
    const labels = [...MENU_ITEMS.map(row => row.label), ...Object.values(PRESET_LABELS),
      ...PACE_PRESETS.map(row => row.hint), ...Object.values(TABS), ...Object.values(ACTION_LABELS),
      ...Object.values(tabs).flat().flatMap(row => [row.label, row.section ?? "", ...Object.values(row.choices ?? {})])];
    expect(labels.filter(label => label.split(/\s+/).length > 3)).toEqual([]);
  });
  it("locks existing sentences longer than twelve words by file and text", () => {
    const long = display.filter(r => r.text.replace(/\{[^{}]*\}/g,"value")
      .split(/[.!?](?!\d)|·/).some(s => s.trim().split(/\s+/).length > 12));
    expect(long.map(({ file, text }) => [file, text])).toEqual([
      ["src/app/mastery.ts", "On the Sword Path: type the slot 1 word, then an attack word. Both words must be error-free. Both skills must fire. Cut the attack cooldown by up to 0.5 s. Twice per wave."],
      ["src/content/data/goals.ts", "Type two clean words after a mistake or ten clean words in a row in one wave."],
      ["src/content/data/goals.ts", "Earn Good or better on four different skill words of at least six letters."],
      ["src/content/data/goals.ts", "Earn Good or better on three consecutive skill words from three different numbered slots in one wave."],
      ["src/content/data/goals.ts", "Defeat a Stone Swarm, Wind Wolf, Rock Ape, Fire Crow and Armored Boar."],
      ["src/content/data/goals.ts", "Win Twin Tide with Good or better in two different slots in each wave."],
      ["src/content/data/goals.ts", "Finish all four Hidden Paths legs with both safe and risky turns and at least two seals."],
      ["src/content/data/goals.ts", "Earn Good or better in two different slots in each of the two Twin Tide waves."],
      ["src/content/data/goals.ts", "Earn Good or better on five skill words of at least five letters."],
      ["src/content/data/goals.ts", "Finish three waves casting from at least two different numbered slots in each."],
      ["src/content/data/goals.ts", "Win Twin Tide with Good or better in two different slots in each wave."],
    ]);
  });
});
