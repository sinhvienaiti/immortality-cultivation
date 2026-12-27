import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { cultivationStatus, promote } from "../../src/app/cultivation-progress";
import { freshProgress, settle, type MatchSummary } from "../../src/app/progress";
import { RANKS } from "../../src/content/data/cultivation-ranks";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { botParams } from "../../src/kit/balance/typist";
import { RngStream } from "../../src/kit/platform/rng";
import { attempt } from "./xg03-typist";

const [out, jobs] = process.argv.slice(2);
if (!out || jobs !== "--jobs=2") throw Error("Expected output directory and --jobs=2");
interface Row { seed: number; waves: number; outcome: string; boss: boolean; missed: string[] }
const sample = 2400;
const table = ["# xg03 · Ba trận mỗi ngày", "", "Ngày hoàn tất kỳ, trung vị [P10–P90]. Hậu kỳ tính sau khi vượt kiếp.", "",
  "| Kỳ | 25 | 35 | 70 |", "|---|---:|---:|---:|"];
const rates = ["", "| Từ/phút | Thắng Sinh tồn | Qua ngay lần đầu | Không gõ |", "|---:|---:|---:|---:|"];
const days = RANKS.map(r => "| " + r.name + " · " + r.period + " |");
const firstByRealm: string[] = [];
for (const bot of ["novice", "standard", "fast"] as const) {
  const rows: Row[] = [1, 2].flatMap((n): Row[] => JSON.parse(readFileSync(out + "/" + bot + "-" + n + ".json", "utf8")) as Row[])
    .sort((a,b) => a.seed - b.seed);
  assert.equal(rows.length, 24);
  assert(rows.every(r => r.missed.length));
  const times = RANKS.map(() => [] as number[]);
  const passes = Array<number>(7).fill(0);
  let idle = 0;
  for (let i = 0; i < sample; i++) {
    const rng = new RngStream(100000 + i);
    let save = freshProgress(), count = 0;
    for (let match = 1; match <= 180 && count < RANKS.length; match++) {
      const row = rows[rng.int(0, rows.length - 1)]!;
      const result: MatchSummary = { id: "run-" + match, mode: "survival", stage: THANH_THACH_AI.id,
        preset: "balanced", outcome: row.outcome === "timeout" ? "retreat" : row.outcome === "victory" ? "victory" : "defeat", ticks: 0,
        waves: row.waves, kills: 0, words: 0, stars: 0, skills: [], thuHach: 0, endedMs: match };
      save = settle(save, { ...result, effort: { reviews: 0, boss: row.boss, skills: {}, paths: {} } });
      if (cultivationStatus(save).ready) {
        const first = attempt(bot, row.missed, rng.next());
        passes[save.realm]! += Number(first);
        if (save.realm === 0) idle += Number(attempt("no-type", row.missed, rng.next(), botParams(bot).wpm));
        let tries = 1;
        while (!first && !attempt(bot, row.missed, rng.next())) assert(++tries < 100);
        save = promote(save, save.realm)!;
      }
      while (count < cultivationStatus(save).earned.length) times[count++]!.push(Math.ceil(match / 3));
    }
    assert.equal(count, 21);
  }
  for (const [index, values] of times.entries()) {
    values.sort((a,b) => a - b);
    const q = (n: number) => values[Math.ceil(n * sample) - 1]!;
    days[index] += " " + q(0.5) + " [" + q(0.1) + "–" + q(0.9) + "] |";
  }
  firstByRealm.push("| " + botParams(bot).wpm + " | " + passes.map(n => (100 * n / sample).toFixed(2) + "%").join(" | ") + " |");
  const passed = passes[0]!;
  const pct = (100 * passed / sample).toFixed(2);
  rates.push("| " + botParams(bot).wpm + " | " + rows.filter(r => r.outcome === "victory").length +
    "/24 | " + passed + "/" + sample + " (" + pct + "%) | " + idle + "/" + sample + " |");
  assert.equal(idle, 0);
  if (passes.some(n => n < sample * 0.6 || n > sample * 0.8)) process.exitCode = 1;
}
const report = [...table, ...days, ...rates, "",
  "| Lần đầu | K0 | K1 | K2 | K3 | K4 | K5 | K6 |", "|---|---:|---:|---:|---:|---:|---:|---:|", ...firstByRealm, "",
  "Mỗi tốc độ dùng 24 trận Sinh tồn Cân bằng, sân mở, di chuyển, bộ mặc định, hạt 1–24. Hai lượt 25 từ/phút (hạt 11 và 22) hết 13 phút sau 5 đợt, mô hình coi là rút lui và giữ phần đã làm. Lấy mẫu có hoàn lại cho 2.400 hồ sơ, hạt 100000–102399. Không học thêm. Chơi lại cùng ải, mỗi ngày 3 trận. Thử kiếp ngay, được thử lại cùng ngày ngoài ba trận. Mỗi lần dùng các từ đã gõ sai trong trận vừa xong, bot HumanTypist mức learning. Cột lần đầu đo lần đầu ở K0. Số liệu mô phỏng, chưa đo người thật.", ""].join("\n");
writeFileSync(out + "/ket-qua.md", report);
console.log(report);
