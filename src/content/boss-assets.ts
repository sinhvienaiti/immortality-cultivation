import type { BossId } from "./types";

export type BossModelId = "taotie" | "xuanwu" | "ninetails" | "baihu" | "chiyou" | "zhulong";
export interface BossAssetDef {
  readonly id: BossModelId;
  readonly url: string;
  readonly extraUrls?: readonly string[];
  /** Multiplier after fitting the source to heightMm. Chiyou stands upright, so 1.5 (3.75 m) reads as a boss next to the 2.5 m beasts. */
  readonly scale: number;
  readonly yawOffsetRad: number;
  readonly heightMm: number;
  readonly rig: "skinned" | "serpent-ftl" | "composite";
  readonly clips: { readonly idle: string | null; readonly walk: string | null; readonly attack: string | null; readonly roar?: string; readonly hit?: string; readonly death?: string };
  readonly locomotion?: { readonly speedMps: number; readonly minRate: number; readonly maxRate: number; readonly crossfadeS: number };
  readonly attacks?: Readonly<Record<string, { readonly clip: string; readonly release: number; readonly windupEnd: number }>>;
}

const BASE = "/assets/immortality-cultivation/beasts/kings/";
export const BOSS_ASSETS: Record<BossModelId, BossAssetDef> = {
  taotie: { id: "taotie", url: BASE + "taotie-a.rig-ours.glb", scale: 1, yawOffsetRad: 0, heightMm: 2500, rig: "skinned",
    locomotion: { speedMps: 1.09, minRate: .6, maxRate: 1.3, crossfadeS: .35 },
    clips: { idle: "Idle", walk: "Walk", attack: "Attack_Pull", roar: "Roar", hit: "Hit.front", death: "Death" },
    attacks: {
      "taotie-van-phe": { clip: "Attack_Pull", release: .357, windupEnd: 1.3 },
      "taotie-dong-dien-tran": { clip: "Attack_Lob", release: .276, windupEnd: .9 },
      "taotie-phe-hon": { clip: "Attack_Beam", release: .228, windupEnd: .7 },
    } },
  xuanwu: { id: "xuanwu", url: BASE + "xuanwu-turtle.rig-ours.glb", extraUrls: [BASE + "xuanwu-snake.runtime.glb"], scale: 1, yawOffsetRad: 0, heightMm: 2500, rig: "composite", clips: { idle: null, walk: "rigAction", attack: null } },
  ninetails: { id: "ninetails", url: BASE + "ninetails-body.rig-m2m.glb", extraUrls: [BASE + "ninetails-tail.runtime.glb"], scale: 1, yawOffsetRad: 0, heightMm: 2500, rig: "composite", clips: { idle: "m2m_idle", walk: "m2m_trot", attack: "m2m_bite" } },
  baihu: { id: "baihu", url: BASE + "baihu.rig-m2m.glb", scale: 1, yawOffsetRad: 0, heightMm: 2500, rig: "skinned", clips: { idle: "m2m_idle", walk: "m2m_trot", attack: "m2m_bite" } },
  chiyou: { id: "chiyou", url: BASE + "chiyou.rig-m2m.glb", scale: 1.5, yawOffsetRad: 0, heightMm: 2500, rig: "skinned", clips: { idle: "Idle_A", walk: "Walk_Large", attack: "Attack_Ground_Pound" } },
  zhulong: { id: "zhulong", url: BASE + "zhulong.runtime.glb", scale: 1, yawOffsetRad: -1.5707963267948966, heightMm: 2500, rig: "serpent-ftl", clips: { idle: null, walk: null, attack: null } },
};

/** Presentation-only bosses built in code from several assets (no single GLB entry): Xiangliu (src/view/xiangliu-boss.ts). */
export const CODE_BOSSES = ["xiangliu"] as const;
export type BossPresentationId = BossModelId | (typeof CODE_BOSSES)[number];

/** Presentation only: the simulation continues to spawn its existing boss. */
export const BOSS_MODEL_FOR: Record<BossId, BossPresentationId> = { "thiet-boi-lang-vuong": "taotie", "tuong-lieu": "xiangliu", "taotie": "taotie" };
