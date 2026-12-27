import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { HABITS } from "../../src/content/data/habits";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { insideArena } from "../../src/sim/arena";
import { SIM } from "../../src/content/rules";
import type { Habit, LiveWord, PointU, SimEvent } from "../../src/content/types";
import { runSurvival } from "./survival-bot";

type Mark = Extract<SimEvent, { type: "habit-tell" }>;
type Variant = Habit | "all" | "both";
const profiles = ["child", "standard", "fast"] as const;
const lag = 42;
const masks = [8,10,2,6,4,5,1,9];
function arrow(x: number, z: number) {
  return masks[(Math.round(4 * Math.atan2(z, x) / Math.PI) + 8) % 8]!;
}

/** Reads a snapshot of the painted footprint. Never reads a beast's AI or future spawn. */
export function dodge(t: Mark, p: PointU): number {
  const x = (p.x - t.anchor.x) / SIM.uPerM, z = (p.z - t.anchor.z) / SIM.uPerM;
  const dx = t.axis.x / 1000, dz = t.axis.z / 1000;
  const r = Math.hypot(x,z);
  // Try the free flank first. The inset court is visible, as is the painted axis.
  const flank = () => {
    const left = -x*dz + z*dx;
    const side = left < 0 ? -1 : 1;
    const fits = insideArena(p.x - side*dz*4*SIM.uPerM, p.z + side*dx*4*SIM.uPerM, "open");
    return (fits ? side : -side) < 0 ? arrow(dz,-dx) : arrow(-dz,dx);
  };
  switch (t.rule) {
    case "tunnel": return r > HABITS.rules.tunnel.radiusMm / 1000 + 0.25 ? 0 : flank();
    case "relay": return r < HABITS.rules.relay.radiusMm / 1000 - 0.25 ? 0 : arrow(-x,-z);
    case "eye": return r < HABITS.rules.eye.radiusMm / 1000 - 0.25 || r > HABITS.rules.eye.outerMm / 1000 ? 0 : arrow(-x,-z);
    case "devour":
    case "pounce": {
      const side = -x*dz + z*dx;
      if (Math.abs(side) > HABITS.rules[t.rule].widthMm / 1000 + 0.25) return 0;
      return flank();
    }
  }
}

export function response() {
  let mark: Mark | undefined, moving = 0;
  let returnTo: PointU | undefined, returnAt = 0;
  const visible = (tick: number) => mark && tick >= mark.tick + lag && tick <= mark.due ? mark : undefined;
  return {
    see(e: Mark) {
      mark = e.stage === "warn" ? e : undefined;
      if (mark) returnTo = undefined;
      else returnAt = e.tick + lag;
    },
    steer(tick: number, p: PointU, normal?: number) {
      if (normal) { moving = 0; returnTo = undefined; return normal; }
      const t = visible(tick);
      if (t && (tick - t.tick - lag) % 6 === 0) {
        const next = dodge(t,p);
        if (next && !returnTo) returnTo = { x:p.x, z:p.z };
        if (next || moving) { moving = next; return next; }
      }
      // Regain firing position after the tell clears. Never chase it through another danger.
      if (!mark && returnTo && tick >= returnAt) {
        const x = returnTo.x-p.x, z = returnTo.z-p.z;
        if (tick-returnAt >= 90 || Math.hypot(x,z) <= 0.25*SIM.uPerM) returnTo = undefined;
        else {
          if ((tick-returnAt)%6===0) { moving = arrow(x,z); return moving; }
          return normal === 0 && moving ? moving : normal;
        }
      }
      if (!t && moving) { moving = 0; return 0; }
      return normal === 0 && moving ? moving : normal;
    },
    choose(tick: number, words: readonly LiveWord[], current: LiveWord) {
      const t = visible(tick);
      if (t?.rule !== "devour" || current.kind !== "slot" || current.slot !== t.slot || current.typed) return current;
      return words.find(w => w.kind === "slot" && w.slot !== t.slot && w.state === "ready" &&
        w.kitSlot >= 0 && !w.jammed && w.text.length <= current.text.length) ?? current;
    },
  };
}

export function play(seed: number, bot: typeof profiles[number], variant: Variant, arm: "off" | "ignore" | "react") {
  const policy = response();
  let starts = 0, metres = 0, switches = 0, prev = 0, walking = false, x = 0, z = 0;
  let ticks = 0, begin = 0, duration = 0, waves = 0, warns = 0, strikes = 0, counters = 0, cancel = 0, changes = 0;
  const seen = new Set<Habit>();
  const waveTicks: number[] = [];
  let foeWarns = 0;
  const r = runSurvival({
    seed, bot, habitSweep: true, policy: "mobile", preset: "balanced", arena: "open", skills: DEFAULT_SKILLS, iceRain: "lotus",
    ...(variant === "both" ? { foes: 2 as const } : {}),
    ...(arm === "off" ? {} : { habits: 1 as const, habitOnly: variant === "both" || variant === "all" ? undefined : variant }),
    ...(arm === "react" ? { habitSteer: policy.steer, selectWord(w: import("../../src/content/types").World, current: LiveWord) {
      const pick = policy.choose(w.tick, w.words.live, current);
      if (pick !== current) changes++;
      return pick;
    } } : {}),
  }, (w, local) => {
    for (const e of w.events.lastTick()) {
      if (e.type === "wave-start") { begin = e.tick; prev = 0; }
      if (e.type === "wave-end") { duration += e.tick - begin; waveTicks.push(e.tick - begin); waves++; }
      if (e.type === "foe-tell" && e.stage === "warn") foeWarns++;
      if (e.type === "habit-tell") {
        policy.see(e);
        if (e.stage === "warn") { warns++; seen.add(e.rule); }
        if (e.stage === "strike") strikes++;
        if (e.stage === "counter") counters++;
        if (e.stage === "cancel") cancel++;
      }
      if (w.phase === "wave" && e.type === "cast" && e.state === "resolved" && typeof e.slot === "number") {
        if (prev && e.slot !== prev) switches++;
        prev = e.slot;
      }
    }
    if (w.phase === "wave") {
      ticks++;
      const d = local.arrows ? Math.hypot(local.x-x,local.z-z) / SIM.uPerM : 0;
      if (d && !walking) starts++;
      walking = d > 0;
      metres += d;
    } else walking = false;
    x = local.x; z = local.z;
    return false;
  });
  if (r.outcome === "timeout" || warns !== strikes+counters+cancel) throw Error(JSON.stringify({seed,bot,variant,arm,warns,strikes,counters,cancel,outcome:r.outcome}));
  return {seed,bot,variant,arm,win:+(r.outcome === "victory"),hp:r.hp,ticks,starts,rate:starts*3600/ticks,
    metres,switches,waves,duration,waveTicks,foeWarns,warns,strikes,counters,cancel,changes,seen:[...seen],end:r.endTick,hash:r.header.rulesHash};
}

export type Sample = ReturnType<typeof play>;

const [file, lane, from, to] = process.argv.slice(2);
if (file && process.argv[1]?.endsWith("/xd06.ts")) {
  if (!["0", "1"].includes(lane!) || !from || !to) throw Error("file lane(0|1) from to");
  const done = new Set(existsSync(file) ? readFileSync(file,"utf8").split("\n").filter(Boolean).map(line=>{
    const r = JSON.parse(line); return [r.seed,r.bot,r.variant,r.arm].join("/");
  }) : []);
  for (let i = Number(from)+Number(lane); i <= Number(to); i+=2) {
    for (const [j, variant] of HABITS.order.entries()) {
      const seed = 62000+5*i+j;
      for (const bot of profiles) {
        for (const arm of ["off","ignore","react"] as const) {
          if (!done.has([seed,bot,variant,arm].join("/"))) appendFileSync(file, JSON.stringify(play(seed,bot,variant,arm))+"\n");
          if (bot === profiles[seed%3] && arm !== "off" && !done.has([seed,bot,"all",arm].join("/")))
            appendFileSync(file, JSON.stringify(play(seed,bot,"all",arm))+"\n");
          if (i < 10 && bot === profiles[seed%3] && !done.has([seed,bot,"both",arm].join("/")))
            appendFileSync(file, JSON.stringify(play(seed,bot,"both",arm))+"\n");
        }
      }
    }
  }
}
