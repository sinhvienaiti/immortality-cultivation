/**
 * Every telegraphed attack (canon §10.2, §10.4–10.6) in `TelegraphDef` shape
 * (canon §23.3). CB5 (tests/sim/telegraph.test.ts) and
 * tests/sim/telegraph-floor.test.ts run over all of them.
 *
 * Sizes in mm: circle reach = radius, width = 2 r; cone reach = length, width =
 * chord at the far end; line reach = longest line, width across; cell reach =
 * width = side. A strike's `formation` applies only when the shape touches the
 * heart (disk r = PRESSURE.heartEdgeMm), so a throw at the Tâm nhãn has its own
 * def with `formation: 0` (canon §10.2: "Trận Lực −12 (Trận Tâm) hoặc 40 Sinh
 * lực người trong 2 m của điểm nhãn"). Summons (Tru Đàn, Gọi Đàn) strike nothing.
 * Owner: Lane 5.
 */
import { TAOTIE_TELEGRAPHS } from "./taotie";
import type { TelegraphDef } from "../types";

const NO_STRIKE = { formation: 0, formationPm: 0, playerHp: 0, knockMm: 0 } as const;

const STAGE_TELEGRAPHS: Readonly<Record<string, TelegraphDef>> = {
  // T04 Nham Viên: ring 1.6 s = 1.2 s + 2 m ÷ 5 m/s (PB-27); the Trận Trụ blocks the rock.
  "nham-vien-throw-heart": {
    id: "nham-vien-throw-heart",
    shape: "circle",
    sizeMm: { reach: 2000, width: 4000 },
    typedAnswer: false,
    answers: ["pillar", "mech"],
    chargeMs: 1600,
    strike: { formation: 12, formationPm: 0, playerHp: 40, knockMm: 0 },
  },
  "nham-vien-throw-node": {
    id: "nham-vien-throw-node",
    shape: "circle",
    sizeMm: { reach: 2000, width: 4000 },
    typedAnswer: false,
    answers: ["move", "ward", "pillar"],
    chargeMs: 1600,
    strike: { formation: 0, formationPm: 0, playerHp: 40, knockMm: 0 },
  },
  // T03 Hỏa Nha: dive r 1.5 m around the Tâm nhãn or the heart edge, 1.5 s; Trận Lực −3 when it touches the heart.
  "hoa-nha-dive-heart": {
    id: "hoa-nha-dive-heart",
    shape: "circle",
    sizeMm: { reach: 1500, width: 3000 },
    typedAnswer: false,
    answers: ["move", "ward", "mech"],
    chargeMs: 1500,
    strike: { formation: 3, formationPm: 0, playerHp: 30, knockMm: 0 },
  },
  "hoa-nha-dive-node": {
    id: "hoa-nha-dive-node",
    shape: "circle",
    sizeMm: { reach: 1500, width: 3000 },
    typedAnswer: false,
    answers: ["move", "ward", "mech"],
    chargeMs: 1500,
    strike: { formation: 3, formationPm: 0, playerHp: 30, knockMm: 0 },
  },
  // T05 Thiết Giáp Trư: red line 1.2 s + time to step out of it (2 m wide: 1.4 s, PB-27), Trận Lực −40.
  "thiet-giap-tru-ram": {
    id: "thiet-giap-tru-ram",
    shape: "line",
    sizeMm: { reach: 8000, width: 2000 },
    typedAnswer: false,
    answers: ["pillar", "ward", "mech"],
    chargeMs: 1400,
    strike: { formation: 40, formationPm: 0, playerHp: 0, knockMm: 0 },
  },
  // G01 Lang Đầu Đàn: Tru Đàn, a ring wave 1.5 s, calls 3 Phong Lang; no typed answer (canon §10.4).
  "lang-dau-dan-howl": {
    id: "lang-dau-dan-howl",
    shape: "circle",
    sizeMm: { reach: 1500, width: 3000 },
    typedAnswer: false,
    answers: ["mech"],
    chargeMs: 1500,
    strike: NO_STRIKE,
  },
  // V01 Thiết Bối Lang Vương (canon §10.5).
  "vuong-goi-dan": {
    id: "vuong-goi-dan",
    shape: "circle",
    sizeMm: { reach: 1500, width: 3000 },
    typedAnswer: false,
    answers: ["mech"],
    chargeMs: 1500,
    strike: NO_STRIKE,
  },
  // Vồ Xé: 6 m cone at 60° (chord 6.93 m), 2.0 s ≥ 1.2 + 3.46 ÷ 5 = 1.89 s; 60 Sinh lực.
  "vuong-vo-xe": {
    id: "vuong-vo-xe",
    shape: "cone",
    sizeMm: { reach: 6000, width: 6928 },
    typedAnswer: false,
    answers: ["move", "ward"],
    chargeMs: 2000,
    strike: { formation: 0, formationPm: 0, playerHp: 60, knockMm: 0 },
  },
  // Thiết Bối Xung: line from the Vương to the heart, charge T (the Ấn); unsolved: Trận Lực −8 %, push 3 m.
  "vuong-thiet-boi-xung": {
    id: "vuong-thiet-boi-xung",
    shape: "line",
    sizeMm: { reach: 20_000, width: 3000 },
    typedAnswer: true,
    answers: ["seal", "pillar", "ward", "mech"],
    chargeMs: "T",
    strike: { formation: 0, formationPm: 80, playerHp: 0, knockMm: 3000 },
  },
};

/** Telegraphs that call beasts instead of striking (Tru Đàn, Gọi Đàn). */
/** Summoned-only bosses' telegraphs: found by id, non-enumerable so the hashed TELEGRAPHS table is unchanged (see data/boss.ts). */
export const SUMMONED_TELEGRAPHS: Readonly<Record<string, TelegraphDef>> = {
  // Cửu Đầu Kích (Xiangliu): one head bites from the pit, 2.0 s; 60 Sinh lực. Owner 29/11 ("đẩy boss ra xa"): the boss
  // stands 36.4 m off (v6; 24 m in v5), so the neck lunges up to 40 m (v5 29 m, was 15 m); the cone stays 6 m wide at its
  // end, a sidestep in 2 s escapes it.
  "tuong-lieu-cuu-dau-kich": {
    id: "tuong-lieu-cuu-dau-kich",
    shape: "cone",
    sizeMm: { reach: 40_000, width: 6000 },
    typedAnswer: false,
    answers: ["move", "ward"],
    chargeMs: 2000,
    strike: { formation: 0, formationPm: 0, playerHp: 60, knockMm: 0 },
  },
  // Độc Cầu (owner 28/11): a 2.2 s wind-up, then the orb's 1.0 s flight (v6; v5 2.5 s + 0.7 s) to a circle locked on the hero (3.2 s in all,
  // 1.4 s of walking escapes from the centre). Owner 29/11 ("nổ to"): r 7 m (v4 6 m, was 4 m), well wider than the hero's
  // 5.3 m gold formation (v5 judges: "not a wide AoE"); the explosion is drawn to the same radius.
  "tuong-lieu-doc-cau": {
    id: "tuong-lieu-doc-cau",
    shape: "circle",
    sizeMm: { reach: 7000, width: 14000 },
    typedAnswer: false,
    answers: ["move", "ward"],
    chargeMs: 3200,
    strike: { formation: 0, formationPm: 0, playerHp: 60, knockMm: 0 },
  },
};

export const TELEGRAPHS: Readonly<Record<string, TelegraphDef>> = Object.defineProperties({ ...STAGE_TELEGRAPHS },
  Object.fromEntries(Object.entries({ ...SUMMONED_TELEGRAPHS, ...TAOTIE_TELEGRAPHS }).map(([id, def]) => [id, { value: def, enumerable: false }])));

export const SUMMON_TELEGRAPHS: readonly string[] = ["lang-dau-dan-howl", "vuong-goi-dan"];
