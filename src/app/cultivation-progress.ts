import { RANKS, REALMS } from "../content/data/cultivation-ranks";
import { skillIdOf } from "../content/data/skill-registry";
import { THANH_THACH_AI } from "../content/data/stage-m0a";
import { mergeCounts, type Effort, type Practice } from "./mastery";
import type { MatchSummary, SaveV2 } from "./progress";

// Presence also records that pre-xg03 results have already been credited.
export interface Cultivation extends Practice {
  readonly tenth: number;
  readonly complete: boolean;
}
const empty: Cultivation = { skills: {}, paths: {}, tenth: 0, complete: false };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const counts = (v: unknown) => object(v) &&
  Object.entries(v).every(([id, n]) => /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(id) && !Object.hasOwn(Object.prototype,id) && typeof n === "number" && Number.isSafeInteger(n) && n > 0);
const final = REALMS.length - 1;
const floor = (realm: number) => RANKS[realm * 3]!.threshold - REALMS[realm]!.costs[0];
const cap = (realm: number) => RANKS[realm * 3 + 2]!.threshold;

export function validCultivation(v: unknown, realm: number, tuVi: number): v is Cultivation {
  return realm >= 0 && realm <= final && tuVi >= floor(realm) && tuVi <= cap(realm) &&
    object(v) && Object.keys(v).length === 4 && typeof v.complete === "boolean" &&
    (!v.complete || (realm === final && tuVi === cap(final))) &&
    typeof v.tenth === "number" && Number.isInteger(v.tenth) && v.tenth >= 0 && v.tenth <= 9 &&
    (tuVi < cap(realm) || v.tenth === 0) && counts(v.skills) && counts(v.paths);
}

export function recoverCultivation(input: unknown, realm: number, tuVi: number): Cultivation | undefined {
  if (!object(input)) return;
  const clean = (v: unknown) => Object.fromEntries(Object.entries(object(v) ? v : {})
    .filter(([id, n]) => counts({ [id]: n }))) as Record<string, number>;
  const tenth = typeof input.tenth === "number" && Number.isFinite(input.tenth) ? Math.floor(input.tenth) : 0;
  return { ...input, skills: clean(input.skills), paths: clean(input.paths),
    tenth: tuVi >= cap(Math.min(final, realm)) ? 0 : Math.max(0, Math.min(9, tenth)),
    complete: input.complete === true && realm === final && tuVi === cap(final) };
}

export function cultivationStatus(save: SaveV2) {
  const realm = Math.min(final, save.realm);
  const tuVi = Math.min(cap(realm), save.tuVi < floor(realm) ? floor(realm) + save.tuVi : save.tuVi);
  // Filter the read model only. Settlement merges into the intact ledger.
  const raw = save.cultivation ?? empty;
  const book = { ...raw,
    skills: Object.fromEntries(Object.entries(raw.skills).filter(([id]) => skillIdOf(id))),
    paths: Object.fromEntries(Object.entries(raw.paths).filter(([id]) => id === "sword" || id === "sigil")) };
  const offset = realm * 3;
  const index = offset + Number(tuVi >= RANKS[offset]!.threshold) + Number(tuVi >= RANKS[offset + 1]!.threshold);
  const rank = RANKS[index]!;
  return { realm, tuVi, rank, current: tuVi - rank.threshold + rank.cost,
    ready: save.realm === realm && !book.complete && tuVi === cap(realm), complete: book.complete, book,
    earned: RANKS.slice(0, book.complete ? RANKS.length : index) };
}

function credit(save: SaveV2, tenths: number, book: Cultivation): SaveV2 {
  const total = tenths + book.tenth;
  const limit = cap(save.realm);
  const tuVi = Math.min(limit, save.tuVi + Math.floor(total / 10));
  return { ...save, tuVi, cultivation: { ...book, tenth: tuVi === limit ? 0 : total % 10 } };
}

// A legacy record has no wave history. Use played × bestWaves as an estimate,
// never a first-clear payout. Both old modes played the same stage.
export function seedCultivation(save: SaveV2): SaveV2 {
  if (save.cultivation || save.realm !== 0 || !Object.keys(save.records).length) return save;
  const stage = THANH_THACH_AI.id;
  const paid = new Set(save.wavesPaid[stage]);
  let tenths = 0;
  for (const [mode, record] of Object.entries(save.records)) {
    if (mode !== "heart" && mode !== "survival") continue;
    const { played, won, bestWaves } = record;
    const waves = Math.min(THANH_THACH_AI.waves.length, bestWaves);
    if (played) for (let i = 1; i <= waves; i++) paid.add(i);
    if (won) paid.add(0);
    tenths += 3 * (played * waves * REALMS[0].wave + won * REALMS[0].boss);
  }
  if (tenths === 0) return save;
  return credit({ ...save, wavesPaid: { ...save.wavesPaid, [stage]: [...paid] } }, tenths, empty);
}

export function earnCultivation(previous: SaveV2, match: MatchSummary, effort?: Effort): SaveV2 {
  const save = seedCultivation(previous);
  // An unverified run must never become a legacy award on the next load.
  if (!effort) return save.cultivation || save.realm !== 0 ? save : { ...save, cultivation: empty };
  const rates = REALMS[save.realm];
  if (!rates || save.tuVi > cap(save.realm)) return save;
  const book = save.cultivation ?? empty;
  const paid = new Set(save.wavesPaid[match.stage]);
  let tenths = effort.reviews * 10;
  function pay(index: number, amount: number) {
    tenths += amount * (paid.has(index) ? 3 : 10);
    paid.add(index);
  }
  for (let i = 1; i <= match.waves; i++) pay(i, rates.wave);
  if (effort.boss) pay(0, rates.boss);
  // Old nonzero realms may have a local bar. New saves keep a lifetime counter.
  const tuVi = save.tuVi < floor(save.realm) ? floor(save.realm) + save.tuVi : save.tuVi;
  return credit({ ...save, tuVi, wavesPaid: { ...save.wavesPaid, [match.stage]: [...paid] } }, tenths,
    { ...book, skills: mergeCounts(book.skills, effort.skills), paths: mergeCounts(book.paths, effort.paths) });
}

// Called only by a passed trial under the progress lock. A second window
// cannot promote the next realm with a previous trial.
export function promote(save: SaveV2, expected: number): SaveV2 | null {
  if (save.realm !== expected || !cultivationStatus(save).ready) return null;
  if (!save.cultivation) save = { ...save, tuVi: cap(expected), cultivation: empty };
  return expected === final ? { ...save, cultivation: { ...save.cultivation!, complete: true } }
    : { ...save, realm: expected + 1 };
}
