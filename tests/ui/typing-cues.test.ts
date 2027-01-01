import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { LIVELY } from "../../src/app/storage";
import { TT_CSS } from "../../src/tinh-tu/ui/styles";
import { cardTyping, type CardLetters } from "../../src/ui/card-typing";
import { textContrast } from "../../src/ui/hud-legibility";
import { PANEL_CSS } from "../../src/ui/review-panel";
import { BATTLE_BAR_CSS } from "../../src/ui/styles/battle-bar";
import { IC_CSS } from "../../src/ui/styles/game-css";
import { HUD_WINGS_CSS } from "../../src/ui/styles/hud-wings-css";
import { SOUL_CSS } from "../../src/ui/styles/souls";
import { WORD_FX_CSS } from "../../src/ui/styles/word-fx-css";
import { FIXED_TOKENS, skinVars } from "../../src/ui/theme/tokens";
import { FADE } from "../../src/ui/word-fx-fade";
import { WORD_STYLE_CSS } from "../../src/ui/word-style";
import { TestDocument } from "./word-fx-dom";

const cards = readFileSync("src/ui/run-cards.css", "utf8");
const cue = /ic-bq__letter|is-(?:next|lead|done|error)|tt-(?:typed|first|word|kq-word)|golden-line|soul-type|ic-lpanel__answer|ic-run-cards__(?:word|typed|rest|commands)|ic-word-preview/;
it.each(Object.entries({ cards, TT_CSS, PANEL_CSS, WORD_STYLE_CSS, SOUL_CSS, IC_CSS, BATTLE_BAR_CSS, HUD_WINGS_CSS, WORD_FX_CSS }))(
  "%s never marks a typing state with a line or a generated bar", (_, css) => {
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!selector || !cue.test(selector)) continue;
      expect(body, selector).not.toMatch(/text-decoration|text-underline|border-(?:bottom|block-end)/);
      // Beat and Ember duplicate the glyph itself, only on waiting letters.
      if (/::(?:before|after)/.test(selector)) {
        expect(selector).toMatch(/\.has-(beat|ember)/);
        expect(body).not.toMatch(/content:\s*["']|\bheight\s*:|border/);
      }
    }
  });

it("uses a separate scale, keeps the glow in reduced motion and separates ink on light and dark surfaces", () => {
  const focus = WORD_STYLE_CSS.match(/\.ic-bq__letter:is\(\.is-next,\.is-lead,\.is-error\)\s*\{([^}]+)/)?.[1];
  expect(focus).toMatch(/scale:1\.07/);
  expect(focus).not.toContain("transform:");
  expect(focus).toContain("text-shadow:");
  expect(WORD_STYLE_CSS).toMatch(/data-motion=reduce[^{}]*\{ scale:none/);
  expect(TT_CSS).toMatch(/\.tt-reduce \.tt-first \{ scale:none/);
  const page = skinVars("moonlight");
  for (const ink of [page["--page-next"], page["--page-done"]]) expect(textContrast(ink,"#F4F6FF")).toBeGreaterThan(7);
  for (const ink of [FIXED_TOKENS["--hud-next"], FIXED_TOKENS["--hud-ready"]])
    expect(textContrast(ink,FIXED_TOKENS["--hud-outline"])).toBeGreaterThan(7);
});

it.each(LIVELY)("runs %s on card and command words, hands the next glyph back and clears a miss", livingText => {
  const doc = new TestDocument();
  const element = () => doc.createElement("div") as unknown as HTMLElement;
  const settings: CardLetters = { livingText, letterEffect:"jade-ripple", wordStyle:"classic", letterTattoo:"none", typingFx:"full", highContrastWords:false };
  const typing = cardTyping(element(), 0, () => settings);
  const boxes = ["please","stone","peace","renew","pass"].map(text => {
    const node = element();
    typing.add(node,text,text === "renew" || text === "pass");
    return node;
  });
  const frame = (now:number, prefix:string, reduced = false) => typing.frame(now, prefix, reduced, true, "test");
  const roles = (cls:string) => boxes.map(b => [...b.children].filter(n => n.classList.contains(cls)).map(n => n.textContent).join(""));
  try {
    frame(0,""); frame(300,"");
    expect(roles("ic-lively")).toEqual(["lease","tone","eace","enew","ass"]);
    typing.hit("p",true);
    frame(301,"p");
    expect(roles("is-done")).toEqual(["p","","p","","p"]);
    expect(roles("is-next")).toEqual(["l","","e","","a"]);
    expect(roles("ic-lively")).toEqual(["ease","","ace","","ss"]);
    typing.wrong(); frame(311,"p");
    expect(roles("is-error")).toEqual(["l","","e","",""]);
    expect(boxes[0]!.children[1]!.getAttribute("title")).toBeNull();
    expect((boxes[0]!.children[1] as HTMLElement).style.getPropertyValue("transform")).toContain("translateX");
    frame(440,"p",true);
    expect(roles("is-error").join("")).toBe("");
    expect(roles("ic-lively").join("")).toBe("");
    expect(roles("is-next")).toEqual(["l","","e","","a"]);
    typing.cancel("");
    frame(450,"");
    expect(roles("is-done").join("")).toBe("");
  } finally { typing.dispose(); }
});

it("uses the selected flight on the matching word and command only", () => {
  const doc = new TestDocument();
  const element = () => doc.createElement("div") as unknown as HTMLElement;
  const create = doc.createElement.bind(doc);
  const ctx = new Proxy({ measureText: () => ({width:15}) }, { get: (o,k) => Reflect.get(o,k) ?? (()=>{}) });
  doc.createElement = tag => {
    const node = create(tag);
    if (tag === "canvas") node.getContext = () => node.className === "ic-word-flight" ? ctx as unknown as null : null;
    return node;
  };
  const typing = cardTyping(element(), 0, () => ({ letterEffect:"fade", livingText:"still" }));
  const draw = vi.spyOn(FADE,"glyph");
  const boxes = ["river","stone","peace","renew","pass"].map(text => {
    const node = element(); typing.add(node, text, text === "renew" || text === "pass"); return node;
  });
  try {
    typing.frame(0,"",false,true,"test");
    typing.hit("r",true);
    typing.frame(15,"r",false,true,"test");
    expect(boxes.map(b => b.children[0]!.classList.contains("is-done"))).toEqual([true,false,false,true,false]);
    expect(draw).toHaveBeenCalledTimes(2);
    typing.cancel("");
    typing.frame(30,"",false,true,"test");
    expect(draw).toHaveBeenCalledTimes(2);
  } finally { draw.mockRestore(); typing.dispose(); }
});
