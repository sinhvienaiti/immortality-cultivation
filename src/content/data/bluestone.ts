/** xd04 chapter-01, Survival. Story is for prep/results only. */
import type { GateId, StageDef, WaveDef, WaveGroupDef, WordRecord } from "../types";

export const BLUESTONE = "chapter-1";
export const PASS_NAME = "Bluestone Pass";
export const BATTLES = [
  { name: "The Last Cart", difficulty: 1, waves: 5,
    lesson: "Link a basic word to an attack. Guard when the wolves close in.",
    before: "The last cart is still on the pass. A bell rings in the empty tower. Keep the road open.", after: "The cart rolls on toward the quarry." },
  { name: "The Quarry Bend", difficulty: 1, waves: 5,
    lesson: "Step out of the stone circle and strike through the line.",
    before: "Stones tumble onto the bend.", after: "Wings beat above the quarry." },
  { name: "Wings Above", difficulty: 2, waves: 5,
    lesson: "Use a seal and a follow-up strike to break the elite wolf's guard. Press Space to release your ultimate.",
    before: "A wolf runs beneath the crows.", after: "Two gates stand open ahead." },
  { name: "Twin Gates", difficulty: 3, waves: 6, lesson: "Watch both gates.",
    before: "The road splits at the gates.", after: "A howl rises behind the cart." },
  { name: "Indigo Mist", difficulty: 4, waves: 6,
    lesson: "Listen for the howl and save a wide strike for the pack.",
    before: "The wolves run past the horses. They want the bronze shard under my seat.", after: "The pack parts for its king." },
  { name: "The Bronze Shard", difficulty: 5, waves: 7,
    lesson: "Dodge the king's charge before clearing the summoned pack.",
    before: "The king blocks the last stretch of road.", after: "The last cart reaches the village." },
] as const;

export const OPPOSITES = new Set(["big", "small", "hot", "cold", "easy", "hard", "high", "low",
  "long", "short", "fast", "slow", "light", "heavy", "warm", "cool", "soft", "tall", "tiny", "large"]);

/** Prefer within deck queues. Keep ledger limits, mastery, level and safety filters. */
export function passVocabulary(records: readonly WordRecord[]) {
  return [...records.filter(w => OPPOSITES.has(w.text)), ...records.filter(w => !OPPOSITES.has(w.text))];
}

export const battleId = (n: number) => "bluestone-pass-" + n;
export function availableBattle(unlocks: readonly string[], requested?: number): number {
  const first = BATTLES.findIndex((_, i) => !unlocks.includes(battleId(i + 1)));
  const limit = first < 0 ? BATTLES.length : first + 1;
  return requested && Number.isInteger(requested) && requested >= 1 && requested <= limit ? requested : limit;
}

function plan(battle: number, wave: number): WaveDef {
  const groups: WaveGroupDef[] = [];
  const side = wave === 4 || wave === 5 ? "B" : "A";
  const other = side === "A" ? "B" : "A";
  function add(second: number, gate: GateId, species: WaveGroupDef["species"], count: number, elite = false) {
    groups.push({ atMs: second * 1000, gate, species, count,
      ...(species === "thach-thu" ? { cluster: true } : {}),
      ...(species === "lang-dau-dan" ? { general: true } : {}),
      ...(elite ? { elite: "cuong" as const } : {}) });
  }
  const swarm = (s: number, g: GateId) => add(s, g, "thach-thu", 7);
  const wolves = (s: number, g: GateId, count: number) => add(s, g, "phong-lang", count);
  const opening = wave === 1;
  switch (battle) {
    case 1:
      swarm(0, side);
      wolves(6, side, 3 + wave);
      swarm(12, side);
      if (!opening) wolves(17, side, 3 + wave);
      break;
    case 2:
      add(0, side, "nham-vien", 3);
      wolves(6, side, 4 + wave);
      if (!opening) add(11, side, "nham-vien", 2);
      wolves(16, side, 3 + wave);
      break;
    case 3:
      add(0, "sky", "hoa-nha", 3 + wave);
      add(5, side, "phong-lang", 4 + wave, true);
      add(11, "sky", "hoa-nha", 3 + wave);
      add(16, side, "phong-lang", 3 + wave, !opening);
      // A second chance to practise the release after the energy bar fills.
      if (!opening) add(21, side, "phong-lang", 5, true);
      break;
    case 4:
      add(0, side, "thiet-giap-tru", 3);
      swarm(opening ? 5 : 0, other);
      swarm(9, side);
      add(9, other, "thiet-giap-tru", 2 + Math.floor(wave / 2));
      swarm(16, other);
      break;
    case 5:
      add(0, side, "lang-dau-dan", 1);
      wolves(4, other, 6 + wave);
      wolves(10, side, 7 + wave);
      wolves(15, other, 6 + wave);
      break;
    case 6:
      swarm(0, side);
      wolves(0, other, 7 + wave);
      swarm(8, other);
      wolves(8, side, 6 + wave);
      wolves(15, other, 6 + wave);
      break;
  }
  return { id: battleId(battle) + "-w" + wave, durationMs: 32_000, groups,
    gates: [...new Set(groups.map(g => g.gate))], peaks: [{ atMs: 9000, lenMs: 8000 }],
    summonMaxW100: battle === 5 ? 600 : 0 };
}

export function passStages(base: StageDef): StageDef[] {
  return BATTLES.map(({ name, waves }, i) => ({
    ...base, id: battleId(i + 1), name, battle: i + 1, kind: i < 3 ? "teach" : i < 5 ? "mixed" : "grand",
    passHp: { packPm: [1000, 2000, 2200, 2600, 3150, 4800][i]!, elitePm: 6000, bossPm: 2500 },
    waves: Array.from({ length: waves }, (_, j) => plan(i + 1, j + 1)),
    boss: i === 5 ? "thiet-boi-lang-vuong" : null,
  }));
}
