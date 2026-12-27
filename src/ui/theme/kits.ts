import { paintings, sceneRoot } from "./paintings";
import slices from "./slices.json";

export type SkinFamily = "light" | "demon";
export interface SkinTokens {
  readonly s: string;
  readonly v: string;
  readonly ink: string;
  readonly "ink-2": string;
  readonly vien: string;
  readonly to: string;
  readonly nhan: string;
  readonly "nhan-sang": string;
  readonly quang: string;
  readonly chinh: string;
  readonly bong: string;
  readonly "a-hud": number;
  readonly "a-go": number;
  readonly "a-cua": number;
  readonly "a-man": number;
  readonly "a-tip": number;
  readonly ranh: string;
}

export const FAMILY = {
  light: { nguy:"#8E2239", "nguy-nen":"rgba(255,240,243,.8)", "go-net":"#2A93BB", "go-nen":"rgba(176,232,248,.9)", "o-chon":"rgba(255,255,255,.66)" },
  demon: { nguy:"#FFA3B4", "nguy-nen":"rgba(94,18,46,.55)", "go-net":"#7FE0F8", "go-nen":"rgba(38,118,150,.42)", "o-chon":"rgba(190,110,235,.22)" },
} as const;

const moon: SkinTokens = {
  s:"246 249 255", v:"222 230 250", ink:"#17264A", "ink-2":"#33456E",
  vien:"rgba(255,255,255,.94)", to:"rgba(84,108,176,.28)", nhan:"#4A63B8", "nhan-sang":"#A9BBF6",
  quang:"rgba(150,172,250,.75)", chinh:"linear-gradient(#E9EFFF,#B4C6F7)", bong:"0 16px 38px rgba(48,66,128,.20)",
  "a-hud":.76, "a-go":.86, "a-cua":.72, "a-man":.62, "a-tip":.90, ranh:"rgba(20,38,58,.20)",
};
const flower: SkinTokens = {
  ...moon, s:"255 250 246", v:"250 236 238", ink:"#3A2740", "ink-2":"#5A4258",
  vien:"rgba(255,255,255,.95)", to:"rgba(170,110,130,.26)", nhan:"#9A4F72", "nhan-sang":"#F6B9C6",
  quang:"rgba(250,186,196,.75)", chinh:"linear-gradient(#FFF1EE,#F8C9C8)", bong:"0 16px 38px rgba(120,78,100,.18)",
};
const lotus: SkinTokens = {
  s:"22 14 38", v:"36 22 54", ink:"#F6EEFF", "ink-2":"#CDBFE2",
  vien:"rgba(226,190,255,.62)", to:"rgba(190,120,240,.30)", nhan:"#D58BF0", "nhan-sang":"#F0C4FF",
  quang:"rgba(196,96,238,.62)", chinh:"linear-gradient(rgba(206,140,240,.55),rgba(126,58,178,.66))", bong:"0 18px 44px rgba(12,4,26,.45)",
  "a-hud":.70, "a-go":.80, "a-cua":.64, "a-man":.46, "a-tip":.86, ranh:"rgba(240,225,255,.24)",
};
function kit(label: string, path: string | null, family: SkinFamily, tokens: SkinTokens, details = false) {
  return {label, path, family, tokens, details} as const;
}
function tint(base: SkinTokens, nhan: string, s: string, v: string): SkinTokens {
  const mix = (n: number, other: string) => `color-mix(in srgb,${nhan} ${n}%,${other})`;
  return { ...base, nhan, s, v, "nhan-sang":mix(48,"white"), quang:mix(45,"transparent"),
    to:mix(28,"transparent"), vien:base === lotus ? mix(62,"transparent") : base.vien,
    chinh:`linear-gradient(${mix(12,"transparent")},${mix(26,"transparent")})` };
}

// Path metadata also describes future paths. Only the two live save IDs follow automatically.
export const KITS = {
  moonlight: kit("Moonlight", null, "light", moon, true),
  blossom: kit("Blossom", null, "light", flower, true),
  "black-lotus": kit("Black Lotus", "demon", "demon", lotus, true),
  "heavenly-sword": kit("Heavenly Sword", "sword", "light", tint(moon,"#3E6F96","241 248 255","215 232 250"), true),
  "spirit-cloud": kit("Spirit Cloud", "sigil", "light", tint(moon,"#6A55A8","249 246 255","232 222 250"), true),
  "green-bamboo": kit("Green Bamboo", "body", "light", tint(moon,"#2F7A63","241 254 246","211 240 231")),
  "golden-lotus": kit("Golden Lotus", "buddha", "light", tint(flower,"#8A6420","255 252 240","247 236 214")),
  "phoenix-feather": kit("Phoenix Feather", "mage", "light", tint(flower,"#A4532F","255 246 239","255 224 207")),
  "blood-moon": kit("Blood Moon", "demon", "demon", tint(lotus,"#F0A9A0","38 12 30","55 16 43")),
  nethermist: kit("Nethermist", "demon", "demon", tint(lotus,"#7FD9C6","10 27 37","12 34 52")),
} as const;
export type SkinId = keyof typeof KITS;
export type SkinChoice = "path" | SkinId;
export const SKINS = Object.keys(KITS) as SkinId[];
export function isSkinChoice(value: unknown): value is SkinChoice {
  return value === "path" || (typeof value === "string" && Object.hasOwn(KITS, value));
}
export function resolveTheme(choice: SkinChoice, path: string | null = null): SkinId {
  if (choice !== "path") return choice;
  return (path === "sword" || path === "sigil") ? SKINS.find(id => KITS[id].path === path)! : "moonlight";
}

const surfaces = ["troi", "bai-lung", "cua-tren", "cua-than", "cua-duoi"];
const details = ["nut-chinh", "nut-phu", "vong", "hoa-tiet"];

export function skinImages(id: SkinId) {
  const dir = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/skins/" + id + "/";
  return (KITS[id].details ? surfaces.concat(details) : surfaces).map(name => dir + name + ".webp");
}
export function themeArt(id: SkinId, ready = true) {
  const paths = ready ? skinImages(id) : [];
  const vars: Record<string,string> = {};
  // Clear optional layers too when switching to a kit with hairlines only.
  surfaces.concat(details).forEach((name, i) => {
    vars["--" + name] = paths[i] ? `url("${paths[i]}")` : name === "troi" ? "var(--sky-fallback)" : "none";
  });
  // Hairline kits have no painted ring. Keep the fallback local to the battle bar.
  vars["--hud-ring"] = vars["--vong"] === "none"
    ? 'url("' + (import.meta.env?.BASE_URL ?? "/") + 'assets/immortality-cultivation/ui/skins/moonlight/vong.webp")'
    : "var(--vong)";
  for (const [scene, url] of paintings(id)) vars["--scene-" + scene] = 'url("' + url + '")';
  vars["--brush"] = 'url("' + sceneRoot + 'brush.webp")';
  vars["--brush-shop"] = 'url("' + sceneRoot + 'brush-shop.webp")';
  // Retain the custom property names for screens still referencing old slices.
  for (const {file} of slices) {
    const prefix = "--th-" + file.replace(/\.png$/, "");
    vars[prefix + "-img"] = "none";
    vars[prefix + "-slice"] = "0";
  }
  return vars;
}
