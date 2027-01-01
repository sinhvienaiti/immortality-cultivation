import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { interfaceSettings } from "../../src/app/interface-settings";
import { bindingsFor, soulBindings } from "../../src/app/input-router";
import { loadSettings } from "../../src/app/save";
import { storageKey, type SettingsV1 } from "../../src/app/storage";
import { ControlsModel, keyFor, SOUL_CONTROLS, type Keymap } from "../../src/ui/settings/model";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const key = storageKey("settings");
const cleanup: (() => void)[] = [];
afterEach(() => {
  cleanup.splice(0).forEach(close => close());
  vi.unstubAllGlobals();
});

function openPair(initial: Keymap = {}) {
  const disk = new Map([[key, JSON.stringify({ v: 1, keymap: initial })]]);
  let blocked = false;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem(k: string, value: string) {
      if (blocked && k === key) throw new Error("write refused");
      disk.set(k, value);
    },
  });
  vi.stubGlobal("fetch", async () => { throw new Error("no media"); });
  function open() {
    const { window } = new JSDOM("<main></main>", { url: "http://localhost/" });
    let settings = loadSettings();
    const ui = interfaceSettings(window.document, () => settings, { reduced: true, set() {}, dispose() {} });
    cleanup.push(() => { ui.dispose(); window.close(); });
    function apply(patch: Partial<SettingsV1>) {
      settings = { ...settings, ...patch };
      ui.apply(patch);
    }
    const controls = new ControlsModel(() => settings, keymap => apply({ keymap }), true);
    function bind(action: typeof SOUL_CONTROLS[number], code: string) {
      controls.keyCursor = controls.actions.indexOf(action);
      controls.handleAction("enter", 0);
      expect(controls.bindKey(code)).toBe(true);
      expect(controls.remapping).toBe(false);
    }
    return { bind, apply, keys: () => settings.keymap };
  }
  return { a: open(), b: open(), disk, block(on: boolean) { blocked = on; } };
}

function check(expected: Keymap) {
  const { keymap } = loadSettings();
  for (const [action, code] of Object.entries(expected)) {
    expect(keyFor(action as typeof SOUL_CONTROLS[number], keymap), action).toBe(code);
  }
  const codes = SOUL_CONTROLS.map(action => keyFor(action, keymap));
  expect(new Set(codes).size).toBe(codes.length);
  expect(bindingsFor(keymap).get("NumpadEnter")).toBe("enter");
}

it.each([true, false])("xg316 saves two independent edits, shop first = %s", first => {
  const { a, b } = openPair();
  const shop = () => a.bind("shop", "Digit9");
  const skill = () => b.bind("soul-2", "Digit0");
  (first ? [shop, skill] : [skill, shop]).forEach(edit => edit());
  expect(b.keys().shop).toBeUndefined();
  expect(soulBindings(a.keys())["soul-2"]).toBe("Digit2");
  check({ shop: "Digit9", "soul-2": "Digit0" });
});

it.each([true, false])("xg316 keeps both whole swaps, shop first = %s", first => {
  const { a, b } = openPair();
  const shop = () => a.bind("shop", "Equal");
  const skill = () => b.bind("soul-2", "Digit1");
  (first ? [shop, skill] : [skill, shop]).forEach(edit => edit());
  check({ shop: "Equal", upgrade: "Backquote", "soul-1": "Digit2", "soul-2": "Digit1" });
});

it("xg316 ignores seven-slot autofill and preserves unrelated settings", () => {
  const { a, b } = openPair();
  a.apply({ music: 31, wordElement: "ice" });
  a.bind("soul-1", "Digit9");
  b.bind("soul-2", "Digit0");
  expect(Object.keys(b.keys())).toHaveLength(7);
  expect(loadSettings()).toMatchObject({ music: 31, wordElement: "ice" });
  check({ "soul-1": "Digit9", "soul-2": "Digit0" });
});

it("xg316 preserves an implicit swap when another window materializes the old partner", () => {
  const { a, b } = openPair({ shop: "Equal" });
  a.bind("upgrade", "Digit9");
  b.bind("sell", "Digit0");
  expect(b.keys().upgrade).toBe("Backquote");
  check({ shop: "Equal", upgrade: "Digit9", sell: "Digit0" });
});

it("xg316 restores a single default without resetting another window", () => {
  const { a, b } = openPair();
  a.bind("shop", "Digit9");
  b.bind("soul-2", "Digit0");
  a.bind("shop", "Backquote");
  check({ shop: "Backquote", "soul-2": "Digit0" });
});

it("xg316 keeps the last snapshot on overlapping swaps or a shared destination", () => {
  const { a, b } = openPair();
  a.bind("shop", "Equal");
  b.bind("sell", "Equal");
  expect(loadSettings().keymap).toEqual(b.keys());
  a.bind("shop", "Digit9");
  b.bind("soul-1", "Digit9");
  expect(loadSettings().keymap).toEqual(b.keys());
});

it("xg316 retries only local changes over the latest durable map", () => {
  const { a, b, disk, block } = openPair();
  block(true);
  a.bind("soul-2", "Digit0");
  expect(JSON.parse(disk.get(key)!).keymap).toEqual({});
  block(false);
  // Emulate the other process writing while the first still has an unsaved map.
  disk.set(key, JSON.stringify({ v: 1, keymap: { shop: "Digit9" }, music: 31 }));
  a.apply({ wordElement: "ice" });
  check({ shop: "Digit9", "soul-2": "Digit0" });
  expect(loadSettings()).toMatchObject({ music: 31, wordElement: "ice" });
  b.bind("soul-2", "Digit1");
  expect(loadSettings().keymap).toEqual(b.keys());
});

it("xg316 uses the good backup without replacing it with a damaged primary", () => {
  const { a, b, disk } = openPair();
  a.bind("shop", "Digit9");
  const good = disk.get(key)!;
  disk.set(key + ".bak", good);
  disk.set(key, "{");
  b.bind("soul-2", "Digit0");
  expect(disk.get(key + ".bak")).toBe(good);
  expect(disk.get(key + ".quarantine")).toBe('["{"]');
  check({ shop: "Digit9", "soul-2": "Digit0" });
});

it("xg316 preserves an implicit partner when replacing the original override", () => {
  const { a, b } = openPair({ shop: "Equal" });
  a.bind("soul-2", "Digit0");
  b.bind("shop", "Digit9");
  check({ shop: "Digit9", upgrade: "Backquote", "soul-2": "Digit0" });
});

it("xg316 keeps two disjoint swaps inside the same seven-slot map", () => {
  const { a, b } = openPair();
  a.bind("soul-2", "Digit1");
  b.bind("soul-3", "Digit6");
  check({ "soul-1": "Digit2", "soul-2": "Digit1", "soul-3": "Digit6", "soul-item-1": "Digit3" });
});

it("xg316 does not partially merge a conflicting change to the same command", () => {
  const { a, b } = openPair();
  a.bind("soul-1", "Digit8");
  a.bind("shop", "Digit9");
  b.bind("shop", "Digit0");
  expect(loadSettings().keymap).toEqual(b.keys());
});

it("xg316 retries against disk again if the refused write already included another edit", () => {
  const { a, b, disk, block } = openPair();
  a.bind("shop", "Digit9");
  block(true);
  b.bind("soul-2", "Digit0");
  block(false);
  disk.set(key, JSON.stringify({ v: 1, keymap: { shop: "Digit5" } }));
  b.apply({ music: 42 });
  check({ shop: "Digit5", "soul-2": "Digit0" });
});

it("xg316 keeps last-writer behavior when the second window reselects its own Shop key", () => {
  const { a, b } = openPair();
  a.bind("shop", "Digit9");
  b.bind("shop", "Backquote");
  expect(loadSettings().keymap).toEqual(b.keys());
});

it.each([false, true])("xg386 restores an unsaved Shop edit over a durable Skill 2 edit, retry via Music = %s", retry => {
  const { a, disk, block } = openPair();
  block(true);
  a.bind("shop", "Digit9");
  expect(a.keys().shop).toBe("Digit9");
  expect(JSON.parse(disk.get(key)!).keymap).toEqual({});
  // B has a separate pending queue. Publish its snapshot directly to the shared disk.
  const other = JSON.stringify({ v: 1, keymap: { "soul-2": "Digit0" }, effects: 43 });
  disk.set(key, other);
  block(retry);
  a.bind("shop", "Backquote");
  if (retry) {
    expect(disk.get(key)).toBe(other);
    expect(loadSettings().keymap).toEqual(a.keys());
    block(false);
    a.apply({ music: 31 });
  }
  expect(disk.get(key + ".bak")).toBe(other);
  expect(loadSettings()).toMatchObject({ effects: 43, music: retry ? 31 : 100 });
  check({ shop: "Backquote", "soul-2": "Digit0" });
});

it("xg386 retries other pending bindings and volume after undoing just Shop", () => {
  const { a, disk, block } = openPair();
  block(true);
  a.bind("shop", "Digit9");
  a.bind("soul-1", "Digit5");
  a.apply({ voice: 37 });
  disk.set(key, JSON.stringify({ v: 1, keymap: { "soul-2": "Digit0" }, effects: 43 }));
  a.bind("shop", "Backquote");
  block(false);
  a.apply({ music: 31 });
  expect(loadSettings()).toMatchObject({ effects: 43, voice: 37, music: 31 });
  check({ shop: "Backquote", "soul-1": "Digit5", "soul-2": "Digit0" });
});

it.each(["same action", "intermediate key", "reselection"])("xg386 keeps the last snapshot on %s", reason => {
  const { a, disk, block } = openPair();
  block(true);
  a.bind("shop", "Digit9");
  a.bind("shop", "Digit5");
  const keymap = reason === "same action" ? { shop: "Digit0" }
    : { "soul-2": reason === "intermediate key" ? "Digit9" : "Digit0" };
  disk.set(key, JSON.stringify({ v: 1, keymap }));
  a.bind("shop", "Backquote");
  if (reason === "reselection") a.bind("shop", "Backquote");
  block(false);
  a.apply({ music: 31 });
  expect(loadSettings().keymap).toEqual(a.keys());
});
