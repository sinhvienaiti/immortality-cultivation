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
  ["ngu-kiem-quyet","Cast five swords repeatedly while other skills recharge."],
  ["nguyet-nhan-lien-hoan","Face a crowd to sweep it with six crescents."],
  ["frost-lance","Follow the freeze with an attack before enemies can move."],
  ["hoi-kiem-ho-than","Raise the ward before a flurry lasting up to five seconds."],
  ["ngu-kiem-giang","Aim the four opening strikes around a dense group."],
  ["nhat-tuyen-xuyen-van","Line up enemies so one sword pierces them all."],
  ["nguyet-nhan-man-nguyet","Allow time for the final moon after five crescents."],
  ["van-kiem","Release the hunting swords before the crowd disperses."],
  ["phi-kiem-tran","Keep enemies near the stakes for repeated hits."],
  ["nhat-tuyen-khai-son","Align the narrow first strike with the strongest enemy."],
  ["lac-kiem-tran","Place the slowing field where several enemies will cross."],
  ["phan-than","Cast attacks while your three copies deal half damage."],
]);

const thresholds = [10, 50, 200];
const tips = {
  basic: ["Use short words to reopen your rhythm.", "Start a clean pair here, then cast an attack.", "Leave time to finish the second word before the break."],
  attack: ["Look for a target before the last letter.", "A held cast needs a target within three seconds.", "On the Sword Path: type the slot 1 word, then an attack word. Both words must be error-free. Both skills must fire. Cut the attack cooldown by up to 0.5 s. Twice per wave."],
  guard: ["Find the guard word before the warning.", "Time the last letter for the incoming blow.", "Break an attack sequence if it would delay your guard."],
  energy: ["Fill your energy before preparing this spell.", "Press Space when the beasts are in range.", "On the Sigil Path: type an ultimate word. Cast a basic, attack or guard skill. Release the ultimate to regain 3 energy. Twice per wave."],
  sword: ["Open with a clean Sword Command.", "Follow with a clean attack and resolve both.", "An interrupted pair resets. Start fresh after the break."],
  sigil: ["Prepare an ultimate at full energy.", "Resolve a regular spell before pressing Space.", "Release before the break or the stored spell fades."],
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
