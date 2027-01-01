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
  if (row.file === "src/content/data/goals.ts" && row.role === "reward" && row.text === "You defeated Thiết Bối Lang Vương and won.") return false;
  if (row.file === "src/content/data/hunt.ts" && row.role === "catalogue" && row.text === "Thiết Bối Lang Vương") return false;
  if (row.file === "src/ui/hud.ts" && row.role === "UI" && row.text === "Thiết Bối Lang Vương") return false;
  return vietnamese.test(row.text);
}

// Check the catalogue and earned text as well as mounted UI.
const glossary = /\b(?:coins?|hp|health points?|hit points?|mana|spells?(?! the word)|rounds?|cool downs?|foes?|enem(?:y|ies)|rerolls?|stages?|match(?:es)?|insight realm|know-how|relaxed|skill slots? bar|spirit sand|clean words?|slay beasts|blessings?)\b/i;
const display = rows.filter(r => ["UI", "blurb", "description", "filter", "reward", "catalogue"].includes(r.role));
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
      ["src/app/mastery.ts", "Sigil Path: Type an ultimate word. Cast a basic, attack or guard skill. Release the ultimate to get 3 energy back. Twice per wave."],
      ["src/ui/settings/rows.ts", "Pick an effect for typing a letter."],
      ["src/ui/settings/rows.ts", "Choose how words move while they wait."],
      ["src/ui/run-cards.ts", "Preparing cards…"],
      ["src/ui/mode-map.ts", "Protect the Core from beasts."],
      ["src/ui/mode-map.ts", "seal"],
      ["src/ui/mode-map.ts", "star"],
      ["src/app/pass-lesson.ts", "Type the seal word. Hit again to break Posture."],
      ["src/content/data/goals.ts", "You broke Posture."],
      ["src/app/word-book-model.ts", "No details yet. Check the spelling."],
      ["src/app/reward-journal.ts", "Progress not saved. Keep this tab open while we retry."],
      ["src/app/run-event-input.ts", "Repeat your last word for {reward} Gold."],
      ["src/ui/shop-view.ts", "Pushes and pins beasts"],
      ["src/ui/run-cards.ts", "to erase · Esc to clear"],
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
  it("uses the same glossary for instructions, rewards and mode descriptions", () => {
    expect(display.filter(r => drift(r.text))).toEqual([]);
    const names = rows.filter(r => r.role === "name" || r.role === "shortName");
    expect(names.filter(r => drift(r.text) && r.text !== "Scribe's Blessing")).toEqual([]);
    for (const old of ["Coins", "HP", "Spell", "Round", "cool down", "foe", "Enemies", "Insight Realm", "Not enough gold"]) expect(drift(old)).toBe(true);
  });
  it("keeps names, punctuation and abbreviated units consistent", () => {
    // Dimensions use spaces (4 × 2 m), damage multipliers do not (×1.5).
    const inconsistent = /\b(?:Armour|Iron Ward|Sword ward|the core|posture|heart of the pass|Fire Crows?|Wind Wolf|Rock Ape|Stone Swarm|Armored Boar)\b|\s[!?]|(?<!\d )×\s+\d|\d(?:ms|s|m)\b|\d\s+%/;
    expect(display.filter(r => inconsistent.test(r.text.replace(/\{[^{}]*\}/g, "1")))).toEqual([]);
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
  it("keeps instructions and rewards within twelve words per sentence", () => {
    const long = display.filter(r => r.text.replace(/\{[^{}]*\}/g, "value")
      .split(/[.!?](?!\d)|·/).some(s => s.trim().split(/\s+/).length > 12));
    expect(long).toEqual([]);
  });
});
