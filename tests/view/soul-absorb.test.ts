import { expect, it } from "vitest";
import { Vector3 } from "three";
import { SOUL_ABSORB_MS as T, soulAbsorbEndMs, soulDrops, soulHit, soulsReceived } from "../../src/view/souls/absorb-times";
import { BIRTH, dropHome, homeward, Way, wayAt, whenAt } from "../../src/view/souls/flight";

const right = new Vector3(1, 0, 0), up = new Vector3(0, .743, -.669);
it("keeps the sound's own clock: the hit by streak, a breath before it, never two on one frame", () => {
  expect([0, 4, 5, 9, 11, 19].map(n => soulHit(n).hit)).toEqual([440, 440, 400, 400, 370, 370]);
  expect(soulHit(3).gap).toBe(35);
  // Milestones keep the full length and the longer silence.
  expect([soulHit(10), soulHit(20)]).toEqual([{ hit: 440, gap: 60 }, { hit: 440, gap: 60 }]);
  // The word before lands 330 ms from now: this one waits its turn.
  expect(soulHit(5, -330).hit).toBe(330 + T.merge);
  expect(soulHit(5, 200).hit).toBe(400);
  expect(soulAbsorbEndMs(soulHit(0))).toBeLessThan(1200);
  for (let letters = 3; letters <= 8; letters++) { const n = soulDrops(letters); expect(n).toBeGreaterThanOrEqual(5); expect(n).toBeLessThanOrEqual(9); }
});
it("moves the counter on the hit, all of a word at once", () => {
  const h = soulHit(0);
  expect([0, 439, 440, 2000].map(ms => soulsReceived(ms, 3, h))).toEqual([0, 0, 3, 3]);
  // A burst that never started holds nothing back.
  expect(soulsReceived(Infinity, 3, h)).toBe(3);
});
it("brings every drop in before the silence, slow first and then faster", () => {
  const word = new Vector3(6, 2, -9), hero = new Vector3(0, 1.15, 0), p = new Vector3();
  for (const streak of [0, 5, 12, 20]) for (const seed of [.1, .6]) {
    const { hit, gap } = soulHit(streak), H = hit / 1000, Q = gap / 1000, ways = [new Way(), new Way()];
    ways.forEach((w, i) => w.lay(word, hero, right, up, i ? -1 : 1, true, true));
    for (let i = 0; i < 9; i++) {
      expect(dropHome(p, ways, 1.2, right, seed, i, 9, H - Q, H, Q)).toBeCloseTo(1, 5);
      expect(p.distanceTo(hero)).toBeLessThan(.12);
      // A third of the time brings it less than a tenth of the way.
      expect(homeward(.07 + (H - Q - .07) / 3, H, Q)).toBeLessThan(.10);
    }
  }
  for (const f of [0, .2, .5, .9, 1]) { const o = { x: 0, y: 0 }; expect(wayAt(ways1.clip, whenAt(f), o)).toBeCloseTo(f, 2); }
});
const ways1 = new Way();
it("flies one decided curve to the word: no corner, no wriggle, at rest before a letter forms", () => {
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();
  // Over its own body, near, middling, far, and from the sky.
  for (const [from, to] of [[[0, .6, 0], [.1, 1.8, .2]], [[0, .6, 0], [2, 1.8, -1]], [[-3, .6, 2], [1, 3, -2]], [[7, .6, 3], [-1, 1.8, -5]], [[2, 7, -5], [0, 1.8, 0]]] as const) for (const side of [-1, 1]) {
    const start = new Vector3(...from), end = new Vector3(...to), way = new Way().lay(start, end, right, up, side, true);
    let sharp = 0, bends = 0, last = 0;
    way.at(a, 0); way.at(b, 1 / 60);
    for (let f = 2; f <= 60; f++) {
      way.at(p, f / 60);
      const u = b.clone().sub(a), v = p.clone().sub(b);
      if (u.length() > .035 && v.length() > .035) {
        sharp = Math.max(sharp, u.angleTo(v) * 57.3);
        const turn = Math.sign(c.crossVectors(u, v).dot(new Vector3().crossVectors(right, up)));
        if (last && turn && turn !== last && f / 60 > BIRTH.leave + .05) bends++;
        last = turn || last;
      }
      a.copy(b); b.copy(p);
    }
    expect(sharp).toBeLessThan(12);
    expect(bends).toBeLessThanOrEqual(1);
    way.at(p, BIRTH.arrive); expect(p.distanceTo(end)).toBeLessThan(.02);
    expect(BIRTH.form).toBeGreaterThan(BIRTH.arrive);
  }
});
