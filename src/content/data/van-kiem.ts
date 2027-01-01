import type { SkillDef, VanKiemEffect } from "../types";

/**
 * Myriad Swords (Vạn Kiếm Quy Tông), lab v13 round 1 (owner approved 22/12/2026): ticks, blast sizes and the
 * default points are the approved film's. Damage locked 22/12/2026 (skills3-ingame P7): with 20 standard bots per row a cast's
 * share of the typed damage at `survivalDamagePm` 1000 / 1500 / 2000 / 3000 / 4000 is 4.6 / 5.7 / 7.3 / 9.4 / 10.7 %; Sword Rain,
 * the other energy skill, gives 5.6-6.3 %. 2000 puts the longer cast just above it. Repeat with scripts/balance/van-kiem-measure.ts.
 * Kept outside SCHOOL_KIEM and SURVIVAL to preserve existing replay hashes.
 */
const effect: VanKiemEffect = {
  kind: "van-kiem",
  fullTick: 78, mergeTick: 251, hushTick: 296, dropTick: 308, hitTick: 315, endTick: 474,
  swords: [
    [83, 108, 126, -1, -6381, -8831], [98, 122, 141, 1, 6371, -11830], [103, 128, 146, 0, 159, -10893], [113, 138, 157, 1, 7882, -8336], [118, 143, 163, -1, -6826, -12536],
    [122, 147, 164, 0, -723, -11680], [126, 151, 169, -1, -6723, -12992], [131, 156, 173, 1, 6964, -10788], [135, 160, 178, 0, -888, -13149], [140, 165, 185, 1, 7512, -8456],
    [144, 169, 188, -1, -6773, -12129], [148, 173, 192, 0, 664, -8855], [153, 178, 196, -1, -7071, -13119], [158, 183, 201, 1, 7716, -13126], [162, 187, 205, 0, -848, -9571],
    [165, 190, 208, 1, 7376, -13561], [171, 195, 214, -1, -7715, -13496], [174, 199, 217, 0, 706, -8355], [179, 204, 222, -1, -6291, -8306], [183, 208, 225, 1, 6524, -8978],
    [187, 212, 230, 0, 854, -10344], [190, 215, 233, 1, 7832, -11962], [195, 220, 239, -1, -7882, -12647], [198, 223, 242, 0, -898, -13467], [203, 228, 246, -1, -7674, -11331],
    [206, 231, 249, 1, 6781, -13481],
  ],
  smallRadiusMm: 3000, bigRadiusMm: 11_000, acquireMm: 17_000,
  smallW100: 16, smallCapW100: 400, smallBossCapW100: 100, bigW100: 150, bigCapW100: 600, bossCapW100: 250, posture: 40, survivalDamagePm: 2000,
  smallPushMm: 2100, bigPushMm: 5000, clearWithinMm: 4000, clearPushMm: 3000,
  aimMinMm: 6000, aimMaxMm: 17_000, aimNorthMm: 3000, aimClusterMm: 2600, aimPreferMm: 10_500, aimRepeatMm: 5500, aimAnyMinMm: 4000, followPm: 300,
  bigMinMm: 7000, bigMaxMm: 9600, bigClusterMm: 6000, bigDefaultMm: 8400,
};

export const VAN_KIEM: Omit<SkillDef, "effect"> & { readonly effect: VanKiemEffect } = {
  id: "van-kiem", school: "kiem", slot: 5, name: "Myriad Swords",
  // Spends a full Chân Nguyên instead of a cooldown.
  cooldownMs: 0, castStyle: "ground",
  effect,
};
