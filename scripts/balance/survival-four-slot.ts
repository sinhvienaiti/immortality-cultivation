/** Ticket 600: read-only four-slot gates and paired trial-answer controls. */
import { slotTypingShares } from "./survival-600b";
import type { SurvivalOptions, SurvivalRun } from "./survival-bot";
import type { GateLine } from "./survival-gates";
import { RngStream } from "../../src/kit/platform/rng";

const pct = (a: number, b: number) => b > 0 ? 100 * a / b : 0;
const fixed = (n: number) => Number.isFinite(n) ? n.toFixed(2) : "thiếu số";
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b), i = Math.floor(s.length / 2);
  return s.length ? s.length % 2 ? s[i]! : (s[i - 1]! + s[i]!) / 2 : NaN;
};
export function trialControlMatrix(seeds = 50): SurvivalOptions[] {
  return (["normal", "always-novice", "always-heaven"] as const).flatMap(trialMode => Array.from({ length: seeds }, (_, i) => ({
    seed: i + 1, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman", botAsHuman: true,
    // Reuse the normal seeds 1–20 already in the main matrix.
    ...(trialMode === "normal" ? {} : { trialMode }),
  })));
}
export interface PairedInterval { pairs: number; wins: [number, number]; gap: number; ci90: [number, number] }
export function pairedWinInterval(standard: readonly SurvivalRun[], control: readonly SurvivalRun[], reverse = false): PairedInterval {
  const controls = new Map(control.map(r => [r.seed, r]));
  const pairs = standard.flatMap(a => controls.has(a.seed) ? [[a, controls.get(a.seed)!] as const] : []);
  const wins: [number, number] = [pairs.filter(([a]) => a.outcome === "victory").length, pairs.filter(([, b]) => b.outcome === "victory").length];
  const deltas = pairs.map(([a, b]) => ((a.outcome === "victory" ? 1 : 0) - (b.outcome === "victory" ? 1 : 0)) * (reverse ? -1 : 1));
  if (!deltas.length) return { pairs: 0, wins, gap: NaN, ci90: [NaN, NaN] };
  const rng = new RngStream(0x600b007), samples: number[] = [];
  for (let b = 0; b < 10000; b++) {
    let total = 0;
    for (let i = 0; i < deltas.length; i++) total += deltas[rng.int(0, deltas.length - 1)]!;
    samples.push(100 * total / deltas.length);
  }
  samples.sort((a, b) => a - b);
  return { pairs: pairs.length, wins, gap: 100 * deltas.reduce((a, b) => a + b, 0) / deltas.length, ci90: [samples[499]!, samples[9499]!] };
}
export function fourSlotGates(rows: readonly SurvivalRun[], seeds: number, controls: readonly SurvivalRun[], byCharacters = false): GateLine[] {
  const full = rows.length === seeds && rows.every(r => r.outcome !== "timeout");
  const unlock = (r: SurvivalRun, slot: number) => r.slotUnlocks?.find(e => e.seat === 0 && e.slot === slot);
  const openWave = (slot: number) => median(rows.map(r => {
    const event = unlock(r, slot);
    return event && (r.bossTick === null || (r.bossTick !== undefined && event.tick < r.bossTick)) ? event.wave : 7;
  }));
  const wave3 = openWave(3), wave4 = openWave(4);
  const four = rows.filter(r => [3, 4].every(slot => {
    const e = unlock(r, slot);
    return e && r.bossTick !== undefined && (r.bossTick === null || e.tick < r.bossTick);
  })).length;
  const grades = rows.map(r => [2, 3, 4].reduce((n, slot) => n + (r.slotGrades?.[0]?.[slot] ?? 0), 0));
  const medGrades = median(grades), maxed = pct(grades.filter(n => n === 9).length, rows.length);
  const typed = rows.reduce((n, r) => n + r.damage.typed, 0);
  const slotPct = (slot: number) => pct(rows.reduce((n, r) => n + (r.damage.typedBySlot[slot] ?? 0), 0), typed);
  const shares = [1, 2, 3, 4].map(slotPct), extra = shares.slice(1).reduce((a, b) => a + b, 0);
  const auto = pct(rows.reduce((n, r) => n + r.damage.auto, 0), rows.reduce((n, r) => n + r.damage.total, 0));
  const keyShares = slotTypingShares([1,2,3,4].map(slot => rows.reduce((n,r) => n+(r.slotTyping?.keys[slot] ?? 0),0)));
  const keyExtra = keyShares.slice(1).reduce((a,b)=>a+b,0);
  const keyColumn = rows.length && rows.every(r => r.slotTyping !== undefined) ? `; gõ theo ký tự ô 1–4: ${keyShares.map(fixed).join(" / ")} %; ô 2–4 ${fixed(keyShares.slice(1).reduce((a,b)=>a+b,0))} %${byCharacters ? "" : " (tham khảo)"}` : "";
  const lines: GateLine[] = [
    { id: "NĐ7", value: `trung vị đợt ô 3 ${fixed(wave3)}, ô 4 ${fixed(wave4)}; đủ trước Thú Vương ${four}/${rows.length} (${fixed(pct(four, rows.length))} %)`, threshold: "ô 3: đợt 2–3; ô 4: đợt 3–5; ≥80 % đủ bốn ô trước Thú Vương; chưa mở = đợt 7", pass: full && rows.every(r => r.slotUnlocks !== undefined && r.bossTick !== undefined) && wave3 >= 2 && wave3 <= 3 && wave4 >= 3 && wave4 <= 5 && pct(four, rows.length) >= 80 },
    { id: "NĐ8", value: `trung vị ${fixed(medGrades)}/9; chạm 9: ${fixed(maxed)} %`, threshold: "trung vị tổng bậc ô 2–4: 3–6; ≤20 % chạm 9", pass: full && rows.every(r => r.slotGrades !== undefined) && medGrades >= 3 && medGrades <= 6 && maxed <= 20 },
    { id: "NĐ9", value: `ô 1–4 / HP gõ: ${shares.map(fixed).join(" / ")} %; ô 2–4 ${fixed(extra)} %; nền/tổng ${fixed(auto)} %${keyColumn}`, threshold: byCharacters ? "ký tự: ô 1 40–65 %, ô 2–4 gộp 30–50 %; HP tham khảo (§5.3c)" : "ô 1: 40–65 % gõ; ô 2–4: 30–50 % gõ; nền ~10 % (quy ước 5–15 % tổng)", pass: byCharacters ? full && rows.every(r=>r.slotTyping !== undefined) && keyShares[0]! >= 40 && keyShares[0]! <= 65 && keyExtra >= 30 && keyExtra <= 50 : full && typed > 0 && shares[0]! >= 40 && shares[0]! <= 65 && extra >= 30 && extra <= 50 && auto >= 5 && auto <= 15 && rows.every(r => (r.damage.typedBySlot[5] ?? 0) === 0) },
  ];
  const standard = controls.filter(r => !r.trialMode || r.trialMode === "normal");
  for (const mode of ["always-novice", "always-heaven"] as const) {
    const control = controls.filter(r => r.trialMode === mode), heaven = mode === "always-heaven";
    const result = pairedWinInterval(standard, control, heaven);
    const trials = control.flatMap(r => r.trials ?? []);
    const missed = trials.filter(t => t.desiredGrade !== t.achievedGrade).length;
    lines.push({ id: `NĐ10 · ${mode}`, value: `thắng Chuẩn/ép: ${result.wins.join("/")}, ${result.pairs} cặp; Δ ${fixed(result.gap)} điểm %; CI90 [${result.ci90.map(fixed).join(", ")}]; không ép được ${missed}/${trials.length}`, threshold: heaven ? "50 seed ghép cặp; cận trên CI90 (Heaven − Chuẩn) ≤15 điểm %" : "50 seed ghép cặp; cận dưới CI90 (Chuẩn − Novice) ≥10 điểm %", pass: result.pairs === 50 && standard.length === 50 && control.length === 50 && [...standard, ...control].every(r => r.outcome !== "timeout") && (heaven ? result.ci90[1] <= 15 : result.ci90[0] >= 10) });
  }
  return lines;
}
