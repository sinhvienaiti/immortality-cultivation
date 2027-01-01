import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { createMenu, MENU_ITEMS } from "../../src/ui/menu";
import { createQuickSettings, quickPatch } from "../../src/app/quick";
import { CALM, LIVELY, defaultValue, WORD_STYLES, type SettingsV1 } from "../../src/app/storage";
import { bindingsFor } from "../../src/app/input-router";
import { LivingWord } from "../../src/ui/living-text";
import { REMAPPABLE } from "../../src/ui/settings/model";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
function setup(context: "play"|"title"="play") {
  const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual:true, url:"http://localhost/" });
  const win = dom.window;
  for (const name of ["window","document","Event","CustomEvent","HTMLElement","Node","getComputedStyle"]) vi.stubGlobal(name,win[name]);
  win.HTMLCanvasElement.prototype.getContext = () => null;
  const scroll = vi.fn();
  win.Element.prototype.scrollIntoView = scroll;
  const host = document.body;
  let settings: SettingsV1 = {...defaultValue("settings"), motion:"reduce",preset:"balanced"};
  const onContinue=vi.fn(),onResume=vi.fn(),onPace=vi.fn(),onPreview=vi.fn();
  const onDifficulty=vi.fn((preset:SettingsV1["preset"])=>{ settings={...settings,preset}; });
  const onChange=vi.fn((id:string,value:string|boolean|number)=>{ settings={...settings,...quickPatch(id,value)}; });
  const menu=createMenu(host,{onContinue,onQuick:()=>quick.openFromPause(),settings:()=>settings});
  const quick=createQuickSettings({host,context,onChange,onResume,onPreview,onPace,onDifficulty,
    readSettings:()=>settings,onKeys:keymap=>{ settings={...settings,keymap}; },
    getValues:()=>({keyboard:settings.keySounds?"cultivation":"off",master:settings.master,muted:settings.muted}),
    onBack:()=>menu.open(1),onPause:()=>menu.close()});
  const get=(selector:string)=>host.querySelector<HTMLElement>(selector)!;
  const press=(...codes:string[])=>{
    for(const code of codes) {
      const key=code==="ShiftTab"?"Tab":code;
      const event=new win.KeyboardEvent("keydown",{key,code:key,shiftKey:code==="ShiftTab",bubbles:true,cancelable:true});
      document.activeElement!.dispatchEvent(event);
      if (!event.defaultPrevented && menu.isOpen) {
        const action=bindingsFor(settings.keymap).get(key);
        if(action) menu.handleAction(action);
      }
    }
  };
  const dispose=()=>{quick.destroy();menu.dispose();win.close();};
  return {menu,quick,press,get,dispose,scroll,onPreview,onContinue,onResume,onPace,onDifficulty,onChange,read:()=>settings};
}
it.each(["play","title"] as const)("owns each setting exactly once in %s",context=>{
  const t=setup(context);
  try {
    t.menu.open();
    expect(MENU_ITEMS.map(m=>m.id)).toEqual(["continue","settings","knowhow","restart","retreat"]);
    expect(t.get(".ic-menu").querySelector("[data-setting]")).toBeNull();
    t.press("ArrowDown","ArrowDown","Enter");
    expect(t.get(".ic-help").querySelectorAll("button,input,[data-setting]")).toHaveLength(0);
    t.press("Escape","ArrowUp","Enter");
    const tabs = t.get(".ic-rail");
    expect([...tabs.querySelectorAll("[role=tab]")].map(b => b.textContent))
      .toEqual(["General","Keyboard","Display","Audio","Controls","Accessibility"]);
    expect(t.get("#ic-tab-typing").getAttribute("aria-label")).toBe("Typing");
    expect(tabs.querySelector("img")).toBeNull();
    expect(tabs.hasAttribute("data-label")).toBe(false);
    const expected={
      general:["preset","learnMeaning"],typing:["wordStyle","letterEffect","wordElement","livingText","letterTattoo","typingFx","pace"],
      display:["skin","quality","hud","damageNumbers"],audio:["master","muted","music","effects","keyboard","keyboardVolume","voice","pronunciation","ui"],
      controls:["keymap"],accessibility:["textScale","highContrastWords","keyHints","motion"],
    };
    for(const [tab,ids] of Object.entries(expected)) {
      t.get("#ic-tab-"+tab).click();
      const panel=t.get(".kit-qs__panel");
      const rail=t.get(".cg-tabs");
      const current=rail.querySelector(".cg-tab[aria-selected=true]");
      expect(current?.id).toBe("ic-tab-"+tab);
      expect(rail.style.getPropertyValue("--cg-index")).toBe(String([...rail.children].indexOf(current!)));
      expect(panel.querySelector(".kit-qs__close.cg-close")).toBeTruthy();
      expect([...panel.querySelectorAll<HTMLElement>("[data-setting]")].map(e=>e.dataset.setting)).toEqual(ids);
      expect(panel.querySelectorAll("[data-tier=primary]")).toHaveLength(1);
      expect(panel.querySelectorAll(".ic-legend")).toHaveLength(1);
      for (const label of panel.querySelectorAll(".ic-setting > span:first-of-type,.ic-tab > span"))
        expect(label.textContent!.length).toBeLessThanOrEqual(label.parentElement?.dataset.setting === "highContrastWords" ? 24 : 18);
      expect(panel.textContent).not.toMatch(/Resume|Quit to/);
      if(tab==="typing") expect(t.get("[data-setting=pace]").getAttribute("aria-disabled")).toBeNull();
      if(tab==="controls") expect(panel.querySelectorAll(".ic-bindings button")).toHaveLength(REMAPPABLE.length+1);
    }
  } finally {t.dispose();}
});
it("toggles word pronunciation without muting callouts, previewing or moving Voice", () => {
  const t = setup();
  try {
    t.quick.open("sound");
    const control = t.get("[data-setting=pronunciation]");
    const toggle = () => control.click();
    expect(t.read().pronunciation).toBe(true);
    toggle();
    expect(t.read()).toMatchObject({ pronunciation: false, voice: 100, muted: false });
    expect(document.activeElement).toBe(control);
    expect(control.getAttribute("aria-checked")).toBe("false");
    toggle();
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(t.read().pronunciation).toBe(true);
    expect(t.onPreview).not.toHaveBeenCalled();
  } finally { t.dispose(); }
});

it("keeps Back usable without key hints and returns to Controls by click, Enter or Esc", () => {
  const t = setup();
  try {
    document.documentElement.dataset.keyHints = "off";
    t.menu.open(2);
    const opener = document.activeElement;
    expect(opener?.textContent).toBe("Controls");
    for (const exit of ["click", "Enter", "Escape"]) {
      t.press("Enter");
      const back = t.get("button.ic-help-back");
      expect(document.activeElement).toBe(back);
      expect(back.textContent).toBe("Back");
      expect(back.closest(".ic-legend,.ic-key-hint,[hidden],:disabled")).toBeNull();
      if (exit === "click") back.click();
      else t.press(exit);
      expect(t.menu.isOpen).toBe(true);
      expect(document.activeElement).toBe(opener);
    }
  } finally { t.dispose(); }
});

it("walks Pause, help, six tabs and nested levels by keyboard, then returns without a countdown",()=>{
  const t=setup();
  try {
    t.menu.open();
    for (const item of MENU_ITEMS) { expect(document.activeElement?.textContent).toBe(item.label); t.press("ArrowDown"); }
    t.press("ArrowDown","ArrowDown","Enter","Escape","ArrowUp","Enter");
    t.press("ShiftTab"); expect(document.activeElement?.textContent).toBe("Close");
    t.press("Tab","Enter","ArrowDown","ArrowRight"); expect(t.read().learnMeaning).toBe(true);
    t.press("ArrowLeft","Enter"); expect(t.read().learnMeaning).toBe(true);
    t.press("Tab","Tab","Tab","Enter","Enter");
    expect(document.querySelectorAll("[data-choice]")).toHaveLength(WORD_STYLES.length);
    expect(document.querySelectorAll(".ic-word-preview")).toHaveLength(1);
    t.press("ArrowDown","Escape"); expect(t.read().wordStyle).toBe("classic");
    t.press("Enter","ArrowDown","Enter"); expect(t.read().wordStyle).toBe("carved-jade");
    const go=(n:number)=>{ for(let i=0;i<30 && !document.activeElement?.matches(".ic-tab");i++) t.press("ShiftTab"); t.press(...Array(5-n).fill("ShiftTab"),"Enter"); };
    go(2); expect(t.get("[data-setting=quality]").textContent).toContain("Auto");
    t.press("Enter"); expect(document.querySelector("[data-choice][aria-pressed=true]")).toBeNull();
    t.press("Escape","ArrowRight"); expect(t.read().quality).toBe("low");
    go(3); t.press("ArrowLeft"); expect(t.read().master).toBe(90);
    go(4); t.press("Enter","Escape"); expect(t.read().keymap).toEqual({});
    t.press("Enter","ArrowDown"); expect(t.read().keymap).toMatchObject({ultimate:"ArrowDown","arrow-down":"Space"});
    go(5); t.press("ArrowRight"); expect(t.read().textScale).toBe(115);
    expect(t.scroll).toHaveBeenCalledWith({block:"nearest"});
    t.press("Escape"); expect(t.quick.blocking).toBe(false); expect(t.menu.model.cursor).toBe(1);
    expect(t.onResume).not.toHaveBeenCalled();
    t.press("Escape"); expect(t.onContinue).toHaveBeenCalledOnce();
  } finally {t.dispose();}
});
it("hands F1, F2, Close and Esc straight back to the game countdown",()=>{
  vi.useFakeTimers();
  const t=setup();
  try {
    t.press("F1","Escape"); expect(t.quick.blocking).toBe(false);
    expect(t.get(".kit-qs__count").hidden).toBe(true); expect(t.onResume).toHaveBeenCalledOnce();
    t.press("F2"); expect(t.get("[aria-selected=true]").id).toBe("ic-tab-audio");
    t.press("F2"); expect(t.quick.panel).toBeNull();
    t.press("F1","F1"); expect(t.quick.panel).toBeNull();
    vi.advanceTimersByTime(3100);
    t.menu.open(1); t.press("Enter","Enter");
    t.get(".kit-qs__close").click();
    expect(t.menu.isOpen).toBe(false); expect(t.quick.blocking).toBe(false);
    expect(t.onResume).toHaveBeenCalledTimes(4);
  } finally {t.dispose();}
});
it("defers run difficulty, closes without countdown for a new preset or pace and applies title changes directly",()=>{
  for(const context of ["play","title"] as const){
    const t=setup(context);
    try {
      t.press("F1","Enter","ArrowRight");
      if(context==="title"){expect(t.onDifficulty).toHaveBeenCalledWith("challenge");continue;}
      t.press("Enter","Enter"); expect(t.onDifficulty).not.toHaveBeenCalled();
      t.press("Enter","ArrowDown"); expect(t.get(".ic-preview").textContent).toContain("Rest 15 s");
      expect(t.onDifficulty).not.toHaveBeenCalled();
      t.press("Enter"); expect(t.onDifficulty).toHaveBeenCalledWith("challenge"); expect(t.quick.blocking).toBe(false);
      t.press("F1","ArrowDown","Enter","ArrowUp","Enter");
      expect(t.onPace).toHaveBeenCalledOnce(); expect(t.quick.blocking).toBe(false);
    } finally { t.dispose(); }
  }
});
it.each(["master","music","effects","keyboardVolume","voice","ui"])("steps and clamps %s with a throttled sample",id=>{
  const t=setup();
  try {
    t.press("F2"); t.get("[data-setting="+id+"] input").focus();
    t.press("ArrowLeft"); expect(t.onChange).toHaveBeenLastCalledWith(id,90);
    t.press(...Array(11).fill("ArrowLeft"));expect(t.read()[id as keyof SettingsV1]).toBe(0);
    t.press(...Array(12).fill("ArrowRight"));expect(t.read()[id as keyof SettingsV1]).toBe(100);
    expect(t.onPreview).toHaveBeenCalledWith(id==="keyboardVolume"?"keyboard":id);
    expect(t.onPreview.mock.calls.length).toBeLessThan(24);
  } finally {t.dispose();}
});
it("retains the last tab, previews without committing, and keeps Esc reserved",()=>{
  const t=setup();
  try {
    t.press("F1","ArrowDown","Enter","Enter","ArrowDown");
    expect(t.get(".ic-word-preview").dataset.wordStyle).toBe("carved-jade");
    t.press("Escape");
    expect(t.get(".ic-word-preview").dataset.wordStyle).toBe("classic");
    t.press("Escape","F1");
    expect(t.get("[aria-selected=true]").id).toBe("ic-tab-typing");
    t.press("ArrowDown","ArrowDown","ArrowDown","Enter","ArrowDown","ArrowDown","Enter");
    expect(t.get(".ic-settings .ic-menu__hint[role=status]").textContent).toBe("Escape cannot be changed");
    t.press("ArrowUp","Enter","KeyA");
    expect(t.read().keymap).toEqual({});
    expect(t.get(".ic-settings .ic-legend").textContent).toContain("Press a key");
    t.press("Escape","Escape");
    expect(t.quick.panel).toBeNull();
  } finally {t.dispose();}
});

it("changes accessibility with the keyboard and leaves the remap instructions available",()=>{
  const t=setup("title");
  try {
    t.press("F1","ArrowUp","Enter");
    expect(document.activeElement?.getAttribute("data-setting")).toBe("textScale");
    t.press("ArrowLeft");
    expect(t.read().textScale).toBe(90);
    t.press("ArrowDown","Enter");
    expect(t.read().highContrastWords).toBe(true);
    expect(document.activeElement?.getAttribute("aria-checked")).toBe("true");
    t.press("ArrowDown","ArrowRight");
    expect(t.read().keyHints).toBe(false);
    expect(document.activeElement?.getAttribute("aria-checked")).toBe("false");
    expect([...document.querySelectorAll(".ic-preview .ic-rank")].map(e=>e.getAttribute("data-rank"))).toEqual(["1","2","3","4","5"]);
    t.press("ArrowDown","ArrowRight");
    expect(t.read().motion).toBe("system");
    t.press("Escape");
    expect(t.quick.blocking).toBe(false);
    t.press("F1","ArrowUp","Enter","Enter");
    expect(t.get(".ic-settings .ic-legend").dataset.mode).toBe("bind");
  } finally { t.dispose(); }
});

it("groups living text, previews the focused style and saves Ripple water separately", () => {
  const t = setup();
  const sample = vi.spyOn(LivingWord.prototype, "sample");
  let tick: FrameRequestCallback | undefined;
  window.requestAnimationFrame = cb => { tick = cb; return 1; };
  try {
    t.press("F1");
    t.get("#ic-tab-typing").click();
    t.get("[data-setting=livingText]").click();
    const list = t.get(".ic-content");
    expect([...list.querySelectorAll("h3")].map(h => h.textContent)).toEqual(["Living text", "Calm", "Lively"]);
    expect([...list.querySelectorAll<HTMLElement>("[data-choice]")].map(b => b.dataset.choice)).toEqual([...CALM, ...LIVELY]);
    for (const kind of LIVELY) {
      t.get("[data-choice=" + kind + "]").focus();
      tick!(performance.now());
      expect(sample.mock.calls.at(-1)?.[0].kind).toBe(kind);
      expect(t.get(".ic-word-preview").textContent).toBe("spirit");
      expect(t.read().livingText).toBe("breath");
    }
    t.get("[data-choice=water]").click();
    expect(t.read().livingText).toBe("water");
    expect(t.get("[data-setting=livingText] strong").textContent).toBe("Ripple water");
  } finally { sample.mockRestore(); t.dispose(); }
});
