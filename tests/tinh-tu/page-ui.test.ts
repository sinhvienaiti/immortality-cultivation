import { waitForReady } from "../limits";
import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { startTinhTu } from "../../src/tinh-tu/ui/page";
import { TT_CSS } from "../../src/tinh-tu/ui/styles";
import * as records from "../../src/tinh-tu/ui/records";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

afterEach(() => vi.unstubAllGlobals());

async function openHall() {
  const dom = new JSDOM("<body></body>", { url: "http://localhost/tinh-tu.html?seed=7&wpm=35", pretendToBeVisual: true });
  const win: Window = dom.window;
  vi.spyOn(win.performance, "now").mockReturnValue(1000);
  const doc = win.document;
  let frame: FrameRequestCallback;
  const request = vi.fn((f: FrameRequestCallback) => { frame = f; return 1; });
  vi.stubGlobal("requestAnimationFrame", request);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const key = (code: string, key = code, shiftKey = false) => {
    const event = new dom.window.KeyboardEvent("keydown", { code, key, shiftKey, bubbles: true, cancelable: true });
    (doc.activeElement ?? doc.body).dispatchEvent(event);
    return event.defaultPrevented;
  };
  startTinhTu(doc);
  const primary = () => doc.querySelectorAll<HTMLElement>('[data-tier="primary"]');
  await waitForReady(() => expect(primary()).toHaveLength(1));
  function mantra() {
    key("Enter");
    const words = Array.from(doc.querySelectorAll<HTMLElement>(".tt-kq li"), e => e.dataset.word!);
    expect(words).toHaveLength(6);
    for (const word of words) {
      expect(primary()).toHaveLength(0);
      for (const c of word) key("Key" + c.toUpperCase(), c);
    }
    expect(primary()).toHaveLength(1);
    expect(doc.activeElement).toBe(primary()[0]);
    expect(doc.activeElement?.textContent).toBe("Start session");
  }
  function finish() {
    expect(request).toHaveBeenCalledTimes(1);
    const now = win.performance.now();
    for (let i = 1; i <= 7 && !doc.querySelector(".tt-end"); i++) frame(now + i * 10000);
    expect(doc.querySelector(".tt-end")).toBeTruthy();
    expect(primary()).toHaveLength(1);
    expect(doc.activeElement).toBe(primary()[0]);
  }
  return { win, doc, primary, key, mantra, finish };
}

it("shows the learning record notice only for portal records", async () => {
  const lookup = vi.spyOn(records, "loadRecords").mockResolvedValueOnce({ source: "portal", records: new Map() });
  try {
    const { win, doc } = await openHall();
    try {
      expect(doc.querySelector(".tt-source")?.textContent).toBe("Using your learning history.");
    } finally { win.close(); }
  } finally { lookup.mockRestore(); }
});

it("keeps every Hall row focusable, including locked lessons with a reason", async () => {
  const { win, doc, key, primary } = await openHall();
  try {
    const rows = doc.querySelectorAll(".tt-row");
    expect(rows).toHaveLength(6);
    expect(doc.querySelector(".tt-source")).toBeNull();
    expect(doc.body.textContent).not.toMatch(/trial|sample|\(slot |\(\?\w+=/i);
    const intro = doc.querySelector(".tt-home .tt-muted")!.textContent!;
    expect(intro.length).toBeLessThanOrEqual(90);
    expect(intro).toMatch(/100 points.*60 seconds.*avoid inner demons/i);
    expect(rows[3]!.nextElementSibling?.matches('[role="separator"]:not(.tt-row)')).toBe(true);
    expect(rows[4]!.previousElementSibling).toBe(rows[3]!.nextElementSibling);
    const meters = doc.querySelectorAll<HTMLElement>(".tt-meter");
    expect(meters).toHaveLength(3);
    for (const meter of meters) expect(meter.style.getPropertyValue("--mastery")).toBe("0%");
    expect(rows[5]!.querySelector("b")?.textContent).toBe("35 WPM");
    for (const row of rows) {
      key("Tab");
      expect(doc.activeElement).toBe(row);
      expect(row.classList.contains("is-focus")).toBe(true);
      expect(primary()).toHaveLength(1);
    }
    key("Digit1"); key("Enter"); key("Escape");
    const locked = doc.querySelectorAll<HTMLElement>(".tt-row")[1]!;
    expect(locked.querySelector('img[src$="settings-icons/crystal/lock.webp"]')).toBeTruthy();
    expect(locked.textContent).toMatch(/Needs 6 new words · \d+ min/);
    locked.focus(); key("Enter");
    expect(doc.querySelector(".tt-note")?.textContent).toContain("Try a review session");
  } finally { win.close(); }
});

it("cycles focus in both directions at Start and results, then restores the selected Hall row", async () => {
  for (const review of [false, true]) {
    const { win, doc, key, primary, mantra, finish } = await openHall();
    const tab = (target: Element, reverse = false) => {
      expect(key("Tab", "Tab", reverse)).toBe(true);
      expect(doc.activeElement).toBe(target);
    };
    try {
      if (review) key("Digit4");
      else {
        mantra();
        tab(primary()[0]!);
        tab(primary()[0]!, true);
      }
      key("Enter");
      finish();
      const body = doc.querySelector(".tt-end__body")!;
      const first = primary()[0]!;
      const last = review ? first : doc.querySelector('button[data-tier="secondary"]')!;
      if (!review) tab(last);
      tab(body);
      tab(first);
      tab(body, true);
      tab(last, true);
      if (review) key("Escape");
      else key("Enter");
      expect(doc.activeElement).toBe(doc.querySelectorAll(".tt-row")[review ? 3 : 0]);
      if (!review) {
        key("Enter"); // The unfinished mantra has no focused button.
        key("Escape");
        expect(doc.activeElement).toBe(doc.querySelector(".tt-row.is-selected"));
      }
    } finally { win.close(); }
  }
  expect(TT_CSS).toMatch(/\.tt-end__body:focus-visible\s*\{[^}]*outline-offset:\s*-3px/);
});

it("starts once with Enter, scrolls results and honors Enter on the secondary action", async () => {
  const { win, doc, key, mantra, finish } = await openHall();
  try {
    mantra();
    expect(key("Enter")).toBe(true);
    finish();
    const body = doc.querySelector<HTMLElement>('.tt-end__body[role="region"][aria-label]')!;
    expect(body.textContent).toContain("Words missed:");
    expect(body.textContent).not.toContain("minimum does not apply");
    expect(body.tabIndex).toBe(0);
    Object.defineProperty(body, "clientHeight", { value: 200 });
    for (const code of ["ArrowDown", "PageDown", "PageUp", "ArrowUp"]) {
      const y = body.scrollTop;
      expect(key(code)).toBe(true);
      expect(Math.sign(body.scrollTop - y)).toBe(code.endsWith("Down") ? 1 : -1);
    }
    const secondary = doc.querySelector<HTMLButtonElement>('button[data-tier="secondary"]')!;
    expect(secondary.tabIndex).toBe(0);
    secondary.focus();
    expect(secondary.classList.contains("is-focus")).toBe(true);
    expect(key("Enter")).toBe(true);
    expect(doc.querySelector(".tt-home")).toBeTruthy();
    expect(doc.querySelector(".tt-card")).toBeNull();
  } finally { win.close(); }
});

it("starts and continues the same lesson by click", async () => {
  const { win, doc, primary, mantra, finish } = await openHall();
  try {
    mantra(); primary()[0]!.click(); finish();
    primary()[0]!.click();
    expect(doc.querySelector(".tt-kq")).toBeTruthy();
  } finally { win.close(); }
});

it("offers only the return action after a review session", async () => {
  const { win, doc, primary, key, finish } = await openHall();
  try {
    key("Digit4"); key("Enter");
    expect(doc.querySelector(".tt-session")).toBeTruthy();
    finish();
    expect(primary()[0]!.textContent).toBe("Meditation Hall");
    expect(doc.querySelector('[data-tier="secondary"]')).toBeNull();
    primary()[0]!.click();
    expect(doc.querySelector(".tt-home")).toBeTruthy();
  } finally { win.close(); }
});
