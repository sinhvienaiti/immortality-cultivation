import { describe, expect, it, vi } from "vitest";
import type { World } from "../../src/content/types";
import { createNewWordLedger } from "../../src/typing/new-word-ledger";
import { createLearning, type ReviewQuestion } from "../../src/app/learning";
import { createReviewCard } from "../../src/ui/review-card";
import { TestDocument, TestNode } from "./word-fx-dom";

class ButtonNode extends TestNode {
  disabled = false;
  handlers = new Map<string, () => void>();
  addEventListener(name: string, callback: () => void) { this.handlers.set(name, callback); }
  click() { if (!this.disabled) this.handlers.get("click")?.(); }
  focus() { this.handlers.get("focus")?.(); }
  matches(selector: string) { return selector === ":focus-visible"; }
  override append(...nodes: (TestNode | string)[]) {
    super.append(...nodes.map(n => typeof n === "string" ? this.ownerDocument.createTextNode(n) : n));
  }
}
class ReviewDocument extends TestDocument {
  override createElement(tag: string) { return new ButtonNode(this, tag); }
}
const q: ReviewQuestion = { wordId: "r", text: "river", vi: "sông", ipa: "/ˈrɪvər/", kind: "meaning-type", choices: [], answer: -1 };
const pick: ReviewQuestion = { ...q, kind: "meaning-pick", choices: ["núi", "sông", "hồ"], answer: 1 };
function setup() {
  const host = new ReviewDocument().createElement("main");
  const send = vi.fn(), speak = vi.fn(), onSound = vi.fn(), later = vi.fn();
  const panel = createReviewCard(host as unknown as HTMLElement, send, 1, {
    keymap: { enter: "Digit9", "item-1": "Digit7" }, speak, onSound, later,
  });
  const get = (name: string) => host.find(n => n.classList.contains("ic-lpanel__" + name)) as ButtonNode;
  const caps = (name: string) => get(name).all(n => n.tag === "kbd").map(n => n.textContent);
  const primary = () => host.all(n => n.dataset.tier === "primary");
  return { panel, send, speak, onSound, later, get, caps, primary };
}

describe("review controls", () => {
  it.each(["listening", "meaning-type", "meaning-pick"] as const)("reveals and reads %s at the right boundaries", kind => {
    const { panel, speak, get } = setup();
    const pickMode = kind === "meaning-pick";
    panel.open([{ ...pick, kind }]);
    expect(get("word").textContent).toBe(pickMode ? q.text : "");
    expect(get("ipa").textContent).toBe(q.ipa);
    expect(get("mean").textContent).toBe(pickMode ? "" : q.vi);
    expect(get("listen").textContent).toContain("/");
    expect(panel.replay()).toBe(kind !== "meaning-type");
    expect(speak).toHaveBeenCalledTimes(kind === "meaning-type" ? 0 : 2);
    speak.mockClear();
    if (pickMode) panel.handleAction("item-2");
    else {
      for (const c of q.text) panel.handleLetter(c);
      expect(speak).not.toHaveBeenCalled();
      expect(get("submit").hidden).toBe(false);
      panel.handleAction("backspace");
      expect(get("submit").hidden).toBe(true);
      panel.handleLetter("r");
      panel.handleAction("enter");
    }
    expect(speak.mock.calls).toEqual([[q.text]]);
    expect(panel.replay()).toBe(true);
    expect(speak.mock.calls).toEqual([[q.text], [q.text]]);
    expect(get("word").textContent).toBe(q.text);
    expect(get("ipa").textContent).toBe(q.ipa);
    expect(get("mean").textContent).toBe(q.vi);
  });

  it("falls back silently to meaning, then waits for the missed answer to finish", () => {
    const host = new ReviewDocument().createElement("main");
    const readWord = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
    const later = vi.fn(), reading = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    const panel = createReviewCard(host as unknown as HTMLElement, vi.fn(), 0, { readWord, later, reading });
    panel.open([{ ...q, kind: "listening" }, pick]);
    expect(panel.replay()).toBe(false);
    panel.handleLetter("x");
    panel.handleAction("enter");
    expect(later.mock.calls[0]![0]).toBe(1800);
    later.mock.calls[0]![1]();
    expect(readWord).toHaveBeenCalledTimes(2);
    later.mock.calls[1]![1]();
    expect(readWord).toHaveBeenCalledTimes(3);
  });
  it("uses remapped keys on the active question and reserves Submit for typing", () => {
    const { panel, caps, primary, get } = setup();
    panel.open([q]);
    expect(caps("keys")).toEqual(["⌫"]);
    expect(primary()).toHaveLength(1);
    expect(caps("submit")).toEqual(["9"]);
    expect(get("submit").disabled).toBe(true);
    panel.open([pick]);
    expect(primary()).toHaveLength(0);
    expect(caps("choices")).toEqual(["7", "2", "3"]);
    expect(caps("actions")).toEqual(["Esc"]);
    expect(get("title").textContent).toBe("Choose the meaning");
    expect(get("step").textContent).toContain("1 / 1");
  });
  it.each(["row", "digit", "submit", "enter", "complete"])("sends exactly one command via %s", route => {
    const { panel, get, send, onSound } = setup();
    panel.open([route === "row" || route === "digit" ? pick : q]);
    if (route === "row") get("choice").click();
    else if (route === "digit") panel.handleAction("item-2");
    else {
      for (const letter of route === "complete" ? "river" : "riv") panel.handleLetter(letter);
      if (route === "submit") get("submit").click();
      else panel.handleAction("enter");
      expect(get("actions").textContent).not.toContain("Submit");
    }
    panel.handleAction("enter");
    panel.handleAction("item-2");
    expect(send.mock.calls).toEqual([[{ type: "review-card", seat: 1, wordId: "r", correct: route === "digit" || route === "complete" }]]);
    expect(onSound.mock.calls).toEqual([["review-open"], [route === "digit" || route === "complete" ? "review-right" : "review-wrong"]]);
    if (route === "row" || route === "digit") {
      expect(get("choices").children).toHaveLength(0);
      expect(get("result").textContent).toContain(route === "row" ? "núi" : "Correct!");
    }
  });
  it("replays audio, focuses and closes by mouse or Escape without commands", () => {
    const { panel, get, speak, send, onSound } = setup();
    panel.open([{ ...q, kind: "listening" }]);
    get("listen").focus();
    get("listen").click();
    expect(speak.mock.calls).toEqual([["river"], ["river"]]);
    get("close").click();
    expect(panel.isOpen).toBe(false);
    panel.open([pick]);
    panel.handleAction("escape");
    expect(panel.isOpen).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(onSound.mock.calls).toEqual([["review-open"], ["ui-cursor-move"], ["review-close"], ["review-open"], ["review-close"]]);
  });
  it("marks three submitted answers once, including corrections, and never rewards a skip", () => {
    const { panel, onSound, later } = setup();
    panel.open([pick, pick, pick]);
    for (let i = 0; i < 3; ++i) {
      panel.handleAction(i === 1 ? "item-1" : "item-2");
      panel.replay();
      later.mock.calls[i]![1]();
    }
    later.mock.calls[2]![1]();
    expect(onSound.mock.calls.flat()).toEqual(["review-open", "review-right", "review-wrong", "review-right", "review-complete", "review-close"]);
    onSound.mockClear();
    panel.open([pick, pick, pick]);
    panel.handleAction("item-2");
    panel.handleAction("escape");
    later.mock.calls[3]![1]();
    expect(onSound.mock.calls.flat()).toEqual(["review-open", "review-right", "review-close"]);
  });
  it("does not advance a reopened review on the old timer", () => {
    const { panel, later } = setup();
    panel.open([pick]);
    panel.handleAction("item-1");
    panel.close();
    panel.open([q]);
    later.mock.calls[0]![1]();
    expect(panel.isOpen).toBe(true);
  });
});

it("keeps the answer out of text and labels and animates only the input on the presentation clock", () => {
  const host = new ReviewDocument().createElement("main");
  const readWord = vi.fn(() => true), stop = vi.fn(), prepare = vi.fn(), later = vi.fn();
  const panel = createReviewCard(host as unknown as HTMLElement, vi.fn(), 0, {
    letters: () => ({livingText:"breath", letterEffect:"golden-strike"}), readWord, prepare, stop, later,
  });
  const slot = (name:string) => host.find(n => n.classList.contains("ic-lpanel__" + name)) as ButtonNode;
  panel.open([{...q,kind:"listening"},q,pick]);
  const frame = (now:number) => panel.frame({tick:12} as never, {now} as never);
  for (const kind of ["listening","meaning-type"]) {
    expect(slot("listen").disabled).toBe(kind === "meaning-type");
    if (kind === "meaning-type") expect(slot("listen").textContent).toContain("Listen after answering");
    expect(panel.replay()).toBe(kind === "listening");
    panel.handleLetter("x"); panel.handleLetter("y");
    frame(40); frame(340);
    expect(slot("answer").textContent).toBe("xy");
    expect(host.textContent).not.toContain(q.text);
    expect(host.all(n => n.getAttribute("aria-label")?.includes(q.text) ?? false)).toHaveLength(0);
    expect(host.all(n => n.classList.contains("is-error") || n.classList.contains("is-done"))).toHaveLength(0);
    const letter = slot("answer").children[1]!;
    const transform = () => letter.style.getPropertyValue("transform");
    const before = transform();
    frame(640);
    expect(transform()).not.toBe(before);
    panel.handleAction("backspace");
    expect(slot("answer").textContent).toBe("x");
    readWord.mockClear();
    panel.handleAction("enter");
    expect(readWord).toHaveBeenCalledTimes(1);
    expect(slot("word").textContent).toBe(q.text);
    expect(slot("listen").disabled).toBe(false);
    expect(later.mock.calls[0]![0]).toBe(1800);
    later.mock.calls.shift()![1]();
  }
  expect(prepare).toHaveBeenCalledTimes(3);
  expect(stop).toHaveBeenCalledTimes(3);
  expect(slot("mean").textContent).toBe("");
  expect(readWord).toHaveBeenCalledTimes(2);
  panel.handleAction("item-2");
  expect(readWord).toHaveBeenCalledTimes(3);
  expect(later.mock.calls[0]![0]).toBe(800);
  later.mock.calls[0]![1]();
  expect(stop).toHaveBeenCalledTimes(4);
  expect(panel.isOpen).toBe(false);
});

it("drops the replay shortcut when Slash is bound, leaving the mouse and missing clues usable", () => {
  const host = new ReviewDocument().createElement("main");
  const readWord = vi.fn(() => true);
  const panel = createReviewCard(host as unknown as HTMLElement, vi.fn(), 0, { readWord, keymap:{upgrade:"Slash"} });
  panel.open([{...q, kind:"listening", ipa:"", vi:""}]);
  const button = host.find(n => n.classList.contains("ic-lpanel__listen")) as ButtonNode;
  expect(button.textContent).not.toContain("/");
  expect(button.hasAttribute("aria-keyshortcuts")).toBe(false);
  expect(host.find(n => n.className === "ic-lpanel__clue")!.textContent).toBe("");
  button.click();
  expect(readWord).toHaveBeenCalledTimes(2);
});

it("retains the player's ink after a fast replacement and clears motion and stale answers", () => {
  const host = new ReviewDocument().createElement("main");
  let contrast = false;
  const panel = createReviewCard(host as unknown as HTMLElement, vi.fn(), 0, {
    letters: () => ({ livingText: "dragon", wordStyle: "imperial-gold", highContrastWords: contrast }),
    readWord: () => true, later: vi.fn(),
  });
  const frame = (now: number) => panel.frame({ tick: 7 } as never, { now } as never);
  const animated = () => host.all(n => n.classList.contains("ic-lively")).map(n => n.textContent);
  panel.open([q]);
  const answer = host.find(n => n.classList.contains("ic-lpanel__answer"))!;
  const listen = host.find(n => n.classList.contains("ic-lpanel__listen"))!;
  expect(listen.hasAttribute("aria-keyshortcuts")).toBe(false);
  panel.handleLetter("r");
  panel.handleLetter("x");
  frame(100);
  expect(answer.dataset.wordStyle).toBe("imperial-gold");
  expect(animated()).toEqual(["r", "x"]);
  panel.handleAction("backspace");
  panel.handleLetter("i");
  frame(140);
  expect(animated()).toEqual(["r", "i"]);
  expect(answer.getAttribute("aria-label")).toContain("ri, 2 of 5");
  contrast = true;
  frame(340);
  expect(animated()).toEqual([]);
  expect(answer.dataset.wordStyle).toBe("classic");
  panel.handleAction("enter");
  expect(listen.getAttribute("aria-keyshortcuts")).toBe("/");
  expect(answer.getAttribute("aria-label")).toBeNull();
  panel.close();
  panel.open([{ ...q, kind: "listening" }]);
  expect(host.textContent).not.toContain("river");
  expect(answer.textContent).toBe("");
  panel.dispose();
  expect(host.children).toHaveLength(0);
});

it("keeps all fourteen letters live, editable and private until the mapped submit key", () => {
  const host = new ReviewDocument().createElement("main");
  const get = (name: string) => host.find(n => n.classList.contains("ic-lpanel__" + name))!;
  const wallet = { linhSa: 81 };
  const send = vi.fn(() => { wallet.linhSa += 11; });
  const panel = createReviewCard(host as unknown as HTMLElement, send, 0, {
    letters: () => ({ livingText: "water", wordStyle: "frost-crystal", letterEffect: "jade-ripple" }),
    keymap: { enter:"Digit9" }, later: vi.fn(),
  });
  const frame = (now: number) => panel.frame({ economy: { wallets: [wallet] } } as never, { now } as never);
  const long = { ...q, text: "responsibility" };
  panel.open([long, q, pick]);
  frame(0);
  expect(get("step").all(n => n.tag === "i")).toHaveLength(3);
  const waiting = () => get("answer").all(n => n.classList.contains("ic-lpanel__petal") && !n.hidden);
  expect(waiting()).toHaveLength(14);
  for (const c of "responsibilitx") panel.handleLetter(c);
  frame(100);
  expect(host.textContent).not.toContain(long.text);
  expect(get("answer").all(n => n.classList.contains("ic-lively"))).toHaveLength(14);
  expect(waiting()).toHaveLength(0);
  expect(get("submit").hidden).toBe(false);
  panel.handleAction("backspace");
  expect(waiting()).toHaveLength(1);
  expect(get("submit").hidden).toBe(true);
  panel.handleLetter("y");
  expect(send).not.toHaveBeenCalled();
  panel.handleAction("enter");
  panel.handleAction("enter");
  frame(140);
  expect(send).toHaveBeenCalledTimes(1);
  expect(get("word").textContent).toBe(long.text);
  expect(get("word").all(n => n.classList.contains("ic-lively"))).toHaveLength(14);
  expect(get("result").textContent).toContain("+11 Gold");
  expect(get("purse").textContent).toBe("92");
  expect(get("chest").style.getPropertyValue("--light")).toBe("1");
  panel.close();
  expect(get("chest").style.getPropertyValue("--light")).toBe("0");
});

it("does not claim a reward when the command pays nothing, and respects reduced motion", () => {
  const host = new ReviewDocument().createElement("main");
  const panel = createReviewCard(host as unknown as HTMLElement, vi.fn(), 0, {
    reduced: () => true, later: vi.fn(), letters: () => ({ livingText:"dragon" }),
  });
  const frame = () => panel.frame({ economy: { wallets: [{ linhSa: 110 }] } } as never, { now: 100 } as never);
  panel.open([pick]);
  frame();
  panel.handleAction("item-2");
  frame();
  expect(host.textContent).toContain("Correct!");
  expect(host.textContent).not.toContain("+");
  expect(host.find(n => n.classList.contains("is-still"))).toBeTruthy();
  expect(host.find(n => n.classList.contains("ic-lively"))).toBeUndefined();
  expect(host.find(n => n.classList.contains("ic-lpanel__mote"))).toBeUndefined();
});

it.each(["close", "dispose", "reopen"])("xg43 clears the answer timer on %s", action => {
  vi.useFakeTimers();
  const host = new ReviewDocument().createElement("main");
  const panel = createReviewCard(host as unknown as HTMLElement, vi.fn(), 0, { reduced: () => true });
  try {
    panel.open([pick]);
    panel.handleAction("item-2");
    expect(vi.getTimerCount()).toBe(1);
    if (action === "reopen") panel.open([q]);
    else if (action === "close") panel.close();
    else panel.dispose();
    expect(vi.getTimerCount()).toBe(0);
  } finally { panel.dispose(); vi.useRealTimers(); }
});

it("xg43 keeps a listening question until focus returns", () => {
  vi.useFakeTimers();
  const doc = new ReviewDocument(), host = doc.createElement("main");
  let blocked = false;
  const hooks = { blocked: () => blocked, readWord: vi.fn(() => !blocked), reduced: () => true };
  const panel = createReviewCard(host as unknown as HTMLElement, vi.fn(), 0, hooks);
  try {
    panel.open([pick, { ...q, kind: "listening", vi: "", text: "moon" }]);
    panel.handleAction("item-2");
    blocked = true;
    vi.advanceTimersByTime(2500);
    expect(panel.isOpen).toBe(true);
    expect(hooks.readWord).toHaveBeenCalledTimes(2);
    blocked = false;
    panel.frame({} as Parameters<typeof panel.frame>[0], { now: 2600 } as Parameters<typeof panel.frame>[1]);
    expect(hooks.readWord).toHaveBeenLastCalledWith("moon", expect.any(Function));
    expect(panel.replay()).toBe(true);
  } finally { panel.dispose(); vi.useRealTimers(); }
});

it("xg43 refreshes the open question's bindings without losing input or replaying", () => {
  const host = new ReviewDocument().createElement("main");
  const speak = vi.fn();
  let keys: Record<string, string> = {};
  const panel = createReviewCard(host as unknown as HTMLElement, vi.fn(), 0,
    { speak, keymap: () => keys, reduced: () => true });
  const get = (name: string) => host.find(n => n.classList.contains("ic-lpanel__" + name))!;
  const frame = () => panel.frame({} as never, { now: 50 } as never);
  try {
    panel.open([pick]);
    keys = { "item-2": "Digit9", upgrade: "Slash" };
    frame();
    expect(get("choices").all(n => n.tag === "kbd").map(n => n.textContent)).toEqual(["1","9","3"]);
    expect(get("listen").hasAttribute("aria-keyshortcuts")).toBe(false);
    panel.open([{ ...q, kind: "listening" }]);
    panel.handleLetter("r");
    keys = { backspace: "Digit7", enter: "Digit8" };
    frame();
    expect(get("answer").getAttribute("aria-label")).toContain("r, 1 of 5");
    expect(get("keys").textContent).toContain("7");
    expect(get("submit").textContent).toContain("8");
    expect(get("listen").getAttribute("aria-keyshortcuts")).toBe("/");
    expect(speak).toHaveBeenCalledTimes(2);
  } finally { panel.dispose(); }
});

it("xg44 marks all review keycaps for the hints switch without disabling replay", () => {
  const { panel, get, speak } = setup();
  const html = get("stage").ownerDocument.documentElement;
  html.dataset.keyHints = "off";
  html.style.setProperty("--ic-text-scale", "1.50");
  for (const question of [pick, q]) {
    panel.open([question]);
    const caps = get("stage").all(n => n.tag === "kbd");
    expect(caps.length).toBeGreaterThan(3);
    expect(caps.filter(n => !n.classList.contains("ic-key-hint")).map(n => n.textContent)).toEqual([]);
    if (question === pick) {
      expect(get("listen").getAttribute("aria-keyshortcuts")).toBe("/");
      expect(panel.replay()).toBe(true);
      expect(speak).toHaveBeenCalledTimes(2);
    }
  }
  panel.dispose();
});

it.each(["before", "after"] as const)("counts only visible picks when Esc closes %s the second choice (seed 22)", when => {
  // The three prompts and the two distractors from the original Classic deck.
  const meanings: Record<string, string> = {
    thanks: "lời cảm ơn; sự biết ơn", brother: "anh (em) trai", job: "công việc; nghề nghiệp",
    woman: "phụ nữ, đàn bà", please: "xin; làm ơn; xin vui lòng",
  };
  const deck = Object.keys(meanings).map(text => ({ wordId: text, text, group: text === "brother" ? "new" : "known" }));
  const world = { header: { seed: 22, deck } } as unknown as World;
  const learning = createLearning({ dryRun: true, now: () => 0, ledger: createNewWordLedger({ v: 1, entries: [] }),
    gloss: id => ({ vi: meanings[id]!, ipa: "" }) });
  const host = new ReviewDocument().createElement("main");
  const send = vi.fn(), speak = vi.fn();
  let advance: () => void;
  let keys: Record<string, string> = {};
  const panel = createReviewCard(host as unknown as HTMLElement, send, 0, {
    learning, speak, keymap: () => keys, reduced: () => true, later: (_, run) => { advance = run; },
  });
  const choices = () => host.all(n => n.classList.contains("ic-lpanel__choice")) as ButtonNode[];
  const visible: number[] = [];
  try {
    for (let wave = 1; wave <= 4; wave++) {
      learning.onEvents([{ type: "wave-start", tick: wave, wave, waves: 4, gates: ["A"] }], world);
      for (const text of ["thanks", "brother", "job"]) {
        learning.onEvents([{ type: "word-complete", tick: wave, seat: 0, word: 0, wordId: text, text, grade: "perfect",
          errors: 0, keyTicks: 30, responseMs: 900, activity: "typing-skill", scored: false, hintUsed: true, channel: "typing" }], world);
      }
      panel.open(learning.reviewQuestions(wave));
      for (const letter of "thanks") panel.handleLetter(letter);
      panel.handleAction("enter");
      if (wave === 2 && when === "before") {
        expect(choices()).toHaveLength(0);
        panel.handleAction("escape");
        advance!(); // A cancelled result timer cannot show the next question.
        expect(panel.isOpen).toBe(false);
        continue;
      }
      advance!();
      for (const letter of "brother") panel.handleLetter(letter);
      panel.handleAction("enter");
      advance!();
      expect(choices()).toHaveLength(3);
      const slot = choices().findIndex(button => button.textContent.endsWith(meanings.job!));
      expect(slot).toBeGreaterThanOrEqual(0);
      visible.push(slot + 1);
      keys = { "item-2": "Digit9" };
      panel.frame(world, { now: 50 } as never);
      expect(panel.replay()).toBe(true);
      expect(speak).toHaveBeenLastCalledWith("job");
      expect(choices()[slot]!.textContent).toContain(meanings.job);
      if (wave === 2) panel.handleAction("escape");
      else {
        if (wave === 3) choices()[slot]!.click();
        else panel.handleAction((["item-1", "item-2", "item-3"] as const)[slot]!);
        advance!();
      }
    }
    expect(send).toHaveBeenCalledTimes(when === "before" ? 10 : 11);
    expect(send.mock.calls.every(([command]) => command.correct)).toBe(true);
    if (when === "after") expect(visible).toEqual([2, 1, 2, 2]);
    else {
      expect(visible).toHaveLength(3);
      expect(visible.slice(0, 2)).toEqual([2, 2]);
      expect(visible[2]).not.toBe(2);
    }
  } finally { panel.dispose(); learning.dispose(); }
});
