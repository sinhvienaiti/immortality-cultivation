import { waitForReady } from "../limits";
import { createQuickSettings } from "../../src/app/quick";
import { themeArt } from "../../src/ui/theme/kits";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { startTinhTu } from "../../src/tinh-tu/ui/page";
import { describe, expect, it, vi } from "vitest";
import { IC_CSS } from "../../src/ui/styles/game-css";
import { BTN_SLICE } from "../../src/ui/skin";
import { optionsFromUrl } from "../../src/app/app";
import { createShopStrip } from "../../src/ui/shop-strip";
import { createResults } from "../../src/ui/results";
import { createShopMode } from "../../src/ui/shop-mode";
import { createMenu } from "../../src/ui/menu";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { World } from "../../src/content/types";
import type { FrameInfo } from "../../src/app/contracts";
const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const before = new URL("../../../../docs/codex-queue/xa122/before/", import.meta.url);
function fixture(screen: string, flag = false) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {url:"http://localhost/", pretendToBeVisual:true});
  dom.window.HTMLCanvasElement.prototype.getContext = () => null;
  const doc = dom.window.document as Document;
  const host = doc.createElement("main"); doc.body.append(host);
  if (flag) host.classList.add("btn-art");
  const world = {stage:THANH_THACH_AI, preset:"balanced", phase:"prep", tick:30000,
    formation:{heart:712,heartMax:1000},waves:{endedThrough:6},
    economy:{wallets:[{linhSa:230,thuHach:9}]},stats:{kills:451,words:128,grades:[20,61,18,22,7]},
    mechanisms:{slots:THANH_THACH_AI.field.mechSlots.map(s=>({index:s.index,mech:null,level:0,paid:0,breakId:0,nextFire:0}))},
    shop:{breakId:1},consumables:{seats:[{slots:[{item:"hoi-xuan-dan",count:2},{item:null,count:0}],cooldownUntil:0}]}
  } as unknown as World;
  const info={local:{hp:0,hpMax:600}} as FrameInfo;
  if(screen==='results'||screen==='victory'){const p=createResults(host,{onAgain(){},onMenu(){}});p.show(screen==='victory'?'victory':'defeat');p.frame(world,info);}
  if(screen==='shop'){const p=createShopMode(host,()=>{},0,{now:()=>1000});p.frame(world,info);p.open();p.frame(world,info);}
  if(screen==='strip'){const p=createShopStrip(host,()=>{},0,{now:()=>1000});p.frame(world,info);}
  if(screen==='pause'){const p=createMenu(host,{now:()=>1000});p.open();}
  return {dom,host,world,info};
}
describe('xa122 baseline',()=>{
 it("lays out both groups and the carried slots over one painting",()=>{
   const f=fixture("shop");
   try {
     const panel=f.host.querySelector(".ic-shop")!;
     expect(panel.querySelector(":scope > .ic-painting")).toBeTruthy();
     expect(panel.querySelectorAll(".ic-shop__goods [data-item]")).toHaveLength(6);
     expect(panel.querySelector(".ic-shop__section")?.textContent).toBe("Carried");
     expect(panel.querySelectorAll(".ic-shop__slots [data-row]")).toHaveLength(8);
   } finally { f.dom.window.close(); }
 });
 it.each(['results','shop','pause'])('preserves %s jsdom markup',screen=>{
   const f=fixture(screen);
   try {expect(f.host.querySelectorAll('[data-theme-art=panel]')).toHaveLength(1);
     if (screen === "shop") {
       expect(f.host.querySelector(".ic-shop__money")?.textContent).toBe("230");
       const content = f.host.querySelector(".ic-shop")!;
       expect(content.querySelectorAll("[data-row]:disabled")).toHaveLength(8);
       expect(content.querySelector("[data-row='6']")?.textContent).toContain("×2");
       expect([...content.querySelectorAll("[data-item]")].map(b=>b.querySelector("b")!.textContent!+b.querySelector(".ic-shop__price")!.textContent)).toEqual(["Sword stakes150","Thunder pillar300","Binding net250","Healing pill30","Iron ward40","Thunder talisman50"]);
       expect(f.host.querySelector("[aria-current]")?.getAttribute("data-item")).toBe("kiem-thung");
       expect([...f.host.querySelectorAll("[role=tab]")].map(e=>e.textContent)).toEqual(["Escort","Pouch"]);
       expect(content.querySelector("[role=tab] img, img[src*=add-slot]")).toBeNull();
       expect(content.querySelector("[data-kind=pouch]")?.getAttribute("aria-label")).toContain("Healing pill");
       return;
     }
     const html=f.host.outerHTML.replace(/ data-tier="(quiet|primary|secondary)"/g,"").replace(' data-theme-art="panel"','').replace(' ic-btn--primary','');
     const baseline = readFileSync(new URL(screen+'.jsdom.html',before),'utf8').replace('<span class="ic-shop__money">Gold 230</span>', '').replace('ic-shop__slot is-cursor" aria-current="true"', 'ic-shop__slot"');
     if (screen==="pause") {
       expect([...f.host.querySelectorAll("button")].map(b=>b.textContent)).toEqual(["Resume","Settings","Controls","Restart","Return home"]);
       expect(f.host.querySelectorAll(".ic-nav-icon")).toHaveLength(0);
       expect(f.host.querySelectorAll(".ic-word-preview")).toHaveLength(0);
     } else if (screen==="results") {
       const old=f.host.ownerDocument.createElement("div");
       old.innerHTML=baseline;
       const ledger = f.host.querySelector<HTMLElement>(".ic-results__body")!;
       const toggle = f.host.querySelector<HTMLButtonElement>(".ic-details")!;
       expect(ledger.hidden).toBe(true);
       expect([...f.host.querySelectorAll(".ic-summary__stat span")].map(n => n.textContent))
         .toEqual(["Waves won", "Words typed", "Beasts killed"]);
       toggle.click();
       expect(ledger.hidden).toBe(false);
       expect(toggle.getAttribute("aria-expanded")).toBe("true");
       const values = (panel: Element) => [...panel.querySelectorAll(".ic-results__line")].map(row => row.textContent);
       expect(values(ledger)).toEqual(values(old).map(row => row?.replace("Waves held","Waves won").replace("Beasts slain","Beasts killed").replace(" (keep 50%)", "−50% penalty")));
       expect(ledger.querySelector(".ic-penalty")?.textContent).toBe("−50% penalty");
       expect(ledger.querySelector("[data-tone=up]")?.textContent).toBe("5");
       expect(f.host.querySelector("[data-score] b")?.textContent).toBe("128");
       toggle.click();
       expect(ledger.hidden).toBe(true);
       expect(f.host.querySelectorAll(".ic-results__body .ic-results__line")).toHaveLength(old.querySelectorAll(".ic-results__line").length);
       expect(f.host.querySelectorAll(".ic-results__icon[aria-hidden=true]")).toHaveLength(2);
       expect(f.host.querySelectorAll(".ic-results__foot button[tabindex='-1']")).toHaveLength(0);
     } else expect(html).toBe(baseline);
     expect(f.host.querySelector('.btn-art')).toBeNull();
   }finally{f.dom.window.close();}
 });
});

describe("Button artwork", () => {
  it("opts in only to btnArt=1, independently of pauseArt", () => {
    for (const search of ["", "?btnArt=0", "?btnArt=true", "?pauseArt=1"]) expect(optionsFromUrl(search, true).btnArt).toBeUndefined();
    expect(optionsFromUrl("?btnArt=1&pauseArt=1", true)).toMatchObject({btnArt:true,pauseArt:true});
  });
  it("matches the runtime slice metadata and preserves the source dimensions", () => {
    expect(BTN_SLICE).toEqual(JSON.parse(readFileSync(new URL("../../public/assets/immortality-cultivation/ui/action-buttons/btn.slice.json", import.meta.url), "utf8")));
  });
  it("keeps both caps and center within the original source", () => {
    for (const slice of Object.values(BTN_SLICE)) {
      expect(slice.width).toBe(768);
      expect(slice.height).toBe(192);
      expect(slice.left + slice.center + slice.right).toBe(slice.width);
      expect(slice.left).toBeGreaterThanOrEqual(120);
      expect(slice.left).toBeLessThanOrEqual(221);
      expect(slice.right).toBeGreaterThanOrEqual(120);
      expect(slice.right).toBeLessThanOrEqual(220);
    }
  });
  it("marks only Play again primary and selects the scoped buttons", () => {
    const f=fixture("results",true);
    try {
      expect(f.host.querySelectorAll(".ic-btn--primary")).toHaveLength(1);
      const retry = f.host.querySelector(".ic-btn--primary.cg-primary")!;
      expect(retry.getAttribute("aria-label")).toBe("Enter · Play again");
      expect(retry.querySelector("kbd")?.textContent).toBe("Enter");
      expect(retry.querySelector("span")?.textContent).toBe("Play again");
      expect(f.host.querySelectorAll(".btn-art .ic-results__foot .ic-btn")).toHaveLength(2);
    } finally {f.dom.window.close();}
  });
});

describe("Skin surfaces", () => {
  it.each(["primary", "secondary"])("uses skin colours instead of %s metal caps", family => {
    const art = themeArt("moonlight");
    expect(art[`--th-btn-${family}-slice`]).toBe("0");
    expect(art[`--th-btn-${family}-img`]).toBe("none");
    expect(IC_CSS).not.toContain(`/${family}-A-`);
  });
  it("keeps Pause and Results shortcuts when a button has focus", () => {
    const { dom, host } = fixture("empty");
    const onContinue = vi.fn(), onAgain = vi.fn(), onMenu = vi.fn();
    try {
      const pause = createMenu(host, { onContinue });
      pause.open();
      const items = host.querySelectorAll<HTMLButtonElement>(".ic-menu__item");
      items[2]!.focus();
      pause.handleAction("enter");
      expect(pause.model.page).toBe("knowhow");
      pause.handleAction("escape");
      expect(pause.model.page).toBe("main");
      pause.handleAction("escape");
      expect(onContinue).toHaveBeenCalledTimes(1);
      pause.open();
      pause.handleAction("enter");
      expect(onContinue).toHaveBeenCalledTimes(2);
      const results = createResults(host, { onAgain, onMenu });
      results.show("defeat");
      const actions = host.querySelectorAll<HTMLButtonElement>(".ic-results__foot button");
      expect(Array.from(actions, b => b.tabIndex)).toEqual([0, 0]);
      actions[1]!.focus();
      results.handleAction("enter");
      expect(onAgain).toHaveBeenCalledTimes(1);
      expect(onMenu).not.toHaveBeenCalled();
      results.handleAction("escape");
      expect(onMenu).toHaveBeenCalledTimes(1);
      expect(IC_CSS).not.toContain("choice-A-");
    } finally { dom.window.close(); }
  });
  it("leaves the shop strip and word previews untouched", () => {
    for (const screen of ["strip", "pause"]) {
      const f = fixture(screen, true);
      try {
        const style = f.host.ownerDocument.createElement("style");
        style.textContent = IC_CSS;
        f.host.ownerDocument.head.append(style);
        for (const b of f.host.querySelectorAll(screen === "strip" ? ".ic-btn" : ".ic-word-choice")) {
          expect(f.dom.window.getComputedStyle(b).getPropertyValue("--btn-image")).toBe("");
        }
      } finally { f.dom.window.close(); }
    }
  });
  it("moves selection through Review, Tier and Typing speed without dressing either setting", async () => {
    const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/", pretendToBeVisual: true });
    const win = dom.window;
    try {
      startTinhTu(win.document);
      const rows = (): HTMLElement[] => Array.from(win.document.querySelectorAll(".tt-home .tt-row"));
      await waitForReady(() => expect(rows().length).toBeGreaterThan(2));
      verifyControls(win.document.querySelector(".tt-home"), 1);
      rows()[0]!.focus();
      const count = rows().length;
      for (let i = 0; i < count; i++) {
        if (i) win.dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown" }));
        expect(rows().findIndex(e => e.classList.contains("is-selected"))).toBe(i);
        rows().forEach(e => {
          const image = win.getComputedStyle(e).getPropertyValue("--btn-image");
          expect(image).toBe("");
        });
      }
    } finally { win.close(); }
  });
});

it("keeps Controls read-only with one way back by mouse",()=>{
  const {dom,host}=fixture("pause");
  try {
    host.querySelectorAll("button")[2]!.click();
    expect(host.querySelectorAll("button")).toHaveLength(1);
    expect(host.querySelectorAll(".ic-help kbd")).toHaveLength(14);
    host.querySelector<HTMLButtonElement>(".ic-help-back")!.click();
    expect(host.ownerDocument.activeElement?.textContent).toBe("Controls");
  } finally { dom.window.close(); }
});

function verifyControls(panel: HTMLElement, primary: number) {
  expect(panel.querySelectorAll('[data-tier="primary"]')).toHaveLength(primary);
  const controls = [...panel.querySelectorAll<HTMLElement>('button:enabled,input:enabled,[role="button"]')]
    .filter(el => !el.closest("[hidden]"));
  expect(controls.length).toBeGreaterThan(0);
  for (const control of controls) {
    expect(control.dataset.tier).toMatch(/^(primary|secondary|quiet)$/);
    expect(control.tabIndex).toBe(0);
    control.focus();
    const surface = control.matches(".kit-qs__radio") ? control.nextElementSibling : control.closest(".ic-themes label") ?? control;
    expect(surface?.classList.contains("is-focus"), control.outerHTML).toBe(true);
  }
  expect(IC_CSS).toMatch(/\.is-focus[^{}]*\{[^}]*outline: 2px solid var\(--th-accent\)/);
}

describe("UI-07", () => {
  it.each(["pause", "shop", "strip", "victory", "results"])("tiers and keyboard focus in %s", screen => {
    const { dom, host } = fixture(screen);
    try { verifyControls(host, ["shop", "strip"].includes(screen) ? 0 : 1); }
    finally { dom.window.close(); }
  });
  it("marks the held item and only the compatible slots, then places once", () => {
    const { dom, host, world, info } = fixture("empty");
    const send = vi.fn();
    try {
      const shop = createShopMode(host, send, 0);
      shop.frame(world, info);
      shop.open();
      shop.frame(world, info);
      shop.handleAction("enter");
      shop.frame(world, info);
      expect(send).not.toHaveBeenCalled();
      expect(host.querySelector('[aria-pressed=true]')?.getAttribute("data-item")).toBe("kiem-thung");
      const targets = [...host.querySelectorAll<HTMLElement>("[data-target=true]")];
      expect(targets.map(el => el.dataset.row)).toEqual(["0","2"]);
      expect(targets.filter(el => el.classList.contains("is-focus"))).toHaveLength(1);
      shop.handleAction("arrow-down");
      shop.handleAction("enter");
      expect(send).toHaveBeenCalledExactlyOnceWith({ type:"place", seat:0, slot:2, mech:"kiem-thung" });
    } finally { dom.window.close(); }
  });
  it("includes every Settings tab in the Tab cycle", () => {
    const { dom, host } = fixture("empty");
    for (const name of ["window","document","Event","CustomEvent","HTMLElement","Node","getComputedStyle"]) vi.stubGlobal(name,dom.window[name]);
    const quick = createQuickSettings({host, context:"play", getValues:()=>({}), onChange(){}});
    try {
      quick.open("settings");
      const panel = host.querySelector<HTMLElement>('.kit-qs__dialog[data-panel="settings"] .kit-qs__panel')!;
      verifyControls(panel, 1);
      const radios = panel.querySelectorAll<HTMLButtonElement>(".ic-tab");
      radios[0]!.focus();
      dom.window.dispatchEvent(new dom.window.KeyboardEvent("keydown", {key:"Tab"}));
      expect(dom.window.document.activeElement).toBe(radios[1]);
    } finally { quick.destroy(); dom.window.close(); vi.unstubAllGlobals(); }
  });
  it("keeps chip backgrounds neutral and introduces no literal colours", () => {
    const css = readFileSync(new URL("../../src/ui/theme/art-css.ts",import.meta.url),"utf8");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\(/i);
    expect(css).toContain("background: var(--th-bg-row-hover)");
    expect(css).not.toMatch(/background:\s*var\(--(?:kit-qs|th)-accent/);
  });
});

it("keeps all new words and listening buttons in the scrollable ledger", () => {
  const {dom, host, world, info} = fixture("empty");
  const speak = vi.fn();
  const words = ["spring", "star", "sky", "leaf", "moon"].map(text => ({
    text, wordId:text, isNew:true, wasDue:false, wave:1, count:1, sloppy:false, hintUsed:false, errors:0,
  }));
  const results = createResults(host, {
    learning: () => ({words, book:words.map(({text}) => ({text, wordId:text, kind:"new" as const}))}),
    speak, reduced:()=>true,
  });
  try {
    results.show("victory");
    results.frame(world, info);
    const summary = host.querySelector<HTMLElement>(".ic-summary")!;
    const ledger = host.querySelector<HTMLElement>(".ic-results__body")!;
    const toggle = host.querySelector<HTMLButtonElement>(".ic-details")!;
    expect(summary.textContent).toContain("New words (5)");
    expect(summary.textContent).toContain("+1");
    expect([...summary.querySelectorAll("b")].map(n=>n.textContent)).toEqual(["6 / 6","128","451"]);
    toggle.click();
    expect(summary.hidden).toBe(true);
    const items = ledger.querySelectorAll<HTMLButtonElement>(".ic-book__word");
    expect(items).toHaveLength(5);
    items[4]!.click();
    expect(speak).toHaveBeenCalledWith("moon");
    Object.defineProperties(ledger,{clientHeight:{value:220},scrollHeight:{value:660}});
    for (const key of ["PageDown", "PageUp"]) {
      toggle.dispatchEvent(new dom.window.KeyboardEvent("keydown", {key, bubbles:true}));
      expect(ledger.scrollTop).toBe(key === "PageDown" ? 164 : 0);
    }
    results.hide();
    results.show("retreat");
    results.frame(world, info);
    expect(ledger.hidden).toBe(true);
    expect(summary.hidden).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  } finally {
    results.dispose();
    dom.window.close();
  }
});
