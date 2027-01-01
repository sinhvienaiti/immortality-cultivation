import { createRequire } from "node:module";
import { afterEach, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createInputRouter } from "../../src/app/input-router";
import { createMatchRunner } from "../../src/app/match";
import type { SimCommand } from "../../src/content/types";
import { createShopMode } from "../../src/ui/shop-mode";
import { createShopStrip } from "../../src/ui/shop-strip";
import { testHeader } from "../sim/combat-fixture";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const cleanup: (() => void)[] = [];
afterEach(() => { while (cleanup.length) cleanup.pop()!(); });

function shop(ranked: boolean, gold: number, keymap: Record<string, string> = {}, survival = false) {
  const header = testHeader({ seed: ranked ? 1353 : 1, mode: survival ? "survival" : "heart" });
  const runner = createMatchRunner(ranked ? { ...header, shop: 2, stock: 2 } : header);
  const w = runner.world, wallet = w.economy.wallets[0]!;
  wallet.linhSa = gold;
  const { window } = new JSDOM("<!doctype html><body><button>Back</button></body>");
  const doc: Document = window.document;
  doc.documentElement.dataset.motion = "reduce";
  const back = doc.querySelector("button")!;
  back.focus();
  const commands: SimCommand[] = [];
  const send = (c: SimCommand) => { commands.push(c); expect(runner.send(c)).toBe(true); };
  const mode = createShopMode(doc.body, send, 0, { keymap: () => keymap, onOpen: () => strip.close() });
  const strip = createShopStrip(doc.body, send, 0, { mode });
  const router = createInputRouter(window, { command: send, local: input => runner.input(input) }, {
    seat: 0, keymap, shop: () => mode, canShop: () => true, origin: () => ({ x: 0, z: 0 }),
  });
  cleanup.push(() => { router.dispose(); mode.dispose(); strip.dispose(); window.close(); });
  const frame = () => {
    const events = runner.drain();
    for (const panel of [strip, mode]) {
      panel.onEvents(events, w);
      panel.frame(w, {} as FrameInfo);
    }
  };
  const press = (code: string, repeat = false) => {
    for (const type of ["keydown", "keyup"]) doc.activeElement!.dispatchEvent(new window.KeyboardEvent(type, {
      code, key: code === "Backquote" ? "`" : code, bubbles: true, cancelable: true, repeat,
    }));
  };
  const key = (code: string) => { press(code); frame(); };
  const q = (selector: string) => doc.querySelector<HTMLButtonElement>(
    (mode.isOpen ? "[data-ui=shop-mode] " : "[data-ui=shop-strip] ") + selector,
  )!;
  const click = (selector: string) => { q(selector).click(); frame(); };
  const state = () => ({
    disabled: q("[data-action=buy]").disabled, message: q(".ic-shop__msg").textContent,
    target: !!q("[data-target]"), armed: q(".ic-shop__item.is-chosen").getAttribute("aria-pressed"),
    refused: q(".ic-shop__msg").classList.contains("is-refused"),
  });
  frame();
  key(keymap.shop ?? "Backquote");
  expect(mode.isOpen).toBe(true);
  return { w, wallet, commands, runner, frame, doc, back, q, click, key, press, state };
}

const full = { disabled: true, message: "No free slot", target: false, armed: "false", refused: false };
const sword = '[data-offer="0"]';
const buy = "[data-action=buy]";

it.each([false, true])("matches the HUD after filling only the ground strips (ranked %s)", ranked => {
  const price = ranked ? 180 : 150;
  const s = shop(ranked, 2 * price);
  for (const slot of [0, 2]) {
    s.key("Enter");
    expect(s.doc.activeElement).toBe(s.q('[data-row="' + slot + '"]'));
    s.key("Enter");
    expect(s.commands.at(-1)).toEqual({ type: "place", seat: 0, slot, mech: "kiem-thung", ...(ranked ? { offer: 0 } : {}) });
    expect(s.w.mechanisms.slots[slot]!.rank).toBe(ranked ? "Epic" : undefined);
  }
  expect(s.state().message).toBe("Place Sword stakes · slot 3 (" + price + " Gold)");
  expect(s.q(".ic-shop__short").textContent).toBe("Need " + price + " more Gold");
  expect(s.w.mechanisms.slots[1]!.mech).toBeNull();
  const disabled = s.q(buy).disabled;
  s.key("Escape");
  expect(s.doc.activeElement).toBe(s.back);
  s.doc.querySelector<HTMLButtonElement>(".ic-shop-handle")!.click();
  expect(s.state()).toEqual(full);
  s.click("[data-action=close]");
  s.key("Backquote");
  expect(s.doc.activeElement).toBe(s.q(sword));
  expect.soft(s.state()).toEqual(full);
  expect.soft(disabled).toBe(true);
  s.click(buy);
  s.click(sword);
  expect.soft(s.state()).toEqual(full);
  s.press("Enter");
  s.press("Enter", true);
  s.key("Enter");
  expect.soft(s.commands.slice(2)).toEqual([]);
  expect(s.state()).toEqual(full);
  expect(s.doc.activeElement).toBe(s.q(sword));
  expect([s.wallet.linhSa, s.w.stats.linhSaSpent]).toEqual([0, 2 * price]);
});

it("keeps a valid hold when switching back to a full offer before redraw", () => {
  const s = shop(true, 360, { shop: "Home", "arrow-right": "End", enter: "NumpadEnter" });
  for (let i = 0; i < 4; i++) s.key("NumpadEnter");
  s.key("End");
  expect(s.q(buy).disabled).toBe(false);
  s.key("NumpadEnter");
  expect(s.commands[2]).toEqual({ type: "shop-hold", seat: 0, item: "loi-phu-tru", offer: 1 });
  s.press("ArrowLeft");
  s.press("NumpadEnter");
  s.key("NumpadEnter");
  expect.soft(s.commands.slice(3)).toEqual([]);
  expect(s.w.shop.stalls![0]!.held).toBe("loi-phu-tru");
  expect(s.wallet.linhSa).toBe(0);
  expect(s.state()).toEqual(full);
  expect(s.doc.activeElement).toBe(s.q(sword));
});

it.each([false, true])("allows upgrade, sale and immediate replacement from a full shop (ranked %s)", ranked => {
  const s = shop(ranked, 1000);
  const price = ranked ? 180 : 150;
  for (let i = 0; i < 4; i++) s.click(buy);
  s.key("ArrowRight");
  expect(s.q(buy).disabled).toBe(false);
  s.key("ArrowLeft");
  s.press("Enter"); s.key("Enter");
  expect.soft(s.state()).toEqual(full);
  s.key("ArrowDown");
  expect(s.doc.activeElement).toBe(s.q('[data-row="0"]'));
  expect(s.state().message).not.toBe("No free slot");
  s.key("Equal"); s.key("Equal");
  expect(s.w.mechanisms.slots[0]!.level).toBe(2);
  expect(s.wallet.linhSa).toBe(1000 - 2 * price - (ranked ? 54 : 105));
  s.click("[data-action=sell]"); s.click("[data-action=sell]");
  expect(s.wallet.linhSa).toBe(1000 - price);
  expect(s.q(buy).disabled).toBe(false);
  expect(s.doc.activeElement).toBe(s.q(sword));
  s.click(sword);
  s.click('[data-row="0"]');
  expect(s.commands.map(c => c.type)).toEqual(["place", "place", "upgrade", "sell", "place"]);
  expect(s.commands[4]).toEqual(s.commands[0]);
  expect(s.wallet.linhSa).toBe(1000 - 2 * price);
  expect(s.q(buy).disabled).toBe(true);
});

it.each([false, true])("disarms a placement when the last target is taken (Enter before redraw %s)", fast => {
  const s = shop(false, 1000);
  s.key("Enter"); s.key("Enter"); s.key("Enter");
  expect(s.q(sword).getAttribute("aria-pressed")).toBe("true");
  s.runner.send({ type: "place", seat: 0, slot: 2, mech: "kiem-thung" });
  if (fast) s.press("Enter");
  s.frame();
  expect(s.state()).toEqual(full);
  expect(s.doc.activeElement).toBe(s.q(sword));
  s.key("Enter");
  s.runner.send({ type: "sell", seat: 0, slot: 2 });
  s.frame();
  expect(s.state()).toMatchObject({ disabled: false, armed: "false", message: "" });
  expect(s.commands).toHaveLength(1);
});

it("blocks both post offers while ground strips are empty", () => {
  const s = shop(false, 1500);
  s.key("ArrowRight");
  for (let i = 0; i < 8; i++) s.key("Enter");
  s.key("ArrowRight");
  expect(s.state()).toEqual(full);
  s.key("ArrowLeft");
  expect(s.state()).toEqual(full);
  s.key("ArrowLeft");
  expect(s.q(buy).disabled).toBe(false);
  expect(s.commands).toHaveLength(4);
  expect(s.wallet.linhSa).toBe(300);
});

it("still buys a pill with all three escorts occupied", () => {
  const s = shop(false, 500, {}, true);
  for (let i = 0; i < 6; i++) s.key("Enter");
  s.key("ArrowRight");
  expect(s.state()).toEqual(full);
  s.click("[data-item=hoi-xuan-dan]");
  expect(s.commands[3]).toEqual({ type: "buy", seat: 0, item: "hoi-xuan-dan" });
  expect(s.wallet.linhSa).toBe(20);
});
