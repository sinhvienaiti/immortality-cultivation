// Canon §18.4/25: 20 standard Balanced seeds + Relax, Challenge and director-off cases.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { runMatrix } from './run';
import type { M0aRun, Scenario } from './m0a-bot';
export const GOLDEN_PATH = fileURLToPath(new URL('../../tests/sim/fixtures/m0a-golden.json', import.meta.url));
export const GOLDEN_CASES: Scenario[] = [
  ...Array.from({ length: 20 }, (_, i): Scenario => ({ seed: i+1, preset: 'balanced', bot: 'standard', pacing: true })),
  { seed: 1, preset: 'relax', bot: 'standard', pacing: true },
  { seed: 1, preset: 'challenge', bot: 'standard', pacing: true },
  { seed: 1, preset: 'balanced', bot: 'standard', pacing: false },
];
export const fixtureOf = (runs: readonly M0aRun[]) => ({ v: 1, cases: runs.map(({ options, header, checkpoints, outcome, endTick }) => ({ options, header, checkpoints, outcome, endTick })) });
export async function verifyOrUpdate(actual: unknown, path: string, update: boolean): Promise<boolean> {
  if (update) {
    await mkdir(dirname(path), { recursive: true });
    const temporary = path + '.tmp';
    await writeFile(temporary, JSON.stringify(actual, null, 2)+'\n');
    await rename(temporary, path);
    return true;
  }
  return isDeepStrictEqual(actual, JSON.parse(await readFile(path, 'utf8')));
}
export async function main(): Promise<void> {
  const jobs = Number(process.argv.find(a=>a.startsWith('--jobs='))?.slice(7) ?? 4);
  const actual = fixtureOf(await runMatrix(GOLDEN_CASES, jobs));
  const update = process.argv.includes('--update');
  const matches = await verifyOrUpdate(actual, GOLDEN_PATH, update);
  console.log(update ? `Đã ghi ${GOLDEN_PATH}` : matches ? 'Golden M0a khớp 23 ca, world/local mỗi 600 tick và cuối.' : 'Golden M0a lệch; chỉ --update sau thay đổi có chủ đích.');
  if (!matches) process.exitCode = 1;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main().catch(error=>{ console.error(error); process.exitCode=1; });
