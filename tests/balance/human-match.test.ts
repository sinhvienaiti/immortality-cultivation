import { describe, expect, it } from 'vitest';
import { runM0a, type M0aRun } from '../../scripts/balance/m0a-bot';
import { b9, botScenarios, humanMatch, measureReplay, parseReplay, ReplayError } from '../../scripts/balance/human-match';
import { replayBlobText, replayFileName } from '../../src/ui/results';
import type { Replay } from '../../src/content/types';

const replayOf = (run: M0aRun) => (run as M0aRun & { replay: Replay }).replay;

describe('B9 human match (xa109)', () => {
  const known = runM0a({ seed: 7, preset: 'balanced', bot: 'standard', pacing: true, record: true });
  const play = measureReplay(parseReplay(JSON.stringify(replayOf(known)), 'standard-7.json'), 'standard-7.json');

  // Both B9 checks use the same reference population. humanMatch only reads it.
  const scenarios = botScenarios(play);
  let population: readonly M0aRun[] | undefined;
  async function referenceRuns() {
    if (population) return population;
    const runs: M0aRun[] = [];
    for (const scenario of scenarios) {
      runs.push(runM0a(scenario));
      await new Promise<void>(resolve => setImmediate(resolve));
    }
    return population = runs;
  }

  it('reads a Results export with the original match header', () => {
    const replay = replayOf(known);
    const parsed = parseReplay(replayBlobText(replay), replayFileName(replay));
    expect(parsed.header).toMatchObject({
      gameId: 'immortality-cultivation', rulesHash: replay.header.rulesHash, seed: 7,
    });
  });

  it('replays a bot-made replay on the runLog path and estimates its profile within ±10 %', () => {
    expect(play.hashOk).toBe(true);
    expect(play.values.s).toBe(known.flow.s);
    expect(play.values.q).toBe(known.flow.q);
    expect(Math.abs(play.profile.wpm - 35) / 35).toBeLessThan(0.1);
    expect(Math.abs(play.profile.accuracy - 0.95) / 0.95).toBeLessThan(0.1);
  });

  it('passes B9 against 20 bot seeds with the estimated profile', async () => {
    expect(scenarios).toHaveLength(20);
    const result = b9([humanMatch(play, await referenceRuns())]);
    expect(result.status).toBe('pass');
  });

  it('flags a human whose numbers drift (accuracy collapse) as off', async () => {
    const sloppy = runM0a({ seed: 7, preset: 'balanced', bot: 'standard', pacing: true, record: true, profile: { wpm: 35, accuracy: 0.6, cv: 0.25 } });
    const drifted = measureReplay(replayOf(sloppy), 'accuracy-60.json');
    expect(drifted.profile.accuracy).toBeLessThan(0.7);
    const result = b9([humanMatch(drifted, await referenceRuns())]);
    expect(result.status).toBe('fail');
    expect(result.checks[0]!.threshold).toMatch(/deviation:/);
  });

  it('reports broken files clearly instead of crashing', () => {
    expect(() => parseReplay('{not json', 'bad.json')).toThrow(ReplayError);
    expect(() => parseReplay('{"header":{"gameId":"other"}}', 'x.json')).toThrow(/gameId/);
    const r = replayOf(known);
    expect(() => parseReplay(JSON.stringify({ ...r, body: [...r.body].reverse() }), 'r.json')).toThrow(/tick order/);
    const tampered = { ...r, tail: r.tail.map(t => ({ ...t, world: '00000000' })) };
    expect(() => measureReplay(tampered, 't.json')).toThrow(/desync/);
  });
});
