import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createInputRouter } from "../../src/app/input-router";
import type { FrameInfo } from "../../src/app/contracts";
import { createMatchRunner } from "../../src/app/match";
import { CARDS } from "../../src/content/data/cards";
import { cardDefsFor } from "../../src/content/data/talisman-cards";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import type { BaseCardId, CardId, SkillSet, World } from "../../src/content/types";
import { createLocal } from "../../src/local/index";
import { createHud } from "../../src/ui/hud";
import { CARD_ICON_SCALE, cardDescription, cardIconId, createRunCards, TALISMAN_CARD_ICON_FALLBACK } from "../../src/ui/run-cards";
import { createWaveCard } from "../../src/ui/wave-card";
import { testHeader } from "../local/fakes";
import { TestDocument, TestNode } from "./word-fx-dom";

class CardNode extends TestNode {
  get lastChild() { return this.children.at(-1) ?? null; }
  private source = "";
  onload?: () => void;
  private readonly listeners = new Map<string, () => void>();
  set src(value: string) { this.source = value; queueMicrotask(() => this.onload?.()); }
  get src(): string { return this.source; }
  addEventListener(name: string, callback: () => void): void { this.listeners.set(name, callback); }
  fire(name: string): void { this.listeners.get(name)?.(); }
  querySelector(selector: string): CardNode | null {
    return this.find(n => selector.startsWith(".") ? n.className.split(" ").includes(selector.slice(1)) : n.dataset.ownedCard === selector.match(/data-owned-card="([^"]+)"/)?.[1]) as CardNode ?? null;
  }
  override getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
}
class CardDocument extends TestDocument {
  host = new CardNode(this, "main");
  override createElement(tag: string) { return new CardNode(this, tag); }
  createElementNS(_namespace: string, tag: string) { return this.createElement(tag); }
  querySelector(selector: string) { return this.host.querySelector(selector); }
  querySelectorAll() { return []; }
}
const styles = (node: TestNode) => node.style as unknown as CSSStyleDeclaration;
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const info = { local: createLocal(0, stage, 1000), now: 0, dt: 1 / 60, worldDt: 1 / 60, alpha: 0 } satisfies FrameInfo;
const world = (): World => createMatchRunner(testHeader({ mode: "survival" }), stage).world;
const node = (doc: CardDocument, cls: string) => doc.host.find(n => n.className.split(" ").includes(cls)) as CardNode;

beforeAll(() => vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/cards/manifest.json", "utf8")) }))));
afterAll(() => vi.unstubAllGlobals());

describe("cards for one skill family name the player's own skills", () => {
  const four = (skills: SkillSet): World => createMatchRunner(testHeader({ mode: "survival", loadout: { guard: "ward", tamPhap: "kiem-tam", skills } }), stage).world;
  const texts = (w: World) => Object.fromEntries((["piercing-thread", "lotus-ward", "tide-crescent", "heaven-seal", "echo-thread"] as const).map(id => [id, cardDescription(w, id)]));
  it("in the default four", () => {
    expect(texts(four(DEFAULT_SKILLS))).toMatchObject({
      "lotus-ward": "Sword Ward: +1 block and stronger knockback.",
      "tide-crescent": "Crescents and Frost Lance: +12% damage and −1 s cooldown.",
      // Myriad Swords never grows: no radius promised.
      "heaven-seal": "Myriad Swords: +15% damage.",
    });
  });
  it("in slots of the player's choice, and with both energy skills", () => {
    const moved = texts(four(["hoi-kiem-ho-than", "van-kiem", "nhat-tuyen-xuyen-van", "frost-lance"]));
    expect(moved).toEqual({
      "piercing-thread": "Cloudpiercer: +15% damage and +2 m range.", "echo-thread": "Cloudpiercer echoes after 0.3 s for 40% damage.",
      "lotus-ward": "Sword Ward: +1 block and stronger knockback.", "tide-crescent": "Frost Lance: +12% damage and −1 s cooldown.", "heaven-seal": "Myriad Swords: +15% damage.",
    });
    expect(Object.values(moved).join()).not.toMatch(/Slot/);
    expect(cardDescription(four(["thien-ha-kiem-vu", "lac-kiem-tran", "frost-lance", "nguyet-nhan-lien-hoan"]), "heaven-seal")).toBe("Celestial Sword Rain: +15% damage and +1.5 m radius.");
    expect(cardDescription(four(["thien-ha-kiem-vu", "lac-kiem-tran", "frost-lance", "nguyet-nhan-lien-hoan"]), "tide-crescent")).toBe("Swordfall, Frost Lance and Crescents: +12% damage and −1 s cooldown.");
    expect(cardDescription(four(["thien-ha-kiem-vu", "van-kiem", "frost-lance", "nguyet-nhan-lien-hoan"]), "heaven-seal")).toBe("Celestial Sword Rain and Myriad Swords: +15% damage. Celestial Sword Rain: +1.5 m radius.");
  });
  it("shows them on the card and in the HUD; older matches keep the slot texts", async () => {
    const doc = new CardDocument(), w = four(DEFAULT_SKILLS); w.phase = "break"; w.waves.index = 1; w.cards!.owned.push("tide-crescent");
    w.cardOffer = { seat: 0, pick: 1, ids: ["heaven-seal", "iron-skin", "lotus-ward"], words: [{ wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" }], renewsThisBreak: 0 };
    const panel = createRunCards(doc.host as unknown as HTMLElement, () => {}, { seat: 0, world: () => w, gloss: () => null }), hud = createHud(doc.host as unknown as HTMLElement, 0);
    await flush(); panel.frame(w, info); hud.frame(w, info); await flush(); hud.frame(w, info);
    expect(node(doc, "ic-run-cards__description").textContent).toBe("Myriad Swords: +15% damage.");
    expect((node(doc, "ic-hud__cards").children[0] as CardNode).getAttribute("aria-description")).toContain("Crescents and Frost Lance: +12% damage");
    panel.dispose(); hud.dispose();
    expect(cardDescription(world(), "tide-crescent")).toBe("Slot 4: +12% damage and −1 s cooldown.");
  });
});

describe("557b: presenter wiring", () => {
  it("starts each offer on the dialog, cycles once per key and claims only a typed word", async () => {
    const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
    const dom = new JSDOM('<body><button class="ic-shop-handle">Shop</button></body>');
    dom.window.HTMLCanvasElement.prototype.getContext = () => null;
    const doc: Document = dom.window.document;
    const w = world(), send = vi.fn(), speak = vi.fn();
    w.phase = "break";
    w.cardOffer = { seat: 0, pick: 1, renewsThisBreak: 0, ids: ["jade-dew", "iron-skin", "swift-brush"],
      words: [{ wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" }] };
    const panel = createRunCards(doc.body, send, { seat: 0, world: () => w, gloss: () => null, speak });
    const router = createInputRouter(dom.window, { command: send, local: vi.fn() }, {
      seat: 0, origin: () => ({ x: 0, z: 0 }), cards: () => panel,
      intercept: event => panel.isOpen && panel.handleKey(event),
    });
    const press = (code: string, shiftKey = false, repeat = false) => {
      const key = code === "Space" ? " " : code.startsWith("Key") ? code.slice(3).toLowerCase() : code;
      const event = new dom.window.KeyboardEvent("keydown", { key, code, shiftKey, repeat, bubbles: true, cancelable: true });
      doc.activeElement!.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    };
    try {
      await flush();
      panel.frame(w, info);
      const root = doc.querySelector<HTMLElement>(".ic-run-cards")!;
      expect(doc.activeElement).toBe(root);
      expect(typeof panel.handleKey).toBe("function");
      press("Enter"); press("Space");
      expect(doc.activeElement).toBe(root);
      const cards = root.querySelectorAll<HTMLElement>(".ic-run-cards__card");
      expect(root.querySelector(".ic-run-cards__front .pi-corners")).toBeNull();
      expect(root.querySelectorAll(".ic-run-cards__rarity .ic-run-cards__seeds")).toHaveLength(3);
      for (const code of ["Tab", "ArrowRight", "ArrowDown", "ShiftTab", "ArrowLeft", "ArrowUp"]) {
        root.focus();
        const back = ["ShiftTab", "ArrowLeft", "ArrowUp"].includes(code);
        for (const i of back ? [2, 1, 0, 2] : [0, 1, 2, 0]) {
          press(code === "ShiftTab" ? "Tab" : code, code === "ShiftTab");
          expect(doc.activeElement).toBe(cards[i]);
        }
      }
      expect(speak).not.toHaveBeenCalled();
      w.tick += 200;
      press("Enter"); press("Enter", false, true);
      press("Tab"); press("Space"); press("Space", false, true);
      cards[1]!.click();
      panel.frame(w, info);
      expect(doc.activeElement).toBe(cards[1]);
      expect(speak.mock.calls).toEqual([["flame"], ["river"], ["stone"]]);
      expect(send).not.toHaveBeenCalled();
      w.cardOffer.renewsThisBreak++;
      panel.frame(w, info);
      expect(doc.activeElement).toBe(root);
      w.tick += 200;
      press("Tab"); press("KeyX");
      for (const letter of "STON") press("Key" + letter);
      expect(send).not.toHaveBeenCalled();
      press("KeyE");
      expect(send).toHaveBeenCalledExactlyOnceWith({ type: "card", seat: 0, pick: 1, choice: "iron-skin" });
    } finally { router.dispose(); panel.dispose(); dom.window.close(); }
  });

  it("renders talisman offers and owned cards using the five dedicated icons", async () => {
    const doc = new CardDocument(), runner = createMatchRunner(testHeader({ mode: "survival", skillMode: "talisman" })), w = runner.world;
    w.phase = "break";
    const ids = Object.keys(TALISMAN_CARD_ICON_FALLBACK) as CardId[];
    w.cards!.owned.push(...ids);
    const hud = createHud(doc.host as unknown as HTMLElement, 0);
    hud.frame(w, info); await flush(); hud.frame(w, info);
    const manifest = JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/cards/manifest.json", "utf8"));
    const row = node(doc, "ic-hud__cards"); expect(row.children).toHaveLength(5);
    for (const button of row.children as CardNode[]) {
      const id = button.dataset.ownedCard as CardId;
      expect((button.children[0] as CardNode).src).toBe(manifest.icons[cardIconId(id)]);
      if (id === "talisman-pouch" || id === "talisman-seeker") {
        expect((button.children[0] as CardNode).src).toMatch(new RegExp("/cards/(crystal/)?" + id + "[.]webp$"));
      }
      expect(button.title).toBeFalsy();
      expect(button.getAttribute("aria-description")).toBe(cardDescription(w, id));
    }
    w.cardOffer = { seat: 0, pick: 1, ids: ["talisman-seeker", "scribes-blessing", "talisman-pouch"], words: [{ wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" }], renewsThisBreak: 0 };
    const panel = createRunCards(doc.host as unknown as HTMLElement, () => {}, { seat: 0, world: () => w, gloss: () => null });
    await flush(); panel.frame(w, info);
    expect(doc.host.all(n => n.className === "ic-run-cards__card")).toHaveLength(3);
    expect(doc.host.all(n => n.className === "ic-run-cards__icon").map(n => (n as CardNode).src)).toEqual([
      manifest.icons["talisman-seeker"], manifest.icons["scribes-blessing"], manifest.icons["talisman-pouch"],
    ]);
    expect(node(doc, "ic-run-cards__description").textContent).toBe(cardDescription(w, "talisman-seeker"));
    panel.dispose(); hud.dispose();
  });
  it.each([[1280, 720, 40], [1920, 1080, 53]])("labels and sizes actual HUD cells, supports hover/focus, wraps and groups stacks at %i × %i", async (width, height, cell) => {
    const doc = new CardDocument(); Object.assign(doc.defaultView, { innerWidth: width, innerHeight: height });
    const w = world(); w.phase = "break"; w.waves.index = 1;
    const ids = Object.keys(CARDS).slice(0, 8) as BaseCardId[];
    w.cards!.owned.push(...ids, ids[0]!);
    const hud = createHud(doc.host as unknown as HTMLElement, 0);
    hud.frame(w, info); await flush(); hud.frame(w, info);
    const row = node(doc, "ic-hud__cards");
    expect(row.dataset.ui).toBe("owned-cards"); expect(row.hidden).toBe(false);
    expect(row.children).toHaveLength(8);
    expect(styles(row).getPropertyValue("--card-cell")).toBe(cell + "px");
    for (const button of row.children as CardNode[]) {
      const id = button.dataset.ownedCard as BaseCardId;
      expect(button.title).toBeFalsy();
      expect(button.getAttribute("aria-label")).toContain(CARDS[id].name);
      const image = button.children[0] as CardNode;
      const framed = ["wide-sky-volley", "piercing-thread", "tide-crescent", "heaven-seal", "lotus-ward"].includes(id)
        && !image.src.includes("/crystal/");
      expect(styles(image).transform).toBe(`scale(${framed ? 1.24 : CARD_ICON_SCALE[id]})`);
      if (framed) expect(styles(image).clipPath).toBe("circle(35%)");
      for (const event of ["mouseenter", "focus", "click"]) {
        button.fire(event);
        const detail = node(doc, "ic-hud__card-detail");
        expect(detail.hidden).toBe(false); expect(detail.textContent).toContain(CARDS[id].name);
        button.fire(event === "mouseenter" ? "mouseleave" : "blur"); expect(detail.hidden).toBe(true);
      }
    }
    expect(row.children[0]!.textContent).toContain("2");
    hud.dispose();
  });

  it("shows only the forecast in the break, then only the correct combat label", () => {
    const doc = new CardDocument(), w = world();
    const hud = createHud(doc.host as unknown as HTMLElement, 0), forecast = createWaveCard(doc.host as unknown as HTMLElement);
    w.waves.index = 1; w.phase = "break";
    hud.frame(w, info); forecast.frame(w, info);
    expect(node(doc, "ic-hud__wave").hidden).toBe(true);
    expect(node(doc, "ic-wave").getAttribute("aria-label")).toContain("Wave 2 of 6");
    expect(node(doc, "ic-wave__num").textContent).toBe("2");
    expect(node(doc, "ic-wave").hidden).toBe(false);
    w.phase = "warning"; hud.frame(w, info); forecast.frame(w, info);
    expect(node(doc, "ic-wave").hidden).toBe(true);
    expect(node(doc, "ic-hud__wave").hidden).toBe(false);
    expect(node(doc, "ic-hud__wave").textContent).toBe("Wave 2 of 6");
    w.phase = "wave"; w.waves.index = 2; hud.frame(w, info); forecast.frame(w, info);
    expect(node(doc, "ic-wave").hidden).toBe(true);
    expect(node(doc, "ic-hud__wave").textContent).toBe("Wave 2 of 6");
    hud.dispose(); forecast.dispose();
  });

  it.each([false, true])("keeps unpicked DOM cards alive for their fade, with no reappearance (reduced=%s)", async reduced => {
    const doc = new CardDocument(), w = world(); w.phase = "break";
    w.cardOffer = { seat: 0, pick: 1, ids: ["deep-incantation", "piercing-thread", "iron-skin"], words: [{ wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" }], renewsThisBreak: 0 };
    const panel = createRunCards(doc.host as unknown as HTMLElement, () => {}, { seat: 0, world: () => w, gloss: () => ({ vi: "sông", ipa: "" }), reduced: () => reduced });
    await flush(); panel.frame(w, info);
    const cells = doc.host.all(n => n.className === "ic-run-cards__card");
    expect(cells).toHaveLength(3);
    expect(styles(node(doc, "ic-run-cards__icon")).transform).toBe(`scale(${CARD_ICON_SCALE["deep-incantation"]})`);
    expect(node(doc, "ic-run-cards__gloss").textContent).toBe("sông");
    w.tick = 100; w.cardOffer = undefined;
    panel.onEvents([{ type: "card-pick", tick: w.tick, seat: 0, pick: 1, id: "deep-incantation", wordId: "river" }], w);
    const end = reduced ? 9 : 18;
    let previous = 1;
    for (let elapsed = 0; elapsed < end; elapsed++) {
      w.tick = 100 + elapsed; panel.frame(w, info);
      expect(node(doc, "ic-run-cards").hidden).toBe(false);
      const opacity = Number(styles(cells[1]!).opacity);
      expect(opacity).toBeGreaterThan(0); expect(opacity).toBeLessThanOrEqual(previous); previous = opacity;
      if (reduced) expect(styles(cells[1]!).transform).toBe("none");
    }
    w.tick = 100 + end; panel.frame(w, info);
    if (reduced) expect(node(doc, "ic-run-cards").hidden).toBe(true);
    else expect(styles(cells[1]!).opacity).toBe("0");
    for (const elapsed of [24, 60, 600]) { w.tick = 100 + elapsed; panel.frame(w, info); expect(node(doc, "ic-run-cards").hidden).toBe(true); }
    panel.dispose();
  });
});

it("xg43 respects swapped erase and listen keys during a card offer", async () => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const dom = new JSDOM("<body></body>");
  dom.window.HTMLCanvasElement.prototype.getContext = () => null;
  const doc: Document = dom.window.document;
  const w = world(), send = vi.fn(), speak = vi.fn();
  w.phase = "break";
  w.cardOffer = { seat: 0, pick: 1, renewsThisBreak: 0, ids: ["jade-dew", "iron-skin", "swift-brush"],
    words: [{ wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" }] };
  const keymap = { backspace: "Enter", enter: "Backspace" };
  const panel = createRunCards(doc.body, send, { seat: 0, world: () => w, gloss: () => null, speak, keymap: () => keymap });
  const router = createInputRouter(dom.window, { command: send, local: vi.fn() }, {
    seat: 0, keymap, origin: () => ({ x: 0, z: 0 }), cards: () => panel,
    intercept: event => panel.isOpen && panel.handleKey(event),
  });
  const press = (code: string, key = code) => doc.activeElement!.dispatchEvent(
    new dom.window.KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true }));
  try {
    await flush();
    panel.frame(w, info);
    w.tick += 200;
    press("Tab"); press("KeyR", "r"); press("Enter");
    panel.frame(w, info);
    expect(speak).not.toHaveBeenCalled();
    expect(doc.querySelector(".ic-run-cards__spoken")!.textContent).toBe("");
    expect(doc.querySelector(".ic-run-cards__buffer")!.textContent).toContain("Enter to erase");
    press("Backspace");
    expect(speak).toHaveBeenCalledExactlyOnceWith("river");
    expect(send).not.toHaveBeenCalled();
  } finally { router.dispose(); panel.dispose(); dom.window.close(); }
});

it("xg44 updates card hints in place after the accessibility switch changes", async () => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const dom = new JSDOM("<body></body>");
  dom.window.HTMLCanvasElement.prototype.getContext = () => null;
  const doc: Document = dom.window.document;
  const w = world();
  w.phase = "break";
  w.cardOffer = { seat: 0, pick: 1, renewsThisBreak: 0, ids: ["jade-dew", "iron-skin", "swift-brush"],
    words: [{ wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" }] };
  const panel = createRunCards(doc.body, vi.fn(), { seat: 0, world: () => w, gloss: () => null });
  try {
    await flush();
    panel.frame(w, info);
    w.tick += 200;
    const hint = doc.querySelector(".ic-run-cards__hint")!;
    const buffer = doc.querySelector(".ic-run-cards__buffer")!;
    for (const mode of ["on", "off", "on"]) {
      doc.documentElement.dataset.keyHints = mode;
      panel.frame(w, info);
      expect(hint.textContent).toContain("Type a word");
      expect(hint.textContent!.includes("Enter")).toBe(mode === "on");
      expect(buffer.textContent!.includes("Esc")).toBe(mode === "on");
      expect(doc.querySelector("[data-card]")!.getAttribute("aria-label")!.includes("Press Enter")).toBe(mode === "on");
    }
  } finally { panel.dispose(); dom.window.close(); }
});
