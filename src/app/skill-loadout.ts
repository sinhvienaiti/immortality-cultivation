/**
 * The player's four priority slots (owner 22/12/2026): "cứ có kỹ năng mới thì
 * sẽ được vào ô ưu tiên… các kỹ năng bị ra khỏi ô ưu tiên thì nằm trong list để
 * chọn lại cũng được". Pure functions over the `.loadout` save key; storage.ts
 * reads and writes it (`openLoadout`, `saveKey("loadout", …)`).
 *
 * Since 24/12 only the first new skill per role and date enters automatically.
 * It replaces the oldest matching skill. The player's own picks get a fresh `since`
 * and are respected from then on. Save a pick only after the sim took it
 * (`loadoutAccepted`): `runner.send` answering true is not proof.
 */
import { DEFAULT_SKILLS, SKILL_REGISTRY, checkSkillSet, visibleSkills } from "../content/data/skill-registry";
import type { PrioritySlot, SkillEntry, SkillId, SkillSet, World } from "../content/types";

/**
 * Matches use the player's four slots. `false` brings back the loadouts from
 * before 22/12/2026; `?four=id,id,id,id` starts a set without the saved choice.
 */
export const FOUR_SKILLS_LIVE: boolean = true;

export interface LoadoutSlot {
  readonly id: SkillId;
  /** Order in which the skills entered their slots; the smallest leaves first. */
  readonly since: number;
}
/** `.loadout` v1. */
export interface LoadoutV1 {
  readonly v: 1;
  /** Ô 2, 3, 4, 5. */
  readonly slots: readonly [LoadoutSlot, LoadoutSlot, LoadoutSlot, LoadoutSlot];
  /** The last `since` given. */
  readonly seq: number;
  /** Skills that had their turn to enter by themselves. */
  readonly seen: readonly SkillId[];
  /** Admissions at match start are independent of visits to the skill book. */
  readonly bookViewed?: true;
  /** New in the picker and not looked at yet (badge "New"). */
  readonly unviewed: readonly SkillId[];
}

/**
 * What every profile counts as seen, fixed on 22/12/2026. Written out, never
 * read from the registry: a ninth skill is then new for new players too.
 */
const SEEN_AT_START: readonly SkillId[] = [
  "nhat-tuyen-xuyen-van", "lac-kiem-tran", "thien-ha-kiem-vu", "luu-quang-bo", "nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem",
];

const four = (slots: readonly LoadoutSlot[]): LoadoutV1["slots"] => [slots[0]!, slots[1]!, slots[2]!, slots[3]!];

export function defaultLoadout(): LoadoutV1 {
  return { v: 1, slots: four(DEFAULT_SKILLS.map((id, index) => ({ id, since: index + 1 }))), seq: 4, seen: [...SEEN_AT_START], unviewed: [] };
}

/** What the sim gets: `loadout.skills` of the header and of the prep command. */
export const skillSetOf = (save: LoadoutV1): SkillSet => [save.slots[0].id, save.slots[1].id, save.slots[2].id, save.slots[3].id];

/** Skills this profile has never seen enter now, oldest first (`addedOn`, then the registry's order). The same object when there is none. */
export function admitNewSkills(save: LoadoutV1, registry: readonly SkillEntry[] = SKILL_REGISTRY): LoadoutV1 {
  const fresh = visibleSkills(registry).map((entry, order) => ({ entry, order })).filter(({ entry }) => !save.seen.includes(entry.id))
    .sort((a, b) => (a.entry.addedOn < b.entry.addedOn ? -1 : a.entry.addedOn > b.entry.addedOn ? 1 : a.order - b.order));
  if (fresh.length === 0) return save;
  const slots = [...save.slots];
  const seen = [...save.seen];
  const unviewed = [...save.unviewed];
  let seq = save.seq;
  const roles = new Map(registry.map(row => [row.id, row.role]));
  const roleOf = (s: LoadoutSlot) => roles.get(s.id);
  const oldest = (rows: LoadoutSlot[]) => rows.reduce((a, b) => b.since < a.since ? b : a);
  const batch = (s: SkillEntry) => s.addedOn + "/" + s.role;
  const admitted = new Set(registry.filter(row => seen.includes(row.id)).map(batch));
  let legacy = true;
  for (const { entry } of fresh) {
    const { id, role, addedOn } = entry;
    seen.push(id);
    if (slots.some(slot => slot.id === id)) { admitted.add(batch(entry)); continue; }
    unviewed.push(id);
    let eligible = slots;
    if (addedOn >= "2026-12-24") {
      if (legacy) {
        // A profile skipping 23/12 must not lose its last guard or attack in that migration.
        for (const keep of ["attack", "guard"] as const) {
          const original = save.slots.find(s => roleOf(s) === keep);
          if (!original || slots.some(s => roleOf(s) === keep)) continue;
          const spare = oldest(slots.filter(s => slots.filter(t => roleOf(t) === roleOf(s)).length > 1));
          slots[slots.indexOf(spare)] = original;
        }
        legacy = false;
      }
      if (admitted.has(batch(entry))) continue;
      admitted.add(batch(entry));
      const same = slots.filter(s => roleOf(s) === role);
      eligible = same.length ? same : slots.filter(s =>
        roleOf(s) === "energy" || slots.some(t => t !== s && roleOf(t) === roleOf(s)));
    }
    slots[slots.indexOf(oldest(eligible))] = { id, since: ++seq };
  }
  return { ...save, slots: four(slots), seq, seen, unviewed };
}

/** The player puts `id` in `slot`. A skill already in another slot changes places with this one's, both keeping their `since`. */
export function pickSkill(save: LoadoutV1, slot: PrioritySlot, id: SkillId, registry: readonly SkillEntry[] = SKILL_REGISTRY): LoadoutV1 {
  const at = slot - 2;
  if (save.slots[at]!.id === id || !visibleSkills(registry).some((entry) => entry.id === id)) return save;
  const slots = [...save.slots];
  const from = slots.findIndex((row) => row.id === id);
  if (from >= 0) {
    slots[from] = slots[at]!;
    slots[at] = save.slots[from]!;
    return { ...save, slots: four(slots) };
  }
  slots[at] = { id, since: save.seq + 1 };
  return { ...save, slots: four(slots), seq: save.seq + 1 };
}

/** The player closed the picker: nothing is new any more. */
export const markViewed = (save: LoadoutV1): LoadoutV1 =>
  save.bookViewed && save.unviewed.length === 0 ? save : { ...save, bookViewed: true, unviewed: [] };

/** The sim holds exactly this choice: now it may be saved. */
export function loadoutAccepted(save: LoadoutV1, world: Pick<World, "seats">, seat = 0): boolean {
  const held = world.seats[seat]?.loadout.skills;
  return held !== undefined && skillSetOf(save).every((id, index) => held[index] === id);
}

/** `?four=a,b,c,d`: ô 2–5; undefined unless it names four different skills the player can pick. */
export function parseSkillSet(text: string | null, registry: readonly SkillEntry[] = SKILL_REGISTRY): SkillSet | undefined {
  const ids = text?.split(",").map((id) => id.trim());
  const open = visibleSkills(registry);
  return checkSkillSet(ids) && ids.every((id) => open.some((entry) => entry.id === id)) ? ids : undefined;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** Stored JSON → `.loadout`, or null when it is not one. Unknown, hidden and repeated skills go; an empty slot takes an unused default. */
export function migrateLoadout(raw: unknown, registry: readonly SkillEntry[] = SKILL_REGISTRY): LoadoutV1 | null {
  if (!isRecord(raw) || raw.v !== 1 || !Array.isArray(raw.slots)) return null;
  const open = new Set<unknown>(visibleSkills(registry).map((entry) => entry.id));
  const known = new Set<unknown>(registry.map((entry) => entry.id));
  const ids = (value: unknown): SkillId[] | null => (Array.isArray(value) ? [...new Set(value)].filter((id): id is SkillId => known.has(id)) : null);
  // A full bar includes the fixed basic sword. Normal four-pick saves never store it.
  const fullBar = raw.slots.length === 5 && isRecord(raw.slots[0]) && raw.slots[0].id === "ngu-kiem-quyet";
  const rows: unknown[] = fullBar ? raw.slots.slice(1) : raw.slots;
  const slots: (LoadoutSlot | null)[] = [0, 1, 2, 3].map((index) => {
    const row = rows[index];
    if (!isRecord(row) || !open.has(row.id) || rows.slice(0, index).some((other) => isRecord(other) && other.id === row.id)) return null;
    return { id: row.id as SkillId, since: isCount(row.since) ? row.since : 0 };
  });
  const base = defaultLoadout();
  const used = (id: SkillId): boolean => slots.some((slot) => slot?.id === id);
  slots.forEach((slot, index) => {
    if (slot !== null) return;
    const own = base.slots[index]!;
    slots[index] = used(own.id) ? base.slots.find((row) => !used(row.id))! : own;
  });
  const full = four(slots as LoadoutSlot[]);
  const seen = ids(raw.seen) ?? [...SEEN_AT_START];
  for (const { id } of full) if (!seen.includes(id)) seen.push(id);
  return {
    v: 1, slots: full, seen,
    seq: Math.max(isCount(raw.seq) ? raw.seq : 0, ...full.map((slot) => slot.since)),
    ...(raw.bookViewed === true ? { bookViewed: true } : {}),
    unviewed: (ids(raw.unviewed) ?? []).filter((id) => open.has(id)),
  };
}
