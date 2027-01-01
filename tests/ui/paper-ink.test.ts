import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import { PAPER_PAGES_CSS as pages } from "../../src/ui/styles/paper-pages";
import { PAPER_INK_CSS as ink } from "../../src/ui/styles/paper-ink";
import { paperKey, paperSheet } from "../../src/ui/paper-ink";
const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

it("resolves a page again at click time and keeps Q/E outside the Tab order", () => {
  const dom = new JSDOM("<body><button>Buy</button></body>");
  const host: HTMLElement = dom.window.document.body;
  const open = vi.fn();
  let allowed = true;
  const paper = paperSheet(host, "shop", page => page === "settings" && allowed ? open : "Unavailable during battle.");
  paper.open();
  paper.open();
  expect(host.querySelectorAll(".pi-nav")).toHaveLength(1);
  const links = [...host.querySelectorAll<HTMLButtonElement>(".pi-link")];
  expect(links.every(b => b.tabIndex === -1)).toBe(true);
  expect(links.find(b => b.textContent === "Goals")?.getAttribute("aria-description")).toContain("battle");
  expect(paperKey(host, new dom.window.KeyboardEvent("keydown", {code:"KeyE"}))).toBe(true);
  expect(open).toHaveBeenCalledTimes(1);
  allowed = false;
  links.find(b => b.textContent === "Settings")!.click();
  expect(open).toHaveBeenCalledTimes(1);
  expect(host.querySelector(".pi-note")?.textContent).toContain("battle");
  expect(paperKey(host, new dom.window.KeyboardEvent("keydown", {code:"KeyQ", altKey:true}))).toBe(false);
  paper.close();
  expect(host.querySelector(".pi-nav")).toBeNull();
  dom.window.close();
});

it.each([1,2,3,4,5,6] as const)("attaches only the requested backdrop %i and clears it on close", id => {
  const dom = new JSDOM("<body></body>");
  const host: HTMLElement = dom.window.document.body;
  const paper = paperSheet(host, "settings", undefined, id);
  const scene = () => host.style.getPropertyValue("--pi-scene");
  expect(scene()).toBe("");
  paper.open();
  expect(scene()).toContain("nen-"+id+"-1920.webp");
  expect(host.dataset.ink).toBe(id >= 5 ? "dark" : "light");
  expect(host.querySelectorAll("[data-corner]")).toHaveLength(4);
  expect([...host.querySelectorAll<HTMLElement>(".pi-crest")].map(n => n.dataset.beast)).toEqual(["thao-thiet","ky-lan"]);
  paper.close();
  expect(scene()).toBe("");
  expect(host.querySelector("[data-corner]")).toBeNull();
  dom.window.close();
});

it("ignores repeated and composing shortcuts and skips locked pages in either direction", () => {
  const dom = new JSDOM("<body></body>");
  const host: HTMLElement = dom.window.document.body;
  const open = vi.fn();
  const pause = vi.fn();
  paperSheet(host, "shop", page => page === "settings" ? open : page === "pause" ? pause : "Locked").open();
  function press(code: string, flags: KeyboardEventInit = {}) {
    return paperKey(host, new dom.window.KeyboardEvent("keydown", { code, ...flags }));
  }
  expect(press("KeyQ", { isComposing: true })).toBe(false);
  expect(press("KeyQ", { repeat: true })).toBe(true);
  expect(pause).not.toHaveBeenCalled();
  expect(press("KeyQ")).toBe(true);
  expect(pause).toHaveBeenCalledOnce();
  expect(press("KeyE")).toBe(true);
  expect(open).toHaveBeenCalledOnce();
  dom.window.close();
});

it.each([{ key:"Process" }, { key:"e", keyCode:229 }])("xg44 leaves IME $key with the editor in Settings", flags => {
  const dom = new JSDOM("<body></body>");
  const host: HTMLElement = dom.window.document.body;
  const visit = vi.fn();
  paperSheet(host, "settings", () => visit).open();
  const event = new dom.window.KeyboardEvent("keydown", { code: "KeyE", ...flags });
  expect(paperKey(host, event)).toBe(false);
  expect(visit).not.toHaveBeenCalled();
  dom.window.close();
});

it("keeps results legible until both selection images decode, even across a reopen", async () => {
  const dom = new JSDOM("<body></body>");
  const host: HTMLElement = dom.window.document.body;
  const ready: (() => void)[] = [];
  dom.window.Image.prototype.decode = () => new Promise<void>(resolve => ready.push(resolve));
  const sheet = paperSheet(host, "results", () => "Locked", 2);
  sheet.open();
  expect(host.dataset.waitingForInk).toBe("true");
  sheet.close();
  expect(host.dataset.waitingForInk).toBeUndefined();
  sheet.open();
  expect(ready).toHaveLength(4);
  ready.slice(0, 3).forEach(resolve => resolve());
  await Promise.resolve();
  await Promise.resolve();
  expect(host.dataset.waitingForInk).toBe("true");
  ready[3]!();
  await Promise.resolve();
  await Promise.resolve();
  expect(host.dataset.waitingForInk).toBeUndefined();
  sheet.close();
  dom.window.close();
});

it("preserves minimum copy sizes in the paper layout, compensating for Settings zoom", () => {
  expect(pages).toMatch(/\.ic-pace\.pi-sheet\[data-paper\]\s*\{[^}]*font:\s*500 max\(16px,/);
  expect(pages).toMatch(/\.ic-pace__row\[data-tier\]\s*\{[^}]*width:100%/);
  expect(pages).toMatch(/\.pb-description\s*\{[^}]*font-size:max\(14px,/);
  expect(pages).toMatch(/:is\(\.ic-book__vi,\.ic-book__ipa,\.ic-book__empty\)\s*\{[^}]*font-size:max\(14px,/);
  expect(ink).toMatch(/\[data-paper=settings\]\s*\{[^}]*--pi-min-note:calc\(14px \/ var\(--pi-zoom\)\)/);
  expect(ink).toContain("--pi-small:max(var(--pi-min-note),");
  expect(ink).toMatch(/\.ic-preview\s*\{[^}]*font-size:max\(var\(--pi-min-note\),/);
});
