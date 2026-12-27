// Source: games/.wt-ic-chu-song/src/ui/living-words.ts (xu40; adapted in xu59: no hand-off, louder rest, 0.16 em cap,
// a picked neighbour settles the performer in 80 ms instead of one frame).
import type { Soul } from "../content/data/word-souls";

export interface LetterPose {
  x: number; y: number; // em, positive down
  rotation: number; // degrees
  scale: number;
  brightness: number; // multiplier on the original ink
}

export interface WordMotion {
  born: number;
  slot: number; // 0..4, stable across replacements
  barStart: number;
  barSeed: number;
  barKey: number; // latest press anywhere on this bar
  otherActive: boolean;
  otherAt: number; // when otherActive last flipped
  urgent: boolean;
  reduced: boolean;
  typed: number;
  wrongAt: number; // clear on correct/back
  keys: Float64Array; // absolute presentation times, untyped = -Infinity
  /** Distance from ink to the nearer edge of its fixed cell, measured once in em. */
  clearance: Float64Array;
  /** Output storage only. Never sampled as input. */
  output: LetterPose[];
}

export function createMotion(slot = 0, born = 0, barSeed = 0): WordMotion {
  return {
    born, slot, barSeed, barStart: born, barKey: -Infinity, otherActive: false, otherAt: -Infinity,
    urgent: false, reduced: false, typed: 0, wrongAt: -Infinity,
    keys: new Float64Array(8).fill(-Infinity),
    clearance: new Float64Array(8).fill(.10),
    output: Array.from({ length: 8 }, () => ({
      x: 0, y: 0, rotation: 0, scale: 1, brightness: 1,
    })),
  };
}

const tau = Math.PI * 2;
const unit = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { const u = unit(x); return u * u * (3 - 2 * u); };
const pulse = (age: number, duration: number) =>
  age <= 0 || age >= duration ? 0 : Math.sin(Math.PI * age / duration);
const limit = (x: number, bound: number) => Math.max(-bound, Math.min(bound, x));

/** How much of each soul's motion a waiting word shows between its turns: enough to read the soul, at least 2 px at 28 px. */
const REST: Readonly<Record<Soul, number>> = {
  flame: 1.5, wind: 1.4, heavy: .8, whisper: 2.3, sharp: 1.9, water: .75, grow: 1, fall: .85,
  fast: 1.6, sleep: .9, love: 1.3, fear: 1.6, proud: 1.6, dance: .75, climb: 1.1, break: 2.65,
  light: 1.3, shadow: 1.1, cold: 1.6, fly: 1.15, spin: .9, hide: .9, strong: 1, calm: 1.2,
};

/** 1 while no other word is being typed, 0 while one is; 80 ms each way, so a pick never snaps a performing word. */
const free = (s: Readonly<WordMotion>, t: number): number => {
  const p = unit((t - s.otherAt) / 80);
  return s.otherActive ? 1 - p : p;
};

/** Five fixed offsets on one presentation clock. Never restart a cancelled beat. */
export function solo(s: Readonly<WordMotion>, t: number): number {
  const period = 3000 + ((Math.imul(s.barSeed, 2654435761) >>> 0) % 2001);
  const elapsed = t - s.barStart - 1000 - period * s.slot / 5;
  if (elapsed < 0) return 0;
  const age = elapsed % period;
  const start = t - age;
  if (age >= 440 || start + .001 < s.born + 1000 || (start < s.barKey + 1000 && s.barKey < start)) return 0;
  const since = t - s.barKey;
  return Math.min(pulse(age, 440), s.barKey >= start ? unit(1 - since / 80) : 1) * free(s, t);
}

/** Read only the event snapshot, write the caller's glyph buffer. Copy scalar values if retaining a frame. */
export function pose(soul: Soul, word: string, i: number, s: Readonly<WordMotion>, tMs: number, seed: number): Readonly<LetterPose> {
  const out = s.output[i]!;
  const t = tMs - s.born;
  const n = word.length, u = i / (n - 1), side = 2 * u - 1;
  const parity = i % 2 ? 1 : -1;
  const p = s.typed / n;
  const next = i === s.typed;
  const last = s.keys[s.typed - 1] ?? -Infinity;
  const since = tMs - last;
  const complete = s.typed === n;
  const quiet = .18 + .82 * free(s, tMs);
  const show = s.typed === 0 ? solo(s, tMs) : 0;
  const phase = tau * ((seed >>> 0) % 997) / 997;
  const a = t * .001;
  const entry = s.typed ? 0 : pulse(t - u * 84, 196);
  const accent = pulse(since, 210);
  const finish = complete ? pulse(since, 260) : 0;
  // Keep the downbeat on the last correct letter. Stagger entry and release across the word.
  const intensity = quiet * (REST[soul] + .5 * show + .42 * entry + .64 * p + .16 * finish);
  let x = 0, y = 0, turn = 0, size = 0, shine = 0;
  let beat: number;
  switch (soul) {
    case "flame":
      beat = Math.sin(13 * a + phase + i * 2.1);
      y = -.065 - .028 * beat - .035 * p; x = .011 * Math.sin(20 * a + i);
      turn = 3 * beat; size = .024 * (1 + beat); shine = .12 + .09 * beat + .18 * p;
      break;
    case "wind":
      beat = Math.sin(5 * a + phase - u * 2.2);
      turn = 5 * beat; x = .026 * beat; y = -.035 * beat * u;
      break;
    case "heavy":
      beat = Math.sin(5.5 * a + phase);
      y = .059 + .066 * beat - .03 * Math.cos(11 * a + 2 * phase);
      size = -.04 * beat; turn = side * beat * 1.7;
      break;
    case "whisper":
      beat = Math.sin(2.7 * a + phase + u * 3);
      y = .017 * beat; size = .014 * beat; shine = .1 * beat;
      break;
    case "sharp":
      beat = Math.max(0, Math.cos(8 * a + phase - u * 4));
      turn = -4 * beat; x = .018 * beat; y = -.04 * beat; shine = .36 * beat * beat;
      break;
    case "water":
      beat = 6.8 * a + phase - i * 1.32;
      y = .088 * Math.sin(beat); turn = 3 * Math.cos(beat); shine = -.95 * y;
      break;
    case "grow":
      beat = .5 + .5 * Math.sin(5 * a + phase - u * 4);
      y = -.104 * beat - .049 * p; size = .052 * beat + .035 * p; shine = .1 * beat;
      break;
    case "fall":
      beat = .5 + .5 * Math.sin(4 * a + phase + 2 * u);
      y = .148 * beat * beat; turn = side * 4 * beat; size = -.03 * beat;
      break;
    case "fast":
      beat = .55 + .45 * Math.sin(10 * a + phase + u);
      x = .029 * beat; turn = 5.6 * beat; y = -.052 * beat;
      break;
    case "sleep":
      beat = Math.sin(3.4 * a + phase - u * .6);
      y = .055 + .047 * beat; turn = 4 * beat; shine = -.08 * beat;
      break;
    case "love": {
      const cycle = (a * 1.23 + phase / tau) % 1;
      beat = pulse(cycle, .26) + .65 * pulse(cycle - .28, .23);
      y = -.048 * beat; size = .083 * beat; shine = .23 * beat;
      break;
    }
    case "fear":
      beat = .6 + .4 * Math.sin(9 * a + phase);
      x = -.027 * side * beat; y = .06 * Math.abs(side) * beat; size = -.055 * beat;
      turn = -side * 4 * beat;
      break;
    case "proud":
      beat = .72 + .28 * Math.sin(3 * a + phase);
      y = -(1 - side * side) * beat * .135; turn = side * 2.8; size = .051 * beat;
      break;
    case "dance":
      beat = Math.sin(8.7 * a + phase);
      y = parity * .078 * beat; turn = parity * 4 * Math.cos(8.7 * a + phase);
      size = -.38 * y;
      break;
    case "climb":
      beat = Math.sin(6 * a + phase - i * 1.6);
      y = -.112 * u - .037 * beat; x = .013 * beat; turn = -2 * beat;
      break;
    case "break":
      beat = .48 + .52 * Math.sin(12 * a + phase + parity);
      x = side * (.016 * beat + .014 * p); turn = parity * (2.5 * beat + 3.3 * p);
      y = parity * (.041 * beat + .045 * p + .018 * finish); shine = .08 * beat + .22 * finish;
      break;
    case "light":
      beat = Math.cos(5.7 * a + phase - Math.abs(side) * 3.6);
      y = -.035 * (1 + beat); shine = .17 * (1 + beat); size = .036 * beat;
      break;
    case "shadow":
      beat = Math.sin(4.1 * a + phase + u * 3);
      y = .04 * (1 + beat); x = -.02 * beat; shine = -.12 * (1 + beat);
      break;
    case "cold":
      beat = Math.sin(25 * a + phase + i * 1.9);
      x = .02 * beat; y = parity * .024 * beat; turn = 2.3 * beat; size = -.024;
      break;
    case "fly":
      beat = Math.cos(6.3 * a + phase);
      y = -.048 - .068 * beat * Math.abs(side); turn = -5 * beat * side;
      break;
    case "spin":
      beat = 9 * a + phase + u * tau;
      x = .023 * Math.cos(beat); y = .061 * Math.sin(beat); turn = 5 * Math.sin(beat);
      break;
    case "hide":
      beat = Math.cos(5.2 * a + phase + i);
      y = .062 - .06 * beat; x = .018 * beat; size = -.026 * (1 - beat); shine = .13 * beat;
      break;
    case "strong":
      beat = Math.cos(6 * a + phase);
      y = -.056 * beat; size = .05 + .03 * beat; x = .016 * side;
      break;
    case "calm":
      beat = Math.sin(2.2 * a + phase);
      y = -.032 * beat; size = .018 * beat; shine = .055 * beat;
      break;
  }

  // A short run of close, consecutive strokes raises the whole line, then cools.
  let streak = 0;
  for (let j = s.typed - 1; j > 0 && j >= s.typed - 4; j--) {
    const gap = s.keys[j]! - s.keys[j - 1]!;
    if (gap >= 240) break;
    streak += .25 * unit((240 - gap) / 120);
  }
  const heat = streak * (1 - ease(since / 670));
  const pause = tMs - Math.max(last, s.wrongAt, s.born);
  const call = next && (s.typed > 0 || s.wrongAt > -Infinity) && !s.otherActive && pause > 1200 ? pulse((pause - 1200) % 1150, 255) : 0;
  const breath = s.urgent && !complete ? .5 + .5 * Math.sin(a * 16 + phase) : 0;
  const miss = next ? pulse(tMs - s.wrongAt, 105) - .53 * pulse(tMs - s.wrongAt - 105, 85) : 0;
  const attention = next ? quiet : 0;
  const follow = i > s.typed ? quiet / (i - s.typed) : 0;
  const amount = intensity * (next ? .32 : 1);
  x = x * amount + .012 * attention - .008 * follow - .04 * miss;
  y = y * amount - .021 * attention - .007 * follow - .017 * call
    - .014 * breath - .016 * heat - .011 * accent - .031 * entry;
  turn = turn * amount + 1.6 * attention + .6 * follow - 2.4 * miss;
  size = size * amount + .047 * attention + .011 * follow + .02 * breath + .015 * call;
  out.brightness = Math.max(.78, Math.min(1.65,
    .88 + .12 * free(s, tMs) + shine * intensity + .23 * attention + .03 * follow
    + .15 * call + .17 * breath + .09 * heat + .09 * entry + .13 * p + .13 * accent
    + .09 * Math.abs(miss) + .16 * finish));

  // Ink rotates about its centre. Bound the extra half-width using |sin r| <= |r|
  // (half-width <= .6em, half-height <= .6em including the stroke). Reserve room
  // for the anchor shift first. No neighbour needs to read another glyph's pose.
  const gap = Math.max(0, s.clearance[i]!);
  x = limit(x, Math.min(gap, .03));
  size = Math.min(Math.max(-.06, Math.min(.10, size)), (gap - Math.abs(x)) / .6);
  const room = gap - Math.abs(x) - .6 * Math.max(0, size);
  turn = limit(turn, Math.max(0, Math.min(6, room * 180 / (.66 * Math.PI))));
  const radius = next ? .03 : .16;
  x = limit(x, radius);
  y = limit(y, Math.sqrt(radius * radius - x * x));
  if (next) { turn = limit(turn, .5); size = 0; }
  out.x = s.reduced ? 0 : x;
  out.y = s.reduced ? 0 : y;
  out.rotation = s.reduced ? 0 : turn;
  out.scale = s.reduced ? 1 : 1 + size;
  return out;
}
