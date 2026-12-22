// xa109: gate B9 "Matches human play" from play-test replays (BALANCE.md §7 B9, §9 step 6).
// Each replay is played back on runLog's path for S, P, I, O, N, Q; the typing profile (E, a, CV) is
// estimated from its key records; bots with that profile run the same stage, mode and pacing on ≥ 20 seeds.
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Replay, ReplayEntry, ReplayHeader, LocalInput, SimCommand } from '../../src/content/types';
import { STAGES, THANH_THACH_AI } from '../../src/content/data/stage-m0a';
import { matchMode } from '../../src/content/rules';
import { BAND_MODES, METRIC_LABELS, type BandMode } from '../../src/kit/balance/bands';
import { gate, pct, type GateResult, type HumanMatch } from '../../src/kit/balance/gates';
import { median } from '../../src/kit/balance/math';
import { createLocal, drainLocalCommands, drainLocalEvents, stepLocal } from '../../src/local/index';
import { hashLocal, hashWorld, hex32 } from '../../src/sim/hash';
import { isClosingTick } from '../../src/sim/realm';
import { createWorld, runLog, step } from '../../src/sim/world';

import type { M0aRun, Scenario } from './m0a-bot';

export const MATCH_METRICS = ['s', 'p', 'i', 'o', 'n', 'q'] as const;
export type Metric = (typeof MATCH_METRICS)[number];
export type Values = { [M in Metric]: number | null };
export type Profile = { readonly wpm: number; readonly accuracy: number; readonly cv: number; readonly keys: number; readonly words: number };
export type HumanPlay = { readonly file: string; readonly header: ReplayHeader; readonly outcome: 'won' | 'lost' | 'quit'; readonly endTick: number; readonly values: Values; readonly profile: Profile; readonly hashOk: boolean | null };

/** Clear error for a file that is not a replay this tool can measure. */
export class ReplayError extends Error {}

export function parseReplay(text: string, file = 'replay'): Replay {
  let data: unknown;
  try { data = JSON.parse(text); } catch (error) { throw new ReplayError(`${file}: not JSON (${(error as Error).message})`); }
  const r = data as Partial<Replay> | null;
  if (!r || typeof r !== 'object') throw new ReplayError(`${file}: not a replay object`);
  const h = r.header as Partial<ReplayHeader> | undefined;
  if (!h || typeof h !== 'object') throw new ReplayError(`${file}: missing header`);
  if (h.gameId !== 'immortality-cultivation') throw new ReplayError(`${file}: gameId ${String(h.gameId)} is not immortality-cultivation`);
  if (typeof h.seed !== 'number' || typeof h.stageId !== 'string' || !Array.isArray(h.seats) || !Array.isArray(h.deck)) throw new ReplayError(`${file}: header lacks seed, stageId, seats or deck`);
  if (!STAGES[h.stageId]) throw new ReplayError(`${file}: unknown stage ${h.stageId}`);
  if (!BAND_MODES.includes(h.preset as BandMode)) throw new ReplayError(`${file}: preset ${String(h.preset)} has no band (relax, balanced, challenge only)`);
  if (matchMode(h as ReplayHeader) !== 'heart' || h.stageId !== THANH_THACH_AI.id) throw new ReplayError(`${file}: bots only play heart mode on ${THANH_THACH_AI.id}; got ${matchMode(h as ReplayHeader)} on ${h.stageId}`);
  if (!Array.isArray(r.body) || r.body.some(e => !e || typeof e.tick !== 'number' || !('command' in e || 'local' in e))) throw new ReplayError(`${file}: body is not a list of {tick, command|local}`);
  for (let i = 1; i < r.body.length; i++) if (r.body[i]!.tick < r.body[i - 1]!.tick) throw new ReplayError(`${file}: body is not in tick order at entry ${i}`);
  if (!Array.isArray(r.tail)) throw new ReplayError(`${file}: missing tail`);
  return r as Replay;
}

const CORRECT = new Set(['lock', 'advance', 'done']);
const WRONG = new Set(['wrong', 'stray']);

/**
 * Same loop as runLog (sim/world.ts), watching the key events for the profile.
 * E: 12 / mean seconds between two keys of a word where the earlier key was right (the bot's per-key time has mean 1).
 * a: right keys / all letter keys. CV: spread of each word's mean key gap, less the ±15 % jitter between keys.
 */
export function estimateProfile(header: ReplayHeader, body: readonly ReplayEntry[], untilTick: number): Profile {
  const stage = STAGES[header.stageId]!;
  const world = createWorld(stage, header.seed, header);
  const local = createLocal(header.seats[0]!.seat, world.stage, world.gPm, matchMode(header));
  const seat = header.seats[0]!.seat;
  const commands: SimCommand[] = [];
  const inputs: LocalInput[] = [];
  let next = 0, right = 0, wrong = 0;
  const last = new Map<number, { tick: number; ok: boolean }>();
  const gaps = new Map<string, number[]>();
  let lockSerial = 0;
  const serial = new Map<number, number>();
  while (world.tick < untilTick) {
    commands.length = 0; inputs.length = 0;
    while (next < body.length && body[next]!.tick <= world.tick) {
      const entry = body[next++]!;
      if ('command' in entry) commands.push(entry.command); else inputs.push(entry.local);
    }
    const closing = isClosingTick(world, commands);
    if (world.talismans?.realm && !closing) break;
    stepLocal(local, world, inputs, closing);
    drainLocalCommands(local);
    drainLocalEvents(local);
    const tick = world.tick;
    step(world, commands);
    for (const e of world.events.drain()) {
      if (e.type === 'word-released') { last.delete(e.word); serial.delete(e.word); continue; }
      if (e.type !== 'word-progress' || e.seat !== seat) continue;
      if (!CORRECT.has(e.result) && !WRONG.has(e.result)) { if (e.result === 'back') last.delete(e.word); continue; }
      const ok = CORRECT.has(e.result);
      if (ok) right++; else wrong++;
      if (e.result === 'lock' || !serial.has(e.word)) serial.set(e.word, ++lockSerial);
      const prev = last.get(e.word);
      if (prev && prev.ok && tick > prev.tick) {
        const key = `${e.word}:${serial.get(e.word)}`;
        gaps.set(key, [...(gaps.get(key) ?? []), (tick - prev.tick) / 60]);
      }
      last.set(e.word, { tick, ok });
      if (e.result === 'done') { last.delete(e.word); serial.delete(e.word); }
    }
  }
  const all = [...gaps.values()].flat();
  const meanGap = all.reduce((a, b) => a + b, 0) / Math.max(1, all.length);
  const perWord = [...gaps.values()].filter(g => g.length >= 3).map(g => g.reduce((a, b) => a + b, 0) / g.length);
  const m = perWord.reduce((a, b) => a + b, 0) / Math.max(1, perWord.length);
  const variance = perWord.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, perWord.length - 1) / Math.max(1e-9, m * m);
  const meanCount = [...gaps.values()].filter(g => g.length >= 3).reduce((a, g) => a + 1 / g.length, 0) / Math.max(1, perWord.length);
  const cv = Math.sqrt(Math.max(0, variance - (0.3 ** 2 / 12) * meanCount));
  return { wpm: all.length ? 12 / meanGap : 0, accuracy: right + wrong ? right / (right + wrong) : 1, cv, keys: right + wrong, words: gaps.size };
}

/** The six B9 numbers of one run (‰; N a count). */
export const valuesOf = (flow: M0aRun['flow']): Values => ({ s: flow.s, p: flow.p, i: flow.i, o: flow.o, n: flow.n, q: flow.q });

export function measureReplay(replay: Replay, file = 'replay'): HumanPlay {
  const until = Math.max(replay.tail.at(-1)?.tick ?? 0, replay.body.at(-1)?.tick ?? 0);
  if (until <= 0) throw new ReplayError(`${file}: empty replay (no ticks)`);
  const { world, local } = runLog(replay.header, replay.body, until);
  const outcome = world.phase === 'victory' ? 'won' : world.phase === 'defeat' ? 'lost' : 'quit';
  const end = replay.tail.find(t => t.tick === world.tick);
  const hashOk = end ? end.world === hex32(hashWorld(world)) && end.local === hex32(hashLocal(local)) : null;
  if (hashOk === false) throw new ReplayError(`${file}: replay desyncs at tick ${world.tick} (hash differs from its tail)`);
  return { file, header: replay.header, outcome, endTick: world.tick, values: valuesOf(world.director.kit.meter.summary(outcome)), profile: estimateProfile(replay.header, replay.body, until), hashOk };
}

/** Bot scenarios with the human's profile on the same stage, mode and pacing. */
export function botScenarios(play: HumanPlay, seeds = 20): Scenario[] {
  const profile = { wpm: Math.round(play.profile.wpm * 10) / 10, accuracy: Math.round(play.profile.accuracy * 1000) / 1000, cv: Math.round(play.profile.cv * 1000) / 1000 };
  return Array.from({ length: seeds }, (_, i) => ({ seed: i + 1, preset: play.header.preset as BandMode, bot: 'standard', pacing: play.header.pacing, profile }));
}

export function botMedian(runs: readonly M0aRun[]): Values {
  const out = {} as Values;
  for (const m of MATCH_METRICS) out[m] = median(runs.map(r => valuesOf(r.flow)[m]).filter((v): v is number => v !== null));
  return out;
}

export function humanMatch(play: HumanPlay, runs: readonly M0aRun[]): HumanMatch {
  return { label: `${play.file} · ${play.header.preset}`, human: play.values, bot: botMedian(runs) };
}

export function b9(matches: readonly HumanMatch[], tolerance = 0.15): GateResult {
  return gate('B9', { summaries: [], options: { human: matches, humanTolerance: tolerance } });
}

export function matchTable(play: HumanPlay, match: HumanMatch, runs: number, tolerance = 0.15): string {
  const fmt = (m: Metric, v: number | null | undefined) => v === null || v === undefined ? '—' : m === 'n' ? v.toFixed(2) : pct(Math.round(v));
  const lines = [`### ${match.label}`, '', `Profile from keys: E ${play.profile.wpm.toFixed(1)}, a ${(play.profile.accuracy * 100).toFixed(1)} %, CV ${play.profile.cv.toFixed(2)} (${play.profile.keys} keys, ${play.profile.words} words); human ${play.outcome} at tick ${play.endTick}; bots: ${runs} seeds, median.`, '',
    '| Metric | Human | Bot | Deviation | Allowed | Result |', '|---|---:|---:|---:|---:|---|'];
  for (const m of MATCH_METRICS) {
    const h = match.human[m], b = match.bot[m];
    if (h === null || h === undefined || b === null || b === undefined) { lines.push(`| ${METRIC_LABELS[m]} | ${fmt(m, h)} | ${fmt(m, b)} | — | — | skipped |`); continue; }
    const allowed = tolerance * Math.max(Math.abs(h), m === 'n' ? 1 : 200);
    lines.push(`| ${METRIC_LABELS[m]} | ${fmt(m, h)} | ${fmt(m, b)} | ${fmt(m, Math.abs(b - h))} | ${fmt(m, allowed)} | ${Math.abs(b - h) <= allowed ? 'Đạt' : 'Lệch'} |`);
  }
  return lines.join('\n');
}

export async function replayFiles(path: string): Promise<string[]> {
  if ((await stat(path)).isDirectory()) return (await readdir(path)).filter(f => f.endsWith('.json')).sort().map(f => join(path, f));
  return [path];
}

export type HumanReport = { readonly matches: HumanMatch[]; readonly text: string; readonly json: unknown };

/** Measures every replay; files that fail are reported, never thrown. */
export async function runHuman(paths: readonly string[], options: { seeds?: number; jobs?: number; tolerance?: number } = {}): Promise<HumanReport> {
  const { runMatrix } = await import('./run');
  const files = (await Promise.all(paths.map(replayFiles))).flat();
  const matches: HumanMatch[] = [], parts: string[] = ['## B9 · human match', ''], rows: unknown[] = [], errors: { file: string; error: string }[] = [];
  for (const file of files) {
    try {
      const play = measureReplay(parseReplay(await readFile(file, 'utf8'), file), file);
      const runs = await runMatrix(botScenarios(play, options.seeds ?? 20), options.jobs ?? 4);
      const match = humanMatch(play, runs);
      matches.push(match);
      parts.push(matchTable(play, match, runs.length, options.tolerance), '');
      rows.push({ file, profile: play.profile, outcome: play.outcome, endTick: play.endTick, hashOk: play.hashOk, human: match.human, bot: match.bot, seeds: runs.length });
    } catch (error) {
      if (!(error instanceof ReplayError) && !(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code === undefined) throw error;
      errors.push({ file, error: (error as Error).message });
      parts.push(`- Error: ${(error as Error).message}`, '');
    }
  }
  const result = b9(matches, options.tolerance);
  parts.push(`B9: ${result.status === 'pass' ? 'PASS' : result.status === 'fail' ? 'FAIL' : 'MISSING DATA'}${result.missing.length ? ' (missing: ' + result.missing.join(', ') + ')' : ''}`);
  return { matches, text: parts.join('\n') + '\n', json: { tolerance: options.tolerance ?? 0.15, gate: result, replays: rows, errors } };
}

export async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const paths = args.filter(a => !a.startsWith('--'));
  if (paths.length === 0) { console.error('Usage: tsx scripts/balance/human-match.ts <replay.json|dir>... [--seeds=20] [--jobs=4] [--json=out.json]'); process.exitCode = 2; return; }
  const seeds = Number(args.find(a => a.startsWith('--seeds='))?.slice(8) ?? 20);
  if (!Number.isInteger(seeds) || seeds < 20) throw new Error('--seeds must be ≥ 20');
  const out = await runHuman(paths, { seeds, jobs: Number(args.find(a => a.startsWith('--jobs='))?.slice(7) ?? 4) });
  const json = args.find(a => a.startsWith('--json='))?.slice(7);
  if (json) await writeFile(json, JSON.stringify(out.json, null, 2) + '\n');
  process.stdout.write(out.text);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main().catch(error => { console.error(error); process.exitCode = 1; });
