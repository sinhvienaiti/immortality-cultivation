import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { lotusPorts } from "../../src/audio/lotus";
import { bindPaperStage } from "../../src/ui/paper-stage";
import { progressPanels } from "../../src/ui/progress-panels";
import { progressReady, watchRewards } from "../../src/app/progress-screens";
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

function observeRewards(f: ReturnType<typeof setup>) {
  const win = f.doc.defaultView!;
  const fonts = new win.EventTarget();
  Object.defineProperty(f.doc, "fonts", { value: fonts });
  let resize!: () => void;
  const disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect = disconnect;
  });
  return { win, fonts, disconnect, resize: () => resize() };
}

it("tabs through three rewards only while they overflow, including after font load and resize", async () => {
  const f = setup();
  const { win, fonts, disconnect, resize } = observeRewards(f);
  try {
    const resume = vi.fn();
    await f.panels.show("rewards", f.base, resume, undefined, Promise.resolve(SKILL_GIFTS));
    const list = f.doc.querySelector<HTMLElement>(".pb-list")!;
    const next = f.doc.querySelector<HTMLButtonElement>(".pb-action")!;
    let height = 416;
    Object.defineProperties(list, { clientHeight: { value: 353 }, scrollHeight: { get: () => height } });
    next.focus();
    resize();
    expect(f.doc.activeElement === next).toBe(true);
    f.press("Tab");
    expect(f.doc.activeElement?.id).toBe(list.id);
    for (const key of ["Home", "End", "ArrowDown", "ArrowUp", "PageDown", "PageUp", " "]) {
      expect(list.dispatchEvent(new win.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }))).toBe(true);
    }
    height = 353;
    resize();
    expect(f.doc.activeElement === next).toBe(true);
    f.press("Tab");
    expect(f.doc.activeElement === next).toBe(true);
    height++;
    fonts.dispatchEvent(new win.Event("loadingdone"));
    next.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }));
    expect(f.doc.activeElement?.id).toBe(list.id);
    f.press("Enter");
    expect(resume).toHaveBeenCalledOnce();
    expect(disconnect).toHaveBeenCalledOnce();
    height--;
    fonts.dispatchEvent(new win.Event("loadingdone"));
    expect(list.tabIndex).toBe(0);
  } finally { f.dispose(); }
});

it("follows the last reward across resizes and late fonts only from an overflowing end", async () => {
  const f = setup();
  const { win, fonts, resize } = observeRewards(f);
  try {
    await f.panels.show("rewards", f.base, vi.fn(), undefined, Promise.resolve(SKILL_GIFTS));
    const list = f.doc.querySelector<HTMLElement>(".pb-list")!;
    let max = 0;
    Object.defineProperties(list, { clientHeight: { value: 353 }, scrollHeight: { get: () => 353 + max } });
    const scroll = (top: number) => {
      list.scrollTop = top;
      list.dispatchEvent(new win.Event("scroll"));
    };
    resize();
    max = 63;
    resize();
    expect(list.scrollTop).toBe(0);
    scroll(63);
    for (max of [96, 127, 192]) {
      resize();
      expect(list.scrollTop).toBe(max);
    }
    scroll(191);
    max = 210;
    fonts.dispatchEvent(new win.Event("loadingdone"));
    expect(list.scrollTop).toBe(210);
    scroll(208);
    max = 250;
    resize();
    expect(list.scrollTop).toBe(208);
    scroll(100);
    max = 300;
    fonts.dispatchEvent(new win.Event("loadingdone"));
    expect(list.scrollTop).toBe(100);
  } finally { f.dispose(); }
});

it("resets the old end when expanding and follows the new end only after scrolling there", async () => {
  const f = setup();
  const { win, resize } = observeRewards(f);
  try {
    const items = Array.from({ length: 9 }, (_, i) => ({ ...SKILL_GIFTS[0]!, id: String(i) }));
    await f.panels.show("rewards", f.base, vi.fn(), undefined, Promise.resolve(items));
    const list = f.doc.querySelector<HTMLElement>(".pb-list")!;
    let max = 871;
    Object.defineProperties(list, {
      clientHeight: { value: 403 },
      scrollHeight: { get: () => 403 + (list.children.length === 3 ? 63 : max) },
    });
    resize();
    list.scrollTop = 63;
    list.dispatchEvent(new win.Event("scroll"));
    const boxes = vi.spyOn(win.HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return { top: this === list ? 0 : 429 - list.scrollTop } as DOMRect;
    });
    f.doc.querySelector<HTMLButtonElement>(".pb-more")!.click();
    boxes.mockRestore();
    resize();
    expect(list.scrollTop).toBe(429);
    list.scrollTop = 871;
    list.dispatchEvent(new win.Event("scroll"));
    max = 1306;
    resize();
    expect(list.scrollTop).toBe(1306);
  } finally { f.dispose(); }
});

it.each([false, true])("keeps the first new reward in view and tabs by overflow (scrollable: %s)", async scrollable => {
  const f = setup();
  try {
    const items = [...SKILL_GIFTS, { ...SKILL_GIFTS[0]!, id: "extra" }];
    await f.panels.show("rewards", f.base, vi.fn(), undefined, Promise.resolve(items));
    const list = f.doc.querySelector<HTMLElement>(".pb-list")!;
    const offset = scrollable ? 63 : 0;
    Object.defineProperties(list, { clientHeight: { value: 400 }, scrollHeight: { value: scrollable ? 900 : 400 } });
    list.scrollTop = offset;
    const proto = f.doc.defaultView!.HTMLElement.prototype;
    const boxes = vi.spyOn(proto, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return { top: this === list ? 166 : 166 + 420 - offset } as DOMRect;
    });
    f.doc.querySelector<HTMLButtonElement>(".pb-more")!.click();
    boxes.mockRestore();
    if (scrollable) expect(list.scrollTop).toBe(420);
    f.press("Tab");
    f.press("Tab");
    expect(f.doc.activeElement?.matches(scrollable ? ".pb-list" : ".pb-action")).toBe(true);
  } finally { f.dispose(); }
});

it("keeps native End free of scroll anchoring when keyboard focus refits expanded rewards", async () => {
  const f = setup();
  const win = f.doc.defaultView!;
  try {
    const style = f.doc.createElement("style");
    style.textContent = readFileSync("src/ui/progress-panels.css", "utf8");
    f.doc.head.append(style);
    const items = Array.from({ length: 6 }, (_, i) => ({ ...SKILL_GIFTS[0]!, id: String(i) }));
    await f.panels.show("rewards", f.base, vi.fn(), undefined, Promise.resolve(items));
    const list = f.doc.querySelector<HTMLElement>(".pb-list")!;
    const anchor = () => win.getComputedStyle(list).getPropertyValue("overflow-anchor");
    expect(anchor()).not.toBe("none");
    f.doc.querySelector<HTMLButtonElement>(".pb-more")!.click();
    expect(f.doc.activeElement).toBe(list);
    expect(anchor()).toBe("none");
    const end = new win.KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true });
    expect(list.dispatchEvent(end)).toBe(true);
    f.press("Escape");
    const below = vi.fn();
    f.base.addEventListener("keydown", below);
    expect(f.base.dispatchEvent(new win.KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }))).toBe(true);
    expect(below).toHaveBeenCalledOnce();
  } finally { f.dispose(); }
});

it.each([1, 6, 9])("opens the lotus scene for %i gifts and stops it on Continue", async count => {
  const f = setup();
  const win = f.doc.defaultView!;
  const sound = { start: vi.fn(), cue: vi.fn(), stop: vi.fn() };
  const resume = vi.fn(), terminate = vi.fn(), post = vi.fn();
  const reduced = count === 6;
  f.doc.documentElement.dataset.motion = reduced ? "reduce" : "full";
  const stage = bindPaperStage(f.doc, vi.fn(), () => "high");
  lotusPorts.set(win, sound);
  vi.stubGlobal("AbortController", win.AbortController);
  win.HTMLCanvasElement.prototype.transferControlToOffscreen = vi.fn();
  vi.stubGlobal("Worker", class {
    terminate = terminate;
    onmessage?: (event: unknown) => void;
    postMessage(data: { lotus?: unknown }) {
      post(data);
      if (data.lotus) this.onmessage?.({ data: { ready: true } });
    }
  });
  try {
    const items = Array.from({ length: count }, (_, i) => ({ ...SKILL_GIFTS[0]!, id: String(i), name: "Gift " + i }));
    await f.panels.show("rewards", f.base, resume, undefined, Promise.resolve(items));
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ lotus: { reduced }, lakeside: false }));
    expect(f.doc.querySelectorAll(".pi-stage canvas")).toHaveLength(1);
    expect(sound.start).toHaveBeenCalledOnce();
    const more = f.doc.querySelector<HTMLButtonElement>(".pb-more");
    if (count > 3) {
      expect(more?.textContent).toBe("+" + (count - 3) + " more");
      more!.click();
    } else expect(more).toBeNull();
    expect([...f.doc.querySelectorAll(".pb-item h2")].map(h => h.textContent)).toEqual(items.map(i => i.name));
    if (count === 9) f.doc.querySelector<HTMLButtonElement>(".pb-action")!.click();
    else f.press("Enter");
    await Promise.resolve();
    expect(resume).toHaveBeenCalledOnce();
    expect(terminate).toHaveBeenCalledOnce();
    expect(sound.stop).toHaveBeenCalledOnce();
    expect(f.doc.querySelector(".pi-stage")).toBeNull();
    expect(f.base.inert).toBe(false);
  } finally {
    stage.dispose();
    lotusPorts.delete(win);
    f.dispose();
  }
});

it("can cancel while the save is pending without a late reopen", async () => {
  const f = setup();
  try {
    const resume = vi.fn();
    let finish!: (ok: boolean) => void;
    const items = watchRewards("pending", new Promise(resolve => { finish = resolve; }));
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

it("cycles between the two journals and the run's word book without releasing the underlying screen", async () => {
  const f = setup();
  try {
    const resume = vi.fn(), speak = vi.fn();
    await f.panels.show("goals", f.base, resume, undefined, undefined, {
      entries: [{ kind:"new", wordId:"cloud", text:"cloud", vi:"đám mây" }], speak,
    });
    expect(f.doc.querySelector(".pb-goal img, .pb-prize img")).toBeNull();
    const step = async (page: string) => {
      f.doc.querySelector<HTMLButtonElement>('[aria-keyshortcuts="E"]')!.click();
      await progressReady();
      expect(f.doc.querySelector("dialog")?.dataset.page).toBe(page);
      expect(f.doc.querySelectorAll("dialog .pi-corners [data-corner]")).toHaveLength(4);
      expect([...f.doc.querySelectorAll<HTMLElement>("dialog .pi-crest")].map(node => node.dataset.beast))
        .toEqual(["thao-thiet", "ky-lan"]);
      expect(f.base.inert).toBe(true);
    };
    await step("realm");
    const words = [...f.doc.querySelectorAll<HTMLButtonElement>(".pi-link")].find(b => b.textContent === "Word book")!;
    words.click();
    await progressReady();
    expect(f.doc.querySelector("dialog")?.dataset.page).toBe("words");
    expect(resume).not.toHaveBeenCalled();
    expect(f.doc.querySelector(".ic-book__word .ic-book__listen")).not.toBeNull();
    f.doc.querySelector<HTMLButtonElement>(".ic-book__word")!.click();
    expect(speak).toHaveBeenCalledWith("cloud");
    f.press("Escape");
    expect(f.base.inert).toBe(false);
    expect(resume).toHaveBeenCalledTimes(1);
  } finally { f.dispose(); }
});

it("keeps reward previews inside separate rows even when the list expands", () => {
  const css = readFileSync("src/ui/progress-panels.css","utf8");
  expect(css).toMatch(/\.pb-list\s*\{[^}]*display:grid[^}]*grid-auto-rows:max-content[^}]*row-gap:max\(12px,/);
  expect(css).not.toMatch(/\.pb-item:nth-child|\.pb-item\s*\{[^}]*position:absolute/);
  expect(css).toMatch(/\.pb-sample\s*\{[^}]*grid-template:minmax\(0,1fr\) \/ minmax\(0,1fr\)/);
});
