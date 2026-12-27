import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { progressPanels } from "../../src/ui/progress-panels";
import { progressReady, watchRewards } from "../../src/app/progress-screens";
import { freshProgress } from "../../src/app/progress";
import { SKILL_GIFTS } from "../../src/app/reward-catalog";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
afterEach(() => vi.unstubAllGlobals());

function setup() {
  const win: Window & typeof globalThis = new JSDOM("<main></main>", { url: "https://example.test" }).window;
  const doc = win.document;
  const base = doc.querySelector("main")!;
  win.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  win.HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("HTMLButtonElement", win.HTMLButtonElement);
  const panels = progressPanels(doc);
  const press = (key: string) => doc.activeElement!.dispatchEvent(new win.KeyboardEvent("keydown", { key, bubbles: true }));
  return { panels, doc, base, press, dispose() { panels.dispose(); win.close(); } };
}

it("blocks the underlying keys, expands the real remainder and continues once", async () => {
  const f = setup();
  try {
    const resume = vi.fn(), below = vi.fn();
    f.doc.addEventListener("keydown", below);
    const items = [...SKILL_GIFTS, { ...SKILL_GIFTS[0]!, id: "extra" }];
    await f.panels.show("rewards", f.base, resume, undefined, Promise.resolve(items));
    const next = f.doc.querySelector<HTMLButtonElement>(".pb-action")!;
    expect(f.base.inert).toBe(true);
    next.focus();
    f.press("Tab");
    expect(f.doc.activeElement?.textContent).toBe("+1 more");
    f.press("Enter");
    expect(f.doc.querySelectorAll(".pb-item")).toHaveLength(4);
    expect(f.doc.activeElement).toBe(f.doc.querySelector(".pb-list"));
    f.press("Escape");
    expect(below).not.toHaveBeenCalled();
    next.click();
    expect(resume).toHaveBeenCalledTimes(1);
    expect(f.base.inert).toBe(false);
    expect(f.doc.querySelector("dialog")).toBeNull();
  } finally { f.dispose(); }
});

it("can cancel while the save is pending without a late reopen", async () => {
  const f = setup();
  try {
    const resume = vi.fn();
    let finish!: (ok: boolean) => void;
    const items = watchRewards(freshProgress(), new Promise(resolve => { finish = resolve; }));
    const opened = f.panels.show("realm", f.base, resume);
    expect(f.base.inert).toBe(true);
    expect(f.doc.querySelector("dialog")).toBeNull();
    f.press("Escape");
    finish(false);
    await Promise.all([opened, progressReady()]);
    expect(await items).toEqual([]);
    expect(f.doc.querySelector("dialog")).toBeNull();
    expect(resume).toHaveBeenCalledTimes(1);
  } finally { f.dispose(); }
});
