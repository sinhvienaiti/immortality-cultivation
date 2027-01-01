import { expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { defaultValue } from "../../src/app/storage";
import { PREVIEW, previewTyped, wordPreview } from "../../src/ui/settings/preview";
import { readFileSync } from "node:fs";

it("lets spirit live for a second, types it at about six keys a second and repeats every three seconds", () => {
  expect(PREVIEW).toMatchObject({ word: "spirit", loopMs: 3000 });
  expect(previewTyped(0)).toBe(0); expect(previewTyped(PREVIEW.waitMs - 1)).toBe(0); expect(previewTyped(PREVIEW.waitMs)).toBe(1);
  const typed = Array.from({ length: PREVIEW.loopMs }, (_, ms) => previewTyped(ms));
  expect(typed.every((n, i) => !i || n - typed[i - 1]! === 0 || n - typed[i - 1]! === 1)).toBe(true);
  expect(typed.indexOf(PREVIEW.word.length)).toBeLessThan(PREVIEW.loopMs - 800);
});

it("shows the live sample for both new rows", () => {
  expect(readFileSync("src/ui/settings/shell.ts", "utf8")).toContain('["wordStyle","letterEffect","wordElement","livingText","letterTattoo","typingFx"].includes(row.id)');
});

it("keeps the flying sample below its description and restores gold after the flight", () => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const { window } = new JSDOM("<body><aside></aside></body>");
  const doc: Document = window.document;
  const rect = vi.fn();
  const context = new Proxy({ rect, measureText: () => ({width:24}) }, { get: (o,k) => Reflect.get(o,k) ?? (()=>{}) });
  window.HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement) {
    return this.className === "ic-word-flight" ? context : null;
  };
  let tick!: () => void;
  window.requestAnimationFrame = (fn: () => void) => { tick = fn; return 1; };
  window.cancelAnimationFrame = () => {};
  const now = vi.spyOn(performance,"now").mockReturnValue(0);
  const settings = { ...defaultValue("settings"), letterEffect:"fly-up" as const, livingText:"still" as const, motion:"full" as const };
  const preview = wordPreview(doc.body, settings);
  try {
    preview.show(doc.querySelector("aside")!, settings);
    const stage = doc.querySelector<HTMLElement>(".ic-word-stage")!;
    stage.getBoundingClientRect = () => new window.DOMRect(400,220,300,260);
    tick();
    expect(stage.querySelector(".is-next")?.textContent).toBe("s");
    now.mockReturnValue(1000); tick();
    expect(stage.querySelector(".is-next")?.textContent).toBe("p");
    expect(stage.querySelector(".is-done")?.textContent).toBe("s");
    expect(rect).toHaveBeenCalled();
    expect(rect.mock.calls.every(([,y]) => y >= 220)).toBe(true);
    now.mockReturnValue(1900); tick();
    expect(stage.querySelector<HTMLElement>(".is-done")!.style.visibility).toBe("visible");
  } finally { preview.dispose(); now.mockRestore(); window.close(); }
});

it("cycles Classic sheets and releases the preview on stop, including pending imports", async () => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const { window } = new JSDOM("<body><aside></aside></body>");
  const doc: Document = window.document, card = doc.querySelector("aside")!;
  const images: HTMLImageElement[] = [];
  window.HTMLImageElement.prototype.decode = async function(this: HTMLImageElement) { images.push(this); };
  const context = new Proxy({ createRadialGradient: () => ({ addColorStop() {} }) },
    { get: (o,k) => Reflect.get(o,k) ?? (() => {}) });
  window.HTMLCanvasElement.prototype.getContext = () => context;
  let tick!: () => void;
  window.requestAnimationFrame = (fn: () => void) => { tick = fn; return 1; };
  window.cancelAnimationFrame = vi.fn();
  const clock = vi.spyOn(performance,"now").mockReturnValue(0);
  const settings = defaultValue("settings");
  const preview = wordPreview(doc.body, settings);
  try {
    const pending = preview.showElement(card, settings);
    preview.stop();
    await pending;
    expect(card.childElementCount).toBe(0);
    await preview.showElement(card, settings);
    for (const [i, system] of ["fire","ice","thunder","fire"].entries()) {
      clock.mockReturnValue(i * PREVIEW.loopMs); tick();
      expect(card.querySelector<HTMLElement>(".ic-word-stage")?.dataset.element).toBe(system);
      expect(card.querySelectorAll(".soul-strikes")).toHaveLength(1);
      clock.mockReturnValue(i * PREVIEW.loopMs + PREVIEW.waitMs); tick();
      expect(card.querySelector(".is-next")?.textContent).toBe("p");
    }
    preview.stop();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(card.querySelector("canvas")).toBeNull();
    expect(images.length).toBeGreaterThan(0);
    expect(images.every(image => image.getAttribute("src") === "")).toBe(true);
    await preview.showElement(card, { ...settings, motion:"reduce", wordElement:"thunder" });
    clock.mockReturnValue(11000); tick();
    expect(card.querySelector(".soul-strikes")).toBeNull();
    const first = card.querySelector<HTMLElement>(".ic-bq__letter")!;
    expect(first.style.filter).toContain("brightness");
    clock.mockReturnValue(11120); tick();
    expect(first.style.filter).toBe("");
  } finally { preview.dispose(); clock.mockRestore(); window.close(); }
});

it.each([false, true])("reports a failed element import without clearing a newer row (moved: %s)", async moved => {
  const { createQuickSettings } = await import("../../src/app/quick");
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const { window: win } = new JSDOM("<body><button id='start'>Start</button></body>", { url:"http://localhost/" });
  const doc: Document = win.document;
  for (const name of ["window","document","Event","CustomEvent","HTMLElement","Node","getComputedStyle"]) vi.stubGlobal(name, win[name]);
  win.HTMLCanvasElement.prototype.getContext = () => null;
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  win.requestAnimationFrame = (fn: FrameRequestCallback) => { frames.set(++id, fn); return id; };
  win.cancelAnimationFrame = (key: number) => frames.delete(key);
  const settings = { ...defaultValue("settings"), motion:"reduce" as const };
  const onChange = vi.fn(), warn = vi.spyOn(console,"warn").mockImplementation(() => {});
  const quick = createQuickSettings({ host:doc.body, context:"play", getValues:()=>({}), readSettings:()=>settings, onChange });
  const press = (...codes: string[]) => {
    for (const code of codes) doc.activeElement!.dispatchEvent(new win.KeyboardEvent("keydown", { code, key:code, bubbles:true, cancelable:true }));
  };
  try {
    vi.doMock("../../src/ui/soul-strike", () => { throw new Error("Missing preview module"); });
    doc.getElementById("start")!.focus();
    press("F1","ArrowDown","Enter","ArrowDown","ArrowDown");
    if (moved) press("ArrowDown");
    const row = doc.activeElement, stage = doc.querySelector(".ic-word-stage");
    expect(stage).not.toBeNull();
    await vi.dynamicImportSettled();
    expect(warn).toHaveBeenCalledWith("Word element preview unavailable", expect.any(Error));
    expect(doc.activeElement).toBe(row);
    expect(doc.querySelector(".ic-word-stage")).toBe(moved ? stage : null);
    expect(frames.size).toBe(moved ? 1 : 0);
    press("Escape");
    expect(frames.size).toBe(0);
    expect(doc.activeElement?.id).toBe("start");
    vi.doUnmock("../../src/ui/soul-strike");
    press("F1","Enter","ArrowDown","ArrowDown");
    await vi.dynamicImportSettled();
    expect(doc.querySelector(".ic-word-preview")?.textContent).toBe(PREVIEW.word);
    expect(frames.size).toBe(1);
    expect(onChange).not.toHaveBeenCalled();
    press("Escape");
    expect(frames.size).toBe(0);
  } finally {
    vi.doUnmock("../../src/ui/soul-strike");
    quick.destroy(); warn.mockRestore(); vi.unstubAllGlobals(); win.close();
  }
});
