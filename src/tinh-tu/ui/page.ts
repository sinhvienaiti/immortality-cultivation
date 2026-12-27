/**
 * Tĩnh Tu DOM (canon §16, M0A_PLAN §6.8): Tĩnh Thất (lessons, tier,
 * speed, the new-word ledger), the Khẩu Quyết card (untimed, each word typed
 * once), the 60 s session (paper slips with their own background
 * and icon per kind, never colour only), the end screen (score, words met,
 * the "chọn nhầm" list with meanings). Keyboard and pointer; reduced motion. Tĩnh
 * Thất opens a new lesson only with ≥ 6 words left in the ledger, otherwise
 * it offers a review session (Thường only). The wall clock (Date.now,
 * performance.now) lives here, never in src/tinh-tu/sim.
 * Owner: Lane 8.
 */
import { trackFocus, watchScrollEdges } from "../../ui/theme/art-css";
import { attachOrnaments } from "../../ui/ornaments";
import { MeditationAudio } from "../../audio/meditation";
import { RecordedCardAudio } from "../../audio/hooks";
import { attachUiDelegate } from "../../audio/ui-delegate";
import { masterTechnique, resumeRewards, saveWarning } from "../../app/reward-journal";
import { gameStorage, loadKey, loadSkill, saveKey } from "../../app/storage";
import { GAME_ID, NEW_WORDS, SIM, TINH_TU } from "../../content/rules";
import { typedLetter, vietnameseInputSign } from "../../kit/input/keys";
import { createLearningBridge } from "../../kit/learning/bridge";
import { runFrameLoop, type FrameLoop } from "../../kit/platform/frame-loop";
import { KEY } from "../../kit/typing/router";
import {
  NEW_PROGRESS,
  addSessionScore,
  buildPools,
  canOpenLesson,
  lessonCounted,
  minutesUntilWords,
  sessionInit,
  type LessonDef,
  type LessonProgress,
  type RecordSource,
  type WordRecord,
} from "../sim/lesson";
import { khauQuyetDraft, sessionDrafts, type DraftAuthor, type DraftRecord } from "../sim/learning";
import {
  createTinhTuSession,
  currentResult,
  drainEvents,
  lockedPaper,
  paperLook,
  stepTinhTu,
  summarize,
  typedLetters,
  type SessionCommand,
  type SessionSummary,
  type TinhTuSession,
  type TinhTuTier,
} from "../sim/session";
import { TRIAL_LESSONS, TRIAL_TOPIC_WORDS as TRIAL_WORDS } from "../../content/data/trial-set";
import { topicGroup } from "../sim/topics";
import { createNewWordLedger } from "../../typing/new-word-ledger";
import { BUD, LESSON_ICON, LOCK, LOOK_ICON, LOTUS, REVIEW, SPEED, TIER_ICON } from "./icons";
import { loadRecords } from "./records";
import { createLearningSender } from "./sender";
import { SPEED_CHOICES, UNKNOWN_WPM, choiceSpeed, eEffX10, flagSpeed, profileSpeed, type Speed } from "./speed";
import { uiScale } from "../../kit/ui/tokens";
import { installKitStyles } from "../../kit/ui/styles";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import { applyTheme, resolveTheme, setTheme } from "../../ui/theme/tokens";
import { TT_CSS } from "./styles";

const STEP_MS = 1000 / SIM.tickHz;
const TIER_NAME: Readonly<Record<TinhTuTier, string>> = { "nhap-mon": "Initiate", "tham-ngo": "Seeker" };
const ABANDON_MS = 2000;
const IME_NOTICE_MS = 6000;
/** Rows of Tĩnh Thất: the lessons, the review session, the tier, the speed (when not measured). */
const REVIEW_ROW = TRIAL_LESSONS.length;
const TIER_ROW = REVIEW_ROW + 1;
const SPEED_ROW = TIER_ROW + 1;

type Screen = "loading" | "home" | "khau-quyet" | "session" | "end";

interface KhauQuyet {
  readonly lesson: LessonDef;
  index: number;
  typed: number;
  errors: number;
  startedMs: number;
  readonly done: boolean[];
}

interface Gloss {
  readonly vi: string;
  readonly ipa: string;
}

/** A short meaning for a slip: the whole gloss when short, else its first senses (notes in brackets out). */
export function shortGloss(vi: string, max = 44): string {
  const senses = vi
    .replace(/\s*\([^)]*\)/g, "")
    .split(";")
    .map((sense) => sense.trim())
    .filter((sense) => sense !== "");
  let out = senses[0] ?? "";
  for (const sense of senses.slice(1)) if (out.length + sense.length + 2 <= max) out += "; " + sense;
  return out.length <= max ? out : out.slice(0, max - 1) + "…";
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

/** A word with its typed part highlighted and its first letter underlined. */
function wordHtml(text: string, typed: number): string {
  const head = escapeHtml(text.slice(0, typed));
  const first = typed === 0 ? '<span class="tt-first">' + escapeHtml(text[0] ?? "") + "</span>" + escapeHtml(text.slice(1)) : escapeHtml(text.slice(typed));
  return (typed > 0 ? '<span class="tt-typed">' + head + "</span>" : "") + first;
}

function legendItem(look: keyof typeof LOOK_ICON, text: string): string {
  return '<span><i aria-hidden="true" class="look-' + look + '">' + LOOK_ICON[look] + '</i>' + text + '</span>';
}

function motionReduced(win: Window, search: URLSearchParams): boolean {
  const flag = search.get("motion");
  if (flag === "full") return false;
  if (flag === "reduce") return true;
  const setting = loadKey("settings").value.motion;
  if (setting !== "system") return setting === "reduce";
  return win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function startTinhTu(doc: Document): void {
  const win = doc.defaultView ?? window;
  const search = new URLSearchParams(win.location.search);
  const debug = search.get("debug") === "1";
  const settings = loadKey("settings").value;
  const recorded = new RecordedCardAudio(undefined, win);
  recorded.setLevels(settings);
  const audio = new MeditationAudio(recorded, () => motionReduced(win, search));
  const uiAudio = attachUiDelegate(win, {
    mouseOnly: true, levels: () => settings, play: id => audio.cue(id, win.performance.now()),
  });
  const cue = (id: Parameters<MeditationAudio["cue"]>[0]) => { uiAudio.claim(id); audio.cue(id, win.performance.now()); };
  win.addEventListener("pagehide", (event) => {
    if (event.persisted) audio.stop();
    else { uiAudio.dispose(); audio.dispose(); }
  });
  const resumeAudio = () => {
    if (doc.hidden) audio.stop();
    else if (screen === "session" && session && !session.ended) audio.start(win.performance.now());
  };
  doc.addEventListener?.("visibilitychange", resumeAudio);
  win.addEventListener("pageshow", resumeAudio);
  const seedFlag = Number(search.get("seed"));
  const seedBase = Number.isInteger(seedFlag) && seedFlag > 0 ? seedFlag >>> 0 : Date.now() >>> 0;

  const skin = resolveTheme(settings.skin, loadKey("save").value.path);
  applyTheme(doc, skin, false);
  void setTheme(doc, skin, { reducedMotion: motionReduced(win, search) });
  doc.documentElement.dataset.keyHints = settings.keyHints ? "on" : "off";
  const syncScale = () => {
    doc.documentElement.style.fontSize = settings.textScale * Math.max(1, uiScale(win.innerWidth, win.innerHeight)) + "%";
  };
  syncScale();
  win.addEventListener?.("resize", syncScale);
  installKitStyles(doc as unknown as Parameters<typeof installKitStyles>[0]);
  const style = doc.createElement("style");
  style.textContent = TT_CSS;
  doc.head.append(style);
  const app = doc.getElementById("tt-app") ?? doc.body.appendChild(doc.createElement("div"));
  app.id = "tt-app";
  app.className = "tt-app";
  const media = win.matchMedia?.("(prefers-reduced-motion: reduce)");
  const syncMotion = () => {
    const reduce = motionReduced(win, search);
    doc.documentElement.dataset.motion = reduce ? "reduce" : "full";
    app.classList.toggle("tt-reduce", reduce);
  };
  syncMotion();
  media?.addEventListener?.("change", syncMotion);
  win.addEventListener("pagehide", event => {
    if (event.persisted) return;
    media?.removeEventListener?.("change", syncMotion);
    win.removeEventListener?.("resize", syncScale);
  });
  app.innerHTML =
    '<header class="tt-top"><span><b>Immortality Cultivation</b> · Meditation</span><span class="tt-top-status"></span></header>' +
    '<div class="tt-ime" role="status" hidden>Vietnamese input is on. Switch Unikey, EVKey or your system keyboard to English (E) to keep typing.</div>' +
    '<main class="tt-main" data-theme-art="panel"><div class="tt-view"></div></main><footer class="tt-keys"></footer>';
  // Each screen is drawn into .tt-view, so what is attached to .tt-main stays.
  const main = app.querySelector<HTMLElement>(".tt-view")!;
  trackFocus(main);
  attachOrnaments("hall", app.querySelector<HTMLElement>(".tt-main")!);
  const keysBar = app.querySelector<HTMLElement>(".tt-keys")!;
  const topStatus = app.querySelector<HTMLElement>(".tt-top-status")!;
  function showSaveFailure(ok: boolean) {
    if (!ok) topStatus.textContent = saveWarning;
  }
  if (!debug) void resumeRewards().then(showSaveFailure);
  const imeBanner = app.querySelector<HTMLElement>(".tt-ime")!;

  const bridge = createLearningBridge({ gameId: GAME_ID, storage: gameStorage });
  const sender = createLearningSender(bridge, (message) => console.error(message));
  // Lane 3's new-word ledger (canon §6.4, D39), read and written through storage.ts (`.newwords`).
  const ledger = createNewWordLedger(loadKey("newwords").value);
  const fixedSpeed: Speed | null = flagSpeed(search) ?? profileSpeed(loadSkill("adult", "balanced"));

  const glosses = new Map<string, Gloss>();
  for (const lesson of TRIAL_LESSONS) for (const word of lesson.words) glosses.set(word.text, { vi: word.vi, ipa: word.ipa });
  for (const word of TRIAL_WORDS) if (!glosses.has(word.text)) glosses.set(word.text, { vi: word.vi, ipa: word.ipa });

  let screen: Screen = "loading";
  let row = 0;
  let sessionRow = 0;
  let tier: TinhTuTier = search.get("tier") === "tham-ngo" ? "tham-ngo" : "nhap-mon";
  let speedChoice = 0;
  let notice = "";
  let records = new Map<string, WordRecord>();
  let recordSource: RecordSource = "trial";
  const progress = new Map<string, LessonProgress>();
  const openedLessons = new Set<string>();
  let sessionNo = 0;
  let kq: KhauQuyet | null = null;
  let session: TinhTuSession | null = null;
  let sessionLesson: LessonDef | null = null;
  let summary: SessionSummary | null = null;
  let loop: FrameLoop | null = null;
  let pending: SessionCommand[] = [];
  let lastFrame = 0;
  let acc = 0;
  let abandonUntil = 0;
  let imeTimer = 0;
  const paperEls = new Map<number, HTMLElement>();

  const speed = (): Speed => fixedSpeed ?? choiceSpeed(SPEED_CHOICES[speedChoice] ?? 0);
  const speedLabel = (): string => {
    if (fixedSpeed !== null) return Math.round(fixedSpeed.wpm) + " WPM" + (fixedSpeed.source === "profile" ? " (typing profile)" : "");
    const choice = SPEED_CHOICES[speedChoice] ?? 0;
    return choice === 0 ? UNKNOWN_WPM + " WPM (default)" : choice + " WPM";
  };
  const groupVi = (group: string | null): string => (group === null ? "—" : topicGroup(group).vi);
  const lessonProgress = (lesson: LessonDef): LessonProgress => progress.get(lesson.id) ?? NEW_PROGRESS;
  const send = (record: DraftRecord): void => void sender.send(record, Date.now());
  /** A person playing; the session id is unique for this page visit. */
  const author = (): DraftAuthor => ({ bot: false, session: "page-" + seedBase + "-" + sessionNo });
  const isOpened = (lesson: LessonDef): boolean =>
    openedLessons.has(lesson.id) || lessonCounted(ledger.snapshot(), lesson.words.map((word) => word.text), Date.now());

  function setKeys(html: string): void {
    keysBar.innerHTML = html;
  }

  function renderStatus(): void {
    const left = ledger.remaining(Date.now());
    topStatus.textContent = "New words left: " + left + "/" + NEW_WORDS.perWindow + " in 20 minutes";
  }

  // ── Tĩnh Thất ─────────────────────────────────────────────────────────────

  function revealRow(selector: string): void {
    const list = main.querySelector<HTMLElement>(selector);
    if (!list) return;
    watchScrollEdges(list);
    list.querySelector(".is-selected, .is-current")?.scrollIntoView?.({ block: "nearest" });
  }

  function renderHome(): void {
    const restore = screen !== "loading";
    screen = "home";
    renderStatus();
    const now = Date.now();
    const available = canOpenLesson(ledger.remaining(now));
    const rows: string[] = TRIAL_LESSONS.map((lesson, index) => {
      const done = lessonProgress(lesson);
      const opened = isOpened(lesson);
      const locked = !opened && !available;
      const detail = opened ? "" : locked
        ? " · Needs " + TINH_TU.lessonWords + " new words · " + minutesUntilWords(ledger.snapshot(), now) + " min"
        : " · new lesson: " + TINH_TU.lessonWords + " words";
      return (
        '<li class="tt-row tt-row--lesson" data-row="' + index + '"><span class="tt-num">' + (index + 1) + '</span>' +
        LESSON_ICON[lesson.slot] + '<span class="tt-lesson"><span class="tt-title">' + escapeHtml(lesson.name) +
        '</span><br><span class="tt-detail">Lesson "' + escapeHtml(lesson.topicLabel) + '"' + detail +
        '</span><span class="tt-meter" aria-hidden="true" style="--mastery:' + (100 * done.points / TINH_TU.full) + '%"></span></span>' +
        '<span class="tt-progress">' + (locked ? LOCK : "") + done.points + "/" + TINH_TU.full +
        (done.linhNgo ? '<span class="tt-done">' + LOOK_ICON.minh + 'Mastered</span>' : "") + "</span></li>"
      );
    });
    rows.push('<li class="tt-row tt-row--lesson" data-row="' + REVIEW_ROW + '"><span class="tt-num">' + (REVIEW_ROW + 1) + '</span>' +
      REVIEW + '<span><span class="tt-title">Review session</span><br><span class="tt-detail">Only words due for review. No new words.</span></span></li>');
    rows.push('<li class="tt-divider" role="separator"></li>');
    rows.push('<li class="tt-row" data-row="' + TIER_ROW + '">' + TIER_ICON[tier] + '<span class="tt-choice">Tier: ‹ <b>' + TIER_NAME[tier] + "</b> ›</span>" +
      '<span class="tt-detail">' + (tier === "nhap-mon" ? "All talismans are labeled" : "Lesson topic shown. One in three inner demons is unlabeled.") + "</span></li>");
    rows.push('<li class="tt-row" data-row="' + SPEED_ROW + '">' + SPEED + '<span class="tt-choice">Typing speed: ' + (fixedSpeed === null ? "‹ " : "") + "<b>" + escapeHtml(speedLabel()) + "</b>" + (fixedSpeed === null ? " ›" : "") + "</span></li>");
    main.innerHTML =
      '<section class="tt-home" data-screen="home"><h1>Meditation Hall</h1><p class="tt-muted">Earn 100 points to master a technique. Each session lasts 60 seconds. Avoid inner demons.</p>' +
      (recordSource === "portal" ? '<p class="tt-source">Your learning record is in use.</p>' : "") +
      '<ol class="tt-rows">' + rows.join("") + '</ol><p class="tt-note" role="status">' + escapeHtml(notice) + "</p></section>";
    const controls = main.querySelectorAll?.<HTMLElement>(".tt-row") ?? [];
    const sync = () => {
      if (row <= REVIEW_ROW) sessionRow = row;
      controls.forEach((control, index) => {
        control.dataset.tier = index === sessionRow ? "primary" : "quiet";
        control.classList.toggle("is-selected", index === row);
        if (index <= REVIEW_ROW) control.setAttribute("aria-pressed", String(index === sessionRow));
      });
    };
    controls.forEach((control, index) => {
      control.tabIndex = 0;
      control.setAttribute("role", "button");
      control.onfocus = () => {
        row = index;
        sync();
        control.scrollIntoView?.({ block: "nearest" });
      };
      control.onclick = () => {
        row = index;
        startSelected();
      };
    });
    sync();
    if (restore) controls[row]?.focus({ preventScroll: true });
    setKeys("<kbd>↑</kbd><kbd>↓</kbd> select · <kbd>←</kbd><kbd>→</kbd> change tier or speed · <kbd>1</kbd>–<kbd>4</kbd> quick select · <kbd>Enter</kbd> start");
    revealRow(".tt-rows");
  }

  function startSelected(): void {
    if (row === TIER_ROW || row === SPEED_ROW) {
      changeValue(1);
      return;
    }
    if (row === REVIEW_ROW) {
      notice = "";
      startSession(null);
      return;
    }
    const lesson = TRIAL_LESSONS[row]!;
    if (!isOpened(lesson)) {
      const now = Date.now();
      const left = ledger.remaining(now);
      if (!canOpenLesson(left)) {
        const minutes = minutesUntilWords(ledger.snapshot(), now);
        cue("ui-notify");
        notice = "New lesson in " + minutes + " min. Try a review session while you wait.";
        row = REVIEW_ROW;
        renderHome();
        return;
      }
      // The Khẩu Quyết card is the first meeting: the 6 words count now (canon §6.4).
      for (const word of lesson.words) ledger.take(word.text, now, "tinh-tu");
      saveKey("newwords", ledger.snapshot(), now);
      openedLessons.add(lesson.id);
    }
    notice = "";
    startKhauQuyet(lesson);
  }

  function changeValue(dir: 1 | -1): void {
    if (row === TIER_ROW) tier = tier === "nhap-mon" ? "tham-ngo" : "nhap-mon";
    else if (row === SPEED_ROW && fixedSpeed === null) speedChoice = (speedChoice + dir + SPEED_CHOICES.length) % SPEED_CHOICES.length;
    renderHome();
  }

  function controlsTab(back: boolean, selector: string): void {
    const controls = [...main.querySelectorAll<HTMLElement>(selector)];
    const current = controls.findIndex(control => control === doc.activeElement);
    controls[back ? (current <= 0 ? controls.length - 1 : current - 1) : (current + 1) % controls.length]?.focus();
  }

  function homeKey(event: KeyboardEvent): boolean {
    const rowCount = SPEED_ROW + 1;
    switch (event.code) {
      case "Tab":
        controlsTab(event.shiftKey, ".tt-row");
        return true;
      case "ArrowUp":
        row = (row + rowCount - 1) % rowCount;
        renderHome();
        return true;
      case "ArrowDown":
        row = (row + 1) % rowCount;
        renderHome();
        return true;
      case "ArrowLeft":
      case "ArrowRight":
        // On the speed row ←/→ change the speed; anywhere else they switch the tier.
        if (row === SPEED_ROW) changeValue(event.code === "ArrowLeft" ? -1 : 1);
        else {
          tier = tier === "nhap-mon" ? "tham-ngo" : "nhap-mon";
          renderHome();
        }
        return true;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4":
        row = Number(event.code.slice(5)) - 1;
        renderHome();
        return true;
      case "Space":
      case "Enter":
      case "NumpadEnter":
        startSelected();
        return true;
      default:
        return false;
    }
  }

  // ── Khẩu Quyết ────────────────────────────────────────────────────────────

  function startKhauQuyet(lesson: LessonDef): void {
    sessionNo += 1;
    kq = { lesson, index: 0, typed: 0, errors: 0, startedMs: Date.now(), done: lesson.words.map(() => false) };
    renderStatus();
    renderKhauQuyet();
  }

  function renderKhauQuyet(flash = false): void {
    screen = "khau-quyet";
    const card = kq!;
    const finished = card.index >= card.lesson.words.length;
    const items = card.lesson.words
      .map((word, index) => {
        const current = index === card.index;
        const typed = current ? card.typed : card.done[index] ? word.text.length : 0;
        return (
          '<li class="' + (current ? "is-current" : card.done[index] ? "is-done" : "") + '" data-word="' + escapeHtml(word.text) + '"><span class="tt-kq-word' + (current && flash ? " tt-err-word" : "") + '">' +
          (card.done[index] ? escapeHtml(word.text) : wordHtml(word.text, typed)) + '</span><span class="tt-ipa">' + escapeHtml(word.ipa) + "</span><span>" + escapeHtml(shortGloss(word.vi, 60)) +
          '</span><span class="tt-kq-check">' + (card.done[index] ? LOTUS : "") + "</span></li>"
        );
      })
      .join("");
    main.innerHTML =
      '<section class="tt-card" data-screen="khau-quyet"><h1>Mantra · ' + escapeHtml(card.lesson.name) + "</h1>" +
      '<p class="tt-muted">Lesson "' + escapeHtml(card.lesson.topicLabel) + '". Read the IPA and meaning, then type each word once. Take your time.</p>' +
      '<ol class="tt-kq">' + items + "</ol>" +
      '<p class="tt-note" role="status">' + (finished ? "All 6 words typed. Your 60-second session is ready (" + TIER_NAME[tier] + ")." : "Read each word aloud as you type it.") + "</p>" +
      (finished ? '<div class="tt-actions"><button type="button" data-tier="primary">Start session</button></div>' : "") + "</section>";
    if (finished) {
      const start = main.querySelector<HTMLButtonElement>(".tt-actions button")!;
      start.onclick = () => startSession(card.lesson);
      start.focus({ preventScroll: true });
    }
    setKeys(finished ? "<kbd>Enter</kbd> start session · <kbd>Esc</kbd> return to Meditation Hall" : "Type the highlighted word · <kbd>Backspace</kbd> delete one letter · <kbd>Esc</kbd> return to Meditation Hall");
    revealRow(".tt-kq");
    if (finished) {
      const list = main.querySelector<HTMLElement>(".tt-kq")!;
      list.scrollTop = list.scrollHeight;
    }
  }

  function khauQuyetKey(event: KeyboardEvent, letter: string | null): boolean {
    const card = kq!;
    const finished = card.index >= card.lesson.words.length;
    if (event.code === "Escape") {
      renderHome();
      return true;
    }
    if (finished) {
      if (event.code === "Tab") {
        controlsTab(event.shiftKey, ".tt-actions button");
        return true;
      }
      if (event.code !== "Enter" && event.code !== "NumpadEnter") return false;
      main.querySelector<HTMLButtonElement>(".tt-actions button")?.click();
      return true;
    }
    const word = card.lesson.words[card.index]!;
    if (event.code === "Backspace") {
      card.typed = Math.max(0, card.typed - 1);
      renderKhauQuyet();
      return true;
    }
    if (letter === null) return false;
    if (letter !== word.text[card.typed]) {
      card.errors += 1;
      renderKhauQuyet(true);
      return true;
    }
    card.typed += 1;
    if (card.typed === word.text.length) {
      send(khauQuyetDraft({ id: word.text, text: word.text }, card.errors, Date.now() - card.startedMs, author()));
      card.done[card.index] = true;
      card.index += 1;
      card.typed = 0;
      card.errors = 0;
      card.startedMs = Date.now();
    }
    renderKhauQuyet();
    return true;
  }

  // ── Session ───────────────────────────────────────────────────────────────

  function startSession(lesson: LessonDef | null): void {
    if (lesson === null) sessionNo += 1;
    const seed = (seedBase + sessionNo * 7919) >>> 0;
    const pools = buildPools(TRIAL_WORDS, records, lesson, seed);
    session = createTinhTuSession(
      sessionInit({ seed, tier, mode: lesson === null ? "review" : "lesson", eEffX10: eEffX10(speed()), lesson, pools }),
    );
    sessionLesson = lesson;
    pending = [];
    abandonUntil = 0;
    paperEls.clear();
    screen = "session";
    audio.start(win.performance.now());
    renderStatus();
    // A review session has Thường only (canon §6.4): its legend says so and nothing else.
    const legend =
      lesson === null
        ? legendItem("plain", "Review words +2") + "<span>No new words or inner demons. Scores do not count toward mastery.</span>"
        : legendItem("minh", "New word +5") +
          legendItem("plain", tier === "tham-ngo" ? "On-topic review +2" : "Review +2") +
          legendItem("other", "Other topics +2") +
          legendItem("tamma", "Avoid inner demons −3") +
          (tier === "tham-ngo" ? "<span>Seeker · One in three inner demons looks like plain paper. Check the topic before typing.</span>" : "");
    main.innerHTML =
      '<section class="tt-session" data-screen="session"><div class="tt-hud"><span class="tt-time"></span><span class="tt-score"></span>' +
      (lesson !== null ? '<span>New words: <span class="tt-minh-dots" role="img"></span></span>' : "") + "<span>" + (lesson === null ? "Review session" : escapeHtml(lesson.name)) + " · " + TIER_NAME[tier] + "</span></div>" +
      (lesson !== null ? '<div class="tt-topic">Lesson topic: <b>' + escapeHtml(lesson.topicLabel) + "</b> (" + escapeHtml(groupVi(lesson.group)) + ")</div>" : "") +
      '<div class="tt-water" style="--points:' + session.points + '">' +
      Array.from({ length: session.points }, (_, point) => '<div class="tt-point" data-point="' + point + '"></div>').join("") +
      '</div><div class="tt-legend">' + legend + '</div><p class="tt-note" role="status"></p></section>';
    setKeys("Type a word · <kbd>Backspace</kbd> delete · <kbd>Esc</kbd> release · <kbd>Esc</kbd> twice to quit · Timer keeps running");
    lastFrame = win.performance.now();
    acc = 0;
    loop = runFrameLoop({ update: updateSession, draw: drawSession });
  }

  function updateSession(now: number): void {
    const s = session;
    if (s === null) return;
    acc += Math.min(Math.max(0, now - lastFrame), 60_000);
    lastFrame = now;
    let steps = 0;
    while (acc >= STEP_MS && !s.ended && steps < 600) {
      stepTinhTu(s, pending);
      pending = [];
      acc -= STEP_MS;
      steps += 1;
    }
    const events = drainEvents(s);
    audio.events(events, now);
    if (!doc.hidden) audio.frame(now);
    for (const record of sessionDrafts(s, events, author())) send(record);
    for (const event of events) {
      if (event.type === "key" && (event.result === KEY.wrong || event.result === KEY.switch) && event.serial >= 0) {
        const el = paperEls.get(event.serial);
        el?.classList.remove("tt-err");
        void el?.offsetWidth;
        el?.classList.add("tt-err");
      }
    }
    if (s.ended) finishSession();
  }

  function drawSession(): void {
    const s = session;
    if (s === null || screen !== "session") return;
    const left = Math.max(0, Math.ceil((s.endTick - s.tick) / SIM.tickHz));
    main.querySelector(".tt-time")!.textContent = left + " s";
    main.querySelector(".tt-score")!.textContent = "Session score: " + currentResult(s).score;
    const dots = main.querySelector(".tt-minh-dots");
    if (dots !== null) {
      const typed = s.minhWords.map((word) => s.typedCount[word]! > 0);
      const html = typed.map((done) => done ? LOTUS : BUD).join("");
      if (dots.innerHTML !== html) {
        dots.innerHTML = html;
        dots.setAttribute("aria-label", typed.filter(Boolean).length + " of " + typed.length + " typed");
      }
    }
    const live = new Set<number>();
    const locked = lockedPaper(s);
    for (const paper of s.papers) {
      live.add(paper.serial);
      let el = paperEls.get(paper.serial);
      if (el === undefined) {
        el = doc.createElement("div");
        const look = paperLook(paper);
        el.className = "tt-paper look-" + look;
        const gloss = glosses.get(paper.text);
        el.innerHTML =
          (LOOK_ICON[look] === "" ? "" : '<span class="tt-icon">' + LOOK_ICON[look] + "</span>") + '<span class="tt-word"></span>' +
          (paper.showMeaning && gloss !== undefined ? '<span class="tt-meaning">' + escapeHtml(shortGloss(gloss.vi)) + ' <span class="tt-ipa">' + escapeHtml(gloss.ipa) + "</span></span>" : "") +
          '<span class="tt-life"><i></i></span>';
        main.querySelector('[data-point="' + paper.point + '"]')?.append(el);
        paperEls.set(paper.serial, el);
      }
      const typed = typedLetters(s, paper);
      const word = el.querySelector<HTMLElement>(".tt-word")!;
      const html = wordHtml(paper.text, locked === paper ? typed : 0);
      if (word.innerHTML !== html) word.innerHTML = html;
      el.classList.toggle("is-locked", locked === paper);
      el.classList.toggle("in-grace", paper.graceFrom >= 0);
      const lifePct = Math.max(0, Math.min(100, ((paper.expires - s.tick) * 100) / Math.max(1, paper.expires - paper.born)));
      el.querySelector<HTMLElement>(".tt-life i")!.style.width = lifePct.toFixed(1) + "%";
    }
    for (const [serial, el] of paperEls) {
      if (live.has(serial)) continue;
      el.remove();
      paperEls.delete(serial);
    }
    const note = main.querySelector(".tt-note");
    if (note !== null) note.textContent = abandonUntil > win.performance.now() ? "Press Esc again to quit without scoring." : "";
  }

  function stopLoop(): void {
    audio.stop();
    loop?.stop();
    loop = null;
  }

  function finishSession(): void {
    const s = session!;
    stopLoop();
    summary = summarize(s);
    if (sessionLesson !== null) {
      const before = lessonProgress(sessionLesson), after = addSessionScore(before, summary.score);
      progress.set(sessionLesson.id, after);
      if (!before.linhNgo && after.linhNgo) {
        cue("meditation-enlighten");
        if (!debug && recordSource === "portal") void masterTechnique(sessionLesson.id, sessionLesson.name, Date.now()).then(showSaveFailure);
      }
    }
    renderEnd();
  }

  function abandonSession(): void {
    const s = session;
    stopLoop();
    if (s !== null) for (const record of sessionDrafts(s, drainEvents(s), author())) send(record);
    session = null;
    notice = "Session canceled. No points earned.";
    renderHome();
  }

  function sessionKey(event: KeyboardEvent, letter: string | null): boolean {
    const s = session;
    if (s === null) return false;
    if (letter !== null) {
      pending.push({ type: "letter", letter: letter.charCodeAt(0) - 97 });
      return true;
    }
    if (event.code === "Backspace") {
      pending.push({ type: "backspace" });
      return true;
    }
    if (event.code === "Escape") {
      if (lockedPaper(s) !== null || pending.length > 0) {
        pending.push({ type: "escape" });
        return true;
      }
      const now = win.performance.now();
      if (now < abandonUntil) abandonSession();
      else abandonUntil = now + ABANDON_MS;
      return true;
    }
    return false;
  }

  // ── End screen ────────────────────────────────────────────────────────────

  function renderEnd(): void {
    screen = "end";
    const result = summary!;
    const lesson = sessionLesson;
    const done = lesson === null ? null : lessonProgress(lesson);
    const missing = result.minhMissing;
    const status =
      lesson === null
        ? "Review sessions do not count toward mastery."
        : result.completed
          ? "Session complete! You typed all 6 new words."
          : "Try again to finish the lesson. Words missed: " + missing.join(", ") + ".";
    const minhList =
      lesson === null
        ? ""
        : "<h2>New lesson words</h2><ul class=\"tt-words\">" +
          lesson.words
            .map((word) => {
              const typed = result.minhTyped.includes(word.text);
              return '<li class="' + (typed ? "" : "is-missed") + '"><b>' + escapeHtml(word.text) + "</b> " + (typed ? LOTUS : BUD + " missed") + '<br><span class="tt-ipa">' + escapeHtml(word.ipa) + "</span> " + escapeHtml(shortGloss(word.vi)) + "</li>";
            })
            .join("") +
          "</ul>";
    const thuongList =
      result.thuongTyped.length === 0
        ? ""
        : '<h2>Review words typed</h2><ul class="tt-words">' +
          result.thuongTyped.map((text) => "<li><b>" + escapeHtml(text) + "</b> " + LOTUS + " " + escapeHtml(shortGloss(glosses.get(text)?.vi ?? "")) + "</li>").join("") +
          "</ul>";
    const wrongList =
      result.wrongWords.length === 0
        ? lesson === null
          ? ""
          : '<h2>Mistakes</h2><p class="tt-muted">None. You avoided every inner demon.</p>'
        : '<h2>Inner demons (−' + TINH_TU.wrongPoints + ' points each)</h2><ul class="tt-words">' +
          result.wrongWords
            .map((text) => {
              const gloss = glosses.get(text);
              return "<li><b>" + escapeHtml(text) + "</b> " + escapeHtml(shortGloss(gloss?.vi ?? "")) + '<br><span class="tt-muted">Outside the lesson topic</span></li>';
            })
            .join("") +
          "</ul>";
    const next = lesson !== null && !done?.linhNgo;
    const label = next ? "Next session" : "Return to Meditation Hall";
    main.innerHTML =
      '<section class="tt-end" data-screen="end"><h1>Session results · ' + (lesson === null ? "Review session" : escapeHtml(lesson.name)) + " · " + TIER_NAME[result.tier] + "</h1>" +
      '<p class="tt-end-score">Session score: ' + result.score + '</p>' +
      '<div class="tt-end__body" role="region" aria-label="Session details and words" tabindex="0"><p>' + escapeHtml(status) + "</p>" +
      "<p>New words ×" + TINH_TU.minhPoints + ": " + result.minh + " · Review words ×" + TINH_TU.thuongPoints + ": " + result.thuong + " · Mistakes ×−" + TINH_TU.wrongPoints + ": " + result.wrong + "</p>" +
      (done === null ? "" : '<p class="tt-progress">Mastery: <b>' + done.points + "/" + TINH_TU.full + "</b> · Sessions: " + done.sessions + (done.linhNgo ? '<span class="tt-done">' + LOOK_ICON.minh + 'Mastered</span>' : "") + "</p>") +
      minhList + thuongList + wrongList + '</div><div class="tt-actions">' +
      '<button type="button" data-tier="primary">' + label + '</button>' +
      (next ? '<button type="button" data-tier="secondary">Meditation Hall</button>' : "") + "</div></section>";
    const body = main.querySelector<HTMLElement>(".tt-end__body")!;
    watchScrollEdges(body);
    const primary = main.querySelector<HTMLButtonElement>('[data-tier="primary"]')!;
    primary.onclick = next ? () => startKhauQuyet(lesson) : renderHome;
    const secondary = main.querySelector<HTMLButtonElement>('[data-tier="secondary"]');
    if (secondary) secondary.onclick = renderHome;
    setKeys("<kbd>↑</kbd><kbd>↓</kbd> scroll · <kbd>Enter</kbd> confirm · <kbd>Esc</kbd> return to Meditation Hall");
    renderStatus();
    primary.focus({ preventScroll: true });
  }

  function endKey(event: KeyboardEvent): boolean {
    switch (event.code) {
      case "Tab":
        controlsTab(event.shiftKey, ".tt-end__body, .tt-actions button");
        return true;
      case "Escape":
        renderHome();
        return true;
      case "ArrowUp":
      case "ArrowDown":
      case "PageUp":
      case "PageDown": {
        const body = main.querySelector<HTMLElement>(".tt-end__body")!;
        const distance = event.code.startsWith("Page") ? body.clientHeight * .85 : 48;
        body.scrollTop += event.code.endsWith("Up") ? -distance : distance;
        return true;
      }
      case "Enter":
      case "NumpadEnter": {
        const tier = doc.activeElement?.matches('[data-tier="secondary"]') ? "secondary" : "primary";
        main.querySelector<HTMLButtonElement>('[data-tier="' + tier + '"]')?.click();
        return true;
      }
      default:
        return false;
    }
  }

  // ── Keyboard ──────────────────────────────────────────────────────────────

  function showIme(): void {
    imeBanner.hidden = false;
    // The banner takes height from the list: keep the chosen row in view.
    main.querySelector(".tt-rows .is-selected, .tt-kq .is-current")?.scrollIntoView?.({ block: "nearest" });
    win.clearTimeout(imeTimer);
    imeTimer = win.setTimeout(() => (imeBanner.hidden = true), IME_NOTICE_MS);
  }

  win.addEventListener(
    "keydown",
    (event) => {
      if (vietnameseInputSign(event)) showIme();
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const letter = typedLetter(event);
      const before = { screen, row, tier, speedChoice };
      let handled = false;
      if (screen === "home") handled = homeKey(event);
      else if (screen === "khau-quyet") handled = khauQuyetKey(event, letter);
      else if (screen === "session") handled = sessionKey(event, letter);
      else if (screen === "end") handled = endKey(event);
      if (handled) {
        if (screen !== before.screen) cue(event.code === "Escape" ? "ui-back" : "ui-panel-open");
        else if (row !== before.row || tier !== before.tier || speedChoice !== before.speedChoice) cue("ui-cursor-move");
        else if ((event.code === "Enter" || event.code === "NumpadEnter") && screen !== "session") cue("ui-confirm");
      }
      if (handled || event.code === "Backspace" || event.code.startsWith("Arrow")) event.preventDefault();
    },
    true,
  );

  if (debug) {
    (win as unknown as Record<string, unknown>)["__tt"] = {
      state: () => ({
        screen,
        row,
        tier,
        notice,
        remaining: ledger.remaining(Date.now()),
        records: recordSource,
        khauQuyet: kq === null ? null : { index: kq.index, words: kq.lesson.words.map((word) => word.text) },
        session:
          session === null
            ? null
            : {
                tick: session.tick,
                endTick: session.endTick,
                ended: session.ended,
                lessonGroup: session.init.lessonGroup,
                result: currentResult(session),
                locked: lockedPaper(session)?.serial ?? -1,
                papers: session.papers.map((paper) => ({
                  serial: paper.serial,
                  text: paper.text,
                  kind: paper.kind,
                  labelled: paper.labelled,
                  otherGroup: paper.otherGroup,
                  showMeaning: paper.showMeaning,
                  group: paper.group,
                  typed: typedLetters(session!, paper),
                  expires: paper.expires,
                })),
              },
        summary,
        progress: Object.fromEntries(progress),
        learning: { sent: sender.sent, refused: sender.refused },
      }),
    };
  }

  main.innerHTML = '<p class="tt-muted" data-screen="loading">Opening Meditation Hall…</p>';
  void loadRecords(bridge, TRIAL_WORDS, TRIAL_LESSONS, Date.now()).then((result) => {
    records = result.records;
    recordSource = result.source;
    renderHome();
  });
}
