// CHE_DO_CHU_SONG §3. xu40 names only. Lifetime in spawn intervals × 100,
// side step in centimetres, ticks per gait. No UI or pose dependency.
export const GAITS = {
  flame: [540, 100, 50], wind: [480, 230, 110], heavy: [690, 45, 155],
  whisper: [650, 50, 140], sharp: [510, 125, 64], water: [570, 180, 128],
  grow: [660, 90, 115], fall: [540, 65, 90], fast: [390, 60, 40],
  sleep: [700, 40, 195], love: [610, 100, 68], fear: [520, 150, 57],
  proud: [550, 50, 90], dance: [580, 215, 70], climb: [590, 120, 120],
  break: [520, 100, 80], light: [530, 65, 70], shadow: [550, 170, 140],
  cold: [610, 40, 30], fly: [475, 240, 130], spin: [560, 155, 55],
  hide: [680, 200, 135], strong: [460, 0, 90], calm: [640, 45, 200],
} as const;
type Entry = readonly [string, keyof typeof GAITS];
export const PACKS = {
  animals: [["cat","sleep"],["dog","love"],["fox","hide"],["wolf","proud"],["bear","heavy"],
    ["fish","water"],["bird","fly"],["horse","fast"],["lion","strong"],["snake","fear"],["tiger","sharp"]],
  colors: [["red","flame"],["blue","water"],["green","grow"],["yellow","light"],["black","shadow"],
    ["white","cold"],["pink","love"],["orange","dance"],["purple","proud"],["silver","sharp"],["gold","heavy"]],
  actions: [["hide","hide"],["climb","climb"],["fall","fall"],["break","break"],["sing","dance"],
    ["whisper","whisper"],["dance","dance"],["spin","spin"],["jump","fly"],["run","fast"],["grow","grow"]],
  traits: [["brave","strong"],["fast","fast"],["slow","sleep"],["calm","calm"],["shy","fear"],
    ["strong","strong"],["proud","proud"],["quick","fast"],["light","light"],["heavy","heavy"],["cold","cold"]],
  nature: [["wind","wind"],["fire","flame"],["water","water"],["rain","fall"],["snow","cold"],
    ["storm","break"],["ice","cold"],["cloud","fly"],["sun","light"],["moon","calm"],["tree","grow"]],
} as const satisfies Record<string, readonly Entry[]>;

export const RUNAWAY = {
  packs: PACKS, gaits: GAITS,
  // WPM, ticks between arrivals, gate HP.
  pace: [[10,320,4],[15,224,4],[20,178,4],[25,149,5],[30,131,5],[35,118,6],
    [45,100,6],[53,91,6],[60,85,6],[70,78,7],[90,69,6],[150,56,7]],
  duration: 240 * 60, chain: 3, radius: 13, hideTicks: 48,
  offsets: [0, 1, 2, 1, 0, -1, -2, -1],
  lanes: [-15,-10,-5,0,5,10,15], depth: 27,
  label: { width:164, height:60, gap:10, lift:16, margin:8, footer:100 },
  retry: 6, minLife: 360, swayCm: 110,
} as const;
