import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { matrix, runM0a } from '../../scripts/balance/m0a-bot';
import { GOLDEN_CASES, verifyOrUpdate } from '../../scripts/balance/golden';
import { report, runMatrix } from '../../scripts/balance/run';

describe('M0a measurement tools', () => {
  it('covers all nine bots, three bands and 20 seeds, plus movement/tactics/director controls', () => {
    const cases = matrix();
    expect(cases).toHaveLength(780);
    expect(new Set(cases.map(c=>JSON.stringify(c))).size).toBe(780);
    for (const preset of ['relax','balanced','challenge']) {
      expect(cases.filter(c=>c.preset===preset && c.bot==='no-type')).toHaveLength(20);
      expect(cases.filter(c=>c.preset===preset && c.mobile)).toHaveLength(20);
    }
    expect(GOLDEN_CASES).toHaveLength(23);
    expect(GOLDEN_CASES.filter(c=>c.preset==='balanced'&&c.pacing)).toHaveLength(20);
    expect(GOLDEN_CASES.filter(c=>!c.pacing)).toHaveLength(1);
  });
  it('uses real cold-start words and stable world/local checkpoints, including a non-periodic final tick', () => {
    const options = { seed: 1, preset: 'balanced', bot: 'standard', pacing: true } as const;
    const first = runM0a(options, 1201), second = runM0a(options, 1201);
    expect(first).toEqual(second);
    expect(first.header.mode).not.toBe('survival');
    expect(first.header.deck.some(w=>w.assumed)).toBe(true);
    expect(first.learning.maxLive).toBeGreaterThan(0);
    expect(first.learning.tier2Ticks).toBe(0);
    expect(first.castMismatchTicks).toBe(0);
    expect(first.duplicateActions).toBe(0);
    expect(first.checkpoints.map(c=>c.tick)).toEqual([600,1200,1201]);
    expect(first.checkpoints.every(c=>/^[a-f0-9]{8}$/.test(c.world)&&/^[a-f0-9]{8}$/.test(c.local))).toBe(true);
    expect(first.outcome).toBe('quit');
    expect(report([first])).toContain('Timeout: 1');
    expect(report([first])).toContain('92%');
  });
  it('finishes Relax seed 1 after the boss retreats beyond the starting cast range', () => {
    const run = runM0a({ seed: 1, preset: 'relax', bot: 'steady', pacing: true });
    expect(run.outcome).toBe('won');
    expect(run.endTick).toBeLessThan(216000);
    expect(run.endState.phase).toBe('victory');
    expect(run.endState.beastsLive).toBe(0);
    expect(run.damage.typed).toBeGreaterThan(30336); // The frozen baseline stopped dealing damage here.
    expect(run.castMismatchTicks).toBe(0);
  });
  it('also reaches surviving ranged beasts after the boss dies (Relax seed 8)', () => {
    const run = runM0a({ seed: 8, preset: 'relax', bot: 'steady', pacing: true });
    expect(run.outcome).not.toBe('quit');
    expect(run.endTick).toBeLessThan(216000);
  });
  it('closes the gap to Sword Command when the four picks give no reach against the boss', () => {
    const run = runM0a({
      seed: 223036, preset: 'balanced', bot: 'standard', pacing: true, iceRain: 'lotus',
      skills: ['thien-thach', 'doc-long', 'frost-lance', 'kiem-tho'],
    }, 72000);
    expect(run.endState.phase).toBe('victory');
    expect(run.endState.beastsLive).toBe(0);
  });
  it('reaches the last point of swarm HP with Flying Sword after the boss falls', () => {
    const run = runM0a({
      seed: 223372, preset: 'balanced', bot: 'standard', pacing: true, iceRain: 'lotus',
      skills: ['thien-thach', 'doc-long', 'lac-kiem-tran', 'nguyet-nhan-man-nguyet'],
    }, 72000);
    expect(run.endState.phase).toBe('victory');
    expect(run.endState.beastsLive).toBe(0);
  });
  it('verifies without overwriting; detects either local or world drift', async () => {
    const folder = await mkdtemp(join(tmpdir(),'xa92-'));
    try {
      const path = join(folder,'golden.json');
      const original = { checkpoints: [{ tick:600, world:'12345678', local:'87654321' }] };
      await verifyOrUpdate(original,path,true);
      const bytes = await readFile(path,'utf8');
      expect(await verifyOrUpdate(original,path,false)).toBe(true);
      for (const field of ['local','world']) {
        expect(await verifyOrUpdate({ checkpoints: [{ ...original.checkpoints[0], [field]:'deadbeef' }] },path,false)).toBe(false);
      }
      expect(await readFile(path,'utf8')).toBe(bytes);
    } finally { await rm(folder,{recursive:true,force:true}); }
  });
  it('rejects invalid parallelism rather than silently running no jobs', async () => {
    for (const n of [0,5,NaN,1.5]) await expect(runMatrix([],n)).rejects.toThrow('--jobs');
  });
});
