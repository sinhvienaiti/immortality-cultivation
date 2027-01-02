/**
 * The page of the mode: one engine, one event stream. Keys go in with their
 * own timestamps and the line is painted inside the key handler, so a key is
 * on screen in the next frame; HUD and rewards only listen to the events.
 */
import { isComposingKey, vietnameseInputSign } from "../../kit/input/keys";
import { RngStream } from "../../kit/platform/rng";
import type { ScriptureHost, ScriptureResult } from "../contract";
import { loadLesson, loadLessons, loadPassages, loadShelf, loadWords, type Lesson, type Passage } from "../data/load";
import { loadGlosses } from "../data/gloss";
import { FALLBACK_TEXT } from "../data/fallback";
import { CHEST_LOOKS, lookOf, PAGES } from "../data/treasures";
import { learningEvents, Learning } from "../learn";
import type { ScriptureMode } from "../contract";
import { CHASE, CUSTOM, FLEE, LINE_CHARS, MORE, REVIEW, REST_REMINDER_MS, SPECIAL } from "../rules";
import { Engine, type EngineEvent, type EngineInput, type Erase, type Outcome, type Reason, type RunSummary, type StopOn } from "../sim/engine";
import { chestOptions, nextGoal, type ChestOption } from "../sim/reward";
import { dueWords, outcomes, reviewable, reviewPage, reviewShare } from "../sim/review";
import { clozePage, findPage, orderPage, type Special, type SpecialKind } from "../sim/special";
import { bare, drawFromBag, dressWords, randomWords, shuffled, textIdOf, toWords } from "../sim/texts";
import { compose, EnglishWord, isPlain, toVietnameseWords } from "../sim/vietnamese";
import { emptyBag, kindOf, loadSave, moreAt, noteWords, PLACES, playedOnce, practiceOf, recordRun, recordScore, repeatAt, scoreKind, takeChest, THEMES, usualWpm, writeSave, type Options, type PlayMode, type RunNews, type ScoreNews } from "../store";
import { ChestView, inkLine, noChest, optionName } from "./chest";
import { Companion } from "./companion";
import { button, el, setText } from "./dom";
import { LetterEffects } from "./effects";
import { FreeLine } from "./free";
import { HistoryPanel } from "./history";
import { KeyboardRow } from "./keyboard";
import { LineView } from "./line";
import { MeaningRow } from "./meaning";
import { goalText, Meter } from "./meter";
import { pieces, Reader } from "./reader";
import { QuickBar } from "./quick";
import { resultsView } from "./results";
import { SettingsPanel, type Tab } from "./settings";
import { KeySounds } from "./sound";
import { ICONS, signed } from "./icons";
import { Picker, swatch } from "./picker";
import { FONT_NAMES, nextTheme, themeName, themeOf, wear } from "./themes";
import { Tiles } from "./tiles";
import { setUnits, speedText, unitName } from "./units";
import "./style.css";

const OFFLINE = "The library did not load. This is the page kept inside the game.";
const NOTHING_DUE = "Nothing to review today. Words you slip on wait here; this page is fresh.";
const TELEX = "Type it in Telex or VNI, marks in any order. Your Vietnamese keyboard may be on or off.";
const SPECIALS: Record<SpecialKind, { readonly name: string; readonly about: string }> = {
  recall: { name: "recall", about: "Write the English word for each meaning. → shows a letter." },
  listen: { name: "listen", about: "Write the words you hear. ← says the word again, Ctrl shows its meaning, → shows a letter." },
  cloze: { name: "fill the gaps", about: "Find the missing words. The meaning under the line is your clue, and → shows a letter." },
  order: { name: "order the words", about: "Put the words below in order. → shows a letter." },
};
/** UniKey rewrites a word with Backspaces and letters in one burst; the pieces of it arrive closer together than this. */
const BURST_MS = 20;
/** Keys typed past the bell must not press anything on the results. */
const RESULT_GUARD_MS = 700;
const QUICK_NAMES = { Escape: "Esc", Tab: "Tab", Enter: "Enter" } as const;
/** The chase in one line over the numbers. */
const chaseLine = (outcome: Outcome, metres: number): string => ({
  won: "You caught the bandit and won the lady back.",
  away: "The bandit got away, " + metres + " m ahead. Type a little faster than usual to catch him.",
  caught: "The swordsman caught you and took the lady back.",
  free: "You got away with " + metres + " m to spare.",
})[outcome];
/** Why a page ended early, in the player's own terms. */
const endedLine = (reason: Reason, options: Options): string => ({
  key: "A Master page ends at the first wrong key.",
  word: "An Expert page ends at the first wrong word.",
  speed: "You asked the page to end below " + speedText(options.minWpm) + " " + unitName() + ".",
  burst: "A word fell below " + speedText(options.minBurst) + " " + unitName() + ".",
  accuracy: "You asked the page to end below " + options.minAccuracy + "% accuracy.",
})[reason] + " What you wrote before it still counts.";
/** Words made for a time run: more than 300 WPM can use. */
const WORDS_PER_SECOND = 5;

interface Source { readonly key: string; readonly passages: readonly Passage[]; readonly pool: readonly string[]; readonly offline: boolean }
/** One page apart from the chosen mode: due words, the slips of the last page, or a special page. */
type Side = { readonly k: "review" } | { readonly k: "retype"; readonly words: readonly string[] } | { readonly k: "special"; readonly kind: SpecialKind };
/** What a page is made of. */
interface Plan { mode: ScriptureMode; words: readonly string[]; size: number; textId: string | null; kind: string; bonus: number; about: string; vietnamese: boolean; special: Special | null; passage: string; lesson?: { id: number; part: number } }
/** A page with words to find; null when this text has none that fit. */
type Hard = { readonly special: Special; readonly textId: string; readonly passage: string } | null;
/** Ctrl held longer than this asks for a meaning, not for a drink. */
const TAP_MS = 350;
const MOST_ROWS = 14;
// Physical key positions. B, Y, 6, Space and unfamiliar keys accept either Shift.
const LEFT_HAND = /^(?:Key[QWERTASDFGZXCV]|Digit[1-5]|Backquote|IntlBackslash)$/;
const RIGHT_HAND = /^(?:Key[UIOPHJKLNM]|Digit[7890]|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/;
const key = (...parts: readonly (Node | string)[]) => el("span", "sa-key", ...parts.map((part) => (typeof part === "string" ? el("kbd", "", part) : part)));

export function mountScripture(root: HTMLElement, host: ScriptureHost): { dispose(): void } {
  const save = loadSave();
  const random = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const abort = new AbortController();
  const { signal } = abort;

  const line = new LineView();
  const effects = new LetterEffects(line);
  line.onLift = (px, side) => effects.lift(px, side);
  const free = new FreeLine();
  const tiles = new Tiles();
  const keyboard = new KeyboardRow();
  const meaning = new MeaningRow();
  const sounds = new KeySounds();
  const learning = new Learning();
  const app = el("div", "sa");
  const meter = new Meter(app);
  const veilText = el("p");
  const veil = el("div", "sa-veil", veilText);
  const finaleTitle = el("strong");
  const finaleText = el("span");
  const finale = el("div", "sa-finale", finaleTitle, finaleText);
  finale.hidden = true;
  finale.setAttribute("role", "status");
  /** The last scene is playing; the results wait behind it. */
  let waiting: { show(): void; timer: ReturnType<typeof setTimeout> } | null = null;
  /** Takes the typing on Vietnamese pages: an input method writes only into a field. */
  const ime = el("input", "sa-ime");
  ime.setAttribute("aria-label", "Type the page here");
  for (const name of ["autocomplete", "autocorrect", "autocapitalize"]) ime.setAttribute(name, "off");
  ime.spellcheck = false;
  const caps = el("p", "sa-caps", "Caps Lock is on");
  caps.hidden = true;
  const stage = el("div", "sa-stage", meter.aura, effects.canvas, meter.root, line.root, free.root, meaning.root, tiles.root, ime, caps, veil, finale);
  stage.tabIndex = 0;
  stage.setAttribute("role", "group");
  const room = el("div", "sa-room");
  const companion = new Companion(app, room);
  const field = el("div", "sa-field", stage, keyboard.root, room);
  const spoken = el("p", "sa-spoken");
  const again = button("sa-quiet-button sa-again", "New page", () => { if (side !== null && side.k !== "review") side = null; start(); });
  const note = el("p", "sa-message");
  note.setAttribute("role", "status");
  const reader = new Reader((text) => setText(note, text));
  const keys = el("span", "sa-keys");
  const quick = new QuickBar((change) => { Object.assign(save.options, change); side = null; store(); begin(); }, () => openSettings());
  const top = el("header", "sa-top", el("h1", "", "Scripture Ascent"), quick.root,
    el("div", "", signed("history", button("sa-quiet-button", "History", openHistory)), signed("settings", button("sa-quiet-button", "Settings", () => openSettings()))));
  const themeText = el("span");
  const fontText = el("span");
  const themeButton = signed("theme", button("sa-quiet-button", "", tryThemes));
  const fontButton = signed("text", button("sa-quiet-button", "", tryFonts));
  themeButton.append(themeText);
  fontButton.append(fontText);
  signed("again", again);
  const foot = el("footer", "sa-foot", again, keys, themeButton, fontButton);
  const write = el("main", "sa-write", top, field, spoken, note, foot);
  const sky = el("div", "sa-sky");
  sky.setAttribute("aria-hidden", "true");
  const results = el("main", "sa-end");
  results.tabIndex = -1;
  app.append(sky, write, results, meter.streaks);
  const settings = new SettingsPanel({
    changed: () => { look(); store(); },
    sounds,
    heard: () => { sounds.wake(); sounds.set(save.options.sound, save.options.volume, true); store(); },
    worn: (kind, id) => { save.worn[kind] = id; look(); store(); },
    close: closeSettings,
    history: openHistory,
    gameSettings: () => host.openSettings(),
    exit: () => { settings.hide(); host.exit(); },
  });
  const history = new HistoryPanel(() => {
    if (disposed || settings.open) return;
    syncCompanion();
    if (view === "end") results.focus({ preventScroll: true }); else { focusLine(); veilNow(); }
  });
  const picker = new Picker(() => { if (disposed) return; syncCompanion(); if (view === "write") { focusLine(); veilNow(); } });
  /** Something lies over the page. */
  const covered = () => settings.open || history.open || picker.open;
  app.style.setProperty("--icons", "url(" + JSON.stringify(import.meta.env.BASE_URL + ICONS) + ")");
  app.append(settings.dialog, history.dialog, picker.dialog);
  root.append(app);

  let engine: Engine | null = null;
  let source: Source | null = null;
  let view: "write" | "end" = "write";
  let seed = 0;
  let rate = 1;
  let settled: Engine | null = null;
  let endedAt = 0;
  let chest: ChestView | null = null;
  /** Wall clock: when this sitting began, when its last page ended, whether the rest was mentioned. */
  let sitting = { from: 0, last: 0, told: false };
  let frame = 0;
  let disposed = false;
  /** One line for the next page's message row. */
  let news = "";
  let side: Side | null = null;
  let plan: Plan | null = null;
  /** What the page on screen was made with (signature()). */
  let made = "";
  /** Ordinary pages since the last special one, and which comes next. */
  let special = { since: 0, next: "cloze" as SpecialKind };
  let lessons: readonly Lesson[] = [];
  /** Words the portal says are due, less the ones typed clean since. */
  let portalDue: readonly string[] = [];
  let portalAsked: Promise<void> | null = null;
  let portalReady = false;
  let request = 0;
  let composingWord = false;
  const shifts = new Set<string>();
  /** Word under the mouse, and whether Ctrl is held: both can call up a meaning. */
  let pointed: number | null = null;
  let held = false;
  /** When Ctrl went down with no other key since: let go at once, it drinks the gourd. */
  let tapped: number | null = null;
  /** Speed of the pace caret, or null. */
  let pace: number | null = null;
  /** The speed of the run this page repeats, or null. */
  let rerun: number | null = null;
  /** This page has said that its time is nearly up. */
  let warned = false;
  /** Places of a listening page heard again. */
  const replayed = new Set<number>();

  const store = () => writeSave(save);

  /** Finished pages move the road on to the next place; the day picks the first. */
  let pages = new Date().getDate();
  const placeNow = () => (save.options.place === "change" ? PLACES[pages % PLACES.length]! : save.options.place);

  function syncCompanion(): void {
    const visible = view === "write" && engine !== null;
    if (view === "end" || !engine?.started) companion.at(placeNow());
    const between = view === "end" && save.options.swordsman;
    companion.says(save.options.talk);
    companion.sync(visible ? save.options.swordsman : false, covered(), between);
  }

  function openHistory(): void {
    history.show(save.runs);
    syncCompanion();
  }

  /** Themes and fonts are tried on over the page itself; what was there comes back when none is taken. */
  function tryOn(kind: "theme" | "font", name: string, items: Parameters<Picker["show"]>[1], taken: () => void): void {
    const { options } = save;
    calm(false);
    feed({ k: "blur", t: performance.now() });
    const wear = (id: string) => { Object.assign(options, { [kind]: id }); look(); };
    picker.show(name, items, options[kind], wear, (id) => { wear(id); store(); taken(); });
    syncCompanion();
  }
  function tryThemes(): void {
    const { options } = save;
    const before = options.theme;
    tryOn("theme", "Find a theme", THEMES.map((id) => ({ id, name: themeName(id), dress: (row) => { const dots = swatch(); wear(dots, themeOf({ theme: id, colors: options.colors }, dark.matches)); row.append(dots); } })),
      () => { if (options.theme === "own" && before !== "own") openSettings("Theme"); });
  }
  function tryFonts(): void {
    const { options } = save;
    const before = options.font;
    tryOn("font", "Find a font", Object.entries(FONT_NAMES).map(([id, text]) => ({ id, name: text, dress: (row) => { row.dataset.font = id; row.classList.add("sa-face"); } })),
      () => { if (options.font === "own" && before !== "own") openSettings("Text"); });
  }

  function look(): void {
    const { options } = save;
    app.style.setProperty("--sa-scale", String(options.textSize / 100));
    app.dataset.motion = options.motion === "system" ? (reduced.matches ? "reduce" : "full") : options.motion;
    const worn = themeOf(options, dark.matches);
    wear(app, options.swap ? { ...worn, typed: worn.later, later: worn.typed } : worn);
    app.dataset.backdrop = options.backdrop;
    // Colours of the player's own are not painted over by an ink.
    app.dataset.ink = options.theme === "own" || options.swap ? "" : save.worn.ink;
    app.dataset.shape = options.caret;
    app.dataset.paceShape = options.paceShape === "same" ? (options.caret === "off" ? "bar" : options.caret) : options.paceShape;
    app.dataset.tape = line.tape = options.tape;
    keyboard.set(options);
    app.dataset.typos = options.typos;
    app.dataset.caret = save.worn.caret;
    app.dataset.aura = save.worn.aura;
    app.dataset.blind = options.blind ? "on" : "off";
    app.dataset.lift = options.lift;
    app.dataset.figure = options.swordsman ? "on" : "off";
    syncCompanion();
    app.dataset.font = options.font;
    app.dataset.weight = options.weight;
    app.style.setProperty("--own-font", options.fontName === "" ? "var(--body)" : '"' + options.fontName + '"');
    setText(themeText, worn.name);
    themeButton.setAttribute("aria-label", "Theme: " + worn.name);
    setText(fontText, options.font === "own" && options.fontName !== "" ? options.fontName : FONT_NAMES[options.font]);
    fontButton.setAttribute("aria-label", "Font: " + fontText.textContent);
    app.dataset.glide = options.glide;
    app.dataset.highlight = options.highlight;
    app.dataset.done = options.done;
    app.dataset.numberSize = options.numberSize;
    app.dataset.wordSpeed = options.wordSpeed ? "on" : "off";
    app.dataset.leftStyle = options.leftStyle;
    app.dataset.width = options.width;
    app.dataset.extra = options.extra ? "on" : "off";
    app.style.setProperty("--sa-scenery", String(options.scenery / 100));
    keys.hidden = !options.hints;
    if (!options.caps) caps.hidden = true;
    setUnits(options);
    meter.live(options);
    if (engine !== null) meter.paint();
    hints();
    effects.choose(options.effect, options.blind ? "off" : options.strength, app.dataset.motion === "reduce");
    quick.render(options, lessons.length > 0 || options.mode === "everyday");
    setPace();
    layLine();
    guide();
    sounds.set(options.sound, options.volume);
    explain();
  }

  /** The pace caret's speed for the page on screen; words to find have no pace to keep. */
  function setPace(): void {
    const wish = save.options.pace;
    if (rerun !== null && save.options.paceRepeat && plan?.special === null && plan.mode !== "zen") { pace = rerun; return; }
    pace = plan === null || plan.special !== null || plan.mode === "zen" || wish === "off" ? null : wish === "own" ? save.options.paceWpm : wish === "best" ? save.best[plan.kind] ?? null
      : wish === "last" ? save.runs.filter((run) => run.kind === plan!.kind).at(-1)?.wpm ?? null : usualWpm(save, plan.kind);
  }

  // ── Runs ──────────────────────────────────────────────────────────────────

  const playMode = (): PlayMode => (side === null ? save.options.mode : side.k === "special" ? "passage" : "review");
  const sourceKey = () => {
    const { options } = save;
    const mode = playMode();
    return mode === "custom" || mode === "zen" ? "none" : mode === "everyday" ? "e" + options.lesson : mode === "passage" ? "p" + options.passageLevel
      : options.source === "level" ? "w" + options.wordLevel : options.source + ":" + options[options.source];
  };
  const own = () => (save.options.textLanguage === "vi" ? toVietnameseWords(save.text) : toWords(save.text)).slice(0, CUSTOM.words);
  const nextPassage = () => save.lessons[save.options.lesson] ?? 0;
  /** Everything that, once changed, needs another page. */
  const signature = () => {
    const { options } = save;
    const mode = playMode();
    return JSON.stringify([mode, side?.k, sourceKey(), options.stop, options.fix, options.mistakes, options.letters, options.strict, options.erase, options.minWpm, options.minAccuracy, practiceOf(options, mode), options.difficulty, options.chase, options.role, options.hunter,
      options.quickEnd, options.minBurst, options.wipe, options.oppositeShift,
      mode === "time" ? options.time : mode === "words" ? options.words : mode === "custom" ? [options.textLanguage, options.order, textIdOf(own())] : mode === "everyday" ? nextPassage() : 0,
      (mode === "time" || mode === "words") && [options.punctuation, options.numbers]]);
  };
  /** A chase nobody can see any more must not go on; a page without one is kept. */
  const unseen = () => (engine?.config.chase === true || engine?.config.flee !== undefined)
    && (save.options.blind || !save.options.swordsman || app.dataset.motion === "reduce");
  const vietnamese = () => plan?.vietnamese === true;
  const onLine = () => stage.contains(document.activeElement);
  const focusLine = () => (vietnamese() ? ime : stage).focus({ preventScroll: true });
  const due = () => [...new Set([...dueWords(save.review, Date.now()), ...portalDue])];

  async function prepare(): Promise<void> {
    const ticket = ++request;
    const key = sourceKey();
    const stale = () => disposed || ticket !== request || key !== sourceKey();
    if (source?.key !== key || source.offline) {
      const { options } = save;
      const mode = playMode();
      let passages: readonly Passage[] = [];
      let pool: readonly string[] = [];
      let offline = false;
      if (mode === "everyday") {
        lessons = await loadLessons();
        if (stale()) return;
        const lesson = lessons.find((item) => item.id === options.lesson) ?? lessons[0];
        const got = lesson === undefined ? [] : (await loadLesson(lesson.id)).items;
        if (stale()) return;
        if (got.length === 0) {
          options.mode = "time";
          news = "The Everyday lessons are not on this server. Here is a page of words instead.";
          return prepare();
        }
        options.lesson = lesson!.id;
        source = { key: sourceKey(), passages: got, pool, offline };
        return start();
      }
      if (mode === "passage") ({ items: passages, offline } = await loadPassages(options.passageLevel));
      else if (key !== "none") ({ items: pool, offline } = await (options.source === "level" ? loadWords(options.wordLevel) : loadShelf(options.source, options[options.source])));
      if (stale()) return;
      source = { key, offline, passages, pool };
    }
    if (playMode() === "review") await (portalAsked ??= learning.due().then((words) => { portalDue = words; portalReady = true; }));
    if (stale()) return;
    start();
  }

  /** The words and rules of the next page. */
  function planPage(mode: PlayMode, from: Source, next: boolean, rng: RngStream): Plan {
    const { options } = save;
    const page = (over: Partial<Plan> & { words: readonly string[]; mode: ScriptureMode }): Plan =>
      ({ size: over.words.length, textId: null, kind: kindOf(over.mode, over.words.length), bonus: 1, about: "", vietnamese: false, special: null, passage: "", ...over });
    const found = (kind: SpecialKind): Hard => {
      for (const { id, words, targets } of shuffled(from.passages, rng)) {
        const special = kind === "cloze" ? clozePage(words, targets, rng) : orderPage(words, rng);
        if (special !== null) return { special, textId: kind + ":" + id + ":" + textIdOf(special.words), passage: id };
      }
      return null;
    };
    const practice = practiceOf(options, mode);
    const wanted = side?.k === "special" ? side.kind : mode === "passage" ? practice : null;
    if (wanted !== null) {
      const hard = found(wanted);
      if (hard !== null) return page({ mode: "passage", words: hard.special.words, kind: wanted, about: (side === null ? "" : "A special page. ") + SPECIALS[wanted].about, ...hard });
      if (side !== null) { side = null; return planPage("passage", from, next, rng); }
    }
    /** Random words as the chosen practice has them; the built-in words have no meanings to find them by. */
    const worked = (over: Partial<Plan> & { words: readonly string[]; mode: ScriptureMode }): Plan =>
      page(side?.k === "retype" || from.offline || (practice !== "recall" && practice !== "listen") ? over : { ...over, kind: practice, special: findPage(practice, over.words), about: [over.about, SPECIALS[practice].about].filter(Boolean).join(" ") });
    if (mode === "zen") return page({ mode, words: [], about: "Write whatever you like. Enter ends the page." });
    if (mode === "everyday") {
      let at = nextPassage();
      if (at >= from.passages.length) at = 0;
      save.lessons[options.lesson] = at;
      const { id, words, title } = from.passages[at]!;
      return page({ mode: "passage", words, textId: id, kind: "everyday", lesson: { id: options.lesson, part: at }, vietnamese: true, about: title + " · " + (at + 1) + " of " + from.passages.length + ". " + TELEX });
    }
    if (mode === "passage") {
      const ids = from.passages.map((item) => item.id);
      const current = plan?.textId;
      let id = current !== null && current !== undefined && ids.includes(current) && !next ? current : null;
      if (id === null) {
        const drawn = drawFromBag(ids, save.bags[from.key] ?? emptyBag, rng);
        save.bags[from.key] = drawn.bag;
        id = drawn.id;
        store();
      }
      return page({ mode, words: from.passages.find((item) => item.id === id)!.words, textId: id });
    }
    if (mode === "custom") {
      const text = own();
      const words = options.order === "shuffled" ? shuffled(text, rng) : text;
      const vi = options.textLanguage === "vi";
      return page({ mode, words, textId: textIdOf(text), kind: vi ? "custom-vi" : "custom", vietnamese: vi, about: vi ? TELEX : "" });
    }
    if (mode === "review") {
      const back = side?.k === "retype" ? side.words : due();
      // A small shelf can be entirely due. Keep the two passes and fill only the spare places.
      const pool = back.length * 2 < REVIEW.minWords && from.pool.every(word => back.includes(word))
        ? toWords(FALLBACK_TEXT).map(bare).filter(reviewable) : from.pool;
      return worked({ mode, words: reviewPage(back, pool, rng), bonus: 1 + REVIEW.bonus * reviewShare(back.length), about: back.length === 0 ? NOTHING_DUE : "" });
    }
    const size = mode === "time" ? options.time : options.words;
    const plain = randomWords(from.pool, mode === "time" ? options.time * WORDS_PER_SECOND : options.words, rng);
    const words = practice === null || from.offline ? dressWords(plain, options, rng) : plain;
    return worked({ mode, words, size, kind: kindOf(mode, size, options) });
  }

  /** A page for choices just made: another source may have to load first. */
  function begin(): void {
    if (save.options.mode === "custom" && own().length === 0) { quick.render(save.options, lessons.length > 0); return openSettings(); }
    start();
  }

  /** The keys that do something on this page. */
  function hints(): void {
    if (plan === null) return;
    const kind = plan.special?.kind;
    keys.replaceChildren(...(plan.mode === "zen" ? [key("Enter", el("span", "", "finish"))] : []), ...(kind === "listen" ? [key("←", el("span", "", "hear again"))] : []), ...(kind !== undefined ? [key("→", el("span", "", "show a letter"))] : []),
      quickKey() === null ? key("Tab", "Enter", el("span", "", "new page")) : key(QUICK_NAMES[quickKey()!], el("span", "", "new page")), key(settingsKey() === "Tab" ? "Tab" : "Esc", el("span", "", "settings")));
  }

  /** The key that starts a new page by itself. On a Zen page Enter is the end of it. */
  function quickKey(): "Escape" | "Tab" | "Enter" | null {
    const { quick } = save.options;
    if (quick === "enter") return view !== "end" && plan?.mode === "zen" ? null : "Enter";
    return quick === "esc" ? "Escape" : quick === "tab" ? "Tab" : null;
  }
  const settingsKey = () => (save.options.quick === "esc" ? "Tab" : "Escape");

  /** What Backspace may do: where the page waits for a correction, it has to work. */
  function eraseOf(stop: StopOn): Erase {
    const { erase, fix } = save.options;
    return erase === "off" && (vietnamese() || plan?.mode === "zen" || stop === "word" || (stop === "letter" && fix === "back" && plan?.special === null)) ? "here" : erase;
  }

  /** The words just typed, once more. */
  function same(): void {
    if (plan === null || source === null) return start();
    plan = { ...plan, textId: plan.textId ?? textIdOf(plan.words) };
    playedOnce(save, plan.textId!, Date.now());
    start(false, true);
    rerun = save.runs.at(-1)?.wpm ?? null;
    setPace();
  }

  /** A new run on the spot: everything it needs is already in memory. `next`: draw another passage. `kept`: the page as it is. */
  function start(next = false, kept = false): void {
    request += 1;
    if (next && playMode() === "everyday" && source?.key === sourceKey() && nextPassage() >= source.passages.length) {
      // The lesson is finished: on to the one after it, or back to the first.
      save.lessons[save.options.lesson] = 0;
      save.options.lesson = (lessons[lessons.findIndex((item) => item.id === save.options.lesson) + 1] ?? lessons[0]!).id;
      store();
    }
    const mode = kept && plan ? plan.mode : playMode();
    if (source === null || (!kept && (source.key !== sourceKey() || (mode === "review" && !portalReady)))) return void prepare();
    settleWords();
    const { options } = save;
    const now = Date.now();
    if (now - Math.max(sitting.last, sitting.from) > MORE.restMs) sitting = { from: now, last: now, told: false };
    claim(chest?.selected ?? 0);
    chest = null;
    seed = random();
    const rng = new RngStream(seed);
    if (!kept || plan === null) {
      plan = planPage(mode, source, next, rng);
      const { letters } = options;
      if (letters !== "written" && plan.special === null && !plan.vietnamese) plan.words = plan.words.map((word) => (letters === "upper" ? word.toUpperCase() : word.toLowerCase()));
    }
    const { special: hard, kind } = plan;
    made = signature();
    rate = repeatAt(save, plan.textId, now);
    // An input method has already written the letter: it can be held at the word, not at the letter.
    const stop = hard !== null ? "letter" : plan.vietnamese && options.stop === "letter" ? "word" : options.stop;
    const usual = usualWpm(save, kind);
    const road = hard === null && mode !== "zen" && !options.blind && companion.lively(options.swordsman);
    const flee = road && options.role === "bandit" ? { flee: options.hunter || Math.round(Math.min(FLEE.wpm[1], Math.max(FLEE.wpm[0], usual ?? CHASE.firstWpm))) } : {};
    const chase = road && options.role === "swordsman" && options.chase;
    const copied = hard === null && mode !== "zen";
    engine = new Engine({ seed, chase, ...flee, mode: plan.mode, size: plan.size, textId: plan.textId, words: plan.words, usual, more: moreAt(save, now), repeat: rate, bonus: plan.bonus,
      strict: copied && !plan.vietnamese && options.strict, erase: eraseOf(stop), minWpm: copied ? options.minWpm : 0, minAccuracy: copied ? options.minAccuracy : 0,
      quickEnd: copied && !plan.vietnamese && mode !== "time" && stop === "off" && options.quickEnd,
      minBurst: copied ? options.minBurst : 0, wipe: copied && !plan.vietnamese && options.wipe,
      stop: mode === "zen" ? "off" : stop, mistakes: options.mistakes, fix: hard !== null ? "retype" : options.fix, difficulty: hard !== null || mode === "zen" ? "normal" : options.difficulty, vietnamese: plan.vietnamese });
    curtain();
    view = "write";
    app.dataset.view = view;
    companion.reset();
    companion.at(placeNow());
    companion.progress(engine);
    syncCompanion();
    results.replaceChildren();
    app.dataset.page = plan.vietnamese ? "vietnamese" : hard?.kind ?? (mode === "zen" ? "zen" : "");
    spoken.textContent = plan.words.map((word, i) => (hard?.hidden.has(i) === true ? "blank" : word)).join(" ");
    spoken.lang = line.root.lang = plan.vietnamese ? "vi" : "en";
    setText(note, [source.offline ? OFFLINE : "", news, plan.about].filter(Boolean).join(" "));
    hints();
    news = "";
    replayed.clear();
    rerun = null;
    warned = false;
    setPace();
    quick.render(options, lessons.length > 0 || options.mode === "everyday");
    calm(false);
    // The new page comes up under the caret; keys count from the first frame.
    if (app.dataset.motion !== "reduce") stage.animate([{ opacity: 0.2, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 190, easing: "cubic-bezier(.2,.8,.2,1)" });
    reader.stop();
    clearTimeout(burst);
    composingWord = false;
    english = null;
    ime.value = "";
    ime.hidden = !plan.vietnamese;
    line.root.hidden = mode === "zen";
    free.root.hidden = mode !== "zen";
    layLine();
    tiles.begin(hard);
    guide();
    pointed = null;
    meaning.begin();
    const current = engine;
    if (mode !== "zen") void loadGlosses(plan.words, plan.vietnamese).then((glosses) => { if (engine === current && !disposed) { meaning.glosses = glosses; openKnown(); explain(); } });
    meter.begin(engine, save.lifetime, save.bestScore[scoreKey()] ?? null);
    if (!settings.open && !picker.open) focusLine();
    veilNow();
    run();
    call();
  }

  /** A word without a meaning cannot be recalled from it: it is put in the open. */
  function openKnown(): void {
    const hard = plan?.special;
    if (plan === null || hard?.kind !== "recall") return;
    const hidden = new Set([...hard.hidden].filter((i) => (meaning.glosses.spans[i] ?? null) !== null));
    if (hidden.size === hard.hidden.size) return;
    plan.special = { ...hard, hidden };
    layLine();
  }

  /** Listening pages say the word to be written. */
  function call(again = false): void {
    if (engine === null || plan?.special?.kind !== "listen" || view !== "write" || !plan.special.hidden.has(engine.index)) return;
    if (again) replayed.add(engine.index);
    reader.read([{ text: bare(engine.words[engine.index]!.target), vietnamese: false }], save.options.readRate, save.options.readVolume / 100);
  }

  /** While the keys run, everything but the line steps back; the mouse brings it again. */
  function calm(on: boolean): void {
    const value = on ? "on" : "off";
    if (app.dataset.calm !== value) app.dataset.calm = value;
  }

  /** What the last count of rows was made for. */
  let counted = { rows: 3, size: "" };
  /** How many rows are in sight. "all": as many as the window holds above the road. */
  function rowsNow(text: HTMLElement): number {
    const rows = save.options.tape !== "off" && text === line.root ? 1 : save.options.rows;
    app.dataset.rows = String(rows);
    const few = rows === "all" ? 3 : rows;
    const size = [app.clientWidth, app.clientHeight, save.options.textSize, save.options.keyboard, save.options.keySize, rows].join();
    // A cell that comes or goes over the words must not move them under the hand.
    if (engine?.started === true && counted.size === size) return counted.rows;
    app.style.setProperty("--sa-rows", String(few));
    counted = { rows: few, size };
    if (rows !== "all") return few;
    const spare = (stage.parentElement?.clientHeight ?? 0) - 28 - stage.offsetHeight - (parseFloat(getComputedStyle(room).flexBasis) || 0);
    const full = Math.min(MOST_ROWS, few + Math.max(0, Math.floor(spare / (text.clientHeight / few)) || 0));
    app.style.setProperty("--sa-rows", String(full));
    counted.rows = full;
    return full;
  }

  /** Breaks the rows of whichever line is in use. */
  function layLine(): void {
    if (engine === null) return;
    const chars = LINE_CHARS[save.options.width];
    const zen = engine.config.mode === "zen";
    const rows = rowsNow(zen ? free.root : line.root);
    if (zen) free.setRun(engine, rows, chars);
    else {
      line.setRun(engine, rows, plan!.special, chars);
      // A short page leaves no empty rows under it.
      if (line.count > 3 && line.count < rows) app.style.setProperty("--sa-rows", String(line.count));
    }
    effects.fit();
    // The plain ground reaches down to where the words end.
    app.style.setProperty("--fog", Math.round(stage.getBoundingClientRect().bottom - app.getBoundingClientRect().top) + "px");
  }

  /** The small keyboard: the next key, unless finding it is the point of the page. */
  function guide(): void {
    const word = engine?.words[engine.index];
    const fits = plan !== null && !plan.vietnamese && plan.mode !== "zen";
    keyboard.root.hidden = !save.options.keyboard || !fits;
    if (keyboard.root.hidden || engine === null || word === undefined) return;
    const pos = word.typed.length;
    const secret = plan!.special?.hidden.has(engine.index) === true && pos >= word.hint && pos < word.target.length;
    keyboard.next(secret ? null : word.target[pos] ?? " ");
  }

  function finish(summary: RunSummary): void {
    const current = engine!;
    const page = plan!;
    endedAt = performance.now();
    if (save.options.read === "page") reader.stop();
    const now = Date.now();
    const { ms: _ms, inkRaw: _inkRaw, strict: _strict, seconds: _seconds, reason: _reason, failed, outcome, outcomeX: _outcomeX, ...rest } = summary;
    const result: ScriptureResult = { v: 1, id: now.toString(36) + "-" + current.config.seed.toString(36) + "-" + random().toString(36), endedAt: now, ...rest };
    settleWords();
    const told = recordRun(save, result, rate, page.kind, !failed && outcome !== "caught");
    const score = recordScore(save, scoreKey(), result.score, told.counted && result.mode !== "zen");
    if (page.lesson && !failed && outcome !== "caught" && (save.lessons[page.lesson.id] ?? 0) === page.lesson.part) {
      save.lessons[page.lesson.id] = page.lesson.part + 1;
    }
    if (side === null) special.since += 1;
    const options = chestOptions(result.chest, CHEST_LOOKS, save.owned, new RngStream(current.config.seed ^ 0x6d2b79f5));
    save.pending = options.length > 0 ? options : null;
    store();
    sitting.last = now;
    try { host.onResult(result); } catch (error) { console.error("scripture: the host refused the result", error); }
    const scene = outcome === "won" || outcome === "caught" ? companion.finale(outcome === "won") : 0;
    const show = () => showEnd(summary, told, score, options);
    if (scene === 0) return show();
    // The lady first, the numbers after.
    setText(finaleTitle, outcome === "won" ? "You caught him!" : "Caught!");
    setText(finaleText, outcome === "won" ? "She is safe in your arms." : "The swordsman wins the lady back.");
    finale.hidden = false;
    top.inert = foot.inert = ime.readOnly = true;
    app.dataset.finale = "on";
    veil.hidden = true;
    calm(false);
    waiting = { show, timer: setTimeout(() => { curtain(); show(); }, scene) };
  }

  /** What the page's score is compared with. */
  const scoreKey = () => scoreKind(plan!.kind, plan!.textId, engine!.config.chase === true ? "chase" : engine!.config.flee !== undefined ? "flee" : "calm");

  /** Puts the last scene away. */
  function curtain(): void {
    clearTimeout(waiting?.timer);
    waiting = null;
    top.inert = foot.inert = ime.readOnly = false;
    finale.hidden = true;
    delete app.dataset.finale;
  }

  function showEnd(summary: RunSummary, told: RunNews, score: ScoreNews, options: readonly ChestOption[]): void {
    const current = engine!;
    const page = plan!;
    const now = Date.now();
    const { reason, outcome } = summary;
    endedAt = performance.now();
    view = "end";
    pages += 1;
    // The theme changes between pages only, never under the hands.
    if (save.options.shuffle !== "off") { save.options.theme = nextTheme(save.options.theme, save.options.shuffle, random()); store(); look(); }
    if (companion.lively(save.options.swordsman)) void companion.warm(placeNow());
    app.dataset.view = view;
    syncCompanion();
    chest = options.length > 0 ? new ChestView(summary.chest, options, (index) => { claim(index); results.focus({ preventScroll: true }); }) : null;
    const bonus = Math.round((moreAt(save, now) - 1) * 100);
    const slips = page.vietnamese ? [] : summary.missed.filter(reviewable);
    const dueNow = due().length;
    const review = (n: number) => " · +" + Math.round(REVIEW.bonus * reviewShare(n) * 100) + "% ink";
    const ahead = specialNext() ? " (" + SPECIALS[special.next].name + ")" : "";
    const tired = !sitting.told && now - sitting.from >= REST_REMINDER_MS;
    if (tired) sitting.told = true;
    results.replaceChildren(resultsView(summary, told, score, {
      title: lookOf(save.worn.title)?.name ?? "",
      chase: outcome === null ? null : chaseLine(outcome, Math.round(current.gapM)),
      ended: reason === null ? null : endedLine(reason, save.options),
      reward: el("div", "sa-reward", inkLine(summary, current.config.more, rate, current.config.bonus), ...told.pages.map(pageLine), chest?.root ?? el("p", "sa-note", noChest(summary))),
      actions: el("div", "sa-actions", button("sa-main", "One more page" + ahead + (bonus > 0 ? " · +" + bonus + "% ink" : ""), () => nextRun()),
        slips.length === 0 ? null : button("", "Retype " + slips.length + (slips.length === 1 ? " slip" : " slips") + review(slips.length), () => { side = { k: "retype", words: slips }; start(); }),
        dueNow <= slips.length ? null : button("", "Review " + dueNow + (dueNow === 1 ? " word" : " words") + review(dueNow), () => { side = { k: "review" }; start(); }),
        page.mode === "zen" ? null : button("", "Same page again", same),
        signed("settings", button("sa-quiet-button", "Settings", () => openSettings())), signed("history", button("sa-quiet-button", "History", openHistory)), goal),
      meaningOf: (word) => meaning.glosses.entries.get(word)?.vi ?? null,
      rest: tired ? el("p", "sa-rest", "Forty minutes of writing. Rest your hands and eyes for a moment; nothing here will run away.") : null,
    }));
    paintGoal();
    results.scrollTop = 0;
    results.focus({ preventScroll: true });
  }

  /** Is the page after this one a special one? */
  const specialNext = () => save.options.specials && practiceOf(save.options) === null && ["time", "words", "passage"].includes(save.options.mode) && special.since >= SPECIAL.every;

  function nextRun(): void {
    side = specialNext() ? { k: "special", kind: special.next } : null;
    if (side !== null) special = { since: 0, next: special.next === "cloze" ? "order" : "cloze" };
    start(true);
  }

  /** Words typed so far go to the review list and the portal, once per page, also when the page is left early. */
  function settleWords(): void {
    if (engine === null || settled === engine || !engine.started) return;
    settled = engine;
    const now = Date.now();
    // The review list and the portal learn English words the page asked for.
    if (plan === null || plan.vietnamese || plan.mode === "zen") return;
    // On an order page a slip is about the sentence, not about the spelling.
    const typed = plan.special?.kind === "order" ? new Map<string, boolean>() : outcomes(engine.words);
    noteWords(save, typed, now);
    portalDue = portalDue.filter((word) => typed.get(word) !== true);
    store();
    learning.send(learningEvents(engine.words, meaning.glosses, meaning.hinted, new Date(now).toISOString(), plan.special, plan.passage, replayed));
  }

  /** Shows the meaning the player's setting asks for: of the pointed word, else of the word being typed. */
  function explain(): void {
    if (engine === null || view !== "write") return;
    const wish = save.options.meaning;
    const hard = plan?.special ?? null;
    // Where the meaning is the question it is always there; on an order page it would be the answer.
    const asked = hard?.kind === "cloze" || hard?.kind === "recall";
    const always = wish === "always" || held || asked;
    // A word being listened for keeps its meaning to itself; the one just written shows its own.
    const at = hard?.kind === "listen" && !held ? engine.index - 1 : engine.index;
    const place = wish === "off" && !asked ? null : pointed ?? (always && at >= 0 ? at : null);
    const word = place === null ? undefined : engine.words[place];
    const secret = place !== null && hard?.hidden.has(place) === true && word?.done === false;
    meaning.show(secret && (hard?.kind === "order" || (hard?.kind === "listen" && !held)) ? null : place, word?.target ?? "", secret);
  }

  const goal = el("p", "sa-goal");
  const paintGoal = () => setText(goal, goalText(nextGoal(save.lifetime, 0, 1, false)));
  const pageLine = (page: number) => el("p", "sa-opened", PAGES[page]!.name + " opened: " + PAGES[page]!.look.name + " is yours. Press " + (settingsKey() === "Tab" ? "Tab" : "Esc") + " to wear it.");

  /** Takes the chest's thing once; a chest left open by a closed page is settled at the next start. */
  function claim(index: number): void {
    const option = save.pending?.[index];
    if (option === undefined) { save.pending = null; return; }
    const pages = takeChest(save, index);
    store();
    const text = option.kind === "treasure" ? optionName(option) + " is yours, and on." : "+" + option.words + " words towards the next Page.";
    news = [text, ...pages.map((page) => PAGES[page]!.name + " opened: " + PAGES[page]!.look.name + ".")].join(" ");
    chest?.taken(news);
    look();
    paintGoal();
  }

  // ── Input ─────────────────────────────────────────────────────────────────

  function feed(input: EngineInput, composing = false): void {
    if (engine === null || view !== "write" || waiting !== null) return;
    const fresh = !engine.started;
    const events = engine.input(input);
    if (events.length > 0 || input.k !== "tick") {
      if (engine.config.mode === "zen") free.update();
      else line.update(events.flatMap((event) => ("word" in event ? [event.word] : [])));
      tiles.show(engine.index);
      guide();
      if (input.k === "char") { const struck = events.find((event) => event.type === "key"); if (struck !== undefined) keyboard.press(input.c, struck.ok); }
      meter.paint();
    }
    sounds.play(events, save.options.blind ? "any" : save.options.slip);
    if (!warned && save.options.warn > 0 && engine.config.mode === "time" && engine.running && engine.leftMs <= save.options.warn * 1000) { warned = true; sounds.warn(); meter.warn(); }
    if (input.k !== "tick" && input.k !== "blur" && engine.started) calm(true);
    if (fresh && engine.started && save.options.read === "page" && plan!.special === null && plan!.words.length > 0)
      reader.read(pieces(plan!.words).map((text) => ({ text, vietnamese: vietnamese() })), save.options.readRate, save.options.readVolume / 100);
    let summary: RunSummary | undefined;
    for (const event of events) {
      if (event.type === "end") summary = event.summary;
      else on(event);
    }
    companion.commit(input, engine.words, save.options.blind, composing);
    if (!composing) companion.progress(engine);
    if (summary) return finish(summary);
    if (input.k !== "tick" && input.k !== "blur") { pointed = null; explain(); }
  }

  function on(event: EngineEvent): void {
    companion.on(event);
    if (event.type === "word") { say(event.word); call(); }
    if (plan?.mode !== "zen") effects.on(event, engine!.chain);
    // Effects read positions: in the next frame, so the key itself never waits for a layout.
    if ((event.type === "word" || event.type === "chain" || event.type === "foe" || event.type === "trap" || event.type === "golden" || event.type === "points") && app.dataset.motion !== "reduce") {
      requestAnimationFrame(() => { if (view === "write" && !disposed) meter.on(event, event.type === "word" ? line.centre(event.word) : null); });
    }
  }

  /** Reads the word just finished, a phrase at its last word. */
  function say(place: number): void {
    const { read, readRate, readVolume } = save.options;
    // On a listening page the next word is about to be said.
    if ((read !== "word" && read !== "meaning") || plan?.special?.kind === "listen") return;
    const span = meaning.glosses.spans[place] ?? null;
    if (span !== null && span.exact && place < span.to) return;
    const entry = span === null ? undefined : meaning.glosses.entries.get(span.key);
    const text = span?.exact === true && entry !== undefined ? entry.en : bare(engine!.words[place]!.target);
    if (text === "") return;
    // An English word of a Vietnamese page is read by the English voice.
    reader.read([{ text, vietnamese: vietnamese() && span === null }, ...(read === "meaning" && entry !== undefined ? [{ text: entry.vi, vietnamese: true }] : [])], readRate, readVolume / 100);
  }

  /**
   * The field holds the word an input method is writing. It is only read, and
   * emptied between words: changing it under the method would lose its place.
   */
  function readField(t: number, composing: boolean, settled = false): void {
    clearTimeout(burst);
    if (engine === null || engine.ended || waiting !== null || view !== "write" || !vietnamese()) return;
    // Some input methods slip in an empty character before they rewrite a word.
    const text = ime.value.replace(/[\u200b-\u200d\u202f\u2060\ufeff]/g, "").normalize("NFC");
    const space = text.search(/\s/);
    const at = engine.index;
    const now = space < 0 ? text : text.slice(0, space);
    const { target } = engine.words[at]!;
    if (english?.at !== at) english = { at, word: isPlain(target) ? new EnglishWord(target) : null, raw: "", shrunk: false };
    if (english.word !== null) {
      // Halfway through a rewrite the text means nothing yet.
      english.shrunk ||= now.length < english.raw.length;
      english.raw = now;
      if (english.shrunk && !settled && space < 0 && !composing) { burst = setTimeout(() => readField(performance.now(), false, true), BURST_MS); return; }
      english.shrunk = false;
    }
    feed({ k: "text", s: english.word === null ? compose(now, target) : english.word.read(now), t }, composing);
    if (space < 0 || composing || engine.ended) return;
    feed({ k: "char", c: " ", t });
    // A refused space leaves the word as it was typed.
    ime.value = engine.index === at ? text.slice(0, space) : text.slice(space + 1).trimStart();
    if (!engine.ended && engine.index !== at && ime.value !== "") readField(t, false);
  }

  let burst: ReturnType<typeof setTimeout> | undefined;
  /** The English word of a Vietnamese page that is being written, and what the field last held of it. */
  let english: { at: number; word: EnglishWord | null; raw: string; shrunk: boolean } | null = null;

  function onKey(event: KeyboardEvent): void {
    if (!app.isConnected || covered() || event.defaultPrevented) return;
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") shifts.add(event.code);
    sounds.wake();
    const capital = save.options.caps && event.getModifierState("CapsLock");
    if (caps.hidden === capital) caps.hidden = !capital;
    if (event.key !== "Control") tapped = null;
    else if (!event.repeat) tapped = event.timeStamp;
    if (event.key === "Control" && !held) { held = true; explain(); }
    if (view === "end") return onResultKey(event);
    if (waiting !== null) {
      event.preventDefault();
      // Fingers are still writing when the page is won: only Enter or Escape goes on.
      if ((event.key === "Enter" || event.key === "Escape") && !event.repeat && event.timeStamp - endedAt > RESULT_GUARD_MS) { const { show } = waiting; curtain(); show(); }
      return;
    }
    if (vietnamese() && (composingWord || isComposingKey(event))) {
      if (event.key === "Tab") event.preventDefault();
      if (!onLine()) focusLine();
      return;
    }
    const onButton = document.activeElement instanceof HTMLButtonElement;
    // Away from the line Tab walks through the buttons, as on any page.
    if (event.key === "Tab" && !onLine() && document.activeElement !== document.body) return;
    const plain = !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey;
    if (plain && event.key === quickKey() && !(onButton && event.key === "Enter")) { event.preventDefault(); if (!event.repeat) again.click(); return; }
    if (event.key === settingsKey() && (plain || event.key === "Escape")) { event.preventDefault(); return openSettings(); }
    if (event.key === "Tab") { event.preventDefault(); return again.focus(); }
    if (onButton && (event.key === "Enter" || event.key === " ")) return;
    if (event.key === "Enter" && plan?.mode === "zen") { event.preventDefault(); return feed({ k: "end", t: event.timeStamp }); }
    if (event.key === "ArrowRight" && plan !== null && plan.special !== null) { event.preventDefault(); return feed({ k: "hint", t: event.timeStamp }); }
    if (event.key === "ArrowLeft" && plan?.special?.kind === "listen") { event.preventDefault(); return call(true); }
    const back = event.key === "Backspace";
    if (vietnamese()) return onFieldKey(event, back);
    if (vietnameseInputSign(event)) {
      if (!isComposingKey(event)) event.preventDefault();
      setText(note, "A Vietnamese input method is on. Switch it to English to type here.");
      return;
    }
    const altGraph = event.getModifierState("AltGraph");
    const command = (event.ctrlKey || event.altKey || event.metaKey) && !altGraph;
    if (!back && (event.key.length !== 1 || command || event.repeat)) {
      // A held key must not scroll the page either.
      if (event.repeat && event.key === " ") event.preventDefault();
      return;
    }
    event.preventDefault();
    if (!onLine()) focusLine();
    const wrongShift = save.options.oppositeShift && event.shiftKey && !composingWord && !isComposingKey(event)
      && shifts.size === 1 && /^[\p{Lu}\p{P}\p{S}]$/u.test(event.key)
      && (shifts.has("ShiftLeft") ? LEFT_HAND : RIGHT_HAND).test(event.code);
    feed(back ? { k: command ? "backWord" : "back", t: event.timeStamp } : { k: "char", c: event.key, wrongShift, t: event.timeStamp });
  }

  /** Vietnamese pages: the field takes the keys; only what it cannot do is done here. */
  function onFieldKey(event: KeyboardEvent, back: boolean): void {
    if (back && ime.value === "") {
      event.preventDefault();
      feed({ k: event.ctrlKey || event.altKey || event.metaKey ? "backWord" : "back", t: event.timeStamp });
      ime.value = engine?.words[engine.index]?.typed ?? "";
      english = null;
    } else if (event.key.length === 1 && event.repeat) event.preventDefault();
    // Moving inside the word would only confuse the input method.
    else if (/^(Arrow|Home|End|Page)/.test(event.key)) event.preventDefault();
    if (!onLine() && (back || event.key.length === 1)) focusLine();
  }

  function onResultKey(event: KeyboardEvent): void {
    if (event.timeStamp - endedAt < RESULT_GUARD_MS) { if (event.key !== "Tab" || quickKey() === "Tab" || settingsKey() === "Tab") event.preventDefault(); return; }
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (!event.shiftKey && event.key === quickKey() && event.key !== "Enter") { event.preventDefault(); nextRun(); }
    else if (!event.shiftKey && event.key === settingsKey()) { event.preventDefault(); openSettings(); }
    else if (chest !== null && save.pending !== null && /^[1-3]$/.test(event.key)) { event.preventDefault(); claim(Number(event.key) - 1); }
    else if (chest !== null && save.pending !== null && (event.key === "ArrowRight" || event.key === "ArrowLeft")) { event.preventDefault(); chest.select(chest.selected + (event.key === "ArrowRight" ? 1 : -1)); }
    else if (event.key === "Enter" && !(document.activeElement instanceof HTMLButtonElement || document.activeElement?.tagName === "SUMMARY")) { event.preventDefault(); nextRun(); }
  }

  // ── Focus ─────────────────────────────────────────────────────────────────

  /** The clock stops even when the reminder is off. */
  function veilNow(): void {
    const here = document.hasFocus() && onLine();
    if (!here && held) { held = false; explain(); }
    if (!here) { shifts.clear(); feed({ k: "blur", t: performance.now() }); calm(false); }
    veil.hidden = !save.options.away || here || waiting !== null;
    setText(veilText, document.activeElement === again && document.hasFocus() ? "Press Enter for a new page, or keep typing." : "Click here or keep typing to go on.");
  }

  function openSettings(tab: Tab = "Page"): void {
    calm(false);
    feed({ k: "blur", t: performance.now() });
    settings.show(save, tab);
    syncCompanion();
  }

  function closeSettings(begin: boolean): void {
    settings.hide();
    syncCompanion();
    const { options } = save;
    if (begin) side = null;
    // Left without a text: there is nothing to type in that mode.
    if (options.mode === "custom" && own().length === 0) { options.mode = "time"; store(); }
    const same = made === signature() && !unseen();
    if (begin || (!same && view === "write")) start(view === "end");
    else if (view === "write") { focusLine(); veilNow(); }
    else results.focus({ preventScroll: true });
  }

  // ── HUD and frames ────────────────────────────────────────────────────────

  function run(): void {
    cancelAnimationFrame(frame);
    const step = (now: number) => {
      if (view !== "write" || disposed) return;
      frame = requestAnimationFrame(step);
      if (engine?.running) feed({ k: "tick", t: now });
      if (view === "write" && engine?.running) meter.paint();
      if (pace !== null && engine?.started === true) line.pace((pace * 5 * engine.activeMs) / 60_000);
    };
    frame = requestAnimationFrame(step);
  }

  window.addEventListener("keydown", onKey, { signal });
  window.addEventListener("keyup", (event) => {
    shifts.delete(event.code);
    if (event.key !== "Control") return;
    if (held) { held = false; explain(); }
    if (tapped !== null && event.timeStamp - tapped < TAP_MS && engine?.started === true && onLine()) feed({ k: "drink", t: event.timeStamp });
    tapped = null;
  }, { signal });
  window.addEventListener("pointerdown", () => { tapped = null; sounds.wake(); }, { signal });
  window.addEventListener("pointermove", (event) => { if (Math.abs(event.movementX) + Math.abs(event.movementY) > 2) calm(false); }, { signal });
  const point = (place: number | null) => { if (place !== pointed) { pointed = place; explain(); } };
  stage.addEventListener("pointermove", (event) => point(line.at(event.clientX, event.clientY)), { signal });
  stage.addEventListener("pointerleave", () => point(null), { signal });
  window.addEventListener("blur", veilNow, { signal });
  window.addEventListener("focus", () => { if (view === "write" && !covered() && document.activeElement === document.body) focusLine(); veilNow(); }, { signal });
  write.addEventListener("focusin", veilNow, { signal });
  write.addEventListener("focusout", () => queueMicrotask(() => { if (!disposed) veilNow(); }), { signal });
  veil.addEventListener("pointerdown", (event) => { event.preventDefault(); focusLine(); }, { signal });
  stage.addEventListener("focus", () => { if (vietnamese()) focusLine(); }, { signal });
  ime.addEventListener("input", (event) => readField(event.timeStamp, (event as InputEvent).isComposing), { signal });
  ime.addEventListener("compositionstart", () => { composingWord = true; }, { signal });
  ime.addEventListener("compositionend", (event) => { composingWord = false; readField(event.timeStamp, false); }, { signal });
  // A page is typed, not pasted.
  ime.addEventListener("beforeinput", (event) => { if (/^insertFrom(Paste|Drop)/.test(event.inputType)) event.preventDefault(); }, { signal });
  reduced.addEventListener("change", look, { signal });
  dark.addEventListener("change", look, { signal });
  const resize = new ResizeObserver(layLine);
  resize.observe(stage);
  void document.fonts.ready.then(() => { if (!disposed) layLine(); });
  // A font's Vietnamese letters load only once a page has some.
  document.fonts.addEventListener("loadingdone", layLine, { signal });

  app.dataset.view = view;
  look();
  void prepare();
  void loadLessons().then((found) => { if (disposed || found.length === 0) return; lessons = found; quick.render(save.options, true); });

  return {
    dispose() {
      if (disposed) return;
      settleWords();
      disposed = true;
      learning.dispose();
      sounds.dispose();
      reader.dispose();
      abort.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
      effects.clear();
      curtain();
      companion.dispose();
      clearTimeout(burst);
      if (settings.open) settings.hide();
      if (history.open) history.hide();
      if (picker.open) picker.hide();
      app.remove();
    },
  };
}
