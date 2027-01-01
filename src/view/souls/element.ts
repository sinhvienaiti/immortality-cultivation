import type { ReplayHeader } from "../../content/types";

const choices = ["fire", "ice", "thunder"] as const;
export type Element = "jade" | typeof choices[number];
type Match = Pick<ReplayHeader, "mode" | "souls" | "activity" | "wordElement"> & { previous?: Element };

/** Choose once at match creation. The replay keeps the result, independent of simulation RNG. */
export function wordElement(match: Match): Element {
  if (match.mode !== "survival" || !match.souls || match.activity) return "jade";
  if (match.wordElement && choices.includes(match.wordElement)) return match.wordElement;
  const available = choices.filter(value => value !== match.previous);
  return available[Math.floor(Math.random() * available.length)]!;
}

/** Milliseconds a blow is drawn (ice stays on its letter until the word ends), and how the waiting letters live. */
/** `told`: ms after the last key when the meaning may take the word's place: never over letters that still stand. */
export const strikes = {
  jade: undefined,
  fire: { each: 270, last: 560, told: 340, living: "blaze" },
  ice: { each: 520, last: 900, told: 330, living: "cleave" },
  thunder: { each: 230, last: 460, told: 390, living: "shock" },
} as const;
interface Tones { ink: string; deep: string; body: string; pale: string; core: string; pool: string; dusk: string; ghost: readonly [string, string]; burn: string }
/** Linear light: smoke, deep, body, pale, heart. */
export const tones: Record<Element, Tones> = {
  fire: { ink: "vec3(.0135, .0036, .0024)", deep: "vec3(.300, .0170, .0052)", body: "vec3(1.02, .180, .0135)", pale: "vec3(1., .500, .088)", core: "vec3(3.0, 2.25, 1.15)", pool: "vec3(1.62, .74, .20)", dusk: "vec3(.56, .43, .40)", ghost: ["vec3(.86, .42, .20)", "vec3(1., .84, .60)"], burn: "vec3(.0130, .0030, .0010)" },
  ice: { ink: "vec3(.0050, .0150, .0400)", deep: "vec3(.0120, .1050, .3600)", body: "vec3(.0900, .4700, 1.0)", pale: "vec3(.560, .880, 1.)", core: "vec3(2.35, 2.75, 3.1)", pool: "vec3(.42, .95, 1.55)", dusk: "vec3(.44, .51, .62)", ghost: ["vec3(.46, .70, .92)", "vec3(.88, .96, 1.)"], burn: "vec3(.0020, .0080, .0240)" },
  thunder: { ink: "vec3(.0100, .0040, .0330)", deep: "vec3(.0800, .0190, .3500)", body: "vec3(.330, .115, 1.05)", pale: "vec3(.740, .560, 1.)", core: "vec3(2.85, 2.6, 3.25)", pool: "vec3(.85, .55, 1.70)", dusk: "vec3(.47, .43, .60)", ghost: ["vec3(.60, .46, .92)", "vec3(.93, .88, 1.)"], burn: "vec3(.0060, .0020, .0240)" },
  jade: { ink: "vec3(.0026, .0242, .0331)", deep: "vec3(.0044, .1590, .1878)", body: "vec3(.0612, .7454, .6240)", pale: "vec3(.584, 1., .905)", core: "vec3(2.3, 2.9, 2.8)",
  pool: "vec3(.30, 1.55, 1.36)", dusk: "vec3(.34, .52, .56)", ghost: ["vec3(.46, .78, .77)", "vec3(.86, .95, .91)"], burn: "vec3(.0010, .0095, .0130)", },
};
