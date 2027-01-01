import { describe, expect, it } from "vitest";
import { ControlsModel, keyFor, type Keymap } from "../../src/ui/settings/model";
import { migrate } from "../../src/app/storage";
import { bindingsFor, createInputRouter, pronunciationKey, type KeyPanel, type RouterOptions, type ShopModePanel } from "../../src/app/input-router";
import { KEYS } from "../../src/content/rules";
import type { LocalInput, SimCommand } from "../../src/content/types";

/** canon §5.1, D45, M0A_PLAN §6.9: the key router's order, shop mode on `, arrows to `local`. */

type Listener = (event: unknown) => void;

function fakeWindow() {
  const listeners = new Map<string, Listener[]>();
  return {
    performance: { now: () => 1234 },
    addEventListener(type: string, listener: Listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    removeEventListener(type: string, listener: Listener) {
      listeners.set(type, (listeners.get(type) ?? []).filter((item) => item !== listener));
    },
    fire(type: string, event: unknown) {
      for (const listener of listeners.get(type) ?? []) listener(event);
    },
  };
}

function key(code: string, keyText: string, extra: Record<string, unknown> = {}) {
  return { code, key: keyText, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, keyCode: 0, timeStamp: 50, preventDefault() {}, ...extra };
}

function setup(options: Partial<RouterOptions> = {}) {
  const win = fakeWindow();
  const commands: SimCommand[] = [];
  const locals: LocalInput[] = [];
  const shopActions: string[] = [];
  let shopOpen = false;
  const shop: ShopModePanel = {
    get isOpen() {
      return shopOpen;
    },
    open: () => (shopOpen = true),
    close: () => (shopOpen = false),
    handleLetter: () => false,
    handleAction: (action) => {
      shopActions.push(action);
      if (action === "escape") shopOpen = false;
      return true;
    },
  };
  let live = true;
  let canShop = false;
  const router = createInputRouter(win as unknown as Window, { command: (c) => commands.push(c), local: (l) => locals.push(l) }, {
    seat: 0,
    origin: () => ({ x: 6100, z: -2900 }),
    aim: () => ({ x: 60_000, z: 0 }),
    banQuyetLive: () => live,
    shop: () => shop,
    canShop: () => canShop,
    ...options,
  });
  return {
    win,
    router,
    commands,
    locals,
    shopActions,
    get shopOpen() {
      return shopOpen;
    },
    setLive: (value: boolean) => (live = value),
    setCanShop: (value: boolean) => (canShop = value),
    down: (code: string, text: string, extra?: Record<string, unknown>) => win.fire("keydown", key(code, text, extra)),
    up: (code: string, text: string) => win.fire("keyup", key(code, text)),
  };
}

describe("input router", () => {
  it("handles only an unbound, fresh / outside editable fields and IME, without a game command", () => {
    let replays = 0;
    const map: Record<string, string> = {};
    const t = setup({ intercept: event => {
      if (!pronunciationKey(event, map)) return false;
      replays++;
      return true;
    } });
    t.down("Slash", "/");
    for (const flag of ["repeat", "isComposing", "ctrlKey", "metaKey", "shiftKey", "altKey"]) {
      t.down("Slash", "/", { [flag]: true });
    }
    t.down("Slash", "/", { target: { closest: () => ({}) } });
    map.ultimate = "Slash";
    t.down("Slash", "/");
    expect(replays).toBe(1);
    expect(t.commands).toEqual([]);
    expect(t.locals).toEqual([]);
    t.router.dispose();
  });

  it("routes a fresh Space only during play, ignores repeat, and gives panels priority", () => {
    const t = setup();
    t.down("Space", " ");
    t.down("Space", " ", { repeat: true });
    expect(t.commands).toEqual([{ type: "ultimate", seat: 0, origin: { x: 6000, z: 0 }, aim: { x: 60_000, z: 0 } }]);
    t.setLive(false);
    t.down("Space", " ");
    expect(t.commands).toHaveLength(1);
    const actions: string[] = [];
    const panel: KeyPanel = { isOpen: true, handleLetter: () => true, handleAction: action => { actions.push(action); return true; } };
    const p = setup({ panel: () => panel });
    p.down("Space", " ");
    expect(p.commands).toHaveLength(0);
    expect(actions).toEqual(["ultimate"]);
  });

  it("turns letters into key commands with seat, quantised origin and aim while the Bàn Quyết is live", () => {
    const t = setup();
    t.down("KeyC", "c");
    // (6 100; −2 900) u rounds to the 6 000 u grid as (6 000; 0), never −0.
    expect(t.commands).toEqual([{ type: "key", seat: 0, letter: 2, ms: 1234, origin: { x: 6000, z: 0 }, aim: { x: 60_000, z: 0 } }]);
  });

  it("drops letters when the Bàn Quyết is not live and no panel is open (canon §6.1, D42)", () => {
    const t = setup();
    t.setLive(false);
    t.down("KeyA", "a");
    expect(t.commands).toEqual([]);
    expect(t.router.stats.droppedLetters).toBe(1);
  });

  it("gives letters and keys to an open panel first", () => {
    const letters: string[] = [];
    const actions: string[] = [];
    const panel: KeyPanel = { isOpen: true, handleLetter: (l) => (letters.push(l), true), handleAction: (a) => (actions.push(a), true) };
    const t = setup({ panel: () => panel });
    t.down("KeyB", "b");
    t.down("Digit2", "2");
    t.down("Enter", "Enter");
    expect(letters).toEqual(["b"]);
    expect(actions).toEqual(["item-2", "enter"]);
    expect(t.commands).toEqual([]);
  });

  it("opens shop mode with ` only in prep and breaks; arrows, Enter, =, - and Esc belong to it", () => {
    const t = setup();
    t.down("Backquote", "`");
    expect(t.shopOpen).toBe(false);
    t.setCanShop(true);
    t.down("ArrowLeft", "ArrowLeft");
    expect(t.locals).toEqual([{ type: "arrows", mask: 4 }]);
    t.down("Backquote", "`");
    expect(t.shopOpen).toBe(true);
    // Opening shop mode stops the walk.
    expect(t.locals.at(-1)).toEqual({ type: "arrows", mask: 0 });
    t.down("ArrowRight", "ArrowRight");
    t.down("ArrowUp", "ArrowUp");
    t.down("Enter", "Enter");
    t.down("Equal", "=");
    t.down("Minus", "-");
    t.down("Escape", "Escape");
    expect(t.shopActions).toEqual(["arrow-right", "arrow-up", "enter", "upgrade", "sell", "escape"]);
    expect(t.shopOpen).toBe(false);
    expect(t.locals).toHaveLength(2);
    expect(t.commands).toEqual([]);
    t.down("Backquote", "`");
    t.down("Backquote", "`");
    expect(t.shopOpen).toBe(false);
  });

  it("drives local arrows by mask; release and blur stop", () => {
    const t = setup();
    t.down("ArrowUp", "ArrowUp");
    t.down("ArrowRight", "ArrowRight");
    t.down("ArrowRight", "ArrowRight", { repeat: true });
    t.up("ArrowUp", "ArrowUp");
    t.win.fire("blur", {});
    expect(t.locals.map((input) => (input.type === "arrows" ? input.mask : -1))).toEqual([1, 9, 8, 0]);
  });

  it("Esc releases a locked word, else goes to the fallback; Backspace always to the sim", () => {
    let locked = true;
    const fallback: string[] = [];
    const t = setup({ locked: () => locked, fallback: (a) => (fallback.push(a), true) });
    t.down("Escape", "Escape");
    locked = false;
    t.down("Escape", "Escape");
    t.down("Backspace", "Backspace");
    expect(t.commands).toEqual([{ type: "release", seat: 0 }, { type: "backspace", seat: 0 }]);
    expect(fallback).toEqual(["escape"]);
  });

  it("1/2/3 use đan phù (no modifier); Enter sends the app's command", () => {
    const t = setup({ enterCommand: () => ({ type: "start" }) });
    t.down("Digit1", "1");
    t.down("Digit3", "#", { shiftKey: true });
    t.down("Enter", "Enter");
    expect(t.commands).toEqual([{ type: "consumable", seat: 0, slot: 0, origin: { x: 6000, z: 0 }, aim: { x: 60_000, z: 0 } }, { type: "start" }]);
  });

  it("ignores Ctrl/Cmd presses and reports input-method composing", () => {
    let ime = 0;
    const t = setup({ onImeSign: () => (ime += 1) });
    t.down("KeyA", "a", { ctrlKey: true });
    t.down("KeyA", "Process", { isComposing: true });
    t.down("KeyO", "ô");
    expect(t.commands).toEqual([]);
    expect(ime).toBe(2);
  });

  it("repairs one-sided swaps, keeps both default Enter keys and protects Escape", () => {
    const map = bindingsFor({ shop: "Digit1", escape: "Digit4", sell: "Escape" });
    expect(map.get("Digit1")).toBe("shop");
    expect(map.get("Backquote")).toBe("item-1");
    expect(map.get("Enter")).toBe("enter");
    expect(map.get("NumpadEnter")).toBe("enter");
    expect(map.get("Escape")).toBe("escape");
    expect(new Set(map.values())).toEqual(new Set(KEYS.map(key => key.action)));
  });

  it("remaps command keys from settings; letters never bind", () => {
    const map = bindingsFor({ shop: "Backslash", item1: "KeyQ", "item-1": "KeyQ" });
    expect(map.get("Backslash")).toBe("shop");
    expect(map.get("Backquote")).toBeUndefined();
    expect(map.get("KeyQ")).toBeUndefined();
    expect(map.get("Digit1")).toBe("item-1");
  });
});

describe("realm owns the keyboard before cards, shop and gameplay (596)", () => {
  it("routes raw spaces/punctuation/Esc and swallows shop/cards, actions and pointer movement", () => {
    const presses: string[] = [], actions: string[] = [];
    const cards = { isOpen: true, handleLetter: () => { throw Error("cards leaked"); }, handleAction: () => { throw Error("cards leaked"); } };
    const realm = { isOpen: true, handleLetter: () => true, handleKey: (e: KeyboardEvent) => { presses.push(e.key); return true; }, handleAction: (a: string) => { actions.push(a); return true; } };
    const s = setup({ realm: () => realm, cards: () => cards }); s.setCanShop(true);
    s.down("KeyA", "a"); s.down("Space", " "); s.down("Period", "."); s.down("Backquote", "`"); s.down("Escape", "Escape"); s.down("ArrowLeft", "ArrowLeft");
    expect(presses).toEqual(["a", " ", ".", "`", "Escape", "ArrowLeft"]);
    s.router.dispatch("shop"); expect(actions).toEqual(["shop"]);
    expect(s.commands).toEqual([]); expect(s.locals).toEqual([]); expect(s.shopOpen).toBe(false);
    s.router.dispose();
  });
  it("allows intercept first and releases held movement when a realm owns input", () => {
    let opened = false; const raw = () => { throw Error("intercept must win"); };
    const s = setup({ realm: () => opened ? { isOpen: true, handleLetter: () => true, handleAction: () => true, handleKey: raw } : null, intercept: () => opened });
    s.down("ArrowLeft", "ArrowLeft"); opened = true; s.down("KeyA", "a");
    expect(s.commands).toEqual([]); s.router.dispatch("shop"); expect(s.router.arrows).toBe(0); s.router.dispose();
  });
});

describe("Classic soul key layer", () => {
  it("reserves Space for golden sentences even after navigation takes a skill key", () => {
    expect(keyFor("soul-1", { "arrow-up": "Digit1" })).not.toBe("Space");
    expect(keyFor("soul-item-1", { "soul-item-1": "Space" })).toBe("Digit6");
  });
  it.each(["soul-1", "soul-item-1"] as const)("refuses Space when remapping %s", action => {
    const model = new ControlsModel(() => ({ keymap: {} }), () => { throw Error("Unexpected save"); }, true);
    model.keyCursor = model.actions.indexOf(action);
    model.handleAction("enter", 0);
    expect(model.bindKey("Space")).toBe(true);
    expect(model.remapping).toBe(true);
  });
  it("saves independent skill and item swaps in Settings", () => {
    let keymap: Keymap = {};
    const model = new ControlsModel(() => ({ keymap }), map => {
      keymap = migrate("settings", JSON.stringify({ v: 1, keymap: map }))!.keymap;
    }, true);
    model.keyCursor = model.actions.indexOf("soul-1");
    model.handleAction("enter", 0);
    model.bindKey("KeyT");
    expect(model.remapping).toBe(true);
    model.bindKey("Digit7");
    expect(keyFor("soul-1", keymap)).toBe("Digit7");
    expect(keyFor("soul-item-2", keymap)).toBe("Digit1");
    expect(keyFor("item-2", keymap)).toBe("Digit2");
  });

  it("uses skills 1–4, an empty 5, items 6–8 and keeps digits out of typing", () => {
    const t = setup({ souls: () => true });
    for (const key of "1234567890") t.down("Digit" + key, key);
    t.down("Space", " ");
    t.down("Digit1", "1", { repeat: true });
    t.down("Digit2", "2", { shiftKey: true });
    expect(t.commands.map(c => [c.type, "slot" in c && c.slot])).toEqual([
      ["soul-cast", 2], ["soul-cast", 3], ["soul-cast", 4], ["soul-cast", 5],
      ["consumable", 0], ["consumable", 1], ["consumable", 2],
    ]);
    expect(t.router.stats.letters).toBe(0);
  });

  it("pauses on Escape without releasing a frozen soul, then allows release in combat", () => {
    const actions: string[] = [];
    const t = setup({ souls: () => true, locked: () => true, fallback: action => !!actions.push(action) });
    t.setLive(false);
    t.down("Escape", "Escape");
    expect(actions).toEqual(["escape"]);
    expect(t.commands).toEqual([]);
    t.setLive(true);
    t.down("Escape", "Escape");
    expect(t.commands).toEqual([{ type: "release", seat: 0 }]);
    expect(actions).toHaveLength(1);
    t.router.dispose();
  });

  it("swallows combat keys during breaks and the boss lull, including remaps", () => {
    const t = setup({ souls: () => true, keymap: { "soul-1": "Digit9", "item-2": "Digit0" } });
    t.setLive(false);
    let swallowed = 0;
    for (const code of ["Digit1", "Digit0", "Digit3", "Digit4", "Digit6", "Digit7", "Digit8", "Digit9", "Space"]) {
      t.down(code, code === "Space" ? " " : code.slice(-1), { preventDefault: () => swallowed++ });
    }
    expect(t.commands).toEqual([]);
    expect(swallowed).toBe(9);
    t.setLive(true);
    t.down("Digit0", "0");
    t.down("Digit7", "7");
    expect(t.commands).toMatchObject([{ type: "consumable", slot: 1 }]);
  });

  it("preserves a navigation remap on a default combat digit", () => {
    const keymap = { "arrow-up": "Digit4" };
    const t = setup({ souls: () => true, keymap });
    t.down("Digit4", "4");
    expect(t.commands).toHaveLength(0);
    expect(t.locals.at(-1)).toMatchObject({ type: "arrows", mask: 1 });
    t.down(keyFor("soul-4", keymap), " ");
    expect(t.commands.at(-1)).toMatchObject({ type: "soul-cast", slot: 5 });
  });

  it("leaves panel choices and legacy keys alone across remaps", () => {
    let active = true, souls = true;
    const actions: string[] = [];
    const panel = { get isOpen() { return active; }, handleAction: (a: string) => !!actions.push(a), handleLetter: () => false };
    const t = setup({ souls: () => souls, panel: () => panel, keymap: { "soul-1": "Digit6", "soul-2": "Digit9" } });
    t.setLive(false);
    for (const key of "123") t.down("Digit" + key, key);
    expect(actions).toEqual(["item-1", "item-2", "item-3"]);
    active = false;
    t.setLive(true);
    for (const key of "1692") t.down("Digit" + key, key);
    expect(t.commands.map(c => c.type)).toEqual(["consumable", "soul-cast", "soul-cast"]);
    souls = false;
    t.down("Digit2", "2");
    expect(t.commands.at(-1)).toMatchObject({ type: "consumable", slot: 1 });
  });
});

it("routes Space only to a locked golden sentence and respects repeat, panels and Escape", () => {
  let locked = false;
  const t = setup({ souls: () => true, goldenLocked: () => locked });
  t.down("Space", " ");
  locked = true;
  t.down("Space", " ");
  t.down("Space", " ", { repeat: true });
  t.down("Space", " ", { isComposing: true });
  t.down("Escape", "Escape");
  t.setLive(false);
  t.down("Escape", "Escape");
  t.down("Space", " ");
  expect(t.commands).toEqual([{ type: "golden-space", seat: 0, ms: 1234 }, { type: "release", seat: 0 }]);
  t.router.dispose();
});

it("swallows trailing Space before bindings but keeps edits, Escape and soul numbers live", () => {
  let escaped = false, prevented = 0;
  const t = setup({ souls: () => true, goldenGrace: () => true,
    fallback: action => escaped = action === "escape" });
  for (const repeat of [false, true]) t.down("Space", " ", { repeat, preventDefault: () => prevented++ });
  expect(prevented).toBe(2);
  t.down("Escape", "Escape");
  t.down("Backspace", "Backspace");
  t.down("Digit1", "1");
  expect(escaped).toBe(true);
  expect(t.commands.map(c => c.type)).toEqual(["backspace", "soul-cast"]);
  t.router.dispose();
});

it("keeps all three soul items in DEV and reserves Shift+6 for the test cast", () => {
  const t = setup({ souls: () => true, testSkill: () => "nhu-lai" });
  for (const key of "678") t.down("Digit" + key, key);
  t.down("Digit6", "^", { shiftKey: true });
  expect(t.commands).toMatchObject([{ type: "consumable", slot: 0 }, { type: "consumable", slot: 1 },
    { type: "consumable", slot: 2 }, { type: "test-cast" }]);
  t.router.dispose();
});
