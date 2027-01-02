/** Page themes: the ground, the letters and one accent each. The stylesheet makes every other shade from them. */
import type { Options, OwnColors, ThemeId } from "../store";

export interface Theme {
  readonly name: string;
  readonly tone: "day" | "night";
  /** Read or typed next, labels, still to come, right, wrong, can be pressed. */
  readonly ground: string; readonly surface: string;
  readonly ink: string; readonly ink2: string; readonly later: string;
  readonly typed: string; readonly wrong: string;
  readonly accent: string; readonly onAccent: string;
}
const theme = (name: string, tone: Theme["tone"], list: string): Theme => {
  const [ground, surface, ink, ink2, later, typed, wrong, accent, onAccent] = list.split(" ").map((hex) => "#" + hex) as [string, string, string, string, string, string, string, string, string];
  return { name, tone, ground, surface, ink, ink2, later, typed, wrong, accent, onAccent };
};

export const PALETTES: Readonly<Record<Exclude<ThemeId, "system" | "own">, Theme>> = {
  night: theme("Moonlit", "night", "12162c 1a1f3c f3eefa b9c0e0 8790b5 7fdcc2 ff9dae b3c4ff 12162c"),
  slate: theme("Ink Stone", "night", "2a2c31 32353b e6e8ec b3b8c2 969ca8 93b4ff ff9a94 93b4ff 16181d"),
  pine: theme("Pine Night", "night", "10201b 182c25 eef5ee a9c2b5 7f9c8e a8e07a ff9f92 8fdcb4 0c1a15"),
  plum: theme("Plum Wine", "night", "22142a 2e1d38 f8ecf7 ceb0cf a283a8 f5b3e0 ff9a9a e0a2f0 22142a"),
  cinnabar: theme("Cinnabar", "night", "241513 311e1b fbeee6 d6b5a8 ac8a7e ffc27a ff8f88 ff9d7d 241513"),
  gold: theme("Black Gold", "night", "131210 1e1c18 f4ecd8 bfb39a 968b75 f0c866 ff9385 e9c46a 131210"),
  sea: theme("Deep Sea", "night", "0b2029 122d38 e6f6f8 a5c6cf 7a9fab 74e0e6 ffa08f 7fd3ee 0b2029"),
  raven: theme("Raven Feather", "night", "0d0e10 191a1c e9ebee b2b4b7 848588 c9d4e6 ff9a94 9fb0c8 0d0e10"),
  lantern: theme("Ghost Lantern", "night", "0b1a1a 172626 e4f5ef aebeba 80908d a6f0a0 ff9d92 63e0c0 0b1a1a"),
  ember: theme("Ember", "night", "1d120e 291e19 fbeadf c4b4ab 95877f ffc98a ff8f9c ff8a4c 1d120e"),
  rain: theme("Bamboo Rain", "night", "152019 212c24 eaf4e6 b5bfb3 8a958a 7fdca8 ffa08c a5d86e 152019"),
  thunder: theme("Thunder", "night", "171a2b 232636 eef1fb b8bbc7 8d909d 9fc0ff ff97a6 f5d547 171a2b"),
  fox: theme("Nine Tails", "night", "241a14 30261f fdf0e2 c7bbaf 998e83 f4d9a6 ff8f86 ffa04d 241a14"),
  lake: theme("Frozen Lake", "night", "14222e 202e39 eaf5fb b5c0c8 8c98a1 d1f0ff ffa39a 9be0ff 14222e"),
  smoke: theme("Violet Smoke", "night", "1c1828 282434 f1edfa bcb8c6 918d9c 9fdcd0 ff9ab0 b79bff 1c1828"),
  iron: theme("Iron Blade", "night", "212325 2c2e30 eceded b9bbbb 959697 d8dadc ffa48f e27777 212325"),
  lotus: theme("Lotus Pond", "night", "12231f 1e2e2a f5f3ee bcbfba 8f9591 8fe0b5 ffb08f ff9fbd 12231f"),
  copper: theme("Copper Bell", "night", "1f1b17 2b2622 f6ece0 c0b8ae 958e86 86cdb8 ff9488 e39a6b 1f1b17"),
  serpent: theme("Green Serpent", "night", "0f1c12 1b281e e9f6e6 b3c0b1 859284 d8e86e ff9a80 7be36a 0f1c12"),
  blood: theme("Blood Moon", "night", "1e0d12 2a191e fbe7ea c4b1b4 958387 ffb4a2 ffc15e ff5f74 1e0d12"),
  market: theme("Night Market", "night", "1a1030 261c3b f6ecff bfb5cb 9187a0 62e2f0 ffa070 ff74c8 1a1030"),
  bronze: theme("Old Bronze", "night", "22221a 2d2d25 f3f0df bfbdae 979588 9fcf9a ff9a84 cdb35a 22221a"),
  wolf: theme("Grey Wolf", "night", "282c32 33373d f2f4f6 c0c2c5 9fa2a6 b5e0c8 ffaba0 ffd28a 282c32"),
  dusk: theme("Dusk Road", "night", "2a2130 352c3b f9eef2 c5bbc2 a0969f e7a8d8 ff9a9a ffb07c 2a2130"),
  ocean: theme("Dragon King", "night", "0c1733 18233e e9f0ff b2bacc 838ca1 8ff0d8 ff9fa0 4fc3ff 0c1733"),
  day: theme("Paper", "day", "f1f5fe f8faff 141c3a 36426e 5d688f 17705f a81f35 3a52a6 ffffff"),
  tea: theme("Old Tea", "day", "f3e9d6 faf3e5 2e2114 5a4730 79654a 3c6a2c a62a1e 8a4b12 ffffff"),
  jade: theme("Jade Mist", "day", "e6f2ea f2f9f4 12291e 33523f 56715f 0c6b57 a62a33 146a4c ffffff"),
  peach: theme("Peach Blossom", "day", "fdeef0 fff7f8 3a1722 6a3c4a 8a5a68 1f6a62 b01730 b02a5c ffffff"),
  snow: theme("First Snow", "day", "ffffff f4f5f7 15171a 43484f 686e77 1a6b3c b3202c 1f5fbf ffffff"),
  rice: theme("Rice Field", "day", "f4f6e4 fafbf2 252a14 575b46 6b6f5b 1d6b4f a8281f 55701a ffffff"),
  silk: theme("White Silk", "day", "f8f5f0 fcfaf8 241f1a 595550 726e69 3e6475 a92a35 9a5b2e ffffff"),
  fog: theme("Morning Fog", "day", "e6e9ec f3f4f6 1b2127 4e5358 62676c 2d6a5a a82c3a 3b6079 ffffff"),
  apricot: theme("Apricot", "day", "fff0df fff8ef 35200f 675443 7c6958 2d6b58 a8222f b4501a ffffff"),
  celadon: theme("Celadon", "day", "dfeae4 eff5f2 14261f 45554e 596962 44549c a32a30 226a5b ffffff"),
  lilac: theme("Lilac Mist", "day", "f2edf9 f9f6fc 261a38 594f68 6f667d 1e6b62 ab2444 7346b0 ffffff"),
  sand: theme("Sand Road", "day", "ece1cd f6f0e6 2c2213 584e3e 6b6150 3a5f2a a1281c 7c5312 ffffff"),
  porcelain: theme("Blue Porcelain", "day", "eef4fa f7fafd 0e1e38 465469 616d80 0e6a78 ad2433 1c4fa8 ffffff"),
  persimmon: theme("Persimmon", "day", "fbf1ea fdf8f5 2b1610 5f4d47 7a6963 2f6a3c 9a1f4c bf3d14 ffffff"),
  leaf: theme("Young Leaf", "day", "eef7e6 f7fbf3 15260f 4b5a45 63715c 146a72 a92b25 2c7a22 ffffff"),
  letter: theme("Plain Letter", "day", "ededeb f6f6f5 1a1a19 4f4f4e 6a6a69 1f5d8c ad2628 4a4a47 ffffff"),
  rouge: theme("Rouge", "day", "f9e4e6 fcf2f3 35121a 66474d 7e6065 5a3d92 9c2a12 a81f45 ffffff"),
};

const channels = (hex: string): number[] => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const mix = (a: string, b: string, share: number): string => {
  const other = channels(b);
  return "#" + channels(a).map((n, i) => Math.round(n + (other[i]! - n) * share).toString(16).padStart(2, "0")).join("");
};
const light = (hex: string): number => channels(hex).map((n) => n / 255).map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)).reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i]!, 0);
/** How well two colours stand apart, 1 to 21. */
export const contrast = (a: string, b: string): number => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
};

/** The player's own six colours, with the shades between them filled in. */
export function ownTheme(own: OwnColors): Theme {
  const tone = light(own.ground) < 0.2 ? "night" : "day";
  return { name: "My own", tone, ...own, surface: mix(own.ground, own.ink, 0.05), ink2: mix(own.ink, own.ground, 0.25),
    onAccent: contrast(own.accent, "#ffffff") > contrast(own.accent, "#101218") ? "#ffffff" : "#101218" };
}
export const themeName = (id: ThemeId): string => (id === "system" ? "As this computer" : id === "own" ? "My own colours" : PALETTES[id].name);
/** Another theme of the wanted kind. */
export function nextTheme(now: ThemeId, kind: Options["shuffle"], roll: number): ThemeId {
  const ids = (Object.keys(PALETTES) as (keyof typeof PALETTES)[]).filter((id) => id !== now && (kind === "any" || PALETTES[id].tone === kind));
  return kind === "off" ? now : ids[roll % ids.length]!;
}
export function themeOf(options: Pick<Options, "theme" | "colors">, dark: boolean): Theme {
  return options.theme === "own" ? ownTheme(options.colors) : PALETTES[options.theme === "system" ? (dark ? "night" : "day") : options.theme];
}
/** Writes a theme on a node; everything inside it follows. */
export function wear(node: HTMLElement, { tone, ground, surface, ink, ink2, later, typed, wrong, accent, onAccent }: Theme): void {
  node.dataset.theme = tone;
  for (const [name, value] of Object.entries({ ground, surface, ink, "ink-2": ink2, later, "theme-typed": typed, wrong, accent, "on-accent": onAccent })) node.style.setProperty("--" + name, value);
}

export const FONT_NAMES: Record<Options["font"], string> = { clean: "Clean", plain: "Plain", book: "Book", novel: "Novel", wide: "Wide", typewriter: "Typewriter", computer: "System", own: "My own" };
