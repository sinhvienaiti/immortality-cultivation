/**
 * Thiết Bối Lang Vương (canon §10.5): W 64 = round(0.7 × D_đơn × 120 s / 60)
 * (5 760 HP at K0 solo), Thế 100 a phase, 3 phases: P1 Vồ Xé + Gọi Đàn every
 * 30 s; P2 Thiết Bối Xung, no Gọi Đàn; P3 Cuồng +25 %, Gọi Đàn every 18 s,
 * Thiết Bối Xung every 15 s after the last one ended. One Gọi Đàn = 1 Thạch
 * Thử cluster + 2 Phong Lang = 4.31 W, ≤ 30 % W_Vương in all. Kim by the canon
 * (§10.5, §11); vô hệ in the M0a stage (§25), which also changes nothing for
 * Kiếm (Kim has no counter relation with Kim). `bossAct` holds the movement
 * and cadence numbers the canon leaves open (proposals, lane 5 changelog).
 * Owner: Lane 5.
 */
import type { BossActDef, BossDef, BossId } from "../types";
import { TAOTIE_BOSS } from "./taotie";
import { BITE_ONLY } from "./beasts";

// BossActDef and BossDef.bossAct live in content/types.ts; re-exported for old importers.
export type { BossActDef };

const STAGE_BOSSES: Readonly<Record<"thiet-boi-lang-vuong", BossDef>> = {
  "thiet-boi-lang-vuong": {
    id: "thiet-boi-lang-vuong",
    code: "V01",
    name: "Thiết Bối Lang Vương",
    family: "lang",
    tier: "boss",
    w100: 6400,
    // Not in the canon: a heavy wolf king, a little slower than its pack (proposal).
    speedMm: 1350,
    flying: false,
    armour: 0,
    resist: 0,
    element: null,
    groupSize: [1, 1],
    // Never reaches the heart edge: every hit it deals is telegraphed.
    bitePerS: 0,
    attacks: ["vuong-vo-xe", "vuong-goi-dan", "vuong-thiet-boi-xung"],
    standOffMm: 0,
    capturesNodes: false,
    posture: 100,
    placeholder: { gait: "quadruped", colour: "#3d4f66", heightMm: 2500, lengthMm: 4500, widthMm: 1400 },
    act: BITE_ONLY,
    phases: [
      { untilHpPct: 60, attacks: ["vuong-vo-xe", "vuong-goi-dan"], summonEveryMs: 30_000, speedPct: 0, chargeEveryMs: null },
      // P2 interval is not in the canon: 20 s after the last charge ended (proposal; P3 is 15 s).
      { untilHpPct: 30, attacks: ["vuong-thiet-boi-xung"], summonEveryMs: null, speedPct: 0, chargeEveryMs: 20_000 },
      { untilHpPct: 0, attacks: ["vuong-thiet-boi-xung", "vuong-goi-dan"], summonEveryMs: 18_000, speedPct: 25, chargeEveryMs: 15_000 },
    ],
    summon: [
      { species: "thach-thu", count: 7, cluster: true },
      { species: "phong-lang", count: 2, cluster: false },
    ],
    // 5 m from the node for the 6 m cone; charges from 12 m (ô 1 reach from the heart); Vồ Xé every 8 s (proposals).
    bossAct: { meleeMm: 5000, chargeFromMm: 12_000, voXeEveryMs: 8000, voXe: "vuong-vo-xe", charge: "vuong-thiet-boi-xung", summonCall: "vuong-goi-dan" },
  },

};

/**
 * Summoned-only bosses (owner 26/11: stationary, summoned near the player). Lookups find them through BOSSES, but
 * they are non-enumerable there, so the hashed BOSSES table — and every existing replay's rulesHash — is unchanged
 * until a stage lists one (then move it into the table above and update the goldens deliberately).
 */
export const SUMMONED_BOSSES: Readonly<Record<"tuong-lieu", BossDef>> = {
  // Xiangliu (BOSS_ROSTER #8), owner 26/11 "stationary summoned boss": rises from a pit and never moves; its heads
  // bite heroes within 40 m (Cửu Đầu Kích cone; 15 m until the owner's 29/11 "đẩy boss ra xa", 29 m in v5); owner 28/11: every second
  // strike, or past the bite's reach, one head spits an elemental orb instead (Độc Cầu: a 6 m circle locked on the hero, the orb flies 0.6 s). Same weight and phases as the Vương so the balance band holds;
  // no Thiết Bối Xung (it cannot charge). Reached only through the dev summon until a stage lists it.
  "tuong-lieu": {
    id: "tuong-lieu",
    code: "V08",
    name: "Xiangliu",
    family: "thu",
    tier: "boss",
    w100: 6400,
    speedMm: 1350,
    flying: false,
    armour: 0,
    resist: 0,
    element: null,
    groupSize: [1, 1],
    bitePerS: 0,
    attacks: ["tuong-lieu-cuu-dau-kich", "vuong-goi-dan"],
    standOffMm: 0,
    capturesNodes: false,
    posture: 100,
    placeholder: { gait: "quadruped", colour: "#2a2226", heightMm: 2500, lengthMm: 4500, widthMm: 1400 },
    act: BITE_ONLY,
    phases: [
      { untilHpPct: 60, attacks: ["tuong-lieu-cuu-dau-kich", "vuong-goi-dan"], summonEveryMs: 30_000, speedPct: 0, chargeEveryMs: null },
      { untilHpPct: 30, attacks: ["tuong-lieu-cuu-dau-kich"], summonEveryMs: null, speedPct: 0, chargeEveryMs: null },
      { untilHpPct: 0, attacks: ["tuong-lieu-cuu-dau-kich", "vuong-goi-dan"], summonEveryMs: 18_000, speedPct: 0, chargeEveryMs: null },
    ],
    summon: [
      { species: "thach-thu", count: 7, cluster: true },
      { species: "phong-lang", count: 2, cluster: false },
    ],
    // Owner 29/11 (v3 review, "Đẩy boss ra xa, nổ to"): v4/v5 rose 24 m straight ahead (was 13.5 m), still only about
    // one pit length from the hero's formation at the front camera. v6: 22 m ahead and 29 m to the side (36.4 m off, the far
    // corner of the fixed front camera with the heads still in frame: about 1.75x v5's open ground); the orb flies 1.0 s
    // (v5 0.7 s) and the 2.2 s charge keeps the 3.2 s dodge window.
    bossAct: { meleeMm: 15_000, chargeFromMm: 12_000, voXeEveryMs: 4500, voXe: "tuong-lieu-cuu-dau-kich", charge: "vuong-thiet-boi-xung", summonCall: "vuong-goi-dan", stationary: true, aheadMm: 12_000, sideMm: 0,
      burrow: { distanceMm: 12_000, triggerMm: 20_000, sinkMs: 1200, riseMs: 3000 },
      spit: { telegraph: "tuong-lieu-doc-cau", every: 2, reachMm: 48_000, travelMs: 1000 } },
  },
};

/**
 * Coordinator 28/11 (owner passed Xiangliu, "làm tiếp phần phụ"): the open-field front assault ends on Xiangliu
 * (BOSS_ROSTER #8) instead of the stage's Thú Vương; the fan field and ring spawns keep the stage's boss. Hashed with
 * the open arena (app.ts matchRulesHash) together with the summoned bosses' defs and telegraphs.
 */
export const OPEN_FRONT_BOSS = { boss: "tuong-lieu", defs: SUMMONED_BOSSES } as const;

export const BOSSES: Readonly<Record<BossId, BossDef>> = Object.defineProperties({ ...STAGE_BOSSES },
  Object.fromEntries(Object.entries({ ...SUMMONED_BOSSES, taotie: TAOTIE_BOSS }).map(([id, def]) => [id, { value: def, enumerable: false }]))) as unknown as Readonly<Record<BossId, BossDef>>;
