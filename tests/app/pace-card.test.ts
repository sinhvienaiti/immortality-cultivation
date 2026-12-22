import { expect, it } from "vitest";
import { showPaceCard } from "../../src/app/pace-card";
import { TestDocument, TestNode } from "../ui/word-fx-dom";

it("keeps exactly one current speed row when navigating the modal with arrows", async () => {
  class PaceNode extends TestNode { addEventListener(): void {} }
  class PaceDocument extends TestDocument {
    override createElement(tag: string): PaceNode { return new PaceNode(this, tag); }
  }
  const doc = new PaceDocument();
  const view = new EventTarget();
  Object.assign(doc.defaultView, {
    addEventListener: view.addEventListener.bind(view),
    removeEventListener: view.removeEventListener.bind(view),
  });
  const press = (code: string) => view.dispatchEvent(Object.assign(new Event("keydown"), { code }));
  const host = doc.createElement("main");
  const picked = showPaceCard(host as unknown as HTMLElement, { remember: false });
  expect(host.find(n => n.getAttribute("role") === "dialog")?.getAttribute("aria-modal")).toBe("true");
  const rows = host.all(n => n.classList.contains("ic-pace__row"));
  const check = (index: number) => {
    const current = rows.filter(row => row.hasAttribute("aria-current"));
    expect(current).toHaveLength(1);
    expect(current[0]).toBe(rows[index]);
    expect(rows[index]!.getAttribute("aria-current")).toBe("true");
    expect(rows[index]!.classList.contains("is-on")).toBe(true);
  };
  check(0);
  press("ArrowDown");
  check(1);
  press("ArrowUp");
  check(0);
  press("ArrowUp");
  check(rows.length - 1);
  press("Enter");
  await picked;
});
