import { skillById } from "../content/data/skill-registry";
import type { SimEvent } from "../content/types";

export type Counts = Readonly<Record<string, number>>;
export interface Practice {
  readonly skills: Counts;
  readonly paths: Counts;
}
export interface Effort extends Practice {
  readonly reviews: number;
  readonly boss: boolean;
}

// A delayed cast keeps its clean flag through held → resolved. A prepared
// ultimate owns its word until release. Count only the local player's actions.
export function trackEffort(seat: number, bossId: string | null = null) {
  const skills: Record<string, number> = {}, paths: Record<string, number> = {};
  const clean = new Map<string, boolean>(), held = new Map<number, boolean>();
  const casts = new Set<number>(), patterns = new Set<number>();
  let reviews = 0, killed = false;
  let lastSoul: string | undefined;
  function observe(events: readonly SimEvent[]) {
    for (const e of events) {
      if (e.type === "death" && e.species === bossId) killed = true;
      if (!("seat" in e) || e.seat !== seat) continue;
      if (e.type === "linh-sa" && e.reason === "review-card" && e.delta > 0) reviews++;
      if (e.type === "word-complete") clean.set(e.wordId, e.errors === 0);
      if (e.type === "soul-word") {
        if (lastSoul && lastSoul !== e.wordId) clean.delete(lastSoul);
        lastSoul = e.wordId;
      }
      if (e.type === "cast" && e.skill && !casts.has(e.actionId)) {
        const good = held.get(e.actionId) ?? clean.get(e.wordId) ?? false;
        // The automatic sword and a later button press share one typed word.
        if (lastSoul !== e.wordId) clean.delete(e.wordId);
        if (e.state === "held") held.set(e.actionId, good);
        else {
          casts.add(e.actionId);
          held.delete(e.actionId);
          if (good && e.state === "resolved") skills[e.skill] = (skills[e.skill] ?? 0) + 1;
        }
      }
      if (e.type === "path-pattern" && e.state === "success" && !patterns.has(e.actionId)) {
        patterns.add(e.actionId);
        paths[e.path] = (paths[e.path] ?? 0) + 1;
      }
    }
  }
  return { observe, finish: (boss: boolean): Effort => ({ skills: { ...skills }, paths: { ...paths }, reviews, boss: killed || boss }) };
}

export function mergeCounts(before: Counts, earned: Counts) {
  const result = { ...before };
  for (const [key, count] of Object.entries(earned)) result[key] = (result[key] ?? 0) + count;
  return result;
}

// First unlock for the most frequently resolved casts in scripts/living/usage.ts.
const tactics = new Map<string,string>([
  ["ngu-kiem-quyet","Keep using Sword Command while other skills recharge."],
  ["nguyet-nhan-lien-hoan","Face a crowd to sweep it with six crescents."],
  ["frost-lance","Attack before the frozen beasts can move."],
  ["hoi-kiem-ho-than","Use the ward to block hits for up to 5 s."],
  ["ngu-kiem-giang","Aim the first four hits at a tight group."],
  ["nhat-tuyen-xuyen-van","Line up beasts to hit them with one sword."],
  ["nguyet-nhan-man-nguyet","Allow time for the final moon after five crescents."],
  ["van-kiem","Send out the swords before the group splits up."],
  ["phi-kiem-tran","Keep beasts near the stakes to hit them again."],
  ["nhat-tuyen-khai-son","Aim the first narrow hit at the strongest beast."],
  ["lac-kiem-tran","Slow several beasts where their paths cross."],
  ["phan-than","Cast attacks while your three copies deal half damage."],
]);

const thresholds = [10, 50, 200];
const tips = {
  basic: ["Start again with short words.", "Type without errors, then cast an attack.", "Leave time to finish the second word before the break."],
  attack: ["Look for a target before the last letter.", "Find a target within 3 s of casting.", "Sword Path: Type the slot 1 word, then an attack word. Make no errors. Both skills must fire. Cut the attack cooldown by up to 0.5 s. Twice per wave."],
  guard: ["Find the guard word before the warning.", "Type the last letter just before the hit.", "Stop attacking if you need to guard."],
  energy: ["Fill your energy bar to prepare this skill.", "Release when beasts are in range.", "Sigil Path: Type an ultimate word. Cast a basic, attack or guard skill. Release the ultimate to get 3 energy back. Twice per wave."],
  sword: ["Sword Command: Avoid errors.", "Attack with no errors. Cast both skills.", "An interrupted pair resets. Start fresh after the break."],
  sigil: ["Prepare an ultimate at full energy.", "Cast a basic, attack or guard skill first.", "Use your ultimate before the break or lose it."],
};

export function mastery(book: Practice, kind: keyof Practice, id: string) {
  const skill = kind === "skills" ? skillById(id) : undefined;
  const role = skill?.role ?? (kind === "paths" && (id === "sword" || id === "sigil") ? id : undefined);
  const count = role ? book[kind][id] ?? 0 : 0;
  const rank = thresholds.filter(n => count >= n).length;
  const notes = role ? tips[role].slice(0, rank) : [];
  const tactic = skill && tactics.get(id);
  if (tactic && rank) notes[0] = tactic;
  return { id, count, next: thresholds[rank], mark: [null, "Initiate", "Adept", "Master"][rank],
    notes, description: skill?.blurb };
}
