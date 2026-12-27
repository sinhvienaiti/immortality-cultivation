import { waitForReady } from "../limits";
import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import { showPath } from "../../src/ui/path-screen";
import { createPaths } from "../../src/app/paths";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
function setup() {
  const win: Window & typeof globalThis = new JSDOM("<div></div>").window;
  const host = win.document.querySelector("div")!;
  const press = (key: string, repeat = false) => win.document.activeElement!.dispatchEvent(
    new win.KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true, repeat }));
  return { win, host, press };
}

it("filters fork prefixes, and protects missing review words", () => {
  const { win, host, press } = setup();
  const paths = createPaths({dryRun:true});
  paths.start({runId:"test",seed:1,preset:"balanced",skills:DEFAULT_SKILLS});
  Object.assign(paths.checkpoint!, {phase:"fork",questions:["cold"],awards:[1]});
  const back = vi.fn();
  const screen = showPath(host, paths, back, vi.fn(), vi.fn());
  expect(host.textContent).toContain("Pack unavailable");
  expect(host.querySelector<HTMLButtonElement>("[data-way=safe]")!.disabled).toBe(true);
  for (const k of "rxi") press(k);
  expect(paths.buffer).toBe("ri");
  press("Escape");
  expect(back).toHaveBeenCalledOnce();
  screen.dispose();
  win.close();
});

import { showPaceCard } from "../../src/app/pace-card";
it("cancels a speed pick by Back or Escape without committing a row", async () => {
  const { win, host, press } = setup();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  try {
    for (const byMouse of [true, false]) {
      const result = showPaceCard(host,{remember:false});
      const back = host.querySelector<HTMLButtonElement>(".ic-pace__back");
      expect(back?.textContent).toContain("Back");
      if (byMouse) back!.click();
      else press("Escape");
      expect(host.childElementCount).toBe(0);
      expect(await result).toBeNull();
    }
  } finally { win.close(); vi.unstubAllGlobals(); }
});

import { showGarden } from "../../src/ui/garden-screen";
it("offers retry and back on a failed study load", async () => {
  const { win, host } = setup();
  const back = vi.fn(), retry = vi.fn();
  const screen = showGarden(host, Promise.reject(Error("offline")), back, retry);
  await waitForReady(() => expect(host.textContent).toContain("Words unavailable"));
  const buttons = [...host.querySelectorAll("button")];
  expect(buttons.map(b => b.textContent)).toContain("Try again");
  buttons.find(b => b.textContent === "Try again")!.click();
  expect(retry).toHaveBeenCalledOnce();
  screen.dispose();
  win.close();
});

it("does not report empty or repeating Enter as a Garden miss", async () => {
  const { win, host, press } = setup();
  const submit = vi.fn();
  const session = { prompt: () => ({vi:"lạnh"}), submit };
  const screen = showGarden(host, Promise.resolve(session) as unknown as Parameters<typeof showGarden>[1], vi.fn());
  await Promise.resolve();
  const input = host.querySelector("input")!;
  input.value = "  ";
  input.form!.requestSubmit();
  expect(submit).not.toHaveBeenCalled();
  input.value = "cold";
  expect(press("Enter", true)).toBe(false);
  input.form!.requestSubmit();
  expect(submit).toHaveBeenCalledExactlyOnceWith("cold");
  screen.dispose();
  win.close();
});

import { overlayModel, standInModel } from "../../src/view/skills/blades";
import { releaseBladeMaterials } from "../../src/view/blade-cache";
it("releases renderer listeners while retaining reusable sword models", () => {
  const sword = standInModel();
  const overlay = overlayModel(sword);
  const freed = vi.fn();
  for (const m of [sword, overlay]) m.material.addEventListener("dispose", freed);
  releaseBladeMaterials();
  expect(freed).toHaveBeenCalledTimes(2);
  expect(standInModel()).toBe(sword);
  expect(overlayModel(sword)).toBe(overlay);
  for (const m of [sword, overlay]) m.material.removeEventListener("dispose", freed);
});

it("blanks the answer in an example from the reading pack until Show", () => {
  const { win, host } = setup();
  const paths = createPaths({dryRun:true});
  paths.start({runId:"test",seed:1,preset:"balanced",skills:DEFAULT_SKILLS});
  paths.setSource({records:[{text:"sad",wordId:"sad",group:"new",mastery:0,level:1,recalls:0}],gloss:new Map([["sad",{vi:"buồn",ipa:""}]]),fallback:false,dueCount:0});
  Object.assign(paths.checkpoint!, {phase:"recall",questions:["sad"],awards:[1]});
  const screen = showPath(host, paths, vi.fn(), vi.fn(), vi.fn(), [{id:"example",text:"I feel sad.",targetWords:["sad"]}]);
  expect(host.textContent).toContain("I feel ____.");
  host.querySelector<HTMLButtonElement>("form button:nth-of-type(2)")!.click();
  expect(host.textContent).toContain("I feel sad.");
  expect(host.textContent).toContain("Copy · sad");
  screen.dispose();
  win.close();
});
