import { RngStream } from "../kit/platform/rng";
import type { Clip, Reel } from "./npc-layout";

// The packer maps the source suffix -v to vui. Only use keys in this reel's index.
export type Motion = "yen" | "tho" | "nhun" | "vui";
export type Actor = "F1" | "M10";
const motions: Record<Actor, Partial<Record<Clip, Motion>>> = {
  F1: { a:"tho", c:"tho", vui:"vui", o1:"nhun", o2:"nhun", o3:"nhun", o4:"yen" },
  M10: { a:"tho" },
};

export interface Turn {
  key: Clip;
  kind: Motion;
  rate: number;
  hold: number;
  seconds: number;
}

// Match speed and acceleration across the common frame, including a held pose.
export function speedAt(turn: Turn, time: number) {
  const t = Math.max(0, Math.min(1, time/.25, (turn.seconds-time)/.25));
  return .92 + (turn.rate-.92)*t*t*(3-2*t);
}

// Integrate the two six-frame ramps. The original xa329 index has no durations.
export function playSeconds(turn: Turn) {
  const edge = Math.min(.25, turn.seconds/2);
  let duration = (turn.seconds-2*edge)/turn.rate;
  for (let i=0; i<6; i++) duration += 2*edge/6/speedAt(turn, edge*(i+.5)/6);
  return duration;
}

export function sequence(actor: Actor, reel: Pick<Reel,"clips"|"seconds">, seed: number) {
  const rng = new RngStream(seed);
  const table = motions[actor];
  const keys = reel.clips.filter(key => table[key]);
  const calm = keys.filter(key => table[key]==="tho" || table[key]==="yen");
  const breaths = calm.filter(key => table[key]==="tho");
  const moves = keys.filter(key => table[key]==="nhun");
  const limited = calm.length===2 && moves.length===1;
  const shop = actor==="F1" && moves.length===3 && calm.length===3;
  const opening = new Set(moves);
  let previousMove: Clip | undefined, untilLift = 0, twos = 0;
  const recent: Clip[] = [];
  const pairs = new Map<string,number>();
  const triples = new Map<string,number>();
  let now = 0, moving = 0, lastMove = 0;
  let rest = 0, goal = rng.int(1,3), short = false;

  function triple(key: Clip) {
    return [recent.at(-2), recent.at(-1), key].join("/");
  }

  // Prefer a new pair too: otherwise the third calm clip can be forced
  // into an old triple even when the first two choices looked legal.
  function choose(pool: Clip[], alternate: Clip[] = []) {
    const last = recent.at(-1);
    const candidates = pool.concat(alternate).filter(key => key!==last);
    if (!candidates.length) return pool[0]!;
    function score(key: Clip) {
      const age = now - (triples.get(triple(key)) ?? -Infinity);
      const repeated = recent.includes(key);
      const oldPair = now-(pairs.get(last+"/"+key) ?? -Infinity)<=60;
      return (age<=60 ? 100-age : 0) + (repeated ? 10 : 0)
        + (pool.includes(key) ? 0 : 4) + (oldPair ? 1 : 0);
    }
    const best = Math.min(...candidates.map(score));
    const ties = candidates.filter(key => score(key)===best);
    return ties[rng.int(0,ties.length-1)]!;
  }

  // Cover all three gestures once, then leave four to six gestures
  // between box lifts. Only a committed turn consumes the preview.
  function gesture() {
    if (opening.size) return choose([...opening]);
    if (!untilLift) return "o3";
    return choose(moves.filter(k => k!=="o3" && k!==previousMove));
  }

  // Preview for the second decoder. A purchase may replace it before start().
  function pick(react = false): Turn {
    const last = recent.at(-1);
    const recover = last==="vui";
    // Leave time for a full clip and a possible 1.5 s hold before 25 s.
    const due = rest>=goal || now-lastMove>=18;
    const flexible = calm.length>=3 && rest>0 && rest<3 && now-lastMove<18 && moving-.28*now<3;
    let key: Clip;
    if (react && !recover && keys.includes("vui")) key = "vui";
    else if (recover) key = choose(breaths);
    else if (shop) {
      if (due) key = gesture();
      else {
        const fresh = calm.filter(k => !recent.includes(k));
        key = choose(fresh.length ? fresh : calm);
      }
    }
    else if (!rest && limited && recent.length===3) {
      // A short reel has just three idle keys. Alternating the entry breath on long
      // rests lets both aba and cbc occur instead of cycling abc forever.
      const previous = recent[1]!;
      const other = calm.find(k=>k!==previous)!;
      key = short ? previous : other;
    } else if (moves.length && rest>0 && (due || calm.length===1)) key = choose(moves,flexible ? calm : []);
    else key = choose(calm,flexible ? moves : []);
    const kind = table[key]!;
    // A small repertoire benefits from a little more time on breaths.
    const rate = !limited ? .92+.14*rng.float()
      : kind==="nhun" ? 1.035+.025*rng.float() : .92+.033*rng.float();
    return {
      key, kind, rate,
      hold:kind==="yen" ? 1.5*rng.float() : 0,
      seconds:reel.seconds?.[key] ?? 121/24,
    };
  }

  function start(turn: Turn, skippedHold = 0) {
    now -= skippedHold;
    for (const [key,time] of pairs) if (now-time>60) pairs.delete(key);
    for (const [key,time] of triples) if (now-time>60) triples.delete(key);
    if (recent.length) pairs.set(recent.at(-1)+"/"+turn.key,now);
    if (recent.length>=2) triples.set(triple(turn.key),now);
    recent.push(turn.key);
    if (recent.length>3) recent.shift();
    const seconds = playSeconds(turn);
    if (turn.kind==="nhun") {
      lastMove = now;
      rest = 0;
      moving += seconds;
      // Random rests, biased back towards 26% of elapsed screen time.
      const surplus = moving - .26*(now+seconds);
      const draw = rng.float();
      if (shop) {
        previousMove = turn.key;
        opening.delete(turn.key);
        if (turn.key==="o3") untilLift = rng.int(3,5);
        else untilLift = Math.max(0,untilLift-1);
        // With three calm keys, two long rests in a row would repeat
        // the same triple. Rotate by two before another long rest.
        goal = goal===3 ? 2 : twos===2 || draw<.72 ? 3 : 2;
        twos = goal===2 ? twos+1 : 0;
      } else if (limited) {
        // A long rest followed by a short one can cover all 12 possible
        // triples. Lengthen short rests to keep the move below 30% by time.
        short = !short;
        goal = short && moving-.286*(now+seconds)<4 ? (draw<.95 ? 1 : 2) : 3;
      } else goal = surplus>5 ? 3 : surplus<1 ? rng.int(1,2) : draw<.08 ? 1 : draw<.34 ? 2 : 3;
    } else if (turn.kind!=="vui") rest++;
    now += seconds + turn.hold;
  }
  return { pick, start };
}
