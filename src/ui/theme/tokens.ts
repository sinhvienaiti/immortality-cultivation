import { paintings, sceneRoot } from "./paintings";
import { FAMILY, KITS, SKINS, skinImages, themeArt, type SkinId } from "./kits";
export { resolveTheme } from "./kits";
export type { SkinTokens, SkinId, SkinChoice } from "./kits";
import { BATTLE_FONT_FAMILY } from "../../kit/ui/tokens";
import { HUD_INK } from "../hud-legibility";
import { TYPING_PALETTE } from "../palette";
import { PALETTE, REALM_COLOURS } from "../styles/palette";


export const TIMING = { press:90, open:180, screen:320, flip:420, stagger:80, fade:120 } as const;
export const SIZES = {
  line:1, selected:2, window:26, card:20, tile:16, row:12, pill:999, margin:32,
  gaps:[8,12,20,32,52], cardWidth:392, cardHeight:574, icon:230, lift:14,
  type:{display:54,title:42,name:33,word:32,button:17,body:16,label:14},
} as const;
export const MEANING = {
  "hp-a":"#4FBF9B", "hp-b":"#A6EBCF", "en-a":"#3FA9CF", "en-b":"#B9EDFB", danger:"#D2546E",
  r1:"#8FA9BF", r2:"#3FA0DC", r3:"#F0A878",
  metal:"#C9D6E2", wood:"#6FC79B", water:"#58B7E3", fire:"#F08A5B", earth:"#CFA86A",
  lightning:"#9B8CF0", ice:"#8FD8F0", blood:"#D9536B", void:"#8E7BD8",
} as const;

// The separate four-slot wing mode keeps its frameless text palette.
export const HUD_TOKENS = {
  "--th-bg-panel": "rgba(16,16,20,.92)",
  "--th-bg-panel-solid": PALETTE.panelSolid,
  "--th-edge": "#B89A5E",
  "--th-edge-dim": "rgba(184,154,94,.35)",
  "--th-text": PALETTE.text,
  "--th-text-muted": PALETTE.muted,
  "--th-text-faint": PALETTE.faint,
  "--th-text-title": "#fffaf0",
  "--th-accent": "#D9B874",
  "--th-accent-2": "#6FBFA0",
  "--th-bg-page": "#0b0f16",
  "--th-button-on-bg": "rgba(242, 235, 221, 0.16)",
  "--th-key-edge": "rgba(242, 235, 221, 0.55)",
  "--th-bar-track": "rgba(242,235,221,.12)",
  "--th-card-bg": "#091620",
  "--th-card-label": "#ffe5a0",
  "--th-strip-bg": "rgba(242, 235, 221, 0.1)",
  "--th-strip-peak": "rgba(242, 235, 221, 0.55)",
  "--th-positive": PALETTE.good,
  "--th-negative": PALETTE.bad,
};
export const HUD_SCOPE = ".ic-hud-wings{" +
  Object.entries(HUD_TOKENS).map(([key,value]) => key+":"+value).join(";") + "}";

function bridge(id: SkinId) {
  const {tokens:t, family} = KITS[id];
  const f = FAMILY[family];
  const surface = (alpha: number) => `rgb(${t.s} / ${alpha})`;
  const panel = surface(t["a-tip"]), row = surface(.46), muted = t["ink-2"];
  const accent = `color-mix(in srgb,${t.nhan} 42%,${t.ink})`;
  return {
    "--th-bg-panel": panel,
    "--th-panel-top": "transparent",
    "--th-panel-low": "transparent",
    "--th-panel-shade": t.to,
    "--th-review-wrong": f.nguy,
    "--th-review-blank": muted,
    "--th-review-wavy": f.nguy,
    "--th-bg-panel-solid": panel,
    "--th-bg-row": row,
    "--th-bg-row-hover": f["o-chon"],
    "--th-edge": t.vien,
    "--th-edge-dim": t.to,
    "--th-text": t.ink,
    "--th-text-muted": muted,
    "--th-text-faint": muted,
    "--th-text-title": t.ink,
    "--th-accent": accent,
    "--th-accent-2": accent,
    "--th-bg-page": panel,
    "--th-button-hover-edge": t.nhan,
    "--th-button-on-bg": f["o-chon"],
    "--th-button-shadow": t.to,
    "--th-button-label-shadow": "transparent",
    "--th-menu-row-bg": row,
    "--th-button-disabled": muted,
    "--th-menu-value": t.ink,
    "--th-price-poor": f.nguy,
    "--th-price": accent,
    "--th-key-edge": t.vien,
    "--th-bar-track": t.ranh,
    "--th-card-bg": panel,
    "--th-card-label": t.ink,
    "--th-strip-bg": row,
    "--th-strip-peak": t.nhan,
    "--th-shop-cursor": t.nhan,
    "--th-results-divider": t.to,
    "--th-menu-veil": `rgb(${t.v} / ${t["a-man"]})`,
    "--th-menu-cursor": f["o-chon"],
    "--th-positive": accent,
    "--th-negative": f.nguy,
    "--th-posture-broken": PALETTE.postureBroken,
    "--th-hud-ink": HUD_INK,
    "--th-hud-note": "#f4efe3",
    "--th-hud-note-shadow": "#10151b",
    "--th-pouch-count": "#d8e5ee",
    "--th-pouch-quantity": "#fff5dc",
    "--th-tinh-bg": panel,
    "--th-tinh-text": t.ink,
    "--th-tinh-top-edge": t.to,
    "--th-tinh-top-text": muted,
    "--th-tinh-accent": accent,
    "--th-tinh-ime-bg": f["nguy-nen"],
    "--th-tinh-ime-text": t.ink,
    "--th-tinh-keys-text": muted,
    "--th-tinh-keys-edge": t.to,
    "--th-tinh-key-edge": t.vien,
    "--th-tinh-key-text": t.ink,
    "--th-tinh-heading": t.ink,
    "--th-tinh-muted": muted,
    "--th-tinh-note-bg": panel,
    "--th-tinh-source": muted,
    "--th-tinh-row-edge": t.to,
    "--th-tinh-row-bg": row,
    "--th-tinh-row-selected": f["o-chon"],
    "--th-tinh-detail": muted,
    "--th-tinh-lesson-detail": muted,
    "--th-tinh-lesson-number": t.ink,
    "--th-tinh-current": f["o-chon"],
    "--th-tinh-ipa": muted,
    "--th-tinh-typed-ink": t.ink,
    "--th-tinh-topic": t.ink,
    "--th-tinh-ripple": row,
    "--th-tinh-water-top": row,
    "--th-tinh-water-mid": row,
    "--th-tinh-water-bottom": row,
    "--th-tinh-point-edge": t.to,
    "--th-tinh-paper-bg": panel,
    "--th-tinh-paper-ink": t.ink,
    "--th-tinh-paper-shadow": t.to,
    "--th-tinh-meaning": muted,
    "--th-tinh-meaning-ipa": muted,
    "--th-tinh-life-track": t.ranh,
    "--th-tinh-life-fill": accent,
    "--th-tinh-minh-edge": t.vien,
    "--th-tinh-minh-halo": t.quang,
    "--th-tinh-minh-icon": t.ink,
    "--th-tinh-other-edge": t.vien,
    "--th-tinh-other-bg": row,
    "--th-tinh-other-icon": t.ink,
    "--th-tinh-tamma-top": panel,
    "--th-tinh-tamma-bottom": panel,
    "--th-tinh-tamma-text": t.ink,
    "--th-tinh-tamma-edge": t.vien,
    "--th-tinh-tamma-icon": t.ink,
    "--th-tinh-tamma-track": t.ranh,
    "--th-tinh-tamma-fill": accent,
    "--th-tinh-tamma-legend": t.ink,
    "--th-tinh-error": f.nguy,
    "--th-cards-veil": `rgb(${t.v} / ${t["a-man"]})`,
    "--th-cards-text": t.ink,
    "--th-cards-hint": muted,
    "--th-cards-paper": panel,
    "--th-cards-rarity": muted,
    "--th-cards-description": muted,
    "--th-cards-word": t.ink,
    "--th-cards-gloss": muted,
    "--th-cards-buffer": t.ink,
    "--th-cards-error": f.nguy,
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
    "--th-book-edge": t.to,
    "--th-learn-badge-bg": panel,
    "--th-learn-badge-text": t.ink,
    "--th-learn-speak-edge": t.vien,
    "--th-ime-bg": panel,
    "--th-ime-text": t.ink,
    "--th-aegis-text": "#def8ee",
    "--th-aegis-shadow": "#000",
  };
}
export type ThemeTokens = Readonly<ReturnType<typeof bridge>>;
export const THEMES = Object.fromEntries(SKINS.map(id => [id,bridge(id)])) as Record<SkinId,ThemeTokens>;

export const FIXED_TOKENS = {
  "--hud-next":"#ADFFEF", "--hud-next-glow":"#67FFE1",
  "--hud-ivory": "#FDF6E3", "--hud-ember": "#FF852E", "--hud-outline": "#0B1322", "--hud-danger": "#FFA3B4",
  "--hud-gold": "#FFD98A", "--hud-ready": "#FFE3A0", "--hud-cooling": "#C9D3E0", "--hud-jade": "#7FF0D2",
  "--hud-health": "linear-gradient(#E2FFF3, #8FE3C6 45%, #3F9F8C)",
  "--hud-energy": "linear-gradient(#D9F5FF, #84CBFF 45%, #438BD5)",
  "--hud-core": "linear-gradient(#FFF8DC, #FFE3A0 45%, #D59A45)",
  "--hud-flame": "linear-gradient(0deg, #C81408 8%, #FF5A14 42%, #FFAB2E 82%)",
  "--hud-shadow": "0 2px 6px rgb(6 11 24 / .63)",
  "--hud-stroke": "clamp(3px, calc(2em - 32px), 4px) var(--hud-outline)",
  "--th-keycap-paper": "#f8faff", "--th-keycap-ink": "#141c3a", "--th-keycap-line": "#687aab",
  "--th-fs-display": "calc(40px * var(--ui))",
  "--th-fs-title": "calc(28px * var(--ui))",
  "--th-fs-section": "calc(15px * var(--ui))",
  "--th-fs-body": "calc(18px * var(--ui))",
  "--th-fs-caption": "calc(14px * var(--ui))",
  "--th-contrast-ink": "#ffffff",
  "--th-t-fade": TIMING.fade + "ms",
  "--th-rank-1": "#B8B8B8",
  "--th-rank-2": "#6FA8FF",
  "--th-rank-3": "#B57CFF",
  "--th-rank-4": "#FFB347",
  "--th-rank-5": "#F1E7CC",
  "--th-t-fast": TIMING.press + "ms",
  "--th-t-med": TIMING.open + "ms",
  "--th-t-slow": TIMING.screen + "ms",
  "--th-ease-in": "cubic-bezier(.2,.8,.2,1)",
  "--th-ease-out": "cubic-bezier(.4,0,1,1)",
  "--th-font-display": '"Cormorant Garamond", Georgia, serif',
  "--th-font-body": BATTLE_FONT_FAMILY,
  "--th-life": PALETTE.life,
  "--th-shield": PALETTE.shield,
  "--th-heart": PALETTE.heart,
  "--th-money-glow": "rgba(255, 200, 58, 0.7)",
  ...Object.fromEntries(Object.entries(TYPING_PALETTE).map(([key, value]) => [`--th-typing-${key}`, value])),
};

// Inks for the paintings. The score keeps the kit hue at reading contrast.
const scoreInk: Record<SkinId, string> = {
  moonlight:"#102B76", blossom:"#670C3A", "heavenly-sword":"#06305C",
  "spirit-cloud":"#3D1975", "green-bamboo":"#003928", "golden-lotus":"#532900",
  "phoenix-feather":"#691906", "black-lotus":"#EDC1FF", "blood-moon":"#FFBFB3", nethermist:"#99F4E5",
};
const pageRoles = {
  light: { confirm:"#0C1430", warning:"#5A0C23", label:"#28304B", learn:"#00363E", up:"#003A25", danger:"#68122A", legendary:"#632A00" },
  demon: { confirm:"#F3EEFA", warning:"#FFB4C6", label:"#D7CFEE", learn:"#97F2EF", up:"#A5F5C7", danger:"#FFB4C6", legendary:"#FFCA89" },
};

// Shop roles are shared by every kit in a family, including the selected row.
const shopRoles = {
  light: { sub:"#36426E", price:"#6F3C00", short:"#941738", common:"#3B4F69", rare:"#0C4A9F",
    attack:"#90260E", guard:"#1A4894", heal:"#0F5833", control:"#06565B", talisman:"#5A2E96" },
  demon: { sub:"#C9BEE6", price:"#FFD38A", short:"#FF9DB1", common:"#B9C6DA", rare:"#8CC8FF",
    attack:"#FFAB93", guard:"#9CC4FF", heal:"#8FE3B4", control:"#86E0E0", talisman:"#D2B6FF" },
  chosen: { sub:"#D5DDF6", price:"#FFD98F", short:"#FFB3C1", common:"#D5DDF6", rare:"#A9D4FF",
    attack:"#FFBFAB", guard:"#B5D2FF", heal:"#A8EBC6", control:"#A2E9E9", talisman:"#DEC9FF" },
};

export function skinVars(id: SkinId) {
  const { family, tokens } = KITS[id];
  const vars = { ...tokens, ...FAMILY[family], ...MEANING };
  return {
    ...Object.fromEntries(Object.entries(vars).map(([k,v]) => ["--" + k,String(v)])),
    ...Object.fromEntries(Object.entries(pageRoles[family]).map(([k,v]) => ["--page-" + k,v])),
    ...Object.fromEntries(Object.entries(shopRoles[family]).map(([k,v]) => ["--shop-" + k,v])),
    ...Object.fromEntries(Object.entries(shopRoles.chosen).map(([k,v]) => ["--chosen-" + k,v])),
    "--shop-cap":"#141C3A", "--shop-key":"rgba(255,255,255,.8)",
    "--shop-mist":"rgb(var(--s) / .80)",
    "--page-score":scoreInk[id],
    "--page-next":family === "demon" ? "var(--hud-next)" : "#00433E",
    "--page-done":family === "demon" ? "var(--hud-ready)" : "#693700",
    "--page-glow":family === "demon" ? "var(--hud-next-glow)" : "#8AFFEA",
    "--page-ink":family === "demon" ? "#F3EEFA" : "#141C3A",
    "--scene-stroke":family === "demon" ? "color-mix(in srgb,var(--nhan) 28%,#160f2b)" : "color-mix(in srgb,var(--nhan) 48%,#070e35)",
    "--scene-wash":family === "demon" ? "rgb(var(--s) / .82)" : "rgb(var(--s) / .68)",
    "--ledger-mist":"rgb(var(--s) / .83)",
    "--battle-surface":"rgb(var(--s) / var(--a-go))",
    "--battle-contrast":"rgb(var(--s) / .92)",
    "--battle-cool":"rgb(var(--s) / .72)",
    "--battle-painted":"color-mix(in srgb,color-mix(in srgb,var(--ink) 26%,black) 92%,transparent)",
    "--battle-reverse":"rgb(var(--s))",
    "--wash":"rgb(var(--s) / .70)",
    "--surface":"rgb(var(--s) / var(--a-tip))", "--mist":"rgb(var(--v) / var(--a-man))",
    "--sky-fallback": family === "demon"
      ? "radial-gradient(ellipse 70% 60% at 50% 38%,rgba(150,80,220,.42),transparent 70%),radial-gradient(ellipse 60% 40% at 12% 100%,rgba(206,90,190,.30),transparent 70%),radial-gradient(ellipse 60% 44% at 90% 96%,rgba(92,70,210,.34),transparent 70%)"
      : "linear-gradient(var(--mist),var(--surface))",
  };
}
function entries(id: SkinId, ready = true) {
  return Object.entries({ ...FIXED_TOKENS, ...THEMES[id], ...skinVars(id), ...themeArt(id,ready) });
}
export function themeTokenCss(id: SkinId = "moonlight"): string {
  return `:root{${entries(id).map(([name,value]) => `${name}:${value};`).join("")}}`;
}
const pending = new WeakMap<Document, symbol>();
export function applyTheme(doc: Document, id: SkinId = "moonlight", ready = true): void {
  const root = doc.documentElement;
  for (const [name,value] of entries(id,ready)) root.style.setProperty(name,value);
  root.dataset.theme = id;
  root.dataset.family = KITS[id].family;
}

export async function setTheme(doc: Document, id: SkinId, options: { reducedMotion: boolean; allowed?: () => boolean }): Promise<boolean> {
  const request = Symbol();
  pending.set(doc, request);
  const current = () => pending.get(doc) === request && (options.allowed?.() ?? true);
  // Wait for the selected scenes before swapping the palette. A failed
  // painting must not discard the settings frame and other skin art.
  const skin = skinImages(id);
  const scenes = paintings(id).map(([, url]) => url);
  const images = await Promise.allSettled([...skin, ...scenes, sceneRoot + "brush.webp", sceneRoot + "brush-shop.webp"].map(async url => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }));
  if (!current()) return false;
  const apply = () => {
    if (current()) applyTheme(doc,id,images.slice(0, skin.length).every(image => image.status === "fulfilled"));
  };
  if (doc.startViewTransition && doc.documentElement.dataset.theme !== id) {
    doc.documentElement.style.setProperty("--skin-fade", (options.reducedMotion ? TIMING.fade : TIMING.screen) + "ms");
    await doc.startViewTransition(apply).updateCallbackDone;
  } else apply();
  return current();
}
