import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import { characterData } from "../../src/app/character";
import { PaceMeter } from "../../src/app/typing-pace";
import { freshProgress } from "../../src/app/progress";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { KEYS } from "../../src/content/rules";
import { createLocal, stepLocal } from "../../src/local";
import { createWorld } from "../../src/sim/world";
import { grantCard } from "../../src/sim/cards";
import { createCharacter } from "../../src/ui/character";
import { createPeek } from "../../src/ui/character-peek";
import { addBeast } from "../sim/combat-fixture";
import { testHeader } from "../local/fakes";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
function setup(header = testHeader({mode:"survival"})) {
  const dom = new JSDOM("<body></body>");
  const host: HTMLElement = dom.window.document.body;
  const w = createWorld(stage,7,header);
  const l = createLocal(0,stage,w.gPm,"survival");
  return { w,l,dom,host,meter:new PaceMeter() };
}
it("compares the live run without spending a card or changing the local player", () => {
  const {w,l,meter,dom} = setup();
  const original = [l.hp,l.hpMax,w.cards!.owned.length,w.events.length];
  const result = characterData(w,l,meter);
  expect([l.hp,l.hpMax,w.cards!.owned.length,w.events.length]).toEqual(original);
  expect(result.card).toBe("preview");
  grantCard(w,0,"glass-meridian",1);
  w.events.endTick!(); w.tick++;
  stepLocal(l,w,[]);
  const actual = characterData(w,l,meter);
  expect(actual.card).toBe("owned");
  expect(result.differences[0]?.next.total).toBe(l.hpMax);
  expect(result.differences.slice(1).map(d=>d.next.total)).toEqual([1,3,4].map(i=>actual.current.slots[i]!.rows.bonus!.total));
  dom.window.close();
});
it("displays real zeros, missing typing data, skill details and comparison, then resets", () => {
  const {w,l,meter,host,dom} = setup();
  const sheet = createCharacter(host,()=>"Locked",vi.fn());
  const data = characterData(w,l,meter,freshProgress());
  sheet.open(data);
  expect(host.querySelectorAll(".ch-slot")).toHaveLength(5);
  expect(host.querySelectorAll(".ch-stat")).toHaveLength(6);
  expect(host.querySelector(".ch-stat img, .ch-compare img")).toBeNull();
  expect(host.querySelectorAll(".ch-slot img")).toHaveLength(5);
  expect(host.querySelector("[data-show='Damage reduction']")?.textContent).toContain("0%");
  expect(host.querySelectorAll(".ch-empty")).toHaveLength(2);
  expect(host.querySelector(".pi-crest")?.getAttribute("data-beast")).toBe("cuu-vi-ho");
  const info = () => host.querySelector(".ch-info")?.textContent;
  for (const slot of data.current.slots) {
    host.querySelector<HTMLButtonElement>('[data-show=slot'+slot.slot+']')!.click();
    expect(info()).toContain(slot.name);
  }
  sheet.key(new dom.window.KeyboardEvent("keydown"),null,"c");
  expect(info()).toContain("Glass Meridian");
  expect(info()).toContain("↓");
  expect(info()).toContain("↑");
  sheet.key(new dom.window.KeyboardEvent("keydown"),null,"d");
  expect(info()).toContain("Best chain");
  sheet.close();
  sheet.open(data);
  expect(host.querySelectorAll(".ch-stat")).toHaveLength(6);
  expect(host.querySelectorAll(".pi-nav")).toHaveLength(1);
  expect(host.querySelector(".ch-info")?.hasAttribute("hidden")).toBe(true);
  dom.window.close();
});
function openCharacter(header = testHeader({mode:"survival"})) {
  const {w,l,meter,host,dom} = setup(header);
  const back = vi.fn();
  const sheet = createCharacter(host,()=>"Locked",back);
  const data = characterData(w,l,meter,freshProgress());
  sheet.open(data);
  const button = (id:string) => host.querySelector<HTMLButtonElement>(`[data-show="${id}"]`)!;
  function press(code:string, options:KeyboardEventInit = {}) {
    const letter = code.startsWith("Key") ? code.slice(-1).toLowerCase() : null;
    const event = new dom.window.KeyboardEvent("keydown",{code,...options});
    sheet.key(event,KEYS.find(k=>k.code===code)?.action ?? null,letter);
  }
  function check(id:string) {
    expect(host.ownerDocument.activeElement?.getAttribute("data-show")).toBe(id);
    expect(host.ownerDocument.activeElement === button(id)).toBe(true);
    expect([...host.querySelectorAll<HTMLElement>('[aria-pressed=true]')].map(b=>b.dataset.show)).toEqual([id]);
    expect(host.querySelector(".ch-info h2")?.textContent).toBe(
      id === "compare" ? "Glass Meridian" : button(id).querySelector(".ch-item")!.textContent);
  }
  return {dom,host,sheet,back,data,button,press,check,w,l,meter};
}

it("releases the previous Character tree from the reused info panel on every close", () => {
  const {dom,host,sheet,back,press,check,button,w,l,meter} = openCharacter();
  const panel = host.querySelector<HTMLElement>(".ch-info")!;
  const inspected = vi.fn();
  sheet.root.addEventListener("character-inspect",inspected);
  back.mockImplementation(sheet.close);
  try {
    for (let i = 0; i < 5; i++) {
      if (i) {
        w.words.sessions[0]!.stats.done = i;
        sheet.open(characterData(w,l,meter,freshProgress()));
      }
      const body = host.querySelector<HTMLElement>(".ch-body")!;
      const footer = body.querySelector("footer")!;
      const exit = footer.querySelector<HTMLButtonElement>(".ch-back")!;
      const slot = button("slot1");
      const details = body.querySelector<HTMLButtonElement>(".pi-primary")!;
      expect(host.querySelectorAll(".ch-info")).toHaveLength(1);
      expect(panel.parentNode === body).toBe(true);
      expect(panel.hidden).toBe(true);
      expect(host.ownerDocument.activeElement === sheet.root).toBe(true);
      press("Tab");
      check("slot1");
      press("KeyD");
      expect(panel.querySelector("h2")?.textContent).toBe("Words");
      expect(panel.querySelector(".ch-line strong")?.textContent).toBe(i === 1 ? "1 word" : i+" words");
      press("Escape");
      expect(details.getAttribute("aria-expanded")).toBe("false");
      expect(panel.hidden).toBe(true);
      press("KeyC");
      check("compare");
      expect(back).toHaveBeenCalledTimes(i);
      if (i % 2) {
        press("Escape");
        expect(panel.hidden).toBe(true);
        expect(back).toHaveBeenCalledTimes(i);
        press("Escape");
      } else exit.click();

      // A detached body can still be reached through the reusable panel.
      const reachable = () => [body,footer,exit].map(node => panel.getRootNode().contains(node));
      expect.soft(reachable(), "close "+i).toEqual([false,false,false]);
      sheet.close();
      expect.soft(reachable(), "repeated close "+i).toEqual([false,false,false]);
      expect(sheet.isOpen).toBe(false);
      expect(back).toHaveBeenCalledTimes(i+1);
      inspected.mockClear();
      slot.dispatchEvent(new dom.window.Event("focus"));
      press("KeyD");
      expect(details.getAttribute("aria-expanded")).toBe("false");
      expect(inspected).not.toHaveBeenCalled();
      expect(panel.childNodes).toHaveLength(0);
    }
  } finally { sheet.close(); dom.window.close(); }
});

it.each(["Enter","Space"])("activates slot 1 with %s after Details, Escape, Tab to Compare and 1", activation => {
  const {dom,host,sheet,press,check} = openCharacter();
  try {
    const details = host.querySelector<HTMLButtonElement>(".ch-actions .pi-primary")!;
    details.focus();
    details.click();
    expect(details.getAttribute("aria-expanded")).toBe("true");
    press("Escape");
    expect(details.getAttribute("aria-expanded")).toBe("false");
    press("Tab");
    check("compare");
    press("Digit1");
    check("slot1");
    press(activation);
    check("slot1");
  } finally { sheet.close(); dom.window.close(); }
});

it.each(["Digit1","Digit2","Digit3","Digit4","Digit5","KeyC"])("focuses and pins %s once, even after previewing another slot", code => {
  const {dom,host,sheet,button,press,check} = openCharacter();
  try {
    press("Tab");
    if (code === "Digit1") press("Tab");
    const from = code === "Digit1" ? "slot2" : "slot1";
    const id = code === "KeyC" ? "compare" : "slot"+code.slice(-1);
    const target = button(id);
    const focus = vi.spyOn(target,"focus");
    const events:string[] = [];
    sheet.root.addEventListener("character-inspect",()=>events.push("inspect"));
    target.addEventListener("click",()=>events.push("click"),true);
    press(code,{repeat:true});
    check(from);
    expect(events).toEqual([]);
    press(code);
    check(id);
    expect(focus).toHaveBeenCalledWith({preventScroll:true});
    expect(events.splice(0)).toEqual(["inspect","click"]);
    button(from).dispatchEvent(new dom.window.PointerEvent("pointerenter"));
    expect(button(from).getAttribute("aria-pressed")).toBe("true");
    expect(host.ownerDocument.activeElement === target).toBe(true);
    button(from).dispatchEvent(new dom.window.PointerEvent("pointerleave"));
    check(id);
    expect(events.splice(0)).toEqual(["inspect","inspect"]);
    for (const key of [code,"Enter","Space"]) {
      press(key);
      check(id);
      expect(events.splice(0)).toEqual(["click"]);
      press(key,{repeat:true});
      expect(events).toEqual([]);
    }
  } finally { sheet.close(); dom.window.close(); }
});

it("keeps locked slots inspectable and resets navigation on reopening", () => {
  const {dom,host,sheet,back,data,press,check} = openCharacter(testHeader({mode:"survival",skillMode:"talisman"}));
  try {
    press("Digit4");
    check("slot4");
    expect(host.querySelector(".ch-info .ch-label")?.textContent).toBe("Slot 4 · Locked");
    press("Tab",{shiftKey:true});
    check("slot3");
    press("ArrowRight");
    check("slot4");
    press("ArrowLeft",{repeat:true});
    check("slot3");
    press("KeyD");
    expect(host.querySelector(".ch-info h2")?.textContent).toBe("Words");
    press("Escape");
    expect(host.querySelector(".ch-info")?.hasAttribute("hidden")).toBe(true);
    expect(back).not.toHaveBeenCalled();
    press("Escape");
    expect(back).toHaveBeenCalledOnce();
    sheet.close();
    sheet.open(data);
    expect(host.ownerDocument.activeElement === sheet.root).toBe(true);
    expect(host.querySelector('[aria-pressed=true]')).toBeNull();
    expect(host.querySelector(".ch-info")?.hasAttribute("hidden")).toBe(true);
    press("Tab");
    check("slot1");
  } finally { sheet.close(); dom.window.close(); }
});

it("shows player units in both totals and sources, including zero and singular counts", () => {
  const {w,l,meter,host,dom} = setup();
  Object.assign(w.words.sessions[0]!.stats, { keys:5, errors:1, strays:2, done:1 });
  meter.words = meter.cleanWords = 1;
  const data = characterData(w,l,meter);
  const sheet = createCharacter(host,()=>"Locked",vi.fn());
  const button = (id:string) => host.querySelector<HTMLButtonElement>(`[data-show="${id}"]`)!;
  const lines = () => [...host.querySelectorAll(".ch-info .ch-line")].map(row =>
    [...row.children].map(cell => cell.textContent).join(": "));
  try {
    sheet.open(data);
    button("Damage reduction").click();
    expect(host.querySelector(".ch-info")!.textContent).toContain("Iron Skin reduces damage");
    expect(lines()).toContain("Total: 0%");
    button("slot5").click();
    expect(lines()).toEqual(expect.arrayContaining(["Energy cost: 100 energy", "Base cooldown: No cooldown",
      "Skill bonus: 8%", "Formation damage bonus: 8%"]));
    button("slot2").click();
    expect(lines()).toContain("Base cooldown: " + data.current.slots[1]!.rows.baseCooldown!.total / 1000 + " s");
    sheet.key(new dom.window.KeyboardEvent("keydown"),null,"d");
    expect(lines()).toEqual(expect.arrayContaining(["Wrong keys: 1 key", "No matching word: 2 keys", "Error-free words: 1 word"]));
    for (const [label,amount] of [["Walk speed","5 m/s"],["Auto range","10 m"],["Auto interval","1.2 s"]] as const) {
      expect(button(label).querySelector("strong")!.textContent).toBe(amount);
      button(label).click();
      expect(lines()).toHaveLength(2);
      for (const line of lines()) expect(line.endsWith(": " + amount)).toBe(true);
    }
    expect(data.current.stats.speed).toMatchObject({total:5000,unit:"mm/s"});
    expect(data.current.stats.autoRange).toMatchObject({total:10000,unit:"mm"});
  } finally { sheet.close(); dom.window.close(); }
});
it("only reports complete five-word readings and retains ten", () => {
  const meter = new PaceMeter();
  const word = {type:"word-complete",text:"rise",responseMs:500,errors:0} as const;
  const feed = (n:number) => meter.onEvents(Array(n).fill(word));
  feed(4);
  expect(meter.recentPace()).toEqual([]);
  feed(51);
  expect(meter.recentPace()).toEqual(Array(10).fill(meter.wpm));
});
it("distinguishes a short tap from a hold, cancels on blur and avoids projected beasts", () => {
  const {dom,host,w,l,meter} = setup();
  const peek = createPeek(host);
  const h = new dom.window.KeyboardEvent("keydown",{code:"KeyH",key:"h"});
  peek.start(0,h);
  expect(peek.release(90)).toBe(h);
  peek.start(100,h);
  const frame = (now:number) => peek.frame(now,w,l,meter,1000,1000,()=>({x:90,y:260,visible:true}));
  frame(300);
  expect(peek.root.hidden).toBe(true);
  frame(410);
  expect(peek.root.hidden).toBe(false);
  expect(peek.root.querySelectorAll("strong")).toHaveLength(4);
  expect(peek.root.dataset.position).toBe("1");
  addBeast(w,"thiet-giap-tru");
  frame(420);
  expect(peek.root.dataset.position).not.toBe("1");
  expect(peek.release(600)).toBeUndefined();
  expect(peek.root.hidden).toBe(true);
  peek.start(800,h);
  peek.cancel();
  expect(peek.release(830)).toBeUndefined();
  dom.window.close();
});
