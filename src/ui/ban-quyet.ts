import { FROST_LANCE } from "../content/data/frost-lance";
/**
 * Bàn Quyết (canon §6, §21.1, §24): the DOM bar in #ic-quyet, outside the
 * canvas: 5 slots + the Ấn and Tẩy places + 3 đan phù cells (counts and
 * cooldown only, no word); words 28–32 px (Be Vietnam Pro 700, × text
 * scale), the next locked letter underlined, correct letters in gold, a
 * cooldown ring, the next word dim at 50 % while a slot cools down, the skill
 * name apart from the word, the `held` state ("chờ đích"), an element rim
 * (lit when the target is countered; M0a beasts have no element); the whole
 * bar dims when it is not live. Ticket 400 adds presentation-only letter
 * lifecycles; ticket 406 gives departing glyphs a protected canvas overlay.
 * The view model (`banQuyetView`) is pure and tested in node.
 * Owner: Lane 3.
 */
import type { FrameInfo, Presenter } from "../app/contracts";
import { CONSUMABLES, SIM, SLOT3_DASH_COOLDOWN_MS, SLOTS } from "../content/rules";
import type { GlossOf } from "../app/learning";
import type { ConsumableId, LiveWord, SimEvent, SlotId, World } from "../content/types";
import { isBanQuyetLive, shownWord, slotEntry } from "../sim/words";
import { WordFx, WORD_FX } from "./word-fx";
import { keyFor } from "./menu";
import { keyCap, motionReduced } from "./skin";
import { installWordStyles, drawWordInk, wordInkCache, WORD_STYLE_RECIPES } from "./word-style";
import type { WordStyleSetting, LetterEffectSetting, LetterTattooSetting, TypingFxSetting } from "../app/storage";
import { WORD_FX_CSS } from "./styles/word-fx-css";
import { WordFxEvents, type WordSignal } from "./word-fx-events";
import { createWordFlight } from "./word-flight";
import type { Rect } from "./screen-zones";
import { kiemSkill } from "../content/data/school-kiem";
import { rankMark, PETALS } from "./theme/rank";
import { SlotAura, slotAuraStyle, type SlotEffect } from "./slot-aura";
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
  /** The dim 50 % next word (not a live word: no first letter, canon §6.2). */
  readonly preview: boolean;
  /** Ring: share of the cooldown still to run, 0–1 (ô 5: Chân Nguyên still missing). */
  readonly cool: number;
  /** A new word's first meeting (badge "MỚI"). */
  readonly fresh: boolean;
  /** Small line under the word: "Chờ đích" (held), "Đang chờ chỗ" (over the cap), ô 5's Chân Nguyên. */
  readonly note: string;
  /** Equipped skill art; absent for Seal/Cleanse cells. */
  readonly effect?: SlotEffect;
}

export interface ItemCellView {
  /** "item-1" … "item-3" (keys 1/2/3). */
  readonly key: string;
  readonly label: string;
  readonly count: number;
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

export function slotLabel(world: World, seat: number, slot: SlotId): string {
  if (slot === 4 && world.seats[seat]?.loadout.slot4 === "frost-lance") return FROST_LANCE.name;
  if (slot === 4 && world.seats[seat]?.loadout.slot4 === "nguyet-nhan-lien-hoan") return "Crescent Barrage";
  return slot === 3 && world.seats[seat]?.loadout.guard === "dash" ? "Dash" : SLOT_NAMES[slot];
}

function cooldownTicks(world: World, seat: number, slot: SlotId): number {
  const ms = slot === 4 ? kiemSkill(4, "ward", world.seats[seat]?.loadout.slot4).cooldownMs : slot === 3 && world.seats[seat]?.loadout.guard === "dash" ? SLOT3_DASH_COOLDOWN_MS : SLOTS[slot].cooldownMs;
  return Math.max(1, ticksOf(ms));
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
  const ultimate = entry.kind === "slot" && entry.slot === 5;
  const chanPm = world.seats[seat]?.chanNguyenPm ?? 0;
  let cool = 0;
  if (ultimate) cool = 1 - clamp01(chanPm / 100_000);
  else if (entry.kind === "slot" && entry.state === "cooldown" && entry.until > world.tick) cool = clamp01((entry.until - world.tick) / cooldownTicks(world, seat, entry.slot!));
  const prepared = ultimate && !!world.casts.prepared?.[seat];
  const state: CellState = prepared ? "ultimate-ready" : !live ? (entry.state === "held" ? "held" : "dim") : entry.state;
  const meaning = (learnMeaning || (entry.state === "typing" && entry.hint)) ? gloss?.(entry.wordId)?.vi ?? "" : "";
  const note = learnMeaning && isLive && meaning ? meaning : prepared ? "Ultimate ready" + (ultimateKey ? " · " + ultimateKey : "") : state === "held" ? "Waiting for target" : state === "waiting" ? "Waiting for slot" : meaning || (ultimate && !isLive ? "Energy " + Math.floor(chanPm / 1000) + "/100" : "");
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
  };
}

/** What the bar shows for `seat` now (pure: reads the world, writes nothing). */
export function banQuyetView(world: World, seat: number, gloss?: GlossOf, learnMeaning = false, ultimateKey = defaultKeys.ultimate): BanQuyetView {
  const live = isBanQuyetLive(world, seat) && world.words.awake?.[seat] !== false;
  const slots = ([1, 2, 3, 4, 5] as const).map((slot) => ({
    ...cellOf(world, seat, slotEntry(world, seat, slot), "slot-" + slot, slotLabel(world, seat, slot), live, gloss, learnMeaning, ultimateKey),
    effect: kiemSkill(slot, world.seats[seat]?.loadout.guard, world.seats[seat]?.loadout.slot4).effect.kind,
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
      label: item === null ? "" : ITEM_NAMES[item],
      count: held?.count ?? 0,
      cool: item === null ? 0 : coolLeft,
      empty: item === null || (held?.count ?? 0) <= 0,
    };
  });
  return { live, slots, extras, items, chanNguyen: Math.floor((world.seats[seat]?.chanNguyenPm ?? 0) / 1000) };
}

/** A cell's text split for drawing: typed letters, the first letter still to type (underlined while nothing is typed), the rest. */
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
  display: grid; grid-template-columns: repeat(var(--ic-word-count, 5), minmax(0, 1fr)) 90px; align-items: stretch; gap: 4px; box-sizing: border-box;
  min-height: calc(78px + 54px * var(--ui, 1)); padding: 4px;
  background: color-mix(in srgb, var(--lacquer) 90%, transparent); border: 1.5px solid color-mix(in srgb, var(--paper-ivory) 18%, transparent); border-radius: calc(12px * var(--ui, 1));
  color: var(--paper-ivory); font-family: "Be Vietnam Pro", "Segoe UI", system-ui, sans-serif;
  transform: none; animation: none; filter: none; pointer-events: auto;
}
.ic-bq.is-dim .ic-bq__cell:not(.ic-bq__item) { opacity: 0.42; }
/* Crescent Barrage w1 (16/12/2026): a sweep heading sideways or down the screen shows through the bar's lacquer;
   words, letters and cells keep their own opacity. */
.ic-bq { transition: background-color .25s ease, border-color .25s ease; }
.ic-bq.is-see-through { background: color-mix(in srgb, var(--lacquer) 38%, transparent); border-color: color-mix(in srgb, var(--paper-ivory) 8%, transparent); }
.ic-bq__words, .ic-bq__extras { display: contents; }
.ic-bq__items { display: flex; gap: 2px; min-width: 0; }
.ic-bq__extras:empty { display: none; }
.ic-bq__items { padding-left: 2px; border-left: 1px solid color-mix(in srgb, var(--paper-ivory) 16%, transparent); }
.ic-bq__cell {
  position: relative; min-width: 0; padding: 3px 2px;
  display: grid; justify-items: center; align-content: center; gap: 2px; box-sizing: border-box;
  border: 1.5px solid color-mix(in srgb, var(--paper-ivory) 22%, transparent); border-radius: calc(9px * var(--ui, 1)); background: color-mix(in srgb, var(--paper-ivory) 4%, transparent);
}
.ic-bq__cell.is-seal { border-color: color-mix(in srgb, var(--amber-hint) 70%, transparent); }
.ic-bq__cell.is-cleanse { border-color: color-mix(in srgb, var(--amber-hint) 95%, transparent); }
.ic-bq__cell.is-counter { box-shadow: 0 0 0 2px color-mix(in srgb, var(--jade-celadon) 75%, transparent) inset; }
.ic-bq__cell.is-typing { border-color: var(--jade-celadon); }
.ic-bq__name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; font-size: max(11px, calc(12px * var(--ui, 1))); font-weight: 700; letter-spacing: 0.03em; color: color-mix(in srgb, var(--paper-ivory) 82%, transparent); white-space: nowrap; }
.ic-bq__word {
  /* canon §24: 28–32 px at any screen size, × the text-scale setting (100 / 125 / 150 %). */
  font-size: calc(clamp(28px, 30px * var(--ui, 1), 32px) * var(--ic-text-scale, 1)); font-weight: 700; line-height: 1.1; letter-spacing: 0.02em;
  min-height: 1.1em; white-space: nowrap;
}
.ic-bq__word .done { color: var(--gold-imperial); }
.ic-bq__word .first { text-decoration: underline; text-decoration-color: currentColor; text-decoration-thickness: 1px; text-underline-offset: 4px; }
.ic-bq__cell.is-preview .ic-bq__word { opacity: 0.5; }
.ic-bq__cell.is-preview .ic-bq__word .first { text-decoration: none; }
.ic-bq__cell.is-held .ic-bq__word { opacity: 0.6; }
.ic-bq__note { max-width: 100%; overflow: hidden; text-overflow: ellipsis; line-height: 1.2; font-size: max(12px, calc(12px * var(--ui, 1) * var(--ic-text-scale, 1))); color: color-mix(in srgb, var(--paper-ivory) 82%, transparent); min-height: 1.2em; white-space: nowrap; }
.ic-bq__note:empty { visibility: hidden; }
.ic-bq__badge { position: absolute; right: 3px; top: 3px; font-size: 12px; font-weight: 800; padding: 0 4px; border-radius: 3px; background: var(--jade-celadon); color: var(--lacquer); }
.ic-bq__badge[hidden] { display: none; }
.ic-bq__ring, .ic-bq__ready {
  position:absolute; grid-row:1; align-self:center; justify-self:center; width:calc(56px * var(--ui, 1));
  aspect-ratio:1; pointer-events:none; z-index:1;
}
.ic-bq__item .ic-bq__ring { grid-row:auto; width:min(28px, 40%); right:3px; bottom:3px; }
.ic-bq__ring::before, .ic-bq__ring > i {
  content:""; position:absolute; inset:0;
  background:url("/assets/immortality-cultivation/ui/hud-wings/slot-edge-round.png") center / contain no-repeat;
}
.ic-bq__ring::before { opacity:.3; }
.ic-bq__ready { width:calc(68px * var(--ui, 1)); background:url("/assets/immortality-cultivation/ui/realm/slot-corona.png") center / contain no-repeat; }
.ic-bq__ring[hidden] { display: none; }
.ic-bq__item { flex: 1; min-width: 0; }
.ic-bq__item .ic-bq__name { font-size: 0; }
.ic-bq__item .ic-bq__note { display: none; }
.ic-bq__cell.is-ultimate-ready { border-color: var(--jade-celadon); }
.ic-bq__item .ic-bq__word { font-size: calc(20px * var(--ui, 1)); }
.ic-bq__item.is-empty { opacity: 0.4; }
.ic-bq__key { font-size: clamp(16px, calc(14px * var(--ui, 1) * var(--ic-text-scale, 1)), 17px); font-weight: 800; color: var(--paper-ivory); border: 1px solid color-mix(in srgb, var(--paper-ivory) 50%, transparent); border-radius: 3px; padding: 0 4px; }
`;

function installStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID) !== null) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS + WORD_FX_CSS;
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
  key: string;
  itemLabelKey?: string;
}

function makeCell(doc: Document, extraClass = "", icon?: HTMLCanvasElement): CellNodes {
  const root = doc.createElement("div");
  root.className = "ic-bq__cell" + extraClass;
  const ring = doc.createElement("i");
  ring.className = "ic-bq__ring";
  ring.hidden = true;
  const remaining = doc.createElement("i");
  ring.append(remaining);
  const badge = doc.createElement("span");
  badge.className = "ic-bq__badge";
  badge.textContent = "NEW";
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
  return { root, name, word, wordFloat, note, ring, remaining, badge, key: "", fx: new WordFx(), letters: [], glyphPool, sprites, idleNodes, idle: new WordIdleHints(), motes: [], generation: 0, lastAction: -1, letterAction: 0, captured: 0, captureText: "" };
}

function drawWord(doc: Document, nodes: CellNodes, now: number, reduced: boolean, clock: TypingHintClock, effects: TypingFxSetting, wordStyle: WordStyleSetting, letterTattoo: LetterTattooSetting): void {
  const fx = nodes.fx;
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
  const idleY = nodes.idle.idleY(clock, reduced || effects === "off");
  setStyle(nodes.wordFloat, "transform", idleY === 0 ? "none" : `translateY(${idleY}px)`);
  const warm = nodes.idle.warm(clock);
  const size = parseFloat(doc.defaultView!.getComputedStyle(nodes.word).fontSize);
  nodes.glyphPool.forEach((entry, i) => {
    const { node: glyph, ink } = entry;
    glyph.classList.toggle("is-done", !glyph.hidden && i < fx.typed);
    glyph.classList.toggle("is-lead", i === 0 && fx.typed === 0 && !fx.preview);
    glyph.classList.toggle("is-next", fx.locked && i === fx.typed && !fx.preview);
    const style = fx.letter(i, now, reduced);
    const colour = fx.letterColor(i, now, warm);
    const frameless = nodes.root.parentElement?.parentElement?.classList.contains("ic-hud-wings") ?? false;
    setStyle(glyph, "color", frameless ? hudTextColour(colour) : colour);
    // visibility preserves advance width and the next-letter caret, including on the exact key frame.
    setStyle(glyph, "visibility", !glyph.hidden && i < fx.typed ? "hidden" : "visible");
    const inkKey = `${wordStyle}:${size}:${glyph.dataset.letter}:${letterTattoo}:${i}:${wordInkCache.epoch}`;
    if (entry.inkKey !== inkKey) {
      entry.inkKey = inkKey;
      const painted = !!glyph.dataset.letter && drawWordInk(ink, glyph.dataset.letter, wordStyle, size, "dorm", letterTattoo, i);
      glyph.classList.toggle("has-word-ink", painted); ink.hidden = !painted;
    }
    // Wrong-key feedback stays on the remaining live letter, never on a departure.
    const wrong = fx.error(now) > 0 && i === fx.typed;
    glyph.classList.toggle("is-error", wrong);
    setStyle(ink, "visibility", wrong ? "hidden" : "inherit");
    glyph.classList.toggle("has-word-ink", !ink.hidden && !wrong);
    setStyle(glyph, "opacity", String(style.opacity));
    setStyle(glyph, "transform", style.transform);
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

function drawCell(doc: Document, nodes: CellNodes, view: WordCellView, now: number, reduced: boolean, signals: readonly WordSignal[], flight: ReturnType<typeof createWordFlight>, clock: TypingHintClock, effects: TypingFxSetting, wordStyle: WordStyleSetting, letterTattoo: LetterTattooSetting, seat: number): void {
  nodes.root.dataset.wordKey = view.key;
  nodes.fx.setEffects(effects);
  nodes.word.dataset.wordStyle = wordStyle;
  nodes.word.dataset.letterTattoo = letterTattoo;
  const captureTo = (text: string, typed: number, generation: number, complete = false): void => {
    if (nodes.captureText !== text) { nodes.captureText = text; nodes.captured = 0; }
    for (let i = nodes.captured; i < Math.min(typed, text.length); i += 1) {
      const glyph = nodes.letters[i];
      flight.capture({ seat, key: view.key, generation, actionId: ++nodes.letterAction,
        letterIndex: i, text: text[i]!, complete:complete && i===text.length-1, direction: "attack" }, nodes.word, glyph ? [glyph] : [], now, reduced);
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
    } else if (signal.kind === "correct") {
      const text=signal.text ?? (nodes.fx.text || view.text);
      captureTo(text, signal.typed, signal.generation, signal.typed===text.length);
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
  }
  const departed = nodes.departed;
  const outgoing = departed?.generation === nodes.generation && departed.text === view.text;
  nodes.fx.show(view.text, String(nodes.generation), view.state === "held" || view.state === "ultimate-ready" ? view.text.length : view.typed, view.state === "typing", view.preview || view.state === "cooldown", now, !!departed && !outgoing);
  if (!outgoing && view.text) nodes.departed = undefined;
  nodes.idle.sync(nodes.generation + ":" + view.text, view.typed, !!view.text && !view.preview && (view.state === "ready" || view.state === "typing"), clock);
  for (const signal of signals) if (signal.key === view.key && signal.generation === nodes.generation) {
    if (signal.kind === "wrong") nodes.fx.wrong(now, signal.typed, signal.letter);
    else if (signal.kind === "correct") nodes.fx.correct(signal.typed, now);
    if (signal.kind === "wrong" || signal.kind === "correct") nodes.idle.press(clock);
  }
  drawWord(doc, nodes, now, reduced, clock, effects, wordStyle, letterTattoo);
  setStyle(nodes.wordFloat, "visibility", outgoing ? "hidden" : "visible");
  const key = [view.label, view.state, view.preview, view.fresh, view.note, Math.round(view.cool * 40)].join("|");
  if (key === nodes.key) return;
  nodes.key = key;
  if (nodes.name.textContent !== view.label) nodes.name.textContent = view.label;
  if (nodes.note.textContent !== view.note) nodes.note.textContent = view.note;
  if (nodes.note.title !== view.note) nodes.note.title = view.note;
  nodes.root.classList.toggle("is-typing", view.state === "typing");
  nodes.root.classList.toggle("is-held", view.state === "held");
  nodes.root.classList.toggle("is-ultimate-ready", view.state === "ultimate-ready");
  nodes.root.classList.toggle("is-preview", view.preview);
  nodes.root.dataset.state = view.state;
  nodes.badge.hidden = !view.fresh;
  // A note (ô 5's Chân Nguyên, "chờ đích") says it in words; the ring would sit on it.
  nodes.ring.hidden = view.cool <= 0 || view.note !== "";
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
    nodes.root.title = view.label || "Empty item slot";
  }
  const count = view.empty ? "–" : "×" + view.count;
  if (nodes.word.textContent !== count) nodes.word.textContent = count;
  nodes.root.classList.toggle("is-empty", view.empty);
  nodes.ring.hidden = view.cool <= 0;
  nodes.remaining.style.setProperty("clip-path", cooldownClip(view.cool));
}

export interface BanQuyetPresenter extends Presenter {
  /** The last view drawn (scenarios, tests). */
  readonly view: BanQuyetView | null;
}

/** The bar for this machine's `seat` in `host` (#ic-quyet). */
/** True while one of this seat's Crescent Barrage sweeps flies sideways or toward the camera (screen down), plus a short tail. */
const SWEEP_TAIL_TICKS = 30;
function crescentSweepThrough(world: World, seat: number): boolean {
  const effect = kiemSkill(4, "ward", "nguyet-nhan-lien-hoan").effect;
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

export function createBanQuyet(host: HTMLElement, seat: number, options: { readonly keymap?: () => Readonly<Record<string, string>>; readonly gloss?: GlossOf; readonly learnMeaning?: () => boolean; readonly keepouts?: (world: World) => readonly Rect[]; readonly hintsPaused?: () => boolean; readonly typingFx?: () => TypingFxSetting; readonly wordStyle?: () => WordStyleSetting; readonly letterTattoo?: () => LetterTattooSetting; readonly letterEffect?: () => LetterEffectSetting; readonly onLetterDeparture?: (effect: LetterEffectSetting) => void } = {}): BanQuyetPresenter {
  const doc = host.ownerDocument;
  installStyle(doc);
  installWordStyles(doc);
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
  const flight = createWordFlight(host, () => options.typingFx?.() ?? "full", () => options.letterEffect?.() ?? "fly-up", () => options.wordStyle?.() ?? "classic", options.onLetterDeparture, () => options.letterTattoo?.() ?? "none");
  const aura = new SlotAura(doc);
  const slotCells = ([1, 2, 3, 4, 5] as const).map(slot => {
    const effect = kiemSkill(slot).effect.kind;
    const cell = makeCell(doc, "", aura.add(slot, effect));
    cell.root.append(rankMark(doc, PETALS[slotAuraStyle(slot, effect).tier]));
    return cell;
  });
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
    for (const slot of [1, 2, 3, 4] as const) {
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
  itemsRow.append(...itemCells.map((cell) => cell.root));
  let live: boolean | null = null;
  let seeingThrough = false;
  let last: BanQuyetView | null = null;
  let extrasKey = "";
  let layoutKey = "";
  const eventFx = new WordFxEvents(seat);
  const hintClock = new TypingHintClock();
  const measure = doc.createElement("canvas").getContext("2d");
  let pending: WordSignal[] = [];
  let wings: ReturnType<typeof createHudWings> | null = null;
  let pouch: ReturnType<typeof createTalismanPouch> | null = null;
  let pouchCells: CellNodes[] = [];
  let wingEvents: SimEvent[] = [];
  const cellsByKey = new Map(slotCells.map((cell, i) => ["slot-" + (i + 1), cell]));
  void doc.fonts?.ready.then(() => { layoutKey = ""; });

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
        pouchCells = Array.from({ length: 4 }, () => makeCell(doc));
        pouch = createTalismanPouch(root, pouchCells.map(cell => cell.root));
      }
      const now = info.now;
      hintClock.frame(now, !!options.hintsPaused?.() || doc.hidden);
      for (const signal of pending) if (signal.kind === "correct") hintClock.recordKey();
      const reduced = motionReduced(doc.documentElement);
      const effects = options.typingFx?.() ?? "full";
      const wordStyle = options.wordStyle?.() ?? "classic";
      const letterTattoo = options.letterTattoo?.() ?? "none";
      readyPulse(world, !talismanMode && view.live, now, reduced);
      aura.setReducedMotion(reduced);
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
          const nodes = makeCell(doc, cell.key === "cleanse" ? " is-cleanse" : " is-seal");
          extraCells.set(cell.key, nodes);
          cellsByKey.set(cell.key, nodes);
        }
        extrasRow.replaceChildren(...extras.map((cell) => extraCells.get(cell.key)!.root));
      }
      view.slots.forEach((cell, k) => {
        if (!talismanMode && cell.effect) aura.update((k + 1) as SlotId, cell.effect, cell.state === "cooldown" || cell.preview, cell.state === "ultimate-ready");
        drawCell(doc, slotCells[k]!, cell, now, reduced, pending, flight, hintClock, effects, wordStyle, letterTattoo, seat);
      });
      for (const cell of extras) drawCell(doc, extraCells.get(cell.key)!, cell, now, reduced, pending, flight, hintClock, effects, wordStyle, letterTattoo, seat);
      if (talismanMode && wings && pouch) {
        const width = doc.defaultView?.innerWidth ?? 1280, height = doc.defaultView?.innerHeight ?? 720;
        const items = pouchView(world, seat);
        pouchCells.forEach((cell, i) => {
          const item = items[i];
          cell.generation = item?.uid ?? -1;
          const model = cellOf(world, seat, item ? world.words.live[item.wordIndex] ?? null : null,
            item ? "pouch-" + item.uid : "pouch-empty-" + i, item ? TALISMANS[item.talisman].name : "", view.live, options.gloss, options.learnMeaning?.());
          const previousKey = cell.root.dataset.wordKey;
          if (previousKey && previousKey !== model.key && pending.some(signal => signal.key === previousKey)) {
            drawCell(doc, cell, {key:previousKey,label:"",text:"",typed:0,errors:0,state:"empty",preview:false,cool:0,fresh:false,note:""}, now, reduced, pending, flight, hintClock, effects, wordStyle, letterTattoo, seat);
          }
          drawCell(doc, cell, { ...model, cool: 0, preview: !!item?.dim, state: item?.dim ? "dim" : model.state }, now, reduced, pending, flight, hintClock, effects, wordStyle, letterTattoo, seat);
        });
        wings.onEvents(wingEvents, world, seat);
        const layout = wings.frame(world, seat, width, height, now, reduced, view.slots.map(cell => cell.cool), options.keepouts?.(world)[0], extras.length);
        extras.forEach((cell, i) => {
          const node = extraCells.get(cell.key)!.root;
          place(node, layout.extras[i]!);
          node.style.setProperty("bottom", "auto");
          node.style.setProperty("--icon-size", "0px");
        });
        pouch.frame(world, seat, width, height, reduced, now, options.keepouts?.(world)[0]);
      }
      wingEvents = [];
      flight.paint(now, reduced, () => options.keepouts?.(world) ?? []);
      eventFx.remember(world, view);
      pending = [];
      root.style.setProperty("--ic-word-count", String(view.slots.length + extras.length));
      view.items.forEach((cell, k) => drawItem(itemCells[k]!, cell, caps.items[k]!));
      if (talismanMode) return;
      const nextLayout = [doc.defaultView?.innerWidth, doc.defaultView?.innerHeight, doc.documentElement.style.getPropertyValue("--ic-text-scale"), nextKeys, wordStyle, wordInkCache.epoch].join("|");
      if (nextLayout !== layoutKey) {
        layoutKey = nextLayout;
        const cells = [...slotCells, ...extras.map(cell => extraCells.get(cell.key)!)];
        // Reserve this deck's widest eligible word, so replacements never move neighbouring cells.
        for (const cell of cells) cell.word.style.fontSize = "";
        const sizes = cells.map(cell => parseFloat(doc.defaultView?.getComputedStyle(cell.word).fontSize ?? "28"));
        const widths = cells.map((cell, i) => {
          if (!measure) return cell.word.getBoundingClientRect().width;
          const style = doc.defaultView?.getComputedStyle(cell.word);
          measure.font = `${style?.fontWeight ?? "700"} ${sizes[i]}px ${style?.fontFamily ?? "sans-serif"}`;
          const maxLen = i < 5 ? SLOTS[(i + 1) as SlotId].maxLen : extras[i - 5]?.key === "cleanse" ? 4 : 7;
          const candidates = world.header.deck.filter(word => word.text.length <= maxLen).map(word => word.text);
          candidates.push(cell.fx.text);
          return Math.max(0, ...candidates.map(text => measure.measureText(text).width + text.length * sizes[i]! * 0.02));
        });
        const minimums = cells.map((_, i) => i === 4 ? 156 : 80);
        const available = root.clientWidth - 8 - 90 - cells.length * 4;
        let fit = 1;
        const needed = () => widths.map((width, i) => Math.max(minimums[i]!, width * Math.max(28, sizes[i]! * fit) / sizes[i]! + 12));
        for (let pass = 0; pass < 4; pass += 1) {
          const total = needed().reduce((sum, width) => sum + width, 0);
          if (total <= available) break;
          fit *= available / total;
        }
        const tracks = needed();
        const spare = Math.max(0, available - tracks.reduce((sum, width) => sum + width, 0)) / cells.length;
        cells.forEach((cell, i) => { cell.word.style.fontSize = Math.max(28, sizes[i]! * fit) + "px"; });
        root.style.gridTemplateColumns = tracks.map(width => (width + spare) + "px").join(" ") + " 90px";
      }
    },
    dispose(): void {
      aura.dispose();
      flight.dispose();
      root.remove();
    },
  };
}
