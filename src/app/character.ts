import type { LocalState, World } from "../content/types";
import { cardParam, cardStacks } from "../sim/card-effects";
import { mulDiv } from "../sim/fixed";
import { compareAttributes, readAttributes, type Attribute, type Attributes } from "./attributes";
import type { SaveV2 } from "./progress";
import type { PaceMeter } from "./typing-pace";

export interface Difference { name: string; old: Attribute; next: Attribute }
export interface CharacterData {
  current: Attributes;
  differences: Difference[];
  card: "preview" | "owned" | "unavailable";
  trend: readonly number[];
}

// The same one-card trade as xu74, on shallow copies. No grant, event, RNG or clock change.
export function characterData(w: World, local: LocalState, meter: PaceMeter, save?: SaveV2): CharacterData {
  const current = readAttributes(w, local, meter, save);
  const trend = meter.recentPace();
  const id = "glass-meridian";
  const empty = { current, differences: [], trend };
  if (!local.survival || !w.cards) return { ...empty, card:"unavailable" };
  if (cardStacks(w, id, local.seat)) return { ...empty, card:"owned" };
  const probe: World = { ...w, cards:{ ...w.cards, owned:[...w.cards.owned, id] } };
  const cut = cardParam(probe, id, "maxHpReductionPm", local.seat);
  if (!cut) return { ...empty, card:"unavailable" };
  const hpMax = mulDiv(local.hpMax, 1000 - cut, 1000);
  const next = readAttributes(probe, { ...local, hpMax, hp:Math.min(local.hp, hpMax) }, meter, save);
  const differences: Difference[] = [];
  for (const {key, before, after, delta} of compareAttributes(current, next)) {
    if (!before || !after || !delta) continue;
    const slot = current.slots.find(s => key === "slot." + s.slot + ".bonus");
    if (key === "stats.hpMax" || slot) differences.push({name:slot?.name ?? "Max health", old:before, next:after});
  }
  return { current, differences, trend, card:"preview" };
}
