import { FROST_LANCE, LOTUS_RAIN } from "../../src/content/data/frost-lance";
import { skillById } from "../../src/content/data/skill-registry";
import { VAN_KIEM } from "../../src/content/data/van-kiem";
import { CAST, SIM, SURVIVAL } from "../../src/content/rules";
import type { LocalState, World } from "../../src/content/types";
import { insideArena } from "../../src/sim/arena";
import { aegisDef } from "../../src/sim/sword-aegis";

const fail = (name: string): never => { throw new Error(name); };
const resource = (n: number, name: string) => {
  if (!Number.isFinite(n) || n < 0) fail(name);
};
const deadline = (now: number, until: number, name: string) => {
  if (!(now <= until && Number.isFinite(until))) fail("expired " + name);
};
const zone = skillById("lac-kiem-tran").def.effect;
const ward = skillById("hoi-kiem-ho-than").def.effect;
const mirror = skillById("phan-than").def.effect;
const echoDelay = mirror.kind === "mirror" ? Math.max(...mirror.selves.map(x => x.delay)) : 0;
const heldTicks = Math.round(CAST.heldMs * SIM.tickHz / 1000);

// Read after step: w.tick is the NEXT tick. Prepared words may wait indefinitely for Space.
export function checkTick(w: World, locals: LocalState[]) {
  const t = w.tick, s = w.skills, words = w.words.live, f = w.stage.field;
  if (!Number.isFinite(t + w.phaseEndsAt + w.waves.index + w.beasts.live + w.boss.phase +
      w.stats.wrongKeys + w.stats.strayKeys + w.stats.castsHeld + w.stats.castsFizzled + w.stats.downs +
      w.economy.paidKills + w.economy.paidWaveEnds + w.economy.paidLearning + w.shop.breakId +
      w.stats.keys + w.stats.words + w.stats.kills + w.stats.castsResolved + w.stats.linhSaEarned + w.stats.linhSaSpent))
    fail("world NaN");
  resource(w.formation.heart, "heart");
  for (const m of w.mechanisms.slots) if (!Number.isFinite(m.level + m.paid + m.nextFire + m.breakId)) fail("shop NaN");
  for (const l of locals) {
    resource(l.hp, "hp");
    resource(w.economy.wallets[l.seat]!.thuHach, "cores");
    const stock = w.consumables.seats[l.seat]!;
    for (const item of stock.slots) resource(item.count, "stock");
    if (!Number.isFinite(stock.cooldownUntil + l.dashLeft + l.dashUntil + l.autoNext + l.downUntil +
        l.healTotal + l.healFrom + l.healUntil + l.shieldUntil + l.facingX + l.facingZ)) fail("timer NaN");
    resource(w.economy.wallets[l.seat]!.linhSa, "gold");
    resource(w.seats[l.seat]!.chanNguyenPm, "energy");
    if (!Number.isFinite(l.x + l.z + l.hpMax + l.shield + l.healLeft + w.seats[l.seat]!.kPm)) fail("local NaN");
    for (const cd of s.seats[l.seat]!.cooldownUntil) if (!Number.isFinite(cd)) fail("cooldown NaN");
  }
  if (w.beasts.list.length > w.liveCap || w.beasts.free.length > w.beasts.list.length ||
      words.length > locals.length * (w.talismans ? 12 : 8) ||
      (w.survival?.claims.length ?? 0) > w.liveCap || (w.survival?.portals.length ?? 0) > w.liveCap ||
      (w.talismans?.slot1Seen.length ?? 0) > w.header.deck.length || w.spawn.pending.length > 512 ||
      w.telegraphs.active.length > 4 * w.liveCap || w.wards.list.length > 64 ||
      w.casts.held.length > words.length || s.strikes.length > 512 || s.zones.length > 64 ||
      (s.forge?.length ?? 0) > 128 || (s.mirrors?.length ?? 0) > locals.length ||
      (s.vanKiem?.length ?? 0) > locals.length || (s.crescents?.length ?? 0) > 64 ||
      (s.frostLances?.length ?? 0) > 64 || (s.aegis?.length ?? 0) > 64) fail("array growth");
  for (const b of w.beasts.list) {
    resource(b.hp, "beast hp");
    if (b.slows.length > 128) fail("slow growth");
    if (!b.alive) continue;
    if (!Number.isFinite(b.x + b.z + b.y + b.hpMax + b.speedPm + b.hardUntil + b.attackAt + b.lastHitTick + b.modeUntil)) fail("beast NaN");
    if (w.arena ? !insideArena(b.x, b.z, w.arena) :
        b.x < f.minXMm * SIM.uPerMm || b.x > f.maxXMm * SIM.uPerMm ||
        b.z < f.minZMm * SIM.uPerMm || b.z > f.maxZMm * SIM.uPerMm) fail("outside " + b.species + " " + [b.x,b.z,b.mode,b.bornAt,b.serial,b.summoned]);
  }
  for (let i = 0; i < words.length; i++) {
    const a = words[i]!;
    if (!Number.isFinite(a.typed + a.errors + a.until + a.born + a.kitSlot + a.next + a.deck)) fail("word NaN");
    if (a.kitSlot < 0) continue;
    for (let j = 0; j < i; j++) {
      const b = words[j]!;
      if (b.seat === a.seat && b.kitSlot >= 0 && (b.text === a.text || b.kitSlot === a.kitSlot)) fail("duplicate word");
    }
  }
  for (const c of w.casts.held) deadline(t, Math.min(c.heldUntil, c.tick + heldTicks), "held");
  for (const x of w.telegraphs.active)
    if (!Number.isFinite(x.from.x + x.from.z + x.to.x + x.to.z + x.strikeTick)) fail("telegraph NaN");
  for (const x of s.strikes) {
    if (!Number.isFinite(x.amount + x.at.x + x.at.z)) fail("strike NaN");
    const e = skillById(x.skill)?.def.effect;
    const span = e?.kind === "auto" || e?.kind === "line" ? e.hitTick
      : e?.kind === "line-volley" ? e.firstHitTick : e?.kind === "ultimate" ? e.hitTicks.at(-1)!
      : e?.kind === "zone" ? e.openTick : NaN;
    if (!Number.isFinite(x.to.x + x.to.z) || !(x.tick <= x.launchTick + span)) fail("strike clock " + x.skill);
    deadline(t, x.tick, x.skill);
  }
  for (const x of s.zones) {
    if (!Number.isFinite(x.at.x + x.at.z + x.dealt + x.nextBeat)) fail("zone NaN");
    deadline(t, zone.kind === "zone" ? Math.min(x.untilTick, x.castTick + zone.fallTick) : x.untilTick, x.skill);
  }
  for (const x of w.wards.list) {
    const ttl = w.survival ? SURVIVAL.ward.durationMs : ward.kind === "ward" ? ward.durationMs : 0;
    if (x.untilTick > t + Math.ceil(ttl * SIM.tickHz / 1000)) fail("ward clock");
    deadline(t, x.untilTick, "ward");
  }
  for (const x of s.forge ?? []) {
    const e = skillById(x.skill).def.effect;
    if (!Number.isFinite(x.origin.x + x.origin.z + x.centre.x + x.centre.z)) fail("forge NaN");
    if (x.wall) resource(x.wall.armour, "bell");
    if (e.kind === "forge") deadline(t, x.castTick + e.endTick - (x.wall?.skip ?? 0), x.skill);
  }
  for (const x of s.mirrors ?? []) {
    if (x.due.length > 128) fail("echo growth");
    deadline(t, x.castTick + x.effect.untilTick + echoDelay, "mirror tail");
    for (const d of x.due) deadline(t, d.tick, "echo");
    if (!x.due.length) deadline(t, x.castTick + x.effect.untilTick, "mirror");
  }
  for (const x of s.vanKiem ?? []) deadline(t, x.castTick + VAN_KIEM.effect.endTick, "van-kiem");
  for (const x of s.frostLances ?? []) deadline(t, x.castTick + (w.header.iceRain ? LOTUS_RAIN : FROST_LANCE.effect).endTick, "frost");
  for (const x of s.aegis ?? []) deadline(t, x.tick + aegisDef().contactTicks[x.limit - 1]!, "aegis");
  for (const x of s.crescents ?? []) {
    const e = skillById(x.skill ?? "nguyet-nhan-lien-hoan").def.effect;
    if (e.kind === "crescent-barrage") for (const b of x.blades)
      deadline(t, b.launchTick + (b.heavy ? e.heavyFlightTicks : e.flightTicks), "crescent");
  }
}
