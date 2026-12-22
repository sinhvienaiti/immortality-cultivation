import { describe, expect, it, vi } from "vitest";
import type { ReviewQuestion } from "../../src/app/learning";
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
  const get = (name: string) => host.find(n => n.className === "ic-lpanel__" + name) as ButtonNode;
  const caps = (name: string) => get(name).all(n => n.tag === "kbd").map(n => n.textContent);
  const primary = () => host.all(n => n.dataset.tier === "primary");
  return { panel, send, speak, onSound, later, get, caps, primary };
}

describe("review controls", () => {
  it("uses remapped keys on the active question and reserves Submit for typing", () => {
    const { panel, caps, primary, get } = setup();
    panel.open([q]);
    expect(caps("keys")[0]).toBe("9");
    expect(primary()).toHaveLength(1);
    expect(get("submit").textContent).toBe("9 · Submit");
    expect(get("submit").disabled).toBe(true);
    panel.open([pick]);
    expect(primary()).toHaveLength(0);
    expect(caps("choices")).toEqual(["7", "2", "3"]);
    expect(caps("keys").slice(0, 3)).toEqual(caps("choices"));
    expect(get("step").textContent).toBe("Choose the meaning · 1 / 1");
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
      expect(get("submit").disabled).toBe(true);
    }
    panel.handleAction("enter");
    panel.handleAction("item-2");
    expect(send.mock.calls).toEqual([[{ type: "review-card", seat: 1, wordId: "r", correct: route === "digit" || route === "complete" }]]);
    expect(onSound.mock.calls).toEqual([["ui-confirm"]]);
    if (route === "row" || route === "digit") {
      const rows = get("choices").children as ButtonNode[];
      expect(rows.every(row => row.disabled)).toBe(true);
      expect(rows[route === "row" ? 0 : 1]!.getAttribute("aria-pressed")).toBe("true");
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
    expect(onSound.mock.calls).toEqual([["ui-cursor-move"], ["ui-panel-close"], ["ui-panel-close"]]);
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
