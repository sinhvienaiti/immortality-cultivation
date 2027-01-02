/** Display units only. Saves and rules stay in WPM. */
import type { Options } from "../store";

const FACTORS = { wpm: 1, cpm: 5, wps: 1 / 60, cps: 5 / 60, wph: 60 };
let factor = 1;
let digits = 0;
let speedDigits = 0;
let name = "WPM";

export function setUnits(options: Pick<Options, "unit" | "decimals">): void {
  const { unit } = options;
  factor = FACTORS[unit];
  name = unit.toUpperCase();
  digits = options.decimals ? 2 : 0;
  speedDigits = unit === "wph" ? 0 : unit === "wps" || unit === "cps" ? Math.max(1, digits) : digits;
}
export const unitName = (): string => name;
/** A WPM in the chosen unit, for charts. */
export const inUnit = (wpm: number): number => wpm * factor;
export const speedText = (wpm: number): string => inUnit(wpm).toFixed(speedDigits);
export const percentText = (percent: number): string => (digits === 0 ? String(Math.round(percent)) : percent.toFixed(digits)) + "%";
export const pointsText = (points: number): string => points.toLocaleString("en-US");
