import { expect, it, vi } from "vitest";
import { demoBookEntries } from "../../src/app/app";
import { wordBookEntries, type MatchWord } from "../../src/app/learning";
import { renderWordBook } from "../../src/ui/word-book";
import { TestDocument, TestNode } from "./word-fx-dom";

const word = (text: string, props: Partial<MatchWord> = {}): MatchWord => ({
  text, wordId: "id-" + text, wave: 1, count: 1, isNew: false, wasDue: false,
  errors: 0, sloppy: false, hintUsed: false, ...props,
});
const words = [word("day", { errors: 1 }), word("moon", { isNew: true }), word("sun", { sloppy: true }), word("sky"), word("cloud")];
const gloss = () => ({ vi: "trời", ipa: "/skaɪ/" });
const entries = wordBookEntries([...words.slice(0, 3), word("sky", { wasDue: true })], gloss);

it("previews only eligible due words in dev and leaves the match untouched", () => {
  const before = JSON.stringify(words);
  for (const dev of [false, undefined]) expect(demoBookEntries(dev, words, gloss, 1)).toBeNull();
  for (const n of [-1, 0.5, 3]) expect(demoBookEntries(true, words, gloss, n)).toBeNull();
  expect(entries.map(e => [e.kind, e.text])).toEqual([
    ["new", "moon"], ["mistyped", "day"], ["mistyped", "sun"], ["due", "sky"],
  ]);
  expect(demoBookEntries(true, words, gloss, 1)).toEqual(entries);
  expect(JSON.stringify(words)).toBe(before);
});

class BookNode extends TestNode {
  disabled = false;
  private readonly events = new EventTarget();
  addEventListener = this.events.addEventListener.bind(this.events);
  click() { if (!this.disabled) this.events.dispatchEvent(new Event("click")); }
}
class BookDocument extends TestDocument {
  override createElement(tag: string) { return new BookNode(this, tag); }
}

it.each([true, false])("keeps word rows accessible with speech enabled = %s", enabled => {
  const host = new BookDocument().createElement("main");
  const speak = vi.fn();
  renderWordBook(host as unknown as HTMLElement, entries, enabled ? speak : undefined);
  const buttons = host.all(n => n.tag === "button") as BookNode[];
  expect(buttons).toHaveLength(entries.length);
  expect(host.all(n => n.tag === "h3").map(n => n.textContent)).toEqual(["New words (1)", "Mistyped (2)", "Due for review (1)"]);
  for (const row of host.all(n => ["li", "h3", "button"].includes(n.tag))) expect(row.dataset.row).toBe("");
  buttons.forEach((button, i) => {
    expect(button.dataset).toMatchObject({ tier: "quiet", wordId: entries[i]!.wordId });
    expect(button.disabled).toBe(!enabled);
    const icons = button.all(n => n.tag === "img");
    expect(icons).toHaveLength(enabled ? 1 : 0);
    if (enabled) {
      expect(icons[0]!.getAttribute("src")).toContain("settings-icons/crystal/hud-sound.webp");
      expect(icons[0]!.getAttribute("aria-hidden")).toBe("true");
    }
    button.click();
  });
  expect(speak.mock.calls).toEqual(enabled ? entries.map(e => [e.text]) : []);
  renderWordBook(host as unknown as HTMLElement, []);
  expect(host.find(n => n.tag === "p")!.dataset.row).toBe("");
  expect(host.textContent).toBe("No words to record this match.");
});
