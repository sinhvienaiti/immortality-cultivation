import { expect, it } from "vitest";
import { PREVIEW, previewTyped } from "../../src/ui/settings/preview";
import { readFileSync } from "node:fs";

it("lets spirit live for a second, types it at about six keys a second and repeats every three seconds", () => {
  expect(PREVIEW).toMatchObject({ word: "spirit", loopMs: 3000 });
  expect(previewTyped(0)).toBe(0); expect(previewTyped(PREVIEW.waitMs - 1)).toBe(0); expect(previewTyped(PREVIEW.waitMs)).toBe(1);
  const typed = Array.from({ length: PREVIEW.loopMs }, (_, ms) => previewTyped(ms));
  expect(typed.every((n, i) => !i || n - typed[i - 1]! === 0 || n - typed[i - 1]! === 1)).toBe(true);
  expect(typed.indexOf(PREVIEW.word.length)).toBeLessThan(PREVIEW.loopMs - 800);
});

it("shows the live sample for both new rows", () => {
  expect(readFileSync("src/ui/settings/shell.ts", "utf8")).toContain('["wordStyle","letterEffect","livingText","letterTattoo","typingFx"].includes(row.id)');
});
