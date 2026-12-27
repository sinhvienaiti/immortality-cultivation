/** S10 matrix. Persist each completed worker before starting its replacement. */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import type { SkillSet, Slot4Choice } from "../../src/content/types";
import { cardDefsFor } from "../../src/content/data/talisman-cards";
import { setName } from "./bot-skills";
import { fourSlotGates, trialControlMatrix } from "./survival-four-slot";
import { GATES, SURVIVAL } from "../../src/content/rules";
import { CARD_POLICIES, DAMAGE_ORDER, SUSTAIN_ORDER, runSurvival, survivalHeader, type CardPolicy, type SurvivalOptions, type SurvivalRun } from "./survival-bot";

/** Write beside the balance tool, then atomically replace the report on the same SSD. */
async function atomicWrite(path: string, body: string): Promise<void> {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const temporary = fileURLToPath(new URL(`./.${name}.${process.pid}.tmp`, import.meta.url));
  await writeFile(temporary, body);
  await rename(temporary, path);
}

const TICKET = 555;
const CRESCENT: Slot4Choice = "nguyet-nhan-lien-hoan";
const JSON_PATH = fileURLToPath(new URL(`../../../../docs/codex-queue/${TICKET}-gates.json`, import.meta.url));
const MD_PATH = fileURLToPath(new URL(`../../../../docs/codex-queue/${TICKET}-gates.md`, import.meta.url));
const BOT_PATH = fileURLToPath(new URL("./survival-bot.ts", import.meta.url));
export interface GateLine { id: string; value: string; threshold: string; pass: boolean }
interface Failure { options: SurvivalOptions; error: string }
export interface CardSummary {
  policy: CardPolicy; matches: number; wins: number; winPct: number; medianMinutes: number | null;
  typedPct: number; slot1Pct: number; mechanismPct: number; leftSpentPct: number | null;
  offered: number; picked: number; passed: number; cappedWaves: number; totalWaves: number; cappedPct: number;
  selection: { id: string; name: string; offered: number; chosen: number; pct: number | null }[];
  gates: GateLine[];
}
export interface GateReport {
  ticket?: number | string; skillMode?: "talisman";
  slots?: { signature:string; complete:boolean; elapsedSeconds:number; runs:SurvivalRun[]; mismatches:string[] };
  signature: string; seeds: number; jobs: number; complete: boolean; elapsedSeconds: number;
  expected: number; runs: SurvivalRun[]; failures: Failure[]; gates: GateLine[]; cards: CardSummary[];
  profile: { options: SurvivalOptions; sameHashes: boolean; wave: number; maxLive: number; samples: number; meanMs: number; p95Ms: number } | null;
}
export const mean = (values: readonly number[]): number => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
export const median = (values: readonly number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};
const pct = (part: number, whole: number): number => whole > 0 ? part * 100 / whole : 0;
const fixed = (v: number | null): string => v === null ? "thiếu số" : v.toFixed(2);
/** What the runs of a report are told apart by: the four skills of a four-slot match, else the ô 4 pick. */
export type KitChoice = Slot4Choice | SkillSet;
const kitName = (kit: KitChoice | undefined): string => kit === undefined ? "lac-kiem-tran" : typeof kit === "string" ? kit : setName(kit);
const choice = (o: SurvivalOptions | SurvivalRun): string => { const kit = "header" in o ? o.header.loadout : o; return kitName(kit.skills ?? kit.slot4); };
const kitOptions = (kit: KitChoice | undefined): Pick<SurvivalOptions, "slot4" | "skills"> => kit === undefined ? {} : typeof kit === "string" ? { slot4: kit } : { skills: kit };
export const key = (o: SurvivalOptions | SurvivalRun): string => {
  if (o.trialMode && o.trialMode !== "normal") { const { trialMode, ...normal } = o; return `${key(normal)}:trial=${trialMode}`; }
  const legacy=[choice(o), o.preset, o.bot, o.policy, "cards" in o ? o.cards.policy : o.cardPolicy ?? "greedy-damage", o.seed].join(":");
  if (o.arena) return `${legacy}:arena=${o.arena}:${o.skillMode ?? "slots"}:${o.botAsHuman ?? false}:${o.seats ?? 1}`;
  return o.skillMode===undefined && o.botAsHuman===undefined && o.seats===undefined ? legacy : `${legacy}:${o.skillMode??"slots"}:${o.skillMode==="talisman"?true:o.botAsHuman??false}:${o.seats??1}`;
};
export function matrix(seeds: number = GATES.seeds, kit?: KitChoice): SurvivalOptions[] {
  const variants = [
    { bot: "no-type", policy: "no-type" }, { bot: "standard", policy: "stand" }, { bot: "standard", policy: "mobile" },
    { bot: "child", policy: "stand" }, { bot: "fast", policy: "stand" },
  ] as const;
  return (["balanced", "challenge"] as const).flatMap((preset) => variants.flatMap((v) => Array.from({ length: seeds }, (_, i) => ({ ...v, preset, seed: i + 1, ...kitOptions(kit) }))));
}

export function evaluate(runs: readonly SurvivalRun[], seeds: number = GATES.seeds, kit?: KitChoice): GateLine[] {
  const talisman = runs.some(r => r.skillMode === "talisman");
  runs = runs.filter(r => choice(r) === kitName(kit));
  const lines: GateLine[] = [];
  for (const preset of ["balanced", "challenge"] as const) {
    const label = preset === "balanced" ? "Cân bằng" : "Thử thách";
    const cb4Max = talisman ? (preset === "balanced" ? 20 : 15) : SURVIVAL.gates.cb4WinGapMaxPct;
    const select = (bot: string, policy: string) => runs.filter((r) => r.preset === preset && r.bot === bot && r.policy === policy);
    const idle = select("no-type", "no-type");
    const stand = select("standard", "stand");
    const mobile = select("standard", "mobile");
    const full = stand.length === seeds;
    const sum = (field: keyof SurvivalRun["damage"]): number => stand.reduce((s, r) => s + (r.damage[field] as number), 0);
    const die = idle.filter((r) => r.outcome === "defeat" && r.endWave <= SURVIVAL.gates.cb1NoTypeDieBeforeWave && r.endedThrough < SURVIVAL.gates.cb1NoTypeDieBeforeWave).length;
    const typed = pct(sum("typed"), sum("total"));
    const slot1 = pct(sum("slot1"), sum("typed"));
    const win = pct(stand.filter((r) => r.outcome === "victory").length, stand.length);
    const mobileWin = pct(mobile.filter((r) => r.outcome === "victory").length, mobile.length);
    const minutes = median(stand.map((r) => r.endTick / 3600));
    const complete = full && stand.every((r) => r.outcome !== "timeout");
    lines.push(
      { id: `CB1 · ${label}`, value: `${die}/${seeds} thua đúng hạn`, threshold: `${seeds}/${seeds} trước khi hết đợt ${SURVIVAL.gates.cb1NoTypeDieBeforeWave} (SURVIVAL.gates)`, pass: idle.length === seeds && die === seeds },
      { id: `CB2 · ${label}`, value: `${fixed(typed)} %`, threshold: `≥ ${GATES.cb2TypedMinPct} % tổng sát thương (gộp ${seeds} seed)`, pass: full && sum("total") > 0 && typed >= GATES.cb2TypedMinPct },
      { id: `CB3 · ${label}`, value: `${fixed(slot1)} %; so ngưỡng cũ ${GATES.cb3Slot1MaxPct} %: ${slot1 <= GATES.cb3Slot1MaxPct ? "PASS" : "FAIL"}`, threshold: "≤ 45 % sát thương gõ (SURVIVAL_PIVOT §6)", pass: full && sum("typed") > 0 && slot1 <= 45 },
      { id: `CB4 · ${label}`, value: `${fixed(Math.abs(win - mobileWin))} điểm % (đứng ${fixed(win)} %, đi ${fixed(mobileWin)} %)`, threshold: `≤ ${cb4Max} điểm % (${talisman ? "Ngộ Đạo Cảnh §5" : "SURVIVAL.gates"})`, pass: full && mobile.length === seeds && Math.abs(win - mobileWin) <= cb4Max },
      { id: `CB9 · ${label}`, value: `trung vị ${fixed(minutes)} phút; TB ${fixed(mean(stand.map((r) => r.endTick / 3600)))}; min–max ${fixed(stand.length ? Math.min(...stand.map((r) => r.endTick / 3600)) : null)}–${fixed(stand.length ? Math.max(...stand.map((r) => r.endTick / 3600)) : null)}`, threshold: `${GATES.cb9MinutesX10[0] / 10}–${GATES.cb9MinutesX10[1] / 10} phút; mọi seed trong dải`, pass: complete && stand.every((r) => r.endTick / 360 >= GATES.cb9MinutesX10[0] && r.endTick / 360 <= GATES.cb9MinutesX10[1]) },
    );
    if (preset === "balanced") {
      lines.push({ id: "CB10 · thắng", value: `${fixed(win)} %`, threshold: `${SURVIVAL.gates.cb10WinMinPct}–${SURVIVAL.gates.cb10WinMaxPct} % (SURVIVAL.gates)`, pass: full && win >= SURVIVAL.gates.cb10WinMinPct && win <= SURVIVAL.gates.cb10WinMaxPct });
      for (let wave = 1; wave <= 6; wave += 1) {
        // A death before the wave's end is a zero, not a missing survivor to exclude.
        const hp = stand.map((r) => r.waveHp.find((w) => w.wave === wave)?.pct ?? 0);
        const value = median(hp);
        lines.push({ id: `CB10 · Sinh lực đợt ${wave}`, value: `${fixed(value)} %; ${stand.filter((r) => r.waveHp.some((w) => w.wave === wave)).length}/${seeds} hoàn thành đợt`, threshold: `trung vị ≥ ${SURVIVAL.gates.cb10MinHpPerWavePct} %; chưa tới/chưa xong = 0`, pass: full && value !== null && value >= SURVIVAL.gates.cb10MinHpPerWavePct });
      }
    }
    const mechanism = pct(sum("mechanism"), sum("total"));
    const left = stand.reduce((s, r) => s + r.economy.left, 0);
    const spent = stand.reduce((s, r) => s + r.economy.spent, 0);
    const earned = stand.reduce((s, r) => s + r.economy.earned, 0);
    const hardMax = stand.length ? Math.max(...stand.map((r) => r.control.maxBeastPct)) : null;
    lines.push(
      { id: `Cơ quan · ${label}`, value: `${fixed(mechanism)} %`, threshold: `≤ ${SURVIVAL.escort.damageShareMaxPct} % tổng sát thương`, pass: full && sum("total") > 0 && mechanism <= SURVIVAL.escort.damageShareMaxPct },
      { id: `Linh Sa · ${label}`, value: `còn/dùng ${spent > 0 ? fixed(pct(left, spent)) + " %" : "không có chi tiêu"}; còn/kiếm ${fixed(pct(left, earned))} %; còn ${left}, dùng ${spent}`, threshold: "còn/dùng 15–35 % (gộp seed)", pass: full && spent > 0 && pct(left, spent) >= 15 && pct(left, spent) <= 35 },
      { id: `Khống chế · ${label}`, value: `đỉnh mỗi thú ${fixed(hardMax)} %; gộp ${fixed(pct(stand.reduce((s, r) => s + r.control.hardTicks, 0), stand.reduce((s, r) => s + r.control.foeTicks, 0)))} %`, threshold: `≤ ${SURVIVAL.escort.hardControlMaxPct} % tuổi sống mỗi thú, kiểm mỗi tick`, pass: full && hardMax !== null && hardMax <= SURVIVAL.escort.hardControlMaxPct },
    );
  }
  return lines;
}

export interface BalanceSummary {
  matches: number; winPct: number; medianMinutes: number | null;
  typedMean: number; slotMeans: number[]; slot1Pct: number;
}
export function balanceSummary(runs: readonly SurvivalRun[], kit?: KitChoice): BalanceSummary {
  const rows = runs.filter(r => r.preset === "balanced" && r.bot === "standard" && r.policy === "stand" && choice(r) === kitName(kit));
  const typed = rows.reduce((sum, r) => sum + r.damage.typed, 0);
  return { matches: rows.length, winPct: pct(rows.filter(r => r.outcome === "victory").length, rows.length), medianMinutes: median(rows.map(r => r.endTick / 3600)),
    typedMean: mean(rows.map(r => r.damage.typed)), slotMeans: Array.from({ length: 6 }, (_, slot) => mean(rows.map(r => r.damage.typedBySlot[slot] ?? 0))),
    slot1Pct: pct(rows.reduce((sum, r) => sum + r.damage.slot1, 0), typed) };
}
export function compareChoices(runs: readonly SurvivalRun[], seeds: number = GATES.seeds): GateLine[] {
  const lac = balanceSummary(runs);
  const crescent = balanceSummary(runs, CRESCENT);
  const full = lac.matches === seeds && crescent.matches === seeds;
  const ratio = pct(crescent.slotMeans[4]!, lac.slotMeans[4]!);
  const gap = (win: number) => Math.max(SURVIVAL.gates.cb10WinMinPct - win, 0, win - SURVIVAL.gates.cb10WinMaxPct);
  const hp = evaluate(runs, seeds, CRESCENT).filter(g => g.id.startsWith("CB10 · Sinh lực"));
  return [
    { id: "561 · Sát thương ô 4", value: `${fixed(ratio)} % Lạc Kiếm Trận (${fixed(crescent.slotMeans[4]!)} / ${fixed(lac.slotMeans[4]!)} HP/trận)`, threshold: "85–115 %; Chuẩn đứng, Cân bằng", pass: full && lac.slotMeans[4]! > 0 && ratio >= 85 && ratio <= 115 },
    { id: "561 · CB3 không xấu hơn", value: `${fixed(crescent.slot1Pct)} % / ${fixed(lac.slot1Pct)} %`, threshold: "Nguyệt Nhận ≤ Lạc Kiếm Trận và ≤ 45 %", pass: full && crescent.slot1Pct <= lac.slot1Pct && crescent.slot1Pct <= 45 },
    { id: "561 · CB10 không xấu hơn", value: `thắng ${fixed(crescent.winPct)} % / ${fixed(lac.winPct)} %; lệch dải ${fixed(gap(crescent.winPct))} / ${fixed(gap(lac.winPct))} điểm %`, threshold: "khoảng cách tới 60–80 % không tăng; mọi cổng Sinh lực ≥ 35 %", pass: full && gap(crescent.winPct) <= gap(lac.winPct) && hp.length === 6 && hp.every(g => g.pass) },
  ];
}

/** Keep the 200-run S10 coverage as pass-only controls, then add the 60 C5 runs. */
export function cardMatrix(seeds: number = GATES.seeds): SurvivalOptions[] {
  return [
    ...matrix(seeds).map(options => ({ ...options, cardPolicy: "none" as const })),
    ...CARD_POLICIES.flatMap(cardPolicy => Array.from({ length: seeds }, (_, i) => ({
      seed: i + 1, preset: "balanced" as const, bot: "standard" as const, policy: "stand" as const, cardPolicy,
    }))),
  ];
}

export function cardSummary(runs: readonly SurvivalRun[], policy: CardPolicy, seeds: number = GATES.seeds): CardSummary {
  const rows = runs.filter(r => r.preset === "balanced" && r.bot === "standard" && r.policy === "stand" && r.cards.policy === policy);
  const idle = runs.filter(r => r.preset === "balanced" && r.bot === "no-type" && r.policy === "no-type" && r.cards.policy === "none");
  const sum = (field: "typed" | "total" | "slot1" | "mechanism") => rows.reduce((s, r) => s + r.damage[field], 0);
  const spent = rows.reduce((s, r) => s + r.economy.spent, 0);
  const left = rows.reduce((s, r) => s + r.economy.left, 0);
  const healing = rows.flatMap(r => r.cards.healing);
  const selection = Object.values(cardDefsFor(rows[0])).map(card => {
    const offered = rows.reduce((s, r) => s + (r.cards.offered[card.id] ?? 0), 0);
    const chosen = rows.reduce((s, r) => s + (r.cards.chosen[card.id] ?? 0), 0);
    return { id: card.id, name: card.name, offered, chosen, pct: offered ? pct(chosen, offered) : null };
  });
  const gates = evaluate([...rows, ...idle], seeds).filter(g => g.id === "CB10 · thắng" || g.id.startsWith("CB10 · Sinh lực")
    || (g.id.endsWith("· Cân bằng") && !g.id.startsWith("CB4") && !g.id.startsWith("Khống chế")));
  const cb1 = gates.find(g => g.id.startsWith("CB1"))!;
  const idlePicks = idle.reduce((s, r) => s + Object.values(r.cards.chosen).reduce((n, count) => n + count!, 0), 0);
  cb1.pass &&= idlePicks === 0 && idle.every(r => r.stats.keys === 0);
  cb1.value += `; ${idlePicks} thẻ, ${idle.reduce((s, r) => s + r.cards.syntheticPasses, 0)} pass hành chính`;
  return {
    policy, matches: rows.length, wins: rows.filter(r => r.outcome === "victory").length,
    winPct: pct(rows.filter(r => r.outcome === "victory").length, rows.length), medianMinutes: median(rows.map(r => r.endTick / 3600)),
    typedPct: pct(sum("typed"), sum("total")), slot1Pct: pct(sum("slot1"), sum("typed")), mechanismPct: pct(sum("mechanism"), sum("total")),
    leftSpentPct: spent ? pct(left, spent) : null,
    offered: selection.reduce((s, r) => s + r.offered, 0), picked: selection.reduce((s, r) => s + r.chosen, 0),
    passed: rows.reduce((s, r) => s + r.cards.passed, 0), cappedWaves: healing.filter(w => w.hitCap).length, totalWaves: healing.length,
    cappedPct: pct(healing.filter(w => w.hitCap).length, healing.length), selection, gates,
  };
}

export function markdown(report: GateReport): string {
  if(report.skillMode==="talisman") return talismanMarkdown(report);
  const cell = (s: string) => s.replaceAll("|", "\\|");
  const policies = ["none", ...CARD_POLICIES] as const;
  const summaries = policies.map(policy => cardSummary(report.runs, policy, report.seeds));
  const lines = [`# Phiếu ${TICKET} — Thẻ Qua Ải C5: cổng bot`, "",
    `Đã lưu ${report.runs.length}/${report.expected} trận; ${report.failures.length} lỗi; ${report.jobs} worker; ${fixed(report.elapsedSeconds)} s. ${report.complete ? "Ma trận hoàn tất." : "Chưa đủ số; không coi là đạt."}`, "",
    "## Cân bằng · Chuẩn đứng yên · 20 seed mỗi chính sách", "",
    "| Chỉ số | Không thẻ (gõ pass) | greedy-damage | sustain-first | random |", "|---|---|---|---|---|"];
  const row = (name: string, value: (s: CardSummary) => string) => lines.push(`| ${name} | ${summaries.map(value).join(" | ")} |`);
  row("Trận / thắng", s => `${s.matches} / ${s.wins} (${fixed(s.winPct)} %)`);
  row("Thời gian trung vị · phút", s => fixed(s.medianMinutes));
  row("CB2 · gõ / tổng", s => `${fixed(s.typedPct)} %`);
  row("CB3 · ô 1 / gõ", s => `${fixed(s.slot1Pct)} %`);
  row("Cơ quan / tổng", s => `${fixed(s.mechanismPct)} %`);
  row("Linh Sa còn / dùng", s => s.leftSpentPct === null ? "không có chi tiêu" : `${fixed(s.leftSpentPct)} %`);
  row("Thẻ đưa ra / chọn / pass", s => `${s.offered} / ${s.picked} / ${s.passed}`);
  row("Đợt chạm trần hồi / mọi đợt đã bắt đầu", s => `${s.cappedWaves}/${s.totalWaves} (${fixed(s.cappedPct)} %)`);
  lines.push("", "## Cổng giữ nguyên ngưỡng", "", "| Cổng | Ngưỡng | Không thẻ | greedy-damage | sustain-first | random |", "|---|---|---|---|---|---|");
  for (const gate of summaries[0]!.gates) lines.push(`| ${gate.id} | ${cell(gate.threshold)} | ${summaries.map(s => {
    const g = s.gates.find(g => g.id === gate.id)!;
    return `${cell(g.value)} · **${g.pass ? "PASS" : "FAIL"}**`;
  }).join(" | ")} |`);
  lines.push("", "## Tỷ lệ chọn từng thẻ", "", "Mỗi ô = số lần chọn / số lần thẻ được đưa ra (tỷ lệ). Không được đưa ra ghi —, không coi là 0 %.", "",
    "| Thẻ | Không thẻ | greedy-damage | sustain-first | random |", "|---|---|---|---|---|");
  for (const card of Object.values(cardDefsFor(report.runs[0]))) lines.push(`| ${card.name} | ${summaries.map(s => {
    const r = s.selection.find(r => r.id === card.id)!;
    return r.offered ? `${r.chosen}/${r.offered} (${fixed(r.pct)} %)` : "— (0 lần đưa ra)";
  }).join(" | ")} |`);
  lines.push("", "## Ma trận nền không nhận thẻ", "", "| Preset | Bot | Di chuyển | Trận | Thắng | Phút TB | Pass hành chính |", "|---|---|---|---|---|---|---|");
  for (const v of matrix(1)) {
    const rows = report.runs.filter(r => r.cards.policy === "none" && r.preset === v.preset && r.bot === v.bot && r.policy === v.policy);
    lines.push(`| ${v.preset} | ${v.bot} | ${v.policy} | ${rows.length} | ${fixed(pct(rows.filter(r => r.outcome === "victory").length, rows.length))} % | ${fixed(mean(rows.map(r => r.endTick / 3600)))} | ${rows.reduce((s, r) => s + r.cards.syntheticPasses, 0)} |`);
  }
  const p = report.profile;
  lines.push("", "## Khung sim Node", "", p ? `${key(p.options)}, đợt ${p.wave}; đỉnh ${p.maxLive} thú; ${p.samples} tick. step TB ${p.meanMs.toFixed(6)} ms, p95 ${p.p95Ms.toFixed(6)} ms. Hash chạy lại ${p.sameHashes ? "PASS" : "FAIL"}.` : "Chưa đo.", "",
    "## Phương pháp và giới hạn", "",
    "- 200 trận nền S10 không nhận thẻ + 60 trận C5 (3 chính sách × Cân bằng × Chuẩn đứng × seed 1–20). Mọi hàng C5 dùng cùng deck/header, tay gõ trận và chính sách mua; chỉ cách chọn thẻ khác nhau. Giữ lựa chọn ô 4 mặc định.",
    "- Không thẻ = gõ pass bằng HumanTypist, nhận 30 Linh Sa mỗi lượt đúng luật. Đây là đối chứng bỏ qua thẻ, có khoản tiền pass; không tắt hệ thống thẻ trong sim. Không dùng renew ở cả bốn hàng.",
    "- CB1 dùng chung 20 bot Không gõ Cân bằng: không gõ/chọn thẻ. Nếu có offer, chờ 600 tick rồi gửi pass hành chính; nhật ký đánh dấu synthetic, không giả là từ đã gõ.",
    "- Bot khóa 36 tick từ lúc thấy offer, rồi HumanTypist gõ vào bộ đệm riêng; chỉ gửi card ở chữ cuối khớp từ. Phím sai, Backspace và bỏ từ giữ độ trễ; bỏ từ bắt đầu lại. Không đưa phím màn thẻ vào router trận. Luồng RNG chọn thẻ và tay gõ thẻ tách khỏi sim và tay gõ trận.",
    "- greedy-damage chọn theo thứ tự ưu tiên sát thương cố định; sustain-first ưu tiên hồi/phòng thủ rồi dùng cùng thứ tự sát thương; random chọn đều một trong ba thẻ bằng seed. Đây là heuristic, không phải tìm bộ thẻ tối ưu.",
    `- Thứ tự greedy-damage: ${DAMAGE_ORDER.join(", ")}.`,
    `- Thứ tự sustain-first: ${SUSTAIN_ORDER.join(", ")}.`,
    "- CB2/CB3 và cơ quan gộp sát thương thực. CB3 dùng ngưỡng survival 45 %, vẫn in ngưỡng chung cũ trong giá trị. Linh Sa = tổng còn / tổng đã tiêu. CB9 xét mọi seed, có cả thời gian gõ thẻ; CB10 đợt chưa xong tính HP = 0.",
    "- Hồi lấy healX10000 của local, gồm hồi thừa và Rest Pavilion; không gồm đan phù. Đợt chạm trần khi tổng hồi ở mẫu cuối đợt bằng đúng trần (200 ‰, 300 ‰ với Blood Ink), tính theo hpMax, giữ nguyên ×10.000. Nếu trần tăng giữa đợt thì xét lại bằng trần mới. Mẫu số là mọi đợt đã bắt đầu, kể cả đợt chết dở; nghỉ thuộc đợt vừa xong, Thú Vương dùng tiếp ngân sách đợt 6 đúng runtime.",
    "- p95 trên là CPU step trong Node, không phải frame time/render hay phép đo 60 thú với bộ đốt+sét+thẻ đôi. Không đổi SURVIVAL/RULES/CARDS để qua cổng; FAIL cân bằng vẫn là kết quả đo hợp lệ.",
    ...report.failures.map(f => `- Lỗi ${key(f.options)}: ${f.error.replaceAll("\n", " ")}`), "");
  return lines.join("\n");
}

/** T8 keeps all S10 identities, then adds relax children and two independently driven humans. */
export function talismanMatrix(seeds:number=GATES.seeds):SurvivalOptions[] {
  const talisman={skillMode:"talisman",botAsHuman:true} as const;
  return [...matrix(seeds).map(o=>({...o,...talisman})),
    ...Array.from({length:seeds},(_,i)=>({...talisman,seed:i+1,preset:"relax",bot:"child",policy:"stand"} as const)),
    ...Array.from({length:seeds},(_,i)=>({...talisman,seed:i+1,preset:"balanced",bot:"standard",policy:"stand",seats:2} as const))];
}
export function evaluateTalismans(runs:readonly SurvivalRun[],seeds:number=GATES.seeds,fourSlots=false, byCharacters=false, strict614=false, strict614b=false, strict628=false, strict622=false, strict641=false):GateLine[] {
  const controls = runs.filter(r=>r.skillMode==="talisman" && (r.seats??1)===1 && r.preset==="balanced" && r.bot==="standard" && r.policy==="stand");
  runs = runs.filter(r=>(!r.trialMode || r.trialMode==="normal") && r.seed<=seeds);
  const solo=runs.filter(r=>r.skillMode==="talisman" && (r.seats??1)===1);
  const rows=solo.filter(r=>r.preset==="balanced" && r.bot==="standard" && r.policy==="stand");
  const idle=solo.filter(r=>r.preset==="balanced" && r.bot==="no-type" && r.policy==="no-type");
  const child=solo.filter(r=>r.preset==="relax" && r.bot==="child");
  const coop=runs.filter(r=>r.skillMode==="talisman" && r.seats===2 && r.preset==="balanced" && r.bot==="standard" && r.policy==="stand");
  const full=rows.length===seeds && rows.every(r=>r.outcome!=="timeout");
  const sum=(field:"drops"|"fires"|"uniqueFires"|"guaranteeFires"|"talismanDamage"|"baseSwordDamage"|"autoDamage"|"trialMs"|"realTimeMs")=>rows.reduce((n,r)=>n+(r[field]??0),0);
  const win=pct(rows.filter(r=>r.outcome==="victory").length,rows.length);
  const fraction=(r:SurvivalRun)=>pct(r.trialMs??0,r.realTimeMs??0);
  const fractionMedian=median(rows.map(fraction));
  const drops=mean(rows.map(r=>r.drops??0)),fires=pct(sum("uniqueFires"),sum("drops"));
  const guarantees=mean(rows.map(r=>r.guaranteeFires??0));
  const die=idle.filter(r=>r.outcome==="defeat" && r.endWave<=3 && r.endedThrough<3 && r.stats.keys===0 && (r.fires??0)===0).length;
  const range=(v:number[])=>v.length ? `${fixed(Math.min(...v))}–${fixed(Math.max(...v))}` : "thiếu số";
  const gates:GateLine[]=[
    {id:"CB1",value:`${die}/${seeds} chết trước hết đợt 3; không phím/kích phù`,threshold:"20/20 chết trước hết đợt 3, không kích phù (§5)",pass:idle.length===seeds && die===seeds},
    {id:"CB9",value:`tick ${range(rows.map(r=>r.endTick/3600))} phút; thật ${range(rows.map(r=>(r.realTimeMs??0)/60000))} phút`,threshold:"mọi seed: tick 9–10,5 phút; thời gian thật ≤12 phút",pass:full && rows.every(r=>r.endTick>=9*3600 && r.endTick<=10.5*3600 && r.realTimeMs!==undefined && r.realTimeMs<=720000)},
    {id:"CB10 · thắng",value:`${rows.filter(r=>r.outcome==="victory").length}/${rows.length}: ${fixed(win)} %`,threshold:"60–80 % Chuẩn đứng, Cân bằng",pass:full && win>=60 && win<=80},
  ];
  for(let wave=1;wave<=6;wave++){
    const hp=median(rows.map(r=>r.waveHp.find(w=>w.wave===wave)?.pct??0));
    gates.push({id:`CB10 · Sinh lực đợt ${wave}`,value:`trung vị ${fixed(hp)} %`,threshold:"≥35 %; chưa hoàn thành = 0",pass:full && hp!==null && hp>=35});
  }
  gates.push(
    {id:"NĐ1",value:`trung vị ${fixed(fractionMedian)} %; gộp ${fixed(pct(sum("trialMs"),sum("realTimeMs")))} %`,threshold:"trung vị thời gian thử thách/thời gian thật 10–16 %",pass:full && fractionMedian!==null && fractionMedian>=10 && fractionMedian<=16},
    {id:"NĐ2 · rơi",value:`TB ${fixed(drops)}; min–max ${range(rows.map(r=>r.drops??0))}`,threshold:"TB 10–14 phù/trận",pass:full && drops>=10 && drops<=14},
    {id:"NĐ2 · kích",value:`${sum("uniqueFires")}/${sum("drops")}: ${fixed(fires)} %; tổng ${sum("fires")} ${fourSlots ? "lượt mở/nâng/đầy" : "cast"}`,threshold:"≥70 % UID rơi được kích thành công",pass:full && sum("drops")>0 && fires>=70},
    {id:"NĐ2 · bảo đảm",value:`TB ${fixed(guarantees)} lần/trận; min–max ${range(rows.map(r=>r.guaranteeFires??0))}`,threshold:"TB 2–3 phù rơi do thanh bảo đảm được kích/trận",pass:full && guarantees>=2 && guarantees<=3},
  );
  const grades=rows.flatMap(r=>r.grades??[]);
  for(const [grade,min,max] of [["heaven-sent",10,20],["mastery",30,40],["adept",25,35],["novice",5,15],["backlash",0,10]] as const){
    const count=grades.filter(g=>g===grade).length, value=pct(count,grades.length);
    gates.push({id:`NĐ3 · ${grade}`,value:`${count}/${grades.length}: ${fixed(value)} %`,threshold:grade==="novice"?"~10 % (quy ước đo 5–15 %)":`${min}–${max} %`,pass:full && grades.length>0 && value>=min && value<=max});
  }
  const childGrades=child.flatMap(r=>r.grades??[]),backlash=pct(childGrades.filter(g=>g==="backlash").length,childGrades.length);
  gates.push({id:"NĐ4",value:`${childGrades.filter(g=>g==="backlash").length}/${childGrades.length}: ${fixed(backlash)} %`,threshold:"Trẻ em, relax: Backlash ≤20 %",pass:child.length===seeds && child.every(r=>r.outcome!=="timeout") && childGrades.length>0 && backlash<=20});
  const coopFractions=coop.map(fraction);
  gates.push({id:"NĐ5",value:`trung vị ${fixed(median(coopFractions))} %; min–max ${range(coopFractions)}`,threshold:"2 người: mọi seed ≤18 %; elapsedMs cộng từng ghế theo phiếu",pass:coop.length===seeds && coop.every(r=>r.outcome!=="timeout" && (r.realTimeMs??0)>0 && fraction(r)<=18)});
  if (strict614 || strict614b || strict628 || strict622 || strict641) {
    const strictTicket = strict641 ? "641" : strict622 ? "622" : strict628 ? "628" : strict614b ? "614b" : "614";
    const cb10 = gates.find(g => g.id === "CB10 · thắng")!;
    cb10.threshold = `65–80 % Chuẩn đứng, Cân bằng (phiếu ${strictTicket})`;
    cb10.pass = full && win >= 65 && win <= 80;
    for (const preset of ["balanced", "challenge"] as const) {
      const label = preset === "balanced" ? "Cân bằng" : "Thử thách";
      for (const policy of ["stand", "mobile"] as const) {
        if (preset === "balanced" && policy === "stand") continue;
        const group = solo.filter(r => r.preset === preset && r.bot === "standard" && r.policy === policy);
        const rate = pct(group.filter(r => r.outcome === "victory").length, group.length);
        const pinnedChallenge = (strict614b || strict628 || strict622) && preset === "challenge";
        const min = strict641 && preset === "challenge" ? (policy === "stand" ? 80 : 95) : pinnedChallenge ? (policy === "stand" ? 85 : 100) : policy === "stand" ? 65 : 80;
        const max = strict641 && preset === "challenge" ? (policy === "stand" ? 90 : 100) : pinnedChallenge ? min : policy === "stand" ? 80 : 100;
        gates.push({ id: `${strictTicket} · ${label} · ${policy}`, value: `${fixed(rate)} % (${group.filter(r => r.outcome === "victory").length}/${group.length})`,
          threshold: `${min}–${max} %; 20 seed (phiếu ${strictTicket})`, pass: group.length === seeds && group.every(r => r.outcome !== "timeout") && rate >= min && rate <= max });
      }
    }
  }
  if (fourSlots) {
    gates.push(...evaluate(solo, seeds).filter(g=>/^(CB2|CB4|Linh Sa) · /.test(g.id)), ...fourSlotGates(rows, seeds, controls, byCharacters));
    return gates;
  }
  const measured = rows.every(r => r.crowdKills !== undefined && r.talismanCrowdKills !== undefined && r.crowdKills > 0);
  const nd6 = measured ? median(rows.map(r => pct(r.talismanCrowdKills!, r.crowdKills!))) : null;
  gates.push({ id: "NĐ6", value: nd6 === null ? "Chưa đủ mẫu hạ cụm" : `trung vị ${fixed(nd6)} %; gộp ${rows.reduce((s,r)=>s+r.talismanCrowdKills!,0)}/${rows.reduce((s,r)=>s+r.crowdKills!,0)}`, threshold: "Trung vị phần hạ cụm ≥6 thú trong 6 m do đòn talisman: 20–35 %", pass: full && nd6 !== null && nd6 >= 20 && nd6 <= 35 });
  return gates;
}
function slotFooter(report:GateReport):string[] {
  return report.slots ? ["", "## Đối chiếu survival-ô", "", `${report.slots.complete?"ĐẠT":"TRƯỢT"}: ${report.slots.runs.length}/200 trận so với 578-baseline-slots.json; ${report.slots.mismatches.length} khác biệt seed/hash/outcome/endTick/damage; ${fixed(report.slots.elapsedSeconds)} s.`] : [];
}
function talismanMarkdown(report:GateReport):string {
  const lines=[`# Phiếu ${report.ticket??578} — Ngộ Đạo Cảnh T8: cổng bot`,"",
    `${report.runs.length}/${report.expected} trận; ${report.failures.length} lỗi worker; ${report.jobs} worker; ${fixed(report.elapsedSeconds)} s; ${report.complete?"hoàn tất":"chưa đủ số"}.`,"",
    "| Cổng | Số đo | Đích | Kết quả |","|---|---|---|---|"];
  for(const g of report.gates) lines.push(`| ${g.id} | ${g.value} | ${g.threshold} | **${g.value.startsWith("Chưa")?"CHƯA ĐO":g.pass?"ĐẠT":"TRƯỢT"}** |`);
  lines.push("","## Dân số đo","","| Preset | Bot | Chính sách | Ghế | Trận | Thắng | Phút tick TB | Phút thật TB | Phù rơi TB | Kích TB | Thử thách TB |","|---|---|---|---|---|---|---|---|---|---|---|");
  for(const o of talismanMatrix(1)){
    const rows=report.runs.filter(r=>(!r.trialMode || r.trialMode==="normal") && r.seed<=report.seeds && r.preset===o.preset&&r.bot===o.bot&&r.policy===o.policy&&(r.seats??1)===(o.seats??1));
    lines.push(`| ${o.preset} | ${o.bot} | ${o.policy} | ${o.seats??1} | ${rows.length} | ${fixed(pct(rows.filter(r=>r.outcome==="victory").length,rows.length))} % | ${fixed(mean(rows.map(r=>r.endTick/3600)))} | ${fixed(mean(rows.map(r=>(r.realTimeMs??0)/60000)))} | ${fixed(mean(rows.map(r=>r.drops??0)))} | ${fixed(mean(rows.map(r=>r.fires??0)))} | ${fixed(mean(rows.map(r=>r.grades?.length??0)))} |`);
  }
  if (report.ticket === 600 || report.ticket === "600b" || report.ticket === 606 || report.ticket === 611 || report.ticket === 612 || report.ticket === 614 || report.ticket === "614b" || (report.ticket === 628 || report.ticket === 622 || report.ticket === 641)) lines.push("", "## NĐ10 · Ghép cặp seed", "", "50 seed mỗi chế độ ở Chuẩn đứng; WPM trận giữ nguyên. Bootstrap 10.000 mẫu theo cặp seed, percentile 5–95 %, RNG riêng cố định. Hạng ép chỉ thay phím/thời gian đáp; scoreTrial và gradeTrial thật quyết định. Novice dùng đúng allowedSlips lỗi; tốc yêu cầu 0,6× bị kẹp bởi limitMs (thường còn 0,625× ở trần 1,6×). Heaven gõ sạch ở ≥1,2× kỳ vọng. Đề không đạt hạng yêu cầu vẫn tính hạng thật và được đếm riêng.", "", "NĐ7 đọc tick/đợt ngay tại slot-unlocked; không mở hoặc mở sau Thú Vương tính đợt 7. NĐ8 đọc grades.length cuối trận. NĐ9 từ 611 chấm theo ký tự; các phiếu cũ gộp sát thương HP thật theo ô; đánh nền chia tổng sát thương, quy ước ~10 % là 5–15 %; không có ô 5. NĐ6 và CB3 cũ không chấm. CB2/CB4/Linh Sa giữ số và ngưỡng cũ, chỉ tham khảo.");
  lines.push("","## Phương pháp và giới hạn","",
    "- 200 cấu hình S10 + 20 Trẻ em/relax + 20 Chuẩn/hai ghế, seed 1–20. Cổng chuẩn dùng balanced/standard/stand/một ghế. CB1 theo §5 là chết trước hết đợt 3, không kích phù.",
    "- Bot dựng đề thật với buildTrial từ vocabulary, lookup, parts-of-speech và typing-texts level 1–2 của repo; chấm phím bằng scoreTrial. Không gửi sự kiện học hoặc sửa số luật.",
    "- Mỗi phím in được sai 3 % (Chuẩn), 7 % (Trẻ em). Phiếu 611 nhận ra 85 % / 65 % lỗi phím, chờ đều 0–2 ký tự (dừng ở biên nộp mục), phản ứng 250 ms rồi Backspace và gõ lại theo WPM; lỗi nhớ đáp án giữ nguyên. Hai chế độ ép hạng không sửa. Mỗi đề rút WPM × exp(0,15 × Z), Z xấp xỉ chuẩn bằng tổng 12 biến đều. Giờ đọc dùng tham số thật; Vấn Tâm, Bổ Khuyết và Quy Chân thêm 1500 ms/mục (§5.2). Nhớ đúng known/assumed 95 %, due/weak 85 %, learning 70 %; Quy Chân 85 %.",
    "- Luồng bot-trial có muối riêng từng BotId và ghế; không rút luồng sim/typist/thẻ. Mọi thời gian làm tròn nguyên trước scoreTrial và trial-result. Quá hạn dừng phím ở limitMs.",
    "- realTimeMs = endTick × 1000/60 + Σ elapsedMs; trialMs chính là tổng elapsedMs đã đưa vào scoreTrial, cộng cả hai ghế theo phiếu. Với hai người cùng làm, tổng này là ước lượng bảo thủ, không phải thời gian chờ max hai ghế.",
    "- Hạng từ realm-close, kích thành công từ slot-unlocked/slot-upgraded/slot-maxed, rơi từ talisman-drop. Sát thương là HP thực ở hit: slot1=Ngự Kiếm Quyết, auto=đánh nền, slot2/4 là chiêu ô thường sau phiếu 599, không còn là chiêu từ phù; NĐ6 cũ chờ phiếu 600 thay thế.",
    "- Sự kiện talisman-drop mang reason; chỉ reason=pity tính bảo đảm. Gắn UID rơi rồi đối chiếu cast khi đóng realm; không đoán từ thanh.",
    "- NĐ1 dùng trung vị theo §2.5, in thêm tỷ lệ gộp; NĐ5 kiểm mọi seed. NĐ3 Novice ~10 % được diễn giải thành 5–15 % để có verdict, không sửa luật. CB3 đã bỏ ở chế độ phù theo §5.2; NĐ6 thay thế, trung vị phần hạ cụm theo trận.",
    "- Chính sách mô hình người chơi (§5.2, phiếu 583c): phù thủ khi có đòn báo nhắm mình hoặc máu <60 %, nếu không thì lúc đầy túi hoặc còn ≤5 s trước khi hết hạn; phù tấn công khi ≥6 thú trong vùng; túi đầy thì ưu tiên phù tấn công UID cũ nhất ngay khi hết hồi. UID thành công rời túi, kể cả ấn nhanh.",
    "- Đợt chưa xong tính HP 0; không loại seed chết sớm. Bảng hạng tính cả Backlash và mọi lần thử lại. Kích/rơi dùng UID thành công, không cộng lặp UID.",
    "","## Cần gạt và phạm vi","",
    ...((report.ticket === 641) ? ["Phiếu 641: chỉ hệ số HP talisman sân mở, tối đa ba lượt, 1150 rồi bước 100 theo số đo. CB4 Cân bằng ≤20 điểm %, Thử thách ≤15; Cân bằng đứng 65–80 %, đi 80–100 %; Thử thách đứng 80–90 %, đi 95–100 %. NĐ9 theo ký tự. CB9 tick 9–10,5 phút và thật ≤12 phút được báo; không quyết định giữ lượt nếu CB10 đạt. Không đổi mật độ, bot hoặc luật sân khác."] : (report.ticket === 622) ? ["Phiếu 622: tối đa ba lượt, chỉ bảng giảm balanced rồi nhịp đẩy balanced 420–480 tick. CB4 Cân bằng ≤20 điểm %, Thử thách ≤15; Cân bằng đứng 65–80 %, đi 80–100 %; Thử thách ghim 85/100 %. relax/learn theo balanced. Guard trung vị thật ≤+0,5 phút so 614; CB9 tuyệt đối giữ nguyên. Không đổi bot hoặc luật khác."] : (report.ticket === 628) ? ["Phiếu 628: chỉ chạy lại một lượt 370 trận và 200 trận ô; giữ nguyên cấu hình 614b. CB4 Cân bằng ≤20 điểm %, Thử thách ≤15; CB10 Cân bằng đứng 65–80 %, đi 80–100 %; Thử thách đứng 85 %, đi 100 %. CB2/CB4 bắt buộc, NĐ9 theo ký tự; không đổi luật chơi."] : (report.ticket === "614b") ? ["Phiếu 614b: tối đa ba lượt, mỗi lượt chỉ một cần gạt Tĩnh Tâm Hộ Thể Cân bằng; Thử thách giữ giảm 250/450/600 ‰ và nhịp 240 tick. relax/learn dùng balanced, cũng yếu đi. Cân bằng đứng 65–80 %, đi 80–100 %; Thử thách đứng 85 %, đi 100 %; CB4 cả hai ≤15 điểm %. Guard trung vị thật không tăng quá 0,5 phút so 614; CB9 tuyệt đối giữ cổng cũ. CB2/CB4 bắt buộc, NĐ9 theo ký tự; không đổi bot hoặc luật khác."] : (report.ticket === 614) ? ["Phiếu 614: tối đa ba lượt; lượt 1 chỉnh hồi ô 2–4 và slip Quy Chân Phàm, lượt 2–3 chỉ chỉnh beastHpPm. CB10 đứng 65–80 %, đi 80–100 %, CB4 ≤15 điểm % ở cả hai preset; CB9 không tăng trung vị thật quá 0,5 phút so 612. NĐ9 theo ký tự; giữ nguyên bot, Tĩnh Tâm Hộ Thể và các ngưỡng khác."] : (report.ticket === 612) ? ["Phiếu 612: TALISMAN_RULES.stillMind giữ cấu hình gốc §5.3b (giảm 250/450/600 ‰, tích 60 rồi mỗi 90 tick, đẩy mỗi 240 tick); không chỉnh bot hoặc luật khác. CB4 ≤15 điểm % ở cả hai preset và người đi thắng ≥80 % là cổng của phiếu. Chỉ thử cấu hình khác nếu CB4 hoặc người đi trượt; tối đa ba cấu hình tính cả gốc. NĐ9 chấm ký tự, HP chỉ tham khảo."] : (report.ticket === 611) ? ["Phiếu 611: sửa trước khi nộp, chấm theo chuỗi cuối; bot Chuẩn/Trẻ em sửa lỗi theo §5.3a. Hai mô hình ép hạng không sửa lỗi. NĐ9 chấm ký tự; HP chỉ tham khảo."] : (report.ticket === 606) ? ["Phiếu 606: chỉ nối lại thẻ theo mô hình bốn chiêu; giữ các số luật và cần gạt của mốc 600. JSON chi tiết ở scripts/balance/606-gates.json trong game."] : (report.ticket === 600) ? ["Phiếu 600: chỉ cần gạt hồi ô 2–4 800–1200 ‰, bảng nâng ×0,7–1,3, rơi ×0,8–1,2, hồi đội 24–36 s; tối đa ba vòng. Chi tiết từng vòng ở 600-report.md."] : (report.ticket === "583e") ? ["Phiếu 583e: giữ rơi ×1,0, hồi đội 30 s, sức phù ×4 của 583d. Chỉ sửa giờ ấn nhanh = min(12.000 ms, floor(expectedMs × 1,6)); expectedMs đã gồm 1.500 ms nghĩ/mục. NĐ6 chỉ đo, không đổi bot hoặc đích chiêu."] : (report.ticket === "583d") ? ["Phiếu 583d: tối đa bốn vòng, theo thứ tự rơi ×0,7–1,0 → hồi đội 22–30 s → sức phù ×4–6; giữ độ dài đề và luật người chơi."] : (report.ticket === 583 || report.ticket === "583c") ? ["Cấu hình giữ của 583: rơi ×0,7, hồi 18 s, phù tấn công ×4. Phiếu 583c chỉ thêm một điểm rơi ×1,0; áp các sửa thiết kế §5.2, không quét thêm cần gạt."] : talismanSuggestions(report.runs)),
    ...slotFooter(report));
  if(report.profile) lines.push("",`Kiểm chạy lại profiler: ${report.profile.sameHashes?"ĐẠT":"TRƯỢT"}; không phải phép đo render/FPS.`);
  const modern = report.ticket === 600 || report.ticket === "600b" || report.ticket === 606 || report.ticket === 611 || report.ticket === 612 || report.ticket === 614 || report.ticket === "614b" || (report.ticket === 628 || report.ticket === 622 || report.ticket === 641) ? lines.map(line => line.startsWith("- NĐ1 dùng") ? "- NĐ1 dùng trung vị; NĐ5 kiểm mọi seed. CB3/NĐ6 cũ đã bỏ ở mô hình bốn chiêu." : line.startsWith("- Chính sách mô hình") ? "- Chính sách 599: ưu tiên phù mở ô, rồi nâng ô; kích khi đồng hồ tương ứng sẵn sàng, không đợi cụm thú." : line.replace("; NĐ6 cũ chờ phiếu 600 thay thế", "; NĐ7–NĐ10 thay cổng cũ")) : lines;
  if (report.ticket === 614 || report.ticket === "614b" || (report.ticket === 628 || report.ticket === 622 || report.ticket === 641)) return modern.map(line => line.replace("CB2/CB4/Linh Sa giữ số và ngưỡng cũ, chỉ tham khảo.", (report.ticket === 628 || report.ticket === 622 || report.ticket === 641) ? "CB2/CB4 bắt buộc; CB4 phù theo preset (§5), survival-ô giữ ngưỡng cũ; Linh Sa tiếp tục được đo." : "CB2/CB4 bắt buộc, giữ nguyên ngưỡng; Linh Sa tiếp tục được đo.")).join("\n")+"\n";
  if (report.ticket === 612) return modern.map(line => line.replace("CB2/CB4/Linh Sa giữ số và ngưỡng cũ, chỉ tham khảo.", "CB2/Linh Sa giữ số và ngưỡng cũ; CB4 là cổng bắt buộc của 612.")).join("\n")+"\n";
  return modern.join("\n")+"\n";
}
export function talismanSuggestions(runs:readonly SurvivalRun[]):string[] {
  const rows=runs.filter(r=>r.preset==="balanced" && r.bot==="standard" && r.policy==="stand" && (r.seats??1)===1);
  const d=mean(rows.map(r=>r.drops??0)), f=mean(rows.map(r=>r.fires??0));
  const t=mean(rows.map(r=>r.trialMs??0)), real=mean(rows.map(r=>r.realTimeMs??0));
  const frac=real>0?t/real:0, cast25=f>0?t/f*0.25*f:0;
  return [
    `1. **Tỉ lệ rơi trước:** hiện TB ${fixed(d)} phù/trận. Để tới tâm 12 cần hệ số nguồn rơi khoảng ${d?fixed(12/d):"thiếu số"}× nếu chưa chạm túi/hồi. Tăng 25 % nguồn ngẫu nhiên là trần +${fixed(d*0.25)} phù và +${fixed(f*0.25)} cast/trận; nếu thu/kích tương ứng, thêm khoảng ${fixed(cast25/1000)} s thử thách. Nguồn chắc/giới hạn túi làm tác động thực nhỏ hơn; không ngoại suy thành tỷ lệ thắng.`,
    `2. **Hồi đội 30 s sau rơi:** giả định giảm 30→24 s cho trần tần suất +25 % khi luôn có phù; nếu thực sự thêm 25 % thử thách, tỷ lệ thời gian dự kiến ${fixed(frac*100)}→${fixed(real>0?(t*1.25)/(real+t*0.25)*100:0)} %. Đây là độ nhạy tối đa, không phải luật đã chỉnh.`,
    `3. **Độ dài đề cuối:** giả định phần thời gian thử thách giảm 20 %, tỷ lệ thời gian ${fixed(frac*100)}→${fixed(real>0?t*0.8/(real-t*0.2)*100:0)} %, tiết kiệm ${fixed(t*0.2/1000)} s/trận; thời gian đọc/suy nghĩ cố định khiến hiệu quả thật thấp hơn. Hạng/Backlash cần đo lại, không suy tỷ lệ thắng từ mô hình tuyến tính.`,
    "Không có số luật nào được thay đổi trong phiếu 578. Nếu CB10 quá thấp hoặc NĐ4 quá cao, giữ thứ tự cần gạt trên và xem bảng theo loại đề trước khi quyết định.",
  ];
}

/** The legacy branch hashes the same paths and header bytes in exactly the original order. */
export async function gateSignature(tasks:readonly SurvivalOptions[],talisman=false):Promise<string> {
  // Hash all deterministic sources too, so resumed results never mix two implementations.
  const { readdir } = await import("node:fs/promises");
  const sourceFiles: string[] = [];
  const collect = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) await collect(path);
      else if (entry.name.endsWith(".ts")) sourceFiles.push(path);
    }
  };
  for (const dir of ["sim", "local", "content", "typing", "app", "kit/balance", "kit/platform"]) await collect(fileURLToPath(new URL(`../../src/${dir}`, import.meta.url)));
  const hash = createHash("sha256");
  for (const path of [BOT_PATH, fileURLToPath(import.meta.url), ...sourceFiles.sort()]) hash.update(path).update(await readFile(path));
  if(talisman) hash.update(await readFile(new URL("./survival-trial.ts",import.meta.url)))
    .update(await readFile(new URL("./survival-four-slot.ts",import.meta.url))).update(JSON.stringify(tasks.map(key)));
  return hash.update(JSON.stringify(tasks.map(survivalHeader))).digest("hex");
}

/** Full manual comparison, kept beside the talisman report rather than overwriting an older ticket. */
async function verifySlots(jobs:number,jsonPath:string,mdPath:string):Promise<void> {
  const baseline=JSON.parse(await readFile(new URL("../../tests/sim/fixtures/578-baseline-slots.json",import.meta.url),"utf8")) as {complete:boolean;runs:SurvivalRun[]};
  if(!baseline.complete || baseline.runs.length!==200) throw new Error("Mốc ô 578 chưa đủ 200 trận");
  const report=JSON.parse(await readFile(jsonPath,"utf8")) as GateReport;
  const tasks=matrix();
  const signature=await gateSignature(tasks);
  const prior=report.slots;
  report.slots=!process.argv.includes("--fresh") && prior?.signature===signature ? prior
    : {signature,complete:false,elapsedSeconds:0,runs:[],mismatches:[]};
  const slots=report.slots;
  const priorSeconds=slots.elapsedSeconds,start=performance.now();
  const done=new Set(slots.runs.map(key));
  const pending=tasks.filter(o=>!done.has(key(o)));
  let next=0,saves=Promise.resolve();
  const save=():Promise<void>=>{
    slots.elapsedSeconds=priorSeconds+(performance.now()-start)/1000;
    slots.runs.sort((a,b)=>key(a).localeCompare(key(b),"en"));
    const json=JSON.stringify(report,null,2)+"\n",md=markdown(report);
    saves=saves.then(async()=>{await atomicWrite(jsonPath,json);await atomicWrite(mdPath,md);});
    return saves;
  };
  slots.complete=false;await save();
  await Promise.all(Array.from({length:jobs},async()=>{
    while(next<pending.length){
      const options=pending[next++]!,run=await worker(options);
      slots.runs.push(run);
      const expected=baseline.runs.find(r=>key(r)===key(run));
      for(const field of ["seed","checkpoints","outcome","endTick","damage"] as const) {
        if(JSON.stringify(expected?.[field])!==JSON.stringify(run[field])) slots.mismatches.push(`${key(run)}:${field}`);
      }
      await save();
      if(slots.runs.length%20===0) process.stdout.write(`Ô: ${slots.runs.length}/200\n`);
    }
  }));
  slots.complete=slots.runs.length===200 && slots.mismatches.length===0;
  await save();
  process.stdout.write(`Ô: ${report.slots.complete?"ĐẠT":"TRƯỢT"}; ${report.slots.mismatches.length} khác biệt; ${fixed(report.slots.elapsedSeconds)} s\n`);
  if(!report.slots.complete) process.exitCode=1;
}

function worker(options: SurvivalOptions): Promise<SurvivalRun> {
  return new Promise((resolve, reject) => {
    // tsx's loader avoids the CLI's IPC socket, which restricted macOS runners may refuse.
    const child = spawn(process.execPath, ["--import", "tsx", BOT_PATH, JSON.stringify(options)], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = ""; let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code !== 0) return reject(new Error(`exit ${code}: ${stderr}`));
      try { resolve(JSON.parse(stdout) as SurvivalRun); } catch (error) { reject(error); }
    });
  });
}

/** 602: slots only; pair each legacy run with the same fan header inputs. */
export async function fanArenaGates(jobs: number): Promise<void> {
  const started = performance.now();
  const baseline = JSON.parse(await readFile(new URL("../../tests/sim/fixtures/578-baseline-slots.json", import.meta.url), "utf8")) as { runs: SurvivalRun[] };
  const tasks = matrix();
  const old: SurvivalRun[] = [], fan: SurvivalRun[] = [];
  const mismatches: string[] = [];
  const failures: string[] = [];
  const mdPath = fileURLToPath(new URL("../../../../docs/codex-queue/602-gates.md", import.meta.url));
  const work = tasks.flatMap(options => [
    { ...options, measureArena: true },
    { ...options, measureArena: true, arena: "fan" as const },
  ]);
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (next < work.length) {
      const options = work[next++]!;
      try {
        const run = await worker(options);
        if (options.arena) fan.push(run);
        else {
          old.push(run);
          const expected = baseline.runs.find(row => key(row) === key(run));
          for (const field of ["seed", "checkpoints", "outcome", "endTick", "damage"] as const) {
            if (JSON.stringify(expected?.[field]) !== JSON.stringify(run[field])) mismatches.push(`${key(run)}:${field}`);
          }
        }
      } catch (error) { failures.push(`${JSON.stringify(options)}: ${String(error)}`); }
      if ((old.length + fan.length) % 20 === 0) process.stdout.write(`602: sân cũ ${old.length}/200, quạt ${fan.length}/200; ${mismatches.length} khác biệt; ${failures.length} lỗi\n`);
    }
  }));
  const lines = fanGateMarkdown(old, fan, mismatches, failures, jobs, (performance.now() - started) / 1000);
  await atomicWrite(mdPath, lines);
  process.stdout.write(lines);
  if (old.length !== tasks.length || fan.length !== tasks.length || mismatches.length || failures.length) process.exitCode = 1;
}

export function fanGateMarkdown(old: readonly SurvivalRun[], fan: readonly SurvivalRun[], mismatches: readonly string[], failures: readonly string[], jobs: number, elapsed: number): string {
  const oldGates = evaluate(old), fanGates = evaluate(fan);
  const lines = ["# Phiếu 602 — Cổng ô: sân cũ / sân quạt", "",
    `Sân cũ ${old.length}/200; quạt ${fan.length}/200; ${jobs} worker; ${fixed(elapsed)} s.`, "",
    `Đối chiếu mốc 578: **${old.length}/200 trận, ${mismatches.length} khác biệt** trên seed, mọi checkpoint world/local, outcome, endTick và damage. Lỗi worker: ${failures.length}.`, "",
    "| Cổng | Sân cũ | Sân quạt | Ngưỡng giữ nguyên |", "|---|---|---|---|"];
  for (const gate of oldGates.filter(g => /^CB(1 |9 |10 )/.test(g.id))) {
    const other = fanGates.find(g => g.id === gate.id)!;
    lines.push(`| ${gate.id} | ${gate.value} · ${gate.pass ? "PASS" : "FAIL"} | ${other.value} · ${other.pass ? "PASS" : "FAIL"} | ${gate.threshold} |`);
  }
  const metric = (rows: readonly SurvivalRun[]) => {
    const ticks = rows.flatMap(r => r.arenaMetrics?.arrivalTicks ?? []);
    const spawned = rows.reduce((n, r) => n + (r.arenaMetrics?.spawned ?? 0), 0);
    const walls = rows.reduce((n, r) => n + (r.arenaMetrics?.walls ?? 0), 0);
    return { ticks, spawned, walls };
  };
  const a = metric(old), b = metric(fan);
  const arrival = (v: ReturnType<typeof metric>) => `${fixed(median(v.ticks.map(t => t / 60)))} s; ${v.ticks.length}/${v.spawned} tới; ${v.spawned - v.ticks.length} bị hạ/chưa tới`;
  lines.push(`| Tới anh hùng ≤ 2 m · trung vị | ${arrival(a)} | ${arrival(b)} | Chỉ đo, không chỉnh cân bằng |`,
    `| Thú ra từ vách | 0/${a.spawned} (0,00 %) | ${b.walls}/${b.spawned} (${fixed(pct(b.walls, b.spawned))} %) | Trọng số nhóm cung:vách 2:1; lọc minDist ưu tiên |`, "",
    "## Phương pháp", "",
    "- Hai ma trận 200 trận: 20 seed × 2 preset × 5 bot/chính sách di chuyển; chế độ ô và chọn thẻ greedy-damage hiện hành. Không sửa luật, baseline hoặc golden.",
    "- Đo lúc thú thực sự ra, không tính thời gian báo cổng. Tới = lần đầu còn sống cách anh hùng gần nhất ≤ 2 m; thú chết trước khi tới hoặc trận kết thúc được ghi riêng, không giả là thời gian 0. Gộp mọi bot, preset và loài.",
    "- Vách được nhận theo bán kính điểm ra < R − 2 m; cụm cung xa sau kẹp vẫn ở dải ngoài, cụm vách 75 % ở dải trong. Góc cung tính là cung. Sân cũ không có vách được chỉ định.",
    "- FAIL cân bằng là kết quả đo để chủ dự án xem tiếp; phiếu này không nới ngưỡng. Mọi số thiếu đều giữ trạng thái chưa đủ, không coi là đạt.");
  if (mismatches.length || failures.length) lines.push("", "## Sai khác / lỗi", "", ...mismatches.map(s => `- ${s}`), ...failures.map(s => `- ${s}`));
  return lines.join("\n") + "\n";
}

/** 602b: the three arenas share the same 200 slot-mode header inputs. */
export async function openArenaGates(jobs: number, ticket = "602b"): Promise<void> {
  if (!/^602[bc]$/.test(ticket)) throw new Error("Cổng sân mở: --out-ticket=602b hoặc 602c");
  const started = performance.now();
  const baseline = JSON.parse(await readFile(new URL("../../tests/sim/fixtures/578-baseline-slots.json", import.meta.url), "utf8")) as { runs: SurvivalRun[] };
  const old: SurvivalRun[] = [], fan: SurvivalRun[] = [], open: SurvivalRun[] = [];
  const mismatches: string[] = [], failures: string[] = [];
  const work = matrix().flatMap(options => [
    { ...options, measureArena: true },
    { ...options, measureArena: true, arena: "fan" as const },
    { ...options, measureArena: true, arena: "open" as const },
  ]);
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (next < work.length) {
      const options = work[next++]!;
      try {
        const run = await worker(options);
        (options.arena === "open" ? open : options.arena === "fan" ? fan : old).push(run);
        if (!options.arena) {
          const expected = baseline.runs.find(row => key(row) === key(run));
          for (const field of ["seed", "checkpoints", "outcome", "endTick", "damage"] as const) if (JSON.stringify(expected?.[field]) !== JSON.stringify(run[field])) mismatches.push(`${key(run)}:${field}`);
        }
      } catch (error) { failures.push(`${JSON.stringify(options)}: ${String(error)}`); }
      if ((old.length + fan.length + open.length) % 20 === 0) process.stdout.write(`${ticket}: cũ ${old.length}/200, quạt ${fan.length}/200, mở ${open.length}/200; ${mismatches.length} khác biệt; ${failures.length} lỗi\n`);
    }
  }));
  // Compare every measured fan table row, without replacing the 602 report.
  const fanPrior = await readFile(new URL("../../../../docs/codex-queue/602-gates.md", import.meta.url), "utf8");
  const fanRows = fanGateMarkdown(old, fan, [], [], jobs, 0).split("\n").filter(l => /^\| (CB|Tới|Thú)/.test(l));
  const fanMismatches = fanRows.filter(line => !fanPrior.split("\n").includes(line));
  let text = openGateMarkdown(old, fan, open, mismatches, failures, fanMismatches, jobs, (performance.now() - started) / 1000);
  if (ticket === "602c") {
    text = text.replaceAll("602b", "602c");
    const before = await readFile(new URL("../../../../docs/codex-queue/602b-gates.md", import.meta.url), "utf8");
    text += "\n## Sân mở trước → sau (mốc mới 602c)\n\n| Cổng | Trước 602b | Sau 602c |\n|---|---|---|\n";
    for (const gate of evaluate(open).filter(g => g.id.startsWith("CB9") || g.id === "CB10 · Sinh lực đợt 6")) {
      const prior = before.split("\n").find(line => line.startsWith(`| ${gate.id} |`))?.split("|")[4]?.trim();
      if (!prior) throw new Error(`Thiếu mốc trước: ${gate.id}`);
      text += `| ${gate.id} | ${prior} | ${gate.value} · ${gate.pass ? "PASS" : "FAIL"} |\n`;
    }
    text += "\nSân mở là mốc mới; không yêu cầu khớp 602b. Không sửa tốc độ, luật hoặc số cân bằng.\n";
  }
  const evidence = (runs: readonly SurvivalRun[]) => runs.map(({ seed, preset, bot, policy, arena, checkpoints, outcome, endTick, damage, waveHp, arenaMetrics }) => ({ seed, preset, bot, policy, ...(arena ? { arena } : {}), checkpoints, outcome, endTick, damage, waveHp, arenaMetrics }));
  await atomicWrite(fileURLToPath(new URL(`./${ticket}-gates.json`, import.meta.url)), JSON.stringify({ old: evidence(old), fan: evidence(fan), open: evidence(open), mismatches, failures, fanMismatches }, null, 2) + "\n");
  await atomicWrite(fileURLToPath(new URL(`../../../../docs/codex-queue/${ticket}-gates.md`, import.meta.url)), text);
  process.stdout.write(text);
  if (old.length !== 200 || fan.length !== 200 || open.length !== 200 || mismatches.length || failures.length || fanMismatches.length) process.exitCode = 1;
}

export function openGateMarkdown(old: readonly SurvivalRun[], fan: readonly SurvivalRun[], open: readonly SurvivalRun[], mismatches: readonly string[], failures: readonly string[], fanMismatches: readonly string[], jobs: number, elapsed: number): string {
  const sets = [old, fan, open];
  const gates = sets.map(rows => evaluate(rows));
  const lines = ["# Phiếu 602b — Cổng ô: sân cũ / quạt / mở", "",
    `Sân cũ ${old.length}/200; quạt ${fan.length}/200; mở ${open.length}/200; ${jobs} worker; ${fixed(elapsed)} s.`, "",
    `Mốc 578: ${old.length}/200 trận, ${mismatches.length} khác biệt (seed, checkpoint world/local, outcome, endTick, damage). Quạt so từng hàng bảng 602: ${fanMismatches.length} khác biệt. Lỗi worker: ${failures.length}.`, "",
    "| Cổng | Sân cũ | Quạt | Mở | Ngưỡng giữ nguyên |", "|---|---|---|---|---|"];
  for (const gate of gates[0]!.filter(g => /^CB(1 |9 |10 )/.test(g.id))) {
    const values = gates.map(gs => { const g = gs.find(g => g.id === gate.id)!; return `${g.value} · ${g.pass ? "PASS" : "FAIL"}`; });
    lines.push(`| ${gate.id} | ${values.join(" | ")} | ${gate.threshold} |`);
  }
  const metrics = sets.map(rows => ({ spawned: rows.reduce((n,r)=>n+(r.arenaMetrics?.spawned??0),0), ticks: rows.flatMap(r=>r.arenaMetrics?.arrivalTicks??[]) }));
  lines.push(`| Tới anh hùng ≤ 2 m · trung vị | ${metrics.map(m=>`${fixed(median(m.ticks.map(t=>t/60)))} s; ${m.ticks.length}/${m.spawned} tới; ${m.spawned-m.ticks.length} bị hạ/chưa tới`).join(" | ")} | Chỉ đo |`);
  for (const edge of ["top", "left", "right"] as const) {
    const count = open.reduce((n,r)=>n+(r.arenaMetrics?.edges?.[edge]??0),0);
    lines.push(`| Thú từ mép ${edge === "top" ? "trên" : edge === "left" ? "trái" : "phải"} | — | — | ${count}/${metrics[2]!.spawned} (${fixed(pct(count,metrics[2]!.spawned))} %) | Trọng số nhóm 2:1:1; lọc khoảng cách ưu tiên |`);
  }
  lines.push("", "## Phương pháp", "",
    "- Ba ma trận 20 seed × 2 preset × 5 bot/chính sách; ô mặc định, cùng thẻ greedy-damage. Không chỉnh cân bằng.",
    "- Thời gian từ lúc thú thực sự xuất hiện đến lần đầu còn sống cách anh hùng gần nhất ≤ 2 m; không cộng báo cổng. Thú bị hạ/chưa tới không tính thành thời gian 0.",
    "- Mép của từng thú mở nhận bằng điểm bảng gần nhất sau kẹp lệch cụm; góc trên thuộc mép trên. Tổng ba mép bằng tổng thú ra quân. Sân cũ/quạt không có cùng ba nhóm nên ghi —.",
    "- Chứng cứ từng trận: scripts/balance/602b-gates.json; báo cáo 602 giữ nguyên. FAIL cân bằng được giữ để chủ dự án xem, không nới ngưỡng.");
  if (mismatches.length || failures.length || fanMismatches.length) lines.push("", "## Sai khác / lỗi", "", ...[...mismatches,...failures,...fanMismatches].map(s=>`- ${s}`));
  return lines.join("\n") + "\n";
}

export async function main(): Promise<void> {
  const jobs = Number(process.argv.find((a) => a.startsWith("--jobs="))?.split("=")[1] ?? 4);
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 4) throw new Error("--jobs phải từ 1 tới 4");
  const arena = process.argv.find(a => a.startsWith("--arena="))?.split("=")[1];
  if (arena !== undefined && arena !== "fan" && arena !== "open") throw new Error("--arena phải là fan hoặc open");
  if (arena === "open") {
    if (process.argv.includes("--skill-mode=talisman")) throw new Error("602b: cổng arena dùng chế độ ô");
    await openArenaGates(jobs, process.argv.find(a => a.startsWith("--out-ticket="))?.split("=")[1] ?? "602b");
    return;
  }
  if (arena === "fan") {
    if (process.argv.includes("--skill-mode=talisman")) throw new Error("602: cổng arena dùng chế độ ô");
    await fanArenaGates(jobs);
    return;
  }
  const ticketArg=process.argv.find(a=>a.startsWith("--out-ticket="))?.split("=")[1]??String(TICKET);
  if(!/^[1-9][0-9]*[a-z]?$/.test(ticketArg)) throw new Error("--out-ticket phải là mã phiếu, ví dụ 583c");
  const ticket=/^[0-9]+$/.test(ticketArg)?Number(ticketArg):ticketArg;
  const mode=process.argv.find(a=>a.startsWith("--skill-mode="))?.split("=")[1];
  if(mode!==undefined && mode!=="slots" && mode!=="talisman") throw new Error("--skill-mode phải là slots hoặc talisman");
  if (ticket === 641) throw new Error("641: dùng 627b-gates.ts 641-1|641-2|641-3 --out-ticket=641; không đo sân cũ");
  const jsonPath=ticket === 606 ? fileURLToPath(new URL("./606-gates.json", import.meta.url)) : JSON_PATH.replace(`${TICKET}-gates.json`,`${ticket}-gates.json`);
  const mdPath=MD_PATH.replace(`${TICKET}-gates.md`,`${ticket}-gates.md`);
  if(process.argv.includes("--verify-slots")){await verifySlots(jobs,jsonPath,mdPath);return;}
  const fourSlots = (ticket === 600 || ticket === "600b" || ticket === 606 || ticket === 611 || ticket === 612 || ticket === 614 || ticket === "614b" || ticket === 628 || ticket === 622 || ticket === 641) && mode === "talisman";
  const candidates = mode === "talisman" ? [...talismanMatrix(), ...(fourSlots ? trialControlMatrix() : [])] : cardMatrix();
  const tasks = [...new Map(candidates.map(o=>[key(o),o])).values()];
  const signature=await gateSignature(tasks,mode==="talisman");
  let previous: GateReport | undefined;
  try { previous = JSON.parse(await readFile(jsonPath, "utf8")) as GateReport; } catch { /* First run. */ }
  const report: GateReport = !process.argv.includes("--fresh") && previous?.signature === signature ? { ...previous, jobs, failures: [] }
    : { signature, seeds: GATES.seeds, jobs, complete: false, elapsedSeconds: 0, expected: tasks.length, runs: [], failures: [], gates: [], cards: [], profile: null };
  if(ticket!==TICKET) report.ticket=ticket;
  if(mode==="talisman") report.skillMode="talisman";
  const priorSeconds = report.elapsedSeconds;
  const start = performance.now();
  const done = new Set(report.runs.map(key));
  const pending = tasks.filter((t) => !done.has(key(t)));
  // Serialize durable checkpoints; only the parent writes either report.
  let saves = Promise.resolve();
  const save = (): Promise<void> => {
    report.elapsedSeconds = priorSeconds + (performance.now() - start) / 1000;
    report.runs.sort((a, b) => key(a).localeCompare(key(b), "en"));
    report.cards = mode==="talisman" ? [] : (["none", ...CARD_POLICIES] as const).map(policy => cardSummary(report.runs, policy, report.seeds));
    report.gates = mode==="talisman" ? evaluateTalismans(report.runs,report.seeds,fourSlots,ticket===611 || ticket===612 || ticket===614 || ticket==="614b" || ticket===628 || ticket===622 || ticket===641, ticket===614, ticket==="614b", ticket===628, ticket===622, ticket===641) : report.cards.flatMap(s => s.gates.map(g => ({ ...g, id: `${s.policy} · ${g.id}` })));
    const json = JSON.stringify(report, null, 2) + "\n";
    const md = markdown(report);
    saves = saves.then(async () => {
      // A single overwrite per result keeps all completed matches available after a worker crash.
      await atomicWrite(jsonPath, json);
      await atomicWrite(mdPath, md);
    });
    return saves;
  };
  await save();
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (next < pending.length) {
      const task = pending[next++]!;
      try { report.runs.push(await worker(task)); }
      catch (error) { report.failures.push({ options: task, error: String(error) }); }
      await save();
      process.stdout.write(`Đã lưu ${report.runs.length}/${tasks.length}; lỗi ${report.failures.length}\n`);
    }
  }));
  report.complete = report.runs.length === tasks.length && report.failures.length === 0;
  if (report.complete) {
    const densest = [...report.runs].sort((a, b) => b.stats.maxLive - a.stats.maxLive || key(a).localeCompare(key(b), "en"))[0]!;
    const options: SurvivalOptions = { seed: densest.seed, preset: densest.preset, bot: densest.bot, policy: densest.policy, cardPolicy: densest.cards.policy, ...kitOptions(densest.header.loadout.skills ?? densest.header.loadout.slot4), ...(densest.skillMode===undefined?{}:{skillMode:densest.skillMode,botAsHuman:densest.botAsHuman}), ...(densest.seats===undefined?{}:{seats:densest.seats}), ...(densest.trialMode ? {trialMode:densest.trialMode} : {}) };
    const probe = runSurvival({ ...options, profileStep: true });
    const timing = [...probe.timing].sort((a, b) => b.maxLive - a.maxLive || a.wave - b.wave)[0]!;
    report.profile = { options, sameHashes: JSON.stringify(probe.checkpoints) === JSON.stringify(densest.checkpoints), ...timing };
  }
  await save();
  process.stdout.write(markdown(report));
  // Balance FAILs are measured outcomes, not runner failures.
  if (!report.complete || report.profile?.sameHashes !== true) process.exitCode = 1;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
