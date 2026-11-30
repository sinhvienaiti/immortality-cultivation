import { expect, it } from "vitest";
import { createHudWings } from "../../src/ui/hud-wings";
import { setup } from "../sim/realm-fixture";
import { TestDocument } from "./word-fx-dom";
it("shows the runtime layer number beside Health, hidden at zero, with painted background and accessible name", () => {
  const doc = new TestDocument(), root = doc.createElement("main"), health = doc.createElement("section");
  Object.assign(doc, { querySelector: () => health });
  const hud = createHudWings(root as unknown as HTMLElement, Array.from({ length: 5 }, () => doc.createElement("div") as unknown as HTMLElement));
  const w = setup();
  hud.frame(w, 0, 1280, 720, 0, false, []);
  const badge = health.find(n => n.className === "ic-still-mind-badge")!;
  expect(badge.hidden).toBe(true);
  for (let layer = 1; layer <= 3; layer++) {
    w.stillMind![0]!.layers = layer; hud.frame(w, 0, 1280, 720, layer * 100, false, []);
    expect(badge.hidden).toBe(false); expect(badge.textContent).toBe(String(layer));
    expect(badge.getAttribute("aria-label")).toBe(`Still Mind Aegis: ${layer} of 3 layers`);
    expect(health.children.filter(n => n.className === "ic-still-mind-badge")).toHaveLength(1);
    expect(badge.children[0]!.getAttribute("src")).toContain("fx/still-mind/slot-corona.png");
  }
  w.stillMind![0]!.layers = 0; hud.frame(w, 0, 1280, 720, 1000, true, []); expect(badge.hidden).toBe(true);
});
