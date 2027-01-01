import { waitForReady } from "../limits";
import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import { showPath } from "../../src/ui/path-screen";
import { createPaths } from "../../src/app/paths";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
function setup() {
  const win: Window & typeof globalThis = new JSDOM("<div></div>").window;
  const host = win.document.querySelector("div")!;
  const press = (key: string, repeat = false) => win.document.activeElement!.dispatchEvent(
    new win.KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true, repeat }));
  return { win, host, press };
}

it("filters fork prefixes, and protects missing review words", () => {
  const { win, host, press } = setup();
  const paths = createPaths({dryRun:true});
  paths.start({runId:"test",seed:1,preset:"balanced",skills:DEFAULT_SKILLS});
  Object.assign(paths.checkpoint!, {phase:"fork",questions:["cold"],awards:[1]});
  const back = vi.fn();
  const screen = showPath(host, paths, back, vi.fn(), vi.fn());
  expect(host.textContent).toContain("Pack unavailable");
  expect(host.querySelector<HTMLButtonElement>("[data-way=safe]")!.disabled).toBe(true);
  for (const k of "rxi") press(k);
  expect(paths.buffer).toBe("ri");
  expect(host.querySelector(".cg-choice.is-match")).toBe(win.document.activeElement);
  expect(host.querySelector(".cg-choice:disabled")?.getAttribute("data-way")).toBe("safe");
  expect(host.querySelector("[role=tablist]")).toBeNull();
  expect([...host.querySelectorAll<HTMLButtonElement>("button:enabled")].map(b => b.dataset.way ?? b.getAttribute("aria-label"))).toEqual(["risk","Esc · Back"]);
  press("Backspace");
  press("Backspace");
  expect(host.querySelector("output")!.textContent).toBe("Safe is locked. Type risk or go back.");
  press("Escape");
  expect(back).toHaveBeenCalledOnce();
  screen.dispose();
  win.close();
});

import { showPaceCard } from "../../src/app/pace-card";
it("cancels a speed pick by Back or Escape without committing a row", async () => {
  const { win, host, press } = setup();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  try {
    for (const byMouse of [true, false]) {
      const result = showPaceCard(host,{remember:false});
      const back = host.querySelector<HTMLButtonElement>(".ic-pace__back");
      expect(back?.textContent).toContain("Back");
      if (byMouse) back!.click();
      else press("Escape");
      expect(host.childElementCount).toBe(0);
      expect(await result).toBeNull();
    }
  } finally { win.close(); vi.unstubAllGlobals(); }
});

import { showGarden } from "../../src/ui/garden-screen";
it("offers retry and back on a failed study load", async () => {
  const { win, host } = setup();
  const back = vi.fn(), retry = vi.fn();
  const screen = showGarden(host, Promise.reject(Error("offline")), back, retry);
  await waitForReady(() => expect(host.textContent).toContain("Words unavailable"));
  const buttons = [...host.querySelectorAll("button")];
  expect(buttons.map(b => b.textContent)).toContain("Try again");
  buttons.find(b => b.textContent === "Try again")!.click();
  expect(retry).toHaveBeenCalledOnce();
  screen.dispose();
  win.close();
});

it("does not report empty or repeating Enter as a Garden miss", async () => {
  const { win, host, press } = setup();
  const submit = vi.fn();
  const session = { prompt: () => ({vi:"lạnh"}), submit };
  const screen = showGarden(host, Promise.resolve(session) as unknown as Parameters<typeof showGarden>[1], vi.fn());
  await Promise.resolve();
  const input = host.querySelector("input")!;
  input.value = "  ";
  input.form!.requestSubmit();
  expect(submit).not.toHaveBeenCalled();
  input.value = "cold";
  expect(press("Enter", true)).toBe(false);
  input.form!.requestSubmit();
  expect(submit).toHaveBeenCalledExactlyOnceWith("cold");
  screen.dispose();
  win.close();
});

import { overlayModel, standInModel } from "../../src/view/skills/blades";
import { releaseBladeMaterials } from "../../src/view/blade-cache";
it("releases renderer listeners while retaining reusable sword models", () => {
  const sword = standInModel();
  const overlay = overlayModel(sword);
  const freed = vi.fn();
  for (const m of [sword, overlay]) m.material.addEventListener("dispose", freed);
  releaseBladeMaterials();
  expect(freed).toHaveBeenCalledTimes(2);
  expect(standInModel()).toBe(sword);
  expect(overlayModel(sword)).toBe(overlay);
  for (const m of [sword, overlay]) m.material.removeEventListener("dispose", freed);
});

it("blanks the answer in an example from the reading pack until Show", () => {
  const { win, host } = setup();
  const paths = createPaths({dryRun:true});
  paths.start({runId:"test",seed:1,preset:"balanced",skills:DEFAULT_SKILLS});
  paths.setSource({records:[{text:"sad",wordId:"sad",group:"new",mastery:0,level:1,recalls:0}],gloss:new Map([["sad",{vi:"buồn",ipa:""}]]),fallback:false,dueCount:0});
  Object.assign(paths.checkpoint!, {phase:"recall",questions:["sad"],awards:[1]});
  const screen = showPath(host, paths, vi.fn(), vi.fn(), vi.fn(), [{id:"example",text:"I feel sad.",targetWords:["sad"]}]);
  expect(host.textContent).toContain("I feel ____.");
  host.querySelector<HTMLButtonElement>("form button:nth-of-type(2)")!.click();
  expect(host.textContent).toContain("I feel sad.");
  expect(host.textContent).toContain("Copy · sad");
  screen.dispose();
  win.close();
});

import { showModes } from "../../src/ui/mode-screen";
import { freshProgress } from "../../src/app/progress";

it("keeps one card in the tab order and exposes the arrows, indicators and shortcuts", () => {
  const { win, host, press } = setup();
  const play = vi.fn();
  const screen = showModes(host, freshProgress(), "survival", play, vi.fn());
  try {
    const tabs = host.querySelector<HTMLElement>(".mode-tabs.cg-tabs")!;
    const order = () => [...host.querySelectorAll<HTMLButtonElement>("button")]
      .filter(b => !b.hidden && b.tabIndex >= 0 && !b.closest("[hidden]"))
      .map(b => b.dataset.id ?? b.getAttribute("aria-keyshortcuts") ?? b.textContent);
    expect(order()).toEqual([
      "Survival", "ArrowLeft", "survival", "ArrowRight", "", "", "", "", "", "",
      "Enter", "V", "G", "R", "Escape",
    ]);
    press("t");
    expect(play).not.toHaveBeenCalled();
    expect(host.querySelector("[aria-keyshortcuts=T]")).toBeNull();
    press("ArrowDown");
    expect(tabs.style.getPropertyValue("--cg-index")).toBe("1");
    expect(tabs.querySelector("[aria-selected=true]")?.textContent).toBe("Pass Defense");
    expect(order()).toEqual(["Pass Defense","heart","Enter","V","G","R","Escape"]);
    press("ArrowUp");
    press("6");
    expect(tabs.style.getPropertyValue("--cg-index")).toBe("0");
    expect(host.querySelector(".cg-control[aria-pressed=true]")).toBe(win.document.activeElement);
    press("Enter");
    expect(play).toHaveBeenCalledWith("hidden-paths");
  } finally { screen.dispose(); win.close(); }
});

it("switches deck groups with Q/E, keeps the last card and exposes difficulty only for Defense", () => {
  const { win, host, press } = setup();
  const difficulty = vi.fn(), play = vi.fn();
  const screen = showModes(host, freshProgress(), "survival", play, vi.fn(), vi.fn(), difficulty);
  try {
    const current = () => host.querySelector<HTMLElement>('.mode-name[aria-pressed="true"]')?.dataset.id;
    expect(host.querySelectorAll(".mode-name:not([hidden])")).toHaveLength(4);
    press("ArrowLeft");
    expect(current()).toBe("hidden-paths");
    press("e");
    press("e", true);
    expect(current()).toBe("heart");
    expect(host.querySelectorAll(".mode-name:not([hidden])")).toHaveLength(1);
    const buttons = host.querySelectorAll<HTMLButtonElement>(".mode-level");
    expect([...buttons].map(b => b.textContent)).toEqual(["Relax","Balanced","Challenge","Learn"]);
    buttons[2]!.click();
    expect(difficulty).toHaveBeenCalledExactlyOnceWith("challenge");
    press("Q");
    expect(current()).toBe("hidden-paths");
    press("ArrowRight");
    expect(current()).toBe("survival");
    expect(play).not.toHaveBeenCalled();
  } finally { screen.dispose(); win.close(); }
});

it("cancels a pending card flip on disposal without launching twice", () => {
  const { win, host, press } = setup();
  const play = vi.fn();
  const flip = { onfinish: null, cancel: vi.fn() };
  const animate = vi.fn(() => flip);
  Object.defineProperty(win.HTMLElement.prototype, "animate", { value: animate });
  const screen = showModes(host, freshProgress(), "king-hunt", play, vi.fn());
  try {
    press("Enter");
    press("Enter");
    expect(animate).toHaveBeenCalledOnce();
    expect(screen.blocked).toBe(true);
    expect(flip.onfinish).toBeTypeOf("function");
    screen.dispose();
    expect(flip.onfinish).toBeNull();
    expect(flip.cancel).toHaveBeenCalledOnce();
    press("Enter");
    expect(play).not.toHaveBeenCalled();
    expect(host.childElementCount).toBe(0);
  } finally { win.close(); }
});

it("wraps four slots around the selected card and only moves on explicit input", () => {
  const { win, host, press } = setup();
  const play = vi.fn(), remember = vi.fn();
  const menu = showModes(host, freshProgress(), "survival", play, vi.fn(), undefined, undefined, remember);
  const slots = () => [...host.querySelectorAll<HTMLButtonElement>(".mode-name:not([hidden])")]
    .sort((a, b) => Number(a.style.order) - Number(b.style.order));
  const ids = () => slots().map(b => b.dataset.id);
  try {
    expect(ids()).toEqual(["hidden-paths", "survival", "king-hunt", "daily-trial"]);
    expect(slots()[1]!.getAttribute("aria-label")).toBe("Classic, 1 of 6");
    slots()[3]!.focus();
    slots()[3]!.dispatchEvent(new win.MouseEvent("pointermove", { bubbles: true }));
    expect(remember).not.toHaveBeenCalled();
    slots()[3]!.click();
    expect(ids()).toEqual(["king-hunt", "daily-trial", "word-garden", "twin-tide"]);
    expect(play).not.toHaveBeenCalled();
    host.querySelectorAll<HTMLButtonElement>(".mode-dot")[5]!.click();
    host.querySelector<HTMLButtonElement>('[aria-keyshortcuts=ArrowRight]')!.click();
    expect(ids()[1]).toBe("survival");
    host.querySelector(".mode-rail")!.dispatchEvent(new win.WheelEvent("wheel", { deltaY:-100, bubbles:true }));
    expect(remember).toHaveBeenLastCalledWith("hidden-paths");
    expect(host.querySelector(".mode-dot[aria-current=true]")?.getAttribute("aria-label")).toBe("Hidden Paths, 6 of 6");
    press("Enter");
    expect(play).toHaveBeenCalledExactlyOnceWith("hidden-paths");
  } finally { menu.dispose(); win.close(); }
});

it("preserves every rapid step through the wrap and defers Enter until the last slide", () => {
  const { win, host, press } = setup();
  const play = vi.fn(), remember = vi.fn();
  const active = new Set<{ onfinish: (() => void) | null }>();
  function animate() {
    const animation = {
      onfinish: null, updatePlaybackRate: vi.fn(),
      cancel() { active.delete(animation); },
    };
    active.add(animation);
    return animation;
  }
  Object.defineProperty(win.HTMLElement.prototype, "animate", { value: animate });
  const menu = showModes(host, freshProgress(), "hidden-paths", play, vi.fn(), undefined, undefined, remember);
  try {
    for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft", "Enter"]) press(key);
    const finish = () => [...active].find(a => a.onfinish)!.onfinish!();
    expect(remember.mock.calls.flat()).toEqual(["survival"]);
    finish();
    finish();
    expect(remember.mock.calls.flat()).toEqual(["survival", "king-hunt", "survival"]);
    finish();
    expect(host.querySelectorAll(".mode-name:not([hidden])")).toHaveLength(4);
    expect(play).not.toHaveBeenCalled();
    finish();
    expect(play).toHaveBeenCalledExactlyOnceWith("survival");
  } finally { menu.dispose(); win.close(); }
  expect(active.size).toBe(0);
});

it("pairs the seven symbolic cards with their scenes, including the static fallback", () => {
  const { host, win, press } = setup();
  const menu = showModes(host, freshProgress(), "survival", vi.fn(), vi.fn());
  try {
    for (const [i, face] of ["classic","king","daily","garden","tide","paths","defense"].entries()) {
      if (i) press(i === 6 ? "e" : "ArrowRight");
      const image = host.querySelector<HTMLImageElement>('.mode-name[aria-pressed=true] img')!;
      expect(image.src).toContain("mode-cards/v3/" + face + ".webp");
      const scene = host.querySelector<HTMLElement>(".mode-scene")!;
      expect(scene.style.backgroundImage).toContain("mode-cards/v3/" + face + "-nen.webp");
      expect(menu.root.dataset.scene).toBe(image.closest("button")!.dataset.id);
    }
  } finally { menu.dispose(); win.close(); }
});
