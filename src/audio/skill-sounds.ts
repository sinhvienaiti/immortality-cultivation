/**
 * One row per skill: its recorded cards, the cues it plays on the sim's clock,
 * the shout of its cast (skills3-ingame B6). hooks.ts loops over the rows and
 * owns the mixer, reduced motion and the stops. TypeScript names the row a new
 * skill forgets; a skill without sound yet has a silent row.
 */
import type { BaseSkillId, SimEvent, SkillId } from "../content/types";
import type { SoundCard } from "./catalog";
import { CleaveCues } from "./cloudpiercer-v3";
import { CRESCENT_SOUNDS, crescentCard, CrescentCues, FULLMOON_MARKS, type CrescentCue } from "./crescent-w1";
import { ICE_METEOR_SOUNDS, iceMeteorCard, IceMeteorCues } from "./ice-meteor-v13";
import { ARRAY_SOUNDS, arrayCard, ArrayCues } from "./sword-array-v3";
import { ForgeCues, FORGE_SOUNDS, BEAST_SOUNDS, METEOR_SOUNDS, VOID_SOUNDS, BELL_SOUNDS, EARTH_SOUNDS, WATER_SOUNDS, FIRE_SEA_SOUNDS, BLOOD_MOON_SOUNDS, FLAME_DECREE_SOUNDS, ONE_THOUGHT_SOUNDS, BUDDHA_PALM_SOUNDS, TEMPEST_PALMS_SOUNDS, SWORD_RAIN_SOUNDS, forgeCard, MirrorCues } from "./forge";
import { GUARD_SOUNDS } from "./sword-guard-r16";
import { GUARD_V17_SOUNDS, guardV17Card, GuardV17Cues } from "./sword-guard-v17";
import { VAN_SOUNDS, vanCard, VanKiemCues } from "./van-kiem-v13";

export type SkillFxEvent = Extract<SimEvent, { type: "skill-fx" }>;
/** A cue a cast plays; `cast` names the cast, so a won match can let that one ring to its end. */
export interface SkillCue extends CrescentCue { readonly delaySeconds?: number; readonly duration?: number; readonly cast?: number }

/** The casts of one skill in flight, own seat only. */
export interface SkillSoundRun {
  /** Null: not this skill's event, the generic cue table answers. */
  onEvent(event: SkillFxEvent): readonly SkillCue[] | null;
  /** A strike from afar was stopped by this skill's ward at `tick` (local/zones.ts). */
  blocked?(tick: number): readonly SkillCue[];
  /** The cues due at `tick`, the picture's clock: the last stepped tick plus alpha (crescents and array add 1: their own). */
  advance(tick: number): readonly SkillCue[];
  /** The match is won at `tick` and the sim's clock stops: what the landed casts still play. */
  win(tick: number): readonly SkillCue[];
  /** The casts the last `win` let ring. */
  readonly landed: readonly number[];
  clear(): void;
}

export interface SkillSound {
  /** Preloaded with the match. */
  readonly sounds: readonly SoundCard[];
  card(id: string): SoundCard | undefined;
  create(): SkillSoundRun;
  /** Shout of a resolved cast (catalog.ts CALLOUT_SOUNDS). */
  readonly callout?: string;
  /** Sound of a resolved cast that has no world event of its own. */
  readonly castCue?: string;
  /** With reduced motion a send is capped at .04 instead of set to it. */
  readonly drySends?: boolean;
}

const NONE: readonly never[] = [];
/** Cues that stop with the match. */
const run = (made: { clear(): void }, onEvent: SkillSoundRun["onEvent"], advance: SkillSoundRun["advance"]): SkillSoundRun =>
  ({ onEvent, advance, win: () => { made.clear(); return NONE; }, landed: NONE, clear: () => made.clear() });
const silent = { sounds: NONE, card: () => undefined, create: () => run({ clear() {} }, () => null, () => NONE) } satisfies SkillSound;

/** Skills of content/data/forge.ts. */
const forged = (id: SkillId, beasts = false): SkillSound => ({
  sounds: [...FORGE_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...CRESCENT_SOUNDS, ...(beasts ? BEAST_SOUNDS : []), ...(id === "thien-thach" ? METEOR_SOUNDS : id === "kiem-khong" ? VOID_SOUNDS : id === "chuong-ho-the" ? BELL_SOUNDS : id === "kiem-tho" ? EARTH_SOUNDS : id === "kiem-thuy" ? WATER_SOUNDS : id === "hoa-hai" ? FIRE_SEA_SOUNDS : id === "tram-huyet-nguyet" ? BLOOD_MOON_SOUNDS : id === "hoa-tu-quyet" ? FLAME_DECREE_SOUNDS : id === "nhat-niem" ? ONE_THOUGHT_SOUNDS : id === "nhu-lai" ? BUDDHA_PALM_SOUNDS : id === "van-phong-van" ? TEMPEST_PALMS_SOUNDS : id === "mua-kiem" ? SWORD_RAIN_SOUNDS : [])], card: forgeCard,
  create() {
    const cues = new ForgeCues(id);
    return { onEvent(event) { if (!event.forge) return null; if (event.forge.stage === "forge-block") return cues.blocked(event.tick, false); if (event.forge.stage === "forge-crack") return cues.crack(event.forge.level); cues.onEvent(event.forge); return NONE; }, blocked: tick => cues.blocked(tick, true), advance: tick => cues.advance(tick), win: tick => cues.win(tick), get landed() { return cues.landed; }, clear: () => cues.clear() };
  },
});

export const SKILL_AUDIO: Readonly<Record<SkillId, SkillSound>> = {
  "nhat-tuyen-xuyen-van": {
    // Its takes are the crescents' and the array's (cloudpiercer-v3.ts).
    sounds: [...CRESCENT_SOUNDS, ...ARRAY_SOUNDS], card: () => undefined,
    create() {
      const cues = new CleaveCues();
      return run(cues, event => { if (event.stage !== "line") return null; cues.open(event.tick); return NONE; }, tick => cues.advance(tick));
    },
  },
  "lac-kiem-tran": {
    sounds: ARRAY_SOUNDS, card: arrayCard,
    create() {
      const cues = new ArrayCues();
      return run(cues, event => { if (!event.array) return null; cues.open(event); return NONE; }, tick => cues.advance(tick + 1));
    },
  },
  // Its strikes and beats sound through the generic cue table; the shout is tied to the ultimate event.
  "thien-ha-kiem-vu": silent,
  "luu-quang-bo": { ...silent, callout: "callout-dash", castCue: "kiem-dash" },
  "nguyet-nhan-lien-hoan": {
    sounds: CRESCENT_SOUNDS, card: crescentCard,
    create() {
      const cues = new CrescentCues();
      return run(cues, event => event.crescent ? cues.onEvent(event) : null, tick => cues.advance(tick + 1));
    },
  },
  // v17's own four takes and the ones it borrows (sword-guard-v17.ts).
  "hoi-kiem-ho-than": { sounds: GUARD_V17_SOUNDS, card: guardV17Card, create: () => new GuardV17Cues() },
  "frost-lance": {
    sounds: ICE_METEOR_SOUNDS, card: iceMeteorCard, drySends: true,
    create() {
      const cues = new IceMeteorCues();
      const tag = (list: ReturnType<IceMeteorCues["advance"]>): readonly SkillCue[] => list.map(({ castId, cue }) => ({ ...cue, cast: castId }));
      return {
        // The charge carries all 41 strikes: the whole cast is planned from it (ice-meteor-v13.ts).
        onEvent(event) { if (!event.frost) return null; if (event.frost.stage === "frost-charge") cues.open(event.frost); return NONE; },
        advance: tick => tag(cues.advance(tick)), win: tick => tag(cues.win(tick)),
        get landed() { return cues.landed; },
        clear: () => cues.clear(),
      };
    },
  },
  // Its other takes are the array's, the ward's and the crescents' (van-kiem-v13.ts). It has no callout.
  "van-kiem": {
    sounds: [...VAN_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...CRESCENT_SOUNDS], card: vanCard,
    create() {
      const cues = new VanKiemCues();
      return {
        onEvent(event) { if (!event.van) return null; cues.onEvent(event.van); return NONE; },
        advance: tick => cues.advance(tick), win: tick => cues.win(tick),
        get landed() { return cues.landed; },
        clear: () => cues.clear(),
      };
    },
  },
  "ngu-kiem-giang": forged("ngu-kiem-giang"),
  "phi-kiem-tran": forged("phi-kiem-tran"),
  "nhat-tuyen-khai-son": forged("nhat-tuyen-khai-son"),
  "hoa-long": forged("hoa-long", true),
  "loi-long": forged("loi-long", true),
  "thuy-long": forged("thuy-long", true),
  "doc-long": forged("doc-long", true),
  "tho-long": forged("tho-long", true),
  "phi-kinh": forged("phi-kinh", true),
  "thien-thach": forged("thien-thach", true),
  "kiem-tho": forged("kiem-tho"),
  "kiem-thuy": forged("kiem-thuy"),
  "hoa-hai": forged("hoa-hai"),
  "tram-huyet-nguyet": { ...forged("tram-huyet-nguyet"), drySends: true },
  "nhat-niem": forged("nhat-niem"),
  "nhu-lai": forged("nhu-lai"),
  "van-phong-van": forged("van-phong-van"),
  "mua-kiem": forged("mua-kiem"),
  "hoa-tu-quyet": forged("hoa-tu-quyet"),
  "chuong-ho-the": forged("chuong-ho-the"),
  "kiem-khong": forged("kiem-khong", true),
  "thien-ha-tinh-ha": forged("thien-ha-tinh-ha"),
  "phan-than": {
    sounds: [...FORGE_SOUNDS, ...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...CRESCENT_SOUNDS], card: vanCard,
    create() {
      const cues = new MirrorCues();
      return { onEvent(event) { if (!event.mirror) return null; cues.onEvent(event.mirror, event.tick); return NONE; }, advance: tick => cues.advance(tick), win: () => { cues.clear(); return NONE; }, landed: NONE, clear: () => cues.clear() };
    },
  },
  "nguyet-nhan-man-nguyet": {
    sounds: CRESCENT_SOUNDS, card: crescentCard,
    create() {
      const cues = new CrescentCues(FULLMOON_MARKS);
      return run(cues, event => event.crescent ? cues.onEvent(event) : null, tick => cues.advance(tick + 1));
    },
  },
};

/** Shouts of the basic attacks. */
export const BASE_CALLOUTS: Readonly<Partial<Record<BaseSkillId, string>>> = { "ngu-kiem-quyet": "callout-k1" };

const ROWS = Object.values(SKILL_AUDIO);
export const SKILL_SOUNDS: readonly SoundCard[] = [...new Set(ROWS.flatMap(row => row.sounds))];
export function skillCard(id: string): SoundCard | undefined {
  for (const row of ROWS) { const card = row.card(id); if (card) return card; }
  return undefined;
}
