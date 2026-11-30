import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error Node-only .mjs capture tooling is outside the game TypeScript graph.
import { key, poll, still, trialAnswers, typeTrialItem, waitForItem, waitForItemReady } from "../../scripts/capture/lib/capture-core.mjs";
import { readTrial } from "../../src/app/trial-score";
import type { TrialSheet } from "../../src/app/trial-build";

interface Trial { open: boolean; typedIndex: number }
function fixture() {
  let wall = 0, frames = 0, onFrame = () => {};
  let trial: Trial = { open: true, typedIndex: 1 };
  const game = { paused: false, countdown: false, paceCard: false, menu: false, veil: "none" };
  const realm = { hidden: false, dataset: { submitted: "false" } };
  const badge = { hidden: true };
  const window = { __ic: { trialState: () => ({ ...trial }), state: () => game } };
  const document = { hidden: false, querySelector: (selector: string) => selector.includes("cutin") ? badge : realm };
  const waitFor = (expression: string, options: object) => poll(() => runInNewContext(expression, { window, document }), {
    ...options, now: () => wall, pause: async (ms: number) => { wall += ms; },
    advance: async () => { frames++; onFrame(); },
  });
  return { waitFor, game, realm, document, frames: () => frames, wall: () => wall,
    onFrame: (fn: () => void) => { onFrame = fn; }, delay: (ms: number) => { wall += ms; },
    state: (state: Trial, cutin = false) => { trial = state; badge.hidden = !cutin; } };
}

describe("realm capture input synchronization", () => {
  it("waits for an input commit on a later render frame", async () => {
    const f = fixture();
    f.onFrame(() => { if (f.frames() === 2) f.state({ open: true, typedIndex: 2 }); });
    await waitForItem(f, 2, false);
    expect(f.frames()).toBe(2);
  });
  it("recognizes a final commit that closes the view and resets its index", async () => {
    const f = fixture();
    f.onFrame(() => f.state({ open: false, typedIndex: 0 }, true));
    await waitForItem(f, 2, true);
    expect(f.frames()).toBe(1);
  });
  it("allows a late commit beyond the former twelve-frame limit", async () => {
    const f = fixture();
    f.onFrame(() => { if (f.frames() === 60) f.state({ open: true, typedIndex: 2 }); });
    await waitForItem(f, 2, false);
    expect(f.frames()).toBe(60);
  });
  it("bounds a stuck item and rejects a closed view without a grade", async () => {
    for (const final of [false, true]) {
      const f = fixture();
      if (final) f.state({ open: false, typedIndex: 0 });
      await expect(waitForItem(f, 2, final)).rejects.toThrow("input to commit item 2");
      expect(f.frames()).toBe(60);
    }
  });
  it("also bounds commit waiting by wall time when capture is slow", async () => {
    const f = fixture(); f.onFrame(() => f.delay(5000));
    await expect(waitForItem(f, 2, false)).rejects.toThrow("2 frames / 10000 ms");
    expect(f.frames()).toBe(2);
  });

  it("sends no keys until the next item is visible, unsubmitted and past countdown", async () => {
    const f = fixture(); f.game.countdown = true; f.realm.hidden = true; f.realm.dataset.submitted = "true";
    f.state({ open: true, typedIndex: 0 });
    f.onFrame(() => {
      if (f.frames() === 1) f.state({ open: true, typedIndex: 1 });
      if (f.frames() === 2) { f.realm.hidden = false; f.realm.dataset.submitted = "false"; }
      if (f.frames() === 200) f.game.countdown = false;
    });
    const send = vi.fn(async () => {});
    await typeTrialItem({ waitFor: f.waitFor, typeText: async (answer: string) => {
      expect(f.frames()).toBe(200);
      for (const letter of answer) await key(send, letter);
      f.state({ open: true, typedIndex: 2 });
    } }, { answer: "sky", index: 1, expectedIndex: 2, finalItem: false, interval: 2 });
    expect(send).toHaveBeenCalledTimes(6);
    expect(send.mock.calls[0]).toEqual(["Input.dispatchKeyEvent", { type: "keyDown", key: "s", code: "s", text: "s" }]);
  });
  it.each(["paused", "countdown", "paceCard", "menu", "veil", "hidden", "submitted", "index", "closed", "documentHidden"])("never types while readiness is blocked by %s", async blocker => {
    const f = fixture();
    if (["paused", "countdown", "paceCard", "menu"].includes(blocker)) Object.assign(f.game, { [blocker]: true });
    if (blocker === "veil") f.game.veil = "focus";
    if (blocker === "hidden") f.realm.hidden = true;
    if (blocker === "submitted") f.realm.dataset.submitted = "true";
    if (blocker === "index") f.state({ open: true, typedIndex: 0 });
    if (blocker === "closed") f.state({ open: false, typedIndex: 1 });
    if (blocker === "documentHidden") f.document.hidden = true;
    const typeText = vi.fn();
    await expect(typeTrialItem({ waitFor: f.waitFor, typeText }, { answer: "sky", index: 1 })).rejects.toThrow("240 frames / 20000 ms");
    expect(typeText).not.toHaveBeenCalled();
  });
  it("bounds readiness by wall time when each screenshot costs five seconds", async () => {
    const f = fixture(); f.realm.hidden = true; f.onFrame(() => f.delay(5000));
    await expect(waitForItemReady(f, 1)).rejects.toThrow("20000 ms");
    expect(f.frames()).toBe(4);
  });
  it("dispatches Space text and control keys without adding text", async () => {
    const send = vi.fn(async () => {});
    await key(send, " "); await key(send, "Backspace");
    expect(send.mock.calls).toEqual([
      ["Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", text: " " }],
      ["Input.dispatchKeyEvent", { type: "keyUp", key: " " }],
      ["Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", code: "Backspace" }],
      ["Input.dispatchKeyEvent", { type: "keyUp", key: "Backspace" }],
    ]);
  });
  it("types complete choices accepted by the actual interpreter, plus plain and scripture answers", () => {
    const sheet: TrialSheet = { kind: "question", items: [
      { prompt: "Choose the English word.", answer: "sky", choices: ["sky", "river", "earth", "cloud"] },
      { prompt: "Type the English word.", answer: "river" },
    ], limitMs: 30000, expectedMs: 10000, allowedSlips: 1 };
    expect(readTrial(sheet, [..."sk"], false).progress.item).toBe(0);
    const answers = trialAnswers(sheet);
    expect(answers).toEqual(["sky", "river"]);
    expect(readTrial(sheet, [...answers.join("")], false).progress).toMatchObject({ item: 2, complete: true, slips: 0 });
    expect(trialAnswers({ ...sheet, kind: "scripture" })).toEqual(["sky river"]);
  });
});

describe("realm capture proof stills", () => {
  it("waits for a decoded visible caret before measuring, cropping and saving the proof", async () => {
    const events: string[] = [], writes: { path: string; data: string | Buffer }[] = [], sheets: object[] = [];
    const realm = { hidden: true };
    const caret = { complete: false, naturalWidth: 0, closest: () => realm,
      getBoundingClientRect: () => ({ x: 80, y: 160, width: 24, height: 12 }),
      parentElement: { getBoundingClientRect: () => ({ width: 24 }) } };
    let frames = 0;
    const waitFor = (expression: string, options: object) => poll(() => runInNewContext(expression, {
      document: { querySelector: () => caret }, getComputedStyle: () => ({ opacity: "1" }), innerWidth: 1920, innerHeight: 1080,
    }), { ...options, now: () => frames * 10, pause: async () => {}, advance: async () => {
      events.push("render"); frames++; realm.hidden = false;
      if (frames === 2) { caret.complete = true; caret.naturalWidth = 24; }
    } });
    const send = vi.fn(async () => { events.push("crop"); return { data: Buffer.from("jpeg").toString("base64") }; });
    await still({ send, waitFor, out: "out", sheets, frame: 17,
      shot: async (path: string) => { events.push("proof"); expect(path).toBe("out/proof-1-scripture-typing.jpg"); },
      write: async (path: string, data: string | Buffer) => { writes.push({ path, data }); },
    }, "scripture-typing");
    expect(events).toEqual(["render", "render", "crop", "proof"]);
    expect(send.mock.calls[0]).toEqual(["Page.captureScreenshot", { format: "jpeg", quality: 95, captureBeyondViewport: false,
      clip: { x: 64, y: 96, width: 56, height: 92, scale: 1 } }]);
    expect(writes.map(w => w.path)).toEqual(["out/caret-1080p-actual.jpg", "out/caret-1080p.json"]);
    expect(JSON.parse(String(writes[1]!.data))).toMatchObject({ frame: 17, width: 24, nextGlyphWidth: 24 });
    expect(sheets).toEqual([{ path: "out/proof-1-scripture-typing.jpg", label: "scripture-typing", frame: 17 }]);
  });
  it("propagates caret readiness failure without creating a misleading proof", async () => {
    const shot = vi.fn(), send = vi.fn(), write = vi.fn();
    await expect(still({ send, shot, write, waitFor: async () => { throw Error("caret not ready"); },
      out: "out", sheets: [], frame: 0 }, "scripture-typing")).rejects.toThrow("caret not ready");
    expect(shot).not.toHaveBeenCalled(); expect(send).not.toHaveBeenCalled(); expect(write).not.toHaveBeenCalled();
  });
});
