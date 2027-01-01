import { waitForReady } from "../limits";
import { describe, expect, it, vi } from "vitest";
import { createInputRouter, type KeyPanel } from "../../src/app/input-router";
import { createMatchRunner } from "../../src/app/match";
import { CARDS } from "../../src/content/data/cards";
import { SIM } from "../../src/content/rules";
import { BATTLE_HUD_CSS } from "../../src/ui/styles/battle-hud";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { CardOffer, SimCommand } from "../../src/content/types";
import { checkWaves } from "../../src/sim/waves";
import { CARD_DESCRIPTION, CARD_EXIT, CARD_REVEAL, CARD_REVEAL_TICKS, RunCardsInput, cardRenewState, cardRevealAt, createRunCards, runCardsLayout, type CardArtManifest } from "../../src/ui/run-cards";
import type { FrameInfo } from "../../src/app/contracts";
import { TestDocument, TestNode } from "./word-fx-dom";
import { testHeader } from "../local/fakes";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const offer = (renewsThisBreak = 0): CardOffer => ({ seat: 0, pick: 1,
  ids: ["jade-dew", "piercing-thread", "iron-skin"],
  words: [{ wordId: "river", text: "river" }, { wordId: "stone", text: "stone" }, { wordId: "flame", text: "flame" }], renewsThisBreak });

function type(input: RunCardsInput, text: string, tick: number, renew = true) {
  return [...text].flatMap(letter => { const command = input.letter(letter, tick, renew); return command ? [command] : []; });
}

describe("wave card layout and art (557)", () => {
  const cardCss = readFileSync("src/ui/run-cards.css", "utf8");

  it("keeps the card dialog above the bar and uses Cloud Glass focus and motion", () => {
    const bar = readFileSync("src/ui/ban-quyet.ts", "utf8");
    const skillLayer = Number(bar.match(/\.ic-bq\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    const offerLayer = Number(cardCss.match(/\.ic-overlay:has\(\.ic-run-cards:not\(\[hidden\]\)\)\s*\{\s*z-index:\s*(\d+)/)?.[1]);
    expect(offerLayer).toBeGreaterThan(skillLayer);
    expect(cardCss).toContain("var(--cg-focus)");
    expect(cardCss).toContain("var(--cg-card-shade)");
    expect(cardCss).toContain("overflow-wrap:anywhere");
    expect(cardCss).toContain("data-reduced=true");
  });

  it.each([[1280,720],[1366,768],[1920,1080],[2560,1080],[800,600]])("fits the intro and three cards at %i × %i", (width,height) => {
    const maxTop = Number(BATTLE_HUD_CSS.match(/--top-edge:clamp\([^)]*,\s*(\d+)px\)/)?.[1]);
    const button = Number(BATTLE_HUD_CSS.match(/\.kit-qs__bar \.kit-qs__corner\s*\{[^}]*height:(\d+)px/)?.[1]);
    for (const zoom of [1,1.5]) {
      const layout = runCardsLayout(width,height,zoom);
      expect(layout.positions).toHaveLength(3);
      expect(layout.positions[0]!.x).toBeGreaterThan(width * .26);
      for (const p of layout.positions) {
        expect(p.x + layout.cardWidth * 1.02).toBeLessThan(width);
        expect(p.y).toBeGreaterThan(maxTop + button);
        expect(p.y + layout.cardHeight + 65).toBeLessThan(height);
      }
      expect(layout.gap).toBeGreaterThan(layout.cardWidth * .04);
    }
  });

  it("uses 39 base icons plus five dedicated talisman icons without legacy frames", () => {
    const CARD_ART = JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/cards/manifest.json", "utf8")) as CardArtManifest;
    expect(Object.keys(CARD_ART.icons).sort()).toEqual([...Object.keys(CARDS), "talisman-pouch", "talisman-seeker", "scribes-blessing", "afterglow-blades", "insight-resonance"].sort());
    for (const def of Object.values(CARDS)) {
      expect(existsSync(resolve("public" + CARD_ART.icons[def.id as keyof typeof CARDS]))).toBe(true);
      expect(CARD_DESCRIPTION[def.id as keyof typeof CARDS]).toBeTruthy();
      expect(CARD_ART.sources[def.id]).toBeTruthy();
    }
    const presenter = readFileSync("src/ui/run-cards.ts","utf8");
    expect(presenter).not.toMatch(/\.(frames|auras|back)\b/);
  });

  it.each(["tide-crescent", "glass-meridian", "talisman-pouch", "scholars-echo", "heaven-seal", "talisman-seeker"])("ships crystal art or the approved 629i bytes for %s", id => {
    const art = JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/cards/manifest.json", "utf8"));
    if (art.icons[id].includes("/crystal/")) {
      expect(art.icons[id]).toBe(`/assets/immortality-cultivation/ui/cards/crystal/${id}.webp`);
      expect(art.sources[id]).toBe(`art-src/ui/icons-crystal-v1/cards/${id}.v1-try1.png`);
      expect(readFileSync("public" + art.icons[id]).toString("ascii", 8, 12)).toBe("WEBP");
      return;
    }
    expect(art.icons[id]).toBe(`/assets/immortality-cultivation/ui/cards/${id}.webp`);
    expect(art.sources[id]).toBe(`art-src/ui/card-icons-v2/${id}.final.webp`);
    const shipped = readFileSync("public" + art.icons[id]);
    expect(shipped.equals(readFileSync(art.sources[id]))).toBe(true);
  });

  it("keeps the pouch HUD path and ships the approved Mortal B at 128 square", () => {
    const path = "public/assets/immortality-cultivation/ui/hud-wings/talisman-mortal.v7.png";
    const png = readFileSync(path);
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([128, 128]);
    expect(readFileSync("src/ui/talisman-pouch.ts", "utf8")).toContain('WINGS_ART + "talisman-mortal.v7.png"');
    expect(readFileSync(path.replace(/\.png$/, ".prompt.txt"), "utf8")).toContain("art-src/ui/talismans-v8-mortal-hud/mortal-hud-b.v1-alpha.png");
  });

  it("preserves the input window with 420 ms flips staggered by 80 ms", () => {
    expect(runCardsLayout(1920,1080)).toMatchObject({cardWidth:392,cardHeight:574,gap:52,top:256});
    expect(CARD_REVEAL_TICKS).toBe(50);
    expect(cardRevealAt(0,0)).toEqual({ rise:14, turn:180 });
    expect(cardRevealAt(250,0).rise).toBe(0);
    expect(cardRevealAt(460,0).turn).toBeCloseTo(90);
    expect(cardRevealAt(330,1).turn).toBe(180);
    expect(cardRevealAt(830,2).turn).toBe(0);
    expect(cardRevealAt(0, 0, true)).toMatchObject({ rise: 0, turn: 0 });
  });
});

describe("view-owned typing (557)", () => {
  const withWords = (...texts: [string, string, string]): CardOffer => ({
    ...offer(), words: texts.map(text => ({ wordId: text, text })) as unknown as CardOffer["words"],
  });

  it("highlights all three card candidates at ne, retaining them after a mistake", async () => {
    class CardNode extends TestNode {
      onload: (() => void) | null = null;
      set src(_value: string) { this.onload?.(); }
      get lastChild() { return this.children.at(-1); }
      addEventListener() {}
      querySelector(selector: string) { return this.find(node => node.className === selector.slice(1)); }
    }
    class CardDocument extends TestDocument {
      override createElement(tag: string) { return new CardNode(this, tag); }
      querySelector() { return null; }
    }
    const manifest = JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/cards/manifest.json", "utf8")) as CardArtManifest;
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => manifest })));
    const header = testHeader({ mode: "survival" }), world = createMatchRunner(header, stage).world;
    world.cardOffer = withWords("new", "need", "nerve");
    const doc = new CardDocument(), host = doc.createElement("div"), send = vi.fn();
    const panel = createRunCards(host as unknown as HTMLElement, send, { seat: 0, world: () => world, gloss: () => null });
    const frame = () => panel.frame(world, { alpha: 0 } as FrameInfo);
    const cards = () => host.all(node => node.className === "ic-run-cards__card");
    try {
      await waitForReady(() => { frame(); expect(cards()).toHaveLength(3); });
      expect(host.find(n => n.classList.contains("ic-run-cards__buffer"))!.textContent).toBe("Opening…");
      expect(cards()[0]!.getAttribute("aria-label")).toContain("Defense");
      expect(cards()[0]!.find(n => n.classList.contains("ic-run-cards__value"))!.textContent).toBe("12%");
      world.tick += CARD_REVEAL_TICKS + CARD_REVEAL.lockTicks;
      panel.handleLetter("n"); panel.handleLetter("e"); frame();
      expect(cards().map(node => node.dataset.highlight)).toEqual(["true", "true", "true"]);
      panel.handleLetter("x"); frame();
      expect(cards().map(node => node.dataset.highlight)).toEqual(["true", "true", "true"]);
      const status = host.find(node => node.classList.contains("ic-run-cards__buffer"))!;
      expect(status.textContent).toBe("Backspace to erase · Esc to clear");
      expect(status.getAttribute("aria-live")).toBe("polite");
      const spoken = host.find(n => n.classList.contains("ic-run-cards__spoken"))!;
      expect(spoken.textContent).toBe("ne");
      expect(spoken.getAttribute("aria-live")).toBe("polite");
      const letters = (n: TestNode, cls: string) => n.all(l => l.classList.contains(cls)).map(l => l.textContent).join("");
      expect(cards().map(n => letters(n, "is-done"))).toEqual(["ne","ne","ne"]);
      expect(cards().map(n => letters(n, "is-error"))).toEqual(["w","e","r"]);
      expect(letters(host,"is-next")).toBe("wer");
      panel.handleAction("escape"); frame();
      expect(letters(host,"is-error")).toBe("");
      panel.handleLetter("x"); frame();
      expect(letters(host,"is-error")).toBe("nnn");
      for (const [prefix, next] of [["pa","s"],["re","n"]] as const) {
        panel.handleAction("escape");
        for (const ch of prefix) panel.handleLetter(ch);
        frame();
        expect(letters(host,"is-done")).toBe(prefix);
        expect(letters(host,"is-next")).toBe(next);
        expect(cards().every(c => c.dataset.muted === "true")).toBe(true);
        panel.handleLetter("x"); frame();
        expect(letters(host,"is-error")).toBe("");
        panel.handleAction("backspace"); frame();
        expect(letters(host,"is-done")).toBe(prefix[0]);
      }
      panel.handleAction("escape");
      panel.handleLetter("n"); panel.handleLetter("e"); frame();
      expect(send).not.toHaveBeenCalled();
      panel.handleLetter("r"); frame();
      expect(cards().map(n => n.dataset.muted)).toEqual(["true","true","false"]);
      expect(cards().map(n => n.dataset.highlight)).toEqual(["false","false","true"]);
      expect(cards().map(n => letters(n,"is-next"))).toEqual(["","","v"]);
      panel.handleLetter("x"); frame();
      expect(cards().map(n => letters(n,"is-error"))).toEqual(["","","v"]);
      panel.handleAction("backspace");
      panel.handleLetter("w");
      expect(send).toHaveBeenCalledExactlyOnceWith({ type: "card", seat: 0, pick: 1, choice: "jade-dew" });
      const intro = host.find(n => n.classList.contains("ic-run-cards__intro"))!;
      expect(intro.hidden).toBe(false);
      world.cardOffer = undefined;
      panel.onEvents([{ type: "card-pick", tick: world.tick, seat: 0, pick: 1, id: "jade-dew", wordId: "new" }], world);
      frame();
      expect(intro.hidden).toBe(true);
      expect(CARD_EXIT.pickTicks * 1000 / SIM.tickHz).toBeLessThanOrEqual(500);
      world.tick += CARD_EXIT.pickTicks;
      frame();
      expect(cards()).toHaveLength(0);
    } finally { panel.dispose(); vi.unstubAllGlobals(); }
  });

  it.each([["w", "jade-dew"], ["ed", "piercing-thread"], ["rve", "iron-skin"]])("keeps new/need/nerve open after ne, then accepts %s", (tail, choice) => {
    const input = new RunCardsInput(); input.sync(withWords("new", "need", "nerve"), 0);
    expect(type(input, "ne", input.readyTick)).toEqual([]);
    expect(input.buffer).toBe("ne"); expect(input.pending).toBe(false);
    expect(type(input, tail, input.readyTick)).toEqual([{ type: "card", seat: 0, pick: 1, choice }]);
    expect(input.mistakes).toBe(0);
  });

  it("retains ne and every candidate after a wrong key, then accepts either continuation", () => {
    const input = new RunCardsInput(); input.sync(withWords("new", "need", "nerve"), 0);
    type(input, "ne", input.readyTick);
    expect(type(input, "x", input.readyTick)).toEqual([]);
    expect(input.buffer).toBe("ne"); expect(input.mistakes).toBe(1); expect(input.pending).toBe(false);
    expect(type(input, "ed", input.readyTick)).toEqual([{ type: "card", seat: 0, pick: 1, choice: "piercing-thread" }]);
  });

  it.each([["ss", "pass"], ["th", "jade-dew"]])("keeps pass/path open after pa, then accepts %s", (tail, choice) => {
    const input = new RunCardsInput(); input.sync(withWords("path", "red", "stone"), 0);
    expect(type(input, "pa", input.readyTick)).toEqual([]);
    expect(input.buffer).toBe("pa"); expect(input.pending).toBe(false);
    expect(type(input, tail, input.readyTick)).toEqual([{ type: "card", seat: 0, pick: 1, choice }]);
    expect(input.mistakes).toBe(0);
  });

  it.each([["new", "renew"], ["d", "piercing-thread"]])("keeps renew/red open after re, then accepts %s", (tail, choice) => {
    const input = new RunCardsInput(); input.sync(withWords("path", "red", "stone"), 0);
    expect(type(input, "re", input.readyTick)).toEqual([]);
    expect(input.buffer).toBe("re"); expect(input.pending).toBe(false);
    expect(type(input, tail, input.readyTick)).toEqual([{ type: "card", seat: 0, pick: 1, choice }]);
    expect(input.mistakes).toBe(0);
  });

  it("does not commit guard while guardian remains, even with an invalid direct offer", () => {
    const input = new RunCardsInput(); input.sync(withWords("guard", "guardian", "stone"), 0);
    expect(type(input, "guard", input.readyTick)).toEqual([]);
    expect(input.buffer).toBe("guard"); expect(input.pending).toBe(false);
    expect(type(input, "ian", input.readyTick)).toEqual([{ type: "card", seat: 0, pick: 1, choice: "piercing-thread" }]);
    expect(input.mistakes).toBe(0);
  });

  it.each([true, false])("does not commit pass while passage remains (renew %s)", renew => {
    const input = new RunCardsInput(); input.sync(withWords("passage", "river", "stone"), 0);
    expect(type(input, "pass", input.readyTick, renew)).toEqual([]);
    expect(input.buffer).toBe("pass"); expect(input.pending).toBe(false);
    expect(type(input, "age", input.readyTick, renew)).toEqual([{ type: "card", seat: 0, pick: 1, choice: "jade-dew" }]);
  });

  it("drops early letters and unlocks exactly 36 ticks after the final reveal", () => {
    const input = new RunCardsInput(); input.sync(offer(), 100);
    const revealed = 100 + CARD_REVEAL_TICKS;
    expect(CARD_REVEAL.lockTicks).toBe(36);
    expect(type(input, "river", revealed + 35)).toEqual([]);
    expect(input.buffer).toBe("");
    expect(type(input, "RIVER", revealed + 36)).toEqual([{ type: "card", seat: 0, pick: 1, choice: "jade-dew" }]);
    expect(type(input, "river", revealed + 37)).toEqual([]);
  });

  it("matches the complete word without Enter, ignores wrong keys, and allows correction", () => {
    const input = new RunCardsInput(); input.sync(offer(), 0);
    const at = input.readyTick;
    expect(type(input, "st", at)).toEqual([]);
    expect(type(input, "x", at)).toEqual([]);
    expect(input.buffer).toBe("st"); expect(input.mistakes).toBe(1);
    input.action("backspace", at); expect(input.buffer).toBe("s");
    input.action("escape", at); expect(input.buffer).toBe("");
    expect(type(input, "ston", at)).toEqual([]);
    expect(type(input, "e", at)).toEqual([{ type: "card", seat: 0, pick: 1, choice: "piercing-thread" }]);
  });

  it("clears typed text on renewal, close and the next offer; each reveal gets a new lock", () => {
    const input = new RunCardsInput(); input.sync(offer(), 0);
    type(input, "ri", input.readyTick);
    input.sync(offer(), 20); expect(input.buffer).toBe("ri");
    input.sync(offer(1), 200); expect(input.buffer).toBe("");
    expect(input.readyTick).toBe(200 + CARD_REVEAL_TICKS + 36);
    expect(type(input, "pass", 201)).toEqual([]);
    input.sync(undefined, 300); expect(input.buffer).toBe(""); expect(input.locked(999)).toBe(true);
    input.sync({ ...offer(), pick: 2 }, 500); expect(input.bornTick).toBe(500);
  });

  it.each(["renew", "pass"])("sends one %s command on its final letter", choice => {
    const input = new RunCardsInput(); input.sync(offer(), 0);
    expect(type(input, choice, input.readyTick)).toEqual([{ type: "card", seat: 0, pick: 1, choice }]);
  });

  it("cannot renew when capped or unaffordable", () => {
    const input = new RunCardsInput(); input.sync(offer(), 0);
    expect(type(input, "renew", input.readyTick, false)).toEqual([]);
    expect(input.pending).toBe(false);
  });
});

describe("router + survival sim (557)", () => {
  it("gives cards priority over shop, sends no combat keys/actions, preserves stats, renews and picks", () => {
    const header = testHeader({ mode: "survival", deck: ["river", "stone", "flame", "crane", "guard"].map(text => ({ wordId: text, text, group: "known", mastery: 90, recalls: 3, assumed: false })) });
    const runner = createMatchRunner(header, stage), world = runner.world;
    runner.send({ type: "start" });
    world.cards!.seenWords.splice(0, world.cards!.seenWords.length, ...header.deck.map(w => ({ seat: 0, wordId: w.wordId })));
    world.phase = "wave"; world.waves.index = 1; world.waves.groupsTotal = world.waves.groupsSpawned = 0;
    world.waves.startedAt = world.tick - 1; world.waves.liveByWave[1] = 0;
    checkWaves(world);
    expect(world.cardOffer).toBeDefined();
    const model = new RunCardsInput(); model.sync(world.cardOffer, world.tick);
    const listeners = new Map<string, (e: unknown) => void>();
    const win = { performance: { now: () => 1000 }, addEventListener: (name: string, fn: (e: unknown) => void) => listeners.set(name, fn), removeEventListener: (name: string) => listeners.delete(name) };
    const panel: KeyPanel = { get isOpen() { return !!world.cardOffer; }, handleAction: action => { model.action(action, world.tick); return true; }, handleLetter: letter => {
      model.sync(world.cardOffer, world.tick);
      const price = cardRenewState(world);
      const command = model.letter(letter, world.tick, price.available && price.affordable);
      if (command) runner.send(command);
      return true;
    } };
    const commands: SimCommand[] = [];
    const router = createInputRouter(win as unknown as Window, { command: c => { commands.push(c); runner.send(c); }, local: () => {} }, {
      seat: 0, origin: () => ({ x: 0, z: 0 }), cards: () => panel, banQuyetLive: () => true,
      shop: () => ({ isOpen: true, open: () => { throw new Error("shop opened"); }, close: () => { throw new Error("shop closed"); }, handleAction: () => { throw new Error("shop action"); }, handleLetter: () => { throw new Error("shop letter"); } }),
    });
    const press = (key: string, code = "Key" + key.toUpperCase()) => listeners.get("keydown")!({ key, code, timeStamp: 1, preventDefault() {}, isComposing: false, repeat: false });
    for (const action of ["shop", "backspace", "item-1", "start", "ultimate", "arrow-up"] as const) router.dispatch(action === "start" ? "enter" : action);
    const stats = { ...world.stats };
    for (const letter of "river") press(letter);
    expect(world.cardOffer).toBeDefined();
    while (world.tick < model.readyTick) runner.tick();
    for (const letter of "renew") press(letter);
    expect(world.cardOffer?.renewsThisBreak).toBe(1);
    model.sync(world.cardOffer, world.tick);
    expect(cardRenewState(world)).toMatchObject({ cost: 25, available: true });
    while (world.tick < model.readyTick) runner.tick();
    const next = world.cardOffer!;
    const id = next.ids[1];
    for (const letter of next.words[1].text) press(letter);
    expect(world.cardOffer).toBeUndefined(); expect(world.cards!.owned).toContain(id);
    expect(world.stats.keys).toBe(stats.keys); expect(world.stats.wrongKeys).toBe(stats.wrongKeys); expect(world.stats.strayKeys).toBe(stats.strayKeys); expect(world.stats.words).toBe(stats.words);
    expect(commands).toEqual([]);
    expect(runner.log.flatMap(e => "command" in e && e.command.type === "card" ? [e.command] : [])).toEqual([{ type: "card", seat: 0, pick: 1, choice: "renew" }, { type: "card", seat: 0, pick: 1, choice: id }]);
    router.dispose();
  });
});
