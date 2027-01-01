import { createRequire } from "node:module";
import { expect, it, onTestFinished, vi } from "vitest";
import { interceptHud, interceptReveal } from "../../src/app/app";
import type { FrameInfo } from "../../src/app/contracts";
import { createInputRouter, type RouterOptions } from "../../src/app/input-router";
import { showPaceCard } from "../../src/app/pace-card";
import { createPaths } from "../../src/app/paths";
import { freshProgress } from "../../src/app/progress";
import { createQuickSettings } from "../../src/app/quick";
import { SKILL_GIFTS } from "../../src/app/reward-catalog";
import { defaultLoadout } from "../../src/app/skill-loadout";
import { defaultValue } from "../../src/app/storage";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { showGarden } from "../../src/ui/garden-screen";
import { createMenu } from "../../src/ui/menu";
import { showModes } from "../../src/ui/mode-screen";
import { paperKey, paperSheet } from "../../src/ui/paper-ink";
import { showPath } from "../../src/ui/path-screen";
import { progressPanels } from "../../src/ui/progress-panels";
import { createResults } from "../../src/ui/results";
import { createReviewCard } from "../../src/ui/review-card";
import { createShopMode } from "../../src/ui/shop-mode";
import { createSkillLoadout } from "../../src/ui/skill-loadout";
import { createSlot4Choice } from "../../src/ui/slot4-choice";
import { makeWorld } from "../sim/combat-fixture";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");


function screen() {
  const win: Window & typeof globalThis = new JSDOM("<main></main>", { url: "https://game.invalid/" }).window;
  const doc = win.document, host = doc.querySelector("main")!;
  for (const name of ["window","document","Event","CustomEvent","Node","HTMLElement","HTMLButtonElement","getComputedStyle"] as const)
    vi.stubGlobal(name, win[name]);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("Image", class { src = ""; });
  win.HTMLCanvasElement.prototype.getContext = vi.fn(() => null);
  win.HTMLDialogElement.prototype.showModal = function () { this.open = true; this.querySelector<HTMLButtonElement>(".pb-action")?.focus(); };
  win.HTMLDialogElement.prototype.close = function () { this.open = false; };
  win.HTMLElement.prototype.scrollIntoView = () => {};
  const active = () => doc.activeElement as HTMLElement;
  const node = (selector: string) => doc.querySelector<HTMLElement>(selector)!;
  function press(key: string, flags: KeyboardEventInit = {}) {
    const code = /^[a-z]$/i.test(key) ? "Key" + key.toUpperCase() : /^\d$/.test(key) ? "Digit" + key : key;
    const event = new win.KeyboardEvent("keydown", { bubbles: true, cancelable: true, code, key, ...flags });
    const target = active();
    // jsdom has no native Enter activation. A cancelled key must never click twice.
    if (target.dispatchEvent(event) && key === "Enter" && target instanceof win.HTMLButtonElement &&
        !event.isComposing && event.keyCode !== 229) target.click();
    return event;
  }
  const command = vi.fn(), local = vi.fn();
  function route(options: Partial<RouterOptions>) {
    const router = createInputRouter(win, { command, local }, { seat: 0, origin: () => ({x:0,z:0}), ...options });
    onTestFinished(() => router.dispose());
  }
  onTestFinished(() => { win.close(); vi.unstubAllGlobals(); });
  return { win, doc, host, active, node, press, route, command, local };
}

const ime = { keyCode: 229 };
const held = { repeat: true };
it("Mode preview, Goals and Realm return to their invoking button, Escape closes one layer", async () => {
  const {host, node, press, active} = screen();
  const back = vi.fn(), play = vi.fn();
  const menu = showModes(host, freshProgress(), "survival", play, back);
  onTestFinished(() => menu.dispose());
  press("ArrowRight");
  expect(active().dataset.id).toBe("king-hunt");
  for (const key of ["V","G","R"]) {
    const button = node('[aria-keyshortcuts="'+key+'"]');
    button.focus();
    press("Enter");
    await Promise.resolve();
    expect(menu.blocked).toBe(true);
    press("Escape");
    press("Escape", held);
    expect(active() === button, key).toBe(true);
    expect(menu.blocked).toBe(false);
  }
  expect(back).not.toHaveBeenCalled();
  press("4"); press("Enter");
  expect(play).toHaveBeenCalledExactlyOnceWith("word-garden");
});

it("held Enter cannot close the preview opened by the first press", () => {
  const {host,node,press} = screen();
  const menu = showModes(host,freshProgress(),"survival",vi.fn(),vi.fn());
  onTestFinished(() => menu.dispose());
  node('[aria-keyshortcuts="V"]').focus();
  press("Enter"); press("Enter",held);
  expect(menu.blocked).toBe(true);
  press("Escape");
  expect(menu.blocked).toBe(false);
});

it("the mode footer keeps focus when returning from speed selection", async () => {
  const {host,node,active,press} = screen();
  let done: Promise<void> | undefined;
  const menu = showModes(host,freshProgress(),"survival",vi.fn(),()=>{
    menu.root.inert = true;
    done = showPaceCard(host,{remember:false}).then(()=>{
      menu.root.inert = false;
      menu.resume();
    });
  });
  onTestFinished(() => menu.dispose());
  const back = node('.mode-keys [aria-keyshortcuts="Escape"]');
  back.focus(); press("Enter");
  expect(active().classList.contains("ic-pace__row")).toBe(true);
  press("Escape");
  await done;
  expect(active() === back).toBe(true);
});

it("Mode selection ignores an IME commit and a held digit from the previous screen", () => {
  const {host, press, active} = screen();
  const play = vi.fn();
  const menu = showModes(host, freshProgress(), "survival", play, vi.fn());
  onTestFinished(() => menu.dispose());
  press("4", held); press("Enter", ime);
  expect.soft(active().dataset.id).toBe("survival");
  expect(play).not.toHaveBeenCalled();
});

it.each([["1",held],["Enter",ime],["Process",{code:"Digit2"}]] as const)("pace ignores %s until a fresh choice", async (key, flags) => {
  const {host, press, active} = screen();
  const pick = showPaceCard(host, { remember:false });
  press(key, flags);
  expect(host.querySelector(".ic-pace") !== null).toBe(true);
  press("ArrowDown"); press("Tab", {shiftKey:true}); press("Tab", {shiftKey:true});
  expect(active().className).toBe("ic-pace__back");
  press("Enter");
  expect(await pick).toBeNull();
});

it("Garden leaves composition, 229 and modified Enter with the input", async () => {
  const {win, host, node, press} = screen();
  const back = vi.fn(), submit = vi.fn();
  const garden = showGarden(host, Promise.resolve({ prompt: () => ({vi:"lạnh"}), submit }) as unknown as Parameters<typeof showGarden>[1], back);
  onTestFinished(() => garden.dispose());
  await Promise.resolve();
  const input = node("input") as HTMLInputElement;
  input.value = "cold";
  input.dispatchEvent(new win.CompositionEvent("compositionstart",{bubbles:true}));
  press("Enter"); press("Escape");
  input.dispatchEvent(new win.CompositionEvent("compositionend",{bubbles:true}));
  press("Enter", ime); press("Escape", ime); press("Enter", {ctrlKey:true}); press("Enter", held);
  expect.soft(back).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
  press("Enter");
  expect(submit).toHaveBeenCalledExactlyOnceWith("cold");
  press("Escape");
  expect(back).toHaveBeenCalledOnce();
});

it("Hidden Paths ignores provisional risk letters and Escape", () => {
  const {host, press} = screen(), back = vi.fn();
  const paths = createPaths({dryRun:true});
  paths.start({runId:"test",seed:1,preset:"balanced",skills:DEFAULT_SKILLS});
  Object.assign(paths.checkpoint!, {phase:"fork",questions:["cold"],awards:[1]});
  const ui = showPath(host, paths, back, vi.fn(), vi.fn());
  onTestFinished(() => ui.dispose());
  press("r", ime); press("Escape", ime);
  expect.soft(back).not.toHaveBeenCalled();
  expect(paths.buffer).toBe("");
  press("r"); press("i"); press("i",held);
  expect(paths.buffer).toBe("ri");
});

it("gift expansion and Continue ignore IME, held keys and the underlying screen", async () => {
  const {doc, host, press, active, node} = screen();
  const panels = progressPanels(doc), next = vi.fn(), below = vi.fn();
  onTestFinished(() => panels.dispose());
  doc.addEventListener("keydown", below);
  await panels.show("rewards", host, next, undefined, Promise.resolve([...SKILL_GIFTS, SKILL_GIFTS[0]!]));
  node(".pb-action").focus(); press("Tab");
  expect(active().classList.contains("pb-more")).toBe(true);
  press("Enter", ime);
  expect.soft(active().classList.contains("pb-more")).toBe(true);
  press("Enter"); press("Escape", ime); press("Enter", held);
  expect(next).not.toHaveBeenCalled();
  press("Enter");
  expect(next).toHaveBeenCalledOnce();
  expect(below).not.toHaveBeenCalled();
});

function settings() {
  const s = screen();
  let values = defaultValue("settings");
  const save = vi.fn((keymap: Readonly<Record<string,string>>) => { values = {...values,keymap}; });
  const back = vi.fn();
  const quick = createQuickSettings({ host:s.host, context:"play", onKeys:save, readSettings:()=>values,
    getValues:()=>({}), onChange:vi.fn(), onBack:back });
  onTestFinished(() => quick.destroy());
  function bind() {
    s.press("F1");
    s.press("ArrowLeft"); s.press("ArrowLeft"); s.press("Enter"); s.press("Enter");
    expect(s.active().dataset.target).toBe("true");
  }
  return {...s, quick, save, back, bind};
}

it.each([held, ime, {isComposing:true}, {ctrlKey:true}, {metaKey:true}, {altKey:true}])("Controls ignores held, composing and modified keys %j", flags => {
  const {bind, save, press, active} = settings();
  bind();
  press("Enter", flags);
  expect(save).not.toHaveBeenCalled();
  press("9");
  expect(save).toHaveBeenCalledExactlyOnceWith({ultimate:"Digit9"});
  expect(active().querySelector("kbd")?.textContent).toBe("9");
});

it("Settings cancels remapping, then the panel, then returns to Pause", () => {
  const {quick, press, back, active} = settings();
  quick.openFromPause();
  press("ArrowLeft"); press("ArrowLeft"); press("Enter"); press("Enter");
  press("Escape", ime);
  expect(active().dataset.target).toBe("true");
  press("Escape"); press("Escape", held);
  expect(quick.isOpen).toBe(true);
  expect(active().dataset.target).toBeUndefined();
  press("Escape");
  expect(back).toHaveBeenCalledOnce();
});

it("Settings hides the pronunciation shortcut if Controls gave Slash to another command", () => {
  const {bind,press,node} = settings();
  bind(); press("/",{code:"Slash"});
  press("F2");
  node('[data-setting="pronunciation"]').focus();
  expect(node(".ic-preview").textContent).not.toContain("Press /");
});

it("Settings shortcuts do not steal IME or OS keys", () => {
  const {quick,press} = settings();
  press("F1",ime); press("F2",{metaKey:true});
  expect(quick.isOpen).toBe(false);
  press("F1"); press("Escape",{isComposing:true});
  expect(quick.isOpen).toBe(true);
});

it("typing inside an editor never navigates paper pages or sends play commands", () => {
  const {doc, host, press, route, command} = screen();
  const visit = vi.fn();
  paperSheet(host,"shop",()=>visit).open();
  const input = doc.createElement("input"); host.append(input); input.focus();
  route({banQuyetLive:()=>true, intercept:e=>paperKey(host,e)});
  for (const c of "queen") expect.soft(press(c).defaultPrevented).toBe(false);
  press("Backspace"); press("1");
  expect.soft(visit).not.toHaveBeenCalled();
  expect(command).not.toHaveBeenCalled();
});

it("paper shortcuts leave non-QWERTY letters and text fields alone", () => {
  const {doc, host, win} = screen();
  const visit = vi.fn();
  paperSheet(host,"shop",()=>visit).open();
  const input = doc.createElement("textarea"); host.append(input);
  input.addEventListener("keydown", e=>paperKey(host,e));
  input.dispatchEvent(new win.KeyboardEvent("keydown",{key:"q",code:"KeyQ"}));
  paperKey(host,new win.KeyboardEvent("keydown",{key:"d",code:"KeyE"}));
  expect(visit).not.toHaveBeenCalled();
});

it("accented and decomposed Vietnamese letters never fire a punctuation binding", () => {
  const {press, route, command} = screen();
  const warn = vi.fn();
  route({keymap:{backspace:"Semicolon"}, onImeSign:warn});
  for (const key of ["đ","ậ","a\u0302\u0323"]) press(key,{code:"Semicolon"});
  expect(command).not.toHaveBeenCalled();
  expect(warn).toHaveBeenCalledTimes(3);
});

it("Pause help, confirmation and resume each unwind one layer and return focus", () => {
  const {host, doc, node, press, active, route} = screen(), resume = vi.fn();
  const trigger = doc.createElement("button"); host.append(trigger); trigger.focus();
  const menu = createMenu(host, { onContinue:resume });
  onTestFinished(() => menu.dispose());
  route({ panel:()=>menu, fallback:action=>{ if(action==="escape") menu.open(); return true; } });
  press("Escape"); press("ArrowDown"); press("ArrowDown");
  const help = active();
  press("Enter");
  expect(active()).toBe(node(".ic-help-back"));
  press("Escape"); press("Escape",held);
  expect(active()).toBe(help);
  press("ArrowDown"); press("Enter"); press("Enter",held);
  expect(menu.model.hint).toContain("Confirm");
  press("Escape");
  expect(menu.isOpen).toBe(true);
  expect(menu.model.hint).toBe("");
  press("Escape");
  expect(resume).toHaveBeenCalledOnce();
  expect(active() === trigger).toBe(true);
});

it("Shop takes rapid arrows and two fresh Enters before the next frame, then restores focus", () => {
  const {host,doc,route,command,active,press} = screen();
  const {world} = makeWorld({phase:"prep"});
  world.economy.wallets[0]!.linhSa = 1000;
  const trigger = doc.createElement("button"); host.append(trigger); trigger.focus();
  const shop = createShopMode(host,command,0);
  onTestFinished(() => shop.dispose());
  shop.frame(world,{} as FrameInfo);
  route({shop:()=>shop,canShop:()=>true,keymap:{shop:"Digit9"}});
  press("9"); press("ArrowRight"); press("ArrowLeft"); press("Enter"); press("Enter",held);
  expect(command).not.toHaveBeenCalled();
  press("Enter");
  expect(command).toHaveBeenCalledExactlyOnceWith({type:"place",seat:0,slot:0,mech:"kiem-thung"});
  press("Escape");
  expect(shop.isOpen).toBe(false);
  expect(active() === trigger).toBe(true);
});

it("Skills trigger and picker respect remapped Enter, initials stay inside, one Esc returns", () => {
  const {host,doc,node,route,command,active,press} = screen(), pick = vi.fn(()=>true);
  const {world} = makeWorld({phase:"prep"});
  const ui = createSkillLoadout(host,{save:defaultLoadout,onPick:pick});
  onTestFinished(() => ui.dispose());
  ui.frame(world,{} as FrameInfo);
  route({panel:()=>ui,keymap:{enter:"Digit9"},enterCommand:()=>({type:"start"}),
    intercept:(e,a)=>!ui.isOpen && interceptHud(doc,e,{close(){}},a)});
  const trigger = node(".ic-change-skill"); trigger.focus();
  press("9");
  expect(ui.isOpen).toBe(true);
  press("ArrowRight"); press("9"); press("f"); press("9",held);
  expect(pick).not.toHaveBeenCalled();
  press("9");
  expect(pick).toHaveBeenCalledOnce();
  expect(active().dataset.pickSlot).toBe("3");
  press("Escape");
  expect(active()).toBe(trigger);
  expect(command).not.toHaveBeenCalled();
});

it("legacy skill choices refresh their keys while covered and honor remapped arrows", () => {
  const {host,doc,node,route,command,active,press} = screen();
  const {world} = makeWorld({phase:"prep"});
  let map:Record<string,string>={};
  const ui = createSlot4Choice(host,command,0,{keymap:()=>map});
  onTestFinished(()=>ui.dispose());
  ui.frame(world,{} as FrameInfo);
  const next = {"item-2":"Digit8","arrow-right":"Digit9"};
  route({keymap:next,intercept:(e,a)=>interceptHud(doc,e,{close(){}},a)});
  node(".ic-change-skill").focus(); press("Enter");
  map=next;
  ui.frame(world,{} as FrameInfo);
  const buttons = [...host.querySelectorAll(".ic-slot4-choice button")];
  expect.soft(buttons[1]?.querySelector("kbd")?.textContent).toBe("8");
  press("9");
  expect(active() === buttons[1]).toBe(true);
  press("8");
  expect(command).toHaveBeenCalledOnce();
  expect(ui.isOpen).toBe(false);
});

it("Review types queen into the answer and restores focus with no Pause underneath", () => {
  const {host,doc,route,command,active,press} = screen(), pause = vi.fn(()=>true);
  const trigger = doc.createElement("button"); host.append(trigger); trigger.focus();
  const review = createReviewCard(host,command,0,{reduced:()=>true});
  onTestFinished(()=>review.dispose());
  review.open([{wordId:"q",text:"queen",vi:"nữ hoàng",ipa:"",kind:"meaning-type",choices:[],answer:-1}]);
  route({panel:()=>review,fallback:pause,banQuyetLive:()=>true});
  for(const c of "queen") press(c);
  expect(host.querySelector<HTMLElement>(".ic-lpanel__submit")?.hidden).toBe(false);
  press("Escape"); press("Escape",held);
  expect(pause).not.toHaveBeenCalled();
  expect(active() === trigger).toBe(true);
  expect(command.mock.calls.some(([cmd])=>cmd.type==="key")).toBe(false);
});

it("unbound Enter and NumpadEnter cannot click a focused Results button after remapping", () => {
  const {host,route,press} = screen(), again = vi.fn();
  const keymap = {enter:"Digit9"};
  const results = createResults(host,{keymap:()=>keymap,reduced:()=>true,onAgain:again});
  onTestFinished(()=>results.dispose());
  const {world}=makeWorld({phase:"defeat"});
  results.show("defeat");
  results.frame(world,{local:{hp:0,hpMax:1000}} as FrameInfo);
  route({panel:()=>results,keymap});
  press("Enter"); press("Enter",{code:"NumpadEnter"}); press("Enter",held);
  expect(again).not.toHaveBeenCalled();
  press("9");
  expect(again).toHaveBeenCalledOnce();
});

it("Results skips no reveal for held or IME keys", () => {
  const {win} = screen(), skipReveal = vi.fn();
  for (const flags of [held,ime,{isComposing:true}]) {
    interceptReveal({skipReveal}, new win.KeyboardEvent("keydown",{key:"Enter",code:"Enter",...flags}),"enter",null);
  }
  expect(skipReveal).not.toHaveBeenCalled();
});

it("Results updates the shortcut in place after Controls without replaying the reveal", () => {
  const {host,route,active,press} = screen(), again = vi.fn();
  let map:Record<string,string>={};
  const results = createResults(host,{keymap:()=>map,reduced:()=>true,onAgain:again});
  onTestFinished(()=>results.dispose());
  const {world}=makeWorld({phase:"defeat"});
  const frame = ()=>results.frame(world,{local:{hp:0,hpMax:1000}} as FrameInfo);
  results.show("defeat"); frame();
  const button = active();
  expect(button.textContent).toContain("Enter");
  map={enter:"Digit9"}; frame();
  expect(button.textContent).toContain("9");
  expect(active()).toBe(button);
  route({panel:()=>results,keymap:map});
  press("9",held); press("9");
  expect(again).toHaveBeenCalledOnce();
});
