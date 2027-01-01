/**
 * Sound of the skills of content/data/forge.ts: the marks their lab modules play, on the sim's clock from `forge-cast`. Additional recorded takes come from scripts/bake-forge-beasts.mjs.
 */
import { skillById } from "../content/data/skill-registry";
import type { ForgeFx, MirrorFx, SkillId } from "../content/types";
import { GO, HIT } from "../content/data/dragon-clock";
import { BREACH_TICK, PLUNGE_TICK, SHIFT, GONE, whaleBlows, filmSeed } from "../content/data/sky-whale-clock";
import type { SoundCard } from "./catalog";
import meteor from "./meteor-takes.json";
import earth from "./earth-takes.json";
import bloodMoon from "./blood-moon-takes.json";
import flameDecree from "./flame-decree-takes.json";
import oneThought from "./one-thought-takes.json";
import buddhaPalm from "./buddha-palm-takes.json";
import tempestPalms from "./tempest-palms-takes.json";
import swordRain from "./sword-rain-takes.json";
import fireSea from "./fire-sea-takes.json";
import water from "./water-takes.json";
import bell from "./bell-takes.json";
import { STAND, STAY, TOLLS } from "../content/data/bell-clock";
import voidSword from "./void-takes.json";
import takes from "./forge-takes.json";
import { VAN_SOUNDS, vanCard, vanSoundId, type VanTake } from "./van-kiem-v13";
import type { SkillCue } from "./skill-sounds";

type BeastTake = keyof typeof takes;
/** Meteor Fall, Void Sword, Heaven Bell, Earthsplitter, Tidebreaker, Fire Sea, Blood Moon and Flame Decree: the films' own records of their sounds (scripts/bake-film-sounds.mjs). */
type MeteorTake = keyof typeof meteor.takes;
type EarthTake = `earthsplitter:${keyof typeof earth.takes}`;
type BloodMoonTake = `blood-moon:${keyof typeof bloodMoon.takes}`;
type FlameDecreeTake = `flame-decree:${keyof typeof flameDecree.takes}`;
type OneThoughtTake = `one-thought:${keyof typeof oneThought.takes}`;
type TempestPalmsTake = `tempest-palms:${keyof typeof tempestPalms.takes}`;
type BuddhaPalmTake = `buddha-palm:${keyof typeof buddhaPalm.takes}`;
type SwordRainTake = `sword-rain:${keyof typeof swordRain.takes}`;
type FireSeaTake = `fire-sea:${keyof typeof fireSea.takes}`;
type WaterTake = `tidebreaker:${keyof typeof water.takes}`;
type BellTake = `heaven-bell:${keyof typeof bell.takes}`;
type VoidTake = `void-sword:${keyof typeof voidSword.takes}`;
type Take = VanTake | BeastTake | MeteorTake | EarthTake | WaterTake | BloodMoonTake | FlameDecreeTake | OneThoughtTake | BuddhaPalmTake | TempestPalmsTake | SwordRainTake | FireSeaTake | BellTake | VoidTake | "fs-flyby-2";
export const BEAST_SOUNDS: readonly SoundCard[] = Object.entries(takes).map(([name, [ms, down]]) => ({
  id: "forge-beasts:" + name, purpose: "Dragon / Sky Whale " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "flight or contact", body: "element", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/forge-beasts/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const METEOR_SOUNDS: readonly SoundCard[] = Object.entries(meteor.takes).map(([name, [ms, down]]) => ({
  id: "meteor-fall:" + name, purpose: "Meteor Fall " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "charge, flight or contact", body: "fire and stone", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/meteor-fall/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const VOID_SOUNDS: readonly SoundCard[] = Object.entries(voidSword.takes).map(([name, [ms, down]]) => ({
  id: "void-sword:" + name, purpose: "Void Sword " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "charge, thrust or blast", body: "steel, stone and void", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/void-sword/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const BELL_SOUNDS: readonly SoundCard[] = Object.entries(bell.takes).map(([name, [ms, down]]) => ({
  id: "heaven-bell:" + name, purpose: "Heaven Bell " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "charge, toll or blast", body: "bronze and stone", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/heaven-bell/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const EARTH_SOUNDS: readonly SoundCard[] = Object.entries(earth.takes).map(([name, [ms, down]]) => ({
  id: "earthsplitter:" + name, purpose: "Earthsplitter " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "thrust, stonefall or blast", body: "steel, rock and lava", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/earthsplitter/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const WATER_SOUNDS: readonly SoundCard[] = Object.entries(water.takes).map(([name, [ms, down]]) => ({
  id: "tidebreaker:" + name, purpose: "Tidebreaker " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "thrust or breaking wave", body: "steel and surf", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/tidebreaker/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const FIRE_SEA_SOUNDS: readonly SoundCard[] = Object.entries(fireSea.takes).map(([name, [ms, down]]) => ({
  id: "fire-sea:" + name, purpose: "Fire Sea " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "fireball or eruption", body: "flame and molten rock", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/fire-sea/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const BLOOD_MOON_SOUNDS: readonly SoundCard[] = Object.entries(bloodMoon.takes).map(([name, [ms, down]]) => ({
  id: "blood-moon:" + name, purpose: "Blood Moon " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "slash or splinter", body: "blood and bone", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/blood-moon/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const FLAME_DECREE_SOUNDS: readonly SoundCard[] = Object.entries(flameDecree.takes).map(([name, [ms, down]]) => ({
  id: "flame-decree:" + name, purpose: "Flame Decree " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "slash or eruption", body: "fire and stone", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/flame-decree/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const ONE_THOUGHT_SOUNDS: readonly SoundCard[] = Object.entries(oneThought.takes).map(([name, [ms, down]]) => ({
  id: "one-thought:" + name, purpose: "One Thought " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "slash or thrust", body: "steel and stone", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/one-thought/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const TEMPEST_PALMS_SOUNDS: readonly SoundCard[] = Object.entries(tempestPalms.takes).map(([name, [ms, down]]) => ({
  id: "tempest-palms:" + name, purpose: "Thousand Tempest Palms " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "palm strike", body: "wind and stone", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/tempest-palms/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const BUDDHA_PALM_SOUNDS: readonly SoundCard[] = Object.entries(buddhaPalm.takes).map(([name, [ms, down]]) => ({
  id: "buddha-palm:" + name, purpose: "Buddha Palm " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "palm strike", body: "wind and stone", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/buddha-palm/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
export const SWORD_RAIN_SOUNDS: readonly SoundCard[] = Object.entries(swordRain.takes).map(([name, [ms, down]]) => ({
  id: "sword-rain:" + name, purpose: "Sword Rain " + name, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "sword impact or thunderclap", body: "rain, steel and rising fire", tail: "recorded decay" },
  files: ["/assets/immortality-cultivation/audio/sfx/sword-rain/" + name + ".ogg"],
  size: "large", lengthMs: ms!, gainDb: -2 + down!, pitch: [1, 1], bus: "self", priority: 4,
}));
const soundId = (id: Take) => id.startsWith("void-sword:") || id.startsWith("earthsplitter:") || id.startsWith("blood-moon:") || id.startsWith("flame-decree:") || id.startsWith("one-thought:") || id.startsWith("buddha-palm:") || id.startsWith("tempest-palms:") || id.startsWith("sword-rain:") || id.startsWith("fire-sea:") || id.startsWith("tidebreaker:") || id.startsWith("heaven-bell:") ? id : id === "fs-flyby-2" ? "sword-array-v3:" + id : Object.hasOwn(meteor.takes, id) ? "meteor-fall:" + id : Object.hasOwn(takes, id) ? "forge-beasts:" + id : vanSoundId(id as VanTake);
export const forgeCard = (id: string) => id.startsWith("flame-decree:") ? FLAME_DECREE_SOUNDS.find(c => c.id === id) : id.startsWith("one-thought:") ? ONE_THOUGHT_SOUNDS.find(c => c.id === id) : id.startsWith("buddha-palm:") ? BUDDHA_PALM_SOUNDS.find(c => c.id === id) : id.startsWith("tempest-palms:") ? TEMPEST_PALMS_SOUNDS.find(c => c.id === id) : id.startsWith("sword-rain:") ? SWORD_RAIN_SOUNDS.find(c => c.id === id) : id.startsWith("blood-moon:") ? BLOOD_MOON_SOUNDS.find(c => c.id === id) : id.startsWith("fire-sea:") ? FIRE_SEA_SOUNDS.find(c => c.id === id) : id.startsWith("tidebreaker:") ? WATER_SOUNDS.find(c => c.id === id) : id.startsWith("earthsplitter:") ? EARTH_SOUNDS.find(c => c.id === id) : id.startsWith("heaven-bell:") ? BELL_SOUNDS.find(c => c.id === id) : id.startsWith("void-sword:") ? VOID_SOUNDS.find(c => c.id === id) : id.startsWith("meteor-fall:") ? METEOR_SOUNDS.find(c => c.id === id) : id.startsWith("forge-beasts:") ? BEAST_SOUNDS.find(c => c.id === id) : vanCard(id);

/** The lab plays at the first frame across each mark. */
const frame = (s: number) => Math.ceil(60 * s - 1e-6);
function dragonMarks(voice: "fire" | "thunder" | "water" | "poison" | "earth"): Mark[] {
  const go = frame(GO), hit = frame(HIT);
  const marks: Mark[] = [
    [0, "ult-preverb-swell", .8], [0, "fs-hum", .5, .9], [0, `${voice}-charge`, 1], [0, "twin-pearl-shimmer", .6],
    [go, "twin-dragon-roar-a", 1], [go, "fs-launch", .8, .85], [go, "twin-deep-boom", .55], [go, "twin-roar-rumble", .8],
    [go + 3, `${voice}-surge`, 1], [go + 30, "fs-whoosh-2", .5, 1.1], [go + 30, "fs-whoosh-2", .5, 1.1],
    [go + 54, "fs-flyby-3", .7, .8], [go + 90, `${voice}-whirl`, 1], [go + 90, `${voice}-surge-2`, .6],
    [go + 174, "fs-flyby-2", .75, .8], [go + 204, "twin-roar-rumble", .9], [go + 237, `${voice}-surge`, .6, .92], [go + 318, "fs-flyby-4", .75, .82],
    [hit - 84, `${voice}-surge-2`, 1.1, 1.06], [hit - 81, "twin-dragon-roar-c", 1], [hit - 81, "ult-preverb-swell", .8, 1.35], [hit - 20, "fs-whoosh-4", 1, .9],
    [hit, "ult-climax-boom", 1, 1, true], [hit, `${voice}-burst`, 1, 1, true], [hit, `${voice}-tail`, 1], [hit, "twin-deep-boom", 1], [hit, "boss-phase-shockwave", .9], [hit, "ult-release-instant", .6],
    [hit + 24, "twin-mountain-echo", .8], [hit + 53, "twin-dragon-roar-b", .5, .88], [hit + 132, "twin-sparkle-ticks", .6], [hit + 168, "ult-close-tail", .7],
  ];
  for (const x of [.30, .58, .84]) marks.push([frame(GO * x), "fs-whoosh-1", .25 + .3 * x, 1 + .3 * x], [frame(GO * x), "twin-glint-shimmer", .16 + .22 * x, 1 + .3 * x]);
  if (voice === "thunder") for (let j = 0; j < 21; j++) {
    const v = Math.sin(311.7 + j * 127.1) * 43758.5453;
    marks.push([hit + (j ? frame(.10 + .082 * j) : 0), "thunder-surge", j ? .28 : .9, .9 + .3 * (v - Math.floor(v))]);
  }
  return marks.sort((a, b) => a[0] - b[0]);
}
function whaleMarks(cast: number): Mark[] {
  const go = BREACH_TICK, hit = PLUNGE_TICK;
  const marks: Mark[] = [
    [0, "draw", 1], [0, "ult-preverb-swell", .9, .92, undefined, 2], [23, "suck", .5, 1.4], [62, "suck", .7, 1.3], [81, "twin-roar-rumble", .55, .62], [104, "suck", .9, 1.2],
    [go, "break", .92, 1.04], [go, "spray", .9, 1.15], [go, "boss-entrance-roar", .42, .58],
    [go + 33, "rush", .62, .82], [go + 102, "rush", .55, .95], [go + 156, "rush", .62, .74],
    [frame(SHIFT + GONE - 1.25), "rush", .55, .78], [frame(SHIFT + GONE - .06), "ult-preverb-swell", .85, 1.35, undefined, .55],
    [hit - 16, "rush", 1.1, 1.5], [hit, "break", 1.15, .82, true], [hit, "ult-climax-boom", 1.12, .84, true],
    [hit + 5, "spray", 1.05, .96], [hit + 30, "rain", 1], [hit + 60, "sea", .95, .95], [hit + 69, "draw", .62, .78],
    [hit + 138, "boss-entrance-roar", .24, .46], [hit + 138, "rain", .85, .94], [hit + 255, "rush", .42, .66], [hit + 255, "rain", .32, 1.05],
  ];
  for (const { tick } of whaleBlows(filmSeed(cast)).slice(1)) marks.push([tick, "break", .62, 1.22], [tick, "spray", .6, 1.3]);
  return marks.sort((a, b) => a[0] - b[0]);
}

/** [tick after the cast, take, gain, rate, the cast's own great blow]. */
type Mark = readonly [tick: number, take: Take, gain: number, rate?: number, major?: true | undefined, duration?: number | undefined];
const SEND: Partial<Record<Take, number>> = { "fs-flyby-2": .2, "fs-flyby-4": .2, "fs-hum": .2, "fs-whoosh-1": .25, "fs-whoosh-2": .25, "fs-whoosh-3": .25, "fs-whoosh-4": .25, "fs-flyby-3": .2, "boss-phase-shockwave": .1, "confirm-stone": 0 };

// XS03. Per-skill balance. Keep shared cards and sends intact. Apply after
// selecting echo marks so a louder take never adds a new voice to a copy.
const dragonDb: Readonly<Partial<Record<SkillId, number>>> = { "hoa-long": 2.6, "loi-long": 2.3, "thuy-long": 2.3, "doc-long": 1.9, "tho-long": 2.6 };
function attackDb(skill: SkillId, [tick, , , , major]: Mark): number {
  if (skill === "thien-thach") return major ? 3.1 : -4;
  if (skill === "kiem-khong") return tick >= 354 && tick < 378 ? 2.4 : 0;
  if (skill === "thien-ha-tinh-ha") return major ? .7 : 0;
  if (tick >= frame(GO) && tick < frame(HIT) + 24) return dragonDb[skill] ?? 0;
  return 0;
}

export const FORGE_MARKS: Readonly<Partial<Record<SkillId, readonly Mark[]>>> = {
  "hoa-long": dragonMarks("fire"), "loi-long": dragonMarks("thunder"), "thuy-long": dragonMarks("water"),
  "doc-long": dragonMarks("poison"), "tho-long": dragonMarks("earth"), "phi-kinh": whaleMarks(0),
  "thien-thach": (meteor.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, take as MeteorTake, gain, rate, major ? true : undefined, cut]),
  "kiem-khong": (voidSword.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `void-sword:${take}` as VoidTake, gain, rate, major ? true : undefined, cut]),
  "chuong-ho-the": bellMarks((bell.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `heaven-bell:${take}` as BellTake, gain, rate, major ? true : undefined, cut])),
  "kiem-tho": (earth.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `earthsplitter:${take}` as EarthTake, gain, rate, major ? true : undefined, cut]),
  "kiem-thuy": (water.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `tidebreaker:${take}` as WaterTake, gain, rate, major ? true : undefined, cut]),
  "hoa-hai": (fireSea.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `fire-sea:${take}` as FireSeaTake, gain, rate, major ? true : undefined, cut]),
  "tram-huyet-nguyet": (bloodMoon.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `blood-moon:${take}` as BloodMoonTake, gain, rate, major ? true : undefined, cut]),
  "hoa-tu-quyet": (flameDecree.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `flame-decree:${take}` as FlameDecreeTake, gain, rate, major ? true : undefined, cut]),
  "nhat-niem": (oneThought.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `one-thought:${take}` as OneThoughtTake, gain, rate, major ? true : undefined, cut]),
  "van-phong-van": (tempestPalms.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `tempest-palms:${take}` as TempestPalmsTake, gain, rate, major ? true : undefined, cut]),
  "nhu-lai": (buddhaPalm.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `buddha-palm:${take}` as BuddhaPalmTake, gain, rate, major ? true : undefined, cut]),
  "mua-kiem": (swordRain.marks as unknown as readonly (readonly [number, string, number, number, number, number?])[]).map(([tick, take, gain, rate, major, cut]): Mark => [tick, `sword-rain:${take}` as SwordRainTake, gain, rate, major ? true : undefined, cut]),
  "ngu-kiem-giang": [
    [0, "ult-preverb-swell", 1], [0, "fs-hum", .45], [111, "fs-launch", .9], [111, "cutin-sword-swarm", .74], [121, "fs-flyby-3", .72], [141, "fs-whoosh-4", .9],
    [152, "fs-stake-2", .58, .9], [157, "fs-stake-4", .58, 1.1], [162, "fs-stake-2", .58, .95], [167, "fs-stake-4", .58, 1.05], [172, "ult-preverb-swell", .8, 1.55], [192, "fs-whoosh-2", 1, .8],
    [205, "fs-stake-1", .95, .82, true], [205, "ult-climax-boom", 1, 1, true], [205, "boss-phase-shockwave", .85, 1, true], [229, "ult-close-tail", 1],
  ],
  "phi-kiem-tran": [
    [0, "ult-preverb-swell", 1], [0, "fs-hum", .45], [108, "ult-release-instant", .7], [108, "fs-launch", 1], [108, "fs-whoosh-4", 1], [163, "ult-preverb-swell", .9, 1.05], [226, "fs-whoosh-2", 1, .8],
    [238, "fs-stake-1", .9, .84, true], [238, "ult-climax-boom", 1, 1, true], [238, "boss-phase-shockwave", .9, 1, true], [238, "cutin-sword-swarm", .85],
    [462, "fs-stake-2", .5, .95], [470, "fs-stake-4", .5, 1.02], [480, "fs-stake-1", .5, 1.08], [490, "fs-stake-2", .5, 1.05], [500, "fs-stake-4", .5, 1.1], [522, "ult-preverb-swell", .9, 1.9],
    [546, "ult-climax-boom", 1, .92, true], [546, "boss-phase-shockwave", .9, 1, true], [582, "fs-stake-1", .9, .8, true], [600, "ult-close-tail", 1],
  ],
  "nhat-tuyen-khai-son": [
    [0, "ult-preverb-swell", .7, .91], [0, "fs-hum", .4, .9], [117, "fs-whoosh-2", .81, 1.12], [120, "fs-flyby-3", .53, 1.24],
    [126, "fs-stake-1", 1, .87, true], [126, "ult-climax-boom", .98, 1, true], [126, "twin-deep-boom", .5], [131, "confirm-stone", .8, .78], [154, "ult-close-tail", .68],
  ],
  "thien-ha-tinh-ha": [
    [0, "ult-preverb-swell", .8], [0, "fs-hum", .5, .9], [18, "twin-pearl-shimmer", .5], [60, "fs-launch", .7], [60, "cutin-sword-swarm", .8],
    ...Array.from({ length: 14 }, (_, k): Mark => [128 + 10 * k, (["fs-stake-2", "fs-stake-4", "fs-whoosh-1", "fs-stake-1"] as const)[k % 4]!, .34 + .02 * (k % 3), .95 + .05 * (k % 4)]),
    [262, "ult-preverb-swell", 1, .86], [290, "twin-glint-shimmer", .4, 1], [316, "twin-glint-shimmer", .5, 1.15], [340, "twin-glint-shimmer", .6, 1.3], [349, "fs-whoosh-2", 1, .7],
    [375, "ult-climax-boom", 1, .92, true], [375, "twin-bell-giant", .7, 1, true], [375, "boss-phase-shockwave", .9, 1, true], [375, "fs-stake-1", .9, .8, true], [396, "twin-pearl-shimmer", .6], [405, "ult-close-tail", 1],
  ],
};

/** The film's marks up to the toll, the minute it stands (a soft toll each ten seconds, two low ones as its light falters), then the siege and the rest at the end. */
function bellMarks(film: readonly Mark[]): Mark[] {
  const at = (s: number) => Math.round(60 * s), stay = at(STAY), t = (n: string) => `heaven-bell:${n}` as BellTake;
  return ([
    ...film.map((m): Mark => m[0] === 141 || m[0] > 160 ? [m[0] + stay, m[1], m[2], m[3], m[4], m[5]] : m),
    ...TOLLS.flatMap((s): Mark[] => [[at(s), t("x-primordial-chaos-bell-2"), .20, .5575, undefined, 1.9], [at(s), t("twin-bronze-bell-high-3"), .22, .6375, undefined, .8]]),
    ...[0, 2].flatMap((s, i): Mark[] => [[at(STAND.warn + s), t("twin-bell-giant-6"), .24 + .06 * i, .62 - .06 * i, undefined, 1.5], [at(STAND.warn + s), t("x-primordial-chaos-bell-2"), .34 + .1 * i, .372 - .03 * i, undefined, 1.6]]),
    [at(STAND.warn + 1), t("twin-bronze-bell-high-6"), .18, 1.42, undefined, .3], [at(STAND.warn + 3.1), t("twin-bronze-bell-high-6"), .24, 1.31, undefined, .3],
  ] as Mark[]).sort((a, b) => a[0] - b[0]);
}

/** A blow stopped by the standing bell: a short toll, higher for a bite, deeper for a heavy strike; at most three in a second, silent once the siege has begun. */
export class BellAnswers {
  private readonly rang: number[] = []; private n = 0;
  /** How far it has cracked (0 to 3): from 2 its voice is a little out of tune. */
  worn = 0;
  at(tick: number, castTick: number, heavy: boolean): SkillCue[] {
    const age = (tick - castTick) / 60; if (age < STAND.from || age >= STAND.to) return [];
    while (this.rang.length && (this.rang[0]! <= tick - 60 || this.rang[0]! > tick)) this.rang.shift();
    const last = this.rang.at(-1) ?? -99; if (this.rang.length >= 3 || (tick - last < 14 && !heavy) || tick - last < 6) return [];
    this.rang.push(tick); const k = this.n++ % 3, soft = 1 / (1 + .5 * (this.rang.length - 1)), t = (n: string) => `heaven-bell:${n}` as BellTake;
    return (heavy ? [[0, t("gong-hit-2"), .26, .92, undefined, .7], [0, t("twin-bronze-bell-high-3"), .55, .8 + .04 * k, undefined, .8]] : [[0, t("twin-bronze-bell-high-3"), .26 * soft, 1.12 + .07 * k, undefined, .42]] as readonly Mark[]).map(m => cue(castTick, (this.worn > 1 ? [m[0], m[1], m[2], Number(m[3] ?? 1) * .955, m[4], m[5]] : m) as Mark));
  }
  /** It cracks: one short dry crack, higher and thinner first; from the second a low hum under it. */
  crack(castTick: number, level: number): SkillCue[] {
    this.worn = level; const t = (n: string) => `heaven-bell:${n}` as BellTake;
    const marks: Mark[] = [[0, t("impact-stone-heavy-1"), .30 + .08 * level, 1.9 - .2 * level, undefined, .3], [1, t("twin-bronze-bell-high-6"), .16 + .04 * level, 1.5 - .12 * level, undefined, .35]];
    if (level > 1) marks.push([3, t("x-primordial-chaos-bell-2"), .20, .33, undefined, 1.6]);
    return marks.map(m => cue(castTick, m));
  }
  clear(): void { this.rang.length = 0; this.worn = 0; }
}

// No hall tail through the silence before the crack, including on reduced settings.
const cue = (cast: number, [tick, take, gain, rate = 1, major, duration]: Mark, trimDb = 0): SkillCue => ({ id: soundId(take), ...(duration ? { duration } : {}), gainDb: 20 * Math.log10(gain) + trimDb, rate, send: tick < 274 && take.startsWith("blood-moon:") ? 0 : SEND[take] ?? .3, cast, ...(major ? { major } : {}) });

/** A self of the hero: lower and a little off his pitch, only the marks that carry the blow, so four casts do not add up to a wall. */
const soften = (one: SkillCue, id: number): SkillCue => { const { major: _, ...rest } = one; return { ...rest, gainDb: one.gainDb - 11, rate: one.rate * (.965 + .035 * (id % 3)) }; };

/** The casts of one skill in flight. `tick` is the last stepped tick plus alpha, the picture's clock. */
export class ForgeCues {
  private readonly marks: readonly Mark[];
  private readonly last: number;
  private readonly end: number;
  private casts: { readonly id: number; tick: number; next: number; readonly marks: readonly Mark[]; readonly last: number; readonly soft: boolean }[] = [];
  landed: readonly number[] = [];
  private readonly answers = new BellAnswers();
  constructor(private readonly skill: SkillId) {
    const { effect } = skillById(skill).def;
    if (effect.kind !== "forge") throw new Error("forge sound: " + skill);
    this.marks = FORGE_MARKS[skill] ?? []; this.last = effect.strikes.at(-1)!.tick; this.end = effect.endTick;
  }
  onEvent(forge: ForgeFx): void {
    if (forge.stage === "forge-cast") {
      const whale = this.skill === "phi-kinh";
      const marks = whale ? whaleMarks(forge.castId) : this.marks;
      const last = whale ? whaleBlows(filmSeed(forge.castId)).at(-1)!.tick : this.last;
      this.answers.worn = 0;
      this.casts.push({ marks, last, id: forge.castId, tick: forge.castTick, next: 0, soft: forge.echo !== undefined });
    } else if (forge.stage === "forge-siege") {
      // Its armour gave way before its minute: what is left of the standing is not heard, the ending is, whole and at once.
      for (const c of this.casts) if (c.id === forge.castId) { c.tick -= forge.skip; const from = Math.round(60 * STAND.to); while (c.next < c.marks.length && c.marks[c.next]![0] < from) c.next++; }
    } else if (forge.stage === "forge-end" && forge.cancelled) this.casts = this.casts.filter(c => c.id !== forge.castId);
  }
  /** The standing bell cracks. */
  crack(level: number): SkillCue[] { const c = this.casts.find(row => !row.soft); return c ? this.answers.crack(c.tick, level).map(one => ({ ...one, cast: c.id })) : []; }
  /** The standing bell has stopped a blow. */
  blocked(tick: number, heavy: boolean): SkillCue[] { const c = this.casts.find(row => !row.soft); return c ? this.answers.at(tick, c.tick, heavy).map(one => ({ ...one, cast: c.id })) : []; }
  advance(tick: number): SkillCue[] {
    const due: SkillCue[] = [];
    for (const c of this.casts) while (c.next < c.marks.length && tick >= c.tick + c.marks[c.next]![0]) {
      const mark = c.marks[c.next++]!;
      if (c.soft && !mark[4] && mark[2] < .9) continue;
      const sound = cue(c.id, mark, attackDb(this.skill, mark));
      due.push(c.soft ? soften(sound, c.id) : sound);
    }
    this.casts = this.casts.filter(c => tick < c.tick + this.end);
    return due;
  }
  /** Won at `tick`: a cast whose last blow has landed rings to its end, the others stop. */
  win(tick: number): SkillCue[] {
    const rest = this.casts.filter(c => tick >= c.tick + c.last);
    this.landed = rest.map(c => c.id); this.casts = [];
    return rest.flatMap(c => c.marks.slice(c.next).map(mark => ({ ...cue(c.id, mark, attackDb(this.skill, mark)), delaySeconds: Math.max(0, c.tick + mark[0] - tick) / 60 })));
  }
  clear(): void { this.casts = []; this.landed = []; this.answers.clear(); }
}
/** Mirror Selves: the gather, the glide, the way home. */
export class MirrorCues {
  private queue: { readonly tick: number; readonly cue: SkillCue }[] = [];
  private plan(from: number, id: number, marks: readonly Mark[]): void {
    for (const mark of marks) {
      // The four passing blades carry the arrival. Leave the return and glints alone.
      const db = mark[0] >= 84 && mark[0] <= 88 ? 6 : 0;
      this.queue.push({ tick: from + mark[0], cue: cue(id, mark, db) });
    }
    this.queue.sort((a, b) => a.tick - b.tick);
  }
  onEvent(fx: MirrorFx, tick: number): void {
    if (fx.stage === "mirror-open") this.plan(fx.castTick, fx.castId, [[0, "ult-preverb-swell", .55, 1.25], [0, "fs-hum", .4, 1.3], [23, "twin-glint-shimmer", .22, 1.1], [45, "twin-glint-shimmer", .3, 1.2], [66, "twin-glint-shimmer", .36, 1.3],
      [84, "fs-whoosh-1", .6, 1.15], [86, "fs-whoosh-2", .5, 1.27], [88, "fs-whoosh-3", .5, 1.39], [84, "fs-flyby-3", .5, 1.2], [109, "twin-glint-shimmer", .5]]);
    else if (fx.stage === "mirror-close") this.plan(tick, fx.castId, [[0, "fs-whoosh-1", .5, .8], [37, "twin-glint-shimmer", .5, .85]]);
  }
  advance(tick: number): SkillCue[] { const n = this.queue.findIndex(row => row.tick > tick); return this.queue.splice(0, n < 0 ? this.queue.length : n).map(row => row.cue); }
  clear(): void { this.queue = []; }
}
export { VAN_SOUNDS as FORGE_SOUNDS };
