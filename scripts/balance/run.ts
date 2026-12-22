// Headless M0a bots, canon §18/25: shared D15 bands; balance misses are not execution errors.
// Dragonhold runner informed the bounded worker layout; no cross-game code imports.
import { fork } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BAND_MODES, BANDS, BAND_METRICS, MODE_LABELS, rangeText, scoreBand } from '../../src/kit/balance/bands';
import { summarizeRuns, runGates, formatGates, type HumanMatch } from '../../src/kit/balance/gates';
import { TELEGRAPHS } from '../../src/content/data/telegraphs';
import { TELEGRAPH } from '../../src/content/rules';
import { chargeTicks, answerLetters, T } from '../../src/sim/telegraph';
import { matrix, runM0a, scenarioName, type Scenario, type M0aRun } from './m0a-bot';

export async function runMatrix(tasks: readonly Scenario[], jobs = 4): Promise<M0aRun[]> {
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 4) throw new Error('--jobs phải từ 1 đến 4');
  const rows: M0aRun[] = new Array(tasks.length);
  const children = new Set<ReturnType<typeof fork>>();
  let completed = 0;
  try {
    await Promise.all(Array.from({ length: Math.min(jobs, tasks.length) }, (_, worker) => new Promise<void>((resolve, reject) => {
      const chunk = tasks.flatMap((options, index) => index % jobs === worker ? [{ options, index }] : []);
      const child = fork(fileURLToPath(import.meta.url), ['--worker'], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
      children.add(child);
      let count = 0;
      child.on('message', (message: { index: number; run: M0aRun }) => { rows[message.index] = message.run; count++; completed++; if (completed % 20 === 0) process.stderr.write(`Đã chạy ${completed}/${tasks.length} trận\n`); });
      child.on('error', reject);
      child.on('exit', code => { children.delete(child); code === 0 && count === chunk.length ? resolve() : reject(new Error(`Worker lỗi ${code}; ${count}/${chunk.length}`)); });
      child.send(chunk);
    })));
    return rows;
  } finally { for (const child of children) child.kill(); }
}
/** `human`: B9 matches from `--human=<replay dir>` (xa109); absent, B9 stays missing as before. */
export function report(runs: readonly M0aRun[], human?: readonly HumanMatch[]): string {
  const summaries = [];
  for (const mode of BAND_MODES) {
    const groups = new Map<string, M0aRun[]>();
    for (const run of runs.filter(r => r.options.preset === mode)) {
      const key = scenarioName(run.options) + ':' + run.options.pacing;
      groups.set(key, [...(groups.get(key) ?? []), run]);
    }
    for (const group of groups.values()) summaries.push(summarizeRuns(scenarioName(group[0]!.options), mode, group, group[0]!.options.pacing));
  }
  const charges = Object.values(TELEGRAPHS).filter(def=>def.typedAnswer).flatMap(def => (['relax','balanced','challenge','learn'] as const).flatMap(preset => TELEGRAPH.checkKPm.map(k => chargeTicks(def,preset,k)*1000/60 >= T(preset,answerLetters(def,preset),0))));
  const lines = ['# Baseline M0a · xa92', '', `${runs.length} trận; 20 seed (1–20) mỗi kịch bản; director bật trừ hàng tắt. Cold start, chế độ heart, không phải Survival.`, '',
    '| Chế độ / bot | Seed | Thắng | S | P | I | O | N | Q | Lệch dải |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---|'];
  for (const mode of BAND_MODES) {
    lines.push(`| ${MODE_LABELS[mode]} · dải chung | — | ${BAND_METRICS.map(m => rangeText(m, BANDS[mode][m])).join(' | ')} | — |`);
    for (const row of summaries.filter(s => s.mode === mode)) {
      const scored = scoreBand(row, BANDS[mode]);
      lines.push(`| ${MODE_LABELS[mode]} · ${row.bot}${row.director ? '' : ' · tắt nhịp'} | ${row.runs} | ${BAND_METRICS.map(m => row[m] === null ? 'thiếu' : m === 'n' ? row[m]!.toFixed(2) : (row[m]! / 10).toFixed(1) + ' %').join(' | ')} | ${scored.rows.filter(r => r.verdict !== 'in').map(r => r.metric + ':' + r.verdict).join(', ') || 'ĐẠT'} |`);
    }
  }
  lines.push('', formatGates(runGates({ summaries: summaries.filter(s => !s.bot.endsWith('@mobile')), options: { maxStepsPerWave: 2, ...(human ? { human } : {}) } })), '',
    '## Cổng riêng', '', '| Cổng | Kết quả đo |', '|---|---|');
  const standard = runs.filter(r => r.options.bot === 'standard' && !r.options.mobile && !r.options.tactics && r.options.pacing && r.options.preset === 'balanced');
  const noType = runs.filter(r => r.options.bot === 'no-type');
  const shares = standard.map(r => r.damage.typed / Math.max(1, r.damage.typed+r.damage.other));
  const mean = (ns: number[]) => ns.reduce((a,b)=>a+b,0)/Math.max(1,ns.length);
  const win = (rs: readonly M0aRun[]) => rs.filter(r=>r.outcome==='won').length / Math.max(1,rs.length)*100;
  const mobile = runs.filter(r=>r.options.mobile && r.options.preset==='balanced');
  lines.push(`| CB1 | ${noType.filter(r=>r.outcome==='lost' && (r.options.preset==='relax' || r.endWave<=3)).length}/${noType.length} thua đúng hạn |`,
    `| CB2 | Phần gõ TB ${(mean(shares)*100).toFixed(2)} %, nhỏ nhất ${(Math.min(...shares)*100).toFixed(2)} %; đích ≥55 %, từng seed ≥50 % |`,
    `| CB3 | Ô 1 tối đa ${(Math.max(...runs.filter(r=>r.options.preset==='balanced' && ['novice','steady','standard','skilled','sloppy','fast'].includes(r.options.bot)).map(r=>r.damage.slot1/Math.max(1,r.damage.typed)))*100).toFixed(2)} % phần gõ; trần 45 % |`,
    `| CB4 | Chênh thắng đứng/cơ động ${Math.abs(win(standard)-win(mobile)).toFixed(1)} điểm %; trần 10 |`,
    `| CB5 | ${charges.filter(Boolean).length}/${charges.length} tổ hợp đòn/preset/k đủ T; đòn không gõ: tests/sim/telegraph-floor.test.ts |`,
    `| CB6 | ${runs.reduce((n,r)=>n+r.castMismatchTicks,0)} tick lệch số action/từ hoàn tất; ${runs.reduce((n,r)=>n+r.duplicateActions,0)} action trùng; Esc/repeat: tests/typing/words-sim.test.ts |`,
    `| CB9 | Chuẩn: ${(mean(standard.map(r=>r.endTick))/3600).toFixed(2)} phút; đích 9–10,5 |`,
    `| HC1 | ${runs.reduce((n,r)=>n+r.learning.unsafe,0)} lần từ không có bản ghi ở ô gấp/sai đợt; ${runs.reduce((n,r)=>n+r.learning.assumed,0)} lần từ nền |`,
    `| HC2 | ${runs.filter(r=>r.learning.maxLive>(r.options.preset==='relax'?5:8)).length} trận vượt trần; ${runs.reduce((n,r)=>n+r.learning.tier2Ticks,0)} tick có đầu bậc 2 |`,
    `| HC3 | Trẻ em Thư giãn thắng ${win(runs.filter(r=>r.options.bot==='child'&&r.options.preset==='relax')).toFixed(1)} %; đích ≥85 % |`,
    `| HC7 | ${runs.reduce((n,r)=>n+r.learning.drafts,0)} nháp; ${runs.reduce((n,r)=>n+r.learning.problems.length,0)} lỗi luật; không có sender/queue |`,
    `| HC8 | ${runs.filter(r=>r.learning.repeats).length}/${runs.length} đạt nhắc lại từ mới (≥45 s, trước đợt 4) |`, '',
    `Timeout: ${runs.filter(r=>r.outcome==='quit').length}. Timeout là kết quả chưa kết thúc, không phải thắng. Không tự điều chỉnh cân bằng.`,
    (human ? `B9 từ ${human.length} replay người chơi (--human)` : 'B9 để mở') + '; CB6 bot bổ sung test giao dịch từ/Esc/repeat, không chứng nhận pause giao diện. B8 chỉ gồm các phép kiểm nháp đã liệt kê, không thay kiểm giao diện hoặc người thật.');
  return lines.join('\n')+'\n';
}
export async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const jobs = Number(args.find(a=>a.startsWith('--jobs='))?.slice(7) ?? 4);
  const humanDir = args.find(a=>a.startsWith('--human='))?.slice(8);
  const rows = await runMatrix(matrix(), jobs);
  const json = args.find(a=>a.startsWith('--json='))?.slice(7);
  if (json) await writeFile(json, JSON.stringify(rows, null, 2)+'\n');
  if (!humanDir) { process.stdout.write(report(rows)); return; }
  const { runHuman } = await import('./human-match');
  const human = await runHuman([humanDir], { jobs });
  process.stdout.write(report(rows, human.matches) + '\n' + human.text);
}
if (process.argv.includes('--worker')) {
  process.once('message', async (tasks: { options: Scenario; index: number }[]) => {
    try {
      for (const task of tasks) await new Promise<void>((resolve,reject) => process.send!({ index: task.index, run: runM0a(task.options) }, error => error ? reject(error) : resolve()));
      process.disconnect();
    } catch (error) { console.error(error); process.exit(1); }
  });
} else if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error=>{ console.error(error); process.exitCode=1; });
}
