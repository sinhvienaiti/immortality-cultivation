// Source: games/dragon-hold/src/app/input-router.ts @06cd4e6 (adapted: canon §5.1 key table, shop mode on Backquote, seat/origin/aim, arrows to `local`, pointer)
/**
 * One key router on window, capture phase (canon §5.1, M0A_PLAN §6.9).
 * Letters (kit typedLetter: IME composing, repeats, Ctrl, Cmd, Alt ignored) go
 * to the open panel; with none, they become `key` commands with `origin` and
 * `aim`, only while the Bàn Quyết is live (wave warning to wave end, boss
 * phase; canon §6.1, D42); otherwise they are dropped.
 * Command keys map by event.code (rules.ts KEYS, remappable in settings) in
 * this order: intercept (menu, focus overlay, 3-2-1) → realm (raw trial keys)
 * → cards → shop mode toggle (`)
 * → open panel (shop mode, Học trước, Thẻ Ôn: arrows, Enter, =, -, digits,
 * Esc belong to it) → Esc releases a locked word → Backspace → 1/2/3
 * consumables → Enter starts the wave → arrows drive `local` → handlers →
 * fallback (pause menu). Right click on the ground → `move-to`; left click on
 * a beast → `soft-target` (on the ground: clears it).
 * Owner: step 0 / integration (LANES.md).
 */
import { KEYS, KEYS_UNUSED, quantizeOrigin, type KeyAction } from "../content/rules";
import { ARROW_MASK, type BeastRef, type PointU, type SimCommand, type TalismanRealm } from "../content/types";
import { isComposingKey, typedLetter, vietnameseInputSign } from "../kit/input";
import { backCarry, carryReceipt, copyCarry, takeCarry, type Carry, type CarryReceipt, type RoutedKey } from "../typing/carry";
import type { ActionHandler, CommandSink, LocalSink } from "./contracts";

/** A panel that takes keys while open (Học trước, Thẻ Ôn, Thu Hoạch, shop mode). */
export interface KeyPanel {
  readonly isOpen: boolean;
  /** Letters typed into the panel; false drops them (shop mode: no typing to buy, canon §14.3). */
  handleLetter(letter: string): boolean;
  handleAction(action: KeyAction): boolean;
}

/**
 * Shop mode (canon §5.1, D45; Lane 6 ui/shop-mode.ts): ` opens it in prep and
 * breaks; ← → pick the item, ↑ ↓ the slot, Enter buys or places, = upgrades
 * and - sells on a second press, Esc leaves. The player does not walk while it is open.
 */
export interface ShopModePanel extends KeyPanel {
  open(): void;
  close(): void;
}

/** What the pointer is over: a ground point (u) and the beast under it, if any. */
export interface PointerPick {
  readonly ground: PointU | null;
  readonly beast: BeastRef | null;
}

export interface RealmKeyPanel extends KeyPanel {
  readonly typedIndex?: number;
  /** Raw keys retain spaces, punctuation and case for the T5 interpreter. */
  handleKey(event: KeyboardEvent): boolean;
}

/** Leave text, selection and corrections with native editors. */
export function editingText(event: KeyboardEvent): boolean {
  return !!(event.target as Element | null)?.closest?.("input:not([type=range],[type=radio],[type=checkbox],[type=button]),textarea,select,[contenteditable]:not([contenteditable=false])");
}

/** Presentation shortcut only. Never enters KEYS, the command log or typing stats. */
export function pronunciationKey(event: KeyboardEvent, keymap: Readonly<Record<string, string>>): boolean {
  return event.code === "Slash" && event.key === "/" && !event.repeat && !event.shiftKey && !event.altKey &&
    !event.ctrlKey && !event.metaKey && !isComposingKey(event) && !Object.values(keymap).includes(event.code) &&
    !(event.target as Element | null)?.closest?.("input,textarea,select,[contenteditable]");
}

export interface RouterOptions {
  /** This machine's seat. */
  readonly seat: number;
  /** Action → event.code overrides from settings (canon §5.1 "đổi phím"); letters cannot be bound. */
  readonly keymap?: Readonly<Record<string, string>>;
  /** First look at every press (pause menu, focus overlay, 3-2-1); true swallows it. */
  /** Let focused overlay controls retain native key behavior. */
  ownsKey?(event: KeyboardEvent): boolean;
  intercept?(event: KeyboardEvent, action: KeyAction | null, letter: string | null): boolean;
  /** A realm owns every trial key before cards, shop or gameplay. */
  realm?(): RealmKeyPanel | null;
  /** The open learning panel or board, if any. */
  panel?(): KeyPanel | null;
  /** A survival card offer owns all match keys, including the shop toggle. */
  cards?(): KeyPanel | null;
  /** The shop mode panel (always the same object). */
  shop?(): ShopModePanel | null;
  /** Shop mode may open now (prep or a break). */
  canShop?(): boolean;
  /** The Bàn Quyết takes letters now (wave warning → wave end, boss phase; not while down). */
  banQuyetLive?(): boolean;
  testSkill?(): "nhu-lai" | undefined;
  souls?(): boolean;
  goldenLocked?(): boolean;
  goldenGrace?(): boolean;
  /** A word is locked: Esc releases it before anything else (D19). */
  locked?(): boolean;
  /** The player's position (u) for `origin`; quantised here to 100 mm. */
  origin(): PointU;
  /** The cursor's ground point (u) for ground skills and thrown phù; null off the field. */
  aim?(): PointU | null;
  /** Enter outside panels: start, continue, or "handled" when a pending review took the press. */
  enterCommand?(): SimCommand | "handled" | null;
  /** Actions nobody claimed (Esc → pause menu). */
  fallback?(action: KeyAction): boolean;
  /** A Vietnamese input method is on (composing keys, accented letters), canon §5.2. */
  onImeSign?(): void;
  /** Wall clock for learning and opt-in carry gaps; performance.now by default. */
  now?(): number;
  /** Element whose clicks move the player and pick soft targets (the canvas host), and its picker. */
  readonly pointer?: { readonly element: HTMLElement; pick(event: MouseEvent): PointerPick };
}

export interface RouterStats {
  /** Letter presses sent to the sim or a panel. */
  letters: number;
  /** Letter presses dropped (Bàn Quyết not live, no panel). */
  droppedLetters: number;
  /** Command key presses mapped to an action. */
  actions: number;
  /** Presses swallowed by the intercept, realm or a pending panel tail. */
  swallowed: number;
  /** event.timeStamp of the last letter (ms, performance clock; ic-hitstop-keys). */
  lastLetterAt: number;
}

export interface InputRouter {
  /** Asked in order before the fallback gets an action. */
  readonly handlers: ActionHandler[];
  readonly stats: RouterStats;
  /** Current arrows mask sent to `local` (up 1, down 2, left 4, right 8). */
  readonly arrows: number;
  /** Includes a composition whose intermediate keystroke lacks the IME flag. */
  readonly composing: boolean;
  /** Runs an action as if its key was pressed (pointer buttons, scenarios). */
  dispatch(action: KeyAction): boolean;
  releaseArrows(): void;
  dispose(): void;
}

const ARROWS: Readonly<Partial<Record<KeyAction, number>>> = {
  "arrow-up": ARROW_MASK.up,
  "arrow-down": ARROW_MASK.down,
  "arrow-left": ARROW_MASK.left,
  "arrow-right": ARROW_MASK.right,
};
const ITEMS: Readonly<Partial<Record<KeyAction, number>>> = { "item-1": 0, "item-2": 1, "item-3": 2 };
/** Actions that may repeat while held (panel navigation, Backspace). */
const REPEATING: ReadonlySet<KeyAction> = new Set(["backspace", "arrow-up", "arrow-down", "arrow-left", "arrow-right"]);
/** Separate settings namespace so panel and legacy bindings never move. */
export const SOUL_KEYS = {
  "soul-1": "Digit1", "soul-2": "Digit2", "soul-3": "Digit3", "soul-4": "Digit4",
  "soul-item-1": "Digit6", "soul-item-2": "Digit7", "soul-item-3": "Digit8",
} as const;
export type SoulKey = keyof typeof SOUL_KEYS;
export const isSoulKey = (name: string): name is SoulKey => Object.hasOwn(SOUL_KEYS, name);
const SOUL_ACTIONS = {
  "soul-1": 2, "soul-2": 3, "soul-3": 4, "soul-4": 5,
  "soul-item-1": "item-1", "soul-item-2": "item-2", "soul-item-3": "item-3",
} as const;
const ACTIONS: ReadonlySet<string> = new Set(KEYS.map((binding) => binding.action));

export function bindable(code: string): boolean {
  if (code === "" || code === "Escape" || code.startsWith("Key")) return false;
  if (/^(Shift|Control|Alt|Meta|OS)/.test(code)) return false;
  return !(KEYS_UNUSED as readonly string[]).includes(code);
}

/** First valid claim wins, including when loading an older settings file. */
export function sanitizeKeymap(raw: Readonly<Record<string, unknown>>): Record<string, string> {
  const result: Record<string, string> = {};
  const claimed = new Set<string>();
  const soulClaims = new Set<string>();
  for (const [action, code] of Object.entries(raw)) {
    if (isSoulKey(action)) {
      if (typeof code === "string" && bindable(code) && !soulClaims.has(code)) {
        result[action] = code;
        soulClaims.add(code);
      }
      continue;
    }
    if (!ACTIONS.has(action) || action === "escape" || typeof code !== "string" || !bindable(code) || claimed.has(code)) continue;
    result[action] = code;
    claimed.add(code);
  }
  return result;
}

/** KEYS order makes Enter the primary code when both Enter keys are active. */
export function primaryCode(bindings: ReadonlyMap<string, KeyAction>, action: KeyAction): string {
  for (const [code, owner] of bindings) if (owner === action) return code;
  throw new Error("Missing binding for " + action);
}

/** Replay overrides as swaps so even a one-sided legacy remap leaves every action reachable. */
export function bindingsFor(keymap: Readonly<Record<string, string>> = {}): ReadonlyMap<string, KeyAction> {
  const map = new Map<string, KeyAction>(KEYS.map(({ code, action }) => [code, action]));
  for (const [name, code] of Object.entries(sanitizeKeymap(keymap))) {
    if (isSoulKey(name)) continue;
    const action = name as KeyAction;
    const other = map.get(code);
    const oldCode = primaryCode(map, action);
    // A rebound action has one code. Untouched actions retain their aliases.
    for (const [key, owner] of map) if (owner === action || owner === other) map.delete(key);
    if (other && other !== action) map.set(oldCode, other);
    map.set(code, action);
  }
  return map;
}

/** Resolve one-sided edits as swaps, without taking navigation keys. */
export function soulBindings(keymap: Readonly<Record<string, string>> = {}): Record<SoulKey, string> {
  const map: Record<SoulKey, string> = { ...SOUL_KEYS };
  const common = bindingsFor(keymap);
  const available = (code: string) => {
    if (code === "Space") return false;
    const owner = common.get(code);
    return !owner || ITEMS[owner] !== undefined || owner === "ultimate";
  };
  // A pre-existing navigation remap may occupy one of the default digits.
  const spare = [...common.keys(), "Digit9", "Digit0", ...Array.from({ length: 10 }, (_, i) => "Numpad" + i)];
  for (const name of Object.keys(map) as SoulKey[]) {
    if (!available(map[name])) map[name] = spare.find(code => available(code) && !Object.values(map).includes(code))!;
  }
  for (const [name, code] of Object.entries(sanitizeKeymap(keymap))) {
    if (!isSoulKey(name)) continue;
    if (!available(code)) continue;
    const other = (Object.keys(map) as SoulKey[]).find(key => map[key] === code);
    if (other) map[other] = map[name];
    map[name] = code;
  }
  return map;
}

export function createInputRouter(target: Window, sinks: { readonly command: CommandSink; readonly local: LocalSink }, options: RouterOptions): InputRouter {
  const handlers: ActionHandler[] = [];
  const stats: RouterStats = { letters: 0, droppedLetters: 0, actions: 0, swallowed: 0, lastLetterAt: 0 };
  const bindings = bindingsFor(options.keymap);
  const soulKeys = options.souls && new Map(Object.entries(soulBindings(options.keymap))
    .map(([name, code]) => [code, SOUL_ACTIONS[name as SoulKey]]));
  const now = options.now ?? (() => target.performance.now());
  const seat = options.seat;
  let arrows = 0;
  let composing = false;
  let lastImeMs = 0;
  const composingNow = () => composing && now() - lastImeMs < 1000;
  let observed: CarryReceipt = {};
  let panelTail: Carry | undefined;
  let trial: {
    source: TalismanRealm; index: number; answer: string; typed: string; lastUs: number;
    root?: HTMLElement | null; pending?: Carry;
  } | undefined;

  const unfinishedTrial = (): Carry | undefined => {
    if (!observed.state || !trial?.typed || !trial.answer.startsWith(trial.typed)) return;
    return { ...copyCarry(observed.state, trial.answer.slice(trial.typed.length)), lastUs: trial.lastUs, held: [] };
  };

  // Trial keys never reach the sim. Keep only the current token until the
  // authoritative result distinguishes timeout from submission or Escape.
  const trialKey = (panel: RealmKeyPanel, event: KeyboardEvent): void => {
    const source = observed.trials?.realm;
    if (!source || event.altKey || (event.repeat && event.key !== "Backspace")) {
      panel.handleKey(event);
      return;
    }
    const root = trial?.source === source ? trial.root : event.view?.document.querySelector<HTMLElement>(".ic-realm:not([hidden])");
    const at = now();
    panel.handleKey(event);
    // A key can cause the timeout itself, or arrive while the result is
    // queued. The view ignores it. Advance only the candidate suffix.
    if (root?.dataset.submitted === "true") {
      if (trial?.source === source && /^[a-z]$/i.test(event.key)) {
        trial.pending ??= unfinishedTrial();
        if (trial.pending) takeCarry(trial.pending, event.key.toLowerCase().charCodeAt(0) - 97, at);
      }
      return;
    }
    const index = panel.typedIndex ?? 0;
    if (trial?.source !== source || trial.index !== index) {
      // Only the view knows the authored passage, including its filler words.
      const answer = source.kind === "scripture"
        ? root?.querySelectorAll('[data-role="scripture-word"]')[index]?.textContent?.trim()
        : observed.deck?.[source.wordIdx[index]!]?.text;
      const advanced = index !== (trial?.source === source ? trial.index : 0);
      trial = { source, index, answer: answer?.toLowerCase() ?? "", typed: "", lastUs: -1, root };
      if (advanced) return;
    }
    if (event.key === "Backspace") trial.typed = trial.typed.slice(0, -1);
    else if (event.key.length === 1) {
      trial.typed += event.key.toLowerCase();
      trial.lastUs = Math.round(at * 1000);
    }
  };

  // Letters during a break never enter the log. Continue on a private copy
  // through review/cards. Hand the remainder back before the next live letter.
  const beginPanelTail = (betweenTicks: boolean): void => {
    const { state, locked } = observed;
    if (!panelTail && state) {
      // checkWaves can end a wave one tick before sleepSeat removes its lock.
      const rest = state.rest || (betweenTicks && locked?.typed ? locked.text.slice(locked.typed) : "");
      if (rest || state.held.length) panelTail = copyCarry(state, rest);
    }
  };

  const takePanelTail = (letter: string, betweenTicks = false): boolean => {
    beginPanelTail(betweenTicks);
    if (!panelTail) return false;
    if (panelTail.rest && takeCarry(panelTail, letter.charCodeAt(0) - 97, now())) return true;
    // Backspace belongs to the panel once it starts taking letters.
    panelTail.held.length = 0;
    return false;
  };

  const sendLetter = (letter: string): void => {
    const receipt: CarryReceipt = {};
    const command: RoutedKey = {
      type: "key", seat, letter: letter.charCodeAt(0) - 97, ms: now(),
      origin: quantizeOrigin(options.origin()), aim: options.aim?.() ?? null,
      ...(panelTail ? { carryEnded: 1 } : {}),
      ...(panelTail?.rest ? { carryResume: { rest: panelTail.rest, lastUs: panelTail.lastUs, limitUs: panelTail.limitUs } } : {}),
    };
    Object.defineProperty(command, carryReceipt, { value: receipt, configurable: true });
    try {
      sinks.command(command);
    } finally {
      delete command[carryReceipt];
    }
    observed = receipt;
    panelTail = undefined;
  };

  const setArrows = (mask: number): void => {
    if (mask === arrows) return;
    arrows = mask;
    sinks.local({ type: "arrows", mask });
  };

  const openPanel = (): KeyPanel | null => {
    const realm = options.realm?.();
    if (realm?.isOpen) { setArrows(0); return realm; }
    const cards = options.cards?.();
    if (cards?.isOpen) { setArrows(0); return cards; }
    const shop = options.shop?.() ?? null;
    if (shop?.isOpen) return shop;
    const panel = options.panel?.() ?? null;
    return panel?.isOpen ? panel : null;
  };

  const dispatch = (action: KeyAction): boolean => {
    const realm = options.realm?.();
    if (realm?.isOpen) { setArrows(0); realm.handleAction(action); return true; }
    const cards = options.cards?.();
    if (cards?.isOpen) {
      setArrows(0);
      cards.handleAction(action);
      return true;
    }
    // The shop key toggles shop mode; the player stops walking while it is open.
    if (action === "shop") {
      const shop = options.shop?.() ?? null;
      if (shop?.isOpen) {
        shop.close();
        return true;
      }
      if (shop && (options.canShop?.() ?? false) && !(options.panel?.()?.isOpen ?? false)) {
        setArrows(0);
        shop.open();
        return true;
      }
      return false;
    }
    const panel = openPanel();
    if (panel) {
      panel.handleAction(action);
      return true;
    }
    if (action === "ultimate") {
      if (options.banQuyetLive?.() ?? false) sinks.command({ type: "ultimate", seat, origin: quantizeOrigin(options.origin()), aim: options.aim?.() ?? null });
      return true;
    }
    if (action === "escape") {
      // Soul words keep their lock during breaks. Escape must still reach pause.
      const live = options.banQuyetLive?.();
      const locked = (options.locked?.() && (!options.souls?.() || live)) || (live && options.goldenLocked?.());
      if (locked || (live && (observed.state?.rest || observed.state?.held.length))) {
        sinks.command({ type: "release", seat });
        panelTail = undefined;
      }
      if (locked) return true;
    }
    if (action === "backspace") {
      sinks.command({ type: "backspace", seat, ...(observed.state ? { ms: now() } : {}) });
      return true;
    }
    const item = ITEMS[action];
    if (item !== undefined) {
      sinks.command({ type: "consumable", seat, slot: item, origin: quantizeOrigin(options.origin()), aim: options.aim?.() ?? null });
      return true;
    }
    if (action === "enter") {
      const command = options.enterCommand?.() ?? null;
      if (command === "handled") return true;
      if (command) {
        sinks.command(command);
        return true;
      }
    }
    const bit = ARROWS[action];
    if (bit !== undefined) {
      setArrows(arrows | bit);
      return true;
    }
    for (const handler of handlers) if (handler.handleAction(action)) return true;
    return options.fallback?.(action) ?? false;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || editingText(event) || options.ownsKey?.(event) === false) return;
    if (composing) {
      if (vietnameseInputSign(event)) lastImeMs = now();
      else composing = composingNow();
    }
    if (event.ctrlKey || event.metaKey) return; // browser and OS shortcuts
    if (composing || vietnameseInputSign(event)) {
      options.onImeSign?.();
      return;
    }
    // A repeat on a letter-bearing punctuation key must not become its
    // physical binding (Dvorak/AZERTY), wake a veil or reach a raw trial.
    if (event.repeat && /^[a-z]$/i.test(event.key)) return;
    const letter = typedLetter(event);
    // The soul pouch owns plain 6. Preserve the unmodified test key on the Classic bar.
    if (import.meta.env.DEV && event.code === "Digit6" && !event.altKey && (options.souls?.() ? event.shiftKey : !event.shiftKey) &&
        options.testSkill?.() === "nhu-lai" && !openPanel() && options.banQuyetLive?.()) {
      event.preventDefault();
      if (options.intercept?.(event, null, null)) { stats.swallowed++; return; }
      if (!event.repeat) {
        stats.actions++;
        sinks.command({ type: "test-cast", seat });
      }
      return;
    }
    const inSouls = letter === null && options.souls?.() && !openPanel();
    const legacy = bindings.get(event.code);
    const legacyCombat = legacy !== undefined && (ITEMS[legacy] !== undefined || legacy === "ultimate");
    if (inSouls && (soulKeys?.has(event.code) || legacyCombat) && !options.banQuyetLive?.()) {
      event.preventDefault();
      stats.swallowed++;
      return;
    }
    const soul = inSouls && !event.altKey && !event.shiftKey ? soulKeys?.get(event.code) : undefined;
    let bound = letter === null && !event.altKey && !(inSouls && legacyCombat) ? legacy ?? null : null;
    if (typeof soul === "string") bound = soul;
    // Đan, phù keys take no modifier (canon §5.1).
    const action = bound !== null && ITEMS[bound] !== undefined && event.shiftKey ? null : bound;
    if (trial && trial.source !== observed.trials?.realm) {
      const result = trial.source.results[seat];
      if (result?.timedOut && !result.quit) panelTail = trial.pending ?? unfinishedTrial() ?? panelTail;
      trial = undefined;
    }
    if (action === "escape" && !event.repeat && observed.state && (panelTail || observed.state.rest || observed.state.held.length)) {
      panelTail = { ...copyCarry(observed.state, ""), held: [] };
    }
    // Results can intercept a letter to skip the reveal before any panel
    // receives it. The last live tick may never be followed by sleepSeat.
    if (letter && observed.state && !options.banQuyetLive?.() && takePanelTail(letter, true)) {
      event.preventDefault();
      stats.swallowed += 1;
      return;
    }
    if (inSouls && event.code === "Space" && !event.altKey && options.goldenGrace?.()) {
      event.preventDefault();
      stats.swallowed++;
      return;
    }
    if (options.intercept?.(event, action, letter)) {
      stats.swallowed += 1;
      event.preventDefault();
      return;
    }
    if (inSouls && event.code === "Space" && !event.altKey && options.goldenLocked?.()) {
      event.preventDefault();
      if (!event.repeat) {
        stats.actions++;
        sinks.command({ type: "golden-space", seat, ms: now() });
      }
      return;
    }
    if (typeof soul === "number") {
      event.preventDefault();
      if (!event.repeat) {
        stats.actions++;
        sinks.command({ type: "soul-cast", seat, slot: soul, origin: quantizeOrigin(options.origin()), aim: options.aim?.() ?? null });
      }
      return;
    }
    const realm = options.realm?.();
    // Trials take raw events before dispatch. Route pending edits first for all panels.
    if (action === "backspace" && observed.state && (panelTail || realm?.isOpen || openPanel())) {
      beginPanelTail(!!realm?.isOpen || !options.banQuyetLive?.());
      if (panelTail && backCarry(panelTail, now())) {
        event.preventDefault();
        stats.swallowed += 1;
        return;
      }
    }
    if (realm?.isOpen) {
      setArrows(0);
      event.preventDefault();
      if (letter === null || !takePanelTail(letter, true)) trialKey(realm, event);
      stats.swallowed += 1;
      return;
    }
    if (letter !== null) {
      event.preventDefault();
      stats.lastLetterAt = event.timeStamp;
      const panel = openPanel();
      const live = !panel && (options.banQuyetLive?.() ?? false);
      if (panel && takePanelTail(letter)) {
        stats.swallowed += 1;
      } else if (panel) {
        stats.letters += 1;
        panel.handleLetter(letter);
      } else if (live) {
        stats.letters += 1;
        sendLetter(letter);
      } else stats.droppedLetters += 1;
      return;
    }
    if (action === null) {
      // An unbound Enter can still click the focused button by browser default.
      if (event.key === "Enter" && !event.altKey && openPanel()) event.preventDefault();
      return;
    }
    // Arrows, Enter, Backspace, `, digits: the page never sees them (scrolling, focus).
    event.preventDefault();
    if (event.repeat && !REPEATING.has(action)) return;
    if (event.repeat && ARROWS[action] !== undefined && openPanel() === null) return; // the mask is already set
    stats.actions += 1;
    dispatch(action);
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    // A control that gained focus since keydown cannot inherit a held arrow.
    const action = bindings.get(event.code);
    const bit = action === undefined ? undefined : ARROWS[action];
    if (bit !== undefined && (arrows & bit) !== 0) setArrows(arrows & ~bit);
  };

  // A lost focus never leaves the player walking.
  const onCompositionStart = (): void => { composing = true; lastImeMs = now(); };
  const onCompositionEnd = (): void => { composing = false; };
  const onBlur = (): void => { composing = false; setArrows(0); };
  const onVisibility = (event: Event): void => {
    if ((event.target as Document | null)?.visibilityState === "hidden") onBlur();
  };

  const pointer = options.pointer;
  const onContextMenu = (event: MouseEvent): void => event.preventDefault();
  const onMouseDown = (event: MouseEvent): void => {
    if (!pointer || (event.button !== 0 && event.button !== 2)) return;
    if (openPanel() !== null) return;
    const pick = pointer.pick(event);
    if (event.button === 2) {
      if (pick.ground) sinks.local({ type: "move-to", point: pick.ground });
      return;
    }
    if (pick.beast) sinks.command({ type: "soft-target", seat, beast: pick.beast });
    else if (pick.ground) sinks.command({ type: "soft-target", seat, beast: null });
  };

  target.addEventListener("keydown", onKeyDown, { capture: true });
  target.addEventListener("keyup", onKeyUp, { capture: true });
  target.addEventListener("blur", onBlur);
  target.addEventListener("visibilitychange", onVisibility, { capture: true });
  target.addEventListener("compositionstart", onCompositionStart, { capture: true });
  target.addEventListener("compositionupdate", onCompositionStart, { capture: true });
  target.addEventListener("compositionend", onCompositionEnd, { capture: true });
  pointer?.element.addEventListener("contextmenu", onContextMenu);
  pointer?.element.addEventListener("mousedown", onMouseDown);
  return {
    handlers,
    stats,
    get composing() { return composingNow(); },
    get arrows() {
      return arrows;
    },
    dispatch,
    releaseArrows(): void { setArrows(0); },
    dispose(): void {
      target.removeEventListener("keydown", onKeyDown, { capture: true });
      target.removeEventListener("keyup", onKeyUp, { capture: true });
      target.removeEventListener("blur", onBlur);
      target.removeEventListener("visibilitychange", onVisibility, { capture: true });
      target.removeEventListener("compositionstart", onCompositionStart, { capture: true });
      target.removeEventListener("compositionupdate", onCompositionStart, { capture: true });
      target.removeEventListener("compositionend", onCompositionEnd, { capture: true });
      pointer?.element.removeEventListener("contextmenu", onContextMenu);
      pointer?.element.removeEventListener("mousedown", onMouseDown);
    },
  };
}
