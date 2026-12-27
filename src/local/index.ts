import { EVENT_RULES } from "../content/data/run-events";
/**
 * The `local` layer (canon §9.1, D28, D34): this machine's player only:
 * position, Sinh lực, shield, down. Pure, deterministic, in the replay
 * (`move-to`, `arrows`), hashed by hashLocal. It runs before each world tick
 * and reads that world's last tick once: its strikes on the player (zones,
 * `ward` blocks → `ward-use`, at the position the player had in that tick),
 * its own đan phù and Lưu Quang Bộ, the break's +30 % Sinh lực; then this
 * tick's inputs, the move, the Kết Giới buff, heal over time, down, and
 * `auto`. Commands it makes go into the same world tick as the keys, with
 * `origin` (world.ts stepMatch). In survival, its position is mirrored into
 * world.heroes after each local step; heart keeps it local only.
 * Owner: Lane 2.
 */
import { HABITS } from "../content/data/habits";
import { PLAYER, TALISMAN_RULES } from "../content/rules";
import type { LocalInput, LocalState, SimCommand, SimEvent, World } from "../content/types";
import { mulDiv, pct } from "../sim/fixed";
import { cardParam } from "../sim/card-effects";
import { startDash } from "./player";
import { expireCardShields, healCard, onCardLifesteal, onCardShieldProc, onCardWordLocal, resetCardWave, stepLocalCards } from "./cards";
import { stepAuto } from "./auto";
import { onConsumable, stepConsumableEffects } from "./consumables";
import { onCastResolved } from "./dash";
import { stepDown } from "./down";
import { applyLocalInput } from "./input";
import { stepMove } from "./player";
import { damagePlayer, stepZones, strikePlayer } from "./zones";

export { createLocal, playerPos } from "./player";

/** Reads the world's last tick once: strikes, đan phù, dash, the break heal. */
function readWorld(local: LocalState, world: World): void {
  const lastTick = world.tick - 1;
  if (lastTick <= local.seenTick) return;
  local.seenTick = lastTick;
  const events = world.events.lastTick();
  if (events.length === 0) return;
  strikePlayer(local, world, events);
  if (local.survival && local.hp <= 0) stepDown(local);
  const guard = world.seats[local.seat]?.loadout.guard ?? "ward";
  for (const event of events) {
    switch (event.type) {
      case "habit-tell":
        // A successful counter buys back some of the risk of leaving firing range.
        if (event.stage === "counter" && local.survival && !local.down && local.hp > 0) {
          const recovery = mulDiv(local.hpMax, HABITS.rules[event.rule].recoverPm, 1000);
          local.hp = Math.min(local.hpMax, local.hp + recovery);
        }
        break;
      case "hero-strike":
        if (event.seat === local.seat) {
          damagePlayer(local, event.hp, world, event.tick, false, event.species);
          if (local.survival && local.hp <= 0) stepDown(local);
        }
        break;
      case "card-pick":
        if (!local.survival || event.seat !== local.seat) break;
        if (event.id === "jade-dew") local.survival.healPerCleanWordPm = cardParam(world, event.id, "cleanWordHealHpPm", local.seat);
        if (event.id === "rest-pavilion") local.survival.breakHealPm = cardParam(world, event.id, "breakHealHpPm", local.seat);
        if (event.id === "glass-meridian") {
          local.hpMax = mulDiv(local.hpMax, 1000 - cardParam(world, event.id, "maxHpReductionPm", local.seat), 1000);
          local.hp = Math.min(local.hp, local.hpMax);
        }
        break;
      case "word-complete":
        onCardWordLocal(local, world, event);
        break;
      case "card-lifesteal":
        onCardLifesteal(local, world, event);
        break;
      case "card-proc":
        onCardShieldProc(local, world, event);
        break;
      case "consumable":
        onConsumable(local, event);
        break;
      case "cast":
        onCastResolved(local, event, guard);
        break;
      case "talisman-cast":
        if (event.seat === local.seat && event.talisman === "radiant-step" && !local.down) startDash(local, TALISMAN_RULES.guard.radiantStepMm[event.grade]);
        break;
      case "phase":
        if (local.survival && local.survival.wave !== event.wave) {
          local.survival.wave = event.wave;
          local.survival.cleanWordHealPm = 0;
          local.survival.cleanWordHealedHp = 0;
          resetCardWave(local);
        }
        // Sinh lực +30 % at each break (canon §4.1, §9.2).
        if (event.phase === "break" && !local.down) {
          if (!local.survival) local.hp = Math.min(local.hpMax, local.hp + pct(local.hpMax, PLAYER.breakRegenPct));
          else if (local.hp > 0 && world.phase !== "defeat" && local.survival.breakHealPm > 0) healCard(local, world, local.hpMax * local.survival.breakHealPm * 10, "rest-pavilion");
        }
        break;
      default:
        break;
    }
  }
}

/** One local tick before the world's; survival also mirrors the final position into world.heroes. */
export function stepLocal(local: LocalState, world: World, inputs: readonly LocalInput[], closingRealm = false): void {
  if (world.talismans?.realm && !closingRealm) return;
  local.tick = world.tick;
  expireCardShields(local);
  readWorld(local, world);
  for (const input of inputs) applyLocalInput(local, input, world.stage, world.heroes !== undefined);
  const speedPm = world.cards && (world.cards.counters.streak ?? 0) >= (cardParam(world, "flowing-qi", "minStreak", local.seat) || 10) ? 1000 + cardParam(world, "flowing-qi", "speedBonusPm", local.seat) : 1000;
  const slowPm = world.talismans && world.seats[local.seat]?.human && world.tick < (world.talismans.slowUntilTick ?? 0) ? 1000 - TALISMAN_RULES.aftermath.backlashSlowPm : 1000;
  stepMove(local, world.stage, world.heroes !== undefined, slowPm === 1000 ? speedPm : mulDiv(speedPm, slowPm, 1000));
  stepZones(local, world);
  stepConsumableEffects(local);
  stepLocalCards(local, world);
  stepDown(local);
  stepAuto(local, world);
  if (world.runEvents) {
    const band = local.hp * 1000 < local.hpMax * EVENT_RULES.hpFloorPm ? 1 : 0;
    if (world.runEvents.hpBand !== band) local.outbox.push({ type: "hero-hp-band", seat: local.seat, band });
  }
  if (world.talismans !== undefined) {
    const band = local.hp * 1000 < local.hpMax * TALISMAN_RULES.lowHp.guaranteedGuardBelowPm ? 2
      : local.hp * 1000 < local.hpMax * TALISMAN_RULES.lowHp.guardBelowPm ? 1 : 0;
    if (band !== (world.talismans.hpBand[local.seat] ?? 0)) local.outbox.push({ type: "hero-hp-band", seat: local.seat, band });
  }
  if (world.heroes) {
    const index = world.seats.findIndex((row) => row.seat === local.seat);
    if (index >= 0) {
      const hero = world.heroes[index]!;
      hero.x = local.x;
      hero.z = local.z;
    }
  }
}

/** Commands for the next world tick (auto, down, ward-use), oldest first; the outbox is empty afterwards. */
export function drainLocalCommands(local: LocalState): SimCommand[] {
  const out = local.outbox.slice();
  local.outbox.length = 0;
  return out;
}

/** player-hit, player-down, player-up since the last drain (the app shows them with the world's). */
export function drainLocalEvents(local: LocalState): SimEvent[] {
  const out = local.events.slice();
  local.events.length = 0;
  return out;
}
