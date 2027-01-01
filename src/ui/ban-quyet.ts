/**
 * Bàn Quyết (canon §6, §21.1, §24): the DOM bar in #ic-quyet, outside the
 * canvas: 5 slots + the Ấn and Tẩy places + 3 đan phù cells (counts and
 * cooldown only, no word); words 28–32 px (Be Vietnam Pro 700, × text
 * scale), gaps kept after the letters leave, a cooldown ring
 * and countdown while a slot cools down, the skill
 * name apart from the word, the `held` state ("chờ đích"), an element rim
 * (lit when the target is countered; M0a beasts have no element); the whole
 * bar dims when it is not live. Ticket 400 adds presentation-only letter
 * lifecycles; ticket 406 gives departing glyphs a protected canvas overlay.
 * The view model (`banQuyetView`) is pure and tested in node.
 * Owner: Lane 3.
 */
import type { FrameInfo, Presenter } from "../app/contracts";
import { CONSUMABLES, SIM, SLOTS, matchMode } from "../content/rules";
import type { GlossOf } from "../app/learning";
import type { BaseSkillId, ConsumableId, LiveWord, SimEvent, SkillId, SlotId, World } from "../content/types";
import { BURST_AT, END_AT, tickOf } from "../content/data/bell-clock";
import { bellOf, bellStrain } from "../sim/bell-wall";
import { isEnergySlot, slotBusyUntil } from "../sim/energy";
import { BATTLE_BAR_CSS } from "./styles/battle-bar";
import { isBanQuyetLive, shownWord, slotEntry } from "../sim/words";
import { WordFx, WORD_FX } from "./word-fx";
import { keyFor } from "./menu";
import { keyCap, motionReduced } from "./skin";
import { createSoulBar, type SoulOptions } from "./soul-bar";
import { loadWordFace, installWordStyles, drawWordInk, wordInkCache, WORD_STYLE_RECIPES } from "./word-style";
import type { WordStyleSetting, LetterEffectSetting, LetterTattooSetting, LivingTextSetting, TypingFxSetting } from "../app/storage";
import { calmInk, createLetterStrikes, isStrike, strikeOwns, TYPED_INK, type Hit, type LetterStrikes, type StrikeFace } from "./letter-strike";
import { isLively } from "./lively";
import { LIVING, createLivingBar, inkRoom, lightCss, LivingWord, poseCss, type LivingBar, type LivingFrame } from "./living-text";
import { WORD_FX_CSS } from "./styles/word-fx-css";
import { WordFxEvents, type WordSignal } from "./word-fx-events";
import { createWordFlight } from "./word-flight";
import type { Rect } from "./screen-zones";
import { skillById, skillCooldownMs, skillIn, type AnySkillEntry } from "../content/data/skill-registry";
import { itemIcon } from "./shop-view";
import { skillAuraStyle, type SlotEffect } from "./slot-aura";
import { createTypingFxNodes, drawTypingFx, createTypingIdleNodes, drawTypingIdle, type TypingFxNodes, type TypingIdleNodes } from "./typing-fx-sprites";
import { TypingHintClock, WordIdleHints } from "./typing-hints";
import { cooldownClip, createHudWings } from "./hud-wings";
import { createTalismanPouch, place, pouchView } from "./talisman-pouch";
import { TALISMANS } from "../content/data/talismans";
import { hudTextColour } from "./hud-legibility";

// ── View model (pure) ───────────────────────────────────────────────────────

export type CellState = "ready" | "typing" | "held" | "cooldown" | "waiting" | "dim" | "empty" | "ultimate-ready";

export interface WordCellView {
  /** "slot-1" … "slot-5", "seal-0", "seal-1", "cleanse". */
  readonly key: string;
  /** Skill name, "Ấn" or "Tẩy" (kept apart from the word). */
  readonly label: string;
  /** The live word, or the dim preview while the slot cools down ("" none). */
  readonly text: string;
  readonly typed: number;
  readonly errors: number;
  readonly state: CellState;
  /** The dimmed next word (not a live word: no first letter, canon §6.2). */
  readonly preview: boolean;
  /** Ring: share of the cooldown still to run, 0–1 (ô 5: Chân Nguyên still missing). */
  readonly cool: number;
  /** A new word's first meeting (badge "MỚI"). */
  readonly fresh: boolean;
  /** Small line under the word: "Chờ đích" (held), "Đang chờ chỗ" (over the cap), ô 5's Chân Nguyên. */
  readonly note: string;
  readonly meaning?: string;
  /** Equipped skill art; absent for Seal/Cleanse cells. */
  readonly effect?: SlotEffect;
  /** The skill in this slot (registry id); absent for Seal/Cleanse cells. */
  readonly skill?: SkillId | BaseSkillId;
}

export interface ItemCellView {
  /** "item-1" … "item-3" (keys 1/2/3). */
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly item?: ConsumableId;
  readonly cool: number;
  readonly empty: boolean;
}

export interface BanQuyetView {
  /** Letters reach the bar now (wave warning → wave end, boss phase, not while down; D42). */
  readonly live: boolean;
  readonly slots: readonly WordCellView[];
  readonly extras: readonly WordCellView[];
  readonly items: readonly ItemCellView[];
  /** Chân Nguyên 0–100. */
  readonly chanNguyen: number;
}

/** canon §12.1 names, used until Lane 4's school data names them. */
const SLOT_NAMES: Readonly<Record<SlotId, string>> = { 1: "Strike", 2: "Pierce", 3: "Ward", 4: "Sword field", 5: "Ultimate" };
const ITEM_NAMES: Readonly<Record<ConsumableId, string>> = { "hoi-xuan-dan": "Healing pill", "kim-than-phu": "Iron ward", "loi-hoa-phu": "Thunder talisman" };

const ticksOf = (ms: number): number => Math.round((ms * SIM.tickHz) / 1000);
const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);

const skillAt = (world: World, seat: number, slot: SlotId): AnySkillEntry => skillIn(world.seats[seat]?.loadout ?? {}, slot);

/** Four-slot matches show the skill's short name; older loadouts keep the canon's slot names. */
export function slotLabel(world: World, seat: number, slot: SlotId): string {
  const loadout = world.seats[seat]?.loadout;
  if (loadout?.skills !== undefined) return skillAt(world, seat, slot).shortName;
  if (slot === 4 && skillAt(world, seat, 4).id !== "lac-kiem-tran") return skillAt(world, seat, 4).def.name;
  return slot === 3 && loadout?.guard === "dash" ? "Dash" : SLOT_NAMES[slot];
}

function cooldownTicks(world: World, seat: number, slot: SlotId): number {
  return Math.max(1, ticksOf(skillCooldownMs(skillAt(world, seat, slot), matchMode(world.header ?? {}) === "survival")));
}

function barKeys(map: Readonly<Record<string, string>>) {
  return {
    ultimate: keyCap(keyFor("ultimate", map)),
    items: (["item-1", "item-2", "item-3"] as const).map(action => keyCap(keyFor(action, map))),
  };
}

const defaultKeys = barKeys({});

function cellOf(world: World, seat: number, entry: LiveWord | null, key: string, label: string, live: boolean, gloss?: GlossOf, learnMeaning = false, ultimateKey = defaultKeys.ultimate): WordCellView {
  if (entry === null) return { key, label, text: "", typed: 0, errors: 0, state: "empty", preview: false, cool: 0, fresh: false, note: "" };
  const isLive = entry.kitSlot >= 0;
  const word = shownWord(world, entry);
  const preview = !isLive && entry.state === "cooldown" && word !== null;
  const ultimate = entry.kind === "slot" && isEnergySlot(world, seat, entry.slot);
  const chanPm = world.seats[seat]?.chanNguyenPm ?? 0;
  let cool = 0;
  if (ultimate) cool = 1 - clamp01(chanPm / 100_000);
  else if (entry.kind === "slot" && entry.state === "cooldown" && entry.until > world.tick) cool = clamp01((entry.until - world.tick) / cooldownTicks(world, seat, entry.slot!));
  // Two energy skills share the bar: only the slot whose word was finished is ready.
  const prepared = ultimate && world.casts.prepared?.[seat]?.slot === entry.slot;
  // The bell still stands: its slot waits like any on cooldown, the bar keeps filling behind it.
  const standing = ultimate ? slotBusyUntil(world, seat, entry.slot) : 0;
  // Whichever ends it sooner: its minute, or the armour the foes are breaking.
  const bell = standing > world.tick ? bellOf(world, seat) : undefined, worn = bell?.wall && !bell.wall.skip && bell.wall.armour > 0 && bellStrain(bell, world.tick) > (1000 * (world.tick - bell.castTick)) / tickOf(BURST_AT) + 1 ? bell.wall : null;
  if (standing > world.tick) cool = clamp01(worn ? worn.armour / worn.full : (standing - world.tick) / tickOf(END_AT));
  const state: CellState = prepared ? "ultimate-ready" : !live ? (entry.state === "held" ? "held" : "dim") : entry.state;
  const meaning = (learnMeaning || (entry.state === "typing" && entry.hint)) ? gloss?.(entry.wordId)?.vi ?? "" : "";
  const cooling = !ultimate && cool > 0;
  const energy = ultimate && !isLive ? "Energy " + Math.floor(chanPm / 1000) + "/100" : "";
  const note = learnMeaning && isLive && meaning && !prepared && state !== "held" && !cooling && standing <= world.tick ? meaning
    : prepared ? "Ultimate ready" + (ultimateKey ? " · " + ultimateKey : "")
    : state === "held" ? "No target yet"
    : state === "waiting" ? "No slot yet"
    : worn ? "Armor " + Math.max(1, Math.round((worn.armour * 100) / worn.full)) + "%"
    : standing > world.tick ? "Cooldown " + Math.ceil((standing - world.tick) / SIM.tickHz) + " s"
    : cooling ? "Cooldown " + Math.ceil((entry.until - world.tick) / SIM.tickHz) + " s"
    : ultimate && cool === 0 && live && !world.casts.prepared?.[seat] ? "Energy full"
    : meaning || energy;
  return {
    key,
    label,
    text: word?.text ?? "",
    typed: isLive ? entry.typed : 0,
    errors: isLive ? entry.errors : 0,
    state,
    preview,
    cool,
    fresh: isLive && entry.group === "new",
    note,
    meaning: meaning || undefined,
  };
}

/** What the bar shows for `seat` now (pure: reads the world, writes nothing). */
export function banQuyetView(world: World, seat: number, gloss?: GlossOf, learnMeaning = false, ultimateKey = defaultKeys.ultimate): BanQuyetView {
  const live = isBanQuyetLive(world, seat) && world.words.awake?.[seat] !== false;
  const slots = ([1, 2, 3, 4, 5] as const).map((slot) => ({
    ...cellOf(world, seat, slotEntry(world, seat, slot), "slot-" + slot, slotLabel(world, seat, slot), live, gloss, learnMeaning, ultimateKey),
    effect: skillAt(world, seat, slot).def.effect.kind,
    skill: skillAt(world, seat, slot).id,
  }));
  const words = world.words.seats[seat];
  const extras: WordCellView[] = [];
  (words?.seals ?? []).forEach((index, k) => extras.push(cellOf(world, seat, world.words.live[index] ?? null, "seal-" + k, "Seal", live, gloss, learnMeaning)));
  if (words !== undefined && words.cleanse >= 0) extras.push(cellOf(world, seat, world.words.live[words.cleanse] ?? null, "cleanse", "Cleanse", live, gloss, learnMeaning));
  const store = world.consumables?.seats?.[seat];
  const coolTicks = ticksOf(CONSUMABLES.cooldownMs);
  const coolLeft = store !== undefined && store.cooldownUntil > world.tick ? clamp01((store.cooldownUntil - world.tick) / coolTicks) : 0;
  const items: ItemCellView[] = [0, 1, 2].map((k) => {
    const held = store?.slots[k];
    const item = held?.item ?? null;
    return {
      key: "item-" + (k + 1),
      item: item ?? undefined,
      label: item === null ? "" : ITEM_NAMES[item],
      count: held?.count ?? 0,
      cool: item === null ? 0 : coolLeft,
      empty: item === null || (held?.count ?? 0) <= 0,
    };
  });
  return { live, slots, extras, items, chanNguyen: Math.floor((world.seats[seat]?.chanNguyenPm ?? 0) / 1000) };
}

/** A cell's text split for drawing: typed letters, the first letter still to type, the rest. */
export function wordParts(text: string, typed: number): { readonly done: string; readonly first: string; readonly rest: string } {
  const n = Math.max(0, Math.min(typed, text.length));
  if (n > 0) return { done: text.slice(0, n), first: "", rest: text.slice(n) };
  return { done: "", first: text.slice(0, 1), rest: text.slice(1) };
}

// ── Styles ─────────────────────────────────────────────────────────────────

const STYLE_ID = "ic-ban-quyet-style";
const CSS = `
.ic-bq {
  position: fixed; left: 8px; right: 8px; bottom: 6px; z-index: 45;
  display: grid; box-sizing: border-box;
  padding: 0;
  color: var(--paper-ivory); font-family: "Be Vietnam Pro", "Segoe UI", system-ui, sans-serif;
  transform: none; animation: none; filter: none; pointer-events: auto;
}
.ic-bq__words, .ic-bq__extras { display: contents; }
.ic-bq__items { display: flex; gap: 2px; min-width: 0; }
.ic-bq__extras:empty { display: none; }
.ic-bq__cell {
  position: relative; min-width: 0; padding: 3px 2px;
  display: grid; justify-items: center; align-content: center; gap: 2px; box-sizing: border-box;
}
.ic-bq__name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; font-size: max(14px, calc(12px * var(--ui, 1))); font-weight: 700; letter-spacing: 0.03em; color: color-mix(in srgb, var(--paper-ivory) 82%, transparent); white-space: nowrap; }
.ic-bq__word {
  /* canon §24: 28–32 px at any screen size, × the text-scale setting (100 / 125 / 150 %). */
  font-size: calc(clamp(28px, 30px * var(--ui, 1), 32px) * var(--ic-text-scale, 1)); font-weight: 700; line-height: 1.1; letter-spacing: 0.02em;
  min-height: 1.1em; white-space: nowrap;
}
.ic-bq__note { max-width: 100%; overflow: hidden; text-overflow: ellipsis; line-height: 1.2; font-size: max(14px, calc(12px * var(--ui, 1) * var(--ic-text-scale, 1))); color: color-mix(in srgb, var(--paper-ivory) 82%, transparent); min-height: 1.2em; white-space: nowrap; }
.ic-bq__note:empty { visibility: hidden; }
.ic-bq__badge { position: absolute; right: 3px; top: 3px; font-size: 14px; font-weight: 800; padding: 0 4px; border-radius: 3px; background: var(--jade-celadon); color: var(--lacquer); }
.ic-bq__badge[hidden] { display: none; }
.ic-bq__ring, .ic-bq__ready {
  position:absolute; grid-row:1; align-self:center; justify-self:center; width:calc(56px * var(--ui, 1));
  aspect-ratio:1; pointer-events:none; z-index:1;
}
.ic-bq__ring > i { position:absolute; inset:0; }
.ic-bq__ready { width:calc(68px * var(--ui, 1)); background:url("/assets/immortality-cultivation/ui/realm/slot-corona.png") center / contain no-repeat; }
.ic-bq__ring[hidden] { display: none; }
.ic-bq__item { flex: 1; min-width: 0; }
.ic-bq__item .ic-bq__name { font-size: 0; }
.ic-bq__item .ic-bq__note { display: none; }
`;

function installStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID) !== null) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS + WORD_FX_CSS + BATTLE_BAR_CSS;
  doc.head.append(style);
}

// ── The bar ────────────────────────────────────────────────────────────────

interface CellNodes {
  readonly root: HTMLElement;
  readonly name: HTMLElement;
  readonly word: HTMLElement;
  readonly wordFloat: HTMLElement;
  readonly note: HTMLElement;
  readonly ring: HTMLElement;
  readonly remaining: HTMLElement;
  readonly badge: HTMLElement;
  readonly fx: WordFx;
  readonly letters: HTMLElement[];
  readonly glyphPool: readonly { readonly node: HTMLElement; readonly text: Text; readonly ink: HTMLCanvasElement; inkKey: string }[];
  readonly sprites: readonly TypingFxNodes[];
  readonly idleNodes: TypingIdleNodes | null;
  readonly idle: WordIdleHints;
  readonly motes: HTMLElement[];
  generation: number;
  lastAction: number;
  letterAction: number;
  captured: number;
  captureText: string;
  departed?: { readonly text: string; readonly generation: number };
  readonly living: LivingWord;
  readonly face: StrikeFace & { epoch?: number };
  faceSize: number;
  faceStyle: string;
  faceEpoch: number;
  key: string;
  itemLabelKey?: string;
}

function makeCell(doc: Document, extraClass = "", icon?: HTMLElement, turn = 0): CellNodes {
  const root = doc.createElement("div");
  root.className = "ic-bq__cell" + extraClass;
  const ring = doc.createElement("i");
  ring.className = "ic-bq__ring";
  ring.hidden = true;
  const remaining = doc.createElement("i");
  ring.append(remaining);
  const badge = doc.createElement("span");
  badge.className = "ic-bq__badge";
  badge.textContent = "New";
  badge.hidden = true;
  const name = doc.createElement("span");
  name.className = "ic-bq__name";
  const word = doc.createElement("span");
  word.className = "ic-bq__word";
  const wordFloat = doc.createElement("span");
  wordFloat.className = "ic-bq__word-float";
  wordFloat.append(word);
  const note = doc.createElement("span");
  note.className = "ic-bq__note";
  root.append(ring, badge);
  if (icon) root.append(icon);
  root.append(name, wordFloat, note);
  const capacity = extraClass.includes("ic-bq__item") ? 0 : Math.max(7, ...Object.values(SLOTS).map(rule => rule.maxLen));
  const glyphPool = Array.from({ length: capacity }, () => {
    const node = doc.createElement("span"), text = doc.createTextNode("");
    node.className = "ic-bq__letter";
    node.setAttribute("aria-hidden", "true");
    node.hidden = true;
    const ink = doc.createElement("canvas"); ink.className = "ic-word-ink"; ink.hidden = true;
    node.append(text, ink); word.append(node);
    return { node, text, ink, inkKey: "" };
  });
  const sprites = capacity ? createTypingFxNodes(wordFloat) : [];
  const idleNodes = capacity ? createTypingIdleNodes(wordFloat) : null;
  return { root, name, word, wordFloat, note, ring, remaining, badge, key: "", fx: new WordFx(), letters: [], glyphPool, sprites, idleNodes, idle: new WordIdleHints(), motes: [], generation: 0, lastAction: -1, letterAction: 0, captured: 0, captureText: "",
    living: new LivingWord(turn), face: { font: "", em: 30, base: 0, spacing: 0, outline: 4 }, faceSize: 0, faceStyle: "", faceEpoch: -1 };
}

/** How the bar's letters move and what a right key does to them; one per bar, rewritten each frame. */
interface TextMotion {
  letterEffect: LetterEffectSetting;
  livingText: LivingTextSetting;
  highContrast: boolean;
  readonly strikes: LetterStrikes;
  readonly bar: LivingBar;
  readonly frame: LivingFrame;
  readonly measure: CanvasRenderingContext2D | null;
  readonly onLetterDeparture?: (effect: LetterEffectSetting) => void;
  fonts: number;
  typing: string;
}

/** Re-read the face only when the size, the style or a loaded font changes. */
function readFace(doc: Document, nodes: CellNodes, computed: CSSStyleDeclaration, size: number, wordStyle: WordStyleSetting, text: TextMotion): void {
  const epoch = wordInkCache.epoch + text.fonts * 1e6;
  if (nodes.faceSize === size && nodes.faceStyle === wordStyle && nodes.faceEpoch === epoch) return;
  nodes.faceSize = size; nodes.faceStyle = wordStyle; nodes.faceEpoch = epoch;
  const face = nodes.face;
  face.font = `${computed.fontWeight || "700"} ${size}px ${computed.fontFamily}`;
  face.em = size; face.epoch = epoch;
  face.spacing = parseFloat(computed.letterSpacing) || 0;
  const first = nodes.glyphPool[0];
  face.outline = first ? parseFloat(doc.defaultView!.getComputedStyle(first.node).getPropertyValue?.("-webkit-text-stroke-width") ?? "") || 4 : 4;
  face.base = size * .36;
  if (text.measure) {
    text.measure.font = face.font;
    const m = text.measure.measureText("x");
    if (m.fontBoundingBoxAscent) face.base = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
  }
}

/** Where letter i rests on screen, whatever its pose is now. */
function placeHit(hit: Hit, nodes: CellNodes, glyph: HTMLElement, i: number): void {
  const box = glyph.getBoundingClientRect(), face = nodes.face, live = nodes.living.letters[i], block = nodes.living.block;
  hit.x = box.left + box.width / 2 - face.spacing / 2 - (block.x + (live?.x ?? 0)) * face.em;
  hit.y = box.top + box.height / 2 - (block.y + (live?.y ?? 0)) * face.em;
  hit.font = face.font; hit.em = face.em; hit.base = face.base; hit.outline = face.outline;
}

function drawWord(doc: Document, nodes: CellNodes, now: number, reduced: boolean, clock: TypingHintClock, effects: TypingFxSetting, wordStyle: WordStyleSetting, letterTattoo: LetterTattooSetting, text: TextMotion, outgoing: boolean, flight: ReturnType<typeof createWordFlight>): void {
  const fx = nodes.fx, key = nodes.root.dataset.wordKey ?? "";
  const struck = isStrike(text.letterEffect);
  if (nodes.word.getAttribute("aria-label") !== fx.text) {
    nodes.word.setAttribute("aria-label", fx.text);
    nodes.letters.length = 0;
    const letters = Array.from(fx.text);
    nodes.glyphPool.forEach(({ node, text }, i) => {
      const letter = letters[i] ?? "";
      text.nodeValue = letter;
      node.dataset.letter = letter;
      node.hidden = letter === "";
      if (letter) nodes.letters.push(node);
    });
  }
  if (nodes.motes.length === 0) {
    for (let i = 0; i < WORD_FX.motes; i += 1) {
      const mote = doc.createElement("i");
      mote.className = "ic-bq__mote";
      mote.setAttribute("aria-hidden", "true");
      nodes.motes.push(mote);
      nodes.root.append(mote);
    }
  }
  nodes.root.dataset.wordPhase = fx.phase(now);
  setStyle(nodes.word, "--word-flash", "0");
  setStyle(nodes.root, "--word-error", String(fx.error(now)));
  setStyle(nodes.root, "transform", "none");
  const warm = nodes.idle.warm(clock);
  const hinting = fx.locked && fx.typed > 0 && warm > 0;
  nodes.word.classList.toggle("is-hinting", hinting);
  const computed = doc.defaultView!.getComputedStyle(nodes.word);
  const size = parseFloat(computed.fontSize);
  readFace(doc, nodes, computed, size, wordStyle, text);
  const { living, face } = nodes, { block } = living;
  living.sample(text.frame, text.bar);
  living.paintInk(nodes.word, text.frame, face);
  setStyle(nodes.wordFloat, "transform", block.x === 0 && block.y === 0 ? "none" : `translate(${Math.round(block.x * size * 100) / 100}px, ${Math.round(block.y * size * 100) / 100}px)`);
  nodes.word.classList.toggle("keeps-letters", struck);
  const wings = nodes.root.parentElement?.parentElement?.classList.contains("ic-hud-wings") ?? false;
  nodes.glyphPool.forEach((entry, i) => {
    const { node: glyph, ink } = entry;
    glyph.classList.toggle("is-done", !glyph.hidden && i < fx.typed);
    glyph.classList.toggle("is-lead", i === 0 && fx.typed === 0 && !fx.preview);
    glyph.classList.toggle("is-next", fx.locked && i === fx.typed && !fx.preview);
    const style = fx.letter(i, now, reduced);
    // Preserve the advance during a flight, then restore the settled gold letter.
    const kept = !glyph.hidden && i < fx.typed && (struck || (fx.locked && !flight.ownsLetter(key, nodes.generation, i, now)));
    const hit = kept && struck ? text.strikes.pool.at(key, nodes.generation, i) : undefined;
    const colour = kept ? hit?.calm ? calmInk(now - hit.start) : TYPED_INK : fx.letterColor(i, now, warm);
    const wrong = fx.error(now) > 0 && i === fx.typed;
    const liveInk = wrong ? "var(--hud-danger)" : hinting ? colour : "var(--ink)";
    setStyle(glyph, "color", kept ? colour : wings ? hudTextColour(colour) : liveInk);
    // visibility preserves advance width and the next-letter caret, including on the exact key frame.
    setStyle(glyph, "visibility", !glyph.hidden && i < fx.typed && (!kept || outgoing || strikeOwns(hit)) ? "hidden" : "visible");
    const inkKey = `${wordStyle}:${size}:${glyph.dataset.letter}:${letterTattoo}:${i}:${wordInkCache.epoch}`;
    if (entry.inkKey !== inkKey) {
      entry.inkKey = inkKey;
      const painted = !!glyph.dataset.letter && drawWordInk(ink, glyph.dataset.letter, wordStyle, size, "dorm", letterTattoo, i);
      if (glyph.dataset.letter) living.room(i, inkRoom(text.measure, face.font, size, face.spacing, glyph.dataset.letter));
      ink.hidden = !painted;
    }
    // Wrong-key feedback stays on the remaining live letter, never on a departure.
    glyph.classList.toggle("is-error", wrong);
    setStyle(ink, "visibility", wrong || kept ? "hidden" : "inherit");
    glyph.classList.toggle("has-word-ink", wings && !ink.hidden && !wrong && !kept);
    // Keep the contour opaque over a white flash, even during a replacement.
    setStyle(glyph, "opacity", wings ? String(style.opacity) : "1");
    const pose = living.letters[i], moved = pose ? poseCss(pose) : "";
    // Entry and promotion must not resize the next letter. A miss replaces its idle motion.
    if (i === fx.typed && !fx.preview) {
      const offset = wrong ? fx.letterOffset(i, now, reduced) : 0;
      living.paintTransform(glyph, i, offset === 0 ? moved || "scale(1)" :
        `translateX(${Math.max(-1, Math.min(1, offset / 4)) * LIVING.nextEm - block.x}em) translateY(${-block.y}em)`);
    } else living.paintTransform(glyph, i, moved === "" ? style.transform : style.transform === "scale(1)" ? moved : moved + " " + style.transform);
    if (pose) setStyle(glyph, "filter", lightCss(pose));
    if (hit) {
      hit.shown = !outgoing;
      // Classes and pose are final for this frame, so the hit lands exactly on the letter that stays.
      if (!hit.placed) { hit.placed = true; placeHit(hit, nodes, glyph, i); }
    }
  });
  drawTypingFx(nodes.sprites, fx.sprites, nodes.word, nodes.letters, now, reduced);
  if (nodes.idleNodes) drawTypingIdle(nodes.idleNodes, nodes.idle, clock, nodes.word, nodes.letters, fx.typed, reduced, effects, wordStyle!=="classic" && !!WORD_STYLE_RECIPES[wordStyle].caret);
  setStyle(nodes.word, "opacity", "");
  nodes.motes.forEach(mote => {
    setStyle(mote, "opacity", "0");
    setStyle(mote, "transform", "none");
  });
}

function setStyle(node: HTMLElement, name: string, value: string): void {
  if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
}

function drawCell(doc: Document, nodes: CellNodes, view: WordCellView, now: number, reduced: boolean, signals: readonly WordSignal[], flight: ReturnType<typeof createWordFlight>, clock: TypingHintClock, effects: TypingFxSetting, wordStyle: WordStyleSetting, letterTattoo: LetterTattooSetting, seat: number, text: TextMotion, urgent = false): void {
  nodes.root.dataset.wordKey = view.key;
  const struck = isStrike(text.letterEffect) ? text.letterEffect : null;
  nodes.fx.setEffects(effects, struck !== null);
  nodes.word.dataset.wordStyle = wordStyle;
  nodes.word.dataset.letterTattoo = letterTattoo;
  const captureTo = (word: string, typed: number, generation: number, complete = false): void => {
    if (nodes.captureText !== word) { nodes.captureText = word; nodes.captured = 0; }
    for (let i = nodes.captured; i < Math.min(typed, word.length); i += 1) {
      const glyph = nodes.letters[i];
      if (struck) {
        // Hold the place now: by the time letters are drawn the slot may already show its next word.
        const hit = text.strikes.pool.trigger(view.key, generation, i, word[i]!, struck, i === word.length - 1, now, effects === "soft", reduced || text.highContrast || effects === "off");
        if (glyph) placeHit(hit, nodes, glyph, i);
        if (effects !== "off") text.onLetterDeparture?.(struck);
        continue;
      }
      flight.capture({ seat, key: view.key, generation, actionId: ++nodes.letterAction,
        letterIndex: i, text: word[i]!, complete:complete && i===word.length-1, direction: "attack" }, nodes.word, glyph ? [glyph] : [], now, reduced);
      if (glyph) setStyle(glyph, "visibility", "hidden");
    }
    nodes.captured = typed;
  };
  // Consume in order before changing text. The last key arrives as word-complete, even for held/Ultimate words.
  for (const signal of signals) if (signal.key === view.key) {
    if (signal.kind === "assigned") {
      nodes.generation = signal.generation; nodes.captured = 0; nodes.captureText = "";
    } else if (signal.kind === "back") {
      nodes.captured = signal.typed; flight.cancel(view.key, signal.generation, signal.typed);
      text.strikes.pool.cancel(view.key, signal.generation, signal.typed);
    } else if (signal.kind === "correct") {
      const word=signal.text ?? (nodes.fx.text || view.text);
      captureTo(word, signal.typed, signal.generation, signal.typed===word.length);
    } else if (signal.kind === "finish" && signal.action !== nodes.lastAction) {
      nodes.lastAction = signal.action;
      // Compatibility for a finish without a progress signal: only its last letter, never the word again.
      if (nodes.captureText !== signal.text) { nodes.captureText = signal.text; nodes.captured = Math.max(0, signal.text.length - 1); }
      captureTo(signal.text, signal.text.length, signal.generation, true);
      nodes.departed = { text: signal.text, generation: signal.generation };
      setStyle(nodes.wordFloat, "visibility", "hidden");
    }
  }
  if (view.text && view.state === "typing" && view.typed > nodes.captured) captureTo(view.text, view.typed, nodes.generation);
  if (view.typed < nodes.captured && nodes.captureText === view.text && view.state === "typing") {
    nodes.captured = view.typed; flight.cancel(view.key, nodes.generation, view.typed);
    text.strikes.pool.cancel(view.key, nodes.generation, view.typed);
  }
  const departed = nodes.departed;
  const outgoing = departed?.generation === nodes.generation && departed.text === view.text;
  nodes.fx.show(view.text, String(nodes.generation), view.state === "held" || view.state === "ultimate-ready" ? view.text.length : view.typed, view.state === "typing", view.preview || view.state === "cooldown", now, !!departed && !outgoing);
  if (!outgoing && view.text) nodes.departed = undefined;
  const waiting = !!view.text && !view.preview && (view.state === "ready" || view.state === "typing");
  nodes.idle.sync(nodes.generation + ":" + view.text, view.typed, waiting, clock);
  if (view.state === "typing") text.typing = view.key;
  for (const signal of signals) if (signal.key === view.key && signal.generation === nodes.generation) {
    if (signal.kind === "wrong") nodes.fx.wrong(now, signal.typed, signal.letter);
    else if (signal.kind === "correct") nodes.fx.correct(signal.typed, now);
    if (signal.kind === "wrong" || signal.kind === "correct") { nodes.idle.press(clock); text.bar.key = clock.now; }
    if (signal.kind === "wrong") nodes.living.wrong(clock.now);
  }
  const frame = text.frame;
  frame.urgent = urgent;
  frame.kind = text.livingText; frame.effects = effects; frame.reduced = reduced; frame.key = view.key;
  frame.text = nodes.fx.text; frame.typed = nodes.fx.typed; frame.active = waiting; frame.clock = clock.now; frame.now = now;
  drawWord(doc, nodes, now, reduced, clock, effects, wordStyle, letterTattoo, text, outgoing, flight);
  flight.protect(view.key, nodes.generation, nodes.fx.text, nodes.fx.typed, nodes.letters[nodes.fx.typed]);
  setStyle(nodes.wordFloat, "visibility", outgoing ? "hidden" : "visible");
  const key = [view.label, view.state, view.preview, view.fresh, view.note, view.meaning, Math.round(view.cool * 40)].join("|");
  if (key === nodes.key) return;
  nodes.key = key;
  if (nodes.name.textContent !== view.label) nodes.name.textContent = view.label;
  const status = view.state === "cooldown" ? view.note.replace(/^Cooldown /, "Ready in ") : view.note;
  if (nodes.note.textContent !== status) nodes.note.textContent = status;
  nodes.root.classList.toggle("is-cooling", view.note.startsWith("Cooldown "));
  nodes.root.classList.toggle("has-energy", view.note === "Full energy");
  nodes.note.setAttribute("aria-label", status);
  nodes.root.classList.toggle("has-meaning", !!view.meaning && view.note === view.meaning);
  nodes.root.classList.toggle("is-typing", view.state === "typing");
  nodes.root.classList.toggle("is-held", view.state === "held");
  nodes.root.classList.toggle("is-ultimate-ready", view.state === "ultimate-ready");
  nodes.root.classList.toggle("is-preview", view.preview);
  nodes.root.dataset.state = view.state;
  nodes.badge.hidden = !view.fresh;
  // The ring sits over the icon. Energy already has a numeric gauge in the note.
  nodes.ring.hidden = view.cool <= 0 || (view.skill !== undefined && skillById(view.skill)?.role === "energy");
  nodes.remaining.style.setProperty("clip-path", cooldownClip(view.cool));
}

function drawItem(nodes: CellNodes, view: ItemCellView, hotkey: string): void {
  const key = [hotkey, view.label, view.count, view.empty, Math.round(view.cool * 40)].join("|");
  if (key === nodes.key) return;
  nodes.key = key;
  const labelKey = hotkey + "|" + view.label;
  if (nodes.itemLabelKey !== labelKey) {
    nodes.itemLabelKey = labelKey;
    const keyCap = nodes.root.ownerDocument.createElement("span");
    keyCap.className = "ic-bq__key";
    keyCap.textContent = hotkey;
    nodes.name.replaceChildren(keyCap, nodes.root.ownerDocument.createTextNode(" " + (view.label === "" ? "Empty" : view.label)));
    nodes.root.setAttribute("aria-label", hotkey + " " + (view.label || "Empty item slot"));
  }
  setStyle(nodes.root, "--item-art", view.item ? 'url("' + itemIcon(view.item, 64) + '")' : "none");
  const count = view.empty ? "" : "×" + view.count;
  if (nodes.word.textContent !== count) nodes.word.textContent = count;
  nodes.root.classList.toggle("is-empty", view.empty);
  nodes.ring.hidden = view.cool <= 0;
  nodes.remaining.style.setProperty("clip-path", cooldownClip(view.cool));
}

export interface BanQuyetPresenter extends Presenter {
  readonly soulReady?: Promise<void>;
  releaseSouls?(): void;
  restoreSouls?(): Promise<void> | undefined;
  attempt?(slot: number): void;
  /** The last view drawn (scenarios, tests). */
  readonly view: BanQuyetView | null;
}

/** The bar for this machine's `seat` in `host` (#ic-quyet). */
/** True while one of this seat's Crescent Barrage sweeps flies sideways or toward the camera (screen down), plus a short tail. */
const SWEEP_TAIL_TICKS = 30;
function crescentSweepThrough(world: World, seat: number): boolean {
  const effect = skillById("nguyet-nhan-lien-hoan").def.effect;
  if (effect.kind !== "crescent-barrage") return false;
  for (const cast of world.skills.crescents ?? []) {
    if (cast.seat !== seat) continue;
    for (const blade of cast.blades) {
      const end = blade.launchTick + (blade.heavy ? effect.heavyFlightTicks : effect.flightTicks) + SWEEP_TAIL_TICKS;
      if (world.tick >= blade.launchTick && world.tick <= end && blade.dirZ1e6 > -200_000) return true;
    }
  }
  return false;
}

export function createBanQuyet(host: HTMLElement, seat: number, options: { readonly testSkill?: "nhu-lai"; readonly soul?: SoulOptions; readonly initialLoadout?: World["seats"][number]["loadout"]; readonly keymap?: () => Readonly<Record<string, string>>; readonly gloss?: GlossOf; readonly learnMeaning?: () => boolean; readonly onWordLayout?: (layout: import("../view/damage-numbers").WordLayout | null) => void; readonly keepouts?: (world: World) => readonly Rect[]; readonly hintsPaused?: () => boolean; readonly typingFx?: () => TypingFxSetting; readonly wordStyle?: () => WordStyleSetting; readonly letterTattoo?: () => LetterTattooSetting; readonly letterEffect?: () => LetterEffectSetting; readonly livingText?: () => LivingTextSetting; readonly onLetterDeparture?: (effect: LetterEffectSetting) => void } = {}): BanQuyetPresenter {
  const doc = host.ownerDocument;
  installStyle(doc);
  installWordStyles(doc);
  if (options.soul) return createSoulBar(host, seat, options.soul, options);
  void loadWordFace(doc, options.wordStyle?.() ?? "classic");
  const root = doc.createElement("div");
  root.className = "ic-bq is-dim";
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "Skill words");
  const wordsRow = doc.createElement("div");
  wordsRow.className = "ic-bq__words";
  const extrasRow = doc.createElement("div");
  extrasRow.className = "ic-bq__extras";
  const itemsRow = doc.createElement("div");
  itemsRow.className = "ic-bq__items";
  root.append(wordsRow, extrasRow, itemsRow);
  host.append(root);
  let flightWorld: World;
  const { keepouts } = options;
  const flight = createWordFlight(host, () => options.typingFx?.() ?? "full", () => options.letterEffect?.() ?? "fly-up", () => options.wordStyle?.() ?? "classic", options.onLetterDeparture, () => options.letterTattoo?.() ?? "none");
  const strikes = createLetterStrikes(host, root);
  strikes.prepare(options.letterEffect?.() ?? "fly-up");

  const slots = [1, 2, 3, 4, 5] as const;
  const icons = slots.map(() => {
    const icon = doc.createElement("span");
    icon.className = "ic-bq__slot-icon";
    icon.setAttribute("aria-hidden", "true");
    return icon;
  });
  const slotCells = icons.map((icon, i) => makeCell(doc, "", icon, i));
  function showSkill(slot: SlotId, skill: AnySkillEntry): void {
    const icon = icons[slot - 1]!;
    if (icon.dataset.skill === skill.id) return;
    icon.dataset.skill = skill.id;
    setStyle(icon, "background-image", 'url("' + skillAuraStyle(skill).icon + '")');
  }
  slots.forEach(slot => showSkill(slot, skillIn(options.initialLoadout ?? {}, slot)));
  slotCells.forEach(({ root }, k) => { root.dataset.slot = String(k + 1); });
  const cooling = new Set<number>();
  const lastPulse = new Map<number, number>();
  let pulseWorld: World | undefined;
  function readyPulse(world: World, live: boolean, now: number, reduced: boolean): void {
    if (world !== pulseWorld || !live) {
      cooling.clear();
      lastPulse.clear();
      pulseWorld = world;
    }
    if (!live) return;
    for (const slot of [1, 2, 3, 4, 5] as const) {
      if (isEnergySlot(world, seat, slot)) continue;
      const entry = slotEntry(world, seat, slot);
      if (!entry) cooling.delete(slot);
      else if (entry.state === "cooldown") cooling.add(slot);
      else if (entry.state === "ready" && cooling.delete(slot) && now - (lastPulse.get(slot) ?? -Infinity) >= 1000) {
        const corona = doc.createElement("i");
        if (!corona.animate) continue;
        lastPulse.set(slot, now);
        corona.className = "ic-bq__ready";
        slotCells[slot - 1]!.root.append(corona);
        const token = (name: string) => doc.defaultView?.getComputedStyle(corona).getPropertyValue?.(name).trim();
        const duration = parseFloat(token(reduced ? "--th-t-fade" : "--th-t-slow") ?? "") || (reduced ? 120 : 320);
        const animation = corona.animate([
          { opacity:0, easing:token("--th-ease-in") || "ease-out", ...(reduced ? {} : { transform:"scale(1)" }) },
          { opacity:reduced ? .6 : .85, easing:token("--th-ease-out") || "ease-in", ...(reduced ? {} : { transform:"scale(1.08)" }) },
          { opacity:0, ...(reduced ? {} : { transform:"scale(1)" }) },
        ], { duration });
        animation.onfinish = animation.oncancel = () => corona.remove();
      }
    }
  }
  wordsRow.append(...slotCells.map((cell) => cell.root));
  const extraCells = new Map<string, CellNodes>();
  let map = options.keymap?.() ?? {};
  let caps = barKeys(map);
  const itemCells = [1, 2, 3].map(() => makeCell(doc, " ic-bq__item"));
  if (import.meta.env.DEV && options.testSkill) {
    const entry = skillById(options.testSkill), test = makeCell(doc, " ic-bq__item");
    test.root.dataset.slot = "6";
    test.root.setAttribute("aria-label", entry.shortName);
    const cap = doc.createElement("span");
    cap.className = "ic-bq__key";
    cap.textContent = "6";
    test.name.replaceChildren(cap);
    test.ring.hidden = true;
    setStyle(test.root, "--item-art", 'url("' + skillAuraStyle(entry).icon + '")');
    itemsRow.append(test.root);
  }
  itemsRow.append(...itemCells.map((cell) => cell.root));
  let live: boolean | null = null;
  let seeingThrough = false;
  let last: BanQuyetView | null = null;
  let extrasKey = "";
  let layoutKey = "";
  // Unlike the mobile wings the standard bar stays fixed until a reflow.
  // Seal and Cleanse are absolutely positioned above it, outside its rect.
  const standard = { slots: [] as Rect[], extras: [] as Rect[], pouch: [] };
  function measureWords(node: HTMLElement, boxes: Rect[]) {
    const box = node.getBoundingClientRect();
    boxes.length = 0;
    if (box.width && box.height) boxes.push({x:box.left, y:box.top, w:box.width, h:box.height});
  }
  const eventFx = new WordFxEvents(seat);
  const hintClock = new TypingHintClock();
  const measure = doc.createElement("canvas").getContext("2d");
  const text: TextMotion = { letterEffect: "fly-up", livingText: "breath", highContrast: false, strikes, bar: createLivingBar(), measure, onLetterDeparture: options.onLetterDeparture, fonts: 0, typing: "",
    frame: { kind: "breath", effects: "full", reduced: false, key: "", text: "", typed: 0, active: false, clock: 0, now: 0 } };
  let begun = false;
  let pending: WordSignal[] = [];
  let wings: ReturnType<typeof createHudWings> | null = null;
  let pouch: ReturnType<typeof createTalismanPouch> | null = null;
  let pouchCells: CellNodes[] = [];
  let wingEvents: SimEvent[] = [];
  const cellsByKey = new Map(slotCells.map((cell, i) => ["slot-" + (i + 1), cell]));
  // The active gloss sits above the bar, directly in the departing letters' path.
  function flightKeepouts(): readonly Rect[] {
    const zones = keepouts?.(flightWorld) ?? [];
    const cell = cellsByKey.get(text.typing);
    if (!cell?.root.classList.contains("has-meaning")) return zones;
    const box = cell.note.getBoundingClientRect();
    if (!box.width || !box.height) return zones;
    return [...zones, { x: box.left, y: box.top, w: box.width, h: box.height }];
  }
  void doc.fonts?.ready.then(() => { layoutKey = ""; text.fonts += 1; });

  return {
    get view() {
      return last;
    },
    onEvents(events: readonly SimEvent[], world: World): void {
      pending.push(...eventFx.read(events, world));
      if (world.header.skillMode === "talisman" && !!world.talismans) {
        wingEvents.push(...events);
      }
    },
    frame(world: World, info: FrameInfo): void {
      const talismanMode = world.header.skillMode === "talisman" && !!world.talismans;
      const current = options.keymap?.() ?? map;
      if (current !== map) {
        map = current;
        caps = barKeys(map);
      }
      const baseView = banQuyetView(world, seat, options.gloss, options.learnMeaning?.(), doc.documentElement.dataset.keyHints === "off" ? "" : caps.ultimate);
      const view = talismanMode ? { ...baseView, slots: baseView.slots.map((cell, i) =>
        world.talismans?.slotState[seat]?.[i + 1]?.unlocked ? cell : { ...cell, text: "", typed: 0, note: "" }) } : baseView;
      if (talismanMode && !wings) {
        wings = createHudWings(root, slotCells.map(cell => cell.root));
        pouchCells = Array.from({ length: 4 }, (_, i) => makeCell(doc, "", undefined, i));
        pouch = createTalismanPouch(root, pouchCells.map(cell => cell.root));
      }
      const now = info.now;
      hintClock.frame(now, !!options.hintsPaused?.() || doc.hidden);
      for (const signal of pending) if (signal.kind === "correct") hintClock.recordKey();
      const reduced = motionReduced(doc.documentElement);
      const effects = options.typingFx?.() ?? "full";
      const wordStyle = options.wordStyle?.() ?? "classic";
      void loadWordFace(doc, wordStyle);
      const letterTattoo = options.letterTattoo?.() ?? "none";
      const letterEffect = options.letterEffect?.() ?? "fly-up";
      if (letterEffect !== text.letterEffect) strikes.prepare(letterEffect);
      text.letterEffect = letterEffect;
      text.highContrast = doc.documentElement.dataset.wordContrast === "high";
      text.livingText = text.highContrast ? "still" : options.livingText?.() ?? "breath";
      if (!begun) { begun = true; text.bar.start = hintClock.now; }
      text.typing = "";
      strikes.begin(now, effects, reduced || text.highContrast);
      readyPulse(world, !talismanMode && view.live, now, reduced);
      last = view;
      const seeThrough = crescentSweepThrough(world, seat);
      if (seeThrough !== seeingThrough) {
        seeingThrough = seeThrough;
        root.classList.toggle("is-see-through", seeThrough);
      }
      if (view.live !== live) {
        live = view.live;
        root.classList.toggle("is-dim", !view.live);
        root.dataset.live = String(view.live);
      }
      // Keep disappearing Seal/Cleanse cells until their final glyph has faded.
      const extras = view.extras.map((cell, i) => cell.key === "cleanse" ? cell : { ...cell, key: "seal-" + world.words.seats[seat]!.seals[i] });
      const outgoingKeys = new Set([...extraCells].filter(([key]) => flight.has(key, now, reduced)).map(([key]) => key));
      for (const signal of pending) if (signal.kind === "finish" && !signal.key.startsWith("slot-")) outgoingKeys.add(signal.key);
      for (const key of outgoingKeys) if (!extras.some(view => view.key === key)) {
        extras.push({ key, label: key === "cleanse" ? "Cleanse" : "Seal", text: "", typed: 0, errors: 0, state: "empty", preview: false, cool: 0, fresh: false, note: "" });
      }
      // Preserve the physical order when a completed Seal leaves the world's list.
      const previousKeys = [...extraCells.keys()];
      extras.sort((a, b) => {
        const rank = (key: string): number => previousKeys.includes(key) ? previousKeys.indexOf(key) : previousKeys.length;
        return rank(a.key) - rank(b.key);
      });
      const nextKeys = extras.map((cell) => cell.key).join(",");
      if (nextKeys !== extrasKey) {
        extrasKey = nextKeys;
        for (const key of [...extraCells.keys()]) if (!extras.some((cell) => cell.key === key)) {
          extraCells.get(key)!.root.remove();
          extraCells.delete(key);
          cellsByKey.delete(key);
        }
        for (const cell of extras) {
          if (extraCells.has(cell.key)) continue;
          const nodes = makeCell(doc, cell.key === "cleanse" ? " is-cleanse" : " is-seal", undefined, extraCells.size % 5);
          extraCells.set(cell.key, nodes);
          cellsByKey.set(cell.key, nodes);
        }
        extrasRow.replaceChildren(...extras.map((cell) => extraCells.get(cell.key)!.root));
      }
      // Resolve the lock before sampling the first cell, even if the last cell owns it.
      const items = talismanMode && wings && pouch ? pouchView(world, seat) : undefined;
      if (isLively(text.livingText)) {
        text.bar.typing = "";
        for (const cell of view.slots) if (cell.state === "typing") text.bar.typing = cell.key;
        for (const cell of extras) if (cell.state === "typing") text.bar.typing = cell.key;
        if (items) for (const item of items)
          if (!item.dim && world.words.live[item.wordIndex]?.state === "typing") text.bar.typing = "pouch-" + item.uid;
      }
      const low = info.local?.hp > 0 && info.local.hp * 4 < info.local.hpMax;
      view.slots.forEach((cell, k) => {
        const slot = (k + 1) as SlotId;
        const skill = skillAt(world, seat, slot);
        if (!talismanMode) showSkill(slot, skill);
        const urgent = low && (skill.role === "guard" || skill.id === "chuong-ho-the");
        drawCell(doc, slotCells[k]!, cell, now, reduced, pending, flight, hintClock, effects, wordStyle, letterTattoo, seat, text, urgent);
      });
      for (const cell of extras) drawCell(doc, extraCells.get(cell.key)!, cell, now, reduced, pending, flight, hintClock, effects, wordStyle, letterTattoo, seat, text);
      if (items && wings && pouch) {
        const width = doc.defaultView?.innerWidth ?? 1280, height = doc.defaultView?.innerHeight ?? 720;
        pouchCells.forEach((cell, i) => {
          const item = items[i];
          cell.generation = item?.uid ?? -1;
          const model = cellOf(world, seat, item ? world.words.live[item.wordIndex] ?? null : null,
            item ? "pouch-" + item.uid : "pouch-empty-" + i, item ? TALISMANS[item.talisman].name : "", view.live, options.gloss, options.learnMeaning?.());
          const previousKey = cell.root.dataset.wordKey;
          if (previousKey && previousKey !== model.key && pending.some(signal => signal.key === previousKey)) {
            drawCell(doc, cell, {key:previousKey,label:"",text:"",typed:0,errors:0,state:"empty",preview:false,cool:0,fresh:false,note:""}, now, reduced, pending, flight, hintClock, effects, wordStyle, letterTattoo, seat, text);
          }
          drawCell(doc, cell, { ...model, cool: 0, preview: !!item?.dim, state: item?.dim ? "dim" : model.state }, now, reduced, pending, flight, hintClock, effects, wordStyle, letterTattoo, seat, text);
        });
        wings.onEvents(wingEvents, world, seat);
        const layout = wings.frame(world, seat, width, height, now, reduced, view.slots.map(cell => cell.cool), options.keepouts?.(world)[0], extras.length);
        options.onWordLayout?.(layout);
        extras.forEach((cell, i) => {
          const node = extraCells.get(cell.key)!.root;
          place(node, layout.extras[i]!);
          node.style.setProperty("bottom", "auto");
          node.style.setProperty("--icon-size", "0px");
        });
        pouch.frame(world, seat, width, height, reduced, now, options.keepouts?.(world)[0]);
      }
      wingEvents = [];
      text.bar.typing = text.typing;
      strikes.paint(now);
      flightWorld = world;
      flight.paint(now, reduced, flightKeepouts);
      eventFx.remember(world, view);
      pending = [];
      view.items.forEach((cell, k) => drawItem(itemCells[k]!, cell, caps.items[k]!));
      if (talismanMode) return;
      const nextLayout = [doc.defaultView?.innerWidth, doc.defaultView?.innerHeight, doc.documentElement.style.getPropertyValue("--ic-text-scale"), nextKeys, wordStyle, wordInkCache.epoch, letterTattoo, view.slots.map(cell => cell.text).join(), extras.map(cell => cell.text).join()].join("|");
      if (nextLayout !== layoutKey) {
        layoutKey = nextLayout;
        const scale = Number(doc.documentElement.style.getPropertyValue("--ic-text-scale")) || 1;
        const stacked = root.clientWidth < 1530 || scale >= 1.5;
        root.classList.toggle("is-stacked", stacked);
        // Equal tracks stay put on replacement. Fit each word independently, including custom fonts.
        const cells = [...slotCells, ...extraCells.values()];
        for (const cell of cells) cell.word.style.fontSize = "";
        if (measure) {
          const fitted = cells.map(cell => {
            const style = doc.defaultView!.getComputedStyle(cell.word);
            const size = parseFloat(style.fontSize);
            measure.font = style.fontWeight + " " + size + "px " + style.fontFamily;
            const chars = Array.from(cell.fx.text);
            const width = chars.reduce((sum, c) => sum + measure.measureText(c).width, 0)
              + chars.length * ((parseFloat(style.letterSpacing) || 0) + size * .04);
            const available = cell.root.clientWidth - (stacked || !cell.root.dataset.slot ? 40 : 102 + Math.min(48, Math.max(26, root.clientWidth * .026)));
            const normal = Math.max(28, size);
            const fit = Math.floor(size * available / Math.max(1, width));
            return Math.max(14, Math.min(normal, fit));
          });
          cells.forEach((cell, i) => { cell.word.style.fontSize = fitted[i] + "px"; });
        }
        if (options.onWordLayout) {
          measureWords(root, standard.slots);
          measureWords(extrasRow, standard.extras);
        }
      }
      options.onWordLayout?.(standard);
    },
    dispose(): void {
      options.onWordLayout?.(null);
      flight.dispose();
      strikes.dispose();
      root.remove();
    },
  };
}
