// Source: games/dragon-hold/src/ui/learning-frame.ts @06cd4e6 createReviewCard (adapted: canon §17's three kinds — hear then type, read the meaning then type, pick the meaning 1 of 3 with keys 1/2/3; a KeyPanel of the input router; one `review-card{seat, wordId, correct}` command per answer; no screen-zone placement yet (Lane 6's screen-zones.ts); no Tab replay)
/**
 * Thẻ Ôn (canon §17, §14.2): at a break, up to 3 questions from the wave just
 * played (Ẩu → typed with the meaning shown → new; app/learning.ts), kinds
 * rotating: hear then type (`listening`), read the meaning then type
 * (`review-card`), pick the meaning 1 of 3 with keys 1/2/3 (`meaning-recall`).
 * While it is open the break clock stops (the app does not step the sim) and
 * the combat letter layer hides (the learning frame is covered). A right
 * answer sends `review-card` (Linh Sa in the sim); a wrong one costs nothing
 * and both outcomes show the word, meaning and IPA. Meaning-type questions
 * cannot play the answer until submitted.
 * The panel's steps (`ReviewModel`) are pure and tested in node.
 * Owner: Lane 3.
 */
import type { CommandSink, FrameInfo, Presenter } from "../app/contracts";
import type { KeyPanel } from "../app/input-router";
import type { ReviewQuestion } from "../app/learning";
import type { KeyAction } from "../content/rules";
import type { SimEvent, World } from "../content/types";
import type { UiSound } from "../audio/hooks";
import { menuIcon } from "./key-legend";
import type { CardLetters } from "./card-typing";
import { keyFor, type Keymap } from "./settings/model";
import { keyCap, motionReduced } from "./skin";
import { reviewTyping, panelBox } from "./review-panel";
import { node } from "./learning-frame";

/** UI timings (not rules): next question after a right answer, after a wrong one. */
export const REVIEW_MS = { right: 800, wrong: 1800 } as const;

export type ReviewStep =
  | { readonly kind: "none" }
  | { readonly kind: "answered"; readonly question: ReviewQuestion; readonly correct: boolean; readonly answer: string; readonly responseMs: number }
  | { readonly kind: "closed" };

const PICKS: Readonly<Partial<Record<KeyAction, number>>> = { "item-1": 0, "item-2": 1, "item-3": 2 };

/** Thẻ Ôn's steps, no DOM. */
export class ReviewModel {
  index = 0;
  typed = "";
  waiting = false;
  open = false;
  private startedAt = 0;

  readonly questions: ReviewQuestion[];
  constructor(questions: readonly ReviewQuestion[]) { this.questions = [...questions]; }

  get question(): ReviewQuestion | null {
    return this.open ? (this.questions[this.index] ?? null) : null;
  }

  start(nowMs: number): boolean {
    if (this.questions.length === 0) return false;
    this.open = true;
    this.index = 0;
    this.typed = "";
    this.waiting = false;
    this.startedAt = nowMs;
    return true;
  }

  private answer(correct: boolean, answer: string, nowMs: number): ReviewStep {
    this.waiting = true;
    return { kind: "answered", question: this.question!, correct, answer, responseMs: Math.max(0, nowMs - this.startedAt) };
  }

  /** A full answer stays editable until Enter. */
  letter(letter: string, _nowMs: number): ReviewStep {
    const question = this.question;
    if (question === null || this.waiting || question.kind === "meaning-pick" || !/^[a-z]$/.test(letter) || this.typed.length >= question.text.length) return { kind: "none" };
    this.typed += letter;
    return { kind: "none" };
  }

  /** Keys 1/2/3 (or a click) on a meaning-pick question. */
  pick(choice: number, nowMs: number): ReviewStep {
    const question = this.question;
    if (question === null || this.waiting || question.kind !== "meaning-pick" || choice < 0 || choice >= question.choices.length) return { kind: "none" };
    return this.answer(choice === question.answer, question.choices[choice]!, nowMs);
  }

  backspace(): void {
    if (this.question !== null && !this.waiting) this.typed = this.typed.slice(0, -1);
  }

  enter(nowMs: number): ReviewStep {
    const question = this.question;
    if (question === null || this.waiting || question.kind === "meaning-pick" || this.typed.length === 0) return { kind: "none" };
    return this.answer(this.typed === question.text, this.typed, nowMs);
  }

  close(): ReviewStep {
    if (!this.open) return { kind: "none" };
    this.open = false;
    return { kind: "closed" };
  }

  next(nowMs: number): void {
    this.waiting = false;
    this.index += 1;
    this.typed = "";
    this.startedAt = nowMs;
    if (this.index >= this.questions.length) this.open = false;
  }
}

const KIND_TITLES: Readonly<Record<ReviewQuestion["kind"], string>> = {
  listening: "Listen, then type",
  "meaning-type": "Type the word",
  "meaning-pick": "Choose the meaning",
};

export interface ReviewHooks {
  /** The learning session (app/learning.ts): questions and events. */
  readonly learning?: {
    review(question: ReviewQuestion, correct: boolean, responseMs: number, answer: string): unknown;
    reviewQuestions(wave: number): ReviewQuestion[];
    reviewShown?(question: ReviewQuestion): void;
  };
  readonly keymap?: Keymap | (() => Keymap);
  readonly reduced?: () => boolean;
  readonly letters?: () => Partial<CardLetters>;
  readonly claimSound?: () => void;
  readonly onTyping?: (back: boolean) => void;
  readonly onSound?: (id: UiSound) => void;
  readonly speak?: (text: string) => void;
  readonly readWord?: (text: string, failed: () => void) => boolean;
  readonly reading?: () => boolean;
  readonly blocked?: () => boolean;
  readonly stop?: () => void;
  readonly prepare?: (words: string[]) => void;
  readonly onClose?: () => void;
  readonly now?: () => number;
  readonly later?: (ms: number, run: () => void) => void;
}

export type ReviewCardPanel = KeyPanel & Presenter & { replay(): boolean; open(questions?: readonly ReviewQuestion[]): void; close(): void };

export function createReviewCard(host: HTMLElement, sink: CommandSink, seat: number, hooks: ReviewHooks = {}): ReviewCardPanel {
  const doc = host.ownerDocument;
  const box = panelBox(host, "Review card");
  const speaker = menuIcon(doc, "listen");
  let typing: ReturnType<typeof reviewTyping> | undefined;
  const letters = hooks.letters ?? (() => ({}));
  const reduced = hooks.reduced ?? (() => motionReduced(doc.documentElement));
  let wallet: World["economy"]["wallets"][number] | undefined;
  let marks: ("right" | "wrong")[] = [];
  function progress() {
    const count = model.questions.length;
    const buds = model.questions.map((_, i) => {
      const bud = node(doc, "i", marks[i] || (i === model.index ? "now" : "next"));
      bud.setAttribute("aria-hidden", "true");
      return bud;
    });
    box.step.replaceChildren(...buds, node(doc, "b", "", `${model.index + 1} / ${count}`));
    box.balance(wallet?.linhSa);
  }
  function showWord(text: string, display: boolean) {
    typing?.dispose();
    typing = reviewTyping(box.root, display ? box.word : box.answer, model.question!.text.length, seat, letters, reduced, display);
    typing.update(text);
  }
  const empty: Keymap = {};
  const map = () => typeof hooks.keymap === "function" ? hooks.keymap() : hooks.keymap ?? empty;
  let displayedKeys = map();
  const shortcuts = new Map<KeyAction, HTMLElement>();
  function shortcut(action: KeyAction) {
    const key = cap(keyCap(keyFor(action, displayedKeys)));
    shortcuts.set(action, key);
    return key;
  }
  const cap = (text: string) => node(doc, "kbd", "ic-key-hint", text);
  const listenState = (locked: boolean) => {
    const shortcut = !Object.values(map()).includes("Slash");
    box.listen.hidden = !hooks.speak && !hooks.readWord;
    box.listen.disabled = locked;
    box.listen.replaceChildren(speaker, node(doc, "span", "", locked ? "Listen after answering" : "Listen"),
      ...(shortcut ? [cap("/")] : []));
    if (shortcut && !locked) box.listen.setAttribute("aria-keyshortcuts", "/");
    else box.listen.removeAttribute("aria-keyshortcuts");
  };
  const now = hooks.now ?? (() => performance.now());
  let answerTimer: ReturnType<typeof setTimeout> | undefined;
  let deferred: (() => void) | undefined;
  const later = hooks.later ?? ((ms: number, run: () => void) => { answerTimer = setTimeout(run, ms); });
  function cancelAdvance() {
    clearTimeout(answerTimer);
    deferred = undefined;
  }
  let model = new ReviewModel([]);
  let closing = false;
  let idleAt = Infinity;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let priorFocus: HTMLElement | null = null;
  let lastWave = 0;
  const soundOnFocus = (button: HTMLButtonElement) => {
    button.addEventListener("focus", () => {
      if (button.matches(":focus-visible")) hooks.onSound?.("ui-cursor-move");
    });
  };
  [box.listen, box.submit, box.close].forEach(soundOnFocus);
  box.close.addEventListener("click", () => close());
  box.submit.addEventListener("click", () => handle(model.enter(now())));
  function replay(initial = false): boolean {
    const question = model.question;
    if (!question || (!model.waiting && question.kind === "meaning-type")) return false;
    const current = model;
    const fallback = () => {
      // Only the first prompt may change question kind. A failed replay
      // (for example after muting) must never discard the learner's answer.
      if (!initial || current !== model || model.waiting || model.question !== question || question.kind !== "listening") return;
      if (!question.vi) {
        if (model.typed) return; // The download failed after the learner started typing.
        model.next(now());
        if (model.open) show();
        else close();
        return;
      }
      model.questions[model.index] = { ...question, kind: "meaning-type" };
      draw();
    };
    if (hooks.readWord) {
      if (!hooks.readWord(question.text, fallback)) fallback();
    } else hooks.speak?.(question.text);
    return true;
  }
  box.listen.addEventListener("click", () => {
    replay();
    box.root.focus();
  });

  // Keep the full Vietnamese gloss. Fit only when a long line would push into the verdict.
  let viewport = "";
  const viewportKey = (view: Window) => [view.innerWidth, view.innerHeight,
    doc.documentElement.style.getPropertyValue("--ic-text-scale")].join("/");
  function fitClues() {
    const view = doc.defaultView;
    if (!view || !box.stage.clientHeight) return;
    viewport = viewportKey(view);
    const unit = box.stage.clientHeight / 1080;
    const fit = (element: HTMLElement, height: number) => {
      element.style.fontSize = "";
      let size = parseFloat(view.getComputedStyle(element).fontSize);
      while (size > 18*unit && (element.scrollHeight > height*unit + 1 || element.scrollWidth > element.clientWidth + 1)) {
        size = Math.max(18*unit, size * .9);
        element.style.fontSize = size + "px";
      }
    };
    fit(box.mean, 118);
    fit(box.ipa, 70);
    for (const button of box.choices.children) fit(button as HTMLElement, 84);
    fit(box.result, 148);
  }
  const draw = (): void => {
    const question = model.question;
    if (question === null) return;
    box.light(null, reduced());
    box.root.classList.toggle("is-still", reduced());
    box.stage.classList.toggle("is-correction", false);
    displayedKeys = map();
    shortcuts.clear();
    const pick = question.kind === "meaning-pick";
    box.root.classList.toggle("is-pick", pick);
    progress();
    box.title.textContent = KIND_TITLES[question.kind];
    box.close.replaceChildren(shortcut("escape"), "Close");
    box.submit.replaceChildren(shortcut("enter"), "Submit");
    box.submit.disabled = !model.typed;
    box.submit.hidden = model.typed.length !== question.text.length;
    box.keys.replaceChildren(shortcut("backspace"), " Erase");
    if (pick) box.actions.replaceChildren(box.close);
    else box.actions.replaceChildren(box.keys, box.submit, box.close);
    showWord(pick ? question.text : model.typed, pick);
    box.ipa.textContent = question.ipa.trim();
    box.mean.textContent = pick ? "" : question.vi.trim();
    listenState(question.kind === "meaning-type");
    if (question.kind === "meaning-pick") {
      const longest = Math.max(...question.choices.map(c => c.length));
      box.stage.style.setProperty("--choices-r", longest > 12 ? "67%" : "49%");
      box.choices.replaceChildren(
        ...question.choices.map((choice, k) => {
          const button = node(doc, "button", "ic-lpanel__choice");
          button.type = "button";
          button.dataset.tier = "quiet";
          const meaning = node(doc, "span", "", choice);
          meaning.lang = "vi";
          button.append(shortcut(`item-${k + 1}` as KeyAction), meaning);
          soundOnFocus(button);
          button.addEventListener("click", () => handle(model.pick(k, now())));
          return button;
        }),
      );
      hooks.learning?.reviewShown?.(question);
    } else {
      box.choices.replaceChildren();
    }
    box.result.textContent = "";
    box.result.className = "ic-lpanel__result";
    fitClues();
    if (!reduced()) box.stage.animate?.([{ opacity:.12, translate:"0 10px" }, { opacity:1, translate:"0 0" }],
      { duration:280, easing:"ease-out" });
  };
  const show = (): void => {
    idleAt = now() + 1200;
    hooks.stop?.();
    hooks.prepare?.(model.questions.slice(model.index, model.index + 2).map(q => q.text));
    draw();
    box.root.focus();
    replay(true);
  };
  const finish = (): void => {
    clearTimeout(closeTimer);
    closing = false;
    box.root.hidden = true;
    box.chest.release();
    box.light(null, true);
    typing?.dispose();
    typing = undefined;
    priorFocus?.focus({ preventScroll: true });
    priorFocus = null;
    hooks.onSound?.("review-close");
    hooks.onClose?.();
  };
  const close = (automatic = false): void => {
    if (box.root.hidden) return;
    // The delegate would otherwise play Back immediately, before the lid lands.
    if (!automatic) hooks.claimSound?.();
    cancelAdvance();
    if (closing) return finish();
    hooks.stop?.();
    model.close();
    if (reduced() || !box.chest.close(automatic)) return finish();
    // Keep the break clock paused and the last answer visible until the lid lands.
    closing = true;
    box.root.focus();
    box.stage.inert = true;
    // A missing or blocked page must never trap the player in the dialog.
    closeTimer = setTimeout(finish, automatic ? 2800 : 1300);
  };
  function handle(step: ReviewStep): void {
    box.submit.disabled = model.waiting || !model.typed;
    box.submit.hidden = model.waiting || model.typed.length !== model.question?.text.length;
    if (step.kind === "answered") {
      const { question, correct } = step;
      const answered = model;
      box.root.classList.toggle("is-pick", false);
      box.choices.replaceChildren();
      box.actions.replaceChildren(box.close);
      // Commands apply synchronously, even with the break clock stopped. Show only the actual credit.
      const before = wallet?.linhSa;
      sink({ type: "review-card", seat, wordId: question.wordId, correct });
      hooks.learning?.review(question, correct, step.responseMs, step.answer);
      const paid = wallet && before !== undefined ? wallet.linhSa - before : 0;
      marks[model.index] = correct ? "right" : "wrong";
      progress();
      if (question.kind !== "meaning-pick") showWord(question.text, true);
      box.stage.classList.toggle("is-correction", !correct && question.kind !== "meaning-pick");
      box.mean.textContent = question.vi.trim();
      listenState(false);
      box.root.focus();
      replay();
      if (correct) {
        box.result.textContent = "Correct! ";
        if (paid > 0) {
          const reward = node(doc, "span", "ic-lpanel__reward", "+" + paid);
          reward.append(node(doc, "small", "", " Gold"));
          box.result.append(reward);
        }
      } else if (question.kind === "meaning-pick") {
        const wrong = node(doc, "strong", "", step.answer);
        wrong.lang = "vi";
        box.result.replaceChildren(node(doc, "span", "", "Not quite. You chose "), wrong);
      } else {
        const attempt = node(doc, "span", "");
        for (let i = 0; i < question.text.length; i++) {
          const c = step.answer[i];
          attempt.append(c === question.text[i] ? doc.createTextNode(c!) : node(doc, "strong", "", c ?? "·"));
        }
        box.result.replaceChildren(node(doc, "span", "", "Almost. You typed "), attempt);
      }
      box.result.className = "ic-lpanel__result " + (correct ? "is-right" : "is-wrong");
      box.light(correct, reduced());
      hooks.onSound?.(correct ? "review-right" : "review-wrong");
      fitClues();
      const deadline = now() + 5000;
      const advance = () => {
        if (model !== answered || !model.open || model.question !== question) return;
        // A focus pause is temporary. Never treat it as a missing listening voice.
        if (hooks.blocked?.()) { deferred = advance; return; }
        if (hooks.reading?.() && now() < deadline) return later(40, advance);
        model.next(now());
        if (model.open) show();
        else {
          // A failed listening card without a gloss may have been skipped.
          if (marks.filter(Boolean).length === 3) hooks.onSound?.("review-complete");
          close(true);
        }
      };
      later(correct ? REVIEW_MS.right : REVIEW_MS.wrong, advance);
    } else if (step.kind === "closed") close();
    else if (!model.waiting && model.question?.kind !== "meaning-pick") typing?.update(model.typed);
  }

  return {
    replay,
    get isOpen() {
      return model.open || closing;
    },
    open(questions?: readonly ReviewQuestion[]): void {
      const next = new ReviewModel(questions ?? hooks.learning?.reviewQuestions(lastWave) ?? []);
      if (!next.start(now())) return;
      cancelAdvance();
      clearTimeout(closeTimer);
      closing = false;
      box.stage.inert = false;
      box.openArt(reduced());
      model = next;
      marks = [];
      if (box.root.hidden) priorFocus = doc.activeElement as HTMLElement | null;
      box.root.hidden = false;
      hooks.onSound?.("review-open");
      show();
    },
    close,
    handleLetter(letter: string): boolean {
      if (closing) return true;
      if (!model.open) return false;
      const before = model.typed;
      const step = model.letter(letter, now());
      // Never reveal correctness before the learner submits.
      if (before !== model.typed) hooks.onTyping?.(false);
      handle(step);
      return true;
    },
    handleAction(action: KeyAction): boolean {
      if (closing) {
        if (action === "escape") close();
        return true;
      }
      if (!model.open) return false;
      const pick = PICKS[action];
      if (pick !== undefined) handle(model.pick(pick, now()));
      else if (action === "escape") close();
      else if (action === "backspace") {
        const before = model.typed;
        model.backspace();
        if (before !== model.typed) hooks.onTyping?.(true);
        handle({ kind: "none" });
      } else if (action === "enter") handle(model.enter(now()));
      return true;
    },
    onEvents(events: readonly SimEvent[], world: World): void {
      wallet = world.economy?.wallets[seat];
      for (const event of events) if (event.type === "wave-end") lastWave = event.wave;
    },
    frame(world: World, info: FrameInfo): void {
      const next = world.economy?.wallets[seat];
      if (wallet !== next) {
        wallet = next;
        if (model.open) box.balance(wallet?.linhSa);
      }
      if (deferred && !hooks.blocked?.()) {
        const advance = deferred;
        deferred = undefined;
        advance();
      }
      if (!model.open && !closing) return;
      const keys = map();
      if (model.open && keys !== displayedKeys) {
        displayedKeys = keys;
        for (const [action, key] of shortcuts) key.textContent = keyCap(keyFor(action, keys));
        listenState(!model.waiting && model.question?.kind === "meaning-type");
        fitClues();
      }
      const still = reduced();
      if (box.root.classList.contains("is-still") !== still) {
        box.root.classList.toggle("is-still", still);
        if (still) box.light(null, true);
      }
      if (!box.chest.frame(info.now, still) && closing) return finish();
      if (model.open && !model.waiting && !doc.hidden && box.chest.resting && info.now >= idleAt && !hooks.blocked?.()) {
        idleAt = info.now + 2400;
        hooks.onSound?.("review-idle");
      }
      const view = doc.defaultView;
      if (view && viewport !== viewportKey(view)) fitClues();
      typing?.frame(info.now);
    },
    dispose(): void {
      cancelAdvance();
      clearTimeout(closeTimer);
      closing = false;
      box.chest.release();
      if (model.open) hooks.stop?.();
      typing?.dispose();
      model.close();
      box.root.remove();
    },
  };
}
