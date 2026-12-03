import { describe, expect, it, vi } from "vitest";
import { defaultValue, LETTER_TATTOOS, WORD_STYLES, saveKey, loadKey, migrate } from "../../src/app/storage";
import { letterTattooPlacement, LETTER_TATTOO_NAMES, LETTER_TATTOO_SOURCES, tattooFaceColour, TATTOO_BACKGROUND } from "../../src/ui/letter-tattoo";
import { textContrast } from "../../src/ui/hud-legibility";
import { MenuModel, MENU_ITEMS } from "../../src/ui/menu";
import { createWordFlight } from "../../src/ui/word-flight";
import { wordInkCache, WORD_STYLE_RECIPES } from "../../src/ui/word-style";
import { TestDocument } from "./word-fx-dom";

describe("xa65 per-letter engraving", () => {
  it("round-trips all tattoos with every word style and preserves unrelated settings", () => {
    const values = new Map<string, string>();
    const store = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); return true; } };
    for (const wordStyle of WORD_STYLES) for (const letterTattoo of LETTER_TATTOOS) {
      const value = { ...defaultValue("settings"), wordStyle, letterTattoo, textScale: 125 as const, keySounds: false };
      expect(saveKey("settings", value, 0, store)).toBe(true);
      expect(loadKey("settings", store).value).toEqual(value);
    }
    for (const letterTattoo of [undefined, null, "T-B", "T-D", "T-F", "T-G", "unknown", 1]) {
      expect(migrate("settings", JSON.stringify({ v: 1, wordStyle: "sakura-dawn", letterTattoo }))).toMatchObject({ wordStyle: "sakura-dawn", letterTattoo: "none" });
    }
  });
  it("exposes only the selected motifs and cycles the English Settings row both ways", () => {
    expect(Object.values(LETTER_TATTOO_SOURCES)).toEqual(["T-A", "T-C", "T-E", "T-H", "T-I", "T-J"]);
    let settings = defaultValue("settings");
    const model = new MenuModel({ settings: () => settings, onSettings: patch => { settings = { ...settings, ...patch }; } });
    model.open(); model.cursor = MENU_ITEMS.findIndex(item => item.id === "letterTattoo");
    expect(MENU_ITEMS[model.cursor]?.label).toBe("Letter Tattoo");
    model.handleAction("arrow-left", 0); expect(settings.letterTattoo).toBe("butterfly");
    model.handleAction("arrow-right", 0); expect(model.valueOf("letterTattoo")).toBe("None");
    for (const id of LETTER_TATTOOS.slice(1)) { model.handleAction("enter", 0); expect(model.valueOf("letterTattoo")).toBe(LETTER_TATTOO_NAMES[id]); }
  });
  it("varies by letter and position, stays seeded, and skips fragile strokes", () => {
    for (const thin of ["i", "l", "t", "j", "I", " ", "7"]) expect(letterTattooPlacement(thin, 3)).toBeNull();
    expect(letterTattooPlacement("a", 0)).toEqual(letterTattooPlacement("a", 0));
    expect(letterTattooPlacement("a", 0)).not.toEqual(letterTattooPlacement("a", 1));
    expect(letterTattooPlacement("a", 0)).not.toEqual(letterTattooPlacement("b", 0));
    for (const [index, letter] of [..."blade butterfly snow"].entries()) {
      const p = letterTattooPlacement(letter, index); if (!p) continue;
      expect(p.height).toBeGreaterThanOrEqual(.55); expect(p.height).toBeLessThanOrEqual(.8);
      expect(Math.abs(p.angle)).toBeLessThanOrEqual(8 * Math.PI / 180);
    }
  });
  it("reserves engraving contrast against the actual bar instead of depending on a dark outline", () => {
    for (const recipe of Object.values(WORD_STYLE_RECIPES)) for (const state of ["dorm", "lit", "done"] as const) {
      for (const [, colour] of recipe[state].fill) expect(textContrast(tattooFaceColour(colour), TATTOO_BACKGROUND)).toBeGreaterThanOrEqual(11);
    }
    expect(tattooFaceColour("#ffffff")).toBe("#ffffff");
  });
  it("captures both outgoing states with the original letter index and selected tattoo", () => {
    const doc = new TestDocument(), host = doc.createElement("main"), word = doc.createElement("span"), letter = doc.createElement("span");
    const get = vi.spyOn(wordInkCache, "get").mockReturnValue(null);
    const flight = createWordFlight(host as unknown as HTMLElement, () => "full", () => "fly-up", () => "imperial-gold", undefined, () => "lotus");
    flight.capture({ seat: 0, key: "slot-1", generation: 1, actionId: 1, text: "a", letterIndex: 4, direction: "attack" }, word as unknown as HTMLElement, [letter as unknown as HTMLElement], 0);
    expect(get).toHaveBeenCalledWith("a", "imperial-gold", expect.any(Number), "lit", "lotus", 4);
    expect(get).toHaveBeenCalledWith("a", "imperial-gold", expect.any(Number), "done", "lotus", 4);
    flight.dispose(); get.mockRestore();
  });
});
