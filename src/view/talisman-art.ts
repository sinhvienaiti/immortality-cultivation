import type { TalismanTier } from "../content/types";

const deploymentBase = import.meta.env?.BASE_URL ?? "/";
const base = (deploymentBase.endsWith("/") ? deploymentBase : deploymentBase + "/") + "assets/immortality-cultivation/";
export const TALISMAN_ART = Object.fromEntries((["mortal", "spirit", "heaven"] as const).map(tier => {
  // Owner, 28/12/2026: jade gourd, crystal sword, tasselled scroll (xm234, xm232).
  return [tier, { ground: `${base}ui/talismans/drop-${tier}.v1.512.webp`, hud: `${base}ui/talismans/drop-${tier}.v1.hud.128.webp` }];
})) as Record<TalismanTier, { ground: string; hud: string }>;
export const TALISMAN_GLINT = base + "fx/frost-lance/ice-ult/glint.png";
export const TALISMAN_TINT: Readonly<Record<TalismanTier, readonly [number, number, number]>> = {
  mortal: [.3, .85, .58], spirit: [.18, .48, .9], heaven: [.9, .63, .2],
};

/** Owner, 28/12/2026: thin silk rising in place of the old light column, which read as sticks. */
export const TALISMAN_LIGHT_ART = {
  silk: base + "fx/forge/vfx/silk-wind/demo-2d-v2/G1.v1-try1-alpha.png",
  mist: base + "fx/crescent-w1/smoke_01.webp",
};
