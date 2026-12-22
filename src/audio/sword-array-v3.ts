// Source: games/.wt-ic-lab-all/src/lab/{sword-array-v3,sound}.ts @deb5902.
// xa158c r7 marks on the sim clock. The game mixer owns the voices and stereo mix.
import type { SimEvent } from "../content/types";
import type { SoundCard } from "./catalog";
import type { CrescentCue } from "./crescent-w1";

const takes = {
  "ult-preverb-swell": [1412, .3], "fs-hum": [6000, .2],
  "fs-launch": [1000, .3], "ult-release-instant": [4800, .3],
  "fs-whoosh-4": [1500, .25], "fs-flyby-2": [1200, .2], "fs-whoosh-2": [1500, .25],
  "fs-stake-1": [2000, .3], "fs-stake-2": [2000, .3], "fs-stake-4": [2000, .3],
  "guard-body": [410, 0], "ult-climax-boom": [4800, .3], "boss-phase-shockwave": [2986, .1],
  "ult-close-tail": [4800, .3], "twin-pearl-shimmer": [3000, .3],
} as const;
type Take = keyof typeof takes;
const id = (name: Take) => "sword-array-v3:" + name;
export const ARRAY_SOUNDS: readonly SoundCard[] = (Object.keys(takes) as Take[]).map(name => ({
  id: id(name), purpose: "Swordfall Formation " + name, milestone: "M0a", silent: false,
  shape: { prepare: "gather", attack: "sword contact", body: "metal resonance", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/sword-array-v3/" + name + ".ogg"],
  size: name === "ult-climax-boom" ? "huge" : "large", lengthMs: takes[name][0],
  gainDb: -2, pitch: [1, 1], bus: "self", priority: 4,
}));
export const arrayCard = (key: string) => key.startsWith("sword-array-v3:") ? ARRAY_SOUNDS.find(c => c.id === key) : undefined;

type Mark = CrescentCue & { at: number };
function marks(seed: number, turn: number) {
  const list: Mark[] = [];
  const add = (at: number, name: Take, gain = 1, rate = 1, major = false) =>
    list.push({ at, id: id(name), gainDb: 20 * Math.log10(gain), rate, send: takes[name][1], major });
  add(0, "ult-preverb-swell");
  add(6, "fs-hum", .58);
  add(48, "fs-launch", 1, 1, true);
  add(48, "ult-release-instant", .78);
  const stakes = ["fs-stake-1", "fs-stake-2", "fs-stake-4"] as const;
  for (let i = 0; i < 6; i++) {
    const v = Math.sin(311.7 + (7 * seed + i * 17) * 127.1) * 43758.5453;
    const rate = 1 + .03 * Math.sin((v - Math.floor(v)) * Math.PI * 2);
    add(48 + i * 2, "fs-whoosh-4", .38, rate);
    add(84 + i * 2, stakes[i % 3]!, .52, rate);
  }
  add(1.04 * 60, "fs-flyby-2");
  add(1.23 * 60, "fs-whoosh-2");
  for (let k = 0; k < 10; k++) {
    const at = 96 + 30 * k;
    add(at, "guard-body", .5, 1 + .03 * Math.sin(at / 60 * 8 + turn));
  }
  add(384, "ult-climax-boom", 1, 1, true);
  add(384, "boss-phase-shockwave", .82);
  add(396, "ult-close-tail");
  add(480, "twin-pearl-shimmer");
  return list.sort((a, b) => a.at - b.at);
}

export class ArrayCues {
  private casts: { tick: number; marks: Mark[]; next: number }[] = [];
  open(e: Extract<SimEvent, { type: "skill-fx" }>) {
    if (e.stage !== "zone-open" || !e.array?.stakes?.length) return;
    const turn = e.array.stakes[0]!.angleDeg * Math.PI / 180 + Math.atan2(e.x - e.toX, e.z - e.toZ);
    this.casts.push({ tick: e.array.castTick, marks: marks(e.array.castId, turn), next: 0 });
  }
  advance(tick: number): CrescentCue[] {
    const due: CrescentCue[] = [];
    for (const cast of this.casts) {
      while (cast.next < cast.marks.length && tick - cast.tick >= cast.marks[cast.next]!.at)
        due.push(cast.marks[cast.next++]!);
    }
    this.casts = this.casts.filter(c => c.next < c.marks.length && tick >= c.tick);
    return due;
  }
  clear() { this.casts.length = 0; }
}
