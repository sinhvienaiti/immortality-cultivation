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
  day: theme("Paper", "day", "f1f5fe f8faff 141c3a 36426e 5d688f 17705f a81f35 3a52a6 ffffff"),
  tea: theme("Old Tea", "day", "f3e9d6 faf3e5 2e2114 5a4730 79654a 3c6a2c a62a1e 8a4b12 ffffff"),
  jade: theme("Jade Mist", "day", "e6f2ea f2f9f4 12291e 33523f 56715f 0c6b57 a62a33 146a4c ffffff"),
  peach: theme("Peach Blossom", "day", "fdeef0 fff7f8 3a1722 6a3c4a 8a5a68 1f6a62 b01730 b02a5c ffffff"),
  snow: theme("First Snow", "day", "ffffff f4f5f7 15171a 43484f 686e77 1a6b3c b3202c 1f5fbf ffffff"),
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
export function themeOf(options: Pick<Options, "theme" | "colors">, dark: boolean): Theme {
  return options.theme === "own" ? ownTheme(options.colors) : PALETTES[options.theme === "system" ? (dark ? "night" : "day") : options.theme];
}
/** Writes a theme on a node; everything inside it follows. */
export function wear(node: HTMLElement, { tone, ground, surface, ink, ink2, later, typed, wrong, accent, onAccent }: Theme): void {
  node.dataset.theme = tone;
  for (const [name, value] of Object.entries({ ground, surface, ink, "ink-2": ink2, later, "theme-typed": typed, wrong, accent, "on-accent": onAccent })) node.style.setProperty("--" + name, value);
}

export const FONT_NAMES: Record<Options["font"], string> = { clean: "Clean", plain: "Plain", book: "Book", novel: "Novel", wide: "Wide", typewriter: "Typewriter", computer: "System", own: "My own" };
