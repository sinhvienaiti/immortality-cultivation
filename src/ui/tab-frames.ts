// KHUNG_NHAN_VAT.md. One 50 mm camera, chest height, top-left origin.
export const camera = { width: 1920, height: 1080, horizon: 520, lensMm: 50 } as const;
export const safe = { left: 1240, top: 90, right: 1900, bottom: 1020 } as const;
export type Box = { x: number; y: number; width: number; height: number };
export type Backdrop = 1 | 2 | 3 | 4 | 5 | 6;
type Crop = "waist" | "knees" | "standing" | "seated";
type Gaze = "player" | "selection" | "strings" | "line";
type Blocking = {
  label: string;
  actor: string;
  action: string;
  crop: Crop;
  gaze: readonly [Gaze, Gaze?];
  backdrop: Backdrop;
  behind: readonly string[];
  held: readonly string[];
  front: readonly string[];
};
// Use the paperSheet backgrounds, including the outcome overrides in results.ts.
const blocking = {
  shop: {
    label: "Shop", actor: "F1 Su Wanqing", action: "Offer the selected item with an open palm", crop: "waist",
    gaze: ["selection", "player"], backdrop: 1, behind: [], held: ["folding fan", "selected item"],
    front: ["wooden counter", "scales", "stock box"],
  },
  skills: {
    label: "Skills", actor: "M1 Xie Chen", action: "Point two fingers at the skill slot, sword energy at the tips", crop: "knees",
    gaze: ["selection"], backdrop: 3, behind: [], held: [], front: ["open sword manual"],
  },
  character: {
    label: "Character", actor: "Player", action: "Rest one hand on the hilt, show equipped gear", crop: "standing",
    gaze: ["player"], backdrop: 3, behind: [], held: ["equipped sword"], front: [],
  },
  pause: {
    label: "Pause", actor: "F5 Mu Yue", action: "Sit on the railing and pluck slowly", crop: "seated",
    gaze: ["strings", "player"], backdrop: 4, behind: ["stone railing"], held: ["pipa"], front: [],
  },
  settings: {
    label: "Settings", actor: "", action: "", crop: "waist",
    gaze: ["player"], backdrop: 4, behind: [], held: [], front: [],
  },
  words: {
    label: "Word book / Review", actor: "F7 Shen Mo", action: "Read aloud and trace the line", crop: "waist",
    gaze: ["line", "player"], backdrop: 6, behind: [], held: ["scroll", "brush"], front: [],
  },
  realm: {
    label: "Realm of Insight", actor: "M9 Bai Ze", action: "Meditate with one palm open", crop: "seated",
    gaze: ["player"], backdrop: 6, behind: ["cloud", "floating book"], held: ["luminous seal"], front: [],
  },
  goals: {
    label: "Goals", actor: "F9 Tuoba Yan", action: "Pin the bounty and glance back with a smile", crop: "knees",
    gaze: ["player"], backdrop: 6, behind: ["wooden board", "hawk on shoulder"], held: ["bounty"], front: [],
  },
  mode: {
    label: "Mode / Difficulty", actor: "M2 Lu Kuang", action: "Lean on the marker, tip the hat and point the way", crop: "standing",
    gaze: ["selection"], backdrop: 6, behind: ["milestone", "lantern"], held: [], front: [],
  },
  cards: {
    label: "Talismans / Cards", actor: "M4 Ji Wuyou", action: "Fan out three talismans with a half smile", crop: "waist",
    gaze: ["player"], backdrop: 3, behind: [], held: ["three talismans"], front: ["low table", "wine gourd"],
  },
  victory: {
    label: "Victory", actor: "Player", action: "Sheathe the blade and turn back, robes trailing", crop: "standing",
    gaze: ["player"], backdrop: 5, behind: [], held: ["sword", "scabbard"], front: [],
  },
  defeat: {
    label: "Defeat", actor: "M5 Xuan Ye", action: "Reach down from the steps to invite another attempt", crop: "knees",
    gaze: ["player"], backdrop: 2, behind: ["high steps"], held: [], front: ["low dark mist"],
  },
} as const satisfies Record<string, Blocking>;

export type Tab = keyof typeof blocking;
export const tabs = Object.keys(blocking) as Tab[];
const crops = {
  waist:    { x: 1240, y: 190, width: 660, height: 830, head: 128 },
  knees:    { x: 1250, y: 130, width: 640, height: 890, head: 110 },
  standing: { x: 1270, y: 100, width: 600, height: 920, head: 90 },
  seated:   { x: 1240, y: 290, width: 660, height: 730, head: 92 },
};

// Bottom-aligned, registered transparent plates. The front plate always occludes the actor.
export const order = ["behind", "contactShadow", "backHair", "body", "eyes", "hair", "sleeves",
  "hands", "held", "fingers", "counter", "front"] as const;
export type Layer = typeof order[number];

export function frameFor(tab: Tab) {
  const role: Blocking = blocking[tab];
  const { head, ...box } = crops[role.crop];
  const layers = order.filter(layer => {
    if (layer === "behind" || layer === "held" || layer === "front") return role[layer].length > 0;
    return layer !== "counter" || tab === "shop";
  });
  return {
    ...role, tab, box, layers, head, horizon: camera.horizon, turnLeftDeg: 28,
    counterY: tab === "shop" ? 860 : undefined,
    light: { key: "warm upper left", rim: "thin rear right", tintFrom: role.backdrop },
  };
}
export type Frame = ReturnType<typeof frameFor>;

// The head measurement comes from the authored plate, never from the file's height.
export function placement(frame: Frame, source?: { width: number; height: number; head: number }): Box {
  const box = frame.box;
  if (!source) return box;
  const { width, height, head } = source;
  if (![width, height, head].every(n => Number.isFinite(n) && n > 0) || head > height) throw Error("Invalid plate");
  const scale = Math.min(frame.head / head, box.width / width, box.height / height);
  const w = width * scale, h = height * scale;
  return { x: box.x + (box.width - w) / 2, y: box.y + box.height - h, width: w, height: h };
}
