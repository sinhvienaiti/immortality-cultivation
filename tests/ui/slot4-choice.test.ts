import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { SimCommand } from "../../src/content/types";
import { slotEntry } from "../../src/sim/words";
import { banQuyetView } from "../../src/ui/ban-quyet";
import { createSlot4Choice } from "../../src/ui/slot4-choice";
import { slotAuraStyle } from "../../src/ui/slot-aura";
import { makeWorld } from "../sim/combat-fixture";
import { TestDocument, TestNode } from "./word-fx-dom";

class ButtonNode extends TestNode {
  private clickHandler: (() => void) | undefined;
  addEventListener(type: string, callback: () => void): void { if (type === "click") this.clickHandler = callback; }
  click(): void { this.clickHandler?.(); }
}
class ChoiceDocument extends TestDocument {
  override createElement(tag: string): TestNode { return new ButtonNode(this, tag); }
}

describe("prep slot 4 choice", () => {
  it("offers all three skills with real art and sends a loadout command only in prep", () => {
    const doc = new ChoiceDocument(); const host = doc.createElement("main");
    const sent: SimCommand[] = [];
    const ui = createSlot4Choice(host as unknown as HTMLElement, command => sent.push(command));
    const { world } = makeWorld({ phase: "prep" });
    const frame = {} as FrameInfo;
    ui.frame(world, frame);
    expect(ui.isOpen).toBe(false);
    (host.children[0] as ButtonNode).click();
    expect(ui.isOpen).toBe(true);
    const buttons = host.children[1]!.all(node => node.tag === "button") as ButtonNode[];
    expect(buttons).toHaveLength(3);
    expect(buttons.map(b => b.textContent)).toEqual(["1Swordfall FormationBase cooldown 12 s", "2Crescent BarrageBase cooldown 11 s", "3Frost LanceBase cooldown 12 s"]);
    expect(buttons[0]!.getAttribute("aria-pressed")).toBe("true");
    buttons[1]!.click();
    expect(sent).toEqual([{ type: "loadout", seat: 0, guard: "ward", tamPhap: "kiem-tam", slot4: "nguyet-nhan-lien-hoan" }]);
    expect(ui.isOpen).toBe(false);
    (host.children[0] as ButtonNode).click();
    buttons[2]!.click();
    expect(sent[1]).toMatchObject({ type: "loadout", slot4: "frost-lance" });
    expect(world.seats[0]!.loadout.slot4).toBeUndefined();
    world.phase = "wave"; ui.frame(world, frame); buttons[0]!.click();
    expect(host.children[0]!.hidden).toBe(true);
    expect(sent).toHaveLength(2);
    ui.dispose(); expect(host.children).toHaveLength(0);
  });

  it("shows Frost Lance without changing the default Sword field label", () => {
    const { world } = makeWorld();
    expect(banQuyetView(world, 0).slots[3]!.label).toBe("Sword field");
    world.seats[0]!.loadout = { ...world.seats[0]!.loadout, slot4: "frost-lance" };
    expect(banQuyetView(world, 0).slots[3]).toMatchObject({ label: "Frost Lance", effect: "frost-lance" });
    expect(slotAuraStyle(4, "frost-lance").icon).toBe("/assets/immortality-cultivation/ui/slots/icons/crystal/frost-lance.webp");
  });

  it("shows the equipped Crescent name, 11-second cooldown and approved crescent icon", () => {
    const { world } = makeWorld();
    world.seats[0]!.loadout = { ...world.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
    const entry = slotEntry(world, 0, 4)!;
    entry.state = "cooldown"; entry.until = 660; world.tick = 330;
    const cell = banQuyetView(world, 0).slots[3]!;
    expect(cell.cool).toBeCloseTo(0.5, 9);
    expect(cell).toMatchObject({ label: "Crescent Barrage", effect: "crescent-barrage" });
    expect(slotAuraStyle(4, "crescent-barrage").icon).toBe("/assets/immortality-cultivation/ui/slots/icons/crystal/nguyet-nhan-lien-hoan.webp");
  });
});

/** xa135: xm93 art behind ?slot4Art=1 (real DOM: jsdom, as in btn-art.test.ts). */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { optionsFromUrl } from "../../src/app/app";
import { IC_CSS } from "../../src/ui/styles/game-css";
import { SLOT4_ART_BASE, SLOT4_FRAME_SLICE, SLOT4_OPTION_SLICE } from "../../src/ui/styles/game-css";
const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
function checkLegacyPanel(host: HTMLElement) {
  const panel = host.querySelector("fieldset")!;
  expect(panel.hidden).toBe(true);
  host.querySelector("button")!.click();
  expect(panel.hidden).toBe(false);
  expect(panel.querySelector("legend")?.textContent).toBe("Slot 4");
  expect(panel.querySelectorAll("button img")).toHaveLength(3);
  expect(panel.querySelectorAll(".slot4-glow")).toHaveLength(0);
}
const publicArt = new URL("../../public" + SLOT4_ART_BASE, import.meta.url);

function artFixture(options?: { art?: boolean; keymap?: () => Record<string,string> }) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
  const doc = dom.window.document as Document;
  const host = doc.createElement("main"); doc.body.append(host);
  const sent: SimCommand[] = [];
  const ui = options === undefined ? createSlot4Choice(host, command => sent.push(command)) : createSlot4Choice(host, command => sent.push(command), 0, options);
  const { world } = makeWorld({ phase: "prep" });
  ui.frame(world, {} as FrameInfo);
  return { dom, host, ui, world, sent };
}

describe("xa135 slot-4 panel art", () => {
  it.each([undefined, { art: false }])("keeps the old panel markup without the flag (%o)", options => {
    const f = artFixture(options);
    try {
      checkLegacyPanel(f.host);
      expect(f.host.querySelector(".slot4-art")).toBeNull();
    } finally { f.dom.window.close(); }
  });

  // xa136: the art is the default; ?slot4Art=0 keeps the old panel for comparison (was "?slot4Art=1 only" in xa135).
  it("reads ?slot4Art: on without the flag and with 1, off with 0", () => {
    expect(optionsFromUrl("", false).slot4Art).toBe(true);
    expect(optionsFromUrl("?slot4Art=1", false).slot4Art).toBe(true);
    expect(optionsFromUrl("?slot4Art=0", false).slot4Art).toBe(false);
  });

  // xa136: the app passes { art: options.slot4Art !== false }.
  it.each([["", true], ["?slot4Art=1", true], ["?slot4Art=0", false]] as const)("URL %s → slot-4 art %s, ?slot4Art=0 keeps the xa135 markup", (search, art) => {
    const f = artFixture({ art: optionsFromUrl(search, false).slot4Art !== false });
    try {
      expect(f.host.querySelector(".slot4-art") !== null).toBe(art);
      if (!art) checkLegacyPanel(f.host);
    } finally { f.dom.window.close(); }
  });

  it("keeps source metadata but uses the skin for the trigger", () => {
    const frame = JSON.parse(readFileSync(new URL("slot4-panel-frame.slice.json", publicArt), "utf8"));
    const option = JSON.parse(readFileSync(new URL("slot4-option.slice.json", publicArt), "utf8"));
    expect(SLOT4_FRAME_SLICE).toMatchObject({ left: frame.left, top: frame.top, right: frame.right, bottom: frame.bottom });
    expect(SLOT4_OPTION_SLICE).toMatchObject({ left: option.left, right: option.right });
    expect(IC_CSS).not.toContain("slot4-option-normal.webp");
    expect(IC_CSS).toMatch(/button.ic-change-skill[^}]*border: 1px solid var\(--th-edge-dim\)/);
    for (const name of ["slot4-panel-frame", "slot4-option-normal", "slot4-option-hover", "slot4-option-selected", "slot4-option-glow"]) {
      expect(readFileSync(new URL(name + ".webp", publicArt)).length).toBeGreaterThan(0);
    }
  });

  it("marks the panel, marks exactly one choice on the chosen card, and still sends only in prep", () => {
    const f = artFixture({ art: true });
    try {
      const panel = f.host.querySelector<HTMLElement>(".ic-slot4-choice")!;
      expect(panel.classList.contains("slot4-art")).toBe(true);
      f.host.querySelector("button")!.click();
      const buttons = [...panel.querySelectorAll("button")];
      expect(buttons.map(b => b.textContent)).toEqual(["1Swordfall FormationBase cooldown 12 s", "2Crescent BarrageBase cooldown 11 s", "3Frost LanceBase cooldown 12 s"]);
      expect(buttons.every(b => b.style.borderColor === "" && b.style.background === "")).toBe(true);
      expect(panel.querySelector(".slot4-glow")).toBeNull();
      const shown = () => buttons.map(b => b.getAttribute("aria-pressed") === "true");
      expect(shown()).toEqual([true, false, false]);
      f.world.seats[0]!.loadout = { ...f.world.seats[0]!.loadout, slot4: "frost-lance" };
      f.ui.frame(f.world, {} as FrameInfo);
      expect(buttons.map(b => b.getAttribute("aria-pressed"))).toEqual(["false", "false", "true"]);
      expect(shown()).toEqual([false, false, true]);
      buttons[1]!.click();
      expect(f.sent).toEqual([{ type: "loadout", seat: 0, guard: "ward", tamPhap: "kiem-tam", slot4: "nguyet-nhan-lien-hoan" }]);
      f.world.phase = "wave"; f.ui.frame(f.world, {} as FrameInfo); buttons[0]!.click();
      expect(f.sent).toHaveLength(1);
    } finally { f.dom.window.close(); }
  });
});

import { interceptHud } from "../../src/app/app";
import { createInputRouter } from "../../src/app/input-router";
import { createShopMode } from "../../src/ui/shop-mode";
import { createShopStrip } from "../../src/ui/shop-strip";

it.each(["Enter","Space"])("routes %s through the real key listener and keeps the two panels exclusive", code => {
  const f = artFixture({art:true});
  const win = f.dom.window;
  const doc = f.host.ownerDocument;
  const send = (cmd:SimCommand) => { f.sent.push(cmd); };
  const mode = createShopMode(f.host,send,0,{onOpen:()=>{f.ui.close();strip.close();}});
  const strip = createShopStrip(f.host,send,0,{mode,onOpen:()=>f.ui.close()});
  const frame = () => {
    for(const ui of [mode,strip,f.ui]) ui.frame(f.world,{} as FrameInfo);
  };
  let pauses = 0;
  const router = createInputRouter(win,{command:send,local:()=>{}},{
    seat:0,origin:()=>({x:0,z:0}),enterCommand:()=>({type:"start"}),banQuyetLive:()=>true,
    shop:()=>mode,canShop:()=>true,intercept:e=>!mode.isOpen&&interceptHud(doc,e,strip),
    fallback:action=>{
      if(action!=="escape") return false;
      if(f.ui.isOpen) f.ui.close(); else pauses++;
      return true;
    },
  });
  const press=(key:string)=>{
    doc.activeElement!.dispatchEvent(new win.KeyboardEvent("keydown",{key:key==="Space"?" ":key,code:key,bubbles:true,cancelable:true}));
    frame();
  };
  const node=(s:string)=>f.host.querySelector<HTMLElement>(s)!;
  try {
    frame();
    const handle=node(".ic-shop-handle"), change=node(".ic-change-skill"), drawer=node(".ic-shop:not(.ic-shopmode)");
    expect(drawer.hidden).toBe(true);
    change.focus(); press(code);
    expect(f.ui.isOpen).toBe(true);
    expect(doc.activeElement).toBe(node(".slot4-card button"));
    press("Tab"); press("Tab"); press("Tab");
    expect(doc.activeElement).toBe(node(".slot4-card button"));
    press("ArrowRight"); press(code);
    expect(f.sent).toEqual([{type:"loadout",seat:0,guard:"ward",tamPhap:"kiem-tam",slot4:"nguyet-nhan-lien-hoan"}]);
    expect(doc.activeElement).toBe(change);
    press(code); press("Escape");
    expect(f.ui.isOpen).toBe(false); expect(pauses).toBe(0);
    press(code); doc.body.click();
    expect(f.ui.isOpen).toBe(false); expect(doc.activeElement).toBe(change);
    press(code); handle.focus(); press(code);
    expect(f.ui.isOpen).toBe(false);
    expect(drawer.hidden).toBe(false);
    expect(doc.activeElement).toBe(drawer.querySelector("[data-item]"));
    press("Escape");
    expect(drawer.hidden).toBe(true);expect(doc.activeElement).toBe(handle);
    handle.click();expect(drawer.hidden).toBe(false);
    handle.click();expect(drawer.hidden).toBe(true);
    change.focus();press(code);press("Backquote");
    expect(mode.isOpen).toBe(true);expect(f.ui.isOpen).toBe(false);
    expect(f.host.querySelector(".ic-shopmode .ic-shop__money")).not.toBeNull();
    press("Escape");expect(mode.isOpen).toBe(false);
    expect(doc.activeElement).toBe(change);
    press("Escape");expect(pauses).toBe(1);
    expect(f.sent).toHaveLength(1);
    change.click(); f.world.phase="wave";frame();
    expect(f.ui.isOpen).toBe(false);expect(handle.hidden).toBe(true);
    f.world.phase="break";frame();expect(drawer.hidden).toBe(true);
    handle.click();f.world.phase="prep";frame();expect(drawer.hidden).toBe(true);
  } finally { router.dispose(); strip.dispose(); mode.dispose(); f.ui.dispose(); win.close(); }
});

it.each([[true,false],[true,true],[false,true]])("routes all three shortcuts outside the card (art %s, remapped %s)", (art,remapped) => {
  let map: Record<string,string> = {};
  const f = artFixture({art,keymap:()=>map});
  const doc = f.host.ownerDocument, win = f.dom.window;
  const change = f.host.querySelector("button")!;
  change.click();
  const buttons = [...f.host.querySelectorAll("fieldset button")];
  const caps = () => buttons.map(b=>b.querySelector("kbd")!.textContent);
  expect(caps()).toEqual(["1","2","3"]);
  f.ui.close();
  const start = remapped ? 7 : 1;
  if (remapped) map = {"item-1":"Digit7","item-2":"Digit8","item-3":"Digit9"};
  const router = createInputRouter(win,{command:c=>f.sent.push(c),local:()=>{}},{
    seat:0, keymap:map, origin:()=>({x:0,z:0}), banQuyetLive:()=>true, enterCommand:()=>({type:"start"}),
    intercept:(e,a)=>interceptHud(doc,e,{close(){}},a),
  });
  try {
    for(const [slot,id] of ["lac-kiem-tran","nguyet-nhan-lien-hoan","frost-lance"].entries()){
      change.click();
      expect(caps()).toEqual(remapped ? ["7","8","9"] : ["1","2","3"]);
      const b=buttons[slot]!, seconds=slot===1?11:12;
      const name=b.querySelector("strong")!.textContent;
      expect(name).not.toMatch(/\d/);
      expect(b.querySelector("small")!.textContent).toBe("Base cooldown "+seconds+" s");
      expect(b.getAttribute("aria-label")).toBe(name+", base cooldown "+seconds+" seconds, key "+(slot+start));
      change.focus();
      const press=()=>win.dispatchEvent(new win.KeyboardEvent("keydown",{key:String(slot+start),code:"Digit"+(slot+start),cancelable:true}));
      press();
      expect(f.sent.splice(0)).toEqual([{type:"loadout",seat:0,guard:"ward",tamPhap:"kiem-tam",slot4:id}]);
      expect(f.ui.isOpen).toBe(false);
      expect(doc.activeElement).toBe(change);
      press();
      expect(f.sent.splice(0)).toEqual([{type:"consumable",seat:0,slot,origin:{x:0,z:0},aim:null}]);
    }
  } finally {router.dispose();f.ui.dispose();win.close();}
});
