import { expect, it } from "vitest";
import { liveWords } from "../../src/sim/words";
import { arena, keyboard } from "../typing/carry-fixture";

it("reads case and layout by key, preserves two fresh strokes within 5 ms and ignores repeats before intercept", () => {
  const w = arena();
  const seen: string[] = [];
  const k = keyboard(w, { keymap: { backspace: "Semicolon" },
    intercept(e) { seen.push(e.key); return false; } });
  k.press("A", 5, { code: "KeyQ" }); // AZERTY
  k.press("m", 6.1, { code: "Semicolon" });
  k.press("m", 6.2, { code: "Semicolon", repeat: true });
  k.press("s", 6.3, { code: "Semicolon" }); // Dvorak
  k.press("s", 6.31, { code: "Semicolon" });
  k.press("j", 6.32, { code: "KeyC", ctrlKey: true });
  k.press("q", 6.33, { code: "KeyA", metaKey: true });
  k.press("x", 6.34, { altKey: true });
  expect(k.commands.map(c => c.type === "key" && [c.letter, c.ms])).toEqual([[0, 5], [12, 6.1], [18, 6.3], [18, 6.31]]);
  expect(seen.filter(c => c === "m")).toHaveLength(1);
});

it("skips a composition even when an intermediate key lacks isComposing; neither commit nor replacement scores", () => {
  const w = arena();
  let ime = 0, wake = 0;
  const k = keyboard(w, { onImeSign: () => ime++, intercept: () => { wake++; return false; } });
  k.press("Process", 0); k.press("Enter", 1, { keyCode: 229 }); k.press("Escape", 2, { isComposing: true });
  k.fire("compositionstart"); k.press("a", 3); k.press("Backspace", 4);
  k.fire("compositionend", { data: "ậ" }); k.fire("input", { data: "ậ" });
  k.press("đ", 5); k.press("a\u0302\u0323", 6);
  expect([ime, wake, w.stats.keys]).toEqual([7, 0, 0]);
  expect(k.commands).toEqual([]);
  k.press("E", 7); expect(w.stats.keys).toBe(1);
});

it.each(["blur", "visibilitychange"])("%s releases arrows and stale composition without discarding the lock", event => {
  const w = arena(), a = liveWords(w, 0)[0]!, k = keyboard(w);
  k.press(a.text[0]!, 0); k.press("ArrowLeft", 1);
  k.fire("compositionstart");
  k.fire(event, { target: { visibilityState: "hidden" } });
  k.fire("visibilitychange", { target: { visibilityState: "visible" } });
  k.press("ArrowLeft", 8, { repeat: true });
  k.press(a.text[1]!, 9000);
  expect(k.masks).toEqual([4, 0]);
  expect(a.typed).toBe(2);
  k.router.dispose(); k.press("x", 9100);
  expect(w.stats.keys).toBe(2);
});

it("releases a held arrow after focus moved to a control that owns keyup", () => {
  const w = arena();
  let owns = true;
  const k = keyboard(w, { ownsKey: () => owns });
  k.press("ArrowRight", 1); owns = false;
  k.fire("keyup", { code: "ArrowRight" });
  k.press("a", 2);
  expect(k.masks).toEqual([8, 0]);
  expect(k.commands).toEqual([]);
});

it("preserves explicit Backspace and arrow navigation repeat but not held letters or Enter", () => {
  const actions: string[] = [];
  const k = keyboard(arena(), { panel: () => ({ isOpen: true, handleLetter: () => { throw Error("repeat"); },
    handleAction(a) { actions.push(a); return true; } }) });
  for (const c of ["a", "Enter", "Backspace", "ArrowRight"]) k.press(c, 3, { repeat: true });
  expect(actions).toEqual(["backspace", "arrow-right"]);
});
