/** Deterministic pressure checkpoints; run on both revisions, never update expected values implicitly. */
import { writeFileSync } from 'node:fs';
import { createWorld, step } from '../../src/sim/world';
import { spawnBeast } from '../../src/sim/spawn';
import { hashWorldHex } from '../../src/sim/hash';
import { THANH_THACH_AI } from '../../src/content/data/stage-m0a';
import { testHeader } from '../../tests/local/fakes';
import type { SpeciesId } from '../../src/content/types';
const result = [];
for (const seed of [1, 80, 941]) {
  for (const arena of ['open', 'fan'] as const) {
    const header = testHeader({ mode: 'survival', arena, seed });
    const w = createWorld(THANH_THACH_AI, seed, header);
    w.phase = 'wave'; w.phaseEndsAt = 1000000;
    const h = w.heroes![0]!;
    const species: SpeciesId[] = ['thach-thu', 'phong-lang', 'thiet-giap-tru', 'nham-vien', 'hoa-nha'];
    for (let i = 0; i < 200; i++) {
      const b = spawnBeast(w, species[i % species.length]!, 'A', { wave: 0, x: h.x + (i % 20 - 10) * 18000, z: h.z - 60000 - Math.floor(i / 20) * 18000, cluster: Math.floor(i / 10) });
      b.hp = b.hpMax = 100000000;
      b.slows.push({ source: 'barrier', pct: 12, until: 100 + i % 7 });
    }
    const hashes = [];
    for (let tick = 0; tick < 1200; tick++) {
      if (tick % 120 === 0) { h.x += tick % 240 === 0 ? 12000 : -12000; }
      step(w);
      if (tick % 60 === 59) hashes.push(hashWorldHex(w));
    }
    result.push({ seed, arena, hashes });
  }
}
writeFileSync(process.argv[2]!, JSON.stringify(result, null, 2));
