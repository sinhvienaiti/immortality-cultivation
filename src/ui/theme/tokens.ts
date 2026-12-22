import { KITS, resolveTheme, themeArt } from "./kits";
export { resolveTheme } from "./kits";
import { BATTLE_FONT_FAMILY } from "../../kit/ui/tokens";
import { HUD_INK } from "../hud-legibility";
import { TYPING_PALETTE } from "../palette";
import { PALETTE, REALM_COLOURS } from "../styles/palette";

export type ThemeId = "lacquer" | "moon" | "scroll";

// UI-06 retains the brighter xn34b title/button ink for contrast.
const lacquer = {
  "--th-bg-panel": "rgba(16,16,20,.92)",
  "--th-review-wrong": "#FFB4B4",
  "--th-review-blank": "rgba(242,235,221,.35)",
  "--th-review-wavy": "rgba(255,140,170,.8)",
  "--th-bg-panel-solid": PALETTE.panelSolid,
  "--th-bg-row": "rgba(255,240,210,.03)",
  "--th-bg-row-hover": "#1d1f24",
  "--th-edge": "#B89A5E",
  "--th-edge-dim": "rgba(184,154,94,.35)",
  "--th-text": PALETTE.text,
  "--th-text-muted": PALETTE.muted,
  "--th-text-faint": PALETTE.faint,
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
  "--th-positive": PALETTE.good,
  "--th-negative": PALETTE.bad,
  "--th-posture-broken": PALETTE.postureBroken,
  "--th-hud-ink": HUD_INK,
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
  // xu13: kế thừa A tới khi có kit B/C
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
  "--th-realm-ink": REALM_COLOURS.ink,
  "--th-realm-metric-ivory": REALM_COLOURS.metrics.ivory,
  "--th-realm-metric-jade": REALM_COLOURS.metrics.jade,
  "--th-realm-metric-amber": REALM_COLOURS.metrics.amber,
  "--th-realm-metric-cinnabar": REALM_COLOURS.metrics.cinnabar,
  "--th-realm-metric-gold": REALM_COLOURS.metrics.gold,
  "--th-realm-paper-ink-ivory": REALM_COLOURS.paperInk.ivory,
  "--th-realm-paper-ink-jade": REALM_COLOURS.paperInk.jade,
  "--th-realm-paper-ink-amber": REALM_COLOURS.paperInk.amber,
  "--th-realm-paper-ink-cinnabar": REALM_COLOURS.paperInk.cinnabar,
  "--th-realm-paper-ink-gold": REALM_COLOURS.paperInk.gold,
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

export type ThemeTokens = Readonly<Record<keyof typeof lacquer, string>>;

export const THEMES: Record<ThemeId, ThemeTokens> = {
  lacquer,
  moon: {
    ...lacquer, // UI-06: chưa chốt
    "--th-bg-panel": "rgba(14,22,32,.94)",
    "--th-bg-panel-solid": "#0E1620",
    "--th-bg-row": "rgba(200,225,255,.035)",
    "--th-bg-row-hover": "rgba(200,225,255,.08)",
    "--th-edge": "#AEB8C4",
    "--th-edge-dim": "rgba(174,184,196,.32)",
    "--th-text": "#F4F1EA",
    "--th-text-muted": "#C9CFD6",
    "--th-text-title": "#E6ECF2",
    "--th-accent": "#9FD8F0",
    "--th-accent-2": "#D8C79A",
  },
  scroll: {
    ...lacquer, // UI-06: chưa chốt
    "--th-bg-panel": "rgba(20,19,18,.93)",
    "--th-bg-panel-solid": "#141312",
    "--th-bg-row": "rgba(240,228,205,.035)",
    "--th-bg-row-hover": "rgba(240,228,205,.075)",
    "--th-edge": "#9C7B4F",
    "--th-edge-dim": "rgba(156,123,79,.35)",
    "--th-text": "#F0E8D8",
    "--th-text-muted": "#CBBFA8",
    "--th-text-title": "#E8D2A0",
    "--th-accent": "#C9A15E",
    "--th-accent-2": "#B5463A",
  },
};

export const FIXED_TOKENS = {
  "--th-fs-display": "calc(40px * var(--ui))",
  "--th-fs-title": "calc(28px * var(--ui))",
  "--th-fs-section": "calc(15px * var(--ui))",
  "--th-fs-body": "calc(18px * var(--ui))",
  "--th-fs-caption": "calc(14px * var(--ui))",
  "--th-contrast-ink": "#ffffff",
  "--th-t-fade": "120ms",
  "--th-rank-1": "#B8B8B8",
  "--th-rank-2": "#6FA8FF",
  "--th-rank-3": "#B57CFF",
  "--th-rank-4": "#FFB347",
  "--th-rank-5": "#F1E7CC",
  "--th-t-fast": "90ms",
  "--th-t-med": "180ms",
  "--th-t-slow": "320ms",
  "--th-ease-in": "cubic-bezier(.2,.8,.2,1)",
  "--th-ease-out": "cubic-bezier(.4,0,1,1)",
  "--th-font-display": '"Cinzel", Georgia, serif',
  "--th-font-body": BATTLE_FONT_FAMILY,
  "--th-life": PALETTE.life,
  "--th-shield": PALETTE.shield,
  "--th-heart": PALETTE.heart,
  "--th-money-glow": "rgba(255, 200, 58, 0.7)",
  ...Object.fromEntries(Object.entries(TYPING_PALETTE).map(([key, value]) => [`--th-typing-${key}`, value])),
};

function entries(id: ThemeId) {
  return Object.entries({ ...FIXED_TOKENS, ...THEMES[resolveTheme(id)], ...themeArt(id) });
}

export function themeTokenCss(id: ThemeId = "lacquer"): string {
  return `:root{${entries(id).map(([name, value]) => `${name}:${value};`).join("")}}`;
}

export function applyTheme(doc: Document, id: ThemeId = "lacquer"): void {
  const root = doc.documentElement;
  for (const [name, value] of entries(id)) root.style.setProperty(name, value);
  root.dataset.theme = resolveTheme(id);
}

const pending = new WeakMap<Document, symbol>();

export async function setTheme(doc: Document, id: ThemeId, { reducedMotion }: { reducedMotion: boolean }): Promise<boolean> {
  const request = Symbol();
  pending.set(doc, request);
  const theme = resolveTheme(id);
  try {
    const urls = new Set(Object.values(KITS[theme].pieces).map(piece => piece.url));
    for (const value of Object.values(themeArt(theme))) {
      if (value.startsWith('url("')) urls.add(value.slice(5, -2));
    }
    await Promise.all([...urls].map(url => {
      const image = new Image();
      image.src = url;
      return image.decode();
    }));
    if (pending.get(doc) !== request) return false;
    const apply = () => {
      if (pending.get(doc) === request) applyTheme(doc, theme);
    };
    if (!reducedMotion && doc.startViewTransition && doc.documentElement.dataset.theme !== theme) {
      await doc.startViewTransition(apply).updateCallbackDone;
    } else apply();
    return pending.get(doc) === request;
  } catch {
    return false;
  }
}
