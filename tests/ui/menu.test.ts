import { waitForReady } from "../limits";
import { describe, expect, it, vi } from "vitest";
import { rows, cycle } from "../../src/ui/settings/rows";
import { bindingsFor } from "../../src/app/input-router";
import { ACCESS, KEYS, SHOP_MODE } from "../../src/content/rules";
import { MENU_ITEMS, MenuModel, type MenuSettings } from "../../src/ui/menu";
import { ACTION_LABELS, bindable, keyFor, REMAPPABLE, ControlsModel } from "../../src/ui/settings/model";
import { keyCap, resolveReducedMotion, textScaleFactor, uiNumber } from "../../src/ui/skin";

/** canon §4.1, §5.1, §24, M0A_PLAN §6.6 items 6–7: the pause menu, key remapping and reduced motion. */

it("wraps through only navigation, resumes and returns from Controls",()=>{
  const onContinue=vi.fn();
  const model=new MenuModel({onContinue});
  expect(MENU_ITEMS.map(row=>row.label)).toEqual(["Resume","Settings","Controls","Restart","Return home"]);
  model.open(); model.handleAction("arrow-up",0); expect(model.cursor).toBe(4);
  model.handleAction("arrow-down",0); model.handleAction("enter",0);
  model.open(2); model.handleAction("enter",0); expect(model.page).toBe("knowhow");
  model.handleAction("escape",0); expect(model.page).toBe("main");
  model.handleAction("escape",0); expect(onContinue).toHaveBeenCalledTimes(2);
});
it.each([3,4])("cancels confirmation %i before leaving pause", i => {
  const onContinue = vi.fn();
  const model = new MenuModel({onContinue});
  model.open(i);
  model.handleAction("enter", 0);
  model.handleAction("escape", 1);
  expect(model.isOpen).toBe(true);
  expect(model.cursor).toBe(i);
  expect(model.hint).toBe("");
  expect(onContinue).not.toHaveBeenCalled();
  model.handleAction("escape", 2);
  expect(onContinue).toHaveBeenCalledOnce();
});
it.each([3,4])("confirms destructive navigation %i only inside the window",i=>{
  const onRestart=vi.fn(),onRetreat=vi.fn();
  const model=new MenuModel({onRestart,onRetreat});
  model.open(i); model.handleAction("enter",0);
  expect(model.hint).toContain("Confirm");
  model.handleAction("enter",SHOP_MODE.confirmMs+1);
  expect(model.isOpen).toBe(true);
  model.handleAction("enter",SHOP_MODE.confirmMs+2);
  expect(onRestart).toHaveBeenCalledTimes(i===3?1:0);
  expect(onRetreat).toHaveBeenCalledTimes(i===4?1:0);
  expect(model.isOpen).toBe(false);
});
it("cycles all supported sizes, motion, quality and difficulty both ways",()=>{
  expect(ACCESS.textScales).toEqual([100,125,150]);
  for(const row of [...rows.accessibility.filter(row=>row.choices),rows.display[1]!,rows.general[0]!]){
    const values=Object.keys(row.choices!);
    values.forEach((v,i)=>{
      expect(cycle(row,v,1)).toBe(values[(i+1)%values.length]);
      expect(cycle(row,v,-1)).toBe(values[(i+values.length-1)%values.length]);
    });
  }
  expect(cycle(rows.display[1]!,"",1)).toBe("low");
  expect(cycle(rows.display[1]!,"",-1)).toBe("ultra");
});

describe("Đổi phím (canon §5.1: every command key but the letters)", () => {
  it("offers each command action once, in the table's order", () => {
    expect(REMAPPABLE).toEqual([...new Set(KEYS.map((binding) => binding.action))]);
    for (const action of REMAPPABLE) expect(ACTION_LABELS[action]).toBeTruthy();
  });

  it("binds the next key; never a letter, a modifier, Esc or a key the game leaves alone (Tab, F1–F12, …)", () => {
    expect(bindable("KeyA")).toBe(false);
    expect(bindable("ShiftLeft")).toBe(false);
    expect(bindable("Escape")).toBe(false);
    expect(bindable("Tab")).toBe(false);
    expect(bindable("F5")).toBe(false);
    expect(bindable("Semicolon")).toBe(true);
    expect(bindable("Digit4")).toBe(true);
    const t = keysPage();
    t.model.keyCursor = REMAPPABLE.indexOf("shop");
    t.model.handleAction("enter", 0);
    expect(t.model.remapping).toBe(true);
    expect(t.model.bindKey("KeyQ")).toBe(true);
    expect(t.model.remapping).toBe(true);
    expect(t.model.hint).toContain("Letters are for typing");
    t.model.bindKey("Semicolon");
    expect(t.model.remapping).toBe(false);
    expect(t.settings().keymap).toEqual({ shop: "Semicolon" });
    expect(keyFor("shop", t.settings().keymap)).toBe("Semicolon");
    expect(keyFor("upgrade", t.settings().keymap)).toBe("Equal");
    // The router then sends Semicolon to shop mode and frees Backquote.
    const bindings = bindingsFor(t.settings().keymap);
    expect(bindings.get("Semicolon")).toBe("shop");
    expect(bindings.has("Backquote")).toBe(false);
    // Esc while remapping cancels; Esc on the key page goes back.
    t.model.handleAction("enter", 0);
    t.model.bindKey("Escape");
    expect(t.model.remapping).toBe(false);
    t.model.handleAction("escape", 0);
    expect(t.model.hint).toBe("");
  });

  function keysPage(keymap: MenuSettings["keymap"] = {}) {
    const calls: string[] = [];
    const settings = () => ({keymap});
    const model = new ControlsModel(settings,map=>{ keymap=map; calls.push("settings"); });
    return {model,calls,settings};
  }

  function bind(model: ControlsModel, action: typeof REMAPPABLE[number], code: string) {
    model.keyCursor = REMAPPABLE.indexOf(action);
    model.handleAction("enter", 0);
    return model.bindKey(code);
  }

  it("swaps default and custom keys and names the displaced action", () => {
    const t = keysPage();
    bind(t.model, "shop", "Digit1");
    expect(t.settings().keymap).toEqual({ shop: "Digit1", "item-1": "Backquote" });
    expect(t.model.hint).toBe(ACTION_LABELS.shop + ": 1 · Item 1 moved to " + keyCap("Backquote"));
    bind(t.model, "enter", "Digit1");
    expect(t.settings().keymap).toEqual({ shop: "Enter", "item-1": "Backquote", enter: "Digit1" });
    expect(bind(t.model, "escape", "Digit5")).toBe(false);
  });

  it("preserves the other half of a legacy swap when changing keys again", () => {
    const t = keysPage({ shop: "Digit1" });
    expect(keyFor("item-1", t.settings().keymap)).toBe("Backquote");
    bind(t.model, "shop", "Digit5");
    expect(t.settings().keymap).toEqual({ shop: "Digit5", "item-1": "Backquote" });
  });

  it("resets only after a second press within the confirmation window", () => {
    const t = keysPage({ shop: "Digit5" });
    t.model.handleAction("arrow-up", 0);
    expect(t.model.keyCursor).toBe(REMAPPABLE.length);
    t.model.handleAction("enter", 0);
    expect(t.model.hint).toBe("Press again to reset all keys");
    expect(t.calls).toEqual([]);
    t.model.handleAction("enter", SHOP_MODE.confirmMs + 1);
    expect(t.calls).toEqual([]);
    expect(t.settings().keymap).toEqual({ shop: "Digit5" });
    t.model.handleAction("enter", SHOP_MODE.confirmMs + 2);
    expect(t.calls).toEqual(["settings"]);
    expect(t.settings().keymap).toEqual({});
    expect(t.model.hint).toBe("Keys reset to defaults");
  });

  it("keeps bindings unique and reachable across 200 seeded sequences", () => {
    let seed = 0x04dec;
    const next = (size: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed % size;
    };
    const actions = REMAPPABLE.filter(action => action !== "escape");
    const codes = [...KEYS.map(key => key.code).filter(bindable), "Digit5", "Semicolon"];
    for (let run = 0; run < 200; run++) {
      const t = keysPage();
      // Explicitly bind Enter so the untouched default alias is not counted twice.
      bind(t.model, "enter", codes[next(codes.length)]!);
      for (let step = 0; step < 20; step++) {
        const action = actions[next(actions.length)]!;
        const code = codes[next(codes.length)]!;
        bind(t.model, action, code);
        const keymap = t.settings().keymap;
        const values = Object.values(keymap);
        expect(new Set(values).size).toBe(values.length);
        const map = bindingsFor(keymap);
        expect(map.get(code)).toBe(action);
        expect(map.size).toBe(REMAPPABLE.length);
        expect(new Set(map.values()).size).toBe(REMAPPABLE.length);
        for (const [key, owner] of map) expect(keymap[owner] ?? KEYS.find(k => k.action === owner)!.code).toBe(key);
      }
    }
  });

  it("names key caps the way the canon writes them", () => {
    expect(keyCap("Backquote")).toBe("`");
    expect(keyCap("Equal")).toBe("=");
    expect(keyCap("Minus")).toBe("-");
    expect(keyCap("Digit2")).toBe("2");
    expect(keyCap("ArrowUp")).toBe("↑");
  });
});

describe("reduced motion and text scale (canon §24)", () => {
  it("?motion= wins over the setting, the setting over the system query", () => {
    expect(resolveReducedMotion("system", true)).toBe(true);
    expect(resolveReducedMotion("system", false)).toBe(false);
    expect(resolveReducedMotion("full", true)).toBe(false);
    expect(resolveReducedMotion("reduce", false)).toBe(true);
    expect(resolveReducedMotion("reduce", true, "full")).toBe(false);
    expect(resolveReducedMotion("full", false, "reduce")).toBe(true);
    expect(resolveReducedMotion("full", false, "nonsense")).toBe(false);
  });

  it("accepts the accessibility sizes and existing saved scales", () => {
    expect([90, 100, 115, 125, 130, 150, 175].map(textScaleFactor)).toEqual([.9, 1, 1.15, 1.25, 1.3, 1.5, 1]);
  });

  it("formats English UI numbers with at most one decimal place", () => {
    expect(uiNumber(1325)).toBe("1,325");
    expect(uiNumber(12345.6)).toBe("12,345.6");
    expect(uiNumber(999.96)).toBe("1,000");
    expect(uiNumber(-3)).toBe("-3");
    expect(uiNumber(1.5)).toBe("1.5");
    expect(uiNumber(-2)).toBe("-2");
    expect(uiNumber(0)).toBe("0");
  });
});

it("applies saved levels before audio exists and mutes music without changing effects", async () => {
  const { RecordedCardAudio, DEFAULT_SOUND_LEVELS } = await import("../../src/audio/hooks");
  const { soundCard } = await import("../../src/audio/catalog");
  const nodes: { gain: { value: number; cancelScheduledValues: ReturnType<typeof vi.fn> } }[] = [];
  const context = {
    state: "running", currentTime: 0, destination: {},
    decodeAudioData: vi.fn(async () => ({ duration: .1 })), close: vi.fn(async () => {}),
    createBufferSource: () => ({ buffer: null, playbackRate: { value: 1 }, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() }),
    createGain: () => {
      const node = { gain: { value: 1, cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
      nodes.push(node); return node;
    },
  };
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
  const audio = new RecordedCardAudio(() => context as unknown as AudioContext);
  try {
    const levels = { ...DEFAULT_SOUND_LEVELS, music: 80, effects: 60 };
    audio.setLevels(levels);
    audio.preload();
    await waitForReady(() => expect(context.decodeAudioData).toHaveBeenCalled());
    const card = soundCard("key-letter")!;
    expect(audio.play({ ...card, bus: "music" })).toBeDefined();
    const music = nodes.at(-1)!;
    expect(audio.play({ ...card, bus: "world" })).toBeDefined();
    const effects = nodes.at(-1)!;
    expect(music.gain.value).toBe(.8);
    expect(effects.gain.value).toBe(.6);
    audio.setLevels({ ...levels, music: 0 });
    expect(music.gain.value).toBe(0);
    expect(effects.gain.value).toBe(.6);
  } finally {
    audio.dispose(); vi.unstubAllGlobals();
  }
});
