/**
 * The only file of the game that touches browser storage (canon §23.1,
 * M0A_PLAN §2.1; tests/boundary.test.ts enforces it). Wraps kit safe-storage
 * for the five keys `immortality-cultivation.save`, `.skill`, `.newwords`,
 * `.settings`, `.loadout` (the four priority slots, skill-loadout.ts): each has a reader, a writer and a migration with sample files
 * in tests/app/save-migrate.test.ts. A value that fails to parse or migrate
 * falls back to its backup slot (`<key>.bak`, the last good value), then to
 * the default (Rồng 06 §1). Other app keys (learning queue, pace memory) go
 * through `gameStorage`. Progress uses three rotating generations below.
 * Owner: step 0 / integration (LANES.md).
 */
import { SKILL_VERSION, parseSkill, serializeSkill, type Audience, type SkillMode, type SkillProfile } from "../kit/balance/profile";
import { isSkinChoice, type SkinChoice } from "../ui/theme/kits";
import { safeLocalStorage, type SafeStorage } from "../kit/platform/safe-storage";
import { mergeKeymap, trackKeyEdits, type KeyEdits } from "./merge-keymap";
import { sanitizeKeymap } from "./input-router";
import { admitNewSkills, defaultLoadout, migrateLoadout, type LoadoutV1 } from "./skill-loadout";
import { QUALITY_IDS, SAVE, contentHash } from "../content/rules";
import type { NewWordChannel, NewWordEntry, NewWordsSnapshot, Preset, Quality, SkillEntry } from "../content/types";

// ── Shapes (canon §23.1) ────────────────────────────────────────────────────

import { seedCultivation } from "./cultivation-progress";
import { playablePath } from "./path-run";
import { freshProgress, migrateProgress, type SaveV2 } from "./progress";
export type { SaveV1, SaveV2 } from "./progress";

/** `.newwords` v1: the new-word ledger's snapshot (canon §6.4; typing/new-word-ledger.ts). */
export type NewWordsV1 = NewWordsSnapshot;

export type MotionSetting = "system" | "full" | "reduce";
// Keep both legacy zoom levels in the UI without changing the replay rules.
export const TEXT_SCALES = [90, 100, 115, 125, 130, 150] as const;
export type TextScale = typeof TEXT_SCALES[number];
export type TypingFxSetting = "full" | "soft" | "off";
export const WORD_STYLES = ["classic", "carved-jade", "imperial-gold", "molten-gold", "lightning-runes", "purple-qi", "dragon-pearl", "blood-moon", "sakura-dawn", "frost-crystal"] as const;
export type WordStyleSetting = typeof WORD_STYLES[number];
export const WORD_ELEMENTS = ["fire", "ice", "thunder"] as const;
export type WordElementSetting = "random" | typeof WORD_ELEMENTS[number];
export const LETTER_EFFECTS = ["fly-up", "fade", "ember-burn", "star-burst", "butterflies", "petals", "ink-strike", "golden-strike", "sword-flash", "jade-ripple"] as const;
export type LetterEffectSetting = typeof LETTER_EFFECTS[number];
export const LIVELY = ["hop", "jelly", "dragon", "swing", "spin", "blaze", "water", "shock", "cleave"] as const;
export type LivelyKind = typeof LIVELY[number];
export const LEGACY_LIVING_TEXTS = ["still", "drift", "breath", "wind", "heartbeat", "ripple", "ember", "spirit"] as const;
export const LIVING_TEXTS = [...LEGACY_LIVING_TEXTS, ...LIVELY] as const;
export type LivingTextSetting = typeof LIVING_TEXTS[number];
/** What the player may pick (owner, 27/12/2026). Drift and Ripple were too weak; Heartbeat is kept for the low-health ward. */
export const CALM = ["still", "breath", "wind", "ember", "spirit"] as const;
export const LIVING_TEXT_CHOICES = [...CALM, ...LIVELY] as const satisfies readonly LivingTextSetting[];
export const LETTER_TATTOOS = ["none", "peach-blossom", "lotus", "cloud", "flame", "frost", "butterfly"] as const;
export type LetterTattooSetting = typeof LETTER_TATTOOS[number];

export const PRESET_IDS: readonly Preset[] = ["relax", "balanced", "challenge", "learn"];

/** `.settings` v1 (canon §23.1). `keymap`: action → event.code overrides of rules.ts KEYS. */
export interface SettingsV1 {
  readonly skin: SkinChoice;
  readonly preset: Preset | null;
  readonly v: 1;
  readonly motion: MotionSetting;
  readonly highContrastWords: boolean;
  readonly keyHints: boolean;
  readonly hud: "full" | "minimal";
  readonly damageNumbers: "off" | "simple" | "full";
  readonly textScale: TextScale;
  readonly typingFx: TypingFxSetting;
  readonly wordStyle: WordStyleSetting;
  readonly wordElement: WordElementSetting;
  readonly letterEffect: LetterEffectSetting;
  readonly livingText: LivingTextSetting;
  readonly letterTattoo: LetterTattooSetting;
  readonly keySounds: boolean;
  readonly learnMeaning: boolean;
  readonly pronunciation: boolean;
  readonly master: number;
  readonly muted: boolean;
  readonly music: number;
  readonly effects: number;
  readonly keyboardVolume: number;
  readonly voice: number;
  readonly ui: number;
  readonly keymap: Readonly<Record<string, string>>;
  readonly pacing: boolean;
  readonly quality: Quality | null;
}

/** What each key holds once read. `.skill` is the kit profile (serializeSkill / parseSkill). */
export interface SaveKeys {
  save: SaveV2;
  skill: SkillProfile;
  newwords: NewWordsV1;
  settings: SettingsV1;
  loadout: LoadoutV1;
}
export type SaveKey = keyof SaveKeys;

export const SAVE_KEY_NAMES: readonly SaveKey[] = ["save", "skill", "newwords", "settings", "loadout"];

/** Full storage key of a save key: `immortality-cultivation.<name>`. */
export const storageKey = (name: SaveKey): string => SAVE.prefix + name;
const backupKey = (name: SaveKey): string => storageKey(name) + ".bak";

// ── Defaults ────────────────────────────────────────────────────────────────

export function defaultValue<K extends SaveKey>(name: K): SaveKeys[K] {
  const values: SaveKeys = {
    save: freshProgress(),
    skill: parseSkill(null),
    newwords: { v: 1, entries: [] },
    settings: { v: 1, hud: "full", damageNumbers: "full", skin: "path", preset: null, motion: "system", highContrastWords: false, keyHints: true, textScale: 100, typingFx: "full", wordStyle: "classic", letterEffect: "fly-up", wordElement: "random", livingText: "breath", letterTattoo: "none", keySounds: true, learnMeaning: false, pronunciation: true, master: 100, muted: false, music: 100, effects: 100, keyboardVolume: 100, voice: 100, ui: 100, keymap: {}, pacing: true, quality: null },
    loadout: defaultLoadout(),
  };
  return values[name];
}

// ── Migrations: raw parsed JSON (or text for .skill) → current shape, or null ─

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isInt = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);
const isNonNegInt = (value: unknown): value is number => isInt(value) && value >= 0;
const NEW_WORD_CHANNELS: readonly NewWordChannel[] = ["learn-ahead", "tinh-tu", "slot4", "card"];

function migrateNewWords(raw: unknown): NewWordsV1 | null {
  if (!isRecord(raw) || raw.v !== 1 || !Array.isArray(raw.entries)) return null;
  const seen = new Set<string>();
  const entries: NewWordEntry[] = [];
  for (const row of raw.entries) {
    if (!isRecord(row) || typeof row.wordId !== "string" || row.wordId === "" || !isNonNegInt(row.firstSeenMs)) continue;
    const channel = NEW_WORD_CHANNELS.find((name) => name === row.channel);
    // One word counts once, at its first meeting (canon §6.4).
    if (channel === undefined || seen.has(row.wordId)) continue;
    seen.add(row.wordId);
    entries.push({ wordId: row.wordId, firstSeenMs: row.firstSeenMs, channel });
  }
  return { v: 1, entries };
}

function migrateSettings(raw: unknown): SettingsV1 | null {
  if (!isRecord(raw) || raw.v !== 1) return null;
  const base = defaultValue("settings");
  const preset = PRESET_IDS.find(value => value === raw.preset) ?? base.preset;
  const motion = (["system", "full", "reduce"] as const).find((value) => value === raw.motion) ?? base.motion;
  const textScale = TEXT_SCALES.find((value) => value === raw.textScale) ?? base.textScale;
  const typingFx = (["full", "soft", "off"] as const).find((value) => value === raw.typingFx) ?? base.typingFx;
  const wordStyle = WORD_STYLES.find(value => value === raw.wordStyle) ?? base.wordStyle;
  const wordElement = WORD_ELEMENTS.find(value => value === raw.wordElement) ?? base.wordElement;
  const letterEffect = LETTER_EFFECTS.find(value => value === raw.letterEffect) ?? base.letterEffect;
  const livingText = LIVING_TEXT_CHOICES.find(value => value === raw.livingText) ?? base.livingText;
  const letterTattoo = LETTER_TATTOOS.find(value => value === raw.letterTattoo) ?? base.letterTattoo;
  const keySounds = typeof raw.keySounds === "boolean" ? raw.keySounds : base.keySounds;
  const quality = raw.quality === null ? null : (QUALITY_IDS.find((value) => value === raw.quality) ?? base.quality);
  const keymap = isRecord(raw.keymap) ? sanitizeKeymap(raw.keymap) : base.keymap;
  const volume = (id: "master" | "music" | "effects" | "keyboardVolume" | "voice" | "ui"): number =>
    typeof raw[id] === "number" && Number.isFinite(raw[id]) ? Math.max(0, Math.min(100, raw[id])) : base[id];
  return { master: volume("master"), music: volume("music"), effects: volume("effects"), keyboardVolume: volume("keyboardVolume"), voice: volume("voice"), ui: volume("ui"),
    pronunciation: typeof raw.pronunciation === "boolean" ? raw.pronunciation : true,
    muted: typeof raw.muted === "boolean" ? raw.muted : false, learnMeaning: typeof raw.learnMeaning === "boolean" ? raw.learnMeaning : false,
    highContrastWords: raw.highContrastWords === true, keyHints: raw.keyHints !== false,
    v: 1, hud: raw.hud === "minimal" ? "minimal" : "full", damageNumbers: raw.damageNumbers === false || raw.damageNumbers === "off" ? "off" : raw.damageNumbers === "simple" ? "simple" : "full",
    skin: isSkinChoice(raw.skin) ? raw.skin : base.skin, preset, motion, textScale, typingFx, wordStyle, letterEffect, wordElement, livingText, letterTattoo, keySounds, keymap, pacing: typeof raw.pacing === "boolean" ? raw.pacing : base.pacing, quality };
}

/**
 * The stored text of a key → its current shape, or null when it cannot be read
 * (the caller then tries the backup slot). Pure: tests feed it sample files.
 */
export function migrate<K extends SaveKey>(name: K, text: string, strictImport = false): SaveKeys[K] | null {
  if (name === "skill") {
    // kit/balance owns the profile; it turns broken or unknown versions into a fresh profile, so refuse them here (backup slot).
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return null;
    }
    if (!isRecord(raw) || raw.version !== SKILL_VERSION) return null;
    return parseSkill(text) as SaveKeys[K];
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (name === "save") {
    // Preserve the v1 sample reader. Explicit imports replace the destination
    // and must pass the same loss check as a durable generation.
    if (!strictImport && isRecord(raw) && raw.v === 1) return migrateProgress(raw) as SaveKeys[K] | null;
    try {
      const row = inspectProgress(raw);
      return (row?.verified && !row.lossy ? row.value : null) as SaveKeys[K] | null;
    } catch { return null; }
  }
  const value = name === "newwords" ? migrateNewWords(raw) : name === "loadout" ? migrateLoadout(raw) : migrateSettings(raw);
  return value as SaveKeys[K] | null;
}

// Future saves may use "goals" for an opaque extension. Keep it out of the
// playable rows. Object spreads preserve this symbol, JSON cache copies do not.
const opaqueGoals = Symbol("opaqueGoals");
type ProjectedSave = SaveV2 & { [opaqueGoals]?: string };
function storedFields(save: ProjectedSave) {
  return save[opaqueGoals] === undefined ? save : { ...save, goals: save[opaqueGoals] };
}

/** The value written for a key (`.newwords` drops entries older than 20 minutes at `nowMs`, canon §23.1). */
export function encode<K extends SaveKey>(name: K, value: SaveKeys[K], nowMs: number): string {
  if (name === "save") {
    const save = value as SaveV2;
    const data = storedFields(save.v === 2 && migrateProgress(save)?.v === 3 ? { ...save, v: 3 } : save);
    return JSON.stringify({ ...data, checksum: contentHash([data]) });
  }
  if (name === "skill") return serializeSkill(value as SkillProfile);
  if (name === "newwords") {
    const words = value as NewWordsV1;
    const keepFrom = nowMs - SAVE.newWordsKeepMs;
    return JSON.stringify({ v: 1, entries: words.entries.filter((entry) => entry.firstSeenMs > keepFrom) });
  }
  return JSON.stringify(value);
}

// ── Read and write ──────────────────────────────────────────────────────────

/** Storage for tests and the Tĩnh Tu page; the browser's local storage by default. */
export type KeyStore = Pick<SafeStorage, "getItem" | "setItem"> & Partial<Pick<SafeStorage, "readItem" | "commitItem">>;

export interface LoadResult<K extends SaveKey> {
  readonly value: SaveKeys[K];
  /** Where it came from: the key, its backup slot, or the default. */
  readonly from: "key" | "backup" | "default";
}

// Text the browser refused, kept for this page so that a choice lasts the visit.
const unsaved = new WeakMap<KeyStore, Map<string, string>>();
// A refused edit stays visible as a full snapshot, but only edited fields are retried.
const pendingSettings = new WeakMap<KeyStore, {
  patch: Partial<SettingsV1>;
  baseKeys?: SettingsV1["keymap"];
  edits?: KeyEdits;
}>();

export function loadKey<K extends SaveKey>(name: K, store: KeyStore = safeLocalStorage): LoadResult<K> {
  if (name === "save") {
    const loaded = readProgress(store);
    return { ...loaded, value: withPending(loaded.value, store) } as LoadResult<K>;
  }
  const held = unsaved.get(store)?.get(name);
  const kept = held === undefined ? null : migrate(name, held);
  if (kept !== null) return { value: kept, from: "key" };
  for (const [key, from] of [
    [storageKey(name), "key"],
    [backupKey(name), "backup"],
  ] as const) {
    let text: string | null;
    try { text = store.getItem(key); } catch { continue; }
    if (text === null) continue;
    const value = migrate(name, text);
    if (value !== null) return { value, from };
  }
  return { value: defaultValue(name), from: "default" };
}

// A pending snapshot can predate another tab's meeting. Use the same window
// at Classic deck selection and on save, without committing anything on read.
export function loadClassicWords(nowMs: number, store: KeyStore = safeLocalStorage): NewWordsV1 {
  const pending = unsaved.get(store)?.get("newwords");
  if (pending === undefined) return loadKey("newwords", store).value;
  return mergeNewWords(store, durableRead(store, storageKey("newwords")), pending, nowMs);
}

function mergeNewWords(store: KeyStore, previous: string | null | undefined, pending: string | undefined,
  nowMs: number, incoming: readonly NewWordEntry[] = []): NewWordsV1 {
  const prior = previous ? migrate("newwords", previous) : null;
  const backup = prior ? null : durableRead(store, backupKey("newwords"));
  // Expire before de-duplicating a renewed meeting. Keep the first live channel.
  const entries = [
    ...(prior?.entries ?? (backup ? migrate("newwords", backup)?.entries : null) ?? []),
    ...(pending ? migrate("newwords", pending)?.entries ?? [] : []),
    ...incoming,
  ].filter(entry => entry.firstSeenMs > nowMs - SAVE.newWordsKeepMs)
    .sort((a, b) => a.firstSeenMs - b.firstSeenMs);
  return migrateNewWords({ v: 1, entries })!;
}

/**
 * Progress writes take the cross-window lock and reject stale snapshots.
 * Other keys move the last good value to the backup slot first. False means
 * no durable commit. Only .newwords reads the wall clock.
 */
export function saveKey(name: "save", value: SaveV2, nowMs?: number, store?: KeyStore): Promise<boolean>;
export function saveKey(name: "settings", value: SettingsV1, nowMs?: number, store?: KeyStore,
  patch?: Partial<SettingsV1>, baseKeys?: SettingsV1["keymap"]): boolean;
export function saveKey<K extends Exclude<SaveKey, "save">>(name: K, value: SaveKeys[K], nowMs?: number, store?: KeyStore): boolean;
export function saveKey<K extends SaveKey>(name: K, value: SaveKeys[K], nowMs: number = Date.now(), store: KeyStore = safeLocalStorage,
  patch?: Partial<SettingsV1>, baseKeys?: SettingsV1["keymap"]): boolean | Promise<boolean> {
  if (name === "save") {
    const next = value as SaveV2;
    return commitProgress(current => current.revision === next.revision ? next : null, store);
  }
  let edits: KeyEdits | undefined;
  let previous = durableRead(store, storageKey(name));
  let text: string;
  if (name === "newwords") {
    text = JSON.stringify(mergeNewWords(store, previous, unsaved.get(store)?.get(name), nowMs, (value as NewWordsV1).entries));
  } else if (name === "settings" && patch) {
    // Merge against the same generation writeKey will back up, never the page's RAM copy.
    const main = previous ? migrate("settings", previous) : null;
    const backup = main || previous === undefined ? null : durableRead(store, backupKey(name));
    if (backup === undefined) previous = undefined;
    const latest = main ?? (backup ? migrate("settings", backup) : null) ?? value as SettingsV1;
    const pending = pendingSettings.get(store);
    // Retry the original local edit, never a merge that failed to reach disk.
    if (pending?.patch.keymap) {
      baseKeys = pending.baseKeys;
      // Music and other non-key retries carry the last key operation unchanged.
      if (baseKeys) edits = patch.keymap
        ? trackKeyEdits(pending.patch.keymap, patch.keymap, pending.edits)
        : pending.edits;
    }
    patch = { ...pending?.patch, ...patch };
    // A confirmed reset replaces every binding, even when retried.
    if (patch.keymap && !Object.keys(patch.keymap).length) {
      baseKeys = undefined;
      edits = undefined;
    }
    const next = { ...latest, ...patch };
    const keymap = baseKeys && patch.keymap ? mergeKeymap(baseKeys, patch.keymap, latest.keymap, edits) : next.keymap;
    text = encode("settings", { ...next, keymap }, nowMs);
  } else text = encode(name, value, nowMs);
  const saved = previous !== undefined && writeKey(name, text, store, previous);
  if (name === "settings") {
    if (saved) pendingSettings.delete(store);
    else {
      if (baseKeys && patch?.keymap && !edits) edits = trackKeyEdits(baseKeys, patch.keymap);
      pendingSettings.set(store, { patch: patch ?? value as SettingsV1, baseKeys, edits });
      text = encode(name, value, nowMs);
    }
  }
  const held = unsaved.get(store) ?? new Map<string, string>();
  if (saved) held.delete(name);
  else held.set(name, text);
  unsaved.set(store, held);
  return saved;
}

function writeKey(name: Exclude<SaveKey, "save">, text: string, store: KeyStore, previous: string | null): boolean {
  const key = storageKey(name), backup = backupKey(name);
  if (previous !== null) {
    if (migrate(name, previous) === null) {
      if (!quarantine(store, key, previous)) return false;
    } else {
      const older = durableRead(store, backup);
      if (older === undefined || (older !== null && migrate(name, older) === null && !quarantine(store, backup, older))) return false;
      // A retreat can resubmit the merged ledger. Keep backup protection, but
      // never evict replays to rewrite bytes already in their durable slot.
      if (name === "newwords" && text === previous) {
        return older === previous || writeWithSpace(store, backup, previous);
      }
      // A matching backup already protects the old profile or ledger. Still commit the primary.
      const backedUp = (name === "skill" || name === "newwords") && older === previous;
      if (!backedUp && !writeWithSpace(store, backup, previous)) return false;
    }
  }
  return writeWithSpace(store, key, text);
}

/**
 * The typing profile for the current audience and preset: kit parseSkill lets
 * the settings win over what was stored (audience, mode), keeping the measures.
 */
export function loadSkill(audience: Audience, mode: SkillMode, store: KeyStore = safeLocalStorage): SkillProfile {
  const { value, from } = loadKey("skill", store);
  return from === "default" ? parseSkill(null, audience, mode) : parseSkill(serializeSkill(value), audience, mode);
}

/**
 * The four slots at a match's start: skills this profile never saw enter now
 * (skill-loadout.ts) and the result is written at once, so each does it once.
 */
export function openLoadout(store: KeyStore = safeLocalStorage, registry?: readonly SkillEntry[]): LoadoutV1 {
  const { value, from } = loadKey("loadout", store);
  const admitted = admitNewSkills(value, registry);
  // Old saves can contain the entire backlog. Without a previous book visit
  // there is no basis for a New badge, even across several match starts.
  const open = !admitted.bookViewed && admitted.unviewed.length
    ? { ...admitted, unviewed: [] } : admitted;
  if (open !== value || from !== "key") saveKey("loadout", open, 0, store);
  return open;
}

// ── Other keys of the game ──────────────────────────────────────────────────

/** JSON storage for the app's other keys (learning queue, vocabulary level, pace memory); kit safe-storage underneath. */
export interface JsonStore extends Partial<KeyStore> {
  keys?(): string[];
  removeItem?(key: string): boolean;
  readJson(key: string): unknown;
  writeJson(key: string, value: unknown): boolean;
}

export const gameStorage: JsonStore = {
  ...safeLocalStorage,
  setItem: (key, value) => useReserve(safeLocalStorage, key, () => safeLocalStorage.setItem(key, value)),
  commitItem: (key, value) => useReserve(safeLocalStorage, key, () => safeLocalStorage.commitItem(key, value)),
  writeJson: (key, value) => useReserve(safeLocalStorage, key, () => safeLocalStorage.writeJson(key, value)),
  // Enumerate immutable pending items left by other windows, including closed ones.
  keys() {
    const area = globalThis.localStorage;
    const keys: string[] = [];
    for (let i = 0; i < area.length; i++) {
      const key = area.key(i);
      if (key !== null) keys.push(key);
    }
    return keys;
  },
};

// A generation is a single atomic item. No head pointer or backup rotation can tear.
const slots = [storageKey("save"), backupKey("save"), backupKey("save") + "2"];
const replayKey = SAVE.prefix + "replays";
export const MAX_PROGRESS_CHARS = 256 * 1024;

export function durableRead(store: KeyStore, key: string): string | null | undefined {
  try { return store.readItem ? store.readItem(key) : store.getItem(key); }
  catch { return undefined; }
}

const reserveKey = SAVE.prefix + "reward-reserve";
const reserveSize = 32 * 1024;

// Any key can reclaim the optional reserve before sacrificing replay data.
function useReserve(store: KeyStore, key: string, write: () => boolean): boolean {
  const attempt = () => {
    try { return write(); } catch { return false; }
  };
  if (attempt()) return true;
  return key !== reserveKey && !!durableRead(store, reserveKey) && durableWrite(store, reserveKey, "") && attempt();
}

function durableWrite(store: KeyStore, key: string, text: string): boolean {
  return useReserve(store, key, () => store.commitItem ? store.commitItem(key, text) : store.setItem(key, text));
}

export function writeWithSpace(store: KeyStore, key: string, text: string): boolean {
  if (durableWrite(store, key, text)) return true;
  const cache = durableRead(store, replayKey);
  return !!cache && cache.length > 2 && durableWrite(store, replayKey, "[]") && durableWrite(store, key, text);
}

/** A damaged archive is kept as raw text inside a new one, never dropped. */
export function quarantine(store: KeyStore, key: string, text: string): boolean {
  const archive = key + ".quarantine";
  const previous = durableRead(store, archive);
  if (previous === undefined) return false;
  try {
    let copies: unknown = [];
    try { if (previous !== null) copies = JSON.parse(previous); } catch { copies = null; }
    if (!Array.isArray(copies) || !copies.every(v => typeof v === "string")) copies = [previous];
    if (!Array.isArray(copies)) return false;
    if (copies.includes(text)) return true;
    return writeWithSpace(store, archive, JSON.stringify([...copies.slice(0, 2), text]));
  } catch { return false; }
}

function inspectProgress(raw: unknown) {
  if (!isRecord(raw)) return null;
  if (raw.v === 1) {
    const value = migrateProgress(raw);
    if (!("thuHach" in raw || "vanKhi" in raw || "congPhap" in raw)) return null;
    const { checksum, ...fields } = raw;
    const repaired = migrateProgress({ ...freshProgress(), ...fields, v: 3 });
    if (!repaired) return null;
    const preserves = (row: SaveV2) => Object.entries(fields).every(([key, v]) =>
      key === "v" || JSON.stringify(row[key as keyof SaveV2]) === JSON.stringify(v));
    if (value && preserves(value)) return { value, verified: true, lossy: false };
    const clean = !!value && preserves(repaired);
    return { value: repaired, verified: clean, lossy: !clean };
  }
  if (!isNonNegInt(raw.v) || raw.v < 2 || !("records" in raw || "recent" in raw || "thuHach" in raw)) return null;
  const { checksum, ...data } = raw;
  const migrated = migrateProgress(data);
  if (!migrated) return null;
  const value = raw.v > 3 && typeof data.goals === "string"
    ? { ...migrated, [opaqueGoals]: data.goals } : migrated;
  const verified = checksum === contentHash([data]);
  const lossy = !Object.is(value, data) && JSON.stringify({ ...storedFields(value), v: raw.v }) !== JSON.stringify(data);
  return { value: seedCultivation(value), verified, lossy };
}

// Re-read all three strings, even on a cache hit. Never share a mutable object
// with callers or reuse a pre-lock snapshot to commit a match.
const lastRead = new WeakMap<KeyStore, { texts: (string | null | undefined)[]; from: LoadResult<"save">["from"]; json: string }>();

function readProgress(store: KeyStore): LoadResult<"save"> {
  const texts = slots.map(key => durableRead(store, key));
  const cache = lastRead.get(store);
  if (cache && texts.every((s, i) => s === cache.texts[i])) return { value: JSON.parse(cache.json), from: cache.from };
  const { loaded, best } = generations(store, texts);
  if (best.row?.verified && !(opaqueGoals in loaded.value)) lastRead.set(store, { texts, from: loaded.from, json: JSON.stringify(loaded.value) });
  return loaded;
}

function generations(store: KeyStore, texts?: (string | null | undefined)[]) {
  let writable = true;
  const rows = slots.map((key, i) => {
    const text = texts ? texts[i] : durableRead(store, key);
    if (text === undefined) writable = false;
    let raw: unknown;
    try { if (text != null) raw = JSON.parse(text); } catch { /* torn JSON */ }
    const revision = isRecord(raw) && isNonNegInt(raw.revision) ? raw.revision : 0;
    return { key, text, raw, revision, blocked: false, row: null as ReturnType<typeof inspectProgress> };
  });
  // Readers can stop after the newest verified slot. Writers inspect every target.
  for (const item of texts ? [...rows].sort((a, b) => b.revision - a.revision) : rows) {
    const raw = item.raw;
    try { item.row = inspectProgress(raw); } catch { /* malformed or excessively nested */ }
    item.revision = item.row?.value.revision ?? -1;
    if (texts && item.row?.verified) break;
    // Do not roll back an opaque future format with no recognizable progress.
    // The same for a newer save this version would strip.
    if ((!item.row || item.row.lossy) && isRecord(raw) && isInt(raw.v) && raw.v > 3) writable = false;
  }
  const verified = rows.filter(r => r.row?.verified);
  const pool = verified.length ? verified : rows;
  const best = pool.reduce((a, b) => b.revision > a.revision ? b : a);
  for (const item of rows) {
    if (item.text == null) continue;
    const damaged = !item.row?.verified || item.row.lossy;
    if (damaged && (!texts || !verified.length || item.row?.lossy) && !quarantine(store, item.key, item.text)) item.blocked = true;
  }
  const loaded: LoadResult<"save"> = best.row
    ? { value: best.row.value, from: best.key === slots[0] ? "key" : "backup" }
    : { value: freshProgress(), from: "default" };
  // In a tie prefer .save to the old .bak. Never overwrite the only recoverable copy.
  // A slot whose text could not be archived is left alone; the others still save.
  const free = rows.filter(r => !r.blocked);
  const oldest = free.find(r => !r.row) ?? free.find(r => !r.row?.verified && r !== best)
    ?? free.reduce<typeof best | null>((a, b) => !a || b.revision <= a.revision ? b : a, null);
  return { loaded, best, target: writable && oldest ? oldest.key : null };
}

/** Private book and pending receipts use durable reads and writes, never the memory fallback. */
export function rewardStore(store: KeyStore = safeLocalStorage) {
  return {
    read: (key: string) => durableRead(store, SAVE.prefix + key),
    readForStage(key: string, next: string) {
      const full = SAVE.prefix + key;
      const text = durableRead(store, full);
      // The kit can serve a failed setItem from page memory. Only disk can prove a write redundant.
      if (text !== next) return text;
      const reader = store.readItem ?? store.getItem;
      if (reader !== safeLocalStorage.readItem && reader !== safeLocalStorage.getItem) return text;
      try { return globalThis.localStorage.getItem(full); } catch { return undefined; }
    },
    write: (key: string, value: string) => writeWithSpace(store, SAVE.prefix + key, value),
    replenish() {
      const text = durableRead(store, reserveKey);
      // At 100 WPM a six-minute receipt peaked at 27,290 UTF-16 units.
      // Probe twice that size on the same key, leaving at least another 64 KiB free.
      if (text === undefined || text?.length === reserveSize) return;
      if (!text && !durableWrite(store, reserveKey, " ".repeat(2 * reserveSize))) return;
      if (!durableWrite(store, reserveKey, " ".repeat(reserveSize))) durableWrite(store, reserveKey, "");
    },
    archive: (key: string, text: string) => quarantine(store, SAVE.prefix + key, text),
  };
}

type ProgressChange = (current: SaveV2) => SaveV2 | null;
// Keep operations, never snapshots. Retry against the latest durable generation under the same lock.
const waiting = new WeakMap<KeyStore, ProgressChange[]>();

function withPending(value: SaveV2, store: KeyStore) {
  for (const apply of waiting.get(store) ?? []) value = apply(value) ?? value;
  return value;
}

export function commitProgress(change: ProgressChange, store: KeyStore = safeLocalStorage, retry: boolean | (() => void) = false): Promise<boolean> {
  return withSaveLock(() => {
    const queue = waiting.get(store) ?? [];
    const { loaded, target, best } = generations(store);
    const current = withPending(loaded.value, store);
    const next = change(current);
    if (!next) return false; // A stale checkpoint must never be replayed.
    if (retry === true) waiting.set(store, [...queue, change]);
    // A normal match may carry the extension through. Never replace it with this version's rows.
    if (!target || (opaqueGoals in next && next.goals !== undefined)) return false;
    if (next !== loaded.value) {
      if (loaded.value.paths && next.paths !== loaded.value.paths && !playablePath(loaded.value.paths) &&
          best.text != null && !quarantine(store, best.key, best.text)) return false;
      const revision = loaded.value.revision + 1;
      if (!Number.isSafeInteger(revision)) return false;
      const data = migrateProgress({ ...next, v: Math.max(next.v, loaded.value.v), revision });
      if (!data) return false;
      const text = encode("save", data, 0);
      if (text.length > MAX_PROGRESS_CHARS || !writeWithSpace(store, target, text)) return false;
    }
    waiting.delete(store);
    if (typeof retry === "function") retry();
    return true;
  }).catch(() => false);
}

/** Web Locks require a secure origin. On HTTP, conflicting readwrite transactions
 * on the same object store serialize the synchronous callback across windows. */
export async function withSaveLock<T>(write: () => T): Promise<T> {
  const name = storageKey("save");
  if (globalThis.navigator?.locks) return navigator.locks.request(name, write);
  if (typeof indexedDB === "undefined") {
    if (typeof window === "undefined") return Promise.resolve().then(write);
    return Promise.reject(new Error("No cross-window save lock"));
  }
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    // An older window can block the version change indefinitely. Let the
    // caller retry and discard a late success without executing its write.
    let blocked = false;
    open.onblocked = () => { blocked = true; reject(new Error("Save lock blocked")); };
    open.onupgradeneeded = () => open.result.createObjectStore("writer");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (blocked) { db.close(); return; }
      try {
        const tx = db.transaction("writer", "readwrite");
        tx.onabort = () => reject(tx.error);
        const request = tx.objectStore("writer").get(0);
        request.onsuccess = () => {
          try { resolve(write()); } catch (error) { reject(error); }
        };
      } catch (error) { reject(error); }
      finally { db.close(); }
    };
  });
}

export function readReplayCache(store: KeyStore = safeLocalStorage): string | null | undefined {
  return durableRead(store, replayKey);
}

export function writeReplayCache(text: string, store: KeyStore = safeLocalStorage): boolean {
  return durableWrite(store, replayKey, text);
}
