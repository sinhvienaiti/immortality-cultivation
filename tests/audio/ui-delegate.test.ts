import { waitForReady } from "../limits";
import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { attachUiDelegate } from "../../src/audio/ui-delegate";
import { RecordedCardAudio, type UiSound } from "../../src/audio/hooks";
import { MeditationAudio } from "../../src/audio/meditation";
import { startTinhTu } from "../../src/tinh-tu/ui/page";
import * as storage from "../../src/app/storage";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function setup(html: string, mouseOnly = false) {
  vi.useFakeTimers();
  const { window } = new JSDOM("<body>" + html + "</body>");
  const win: Window = window;
  const doc = win.document;
  const get = (selector: string) => doc.querySelector<HTMLElement>(selector)!;
  const levels = { muted: false, master: 50, ui: 25 };
  let match = true;
  let time = 0;
  vi.spyOn(win.performance, "now").mockImplementation(() => time);
  const play = vi.fn<(id: UiSound) => void>(), hover = vi.fn();
  const ui = attachUiDelegate(win, { levels: () => match ? levels : null, play, hover: mouseOnly ? undefined : hover, mouseOnly });
  cleanups.push(() => { ui.dispose(); win.close(); });
  const mouse = (selector: string, type = "click", detail = 1, relatedTarget?: Element) =>
    get(selector).dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true, detail, relatedTarget }));
  const key = (code: string, isComposing = false) =>
    (doc.activeElement ?? doc.body).dispatchEvent(new window.KeyboardEvent("keydown", { code, key: code, bubbles: true, cancelable: true, isComposing }));
  return {
    win, doc, get, ui, play, hover, levels, mouse, key,
    match(value: boolean) { match = value; },
    tick(ms = 0) { time += ms; vi.advanceTimersByTime(ms); },
  };
}

it.each([
  ['<button data-tier="primary"><span>Ready</span></button>', "span", "ui-confirm"],
  ['<div role="button">Start</div>', "div", "ui-confirm"],
  ['<button>Back</button>', "button", "ui-back"],
  ['<button aria-label="Close settings"></button>', "button", "ui-back"],
  ['<button role="tab">Audio</button>', "button", "ui-cursor-move"],
  ['<button role="switch">Hints</button>', "button", "ui-cursor-move"],
  ['<button aria-pressed="false">New skill</button>', "button", "ui-cursor-move"],
  ['<button aria-disabled="true">Locked</button>', "button", "ui-reject"],
  ['<button class="ic-hud__card"></button>', "button", "ui-panel-open"],
  ['<div class="ic-ime">Dismiss</div>', "div", "ui-back"],
])("defers exactly one cue for %s", (html, selector, id) => {
  const t = setup(html);
  const bubble = vi.fn();
  t.doc.addEventListener("click", bubble);
  expect(t.mouse(selector)).toBe(true);
  expect(bubble).toHaveBeenCalledOnce();
  expect(t.play).not.toHaveBeenCalled();
  t.tick();
  expect(t.play.mock.calls).toEqual([[id]]);
  expect(t.doc.activeElement).toBe(t.doc.body);
});

it("handles a native disabled button even without a browser click", () => {
  const t = setup("<button disabled>Locked</button>");
  t.mouse("button", "pointerdown");
  t.tick();
  expect(t.play.mock.calls).toEqual([["ui-reject"]]);
});

it("hears panel transitions through hidden ancestors, before a later capture listener stops routing", () => {
  const t = setup('<button>Settings</button><div hidden><section role="dialog"></section></div>');
  t.win.addEventListener("click", e => {
    e.stopImmediatePropagation();
    t.get("div").hidden = !t.get("div").hidden;
  }, true);
  t.mouse("button"); t.tick();
  t.mouse("body"); t.tick();
  expect(t.play.mock.calls).toEqual([["ui-panel-open"], ["ui-panel-close"]]);
});

it("prioritises the newly opened panel when switching panels and plays Back for an explicit Escape close", () => {
  const t = setup('<section role="dialog"><button>Settings</button></section><div class="kit-qs__dialog" aria-hidden="true"></div>');
  t.mouse("button");
  t.get("section").hidden = true;
  t.get("div").removeAttribute("aria-hidden");
  t.tick();
  t.key("Escape"); t.ui.onSound("ui-panel-close"); t.tick();
  expect(t.play.mock.calls).toEqual([["ui-panel-open"], ["ui-back"]]);
});

it("handles a settings list, a choice replacing its own DOM, and a transaction with a separate sound", () => {
  const t = setup('<section class="ic-settings"><button data-setting="preset" class="ic-setting">Difficulty</button></section>');
  t.mouse("button");
  t.get("section").innerHTML = '<button data-choice="relax">Relax</button>';
  t.tick();
  t.mouse("button"); t.get("button").remove(); t.tick();
  t.get("section").innerHTML = "<button>Buy</button>";
  t.mouse("button"); t.ui.claim(); t.tick();
  expect(t.play.mock.calls).toEqual([["ui-panel-open"], ["ui-cursor-move"]]);
});

it("keeps explicit sounds, even if throttled, ahead of fallback and ignores independent tally ticks", () => {
  const t = setup("<button>Ready</button>");
  t.mouse("button"); t.ui.onSound("ui-panel-open"); t.tick();
  t.tick(59); t.mouse("button"); t.ui.onSound("ui-panel-open"); t.tick();
  t.tick(1); t.mouse("button"); t.ui.onSound("reward-tally-tick"); t.tick();
  t.mouse("button"); t.tick();
  t.tick(60); t.ui.onSound("ui-confirm");
  expect(t.play.mock.calls).toEqual([["ui-panel-open"], ["reward-tally-tick"], ["ui-confirm"], ["ui-confirm"]]);
});

it("plays once for keyboard navigation, Escape, shortcuts and keyboard-generated clicks", () => {
  const t = setup('<section role="dialog"><button>First</button><button id="b">Second</button></section>');
  t.get("button").focus();
  expect(t.key("ArrowDown")).toBe(true);
  t.get("#b").focus(); t.tick();
  t.key("Escape"); t.get("section").hidden = true; t.tick();
  t.key("F1"); t.get("section").hidden = false; t.tick();
  t.key("Enter"); t.mouse("button", "click", 0); t.tick();
  expect(t.play.mock.calls).toEqual([["ui-cursor-move"], ["ui-back"], ["ui-panel-open"], ["ui-confirm"]]);
});

it("ignores normal typing, IME, battle movement and existing voice controls", () => {
  const t = setup('<button class="ic-book__word">Hear</button><div class="ic-realm" role="dialog" tabindex="-1"></div>');
  t.win.addEventListener("keydown", event => event.preventDefault());
  for (const code of ["KeyA", "KeyZ", "Space", "Backspace", "Enter", "ArrowRight"]) t.key(code);
  t.key("Escape", true);
  t.get(".ic-realm").focus();
  for (const code of ["KeyA", "Space", "Enter", "ArrowLeft", "Escape"]) t.key(code);
  t.mouse("button"); t.tick();
  expect(t.play).not.toHaveBeenCalled();
});

it("only plays a quiet, spaced hover on entry into a primary menu item after input", () => {
  const t = setup('<button class="ic-menu__item" data-tier="primary"><span>Resume</span></button><button class="ic-menu__item" data-tier="quiet"></button>');
  t.mouse("span", "pointerover"); t.tick();
  t.mouse("body", "pointerdown");
  t.mouse('[data-tier="quiet"]', "pointerover"); t.tick();
  expect(t.hover).not.toHaveBeenCalled();
  t.mouse("span", "pointerover"); t.tick();
  t.tick(119); t.mouse("span", "pointerover"); t.tick();
  t.tick(1); t.mouse("span", "pointerover", 0, t.get("button")); t.tick();
  expect(t.hover).toHaveBeenCalledOnce();
  t.mouse("button", "pointerover"); t.tick();
  expect(t.hover.mock.calls).toEqual([["ui-cursor-move", -20], ["ui-cursor-move", -20]]);
  expect(t.play).not.toHaveBeenCalled();
});

it("checks match presence at capture, and mute and bus levels again at playback", () => {
  const t = setup("<button>Go</button>");
  t.match(false); t.mouse("button"); t.match(true); t.tick();
  t.mouse("button"); t.levels.muted = true; t.tick();
  t.ui.onSound("ui-back");
  t.levels.muted = false; t.levels.ui = 0; t.mouse("button"); t.tick();
  t.levels.ui = 25; t.levels.master = 0; t.mouse("button"); t.tick();
  expect(t.play).not.toHaveBeenCalled();
  t.levels.master = 100; t.mouse("button"); t.tick();
  expect(t.play).toHaveBeenCalledOnce();
});

it("cleans up capture handlers and pending timers", () => {
  const t = setup('<button class="ic-menu__item" data-tier="primary">Go</button>');
  const remove = vi.spyOn(t.win, "removeEventListener");
  t.mouse("button"); t.ui.dispose();
  expect(remove.mock.calls.filter(call => call[2] === true).map(call => call[0]).sort())
    .toEqual(["click", "keydown", "pointerdown", "pointerover"]);
  t.key("Escape"); t.mouse("button"); t.mouse("button", "pointerover"); t.tick();
  expect(t.play).not.toHaveBeenCalled();
  expect(t.hover).not.toHaveBeenCalled();
});

it("leaves Meditation keys and detail-zero clicks alone and yields to its own cues", () => {
  const t = setup('<div role="button" class="tt-row tt-row--lesson" aria-pressed="true">Lesson</div><button class="tt-row">Speed</button>', true);
  t.key("KeyA"); t.key("Escape"); t.key("ArrowUp"); t.mouse("div", "click", 0); t.tick();
  t.mouse("div"); t.ui.claim("ui-notify"); t.tick();
  expect(t.play).not.toHaveBeenCalled();
  t.mouse("div"); t.tick(); t.mouse("button"); t.tick();
  expect(t.play.mock.calls).toEqual([["ui-confirm"], ["ui-cursor-move"]]);
});

it.each([true, false])("passes saved levels to the single Meditation sink before preload (mute %s)", async muted => {
  const { window } = new JSDOM("<body></body>", { url: "http://localhost/tinh-tu.html?seed=7" });
  cleanups.push(() => window.close());
  const settings = { ...storage.defaultValue("settings"), muted, master: 48, ui: 32 };
  vi.spyOn(storage, "loadKey").mockReturnValueOnce({ value: settings, from: "key" });
  const levels = vi.spyOn(RecordedCardAudio.prototype, "setLevels");
  const preload = vi.spyOn(RecordedCardAudio.prototype, "preload");
  const cue = vi.spyOn(MeditationAudio.prototype, "cue");
  startTinhTu(window.document);
  await waitForReady(() => expect(window.document.querySelector(".tt-row")).toBeTruthy());
  expect(levels).toHaveBeenCalledWith(settings);
  expect(preload).toHaveBeenCalledOnce();
  expect(levels.mock.instances[0]).toBe(preload.mock.instances[0]);
  expect(levels.mock.invocationCallOrder[0]!).toBeLessThan(preload.mock.invocationCallOrder[0]!);
  const tier = () => window.document.querySelector(".tt-row:not(.tt-row--lesson)");
  tier().dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail: 1 }));
  await new Promise(resolve => window.setTimeout(resolve, 0));
  expect(cue.mock.calls.map(([id]) => id)).toEqual(muted ? [] : ["ui-cursor-move"]);
  window.dispatchEvent(new window.PageTransitionEvent("pagehide"));
  tier().dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail: 1 }));
  await new Promise(resolve => window.setTimeout(resolve, 0));
  expect(cue).toHaveBeenCalledTimes(muted ? 0 : 1);
});

it("routes paper menu actions to xs13, without playing during mute or composition", () => {
  const { window } = new JSDOM('<main class="ic-modes"><button class="pi-link"></button><button role="tab"></button><button class="ic-shop__item is-poor"></button></main>');
  const levels = { muted:false, master:50, ui:50 };
  const menu = vi.fn(), play = vi.fn();
  const ui = attachUiDelegate(window, { levels: () => levels, menu, play });
  cleanups.push(() => { ui.dispose(); window.close(); });
  const [link, tab, poor] = window.document.querySelectorAll("button");
  link.focus();
  window.dispatchEvent(new window.KeyboardEvent("keydown", { code:"ArrowUp", isComposing:true }));
  window.dispatchEvent(new window.KeyboardEvent("keydown", { code:"ArrowRight" }));
  tab.click();
  link.click();
  poor.click();
  levels.muted = true;
  tab.click();
  expect(menu.mock.calls.flat()).toEqual(["select", "sub-tab", "main-tab", "insufficient"]);
  expect(play).not.toHaveBeenCalled();
});
