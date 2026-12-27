// Canon §15.1–2 and TU_LUYEN §4. Meta only. Never include in a replay header.
export const REALMS = [
  { name: "Qi Refining", costs: [100, 118, 139], wave: 9, boss: 80 },
  { name: "Foundation Establishment", costs: [164, 194, 229], wave: 15, boss: 130 },
  { name: "Golden Core", costs: [270, 319, 376], wave: 24, boss: 226 },
  { name: "Nascent Soul", costs: [444, 523, 618], wave: 40, boss: 352 },
  { name: "Spirit Transformation", costs: [729, 860, 1015], wave: 66, boss: 568 },
  { name: "Void Refinement", costs: [1197, 1413, 1667], wave: 108, boss: 947 },
  { name: "Integration", costs: [1967, 2321, 2739], wave: 178, boss: 1537 },
] as const;

// Every title is available. Pending content is a roadmap, never an access check.
const titles = [
  ["First Spark", "Tide Watcher", "Storm Walker"],
  ["Seal Keeper", "Twin Scrolls", "Golden Dawn"],
  ["Lotus Heart", "Keeper of Rhythm", "Soul Awakened"],
  ["Element Seeker", "Twin Currents", "Spirit Unbound"],
  ["Moonlit Blade", "Last Sentinel", "Void Walker"],
  ["Echo Keeper", "Tide Weaver", "Heaven and Earth"],
  ["Sixfold Sage", "Mirror Master", "Grandmaster"],
] as const;
const pending = [
  ["Counter Practice", "Grand Tide Preview", "Dao Fruit"],
  ["Sigil Path lesson", "Second Loadout", "Staggered Waves"],
  ["Lotus Path lesson", "Rhythm Mirror", "Element Switch"],
  ["Five Elements lesson", "Twin Affinities", "Break the Siege"],
  ["Demon Path lesson", "Last Stand", "Two Toughest Waves"],
  ["Echo Battle", "Mixed Tide", "Boss Rush"],
  ["Six Paths", "Mirror Trial", "Replay All Tribulations"],
] as const;

let total = 0;
export const RANKS = REALMS.flatMap((realm, k) => realm.costs.map((cost, i) => {
  total += cost;
  return { realm: k, name: realm.name, period: ["Early", "Middle", "Late"][i]!,
    cost, threshold: total, trial: i === 2, title: titles[k]![i]!, pending: pending[k]![i]! };
}));
