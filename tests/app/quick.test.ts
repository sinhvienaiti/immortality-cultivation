import { rows, cycle } from "../../src/ui/settings/rows";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { interfaceSettings } from "../../src/app/interface-settings";
import { defaultValue, migrate, storageKey, type KeyStore } from "../../src/app/storage";
import { loadSettings, saveSettings } from "../../src/app/save";
import { startApp, optionsFromUrl } from "../../src/app/app";
import { createQuickSettings, quickIcons, quickPatch, settingsRows, KEYBOARD_CHOICES } from "../../src/app/quick";
import { RecordedCardAudio, busLevel } from "../../src/audio/hooks";
import { AUDIO } from "../../src/content/rules";
import { routeQuickKey } from "../../src/kit/ui/quick-settings/logic";
import { MENU_ITEMS, MenuModel } from "../../src/ui/menu";

import { TestDocument } from "../ui/word-fx-dom";
import { safeLocalStorage } from "../../src/kit/platform/safe-storage";

const bootProbe = vi.hoisted(() => ({ quality: "", stop: new Error("renderer startup inspected") }));
// Stop after the real app resolves saved/URL/GPU quality, before unrelated match setup.
vi.mock("../../src/view/renderer", async original => ({
  ...await original<typeof import("../../src/view/renderer")>(),
  createRenderer: (_host: unknown, quality: string) => {
    bootProbe.quality = quality;
    return {
      get quality() { return bootProbe.quality; },
      setQuality(value: string) { bootProbe.quality = value; },
      info: () => ({ gpu: "Apple M4" }),
      setViewInsets() { throw bootProbe.stop; },
    };
  },
}));
vi.mock("../../src/ui/skin", async original => ({
  ...await original<typeof import("../../src/ui/skin")>(),
  applySkin() {}, watchMotion: () => ({ reduced: false, dispose() {} }),
}));
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
describe("xn11 typing effects", () => {
  it("defaults old and unknown word elements to Random without resetting the profile", () => {
    expect(defaultValue("settings").wordElement).toBe("random");
    for (const wordElement of [undefined, null, "jade", "constructor", "Fire", 1]) {
      expect(migrate("settings", JSON.stringify({ v:1, wordElement, textScale:150 })))
        .toMatchObject({ wordElement:"random", textScale:150 });
    }
  });
  it("mounts only the game shell and groups typing choices together",()=>{
    expect(settingsRows(()=>{}).map(r=>r.id)).toEqual(["shell"]);
    expect(rows.typing.map(r=>r.label)).toEqual(["Word style","Letter effect","Word element","Living text","Letter tattoo","Effect strength","Typing speed"]);
  });
  it.each(["wordStyle", "letterEffect", "wordElement", "livingText", "letterTattoo", "typingFx", "textScale"] as const)(
    "round trips every %s choice through saved settings and rejects invalid values", id => {
      const choices = Object.values(rows).flat().find(r=>r.id===id)!.choices!;
      expect(Object.keys(choices).length).toBeGreaterThan(0);
      if(id==="textScale") expect(Object.values(choices)).toEqual(["90%","100%","115%","125%","130%","150%"]);
      for(const value of Object.keys(choices)){
        const patch = quickPatch(id, value);
        expect(patch).toEqual({ [id]: id === "textScale" ? Number(value) : value });
        const saved = migrate("settings", JSON.stringify({ ...defaultValue("settings"), ...patch }))!;
        expect(String(saved[id])).toBe(value);
      }
      for (const invalid of ["unknown", "constructor", "125%", "0125", 125, false]) {
        expect(quickPatch(id, invalid)).toEqual({});
      }
    },
  );
});

describe("xa98 quick settings", () => {
  it("migrates old saves and persists silence, learning and quality", () => {
    const old = migrate("settings", JSON.stringify({ v: 1, keySounds: false }))!;
    expect(old.master).toBe(100); expect(old.keySounds).toBe(false);
    const saved = migrate("settings", JSON.stringify({ ...old, ...quickPatch("master", 0), ...quickPatch("quality", "low"), ...quickPatch("learnMeaning", true) }))!;
    expect(saved.quality).toBe("low"); expect(saved.learnMeaning).toBe(true);
    for (const bus of AUDIO.buses) expect(busLevel(saved, bus)).toBe(0);
    expect(migrate("settings", '{"v":1,"music":-8,"voice":130,"master":"bad"}')).toMatchObject({ music: 0, voice: 100, master: 100 });
  });
  it("updates existing dry and wet gains and preserves realm ducking", () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("no media in this test"); }));
    const gain = () => {
      const param = { value: 1, cancelScheduledValues: vi.fn(), setTargetAtTime: (value: number) => { param.value = value; } };
      return { gain: param, connect: vi.fn(), disconnect: vi.fn() };
    };
    const context = { currentTime: 0, state: "running", destination: {}, createGain: gain, close: vi.fn(async () => {}) };
    const audio = new RecordedCardAudio(() => context as unknown as AudioContext);
    audio.preload();
    // Build each real bus, as playback does, without downloading recordings.
    const internal = audio as unknown as { bus(id: string): ReturnType<typeof gain>; wetBuses: Map<string, ReturnType<typeof gain>> };
    const buses = AUDIO.buses.map(id => internal.bus(id));
    const wet = gain(); internal.wetBuses.set("world", wet);
    const settings = defaultValue("settings");
    audio.setLevels({ ...settings, master: 50, effects: 40, keyboardVolume: 60 });
    expect(internal.bus("typing").gain.value).toBe(.3);
    audio.setRealmOpen(true); expect(internal.bus("world").gain.value).toBe(.1); expect(wet.gain.value).toBe(.1);
    audio.setLevels({ ...settings, master: 0 });
    expect(buses.every(bus => bus.gain.value === 0)).toBe(true); expect(wet.gain.value).toBe(0);
    audio.setRealmOpen(false); expect(buses.every(bus => bus.gain.value === 0)).toBe(true);
    audio.setLevels({ ...settings, muted: true }); expect(buses.every(bus => bus.gain.value === 0)).toBe(true);
    audio.dispose();
  });
  it("offers only implemented quality and keyboard choices, and menu entry points", () => {
    expect(KEYBOARD_CHOICES.map(row => row.value)).toEqual(["off", "cultivation"]);
    expect(Object.keys(rows.display[1]!.choices!)).toEqual(["low","medium","high","ultra"]);
    const onQuick = vi.fn(); const menu = new MenuModel({ onQuick });
    for (const panel of ["settings"] as const) {
      menu.open(); menu.cursor = MENU_ITEMS.findIndex(row => row.id === panel); menu.handleAction("enter", 0);
      expect(onQuick).toHaveBeenLastCalledWith(panel); expect(menu.isOpen).toBe(false);
    }
  });
  it("uses F1/F2/Esc and swallows typing while open or counting down", () => {
    const state = { panel: null, blocking: false };
    expect(routeQuickKey(state, { type: "keydown", inside: false, key: "F1" }).command).toEqual({ toggle: "settings" });
    expect(routeQuickKey(state, { type: "keydown", inside: false, key: "F2" }).command).toEqual({ toggle: "sound" });
    expect(routeQuickKey(state, { type: "keydown", inside: false, key: "s" }).command).toBeNull();
    expect(routeQuickKey({ panel: "sound", blocking: true }, { type: "keydown", inside: false, key: "Escape" }).command).toBe("close");
    for (const panel of [null, "settings"] as const) expect(routeQuickKey({ panel, blocking: true }, { type: "keydown", inside: false, key: "a" }).swallow).toBe(true);
  });
});


it("persists Ultra chosen in Display, wraps to Low and keeps URL precedence", () => {
  const data = new Map<string, string>();
  const store: KeyStore = { getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); return true; } };
  let settings = { ...defaultValue("settings"), quality: "high" as const } as ReturnType<typeof loadSettings>;
  settings={...settings,...quickPatch("quality",cycle(rows.display[1]!,settings.quality!,1))};
  saveSettings(settings,store);
  expect(loadSettings(store).quality).toBe("ultra");
  expect(cycle(rows.display[1]!, "ultra", 1)).toBe("low");
  expect(quickPatch("quality", "unknown")).toEqual({});
  expect(optionsFromUrl("", false).quality).toBeUndefined();
  expect(optionsFromUrl("?q=high", false).quality).toBe("high");
});


it.each([
  ["", "low", "low"], ["?q=high", "low", "high"], ["?q=ultra", "low", "ultra"],
  ["", "low", "low"], ["", "ultra", "ultra"],
  ["", null, "high"], ["?macHigh=0", null, "medium"],
] as const)("boots on M4 with URL %s and save %s", (search, quality, expected) => {
  const data = new Map<string, string>();
  const store: KeyStore = { getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); return true; } };
  saveSettings({ ...defaultValue("settings"), quality }, store);
  vi.spyOn(safeLocalStorage, "getItem").mockImplementation(store.getItem);
  const doc = new TestDocument();
  Object.assign(doc.defaultView, { location: { search } });
  for (const id of ["ic-canvas", "ic-overlay", "ic-quyet"]) {
    const node = doc.createElement("div"); node.id = id; doc.head.append(node);
  }
  expect(() => startApp(doc as unknown as Document)).toThrow(bootProbe.stop);
  expect(bootProbe.quality).toBe(expected);
});

/** xa136: xm73 direction A on the Settings/Sound corner buttons (real DOM: jsdom). */
describe("xa136 corner icons", () => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  it("names exactly the three corner icons, each a WebP in public/", () => {
    const icons = quickIcons();
    expect(Object.keys(icons).sort()).toEqual(["hud-settings", "hud-sound", "hud-sound-muted"]);
    for (const url of Object.values(icons)) {
      expect(url).toMatch(/\.webp$/);
      expect(existsSync(new URL("../../public/" + url!.replace(/^\//, ""), import.meta.url))).toBe(true);
    }
  });
  it("shows the gear and speaker as icon buttons and swaps to the muted speaker", () => {
    const dom = new JSDOM("<!doctype html><html><body><main></main></body></html>", { url: "http://localhost/" });
    const host = dom.window.document.querySelector("main") as HTMLElement;
    // The kit reads a few browser globals; point them at this jsdom window (unstubbed after each test).
    vi.stubGlobal("document", dom.window.document); vi.stubGlobal("window", dom.window);
    vi.stubGlobal("Event", dom.window.Event); vi.stubGlobal("CustomEvent", dom.window.CustomEvent);
    let muted = false;
    const quick = createQuickSettings({ host, getValues: () => ({ muted, master: 100 }), onChange: () => {} });
    try {
      const corners = [...host.querySelectorAll<HTMLButtonElement>(".kit-qs__corner")];
      expect(corners).toHaveLength(2);
      expect(corners.every(c => c.classList.contains("has-icon"))).toBe(true);
      expect(corners.map(c => c.getAttribute("aria-label"))).toEqual(["Settings", "Sound"]);
      const src = () => corners[1]!.querySelector("img")!.getAttribute("src");
      expect(corners[0]!.querySelector("img")!.getAttribute("src")).toMatch(/hud-settings\.webp$/);
      expect(src()).toMatch(/hud-sound\.webp$/);
      muted = true; quick.refresh();
      expect(src()).toMatch(/hud-sound-muted\.webp$/);
      muted = false; quick.refresh();
      expect(src()).toMatch(/hud-sound\.webp$/);
    } finally { quick.destroy(); dom.window.close(); }
  });
});

describe("UI-06", () => {
  it.each([undefined, "other", "lacquer", "moon", "scroll"])("migrates and reloads %s in v1", theme => {
    const settings = migrate("settings", JSON.stringify({ v: 1, theme, textScale:150, master:42 }))!;
    expect(settings).toMatchObject({ v: 1, skin:"path", textScale:150, master:42 });
    expect(settings).not.toHaveProperty("theme");
    const data = new Map<string,string>();
    const store: KeyStore = { getItem: key => data.get(key) ?? null, setItem(key, value) { data.set(key, value); return true; } };
    saveSettings(settings, store);
    expect(loadSettings(store).skin).toBe("path");
    saveSettings({...settings,skin:"blossom"},store);
    expect(loadSettings(store)).toMatchObject({skin:"blossom",master:42});
  });

  it("follows the path when safe storage refuses reads", () => {
    vi.spyOn(safeLocalStorage, "getItem").mockReturnValue(null);
    expect(loadSettings().skin).toBe("path");
  });

  it.each(["title","play"] as const)("saves a fixed element in %s outside Classic", context => {
    const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
    const { window } = new JSDOM("<main></main>", { url:"http://localhost/" });
    const host = window.document.querySelector("main") as HTMLElement;
    for (const name of ["window","document","Event","CustomEvent","HTMLElement","Node","getComputedStyle","localStorage"])
      vi.stubGlobal(name,window[name]);
    const quick = createQuickSettings({ host, context, souls: () => false,
      getValues: () => ({ wordElement:loadSettings().wordElement }),
      onChange: (id, value) => saveSettings({ ...loadSettings(), ...quickPatch(id, value) }) });
    try {
      quick.open("settings");
      host.querySelector<HTMLButtonElement>("#ic-tab-typing")!.click();
      host.querySelector<HTMLButtonElement>('[data-setting="wordElement"]')!.click();
      expect(host.querySelector('[aria-pressed="true"][data-choice]')?.textContent).toBe("Random");
      expect(host.querySelector(".ic-preview")?.textContent).not.toContain("Starts next battle.");
      host.querySelector<HTMLButtonElement>('[data-choice="fire"]')!.click();
      expect(loadSettings().wordElement).toBe("fire");
      expect(host.querySelector('[data-setting="wordElement"] strong')?.textContent).toBe("Fire");
    } finally { quick.destroy(); window.close(); }
  });

  it.each(["title","play"] as const)("mounts the %s theme slot", context => {
    const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
    const dom = new JSDOM("<main></main>", { url: "http://localhost/" });
    const host = dom.window.document.querySelector("main") as HTMLElement;
    for (const name of ["window","document","Event","CustomEvent","HTMLElement","Node","getComputedStyle"]) vi.stubGlobal(name,dom.window[name]);
    const onChange = vi.fn();
    const onPace = vi.fn();
    const quick = createQuickSettings({ host, context, onPace, onChange, paceWpm: () => context === "play" ? 45 : undefined, getValues: () => ({skin:"moonlight"}) });
    try {
      quick.open("settings");
      host.querySelector<HTMLButtonElement>("#ic-tab-display")!.click();
      expect(host.querySelectorAll("[data-panel=settings] .kit-qs__btn--primary").length).toBeLessThanOrEqual(1);
      const radios = [...host.querySelectorAll<HTMLInputElement>(".ic-themes input")];
      expect(radios).toHaveLength(11);
      expect(radios[0]!.getAttribute("aria-label")).toBe("Follow my path");
      expect(radios[1]!.checked).toBe(true);
      expect(radios.every(r => r.disabled === (context === "play"))).toBe(true);
      expect(host.textContent?.includes("Change on the home screen")).toBe(context === "play");
      radios[0]!.click();
      if (context === "play") expect(onChange).not.toHaveBeenCalled();
      else expect(onChange).toHaveBeenCalledWith("skin","path");
      host.querySelector<HTMLButtonElement>("#ic-tab-typing")!.click();
      expect(host.querySelector('[data-setting="pace"] strong')?.textContent).toBe(context === "play" ? "45 WPM" : "Not set");
      expect(host.querySelector(".kit-qs__close")?.getAttribute("aria-label")).toBe("Close (Esc)");
      expect(host.querySelector(".kit-qs__close[title]")).toBeNull();
      host.querySelector<HTMLButtonElement>('[data-setting="pace"]')!.click();
      expect(onPace).toHaveBeenCalledOnce();
    } finally { quick.destroy(); dom.window.close(); }
  });
});

it.each(["music", "wordElement"] as const)("xg301 keeps both choices on cold open when %s is last", last => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const disk = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => disk.get(key) ?? null,
    setItem: (key: string, text: string) => disk.set(key, text),
  });
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("no media"); }));
  const a = loadSettings(), b = loadSettings();
  function edit(snapshot: typeof a, id: typeof last) {
    const dom = new JSDOM("<main></main>", { url: "http://localhost/" });
    const patch = quickPatch(id, id === "music" ? 90 : "ice");
    const settings = { ...snapshot, ...patch };
    const ui = interfaceSettings(dom.window.document, () => settings, { reduced: true, set() {}, dispose() {} });
    try { ui.apply(patch); } finally { ui.dispose(); dom.window.close(); }
  }
  if (last === "music") { edit(b, "wordElement"); edit(a, "music"); }
  else { edit(a, "music"); edit(b, "wordElement"); }

  const { window } = new JSDOM("<main></main>", { url: "http://localhost/" });
  for (const name of ["window", "document", "Event", "CustomEvent", "HTMLElement", "Node", "getComputedStyle"])
    vi.stubGlobal(name, window[name]);
  const host = window.document.querySelector("main") as HTMLElement;
  const cold = loadSettings();
  const quick = createQuickSettings({ host, context: "title",
    getValues: () => ({ wordElement: cold.wordElement, music: cold.music }), onChange: vi.fn() });
  try {
    quick.open("settings");
    host.querySelector<HTMLButtonElement>("#ic-tab-typing")!.click();
    const keyboard = host.querySelector('[data-setting="wordElement"] strong')?.textContent;
    host.querySelector<HTMLButtonElement>("#ic-tab-audio")!.click();
    const music = host.querySelector<HTMLInputElement>('[data-setting="music"] input')!.value;
    const saved = JSON.parse(disk.get(storageKey("settings"))!);
    expect({ saved, keyboard, music }).toEqual({ saved: { ...a, wordElement: "ice", music: 90 }, keyboard: "Ice", music: "90" });
  } finally { quick.destroy(); window.close(); }
});
