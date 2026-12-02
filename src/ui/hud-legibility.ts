/** Glyph contour used by the frameless HUD over stone, ice and flashes. */
export const HUD_INK = "#080c14";
export function textContrast(foreground: string, background: string): number {
  const luminance = (hex: string): number => [1, 3, 5].reduce((sum, at, i) => {
    const s = parseInt(hex.slice(at, at + 2), 16) / 255;
    return sum + [.2126, .7152, .0722][i]! * (s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4);
  }, 0);
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

/** Preserve the feedback hue; lift only colours below the HUD's 7:1 minimum. */
export function hudTextColour(hex: string): string {
  if (textContrast(hex, HUD_INK) >= 7) return hex;
  const channels = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
  for (let mix = .05; mix <= 1; mix += .05) {
    const lifted = "#" + channels.map(c => Math.round(c + (255 - c) * mix).toString(16).padStart(2, "0")).join("");
    if (textContrast(lifted, HUD_INK) >= 7) return lifted;
  }
  return "#ffffff";
}
