import type { ConsumableId, MechanismId } from "../types";

export type StockId = MechanismId | ConsumableId;
export const RANKS = ["Common", "Rare", "Epic"] as const;
export type Rank = typeof RANKS[number];
type Category = "Control" | "Attack" | "Heal" | "Guard" | "Talisman";
type Listing = { category: Category; effects: readonly [string, string, string] };

export const STOCK = {
  "kiem-thung": { category: "Control", effects: ["Slows and wounds foes", "Pulses push foes back", "Pulses push and briefly pin foes"] },
  "loi-phu-tru": { category: "Attack", effects: ["Strikes nearby foes", "Lightning slows each target", "Slows and strikes ground and airborne foes"] },
  "phong-an-vong": { category: "Control", effects: ["Binds a nearby foe", "Binding wounds the trapped foe", "Binding wounds and slows surrounding foes"] },
  "hoi-xuan-dan": { category: "Heal", effects: ["Restores Health over time", "Restores Health and grants a shield", "Instant healing, recovery and stronger shield"] },
  "kim-than-phu": { category: "Guard", effects: ["Shields your Health", "Shields and restores Health over time", "Shields, heals and pushes nearby foes away"] },
  "loi-hoa-phu": { category: "Talisman", effects: ["Blasts foes at range", "Blast scatters and briefly binds foes", "Stronger blast scatters and briefly binds foes"] },
} as const satisfies Record<StockId, Listing>;

export const SHOP_V2 = {
  version: 4, stakesEpicPct: 220, pillInstantPct: 10, upgradePct: [36, 54], damagePct: [100, 125, 160], stock: STOCK, ranks: RANKS, pricePct: [100, 110, 120],
  // Prep, then rests. Cumulative thresholds out of 100.
  thresholds: [[80, 98], [65, 100], [55, 95], [45, 90], [35, 83], [30, 75]],
  word: "trade", fees: [10, 20, 30], salt: 0x786706,
  stakesPushMm: 500, stakesPinMs: 200, chainSlowPct: 20, slowMs: 1500,
  netW100: 15, netEpicW100: 40, netSlowPct: 30, radiusMm: 3000, shieldPct: 8, shieldMs: 4000, epicShieldPct: 12, epicShieldMs: 8000,
  healPct: 8, healMs: 2000, wardPushMm: 1500, blastEpicW100: 240, blastPushMm: 1000, blastPinMs: 300,
} as const;

export interface Stall {
  ids?: StockId[];
  heldOffer?: number;
  message?: "Pouch full";
  ranks: Rank[];
  rolls: number;
  held: StockId | null;
  bargain: { offer?: number; id: ConsumableId; price: number } | null;
}
export type StockCommand =
  | { readonly type: "shop-hold"; readonly seat: number; readonly item: StockId; readonly offer?: number }
  | { readonly type: "shop-roll"; readonly seat: number; readonly word: string };
