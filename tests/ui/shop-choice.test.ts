import { createRequire } from "node:module";
import { afterEach, describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { KeyAction } from "../../src/content/rules";
import { SHOP_MODE } from "../../src/content/rules";
import type { MatchMode, SimCommand } from "../../src/content/types";
import { buy, place, sell, upgrade } from "../../src/sim/shop";
import { createShopMode, shopItems } from "../../src/ui/shop-mode";
import { createShopStrip } from "../../src/ui/shop-strip";
import { makeWorld } from "../sim/combat-fixture";

/** What the brush marks is what Buy buys, a refusal reads as one, and Enter keeps its button. */
const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const cleanup: (() => void)[] = [];
afterEach(() => { while (cleanup.length) cleanup.pop()!(); });

function open(kind: "keyboard" | "mouse", options: { gold?: number; mode?: MatchMode; before?: (world: ReturnType<typeof makeWorld>["world"]) => void } = {}) {
  const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
  const host = dom.window.document.body as HTMLElement, doc = host.ownerDocument;
  const { world } = makeWorld({ phase: "prep", mode: options.mode });
  const wallet = world.economy.wallets[0]!;
  wallet.linhSa = 5000;
  options.before?.(world);
  wallet.linhSa = options.gold ?? 1000;
  const commands: SimCommand[] = [];
  let now = 1000;
  const sink = (c: SimCommand) => {
    commands.push(c);
    if (c.type === "buy") buy(world, c);
    if (c.type === "place") place(world, c);
    if (c.type === "upgrade") upgrade(world, c);
    if (c.type === "sell") sell(world, c);
  };
  const mode = kind === "keyboard" ? createShopMode(host, sink, 0, { now: () => now }) : null;
  const strip = mode ? null : createShopStrip(host, sink, 0, { now: () => now });
  const frame = () => (mode ?? strip)!.frame(world, {} as FrameInfo);
  frame();
  if (mode) mode.open(); else host.querySelector<HTMLElement>(".ic-shop-handle")!.click();
  frame();
  cleanup.push(() => { (mode ?? strip)!.dispose?.(); dom.window.close(); });
  const q = (selector: string) => host.querySelector<HTMLElement>(selector)!;
  return {
    world, wallet, commands, frame, doc, q, mode,
    item: (id: string) => q('[data-item="' + id + '"]'),
    buy: () => q("[data-action=buy]") as HTMLButtonElement,
    click(selector: string) { q(selector).click(); frame(); },
    key(action: KeyAction) { mode!.handleAction(action); frame(); },
    hover(id: string) { q('[data-item="' + id + '"]').dispatchEvent(new dom.window.MouseEvent("mouseenter")); },
    brushed: () => [...host.querySelectorAll<HTMLElement>(".ic-shop__item.is-chosen")].map(n => n.dataset.item),
    message: () => q(".ic-shop__msg").textContent,
    detail: () => q(".ic-shop__detail").textContent,
    active: () => (doc.activeElement as HTMLElement).dataset,
    wait(ms: number) { now += ms; frame(); },
  };
}
const inputs = ["keyboard", "mouse"] as const;

describe("fault 1: the brush stays on what Buy buys", () => {
  it.each(inputs)("%s: hovering changes the description only", input => {
    const s = open(input);
    s.hover("hoi-xuan-dan");
    expect(s.detail()).toContain("Restores 25% health over 2 s.");
    expect(s.brushed()).toEqual(["kiem-thung"]);
    s.buy().click(); s.frame();
    expect(s.commands).toEqual([]);
    expect(s.brushed()).toEqual(["kiem-thung"]);
    expect(s.buy().textContent).toContain("Place");
    s.buy().click(); s.frame();
    expect(s.commands).toEqual([{ type: "place", seat: 0, slot: 0, mech: "kiem-thung" }]);
  });

  it("mouse: Tab focus describes an item without moving the brush", () => {
    const s = open("mouse");
    for (const id of shopItems()) {
      s.item(id).focus(); s.frame();
      expect(s.active().item).toBe(id);
      expect(s.brushed()).toEqual(["kiem-thung"]);
    }
    expect(s.detail()).toContain("Blast radius: 3 m. Aim anywhere on the field. Auto-target: 14 m.");
  });

  it("keyboard: Tab focus moves the brush and Buy together, even while placing", () => {
    const s = open("keyboard");
    s.key("enter");
    s.item("hoi-xuan-dan").focus(); s.frame();
    expect(s.brushed()).toEqual(["hoi-xuan-dan"]);
    s.buy().click(); s.frame();
    expect(s.commands).toEqual([{ type: "buy", seat: 0, item: "hoi-xuan-dan" }]);
  });

  it.each(inputs)("%s: a built slot takes the brush to its own item and turns Buy off", input => {
    const s = open(input, { before: w => place(w, { type: "place", seat: 0, slot: 1, mech: "loi-phu-tru" }) });
    if (input === "keyboard") for (let i = 0; i < 3; i++) s.key("arrow-right"); else s.click("[data-item=hoi-xuan-dan]");
    s.commands.length = 0;
    s.click('[data-row="1"]');
    s.hover("kim-than-phu");
    expect(s.brushed()).toEqual(["loi-phu-tru"]);
    expect(s.buy().disabled).toBe(true);
    s.buy().click(); s.frame();
    expect(s.commands).toEqual([]);
  });
});

describe("fault 2: a refusal is said on the Shop's own line", () => {
  const pill = "[data-item=hoi-xuan-dan]";
  it.each(inputs)("%s: too little Gold", input => {
    const s = open(input, { gold: 12 });
    s.click(pill);
    expect(s.commands).toEqual([{ type: "buy", seat: 0, item: "hoi-xuan-dan" }]);
    expect(s.message()).toBe("Need 18 more Gold");
    expect(s.q(".ic-shop__msg").classList.contains("is-refused")).toBe(true);
    s.click("[data-item=phong-an-vong]");
    s.click('[data-row="1"]');
    expect(s.commands.at(-1)).toEqual({ type: "place", seat: 0, slot: 1, mech: "phong-an-vong" });
    expect(s.message()).toBe("Need 238 more Gold");
  });

  it.each(inputs)("%s: a full stack and a full pouch, before the price", input => {
    const s = open(input, { gold: 0, before: w => {
      for (let i = 0; i < 3; i++) buy(w, { type: "buy", seat: 0, item: "hoi-xuan-dan" });
      buy(w, { type: "buy", seat: 0, item: "loi-hoa-phu" });
    } });
    s.click(pill);
    expect(s.message()).toBe("Stack full");
    s.click("[data-item=kim-than-phu]");
    expect(s.message()).toBe("Pouch full");
    expect(s.commands).toHaveLength(2);
  });

  it.each(inputs)("%s: an upgrade beyond the wallet, and the plain line once it is paid", input => {
    const s = open(input, { gold: 5, before: w => place(w, { type: "place", seat: 0, slot: 0, mech: "kiem-thung" }) });
    s.click('[data-row="0"]');
    s.click("[data-action=upgrade]");
    expect(s.message()).toBe("Need 100 more Gold");
    s.click("[data-action=upgrade]");
    expect(s.commands).toEqual([{ type: "upgrade", seat: 0, slot: 0 }]);
    expect(s.message()).toBe("Need 100 more Gold");
    s.wallet.linhSa = 500; s.frame();
    s.click('[data-row="0"]');
    s.click("[data-action=upgrade]"); s.click("[data-action=upgrade]");
    expect(s.message()).toBe("Upgrade Sword stakes to level 2");
    expect(s.q(".ic-shop__msg").classList.contains("is-refused")).toBe(false);
  });
});

describe("fault 7: no free slot in the mouse Shop", () => {
  it.each(["survival", undefined] as const)("says so and turns the button off (%s)", mode => {
    const s = open("mouse", { mode, before: w => {
      const slots = mode ? [0, 1, 2] : [0, 2];
      for (const slot of slots) place(w, { type: "place", seat: 0, slot, mech: "kiem-thung" });
    } });
    s.click("[data-item=kiem-thung]");
    expect(s.message()).toBe("No free slot");
    expect(s.buy().disabled).toBe(true);
    // A built slot can still be opened to make room.
    s.click('[data-row="0"]');
    s.click("[data-action=sell]"); s.click("[data-action=sell]");
    s.click("[data-item=kiem-thung]");
    expect(s.message()).toBe("Choose an empty slot: Sword stakes");
    expect(s.buy().disabled).toBe(false);
  });
});

describe("fault 8: Enter twice on a keyboard Shop action", () => {
  const built = (gold = 1000) => {
    const s = open("keyboard", { gold, before: w => place(w, { type: "place", seat: 0, slot: 0, mech: "kiem-thung" }) });
    s.key("arrow-right"); s.key("arrow-right"); s.key("arrow-right"); s.key("arrow-up");
    expect(s.active().row).toBe("0");
    return s;
  };
  it("upgrades on the second Enter, then returns to the slot", () => {
    const s = built();
    s.q("[data-action=upgrade]").focus();
    s.key("enter");
    expect(s.active().action).toBe("upgrade");
    s.key("enter");
    expect(s.commands).toEqual([{ type: "upgrade", seat: 0, slot: 0 }]);
    expect(s.active().row).toBe("0");
  });
  it("keeps the button through the time limit, and asks again", () => {
    const s = built();
    s.q("[data-action=sell]").focus();
    s.key("enter");
    s.wait(SHOP_MODE.confirmMs + 1);
    expect(s.message()).toBe("");
    expect(s.active().action).toBe("sell");
    s.key("enter");
    expect(s.commands).toEqual([]);
    s.key("enter");
    expect(s.commands).toEqual([{ type: "sell", seat: 0, slot: 0 }]);
    s.frame();
    expect(s.active().item).toBe("hoi-xuan-dan");
  });
  it("still leaves on Escape", () => {
    const s = built();
    s.q("[data-action=upgrade]").focus();
    s.key("enter"); s.key("escape");
    expect(s.q(".ic-shopmode").hidden).toBe(true);
  });
});

it("names the two shelves for a screen reader and leaves the space beside Pouch empty", () => {
  const s = open("mouse");
  expect([...s.doc.querySelectorAll("[role=tab]")].map(n => [n.textContent, n.getAttribute("aria-label"), (n as HTMLElement).dataset.category])).toEqual([
    ["Escort", null, "mechanisms"], ["Pouch", null, "pills"],
  ]);
  s.item("loi-hoa-phu").click(); s.frame();
  expect(s.q("[aria-selected=true]").textContent).toBe("Pouch");
});

it("xg44 honors two fast Enters on Buy and Place before a redraw", () => {
  const s = open("keyboard");
  s.buy().focus();
  s.mode!.handleAction("enter");
  s.mode!.handleAction("enter");
  s.frame();
  expect(s.commands).toEqual([{ type:"place", seat:0, slot:0, mech:"kiem-thung" }]);
});

it("xg44 buys the new offer when ArrowRight and Enter beat the Buy redraw", () => {
  const s = open("keyboard");
  s.click('[data-category="pills"]');
  s.buy().focus();
  s.mode!.handleAction("arrow-right");
  s.mode!.handleAction("enter");
  s.frame();
  expect(s.commands).toEqual([{ type:"buy", seat:0, item:"kim-than-phu" }]);
});

it.each(inputs)("xg44 %s: hides key prompts but preserves quotes on both confirmation paths", input => {
  const s = open(input, { before: w => place(w, { type:"place", seat:0, slot:0, mech:"kiem-thung" }) });
  s.doc.documentElement.dataset.keyHints = "off";
  s.click('[data-row="0"]');
  expect(s.message()).not.toMatch(/= upgrade|- sell/);
  for (const action of ["upgrade", "sell"]) {
    const button = '[data-action="' + action + '"]';
    s.click(button);
    expect(s.message()).not.toMatch(/Press [=-]/);
    expect(s.message()).toContain("again to " + action);
    expect(s.message()).toContain("Gold");
    s.click(button);
  }
  expect(s.commands.map(c => c.type)).toEqual(["upgrade", "sell"]);
});

it("xg44 keeps the same sale quote when hints change mid-confirmation", () => {
  const s = open("keyboard", { before: w => place(w, { type:"place", seat:0, slot:0, mech:"kiem-thung" }) });
  s.click('[data-row="0"]');
  s.key("sell");
  const quote = s.message();
  expect(quote).toContain("Press - again");
  s.doc.documentElement.dataset.keyHints = "off";
  s.frame();
  expect(s.message()).not.toContain("Press -");
  expect(s.message()).toContain(quote!.slice(quote!.indexOf("refund")));
  s.doc.documentElement.dataset.keyHints = "on";
  s.frame();
  expect(s.message()).toBe(quote);
  s.key("sell");
  expect(s.commands).toEqual([{ type: "sell", seat: 0, slot: 0 }]);
});

it.each(inputs)("xg44 %s: toggles spoken key hints without dropping price or slot type", input => {
  const s = open(input);
  for (const mode of ["on", "off", "on"]) {
    s.doc.documentElement.dataset.keyHints = mode;
    s.frame();
    const label = s.item("hoi-xuan-dan").getAttribute("aria-label")!;
    expect(label.includes("Use with")).toBe(mode === "on");
    expect(label).toContain("Gold");
    expect(s.item("kiem-thung").getAttribute("aria-label")).toContain("Fits:");
  }
});
