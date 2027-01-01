import { BLADEFALL } from "../content/data/forge";
import { HIT_AREA } from "../content/hit-area";
import { SURVIVAL } from "../content/rules";
import type { SkillEffect, World } from "../content/types";

const metres = (mm: number): string => mm / 1000 + " m";
const radius = (mm: number): string => metres(mm) + " radius";

/** Describe the hit area, not the distance used to acquire a target. */
export function skillRange(effect: SkillEffect, world?: Pick<World, "header" | "souls"> | null): string {
  const survival = world?.header?.mode === "survival";
  const scale = survival ? SURVIVAL.heroAreaPm / 1000 : 1;
  switch (effect.kind) {
    case "auto": return metres(effect.rangeMm) + " range";
    case "dash": return metres(effect.distanceMm) + " dash";
    case "line-volley": {
      const width = metres(survival ? SURVIVAL.slot1HitWidthMm : effect.widthMm);
      return (world?.souls ? "To the nearest beast" : metres(effect.lengthMm) + " long") + ", " + width + " wide";
    }
    case "line": return metres(effect.lengthMm) + " long, " + metres(effect.widthMm * scale) + " wide";
    case "zone": return radius(Math.max(effect.radiusMm, effect.fallRadiusMm));
    case "ultimate": return radius(effect.radiusMm * scale);
    case "crescent-barrage": {
      const pm = world && !survival ? Math.round(1_000_000 / SURVIVAL.heroAreaPm) : 1000;
      return metres(Math.round(effect.heavyWidthMm * pm / 1000)) + " wide sweep";
    }
    case "ward": return "Around you";
    case "frost-lance": return radius(effect.finishRadiusMm);
    case "van-kiem": return radius(effect.bigRadiusMm);
    case "forge": {
      if (effect.pressure) return radius(effect.pressure.radiusMm) + " · Wave to " + metres(Math.max(...effect.strikes.map(s => s.radiusMm)));
      if (world?.header?.hitArea === 1 && effect === BLADEFALL.effect) return radius(HIT_AREA.bladefallFinishMm);
      const lengths = effect.strikes.flatMap(strike => strike.lengthMm ?? []);
      return lengths.length ? metres(Math.max(...lengths)) + " long"
        : radius(Math.max(0, ...effect.strikes.filter(s => s.w100 > 0).map(s => s.radiusMm)));
    }
    case "mirror": return "Beside you · " + effect.damagePm / 10 + "% damage each";
    default: return effect satisfies never;
  }
}
