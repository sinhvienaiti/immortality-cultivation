// OUT=<dedicated directory> tsx scripts/fuzz/soak.ts [exclusive stop, 1..500]
// One process, atomic per-game checkpoints. Ctrl-C finishes the current game.
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { SOULS } from "../../src/content/data/souls";
import { SIM, TALISMAN_RULES, matchMode } from "../../src/content/rules";
import type { LocalState, World } from "../../src/content/types";
import { hashedFloats, HASH_SKIP, LOCAL_HASH_SKIP } from "../../src/sim/hash";
import { createRng } from "../../src/kit/platform/rng";
import { survivalHeader } from "../balance/survival-bot";
import { kit, play, scenario, type Probe } from "./match";

const root = process.env.OUT;
const stop = Number(process.argv[2] ?? 500);
if (!root || !Number.isInteger(stop) || stop < 1 || stop > 500) throw Error("OUT and stop 1..500 required");
const folder = root;
const version = createHash("sha256");
// A resumed run must not silently cross a change to the bot or simulator.
for (const dir of ["src/sim", "src/local", "src/typing", "src/content", "src/kit", "scripts/balance", "scripts/fuzz"]) {
  const base = new URL("../../" + dir + "/", import.meta.url);
  for (const name of readdirSync(base, { encoding: "utf8", recursive: true }).filter(f => f.endsWith(".ts")).sort())
    version.update(dir + "/" + name).update(readFileSync(new URL(name, base)));
}
const revision = version.digest("hex");
function save(name: string, data: unknown) {
  const file = join(folder, name);
  writeFileSync(file + ".part", JSON.stringify(data) + "\n");
  renameSync(file + ".part", file);
}

// Preserve the existing short modes' special seeds, decks and compulsory kits.
// Pair the final two games of each cycle as a quit and a fresh difficulty restart.
function draw(i: number) {
  const slot = i % 20;
  const c = scenario(75000 + i - Number(slot === 19));
  const r = createRng(c.seed ^ 0x75).ai;
  const preset = slot === 18 ? "relax" : slot === 19 ? "challenge" : c.h.preset;
  const souls = slot < 4;
  const talisman = slot >= 4 && slot < 7;
  const special = slot >= 7 && slot < 18 && (c.h.activity || matchMode(c.h) === "heart");
  const h = special ? c.h : survivalHeader({
    seed: c.seed, preset, bot: c.bot, wpm: c.p.wpm, policy: "mobile",
    arena: slot === 10 ? "fan" : "open", skillMode: talisman ? "talisman" : "slots",
    skills: talisman ? undefined : kit(r, [], true), iceRain: talisman ? undefined : "lotus",
    souls: souls ? 1 : undefined, wordChain: souls && slot !== 0 ? 1 : undefined,
    shop: slot % 2 || slot === 18 ? 2 : undefined, stock: 2, evenHits: 1, hitArea: 1,
    path: !souls && !talisman && slot < 18 ? (slot % 2 ? "sword" : "sigil") : undefined,
  });
  return { ...c, index: i, h, quit: slot === 18 ? r.int(600, 1500) : Infinity };
}

function monitor(quit: number) {
  const hashes = new Map<number, string>();
  const track: { serial: number; x: number; z: number; since: number }[] = [];
  const peaks = { pool: 0, pending: 0, effects: 0, events: 0, idle: 0 };
  const count = { cards: 0, shop: 0, pickups: 0, talismans: 0, souls: 0, pace: 0, inFlight: 0, empty: 0 };
  let us = 0, verified = 0;
  const probe: Probe = {
    checkpoint(t, hash) { hashes.set(t, hash); },
    verify(t, hash) {
      if (hashes.get(t) !== hash) throw Error("replay mismatch at " + t);
      verified++;
    },
    start(w, locals) {
      if (w.tick || w.beasts.list.length || w.spawn.pending.length || w.skills.strikes.length ||
          w.skills.zones.length || w.telegraphs.active.length || w.wards.list.length || w.films?.length ||
          w.stats.kills || w.cardOffer || locals.some(l => l.events.length || l.outbox.length)) throw Error("dirty start");
    },
    tick(w: World, locals: LocalState[], stepUs) {
      us += stepUs;
      const { list, free, live } = w.beasts, s = w.skills, a = w.talismans;
      const effects = s.zones.length + (s.forge?.length ?? 0) + (s.mirrors?.length ?? 0) +
        (s.crescents?.length ?? 0) + (s.vanKiem?.length ?? 0) + (s.frostLances?.length ?? 0) +
        (s.aegis?.length ?? 0) + (w.films?.length ?? 0);
      const finished = w.phase === "victory" || w.phase === "defeat";
      if (finished || w.tick === quit || w.tick % 600 === 0) {
        const bad = hashedFloats(w, HASH_SKIP, "world");
        for (const l of locals) hashedFloats(l, LOCAL_HASH_SKIP, "local", bad);
        const invalid = bad.find(line => / = (?:NaN|-?Infinity)$/.test(line));
        if (invalid) throw Error(invalid);
      }
      if (finished) {
        // cancelCrescents keeps launched blades in the final snapshot.
        for (const c of s.crescents ?? []) {
          if (c.blades.some(b => b.at === null)) throw Error("uncancelled crescent");
          count.inFlight += c.blades.length;
          if (!c.blades.length) count.empty++;
        }
        if (effects !== (s.crescents?.length ?? 0) || s.strikes.some(x => x.kind === "line"))
          throw Error("effects after end");
      }
      if (!(w.stats.kills >= 0 && w.stats.words >= 0 && w.stats.keys >= 0 && w.stats.linhSaEarned >= 0 &&
            w.stats.linhSaSpent >= 0 && live >= 0) || locals.some(l => !(l.shield >= 0 && l.healLeft >= 0)))
        throw Error("negative counter");
      if (w.events.length || locals.some(l => l.events.length || l.outbox.length)) throw Error("undrained events");
      if (a && (a.ground.length > TALISMAN_RULES.ground.max || a.pouch.some((p, i) => p.length > a.pouchSize[i]!)))
        throw Error("talisman overflow");
      for (const soul of w.souls ?? []) {
        if (!(soul.balance >= 0 && soul.balance <= SOULS.limit) || soul.bubbles.length > soul.cap ||
            soul.drops.length > SOULS.dropLimit) throw Error("soul limits");
      }
      if (list.length !== free.length + live) throw Error("pool accounting");
      let alive = 0;
      for (const b of list) {
        if (b.alive === b.freed) throw Error("slot not freed " + b.serial);
        if (!b.alive) continue;
        alive++;
        // Attacking, waiting for a hit and hard control are legitimate stops.
        const p = track[b.slot];
        if (!p || p.serial !== b.serial) track[b.slot] = { serial: b.serial, x: b.x, z: b.z, since: w.tick };
        else if (b.mode !== "walk" || b.hardUntil >= w.tick || b.attackAt >= w.tick ||
            b.x !== p.x || b.z !== p.z || (w.phase !== "wave" && w.phase !== "boss")) {
          p.x = b.x; p.z = b.z; p.since = w.tick;
        } else {
          const idle = w.tick - p.since;
          peaks.idle = Math.max(peaks.idle, idle);
          if (idle > SIM.tickHz * 20) throw Error("stuck " + b.serial + " " + b.species);
        }
      }
      if (alive !== live) throw Error("live count");
      if (w.tick % 60 === 0 && (new Set(free).size !== free.length || free.some(i => !list[i]?.freed)))
        throw Error("invalid free list");
      const events = w.events.lastTick();
      peaks.pool = Math.max(peaks.pool, list.length);
      peaks.pending = Math.max(peaks.pending, w.spawn.pending.length);
      peaks.effects = Math.max(peaks.effects, effects);
      peaks.events = Math.max(peaks.events, events.length);
      for (const e of events) {
        if (e.type === "card-pick") count.cards++;
        if (e.type === "linh-sa" && ["build", "buy", "upgrade"].includes(e.reason) && e.delta < 0) count.shop++;
        if (e.type === "talisman-pickup") count.pickups++;
        if (e.type === "talisman-consumed") count.talismans++;
        if (e.type === "soul-spend") count.souls++;
        if (e.type === "pace-update") count.pace++;
      }
    },
  };
  return { probe, result(ticks: number) {
    if (verified !== Math.floor(ticks / 600)) throw Error("missing replay checkpoint");
    return { peaks, count, checks: verified + 1, stepUs: us / ticks };
  } };
}

let halt = false;
process.once("SIGINT", () => { halt = true; });
process.once("SIGTERM", () => { halt = true; });
for (let i = 0; i < stop && !halt; i++) {
  const name = "match-" + String(i).padStart(3, "0") + ".json";
  const c = draw(i);
  const input = createHash("sha256").update(JSON.stringify(c)).digest("hex");
  if (existsSync(join(folder, name))) {
    const prev = JSON.parse(readFileSync(join(folder, name), "utf8"));
    if (prev.revision !== revision || prev.input !== input || prev.index !== i || !prev.hash || !prev.ticks ||
        prev.checks !== Math.floor(prev.ticks / 600) + 1)
      throw Error("stale checkpoint " + i + ", choose a fresh OUT");
    continue;
  }
  try {
    const m = monitor(c.quit);
    const row = play(c, join(folder, "trace-" + i + ".json"), m.probe);
    if ((i % 20 === 18) !== (row.end === "quit")) throw Error("unexpected end");
    const mode = c.h.activity?.id ?? (c.h.souls ? "souls" : c.h.skillMode === "talisman" ? "talisman" : matchMode(c.h));
    save(name, { ...row, ...m.result(row.ticks), mode, worldSeed: c.h.seed, shop: c.h.shop ?? 1, input, revision });
    if ((i + 1) % 10 === 0 || i + 1 === stop) console.log(i + 1, new Date().toISOString());
  } catch (error) {
    save("failure-" + i + ".json", { i, seed: c.seed, worldSeed: c.h.seed, error: String(error), revision });
    throw error;
  }
  await new Promise<void>(resolve => setImmediate(resolve));
}
