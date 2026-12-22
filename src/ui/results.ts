/**
 * Thu Hoạch (canon §4.1, §14.1, §17; Codex §17.1): the match's end on one
 * card, learning and RPG results on separate lines. RPG: stars by Trận Lực
 * left (★★★ ≥ 70 %, ★★ ≥ 40 %, ★ > 0), waves held, beasts felled, Thú Hạch of
 * the match (kept 50 % on a loss or a retreat), Linh Sa left. Learning: words
 * typed, grades (Chớp, Hoàn hảo, Tốt, Vừa, Ẩu), new words met, words typed
 * wrong; then the Sổ Từ (Lane 3's ui/word-book.ts, embedded). Opens on
 * `victory` or `defeat`, or when the app calls `show("retreat")` (pause menu
 * → Rút lui). A KeyPanel while open: Enter plays again (`onAgain`), letters
 * are dropped. Văn Khí and every learning result are never lost (canon
 * §4.1); M0a keeps no progression (canon §25), so nothing here is saved.
 * The view model `harvestView` is pure and tested in node.
 * Owner: Lane 6.
 */
import { trackFocus, watchScrollEdges } from "./theme/art-css";
import { CURRENCY_NAME } from "./currency";
import type { FrameInfo, Presenter } from "../app/contracts";
import type { UiSound } from "../audio/hooks";
import type { KeyPanel } from "../app/input-router";
import type { MatchWord, WordBookEntry } from "../app/learning";
import { FLOW, THU_HACH, matchMode, type KeyAction } from "../content/rules";
import type { LocalState, Preset, Replay, SimEvent, World } from "../content/types";
import { matchThuHach } from "../sim/economy";
import { renderWordBook } from "./word-book";
import { keyFor, PRESET_LABELS } from "./menu";
import { el, keyCap, setShown, setText, uiNumber } from "./skin";

export type Outcome = "victory" | "defeat" | "retreat";

export interface LearningHarvest {
  readonly words: readonly MatchWord[];
  readonly book: readonly WordBookEntry[];
}

export interface HarvestLine {
  readonly key?: "cores" | "gold";
  readonly label: string;
  readonly value: string;
}

export interface HarvestView {
  readonly outcome: Outcome;
  readonly title: string;
  /** 0 on a loss or a retreat. */
  readonly stars: 0 | 1 | 2 | 3;
  readonly rpg: readonly HarvestLine[];
  readonly learning: readonly HarvestLine[];
}

const GRADE_NAMES = ["Flash", "Perfect", "Good", "Fair", "Sloppy"] as const;

/** Stars by Trận Lực left (canon §4.1; the sim's `victory` carries the same). */
export function starsFor(heart: number, heartMax: number): 1 | 2 | 3 {
  const pct = heartMax > 0 ? Math.floor((heart * 100) / heartMax) : 0;
  return pct >= FLOW.threeStarPct ? 3 : pct >= FLOW.twoStarPct ? 2 : 1;
}

/** Waves held: the last wave whose end was booked (the boss phase counts as the stage's last). */
export function wavesHeld(world: World): number {
  return Math.max(0, Math.min(world.waves?.endedThrough ?? 0, world.stage.waves.length));
}

/** The three counted reward rows (Beasts slain, Beast Cores kept, currency left) as numbers. */
function rewardCounts(world: World, seat: number, outcome: Outcome): { kills: number; kept: number; sand: number } {
  const wallet = world.economy?.wallets?.[seat];
  let kept = wallet ? matchThuHach(world, seat) : 0;
  // The sim already applies the loss penalty in the defeat phase.
  if (outcome !== "victory" && world.phase !== "defeat") {
    kept = Math.floor((kept * THU_HACH.defeatKeepPct) / 100);
  }
  return { kills: world.stats?.kills ?? 0, kept, sand: wallet?.linhSa ?? 0 };
}

/** Thu Hoạch for `seat` (pure). `stars` from the `victory` event when there was one. */
export function harvestView(world: World, seat: number, outcome: Outcome, stars: 0 | 1 | 2 | 3, learning: LearningHarvest | null, local?: Pick<LocalState, "hp" | "hpMax">): HarvestView {
  const survival = matchMode(world.header ?? {}) === "survival";
  const formation = world.formation;
  const heart = formation?.heart ?? 0;
  const heartMax = formation?.heartMax ?? 0;
  const { kills, kept, sand } = rewardCounts(world, seat, outcome);
  const pct = heartMax > 0 ? Math.round((heart * 100) / heartMax) : 0;
  const hp = outcome === "defeat" ? 0 : local?.hp ?? 0;
  const hpMax = local?.hpMax ?? 0;
  const rpg: HarvestLine[] = [
    { label: survival ? "Health remaining" : "Core remaining", value: survival ? uiNumber(hp) + " / " + uiNumber(hpMax) : pct + "%" },
    { label: "Waves held", value: wavesHeld(world) + " / " + world.stage.waves.length },
    { label: "Beasts slain", value: uiNumber(kills) },
    { key: "cores", label: outcome === "victory" ? "Beast Cores" : "Beast Cores (keep " + THU_HACH.defeatKeepPct + "%)", value: uiNumber(kept) },
    { key: "gold", label: CURRENCY_NAME + " left", value: uiNumber(sand) },
  ];
  const grades = world.stats?.grades ?? [0, 0, 0, 0, 0];
  const lines: HarvestLine[] = [{ label: "Words typed", value: uiNumber(world.stats?.words ?? 0) }];
  GRADE_NAMES.forEach((name, k) => lines.push({ label: name, value: uiNumber(grades[k] ?? 0) }));
  if (learning !== null) {
    lines.push({ label: "New words seen", value: uiNumber(learning.words.filter((word) => word.isNew).length) });
    lines.push({ label: "Mistyped words", value: uiNumber(learning.words.filter((word) => word.errors > 0 || word.sloppy).length) });
  }
  const title = outcome === "victory" ? survival ? "Results · Survived" : "Results · Pass defended" : outcome === "defeat" ? survival ? "Results · You fell" : "Results · Pass fallen" : "Results · Retreated";
  return { outcome, title, stars: outcome === "victory" ? survival ? starsFor(hp, hpMax) : stars : 0, rpg, learning: lines };
}

/**
 * Count-up steps for one Results number (xa134): at most `maxTicks` steps, `atMs` rising to
 * `durationMs`, the last always showing `value`. 0 (or less) is one step.
 */
export function tallySteps(value: number, durationMs: number, maxTicks: number): { atMs: number; shown: number }[] {
  const n = value > 0 ? Math.max(1, Math.min(Math.floor(maxTicks), Math.floor(value))) : 1;
  const steps: { atMs: number; shown: number }[] = [];
  for (let i = 1; i <= n; i++) steps.push({ atMs: i === n ? durationMs : Math.round((durationMs * i) / n), shown: i === n ? value : Math.floor((value * i) / n) });
  return steps;
}

/** xa134: Beasts slain, Beast Cores, currency left count up one after another, 300 ms each. */
const cardDelay = (index: number): number => 400 + 80 * index;
const TALLY_ROW_MS = 300;
/** Ticks per row (3 rows → ≤ 9 per screen), so ticks are ≥ 100 ms apart. */
const TALLY_ROW_TICKS = 3;

/** "★★☆" for 2 stars. */
export function starText(stars: number): string {
  return "★".repeat(stars) + "☆".repeat(Math.max(0, 3 - stars));
}

export interface ResultsPresenter extends Presenter, KeyPanel {
  readonly revealing: boolean;
  skipReveal(): void;
  readonly view: HarvestView | null;
  /** Opens Thu Hoạch now (Rút lui from the pause menu). */
  show(outcome: Outcome): void;
  hide(): void;
}

export function replayFileName(replay: Replay): string {
  const { gameId, seed, stageId } = replay.header;
  return `${gameId}-replay-${seed}-${stageId}.json`;
}

export function replayBlobText(replay: Replay): string {
  return JSON.stringify(replay);
}

export interface ResultsOptions {
  readonly keymap?: () => Readonly<Record<string, string>>;
  readonly replay?: () => Replay | null;
  readonly seat?: number;
  /** The learning session's words and Sổ Từ (app/learning.ts matchWords, wordBook). */
  readonly learning?: () => LearningHarvest | null;
  /** Plays a word (Sổ Từ buttons). */
  readonly speak?: (text: string) => void;
  /** Enter or the button: play the stage again. */
  readonly onAgain?: () => void;
  readonly suggestLower?: () => Preset | null;
  readonly onLower?: (preset: Preset) => void;
  /** Escape or the Menu button: return to the speed card. */
  readonly onMenu?: () => void;
  /**
   * UI cues (xa133), played once per action and before `onAgain`/`onMenu`: Enter or
   * "Play again" → `ui-confirm`, Escape or "Menu" → `ui-back`. Silent while closed.
   */
  readonly onSound?: (id: UiSound) => void;
  /** Reduced motion, read when Results opens: numbers show final at once, no tally ticks (xa134). */
  readonly reduced?: () => boolean;
}

/** Thu Hoạch in `host` (#ic-overlay). */
export function createResults(host: HTMLElement, options: ResultsOptions = {}): ResultsPresenter {
  const seat = options.seat ?? 0;
  const doc = host.ownerDocument;
  // Same URLSearchParams convention as the skin's motion flag, read once per presenter.
  const art = new URLSearchParams(doc.defaultView?.location?.search ?? "").get("resultsArt") === "1";
  const asset = (name: string): string => `${import.meta.env.BASE_URL}assets/immortality-cultivation/ui/results/${name}.webp`;
  const artImage = (className: string, name?: string): HTMLImageElement => {
    const image = el(doc, "img", className);
    image.setAttribute("alt", "");
    image.setAttribute("aria-hidden", "true");
    if (name) image.setAttribute("src", asset(name));
    return image;
  };
  const root = el(doc, "section", "ic-panel ic-results" + (art ? " ic-results--art" : ""));
  root.setAttribute("data-theme-art", "panel");
  const background = art ? artImage("ic-results__background") : null;
  const banner = art ? artImage("ic-results__banner") : null;
  root.dataset.ui = "results";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  trackFocus(root);
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Results");
  const title = el(doc, "h2", "ic-results__title");
  const stars = el(doc, "div", "ic-results__stars");
  const cols = el(doc, "div", "ic-results__cols");
  const rpgCol = el(doc, "div", "ic-results__col");
  const learnCol = el(doc, "div", "ic-results__col");
  cols.append(rpgCol, learnCol);
  const book = el(doc, "div", "ic-results__book");
  const foot = el(doc, "div", "ic-results__foot");
  const actionButton = (label: string, action: () => void): HTMLButtonElement => {
    const button = el(doc, "button", "ic-btn", label);
    button.type = "button";
    button.dataset.tier = "secondary";
    button.onmousedown = event => event.preventDefault();
    button.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
      skipReveal();
      action();
    };
    return button;
  };
  // Keys and clicks share one path, so each action sounds exactly once.
  const act = (kind: "again" | "menu"): void => {
    skipReveal();
    if (open) options.onSound?.(kind === "again" ? "ui-confirm" : "ui-back");
    if (kind === "again") options.onAgain?.();
    else options.onMenu?.();
  };
  let lower: Preset | null = null;
  const tryLower = (): void => {
    if (!open || lower === null) return;
    skipReveal();
    options.onSound?.("ui-confirm");
    options.onLower?.(lower);
  };
  const saveReplay = (): void => {
    if (!open) return;
    const replay = options.replay?.();
    if (!replay) return;
    const link = doc.createElement("a");
    link.download = replayFileName(replay);
    const url = URL.createObjectURL(new Blob([replayBlobText(replay)], { type: "application/json" }));
    try {
      link.href = url;
      host.append(link);
      link.click();
      options.onSound?.("ui-confirm");
    } finally {
      link.remove();
      URL.revokeObjectURL(url);
    }
  };
  const again = actionButton("", () => act("again"));
  again.dataset.tier = "primary";
  again.className += " ic-btn--primary";
  const menu = actionButton("Esc · Menu", () => act("menu"));
  foot.append(again, menu);
  const save = options.replay ? actionButton("", saveReplay) : null;
  if (save) foot.append(save);
  if (background && banner) root.append(background, banner);
  const hint = el(doc, "div", "ic-results__hint");
  const lowerButton = actionButton("", tryLower);
  const head = el(doc, "header", "ic-results__head");
  const body = el(doc, "div", "ic-results__body ic-content");
  const stopEdges = watchScrollEdges(body);
  head.append(title, stars);
  body.append(cols, book);
  root.append(head, body, foot);
  host.append(root);

  let view: HarvestView | null = null;
  let pending: Outcome | null = null;
  let pendingStars: 0 | 1 | 2 | 3 = 0;
  let open = false;

  // xa134 count-up: pending timers and the rows' final strings.
  let tallyTimers: ReturnType<typeof setTimeout>[] = [];
  let tallyRows: { cell: HTMLElement; final: string }[] = [];
  const finishTally = (): void => {
    for (const timer of tallyTimers) clearTimeout(timer);
    tallyTimers = [];
    for (const row of tallyRows) setText(row.cell, row.final);
    tallyRows = [];
  };
  const startTally = (cells: readonly HTMLElement[], counts: readonly number[], finals: readonly string[]): void => {
    tallyRows = cells.map((cell, k) => ({ cell, final: finals[k]! }));
    counts.forEach((value, k) => {
      const cell = cells[k]!;
      setText(cell, uiNumber(0));
      for (const step of tallySteps(value, TALLY_ROW_MS, TALLY_ROW_TICKS)) {
        tallyTimers.push(setTimeout(() => {
          setText(cell, step.atMs === TALLY_ROW_MS ? finals[k]! : uiNumber(step.shown));
          if (value > 0) options.onSound?.("reward-tally-tick");
        }, cardDelay(2) + k * TALLY_ROW_MS + step.atMs));
      }
    });
    // The last row's final step ends the count.
    tallyTimers.push(setTimeout(() => { tallyTimers = []; tallyRows = []; }, cardDelay(2) + counts.length * TALLY_ROW_MS + 1));
  };

  const cards: HTMLElement[] = [];
  const animations: Animation[] = [];
  let frame: number | undefined;
  const endReveal = (cancel: boolean): void => {
    if (frame !== undefined) doc.defaultView?.cancelAnimationFrame(frame);
    frame = undefined;
    for (const animation of animations.splice(0)) {
      if (cancel) animation.cancel();
      else animation.finish();
    }
    for (const card of cards.splice(0)) card.classList.toggle("is-waiting", false);
    finishTally();
    delete root.dataset.revealing;
  };
  const skipReveal = (): void => endReveal(false);
  const reveal = (reduced: boolean): void => {
    const t0 = Number(doc.timeline?.currentTime ?? performance.now());
    root.dataset.revealStart = String(t0);
    root.dataset.revealing = "1";
    const style = doc.defaultView?.getComputedStyle(root);
    const token = (name: string) => style?.getPropertyValue?.(name).trim();
    const duration = reduced ? parseFloat(token("--th-t-fade") || "120") : parseFloat(token("--th-t-fast") || "90");
    const easing = token("--th-ease-in") || "cubic-bezier(.2,.8,.2,1)";
    const nodes = reduced ? [root] : cards;
    nodes.forEach((node, index) => {
      const delay = reduced ? 0 : cardDelay(index);
      node.classList.toggle("is-waiting", !reduced);
      const keys = reduced ? [{ opacity: 0 }, { opacity: 1 }] :
        [{ opacity: 0, translate: "0 calc(4px * var(--ui, 1))" }, { opacity: 1, translate: "0 0" }];
      const animation = node.animate?.(keys, { delay, duration, easing, fill: "backwards" });
      if (animation) {
        animation.startTime = t0;
        animations.push(animation);
      }
    });
    const end = reduced ? duration : Math.max(cardDelay(cards.length - 1) + duration,
      tallyRows.length ? cardDelay(2) + tallyRows.length * TALLY_ROW_MS + 1 : 0);
    let next = 0;
    const sync = (time: number): void => {
      while (!reduced && next < cards.length && time - t0 >= cardDelay(next)) {
        cards[next++]!.classList.toggle("is-waiting", false);
      }
      if (time - t0 >= end) skipReveal();
      else frame = doc.defaultView?.requestAnimationFrame?.(sync);
    };
    sync(t0);
  };

  const lines = (col: HTMLElement, heading: string, items: readonly HarvestLine[]): HTMLElement[] => {
    const values: HTMLElement[] = [];
    col.replaceChildren(el(doc, "h3", "", heading), ...items.map((item) => {
      const row = el(doc, "div", "ic-results__line");
      cards.push(row);
      row.dataset.row = "";
      if (art && item.key !== undefined) {
        row.classList.toggle("ic-results__reward", true);
        row.append(artImage("ic-results__reward-art", "results-reward-row.v1"),
          artImage("ic-results__reward-icon", item.key === "cores" ? "results-icon.v1-beast-core" : "results-icon.v1-spirit-sand"));
      }
      const value = el(doc, "b", "", item.value);
      values.push(value);
      const label = el(doc, "span", "", art ? item.label.replace(" (keep", "\n(keep") : item.label);
      if (!art && item.key) {
        label.textContent = "";
        label.append(artImage("ic-results__icon", item.key === "cores" ? "results-icon.v1-beast-core" : "results-icon.v1-spirit-sand"), doc.createTextNode(item.label));
      }
      row.append(label, value);
      return row;
    }));
    return values;
  };

  const render = (world: World, outcome: Outcome, local: LocalState): void => {
    const map = options.keymap?.() ?? {};
    const hints = doc.documentElement?.dataset.keyHints !== "off";
    const prefix = (action: KeyAction) => hints ? keyCap(keyFor(action, map)) + " · " : "";
    setText(again, prefix("enter") + (outcome === "victory" ? "Play again" : "Retry"));
    setText(menu, prefix("escape") + "Menu");
    if (save) setText(save, prefix("item-1") + "Save replay");
    lower = outcome === "defeat" ? options.suggestLower?.() ?? null : null;
    if (lower !== null) {
      const label = PRESET_LABELS[lower];
      setText(hint, "Two defeats in a row. Try " + label + "? (Difficulty in the pause menu)");
      setText(lowerButton, prefix("item-2") + "Try " + label);
      body.append(hint);
      foot.append(lowerButton);
    } else {
      hint.remove();
      lowerButton.remove();
    }
    const learning = options.learning?.() ?? null;
    view = harvestView(world, seat, outcome, pendingStars, learning, local);
    setText(title, view.title);
    if (background && banner) {
      const look = outcome === "victory" ? "victory" : "defeat";
      background.setAttribute("src", asset(`results-bg.v1-${look}`));
      banner.setAttribute("src", asset(`results-banner.v1-${look}`));
      setShown(banner, outcome !== "retreat");
      title.classList.toggle("ic-results__accessible-title", outcome !== "retreat");
    }
    setText(stars, view.outcome === "victory" ? starText(view.stars) : "");
    setShown(stars, view.outcome === "victory");
    skipReveal();
    const rpgValues = lines(rpgCol, "Battle", view.rpg);
    // Rows 2–4: Beasts slain, Beast Cores, currency left. A loss or reduced motion shows them final at once.
    const reduced = !!(options.reduced?.() || doc.documentElement?.dataset.motion === "reduce" ||
      doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    if (outcome !== "defeat" && !reduced) {
      const { kills, kept, sand } = rewardCounts(world, seat, outcome);
      startTally(rpgValues.slice(2, 5), [kills, kept, sand], view.rpg.slice(2, 5).map(line => line.value));
    }
    lines(learnCol, "Learning", view.learning);
    if (learning !== null) renderWordBook(book, learning.book, options.speak && (word => { skipReveal(); options.speak?.(word); }));
    else book.replaceChildren();
    book.querySelectorAll?.("button").forEach(button => button.dataset.tier = "quiet");
    book.querySelectorAll?.("li, p, h3").forEach(row => row.setAttribute("data-row", ""));
    if (learning) cards.push(book);
    if (lower !== null) cards.push(hint);
    setShown(root, true);
    body.scrollTop = 0;
    reveal(reduced);
    again.focus?.({ preventScroll: true });
    open = true;
  };

  return {
    skipReveal,
    get revealing() { return root.dataset.revealing === "1"; },
    get view() {
      return view;
    },
    get isOpen() {
      return open;
    },
    handleLetter(): boolean {
      return false;
    },
    handleAction(action: KeyAction): boolean {
      if (action === "enter") act("again");
      else if (action === "escape") act("menu");
      else if (action === "item-1") saveReplay();
      else if (action === "item-2") tryLower();
      return true;
    },
    show(outcome: Outcome): void {
      pending = outcome;
    },
    hide(): void {
      endReveal(true);
      open = false;
      pending = null;
      setShown(root, false);
    },
    onEvents(events: readonly SimEvent[], _world: World): void {
      for (const event of events) {
        if (event.type === "victory") {
          pendingStars = event.stars;
          pending = "victory";
        } else if (event.type === "defeat") pending = "defeat";
      }
    },
    frame(world: World, info: FrameInfo): void {
      if (pending === null) return;
      const outcome = pending;
      pending = null;
      render(world, outcome, info.local);
    },
    dispose(): void {
      endReveal(true);
      stopEdges?.();
      root.remove();
    },
  };
}
