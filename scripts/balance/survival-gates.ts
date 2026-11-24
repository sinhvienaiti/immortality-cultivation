/** S10 matrix. Persist each completed worker before starting its replacement. */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import type { Slot4Choice } from "../../src/content/types";
import { GATES, SURVIVAL } from "../../src/content/rules";
import { runSurvival, survivalHeader, type SurvivalOptions, type SurvivalRun } from "./survival-bot";

const TICKET = 561;
const CRESCENT: Slot4Choice = "nguyet-nhan-lien-hoan";
const JSON_PATH = fileURLToPath(new URL(`../../../../docs/codex-queue/${TICKET}-gates.json`, import.meta.url));
const MD_PATH = fileURLToPath(new URL(`../../../../docs/codex-queue/${TICKET}-gates.md`, import.meta.url));
const BOT_PATH = fileURLToPath(new URL("./survival-bot.ts", import.meta.url));
export interface GateLine { id: string; value: string; threshold: string; pass: boolean }
interface Failure { options: SurvivalOptions; error: string }
interface GateReport {
  signature: string; seeds: number; jobs: number; complete: boolean; elapsedSeconds: number;
  before560?: GateLine[];
  balance560?: BalanceSummary;
  beforeCrescent560?: { note: string; complete: boolean; elapsedSeconds: number; runs: SurvivalRun[]; gates: GateLine[]; balance: BalanceSummary };
  tuningRounds?: { round: number; damagePm: number; elapsedSeconds: number; balance: BalanceSummary; comparison: GateLine[]; defaultUnchanged: boolean }[];
  crescentGates?: GateLine[];
  comparison?: GateLine[];
  defaultUnchanged?: boolean;
  round?: number;
  crescentDamagePm?: number;
  expected: number; runs: SurvivalRun[]; failures: Failure[]; gates: GateLine[];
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
const choice = (o: SurvivalOptions | SurvivalRun): Slot4Choice | undefined => "header" in o ? o.header.loadout.slot4 : o.slot4;
const key = (o: SurvivalOptions | SurvivalRun): string => [choice(o) ?? "lac-kiem-tran", o.preset, o.bot, o.policy, o.seed].join(":");
export function matrix(seeds: number = GATES.seeds, slot4?: Slot4Choice): SurvivalOptions[] {
  const variants = [
    { bot: "no-type", policy: "no-type" }, { bot: "standard", policy: "stand" }, { bot: "standard", policy: "mobile" },
    { bot: "child", policy: "stand" }, { bot: "fast", policy: "stand" },
  ] as const;
  return (["balanced", "challenge"] as const).flatMap((preset) => variants.flatMap((v) => Array.from({ length: seeds }, (_, i) => ({ ...v, preset, seed: i + 1, ...(slot4 === undefined ? {} : { slot4 }) }))));
}

export function evaluate(runs: readonly SurvivalRun[], seeds: number = GATES.seeds, slot4?: Slot4Choice): GateLine[] {
  runs = runs.filter(r => (choice(r) ?? "lac-kiem-tran") === (slot4 ?? "lac-kiem-tran"));
  const lines: GateLine[] = [];
  for (const preset of ["balanced", "challenge"] as const) {
    const label = preset === "balanced" ? "Cân bằng" : "Thử thách";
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
      { id: `CB4 · ${label}`, value: `${fixed(Math.abs(win - mobileWin))} điểm % (đứng ${fixed(win)} %, đi ${fixed(mobileWin)} %)`, threshold: `≤ ${SURVIVAL.gates.cb4WinGapMaxPct} điểm % (SURVIVAL.gates)`, pass: full && mobile.length === seeds && Math.abs(win - mobileWin) <= SURVIVAL.gates.cb4WinGapMaxPct },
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
export function balanceSummary(runs: readonly SurvivalRun[], slot4?: Slot4Choice): BalanceSummary {
  const rows = runs.filter(r => r.preset === "balanced" && r.bot === "standard" && r.policy === "stand" && (choice(r) ?? "lac-kiem-tran") === (slot4 ?? "lac-kiem-tran"));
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

export function markdown(report: GateReport): string {
  const cell = (s: string): string => s.replaceAll("|", "\\|");
  const verdict = (g?: GateLine): string => g ? g.pass ? "PASS" : "FAIL" : "chưa có";
  const lines = [`# Phiếu ${TICKET} — Cổng survival hai lựa chọn ô 4`, "",
    `Đã lưu ${report.runs.length}/${report.expected} trận; lỗi worker ${report.failures.length}; ${report.jobs} worker; ${fixed(report.elapsedSeconds)} s. ${report.complete ? "Ma trận hoàn tất." : "Chưa đủ số; không coi là đạt."}`,
    `Vòng ${report.round ?? 1}/4; hệ số Nguyệt Nhận ${report.crescentDamagePm ?? SURVIVAL.skillDamagePm.crescent}‰ cho lưỡi thường, lưỡi nặng và hai trần.`, "",
    "## Cân bằng · Chuẩn đứng yên", "", "| Chỉ số | 560 · Lạc Kiếm Trận | 561 · Lạc Kiếm Trận | 560 · Nguyệt Nhận (đo lại) | 561 · Nguyệt Nhận |", "|---|---|---|---|---|"];
  const lac = balanceSummary(report.runs), crescent = balanceSummary(report.runs, CRESCENT), before = report.balance560, beforeMoon = report.beforeCrescent560?.balance;
  const row = (label: string, get: (s: BalanceSummary) => string) => lines.push(`| ${label} | ${before ? get(before) : "chưa có"} | ${get(lac)} | ${beforeMoon ? get(beforeMoon) : "chưa đo ở 560"} | ${get(crescent)} |`);
  row("Trận", s => String(s.matches));
  row("Thắng · CB10 60–80 %", s => fixed(s.winPct) + " %");
  row("Sát thương gõ TB/trận", s => fixed(s.typedMean));
  for (let slot = 1; slot <= 5; slot += 1) row(`Ô ${slot} · HP TB/trận`, s => fixed(s.slotMeans[slot]!));
  row("Ô 1 / gõ · CB3 ≤ 45 %", s => fixed(s.slot1Pct) + " %");
  row("Trung vị phút", s => fixed(s.medianMinutes));
  lines.push("", report.beforeCrescent560 ? `560 Nguyệt Nhận đo lại: ${report.beforeCrescent560.runs.length} trận, ${fixed(report.beforeCrescent560.elapsedSeconds)} s. ${report.beforeCrescent560.note}` : "560 không đo lựa chọn Nguyệt Nhận; chưa có số đo lại.", "", "## Đối chiếu 560 / 561", "", "| Cổng | Ngưỡng | 560 · Lạc Kiếm Trận | 561 · Lạc Kiếm Trận | 560 · Nguyệt Nhận (đo lại) | 561 · Nguyệt Nhận | Kết quả 560 Lạc / 561 Lạc / 560 Nguyệt / 561 Nguyệt |", "|---|---|---|---|---|---|---|");
  for (const gate of report.gates) {
    const old = report.before560?.find(g => g.id === gate.id);
    const moon = report.crescentGates?.find(g => g.id === gate.id);
    const oldMoon = report.beforeCrescent560?.gates.find(g => g.id === gate.id);
    lines.push(`| ${gate.id} | ${cell(gate.threshold)} | ${cell(old?.value ?? "chưa có")} | ${cell(gate.value)} | ${cell(oldMoon?.value ?? "chưa có")} | ${cell(moon?.value ?? "chưa có")} | ${verdict(old)} / ${verdict(gate)} / ${verdict(oldMoon)} / ${verdict(moon)} |`);
  }
  lines.push("", "## Điều kiện phiếu 561", "", "| Cổng | Giá trị | Ngưỡng | Kết quả |", "|---|---|---|---|");
  for (const gate of report.comparison ?? []) lines.push(`| ${gate.id} | ${cell(gate.value)} | ${cell(gate.threshold)} | ${verdict(gate)} |`);
  lines.push(`| 561 · Mặc định giữ nguyên | ${report.defaultUnchanged === undefined ? "chưa đủ số" : String(report.defaultUnchanged)} | mọi trận, checkpoint, sát thương, kết quả khớp 560; chỉ rulesHash survival thay đổi | ${report.defaultUnchanged ? "PASS" : "FAIL"} |`, "", "## Theo bot và chính sách", "", "| Ô 4 | Preset | Bot | Chính sách | Trận | Thắng | Phút TB |", "|---|---|---|---|---|---|---|");
  for (const slot4 of [undefined, CRESCENT]) for (const v of matrix(1, slot4)) {
    const rows = report.runs.filter(r => r.preset === v.preset && r.bot === v.bot && r.policy === v.policy && choice(r) === slot4);
    lines.push(`| ${slot4 ?? "lac-kiem-tran"} | ${v.preset} | ${v.bot} | ${v.policy} | ${rows.length} | ${fixed(pct(rows.filter(r => r.outcome === "victory").length, rows.length))} % | ${fixed(mean(rows.map(r => r.endTick / 3600)))} |`);
  }
  if (report.tuningRounds?.length) {
    lines.push("", "## Các vòng chỉnh", "", "| Vòng | Hệ số | Ô 4 TB/trận | Ô 1 / gõ | Thắng | Trung vị phút | Điều kiện 561 |", "|---|---|---|---|---|---|---|");
    for (const r of report.tuningRounds) lines.push(`| ${r.round} | ${r.damagePm}‰ | ${fixed(r.balance.slotMeans[4]!)} | ${fixed(r.balance.slot1Pct)} % | ${fixed(r.balance.winPct)} % | ${fixed(r.balance.medianMinutes)} | ${r.comparison.every(g => g.pass) && r.defaultUnchanged ? "PASS" : "FAIL"} |`);
  }
  const p = report.profile;
  lines.push("", "## Khung sim Node", "", p ? `${key(p.options)}, đợt ${p.wave}; đỉnh ${p.maxLive} thú; ${p.samples} tick. step TB ${p.meanMs.toFixed(6)} ms, p95 ${p.p95Ms.toFixed(6)} ms. Hash chạy lại ${p.sameHashes ? "PASS" : "FAIL"}.` : "Chưa đo.", "", "## Cách đọc", "",
    "- Mỗi lựa chọn chạy đủ ma trận 200 trận: hai preset, năm hồ sơ/chính sách, 20 seed. Cùng deck, tay gõ và chính sách; chỉ loadout ô 4 khác nhau.",
    "- CB2/CB3 gộp sát thương thực. Bảng sát thương là HP trung bình mỗi trận Chuẩn đứng yên Cân bằng; các ô không bao gồm Ấn/Tẩy, hai nguồn này vẫn nằm trong tổng gõ.",
    "- CB9 xét mọi seed; CB10 đợt chưa hoàn thành tính HP = 0. CB10 không xấu hơn được đo bằng khoảng cách tới dải 60–80 %, không coi tỷ lệ thắng cao hơn là tốt hơn.",
    "- Bảng SURVIVAL mới đổi rulesHash survival; phép đối chiếu 560 chỉ bỏ qua trường metadata này và timing profiler. Không bỏ qua world/local hash hay số trận.",
    "- Ma trận hoàn tất không có nghĩa mọi cổng cân bằng PASS. Cổng FAIL giữ nguyên ngưỡng và được ghi đầy đủ.", ...report.failures.map(f => `- Lỗi ${key(f.options)}: ${f.error.replaceAll("\n", " ")}`), "");
  return lines.join("\n");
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

export async function main(): Promise<void> {
  const jobs = Number(process.argv.find((a) => a.startsWith("--jobs="))?.split("=")[1] ?? 4);
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 4) throw new Error("--jobs phải từ 1 tới 4");
  const round = Number(process.argv.find(a => a.startsWith("--round="))?.split("=")[1] ?? 1);
  if (!Number.isInteger(round) || round < 1 || round > 4) throw new Error("--round phải từ 1 tới 4");
  const tasks = [...matrix(), ...matrix(GATES.seeds, CRESCENT)];
  const signature = createHash("sha256").update(await readFile(BOT_PATH)).update(await readFile(fileURLToPath(import.meta.url))).update(await readFile(new URL("../../src/sim/crescent-barrage.ts", import.meta.url))).update(await readFile(new URL("../../src/sim/skills.ts", import.meta.url))).update(JSON.stringify([survivalHeader(tasks[0]!), survivalHeader(tasks.at(-1)!)])).digest("hex");
  let previous: GateReport | undefined;
  try { previous = JSON.parse(await readFile(JSON_PATH, "utf8")) as GateReport; } catch { /* First run. */ }
  const report: GateReport = !process.argv.includes("--fresh") && previous?.signature === signature ? { ...previous, jobs, failures: [] } : { signature, seeds: GATES.seeds, jobs, complete: false, elapsedSeconds: 0, expected: tasks.length, runs: [], failures: [], gates: [], profile: null };
  const baselinePath = fileURLToPath(new URL("../../../../docs/codex-queue/560-gates.json", import.meta.url));
  const baseline = JSON.parse(await readFile(baselinePath, "utf8")) as GateReport;
  report.beforeCrescent560 = previous?.beforeCrescent560;
  report.tuningRounds = previous?.tuningRounds ?? [];
  report.before560 = baseline.gates;
  report.balance560 = balanceSummary(baseline.runs);
  report.round = round;
  report.crescentDamagePm = SURVIVAL.skillDamagePm.crescent;
  const priorSeconds = report.elapsedSeconds;
  const start = performance.now();
  const done = new Set(report.runs.map(key));
  const pending = tasks.filter((t) => !done.has(key(t)));
  // Serialize durable checkpoints; only the parent writes either report.
  let saves = Promise.resolve();
  const save = (): Promise<void> => {
    report.elapsedSeconds = priorSeconds + (performance.now() - start) / 1000;
    report.runs.sort((a, b) => key(a).localeCompare(key(b), "en"));
    report.gates = evaluate(report.runs);
    report.crescentGates = evaluate(report.runs, GATES.seeds, CRESCENT);
    report.comparison = compareChoices(report.runs);
    const defaults = report.runs.filter(r => choice(r) === undefined);
    const comparable = (r: SurvivalRun) => ({ ...r, header: { ...r.header, rulesHash: "metadata" }, timing: [] });
    report.defaultUnchanged = defaults.length === baseline.runs.length && defaults.every(r => {
      const old = baseline.runs.find(b => key(b) === key(r));
      return old !== undefined && isDeepStrictEqual(comparable(r), comparable(old));
    });
    if (report.complete) {
      report.tuningRounds = [...(report.tuningRounds ?? []).filter(r => r.round !== round), { round, damagePm: SURVIVAL.skillDamagePm.crescent, elapsedSeconds: report.elapsedSeconds, balance: balanceSummary(report.runs, CRESCENT), comparison: report.comparison, defaultUnchanged: report.defaultUnchanged }].sort((a, b) => a.round - b.round);
    }
    const json = JSON.stringify(report, null, 2) + "\n";
    const md = markdown(report);
    saves = saves.then(async () => {
      // A single overwrite per result keeps all completed matches available after a worker crash.
      await writeFile(JSON_PATH, json);
      await writeFile(MD_PATH, md);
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
    const options: SurvivalOptions = { seed: densest.seed, preset: densest.preset, bot: densest.bot, policy: densest.policy, ...(choice(densest) === undefined ? {} : { slot4: choice(densest) }) };
    const probe = runSurvival({ ...options, profileStep: true });
    const timing = [...probe.timing].sort((a, b) => b.maxLive - a.maxLive || a.wave - b.wave)[0]!;
    report.profile = { options, sameHashes: JSON.stringify(probe.checkpoints) === JSON.stringify(densest.checkpoints), ...timing };
  }
  await save();
  process.stdout.write(markdown(report));
  // Balance FAILs are measured outcomes, not runner failures.
  if (!report.complete || report.profile?.sameHashes !== true || report.defaultUnchanged !== true) process.exitCode = 1;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
