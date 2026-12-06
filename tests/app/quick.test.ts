import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultValue, migrate } from "../../src/app/storage";
import { quickPatch, settingsRows, KEYBOARD_CHOICES } from "../../src/app/quick";
import { RecordedCardAudio, busLevel } from "../../src/audio/hooks";
import { AUDIO } from "../../src/content/rules";
import { routeQuickKey } from "../../src/kit/ui/quick-settings/logic";
import { MENU_ITEMS, MenuModel } from "../../src/ui/menu";

afterEach(() => vi.unstubAllGlobals());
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
    const quality = settingsRows().find(row => row.id === "quality");
    expect(quality?.kind === "choice" && quality.options.map(row => row.value)).toEqual(["low", "medium", "high"]);
    const onQuick = vi.fn(); const menu = new MenuModel({ onQuick });
    for (const panel of ["settings", "sound"] as const) {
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
