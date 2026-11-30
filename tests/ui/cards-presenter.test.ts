import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { FrameInfo } from "../../src/app/contracts";
import { createMatchRunner } from "../../src/app/match";
import { CARDS } from "../../src/content/data/cards";
import { cardDefsFor } from "../../src/content/data/talisman-cards";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { BaseCardId, CardId, World } from "../../src/content/types";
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

describe("557b: presenter wiring", () => {
  it("renders talisman offers and owned cards using the two dedicated and three reused icons", async () => {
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
        expect((button.children[0] as CardNode).src).toBe(`/assets/immortality-cultivation/ui/cards/${id}.webp`);
      }
      expect(button.title).toBe(cardDefsFor(w)[id]!.name + " · " + cardDescription(w, id));
    }
    w.cardOffer = { seat: 0, pick: 1, ids: ["talisman-seeker", "scribes-blessing", "talisman-pouch"], words: [{ wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" }], renewsThisBreak: 0 };
    const panel = createRunCards(doc.host as unknown as HTMLElement, () => {}, { seat: 0, world: () => w, gloss: () => null });
    await flush(); panel.frame(w, info);
    expect(doc.host.all(n => n.className === "ic-run-cards__card")).toHaveLength(3);
    expect(doc.host.all(n => n.className === "ic-run-cards__icon").map(n => (n as CardNode).src)).toEqual([
      manifest.icons["talisman-seeker"], manifest.icons["jade-dew"], manifest.icons["talisman-pouch"],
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
      expect(button.title).toContain(CARDS[id].name);
      expect(button.getAttribute("aria-label")).toContain(CARDS[id].name);
      expect(styles(button.children[0]!).transform).toBe(`scale(${CARD_ICON_SCALE[id]})`);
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
    expect(node(doc, "ic-wave__title").textContent).toBe("Next: Wave 2 / 6");
    expect(node(doc, "ic-wave").hidden).toBe(false);
    w.phase = "warning"; hud.frame(w, info); forecast.frame(w, info);
    expect(node(doc, "ic-wave").hidden).toBe(true);
    expect(node(doc, "ic-hud__wave").hidden).toBe(false);
    expect(node(doc, "ic-hud__wave").textContent).toBe("Wave 2 / 6");
    w.phase = "wave"; w.waves.index = 2; hud.frame(w, info); forecast.frame(w, info);
    expect(node(doc, "ic-wave").hidden).toBe(true);
    expect(node(doc, "ic-hud__wave").textContent).toBe("Wave 2 / 6");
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
