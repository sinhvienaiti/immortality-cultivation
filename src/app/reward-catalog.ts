import { goalReason, GOALS, type GoalId } from "../content/data/goals";
import type { LetterEffectSetting, LetterTattooSetting, WordStyleSetting } from "./storage";
import type { SaveV2 } from "./progress";

type Look = { wordStyle: WordStyleSetting; letterTattoo: LetterTattooSetting; letterEffect: LetterEffectSetting };
interface Collection {
  id: string;
  name: string;
  words: readonly string[];
  look: Look;
}

// Explicit membership keeps a set finishable when the vocabulary grows.
export const COLLECTIONS: readonly Collection[] = [
  { id: "fire", name: "Hearthfire", words: ["fire", "hot", "cook"],
    look: { wordStyle: "molten-gold", letterTattoo: "flame", letterEffect: "ember-burn" } },
  { id: "water", name: "Clear Spring", words: ["water", "drink", "clean"],
    look: { wordStyle: "frost-crystal", letterTattoo: "lotus", letterEffect: "fade" } },
  { id: "beasts", name: "Wild Kings", words: ["bear", "lion", "tiger"],
    look: { wordStyle: "imperial-gold", letterTattoo: "cloud", letterEffect: "star-burst" } },
  { id: "time", name: "Daybreak", words: ["night", "day", "morning"],
    look: { wordStyle: "sakura-dawn", letterTattoo: "peach-blossom", letterEffect: "petals" } },
  { id: "family", name: "Family Tree", words: ["mother", "father", "child", "family"],
    look: { wordStyle: "carved-jade", letterTattoo: "butterfly", letterEffect: "butterflies" } },
  { id: "study", name: "Jade Library", words: ["book", "word", "read", "write", "learn"],
    look: { wordStyle: "dragon-pearl", letterTattoo: "cloud", letterEffect: "fly-up" } },
  { id: "road", name: "Open Road", words: ["road", "car", "drive", "travel"],
    look: { wordStyle: "lightning-runes", letterTattoo: "frost", letterEffect: "star-burst" } },
  { id: "voice", name: "Echo Song", words: ["hear", "listen", "speak", "talk", "music"],
    look: { wordStyle: "purple-qi", letterTattoo: "lotus", letterEffect: "petals" } },
];

const styles: WordStyleSetting[] = ["carved-jade","imperial-gold","molten-gold","lightning-runes","purple-qi","dragon-pearl","blood-moon","sakura-dawn","frost-crystal"];
const tattoos: LetterTattooSetting[] = ["cloud","flame","lotus","frost","butterfly","peach-blossom"];
const effects: LetterEffectSetting[] = ["petals","star-burst","butterflies","ember-burn"];
const pages = ["cloudpiercer.v2-try2","crescent-barrage.v2-try1","swordfall-formation.v2-try1","celestial-sword-rain.v2-try1"];

export interface Keepsake {
  id: string;
  name: string;
  kind: "look" | "frame" | "page" | "title";
  reason: string;
  look?: Partial<Look>;
  image?: string;
}
function achievement(id: GoalId): Keepsake {
  const g = GOALS.find(goal => goal.id === id)!;
  const item = { id, name: g.name, reason: goalReason(id) };
  const n = Number(g.reward.slice(1)) - 1;
  switch (g.reward[0]) {
    case "P": return { ...item, kind: "page", image: "cutin-" + pages[n] + ".png" };
    case "K": return { ...item, kind: "look", look: { wordStyle: styles[n]! } };
    case "X": return { ...item, kind: "look", look: { letterTattoo: tattoos[n]! } };
    case "H": return { ...item, kind: "look", look: { letterEffect: effects[n]! } };
    default: return { ...item, kind: "title" };
  }
}

export const SKILL_GIFTS: Keepsake[] = [
  { id: "clean", kind: "frame", name: "Unbroken Ink", reason: "You typed five words in a row without mistakes." },
  { id: "rescue", kind: "frame", name: "Last Watch", reason: "You blocked a hit or used Cleanse." },
  { id: "return", kind: "page", name: "Second Draft", reason: "You fixed a mistake or typed ten words in a row without errors." },
];

export const SET_GIFTS: Keepsake[] = COLLECTIONS.map(s => ({
  id: "set-" + s.id, kind: "look", name: s.name, look: s.look, reason: "You collected " + s.words.join(", ") + ".",
}));

/** A gallery projection. Nothing writes settings or changes the playable style list. */
export function gallery(save: SaveV2): Keepsake[] {
  const items = [...SKILL_GIFTS, ...SET_GIFTS].filter(g => save.rewards?.owned.includes(g.id));
  if (save.rewards?.count) items.unshift({ id: "record", name: "Battle Record", kind: "page",
    reason: "You finished " + save.rewards.count + (save.rewards.count === 1 ? " battle." : " battles.") });
  const goals = save.goals;
  if (goals) {
    for (const g of GOALS) if (g.id.startsWith("A") && goals.rows[g.id]?.earnedMs != null) items.push(achievement(g.id));
    if (goals.marks) items.push({ id: "practice", kind: "page", name: "Practice Marks", reason: "You finished a daily task." });
    if (goals.weeks) items.push({ id: "weekly", kind: "title", name: "Three Ways", reason: "You finished two weekly tasks." });
    if (goals.souvenirs) items.push({ id: "season", kind: "frame", name: "Two Moons", reason: "You finished two weeks in one season." });
  }
  return items;
}
