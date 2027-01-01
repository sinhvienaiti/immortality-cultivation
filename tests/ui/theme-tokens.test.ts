import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { METRIC_COLORS } from "../../src/ui/realm-of-insight";
import { PAPER_METRIC_COLORS } from "../../src/ui/realm/layout";
import type { FrameInfo } from "../../src/app/contracts";
import { createLearningFrame } from "../../src/ui/learning-frame";
import { makeWorld } from "../typing/world-fixture";
import { panelBox } from "../../src/ui/review-panel";
import { renderWordBook } from "../../src/ui/word-book";
import { themeArt, KITS, FAMILY, SKINS } from "../../src/ui/theme/kits";
import { TT_CSS } from "../../src/tinh-tu/ui/styles";
import { IC_CSS } from "../../src/ui/styles/game-css";
import { HUD_WINGS_CSS } from "../../src/ui/styles/hud-wings-css";
import { applyTheme, FIXED_TOKENS, THEMES, themeTokenCss, HUD_TOKENS, skinVars, MEANING } from "../../src/ui/theme/tokens";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

// UI-06 updates the lacquer palette except title ink (xn34b contrast).
const original = {
  "--th-bg-panel": "rgba(16,16,20,.92)",
  "--th-panel-top": "rgba(34,29,28,.99)",
  "--th-panel-low": "rgba(12,12,17,.99)",
  "--th-panel-shade": "rgba(0,0,0,.56)",
  "--th-review-wrong": "#FFB4B4",
  "--th-review-blank": "rgba(242,235,221,.56)",
  "--th-review-wavy": "rgba(255,140,170,.8)",
  "--th-bg-panel-solid": "#11161d",
  "--th-bg-row": "rgba(255,240,210,.03)",
  "--th-bg-row-hover": "#1d1f24",
  "--th-edge": "#B89A5E",
  "--th-edge-dim": "rgba(184,154,94,.35)",
  "--th-text": "#F2EBDD",
  "--th-text-muted": "#CFC6B3",
  "--th-text-faint": "rgba(242, 235, 221, 0.42)",
  "--th-text-title": "#fffaf0",
  "--th-accent": "#D9B874",
  "--th-accent-2": "#6FBFA0",
  "--th-bg-page": "#0b0f16",
  "--th-button-hover-edge": "rgba(242, 235, 221, 0.5)",
  "--th-button-on-bg": "rgba(242, 235, 221, 0.16)",
  "--th-button-shadow": "rgba(0, 0, 0, 0.8)",
  "--th-button-label-shadow": "rgba(0, 0, 0, 0.85)",
  "--th-menu-row-bg": "rgba(242, 235, 221, .06)",
  "--th-button-disabled": "#b9bbba",
  "--th-menu-value": "#f3e6ca",
  "--th-price-poor": "#e0d7c4",
  "--th-price": "#ffe3a1",
  "--th-key-edge": "rgba(242, 235, 221, 0.55)",
  "--th-bar-track": "rgba(242,235,221,.12)",
  "--th-card-bg": "#091620",
  "--th-card-label": "#ffe5a0",
  "--th-strip-bg": "rgba(242, 235, 221, 0.1)",
  "--th-strip-peak": "rgba(242, 235, 221, 0.55)",
  "--th-shop-cursor": "rgba(242, 235, 221, 0.45)",
  "--th-results-divider": "rgba(242, 235, 221, 0.08)",
  "--th-menu-veil": "rgba(8, 10, 14, 0.55)",
  "--th-menu-cursor": "rgba(242, 235, 221, 0.14)",
  "--th-positive": "#a9dcb8",
  "--th-negative": "#e6a5a0",
  "--th-posture-broken": "#f1ead6",
  "--th-hud-ink": "#080c14",
  "--th-hud-note": "#f4efe3",
  "--th-hud-note-shadow": "#10151b",
  "--th-pouch-count": "#d8e5ee",
  "--th-pouch-quantity": "#fff5dc",
  "--th-tinh-bg": "#0b1118",
  "--th-tinh-text": "#ece6d6",
  "--th-tinh-top-edge": "#243140",
  "--th-tinh-top-text": "#b9c2cf",
  "--th-tinh-accent": "#c9b98f",
  "--th-tinh-ime-bg": "#1d1a12",
  "--th-tinh-ime-text": "#f1e6c4",
  "--th-tinh-keys-text": "#8f9aab",
  "--th-tinh-keys-edge": "#1c2733",
  "--th-tinh-key-edge": "#4a5869",
  "--th-tinh-key-text": "#d8dee8",
  "--th-tinh-heading": "#d9cfb6",
  "--th-tinh-muted": "#9aa5b5",
  "--th-tinh-note-bg": "#151d27",
  "--th-tinh-source": "#b8c0cc",
  "--th-tinh-row-edge": "#233140",
  "--th-tinh-row-bg": "#111a24",
  "--th-tinh-row-selected": "#1a2533",
  "--th-tinh-detail": "#a7b1bf",
  "--th-tinh-lesson-detail": "#cbd5df",
  "--th-tinh-lesson-number": "#efdaa5",
  "--th-tinh-current": "#1d2836",
  "--th-tinh-ipa": "#c8cfda",
  "--th-tinh-typed-ink": "#0c1c19",
  "--th-tinh-topic": "#f3ead2",
  "--th-tinh-ripple": "rgba(255,255,255,.025)",
  "--th-tinh-water-top": "#1c2e40",
  "--th-tinh-water-mid": "#13212f",
  "--th-tinh-water-bottom": "#0c1620",
  "--th-tinh-point-edge": "rgba(214,224,236,.18)",
  "--th-tinh-paper-bg": "#ece3cf",
  "--th-tinh-paper-ink": "#1d1a16",
  "--th-tinh-paper-shadow": "rgba(0,0,0,.35)",
  "--th-tinh-meaning": "#3a3226",
  "--th-tinh-meaning-ipa": "#4f4a42",
  "--th-tinh-life-track": "rgba(29,26,22,.15)",
  "--th-tinh-life-fill": "rgba(29,26,22,.55)",
  "--th-tinh-minh-edge": "#fff4d6",
  "--th-tinh-minh-halo": "rgba(255,244,214,.16)",
  "--th-tinh-minh-icon": "#4a3510",
  "--th-tinh-other-edge": "#7d8796",
  "--th-tinh-other-bg": "#e2dccd",
  "--th-tinh-other-icon": "#23364f",
  "--th-tinh-tamma-top": "#4b3f57",
  "--th-tinh-tamma-bottom": "#2b2534",
  "--th-tinh-tamma-text": "#f1e8f7",
  "--th-tinh-tamma-edge": "#7c6a8d",
  "--th-tinh-tamma-icon": "#efe4f6",
  "--th-tinh-tamma-track": "rgba(255,255,255,.15)",
  "--th-tinh-tamma-fill": "rgba(255,255,255,.6)",
  "--th-tinh-tamma-legend": "#3a3245",
  "--th-tinh-error": "#5b4630",
  "--th-cards-veil": "rgba(3,9,17,.89)",
  "--th-cards-text": "#f7edcf",
  "--th-cards-hint": "#a9c5c6",
  "--th-cards-paper": "#07121d",
  "--th-cards-rarity": "#a6c4b8",
  "--th-cards-description": "#b5c9ce",
  "--th-cards-word": "#ffedbc",
  "--th-cards-gloss": "#a7bfc1",
  "--th-cards-buffer": "#f8e4a4",
  "--th-cards-error": "#ffbc99",
  "--th-realm-ink": "#51320f",
  "--th-realm-metric-ivory": "#f2e9ce",
  "--th-realm-metric-jade": "#80e2c1",
  "--th-realm-metric-amber": "#edb85b",
  "--th-realm-metric-cinnabar": "#df7664",
  "--th-realm-metric-gold": "#ffe298",
  "--th-realm-paper-ink-ivory": "#51320f",
  "--th-realm-paper-ink-jade": "#24553d",
  "--th-realm-paper-ink-amber": "#754a10",
  "--th-realm-paper-ink-cinnabar": "#8b2e21",
  "--th-realm-paper-ink-gold": "#6d4610",
  "--th-realm-veil": "rgba(5,19,26,.78)",
  "--th-realm-shadow": "#071b1d",
  "--th-cutin-veil-long": "rgba(5, 19, 26, 0.6)",
  "--th-cutin-veil-short": "rgba(5, 19, 26, 0.18)",
  "--th-cutin-shadow": "#071b1d",
  "--th-cutin-badge-shadow": "#000",
  "--th-book-edge": "rgba(242, 235, 221, 0.3)",
  "--th-learn-badge-bg": "#E9F7D4",
  "--th-learn-badge-text": "#1F3A12",
  "--th-learn-speak-edge": "rgba(242, 235, 221, 0.4)",
  "--th-ime-bg": "rgba(255, 176, 32, 0.96)",
  "--th-ime-text": "#1E1405",
  "--th-aegis-text": "#def8ee",
  "--th-aegis-shadow": "#000",
};

describe("UI-05 theme tokens", () => {
  it("keeps combat HUD and typing colours stable", () => {
    expect(original).toMatchObject(HUD_TOKENS);
    expect(FIXED_TOKENS).toMatchObject({
      "--th-life": "#78b98a", "--th-shield": "#cfe3ff", "--th-heart": "#e8dcc0",
      "--th-money-glow": "rgba(255, 200, 58, 0.7)",
      "--th-typing-paper-ivory": "#F4EFE3", "--th-typing-gold-imperial": "#E3BC66",
      "--th-typing-gold-radiance": "#E5D9B2", "--th-typing-jade-celadon": "#5AD1B8",
      "--th-typing-cinnabar": "#D94E41", "--th-typing-amber-hint": "#E6AA4E",
      "--th-typing-lacquer": "#0B101B",
    });
  });

  it.each(SKINS)("%s supplies valid colours and installs idempotently", id => {
    const dom = new JSDOM();
    try {
      const doc: Document = dom.window.document;
      const root = doc.documentElement;
      const kit = KITS[id], family = FAMILY[kit.family];
      expect(Object.keys(kit.tokens)).toHaveLength(17);
      const vars = skinVars(id) as Record<string,string>;
      for (const [key,value] of Object.entries({...MEANING,...family})) expect(vars["--"+key]).toBe(value);
      const probe = doc.createElement("span").style;
      expect(Object.keys(THEMES[id]).sort()).toEqual(Object.keys(original).sort());
      for (const value of Object.values(THEMES[id])) {
        probe.color = "";
        probe.color = value;
        expect(probe.color, value).not.toBe("");
      }
      applyTheme(doc);
      expect(root.dataset.theme).toBe("moonlight");
      applyTheme(doc, id);
      applyTheme(doc, id);
      expect(root.getAttribute("data-theme")).toBe(id);
      const tokens = { ...THEMES[id], ...skinVars(id), ...themeArt(id), ...FIXED_TOKENS };
      expect(root.style.length).toBe(Object.keys(tokens).length);
      const css = themeTokenCss(id);
      for (const [key, value] of Object.entries(tokens)) {
        expect(root.style.getPropertyValue(key)).toBe(value);
        expect(css).toContain(`${key}:${value};`);
      }
    } finally {
      dom.window.close();
    }
  });

  it("binds every Realm tone to its dark and paper colours", () => {
    for (const tone of Object.keys(METRIC_COLORS) as (keyof typeof METRIC_COLORS)[]) {
      expect(THEMES.moonlight[`--th-realm-metric-${tone}`]).toBe(METRIC_COLORS[tone]);
      expect(THEMES.moonlight[`--th-realm-paper-ink-${tone}`]).toBe(PAPER_METRIC_COLORS[tone]);
    }
  });

  it("keeps colour variables installed for the book and review panel across theme requests", () => {
    const dom = new JSDOM();
    try {
      const doc: Document = dom.window.document;
      applyTheme(doc);
      const book = doc.createElement("div");
      doc.body.append(book);
      renderWordBook(book, [{ kind: "new", wordId: "sky", text: "sky", ipa: "/skaɪ/" }]);
      const panel = panelBox(doc.body, "Review card");
      panel.root.hidden = false;
      expect(book.querySelector(".ic-book__word")).toBeTruthy();
      expect(doc.querySelector(".ic-lpanel")).toBe(panel.root);
      for (const id of SKINS) {
        applyTheme(doc, id);
        const style = dom.window.getComputedStyle(doc.documentElement);
        for (const key of Object.keys(original)) expect(style.getPropertyValue(key).trim(), key).not.toBe("");
      }
    } finally {
      dom.window.close();
    }
  });

  it("binds the new-word badge, speaker and review verdicts to their colour roles", () => {
    const dom = new JSDOM();
    try {
      const doc: Document = dom.window.document;
      applyTheme(doc);
      const frame = createLearningFrame(doc.body, { speak: () => {} });
      frame.model.lock({ wordId: "sky", text: "sky", ipa: "/skaɪ/", vi: "bầu trời", isNew: true }, 1, true);
      frame.frame(makeWorld().world, { now: 0 } as FrameInfo);
      const panel = panelBox(doc.body, "Review card");
      expect(panel.result.getAttribute("role")).toBe("status");
      const rules = Array.from(doc.styleSheets).flatMap(sheet => Array.from(sheet.cssRules));
      for (const [state, token] of [["right", "jade"], ["wrong", "danger"]]) {
        const rule = rules.find(r => "selectorText" in r && r.selectorText === ".ic-lpanel__result.is-" + state);
        expect(rule?.cssText).toContain("var(--hud-" + token + ")");
      }
      for (const [selector, roles] of [
        [".ic-learn__badge", ["learn-badge-bg", "learn-badge-text"]],
        [".ic-learn__speak", ["learn-speak-edge"]],
      ] as const) {
        expect(doc.querySelector(selector)).toBeTruthy();
        const rule = rules.find(r => "selectorText" in r && r.selectorText === selector);
        for (const role of roles) expect(rule?.cssText).toContain(`var(--th-${role})`);
      }
      frame.dispose();
    } finally {
      dom.window.close();
    }
  });

  it("has no hard-coded colours or unresolved theme references in UI sources and emitted CSS", () => {
    const paths = [
      "ui/styles/game-css.ts", "ui/styles/hud-wings-css.ts", "tinh-tu/ui/styles.ts", "ui/menu.ts",
      "ui/review-panel.ts", "ui/run-cards.ts", "ui/run-cards.css", "ui/realm-of-insight.ts", "ui/realm/layout.ts",
      "ui/word-book.ts", "ui/skill-cutin.ts", "ui/learning-frame.ts", "ui/ime-banner.ts", "ui/hud-wings.ts",
    ];
    const sources = paths.map(path => readFileSync(new URL("../../src/" + path, import.meta.url), "utf8"));
    const tokens = { ...THEMES.moonlight, ...themeArt("moonlight"), ...FIXED_TOKENS };
    for (const text of [...sources, IC_CSS, HUD_WINGS_CSS, TT_CSS]) {
      expect(text).not.toMatch(/#[0-9a-f]{3,8}|(?:rgba?|hsla?)\s*\(/i);
      for (const [, key] of text.matchAll(/var\(\s*(--th-[\w-]+)/g)) {
        if (!key || key.endsWith("-")) continue; // Dynamic typing aliases are checked in IC_CSS.
        expect(Object.hasOwn(tokens, key), key).toBe(true);
      }
    }
  });
});
