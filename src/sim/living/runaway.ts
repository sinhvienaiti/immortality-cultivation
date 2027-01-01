import { RUNAWAY as R } from "../../content/data/runaway";
import type { LivingHeader } from "../../content/data/living";
import { mulDiv, U_PER_M, within } from "../fixed";
import { begin, end, letter, miss, session, shuffle, type Session } from "./common";

type Group = keyof typeof R.packs;
type Runner = {
  id: number; word: string; group: Group; soul: keyof typeof R.gaits;
  born: number; due: number; lane: number; x: number; z: number; hidden: boolean;
};
type RunEvent =
  | { type: "unmatched"; key: string }
  | { type: "spawn" | "struggle" | "catch"; id: number; word: string }
  | { type: "escape"; id: number; gate: number }
  | { type: "burst"; id: number; group: Group; victims: number[] };

export interface Runaway extends Session<RunEvent> {
  gate: number;
  wpm: number;
  interval: number;
  nextSpawn: number;
  serial: number;
  queue: Group[];
  runners: Runner[];
  lock: number;
  suffix: string;
  ignoreUntil: number;
  streak: number;
  group: Group | null;
  bursts: number;
  swept: number;
}

export function createRunaway(header: LivingHeader): Runaway {
  const base = session<RunEvent>(header, "runaway-words");
  if (header.activity.id !== "runaway-words") throw Error("wrong activity");
  const { wpm } = header.activity;
  const i = Math.max(1, R.pace.findIndex(([speed])=>speed>=wpm));
  const a = R.pace[i-1]!, b = R.pace[i]!;
  const interpolate = (k:1|2) => a[k] + mulDiv(b[k]-a[k],wpm-a[0],b[0]-a[0]);
  const s: Runaway = { ...base, wpm, gate: interpolate(2), interval: interpolate(1),
    nextSpawn: interpolate(1), serial: 0, queue: [], runners: [], lock: -1, suffix: "", ignoreUntil: 0, streak: 0, group: null, bursts: 0, swept: 0 };
  for (let i = 0; i < R.chain + 1; i++) spawn(s);
  return s;
}

// Interleave two semantic triples. Reserve distinct initials and lanes even in hiding.
function spawn(s: Runaway): void {
  if (!s.queue.length) {
    const [a, b] = shuffle(s.rng.spawn, Object.keys(R.packs) as Group[]);
    for (let i = 0; i < R.chain; i++) s.queue.push(a!, b!);
  }
  const group = s.queue[0]!;
  const pool = R.packs[group].filter(([word]) => s.runners.every(r => r.word[0] !== word[0]));
  const lanes = R.lanes.filter((x,i) => (s.tick || i%2 === 0) && s.runners.every(r => r.lane !== x));
  if (!pool.length || !lanes.length) return;
  const [word, soul] = pool[s.rng.words.int(0, pool.length - 1)]!;
  const due = s.tick + Math.max(R.minLife, mulDiv(s.interval, R.gaits[soul][0], 100));
  const lane = shuffle(s.rng.spawn,lanes).find(x => fits(s,x,soul,due));
  if (lane === undefined) return;
  s.queue.shift();
  const id = ++s.serial;
  s.runners.push({ id, word, soul, group, lane, born: s.tick, due, x: lane * U_PER_M, z: -R.depth * U_PER_M, hidden: false });
  s.events.push({ type: "spawn", id, word });
}

function move(r: Runner, tick: number, locked: boolean): void {
  const [, width, period] = R.gaits[r.soul];
  const age = tick - r.born;
  const phase = age % period;
  r.hidden = !locked && r.soul === "hide" && phase >= period - R.hideTicks;
  const wiggle = locked ? 2 * (age % 16) : phase;
  const gait = locked ? 32 : period;
  const step = R.offsets[Math.floor(wiggle * R.offsets.length / gait)]!;
  const drift = r.soul === "strong" ? -mulDiv(r.lane, age * 7 * U_PER_M, 100 * (r.due-r.born)) : 0;
  r.x = r.lane * U_PER_M + drift + mulDiv(locked ? 40 : Math.min(width,R.swayCm), step * U_PER_M, 200);
  r.z = depth(r.soul,age,r.due-r.born);
}

function depth(soul:Runner["soul"],age:number,life:number) {
  let progress = mulDiv(age, 1000, life);
  if (soul === "fast") {
    const stride = progress % 250;
    progress += Math.floor(Math.min(stride,250-stride)/2);
  }
  return mulDiv(R.depth*U_PER_M,progress-1000,1000);
}

// Canonical 1280×720 projection. tan(14°), sin/cos(42°) folded into
// integer coefficients. Labels follow the lane, never the lateral struggle.
export function anchor(lane:number,z:number,scale = 1) {
  const dz = z + mulDiv(U_PER_M,755,100);
  const distance = mulDiv(U_PER_M,528,10) - mulDiv(dz,743145,1000000);
  return { x:640*scale+mulDiv(lane*U_PER_M,1443881*scale,distance*1000),
    y:Math.max((R.label.height+R.label.margin)*scale,(360-R.label.lift)*scale+mulDiv(dz,966161*scale,distance*1000)) };
}

// Two lanes apart are separated even at the horizon. For adjacent lanes
// compare monotone projected bounds over short spans, including hidden time.
function fits(s:Runaway,lane:number,soul:Runner["soul"],due:number) {
  for (const r of s.runners) {
    if (Math.abs(lane-r.lane)>=10) continue;
    const end = Math.min(due,r.due);
    for (let t=s.tick;t<end;t+=12) {
      const a = anchor(lane,depth(soul,Math.min(end-1,t+11)-s.tick,due-s.tick));
      const b = anchor(r.lane,depth(r.soul,t-r.born,r.due-r.born));
      if (b.y-a.y < R.label.height+R.label.gap+1) return false;
    }
  }
  return true;
}

function release(s: Runaway): void {
  s.lock = -1;
  s.typed = "";
}

function capture(s: Runaway, r: Runner): void {
  s.completed++;
  s.streak = r.group === s.group ? s.streak + 1 : 1;
  s.group = r.group;
  release(s);
  s.runners.splice(s.runners.indexOf(r), 1);
  s.events.push({ type: "catch", id: r.id, word: r.word });
  if (s.streak !== R.chain) return;
  s.streak = 0;
  s.bursts++;
  const victims: number[] = [];
  s.runners = s.runners.filter(other => {
    if (!within(r.x, r.z, other.x, other.z, R.radius * U_PER_M)) return true;
    victims.push(other.id);
    return false;
  });
  s.swept += victims.length;
  s.events.push({ type: "burst", id: r.id, group: r.group, victims });
}

function typeRunner(s: Runaway, key: string): void {
  if (s.lock < 0) {
    const visible = s.runners.filter(r => !r.hidden);
    const target = visible.find(r => r.word[0] === key);
    if (!target) {
      s.events.push({ type: "unmatched", key });
      return;
    }
    if (visible.length > 1) s.decisions++;
    s.lock = target.id;
    s.events.push({ type: "struggle", id: target.id, word: target.word });
  }
  const r = s.runners.find(r => r.id === s.lock)!;
  if (r.word[s.typed.length] !== key) return miss(s, r.word, "typing");
  s.typed += key;
  if (s.typed === r.word) capture(s, r);
}

export function stepRunaway(s: Runaway, key = ""): void {
  if (!begin(s)) return;
  const windowTicks = Math.max(24, Math.floor(1080 / s.wpm));
  if (s.tick > s.ignoreUntil) s.suffix = "";
  for (let i = s.runners.length - 1; i >= 0; i--) {
    const r = s.runners[i]!;
    if (s.tick < r.due) {
      move(r, s.tick, r.id === s.lock);
      continue;
    }
    if (s.lock === r.id) {
      s.suffix = r.word.slice(s.typed.length);
      s.ignoreUntil = s.tick + windowTicks;
      release(s);
    }
    s.runners.splice(i, 1);
    miss(s, r.word, "escape");
    s.events.push({ type: "escape", id: r.id, gate: --s.gate });
    if (!s.gate) return end(s, false);
  }
  if (s.tick < R.duration && s.tick >= s.nextSpawn) {
    const before = s.serial;
    spawn(s);
    s.nextSpawn += s.serial === before ? R.retry : s.interval;
  }
  if (key && s.suffix && letter(key) === s.suffix[0]) {
    s.suffix = s.suffix.slice(1);
    s.ignoreUntil = s.tick + windowTicks;
    key = "";
  } else if (key) s.suffix = "";
  if (key === "Escape") release(s);
  else if (key === "Backspace") {
    s.typed = s.typed.slice(0, -1);
    if (!s.typed) release(s);
  } else if (letter(key)) typeRunner(s, letter(key));
  if (s.tick >= R.duration && !s.runners.length) end(s, true);
}
