import { BEASTS } from "../../content/data/beasts";
import { ECHO as E } from "../../content/data/echo-forge";
import type { LivingHeader } from "../../content/data/living";
import type { BeastId } from "../../content/types";
import { begin, end, letter, miss, session, shuffle, type Session } from "./common";

type Foe = { id: BeastId; hp: number };
type EchoEvent =
  | { type: "speak"; word: string }
  | { type: "gloss"; vi: string }
  | { type: "heat"; prefix: string }
  | { type: "temper"; word: string; early: boolean; edge: number }
  | { type: "forge"; edge: number; foes: Foe[] }
  | { type: "slash"; skill: typeof E.skill; survivors: Foe[]; gate: number };

export interface Echo extends Session<EchoEvent> {
  wpm: number;
  pace: (typeof E.pace)[keyof typeof E.pace];
  bag: number[];
  word: string;
  start: number;
  shown: number;
  attempted: boolean;
  finished: boolean;
  edge: number;
  early: number;
  blades: number;
  gate: number;
}

export function createEcho(header: LivingHeader): Echo {
  const base = session<EchoEvent>(header, "echo-forge");
  if (header.activity.id !== "echo-forge") throw Error("wrong activity");
  const pace = E.pace[header.activity.band];
  const s: Echo = { ...base, pace, wpm:header.activity.band, bag: [], word: "", start: 0, shown: 0,
    attempted: false, finished: false, edge: 0, early: 0, blades: 0, gate: header.activity.voice ? pace.gate : pace.silentGate };
  prompt(s);
  return s;
}

const spokenOnly = new Set<string>(E.spokenOnly);
function prompt(s: Echo): void {
  if (!s.bag.length) s.bag = shuffle(s.rng.words, E.words.flatMap(([word], i) => s.header.activity.voice || !spokenOnly.has(word) ? [i] : []));
  const [word, vi] = E.words[s.bag.pop()!]!;
  s.word = word;
  s.typed = "";
  s.start = s.tick;
  s.shown = 0;
  s.attempted = s.finished = false;
  s.events.push(s.header.activity.voice ? { type: "speak", word } : { type: "gloss", vi });
}

function slash(s: Echo): void {
  const wave = E.waves[s.rng.spawn.int(0, E.waves.length - 1)]!;
  const foes = wave.map(id => ({ id, hp: E.baseHp + Math.floor(BEASTS[id].w100 / E.weightPerHp) }));
  s.events.push({ type: "forge", edge: s.edge, foes });
  s.blades++;
  const survivors: Foe[] = [];
  for (const foe of foes) {
    const hit = Math.min(foe.hp, s.edge);
    s.edge -= hit;
    if (hit < foe.hp) {
      survivors.push({ id: foe.id, hp: foe.hp - hit });
      s.gate = Math.max(0, s.gate - (foe.hp - hit));
    }
  }
  s.edge = 0;
  s.events.push({ type: "slash", skill: E.skill, survivors, gate: s.gate });
  if (!s.gate || s.blades === s.pace.waves) end(s, s.gate > 0);
}

function strike(s: Echo, key: string): void {
  // Count a blind commitment once, never the subsequent spelling keystrokes.
  if (!s.attempted && s.shown === 0) s.decisions++;
  s.attempted = true;
  if (key !== s.word[s.typed.length]) {
    return miss(s, s.word, "typing");
  }
  s.typed += key;
  if (s.typed !== s.word) return;
  s.finished = true;
  s.completed++;
  const early = s.shown < s.word.length;
  if (early) s.early++;
  s.edge += early ? 2 : 1;
  s.events.push({ type: "temper", word: s.word, early, edge: s.edge });
  if (s.completed % E.size === 0) slash(s);
}

export function stepEcho(s: Echo, key = ""): void {
  if (!begin(s)) return;
  const age = s.tick - s.start;
  // A player who starts by the last reveal can still finish a long word.
  const full = s.pace.warmup + s.word.length * s.pace.beat;
  const grace = full + 2 + Math.ceil(720 * (s.word.length - 1) / s.wpm);
  if (age >= s.pace.slot && (s.finished || !s.attempted || age >= grace)) {
    if (!s.finished) {
      miss(s, s.word, "timeout");
      if (!--s.gate) return end(s, false);
    }
    if (s.tick >= E.limit) return end(s, false);
    return prompt(s);
  }
  if (!s.finished && age === s.pace.warmup + (s.shown + 1) * s.pace.beat && s.shown < s.word.length) {
    s.shown++;
    s.events.push({ type: "heat", prefix: s.word.slice(0, s.shown) });
  }
  const c = letter(key);
  if (!s.finished && c) strike(s, c);
  if (s.tick >= E.limit && s.result === "playing") end(s, false);
}
