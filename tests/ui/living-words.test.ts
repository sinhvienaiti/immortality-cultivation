import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { HAND } from "../../src/content/data/word-souls";
import { INFERRED } from "../../src/content/data/word-souls-inferred";
import { isDeckText } from "../../src/typing/fallback";
import { createMotion, pose, solo } from "../../src/ui/living-words";
import { SOULS, soulOf } from "../../src/ui/word-soul";

it("covers the actual deck once, including at least 3,000 explicit choices", () => {
  const lookup = JSON.parse(readFileSync("../../shared/vocabulary/lookup.json", "utf8"));
  const words = Object.keys(lookup.entries).filter(isDeckText);
  const direct = Object.values(HAND).flatMap(g => g.split(" "));
  const all = direct.concat(Object.values(INFERRED).flatMap(g => g.split(" ")));
  expect(words).toHaveLength(12103);
  expect(direct.length).toBeGreaterThanOrEqual(3000);
  expect(all.sort()).toEqual(words.sort());
  expect(words.every(w => SOULS.includes(soulOf(w)))).toBe(true);
  for (const soul of SOULS) expect(HAND[soul].split(" ").every(w => soulOf(w) === soul)).toBe(true);
});

it("distinguishes every pair by normalized direction, rhythm or propagation, ignoring colour and gain", () => {
  const s = createMotion();
  const signatures = SOULS.map(soul => {
    const v = [];
    for (let ms = 1005; ms < 1440; ms += 15) for (let i = 1; i < 8; i++) {
      const { x, y, rotation } = pose(soul, "mountain", i, s, ms, 302);
      v.push(x + .008 / i, y + .007 / i, (rotation - .6 / i) / 120);
    }
    const length = Math.hypot(...v);
    return v.map(f => f / length);
  });
  expect(signatures).toHaveLength(24);
  for (const [i, a] of signatures.entries()) for (const b of signatures.slice(i + 1)) {
    const dot = a.reduce((acc, n, k) => acc + n * b[k]!, 0);
    expect(dot).toBeLessThan(.995);
  }
});

it("shares one solo across five slots, allows 3–5s cycles and cancels within 80ms", () => {
  for (const seed of [0, 3, 98, 991]) {
    const bar = Array.from({ length: 5 }, (_, slot) => createMotion(slot, 0, seed));
    const starts = bar.map(() => [] as number[]);
    let prev = -1;
    for (let t = 0; t < 16000; t++) {
      let active = -1;
      for (const s of bar) if (solo(s, t) > 0) {
        if (active !== -1 || t < 1000) throw Error("overlapping or premature solo");
        active = s.slot;
        if (prev !== active) starts[active]!.push(t);
        if (t - starts[active]!.at(-1)! >= 450) throw Error("long solo");
      }
      prev = active;
    }
    for (const beats of starts) {
      expect(beats.length).toBeGreaterThanOrEqual(2);
      beats.slice(1).forEach((t, i) => {
        expect(t - beats[i]!).toBeGreaterThanOrEqual(3000);
        expect(t - beats[i]!).toBeLessThanOrEqual(5000);
      });
    }
    const s = bar[0]!;
    s.barKey = 1200;
    expect(solo(s, 1230)).toBeGreaterThan(0);
    expect(solo(s, 1280)).toBe(0);
    expect(solo(s, 1350)).toBe(0);
    s.born = 500;
    s.barKey = -Infinity;
    expect(solo(s, 1230)).toBe(0);
  }
});

it("holds the ink, next-letter radius and 60 Hz continuity for 10s in each state", () => {
  let worst = 0, detail = "";
  for (const soul of SOULS) for (const word of ["ice", "mountain"]) {
    for (const seed of [0, 281, 770]) for (const mode of ["idle", "urgent", "other", "otherUrgent", "typed", "wrong", "rapid", "exit", "cancel", "early"]) {
      const s = createMotion(0, 0, seed);
      s.urgent = mode === "urgent" || mode === "otherUrgent" || mode === "rapid";
      s.otherActive = mode === "other" || mode === "otherUrgent";
      if (mode === "cancel") s.barKey = 1200;
      const final = mode === "exit" || mode === "early";
      const press = mode === "early" ? 70 : 1200;
      if (final || mode === "typed" || mode === "wrong" || mode === "rapid") {
        s.typed = final ? word.length : mode === "typed" ? 1 : word.length - 1;
        for (let k = 0; k < s.typed; k++) s.keys[k] = press - (s.typed - 1 - k) * (mode === "early" ? 10 : 95);
        if (mode === "wrong") s.wrongAt = 1470;
      }
      const start = s.typed ? press : 0;
      for (let i = 0; i < word.length; i++) {
        let xx = 0, yy = 0;
        s.clearance[i] = i === 3 ? .012 : .1;
        for (let frame = 0; frame <= 600; frame++) {
          const t = start + frame * 1000 / 60;
          const { x, y, rotation, scale, brightness } = pose(soul, word, i, s, t, seed);
          const radius = Math.hypot(x, y);
          const extra = Math.abs(x) + .6 * Math.max(0, scale - 1) + .66 * Math.abs(rotation) * Math.PI / 180;
          if (!(Math.abs(x) <= .03
            && radius <= (s.typed === i ? .03000001 : .16000001) && (s.typed !== i || Math.abs(rotation) <= .5 && scale === 1) && Math.abs(rotation) <= 6
            && scale >= .94 && scale <= 1.10 && extra <= s.clearance[i]! + 1e-8
            && brightness >= .78 && brightness <= 1.65))
            throw Error([soul, word, mode, seed, i, t, x, y, radius, extra, scale, rotation, brightness].join(" "));
          const delta = Math.hypot(xx - x, yy - y);
          if (frame && delta > worst) {
            worst = delta;
            detail = [soul, mode, word, seed, i, t, xx, yy, x, y].join(" ");
          }
          xx = x; yy = y;
        }
      }
    }
  }
  console.log("Max delta (em)", worst, detail);
  // A dodge can add to a fast soul; LivingWord holds the drawn step to .05 (living-text.test.ts).
  expect(worst, detail).toBeLessThanOrEqual(.035);
});

it("is repeatable with independent buffers and reduces every phase to ink only", () => {
  const s = createMotion(), other = createMotion();
  for (const soul of SOULS) for (const time of [0, 90, 1180, 1340, 1485, 1970, 2300]) {
    for (const a of [s, other]) {
      a.urgent = true;
      a.typed = time >= 1900 ? 5 : time >= 1400 ? 2 : 0;
      for (let k = 0; k < a.typed; k++) a.keys[k] = 1200 + k * 170;
      a.wrongAt = a.typed === 2 ? 1440 : -Infinity;
    }
    for (let i = 0; i < 5; i++) {
      s.reduced = false;
      const value = { ...pose(soul, "flame", i, s, time, 93) };
      pose("fear", "flame", i, s, time + 400, 21);
      expect(pose(soul, "flame", i, s, time, 93)).toEqual(value);
      expect(pose(soul, "flame", i, other, time, 93)).toEqual(value);
      s.reduced = true;
      expect(pose(soul, "flame", i, s, time, 93)).toEqual({
        x: 0, y: 0, scale: 1, rotation: 0, brightness: value.brightness,
      });
    }
  }
});

it("stages a call, dodge, rising streak and quiet neighbours", () => {
  const s = createMotion();
  s.typed = 1;
  s.keys[0] = 900;
  const glyph = (i: number, t: number) => pose("calm", "water", i, s, t, 0);
  expect(glyph(1, 1100).brightness).toBeGreaterThan(glyph(2, 1100).brightness);
  expect(glyph(1, 1100).scale).toBe(1);
  expect(glyph(2, 1100).x).toBeLessThan(0);
  expect(glyph(1, 2220).brightness).toBeGreaterThan(glyph(1, 2100).brightness);
  s.wrongAt = 2300;
  expect(glyph(1, 2350).x).toBeLessThan(0);
  expect(glyph(1, 2490).x).toBeGreaterThan(0);
  s.wrongAt = -Infinity;
  s.typed = 4;
  s.keys.set([1000, 1500, 2000, 2500]);
  const slow = glyph(1, 2710).y;
  s.keys.set([2200, 2300, 2400, 2500]);
  expect(glyph(1, 2710).y).toBeLessThan(slow);
  const a = createMotion(0);
  const active = pose("flame", "fire", 1, a, 1220, 2).brightness;
  a.otherActive = true;
  a.otherAt = 1130;
  expect(pose("flame", "fire", 1, a, 1220, 2).brightness).toBeLessThan(active);
  expect(solo(a, 1220)).toBe(0);
});

it("preserves every preview and the semantic anchors", () => {
  for (const soul of SOULS) expect(HAND[soul].split(" ")[0]).toBe(soul);
  expect(["promise", "doubt", "increase", "balance", "secret"].map(soulOf))
    .toEqual(["love", "fear", "grow", "wind", "hide"]);
  for (const family of ["balance balanced", "fall falling fallen", "sleep sleeping",
    "drop dropping", "worry worried worrying", "kiss kissing", "run running", "climb climbing",
    "jump jumping jumper", "sever severed", "mix mixing mixed", "ski skiing",
    "skate skating", "relax relaxed relaxing", "shape shaped", "argue arguing"]) {
    expect(new Set(family.split(" ").map(soulOf)).size, family).toBe(1);
  }
});

it.each([
  ["personal", "hide"], ["coma", "sleep"], ["bet", "fear"], ["ohm", "strong"],
  ["signage", "light"], ["hoarding", "light"], ["glacier", "cold"], ["berg", "cold"],
  ["blizzard", "cold"], ["quicken", "fast"], ["overtime", "strong"], ["grizzly", "shadow"],
  ["flowery", "wind"], ["argyle", "dance"], ["crucifix", "strong"], ["lipstick", "sharp"],
  ["javelin", "sharp"], ["lance", "sharp"], ["homemade", "calm"], ["falcon", "fly"],
  ["powerful", "strong"], ["penguin", "cold"], ["wedding", "love"], ["marriage", "love"],
  ["wedlock", "love"], ["fiance", "love"], ["kissing", "love"], ["grumpy", "flame"],
  ["sorcery", "shadow"], ["elf", "shadow"], ["volcano", "flame"], ["salmon", "water"],
  ["tuna", "water"], ["dolphin", "water"], ["tango", "dance"], ["flying", "fly"],
  ["stole", "wind"], ["shake", "water"], ["spring", "grow"], ["poker", "spin"],
  ["claimant", "whisper"], ["cologne", "wind"], ["ketchup", "water"], ["temper", "flame"],
  ["blunder", "break"], ["pigment", "light"], ["seawater", "water"], ["minimal", "calm"],
  ["maximize", "grow"], ["cadet", "climb"], ["tremor", "cold"], ["semester", "climb"],
  ["tuition", "heavy"], ["scholar", "climb"], ["seizure", "fear"], ["reef", "heavy"],
  ["retiring", "whisper"], ["withers", "strong"], ["drilled", "climb"], ["doubles", "dance"],
  ["kitty", "grow"], ["ruler", "sharp"], ["hop", "grow"], ["hops", "grow"],
])("resolves the taught sense of %s, including Vietnamese compounds", (word, expected) => {
  expect(soulOf(word)).toBe(expected);
});
