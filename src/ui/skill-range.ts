import type { SkillEffect } from "../content/types";

const metres = (mm: number): string => Math.round(mm / 1000) + " m";
const radius = (mm: number): string => metres(mm) + " radius";

/** Describe the hit area, not the distance used to acquire a target. */
export function skillRange(effect: SkillEffect): string {
  switch (effect.kind) {
    case "auto": return metres(effect.rangeMm) + " range";
    case "dash": return metres(effect.distanceMm) + " dash";
    case "line-volley":
    case "line": return metres(effect.lengthMm) + " long, " + metres(effect.widthMm) + " wide";
    case "zone": return radius(Math.max(effect.radiusMm, effect.fallRadiusMm));
    case "ultimate": return radius(effect.radiusMm);
    case "crescent-barrage": return metres(effect.heavyWidthMm) + " wide sweep";
    case "ward": return "Around you";
    case "frost-lance": return radius(effect.finishRadiusMm);
    case "van-kiem": return radius(effect.bigRadiusMm);
    case "forge": {
      const lengths = effect.strikes.flatMap(strike => strike.lengthMm ?? []);
      return lengths.length ? metres(Math.max(...lengths)) + " long"
        : radius(Math.max(0, ...effect.strikes.map(strike => strike.radiusMm)));
    }
    case "mirror": return "Beside you · " + effect.damagePm / 10 + "% damage each";
    default: return effect satisfies never;
  }
}
