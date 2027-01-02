import { describe, expect, it } from "vitest";
import { freshSave, THEMES } from "../../src/scripture/store";
import { NOTES } from "../../src/scripture/ui/notes";
import { contrast, ownTheme, PALETTES, themeOf } from "../../src/scripture/ui/themes";
import { inUnit, percentText, setUnits, speedText, unitName } from "../../src/scripture/ui/units";

describe("themes", () => {
  it.each(Object.entries(PALETTES))("%s is easy to read", (_, theme) => {
    for (const ground of [theme.ground, theme.surface]) {
      expect(contrast(theme.ink, ground)).toBeGreaterThan(10);
      for (const text of [theme.ink2, theme.later, theme.typed, theme.wrong, theme.accent]) expect(contrast(text, ground)).toBeGreaterThan(4.4);
    }
    expect(contrast(theme.onAccent, theme.accent)).toBeGreaterThan(4.5);
    // The word in hand stands out from the words to come.
    expect(contrast(theme.ink, theme.later)).toBeGreaterThan(2);
  });
  it("has a theme for every choice", () => {
    const { colors } = freshSave().options;
    for (const theme of THEMES) expect(themeOf({ theme, colors }, true).ground).toMatch(/^#[0-9a-f]{6}$/);
    expect(themeOf({ theme: "system", colors }, true).tone).toBe("night");
    expect(themeOf({ theme: "system", colors }, false).tone).toBe("day");
  });
  it("fills in the shades of the player's own colours", () => {
    const own = { ...freshSave().options.colors, ground: "#ffffff", ink: "#000000", accent: "#ffff00" };
    expect(ownTheme(own)).toMatchObject({ tone: "day", surface: "#f2f2f2", ink2: "#404040", onAccent: "#101218" });
  });
  it("notes are one short sentence", () => {
    for (const label of ["Word speed", "Number size", "End on the last word", "Lowest word speed", "Clear a wrong word", "Opposite Shift", "Rows", "Row change", "Away reminder"]) expect(NOTES[label]).toBeTruthy();
    for (const note of Object.values(NOTES)) { expect(note.length).toBeLessThan(75); expect(note).toMatch(/\.$/); }
  });
});

it.each([
  ["wpm", 60, "60", "60.00"],
  ["cpm", 300, "300", "300.00"],
  ["wps", 1, "1.0", "1.00"],
  ["cps", 5, "5.0", "5.00"],
  ["wph", 3600, "3600", "3600"],
] as const)("shows speed in %s without changing accuracy precision", (unit, rate, short, precise) => {
  try {
    setUnits({ unit, decimals: false });
    expect(unitName()).toBe(unit.toUpperCase());
    expect(inUnit(60)).toBe(rate);
    expect(speedText(60)).toBe(short);
    expect(percentText(97.25)).toBe("97%");
    setUnits({ unit, decimals: true });
    expect(speedText(60)).toBe(precise);
    expect(percentText(97.25)).toBe("97.25%");
  } finally {
    setUnits(freshSave().options);
  }
});
