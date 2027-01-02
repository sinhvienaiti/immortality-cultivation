/** How a speed is written: words or characters a minute, whole or with two decimals. Saves and rules stay in WPM. */
import type { Options } from "../store";

let factor = 1;
let digits = 0;
let name = "WPM";

export function setUnits(options: Pick<Options, "unit" | "decimals">): void {
  const cpm = options.unit === "cpm";
  factor = cpm ? 5 : 1;
  name = cpm ? "CPM" : "WPM";
  digits = options.decimals ? 2 : 0;
}
export const unitName = (): string => name;
/** A WPM in the chosen unit, for charts. */
export const inUnit = (wpm: number): number => wpm * factor;
export const speedText = (wpm: number): string => (wpm * factor).toFixed(digits);
export const percentText = (percent: number): string => (digits === 0 ? String(Math.round(percent)) : percent.toFixed(digits)) + "%";
export const pointsText = (points: number): string => points.toLocaleString("en-US");
