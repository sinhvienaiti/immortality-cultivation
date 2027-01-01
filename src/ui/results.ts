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
import { sceneRoot } from "./theme/paintings";
import { trackFocus, watchScrollEdges } from "./theme/art-css";
import { createShortScore } from "../app/short-score";
import { DAILY_TRIAL } from "../content/data/short-modes";
import { CURRENCY_NAME } from "./currency";
import type { FrameInfo, Presenter } from "../app/contracts";
import type { UiSound } from "../audio/hooks";
import type { KeyPanel } from "../app/input-router";
import type { MatchWord, WordBookEntry } from "../app/learning";
import { FLOW, THU_HACH, matchMode, type KeyAction } from "../content/rules";
import { nextBattle } from "../content/data/stage-m0a";
import type { LocalState, Preset, Replay, SimEvent, World } from "../content/types";
import { matchThuHach } from "../sim/economy";
import { paperSheet } from "./paper-ink";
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
  readonly longestChain?: number;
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
  let kept = wallet && !world.header?.activity ? matchThuHach(world, seat) : 0;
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
    { label: "Waves won", value: wavesHeld(world) + " / " + world.stage.waves.length },
    { label: "Beasts killed", value: uiNumber(kills) },
    { key: "cores", label: outcome === "victory" ? "Beast Cores" : "Beast Cores (" + THU_HACH.defeatKeepPct + "%)", value: uiNumber(kept) },
    { key: "gold", label: CURRENCY_NAME + " left", value: uiNumber(sand) },
  ];
  if (world.feel?.best) {
    const seconds = Math.floor(world.feel.bestTick / 60);
    const time = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    rpg.push({ label: "Best 5s · Wave " + world.feel.bestWave, value: world.feel.best + " kills at " + time });
  }
  const grades = world.stats?.grades ?? [0, 0, 0, 0, 0];
  const lines: HarvestLine[] = [{ label: "Words typed", value: uiNumber(world.stats?.words ?? 0) }];
  GRADE_NAMES.forEach((name, k) => lines.push({ label: name, value: uiNumber(grades[k] ?? 0) }));
  if (learning !== null) {
    lines.push({ label: "New words seen", value: uiNumber(learning.words.filter((word) => word.isNew).length) });
    lines.push({ label: "Mistyped words", value: uiNumber(learning.words.filter((word) => word.errors > 0 || word.sloppy).length) });
  }
  const title = outcome === "victory" ? survival ? "Results · Survived" : "Results · Pass defended" : outcome === "defeat" ? survival ? "Results · You fell" : "Results · Pass lost" : "Results · Retreated";
  const chain = world.souls?.[seat]?.chain;
  if (chain) lines.splice(1, 0, { label: "Longest chain", value: uiNumber(chain.longest) });
  return { ...(chain ? { longestChain: chain.longest } : {}), outcome, title, stars: outcome === "victory" ? survival ? starsFor(hp, hpMax) : stars : 0, rpg, learning: lines };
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
  readonly onWords?: (book: readonly WordBookEntry[]) => void;
  readonly onProgress?: (page: "goals" | "realm") => void;
  readonly continuing?: () => boolean;
  readonly journey?: () => string | undefined;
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
  const art = (import.meta.env.DEV || import.meta.env.MODE === "xa212") && new URLSearchParams(doc.defaultView?.location?.search ?? "").get("resultsArt") === "1";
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
  stars.setAttribute("role", "img");
  // The same alpha masks take the current ink when the player changes kit.
  function inkIcon(className: string, name: string) {
    const mark = el(doc, "span", className);
    mark.setAttribute("aria-hidden", "true");
    mark.style.setProperty("--mark", 'url("' + sceneRoot + name + '.webp")');
    return mark;
  }
  const lotuses = Array.from({ length: 3 }, () => inkIcon("ic-results__lotus", "lotus-empty"));
  const cols = el(doc, "div", "ic-results__cols");
  const rpgCol = el(doc, "div", "ic-results__col");
  const learnCol = el(doc, "div", "ic-results__col");
  cols.append(rpgCol, learnCol);
  const book = el(doc, "div", "ic-results__book");
  const foot = el(doc, "div", "ic-results__foot");
  const actionButton = (label: string, action: () => void, primary = false): HTMLButtonElement => {
    const tier = primary ? "primary" : "secondary";
    const button = el(doc, "button", (primary ? "ic-btn ic-btn--primary" : "ic-btn") + " cg-control cg-" + tier, label);
    button.type = "button";
    button.dataset.tier = tier;
    button.onmousedown = event => event.preventDefault();
    if (!art) button.onpointermove = event => {
      if (event.pointerType === "mouse" && doc.activeElement !== button) button.focus({ preventScroll: true });
    };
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
  const again = actionButton("", () => act("again"), true);
  const menu = actionButton("", () => act("menu"));
  foot.append(again, menu);
  const save = options.replay ? actionButton("", saveReplay) : null;
  if (save) foot.append(save);
  if (options.onProgress) for (const page of ["goals", "realm"] as const) {
    const button = actionButton("", () => options.onProgress?.(page));
    button.classList.add("ic-progress-link");
    const shortcut = page === "goals" ? "G" : "R";
    button.append(el(doc, "kbd", "ic-key-hint", shortcut), el(doc, "span", "", page === "goals" ? "Goals" : "Realm"));
    button.setAttribute("aria-keyshortcuts", shortcut);
    foot.append(button);
  }
  if (background && banner) root.append(background, banner);
  const hint = el(doc, "div", "ic-results__hint");
  const lowerButton = actionButton("", tryLower);
  const head = el(doc, "header", "ic-results__head");
  const body = el(doc, "div", "ic-results__body ic-content");
  const stopEdges = watchScrollEdges(body);
  head.append(title, stars);
  body.append(cols, book);
  // The full ledger retains the original rows, shortcuts and word audio.
  const summary = el(doc, "div", "ic-summary");
  const trialLine = el(doc, "strong");
  const metrics = el(doc, "div", "ic-summary__metrics");
  const beastCount = el(doc, "b");
  const newWords = el(doc, "div", "ic-summary__words");
  summary.append(metrics, newWords);
  let paper: ReturnType<typeof paperSheet> | undefined;
  const details = actionButton("Details", () => {
    expand(body.hidden === true);
    details.focus();
  });
  details.className += " ic-details";
  body.id = "ic-results-ledger-" + seat;
  details.setAttribute("aria-controls", body.id);
  function expand(show: boolean) {
    setShown(body, show);
    setShown(summary, !show);
    setText(details, show ? "Summary" : "Details");
    details.setAttribute("aria-expanded", String(show));
    body.scrollTop = 0;
  }
  if (!art) {
    root.addEventListener?.("keydown", event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "PageUp" && event.key !== "PageDown") return;
      const page = body.hidden ? summary : body;
      if (page.scrollHeight <= page.clientHeight) return;
      event.preventDefault();
      if (page.contains(doc.activeElement)) details.focus({ preventScroll: true });
      page.scrollTop += (event.key === "PageDown" ? 1 : -1) * Math.max(44, page.clientHeight - 56);
    });
    const painting = el(doc, "div", "ic-painting");
    painting.setAttribute("aria-hidden", "true");
    root.append(painting);
    head.append(details);
    root.append(head, summary, body, hint, foot);
  } else root.append(head, body, foot);
  host.append(root);

  let view: HarvestView | null = null;
  let pending: Outcome | null = null;
  let trial: ReturnType<typeof createShortScore> | undefined;
  let wave = 0;

  // Key events can be drained before their step ends, or several steps in one frame.
  // Count with the final phase of that tick, just like MatchRunner.score.afterStep.
  const typed: SimEvent[] = [];
  function flushTick() {
    if (wave) trial?.count("wave", wave, typed);
    typed.length = 0;
  }
  function countTrial(events: readonly SimEvent[], world: World) {
    const a = world.header?.activity;
    if (a?.id !== "daily-trial" && a?.id !== "twin-tide") return;
    trial ??= createShortScore(a, seat);
    for (const e of events) {
      if (e.type !== "word-complete" && e.type !== "phase") continue;
      if (typed.length && typed[0]!.tick !== e.tick) flushTick();
      if (e.type === "phase") wave = e.phase === "wave" ? e.wave : 0;
      else typed.push(e);
    }
    if (typed.length && typed[0]!.tick < world.tick) flushTick();
  }
  let pendingStars: 0 | 1 | 2 | 3 = 0;
  let open = false;

  // xa134 count-up: pending timers and the rows' final strings.
  let tallyTimers: ReturnType<typeof setTimeout>[] = [];
  let tallyRows: { cell: HTMLElement; final: string }[] = [];
  const paintCount = (cell: HTMLElement, text: string) => {
    setText(cell, text);
    if (!art && cell === tallyRows[0]?.cell) setText(beastCount, text);
  };
  const finishTally = (): void => {
    for (const timer of tallyTimers) clearTimeout(timer);
    tallyTimers = [];
    for (const row of tallyRows) paintCount(row.cell, row.final);
    tallyRows = [];
  };
  const startTally = (cells: readonly HTMLElement[], counts: readonly number[], finals: readonly string[]): void => {
    tallyRows = cells.map((cell, k) => ({ cell, final: finals[k]! }));
    counts.forEach((value, k) => {
      const cell = cells[k]!;
      paintCount(cell, uiNumber(0));
      for (const step of tallySteps(value, TALLY_ROW_MS, TALLY_ROW_TICKS)) {
        tallyTimers.push(setTimeout(() => {
          paintCount(cell, step.atMs === TALLY_ROW_MS ? finals[k]! : uiNumber(step.shown));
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
        const cores = item.key === "cores";
        label.append(inkIcon("ic-results__icon", cores ? "beast-core" : "spirit-sand"),
          doc.createTextNode(cores ? "Beast Cores" : item.label));
        if (cores && view?.outcome !== "victory") {
          label.append(el(doc, "small", "ic-penalty", "−" + (100 - THU_HACH.defeatKeepPct) + "% penalty"));
        }
        if (cores && item.value !== "0") value.dataset.tone = "up";
      }
      if (!art && item.value !== "0") {
        if (item.label === "Mistyped words" || item.label === "Sloppy") value.dataset.tone = "danger";
        if (item.label === "New words seen") value.dataset.tone = "learn";
      }
      row.append(label, value);
      return row;
    }));
    return values;
  };

  let againLabel = "";
  let displayedMap: Readonly<Record<string, string>> | undefined;
  let displayedHints = false;
  function syncKeys(force = false) {
    const map = options.keymap?.();
    const hints = doc.documentElement?.dataset.keyHints !== "off";
    if (!force && map === displayedMap && hints === displayedHints) return;
    displayedMap = map;
    displayedHints = hints;
    function shortcut(button: HTMLButtonElement, action: KeyAction, label: string) {
      const key = keyCap(keyFor(action, map ?? {}));
      button.setAttribute("aria-label", hints ? key + " · " + label : label);
      button.replaceChildren(...(hints ? [el(doc, "kbd", "ic-key-hint", key)] : []), el(doc, "span", "", label));
    }
    shortcut(again, "enter", againLabel);
    shortcut(menu, "escape", "Menu");
    if (save) shortcut(save, "item-1", "Save replay");
    if (lower !== null) shortcut(lowerButton, "item-2", "Try " + PRESET_LABELS[lower]);
  }

  const render = (world: World, outcome: Outcome, local: LocalState): void => {
    const score = trial?.result(outcome, wavesHeld(world));
    const won = score?.passed ?? (outcome === "victory");
    const lake = !art && !won && outcome === "retreat";
    const loss = !art && !won && outcome !== "retreat";
    againLabel = options.continuing?.() ? "Continue" : loss ? "Play again" : !won ? "Retry" : nextBattle(world.stage) ? "Next battle" : "Play again";
    lower = outcome === "defeat" ? options.suggestLower?.() ?? null : null;
    syncKeys(true);
    if (lower !== null) {
      const label = PRESET_LABELS[lower];
      setText(hint, "Lost twice? Try " + label + " for an easier run.");
      if (art) body.append(hint);
      else setShown(hint, true);
      foot.append(lowerButton);
    } else {
      if (art) hint.remove();
      else { setText(hint, ""); setShown(hint, false); }
      lowerButton.remove();
    }
    const learning = options.learning?.() ?? null;
    view = harvestView(world, seat, outcome, pendingStars, learning, local);
    if (score) {
      const a = score.activity;
      const detail = a.id === "daily-trial"
        ? [a.threshold + "%", "Seals " + score.seals + " / " + score.waves.length, a.practiceOnly && DAILY_TRIAL.text.history]
        : score.waves.map((w, i) => "Wave " + (i + 1) + " · " + w.slots.length + (w.slots.length === 1 ? " slot" : " slots"));
      view = { ...view, title: "Results · " + score.message, stars: won ? view.stars : 0 };
      setText(trialLine, [...detail, a.id === "daily-trial" && a.practiceOnly ? null : score.title].filter(Boolean).join(" · "));
    }
    skipReveal();
    setText(title, art ? view.title : view.title.replace(/^Results · /, ""));
    if (!art) {
      root.dataset.scene = won ? "win" : outcome === "retreat" ? "pause" : "lose";
      if (loss) {
        root.dataset.lossStart = String(performance.timeOrigin + performance.now());
        root.dataset.stillLoss = String(!!options.reduced?.());
        title.dataset.long = String(title.textContent!.length > 20);
      }
      if (lake) {
        root.dataset.lakeStart = String(performance.timeOrigin + performance.now());
        root.dataset.stillLake = String(!!options.reduced?.());
        title.dataset.long = String(title.textContent!.length > 18);
      }
      paper?.close();
      paper = paperSheet(root, "results", options.onProgress || options.onWords ? page => {
        if ((page === "goals" || page === "realm") && options.onProgress) return () => options.onProgress?.(page);
        if (page === "words" && learning && options.onWords) return () => options.onWords?.(learning.book);
        return "Unavailable";
      } : undefined, loss ? 2 : won ? 5 : 6);
      paper.open();
      root.setAttribute("aria-label", view.title);
      expand(false);
      const highlights = [view.rpg[1]!, view.learning[0]!, view.rpg[2]!];
      metrics.replaceChildren(...highlights.map((item, index) => {
        const stat = el(doc, "div", "ic-summary__stat");
        if (index === 1) stat.dataset.score = "true";
        const value = index === 2 ? beastCount : el(doc, "b");
        setText(value, item.value);
        if ((loss || lake) && item.value.length > 5) value.dataset.wide = "";
        else delete value.dataset.wide;
        stat.append(el(doc, "span", "", item.label), value);
        return stat;
      }));
      const words = learning?.words.filter(word => word.isNew) ?? [];
      const names = words.slice(0, 4).map(word => word.text);
      if (words.length > names.length) names.push("+" + (words.length - names.length));
      newWords.replaceChildren(el(doc, "strong", "", "New words (" + words.length + ")"));
      if (view.longestChain !== undefined) newWords.prepend(el(doc, "strong", "", "Longest chain " + uiNumber(view.longestChain)));
      if (names.length) newWords.append(el(doc, "span", "", names.join("  ·  ")));
    }
    if (score) (art ? body : newWords).prepend(trialLine);
    const journey = options.journey?.();
    if (journey) {
      if (art) body.append(el(doc, "strong", "", journey));
      else newWords.prepend(el(doc, "strong", "", journey));
    }
    if (background && banner) {
      const look = won ? "victory" : "defeat";
      background.setAttribute("src", asset(`results-bg.v1-${look}`));
      banner.setAttribute("src", asset(`results-banner.v1-${look}`));
      setShown(banner, !score && outcome !== "retreat");
      title.classList.toggle("ic-results__accessible-title", !score && outcome !== "retreat");
    }
    const showStars = won;
    if (showStars) {
      const rank = view.stars;
      stars.setAttribute("aria-label", `Stars: ${rank} of 3`);
      lotuses.forEach((mark, i) => {
        mark.dataset.earned = String(i < rank);
        mark.style.setProperty("--mark", 'url("' + sceneRoot + (i < rank ? "lotus-full" : "lotus-empty") + '.webp")');
      });
      stars.replaceChildren(...lotuses);
    } else {
      stars.removeAttribute("aria-label");
      stars.replaceChildren();
    }
    setShown(stars, showStars);
    const rpgValues = lines(rpgCol, world.souls ? "Classic · Souls" : "Battle", view.rpg);
    // Rows 2–4: Beasts slain, Beast Cores, currency left. A loss or reduced motion shows them final at once.
    const reduced = !!(options.reduced?.() || doc.documentElement?.dataset.motion === "reduce" ||
      doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    if (!lake && !loss && outcome !== "defeat" && !reduced) {
      const { kills, kept, sand } = rewardCounts(world, seat, outcome);
      const counts = [kills, kept, sand];
      const end = 2 + counts.length;
      startTally(rpgValues.slice(2, end), counts, view.rpg.slice(2, end).map(line => line.value));
    }
    lines(learnCol, "Learning", view.learning);
    if (learning !== null) renderWordBook(book, learning.book, options.speak && (word => { skipReveal(); options.speak?.(word); }));
    else book.replaceChildren();
    if (learning) cards.push(book);
    if (lower !== null) cards.push(hint);
    setShown(root, true);
    body.scrollTop = 0;
    if (loss || lake) {
      // Never set data-revealing here. The input router consumes the first
      // shortcut during the normal victory tally. Keep all rows interactive.
      cards.length = 0;
      if (!reduced) {
        const nav = root.querySelector?.<HTMLElement>(".pi-nav");
        for (const [index, node] of [head, summary, nav, hint, foot].entries()) {
          const animation = node?.animate?.([
            { opacity:0, transform:"translateY(7px)" }, { opacity:1, transform:"none" },
          ], { delay:lake ? 1410 + index * 70 : 1370 + index * 65, duration:lake ? 420 : 410, easing:"ease-out", fill:"backwards" });
          if (animation) animations.push(animation);
        }
      }
    } else reveal(reduced);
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
      paper?.close();
      open = false;
      pending = null;
      setShown(root, false);
    },
    onEvents(events: readonly SimEvent[], world: World): void {
      countTrial(events, world);
      for (const event of events) {
        if (event.type === "victory") {
          pendingStars = event.stars;
          pending = "victory";
        } else if (event.type === "defeat") pending = "defeat";
      }
    },
    frame(world: World, info: FrameInfo): void {
      if (pending === null) {
        if (open) syncKeys();
        return;
      }
      const outcome = pending;
      pending = null;
      render(world, outcome, info.local);
    },
    dispose(): void {
      endReveal(true);
      paper?.close();
      stopEdges?.();
      root.remove();
    },
  };
}
