import type { TalismanTier } from "../content/types";

const deploymentBase = import.meta.env?.BASE_URL ?? "/";
const base = (deploymentBase.endsWith("/") ? deploymentBase : deploymentBase + "/") + "assets/immortality-cultivation/";
export const TALISMAN_ART = Object.fromEntries((["mortal", "spirit", "heaven"] as const).map(tier => {
  const version = tier === "heaven" ? "v6" : "v7";
  return [tier, { ground: `${base}ui/talismans/jade-scroll-${tier}.${version}-try1.1024-alpha.png`,
    hud: `${base}ui/talismans/jade-scroll-${tier}.${version}-hud-try1.128-alpha.png` }];
})) as Record<TalismanTier, { ground: string; hud: string }>;
export const TALISMAN_GLINT = base + "fx/frost-lance/ice-ult/glint.png";
export const TALISMAN_TINT: Readonly<Record<TalismanTier, readonly [number, number, number]>> = {
  mortal: [.78, .85, .9], spirit: [.18, .48, .9], heaven: [.9, .63, .2],
};

export const TALISMAN_COLUMN = base + "fx/frost-lance/light/light-column-loop-w2.atlas.png";
