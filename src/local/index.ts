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
import { PLAYER, SURVIVAL } from "../content/rules";
import type { LocalInput, LocalState, SimCommand, SimEvent, World } from "../content/types";
import { mulDiv, pct } from "../sim/fixed";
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
      case "hero-strike":
        if (event.seat === local.seat) {
          damagePlayer(local, event.hp);
          if (local.survival && local.hp <= 0) stepDown(local);
        }
        break;
      case "grade": {
        const state = local.survival;
        if (!state || event.seat !== local.seat || local.down || local.hp <= 0 || world.phase === "defeat") break;
        if (event.grade !== "flash" && event.grade !== "perfect" && event.grade !== "good") break;
        if (state.healPerCleanWordPm <= 0) break;
        const pm = Math.min(state.healPerCleanWordPm, SURVIVAL.hero.cleanWordHealCapPerWavePm - state.cleanWordHealPm);
        state.cleanWordHealPm += pm;
        // Track both the permille budget and paid HP: repeated rounding cannot exceed 10 %.
        const cap = Math.floor((local.hpMax * SURVIVAL.hero.cleanWordHealCapPerWavePm) / 1000);
        const amount = Math.min(mulDiv(local.hpMax, pm, 1000), cap - state.cleanWordHealedHp);
        state.cleanWordHealedHp += amount;
        local.hp = Math.min(local.hpMax, local.hp + amount);
        break;
      }
      case "consumable":
        onConsumable(local, event);
        break;
      case "cast":
        onCastResolved(local, event, guard);
        break;
      case "phase":
        if (local.survival && local.survival.wave !== event.wave) {
          local.survival.wave = event.wave;
          local.survival.cleanWordHealPm = 0;
          local.survival.cleanWordHealedHp = 0;
        }
        // Sinh lực +30 % at each break (canon §4.1, §9.2).
        if (event.phase === "break" && !local.down) {
          if (!local.survival) local.hp = Math.min(local.hpMax, local.hp + pct(local.hpMax, PLAYER.breakRegenPct));
          else if (local.hp > 0 && world.phase !== "defeat" && local.survival.breakHealPm > 0) local.hp = Math.min(local.hpMax, local.hp + mulDiv(local.hpMax, local.survival.breakHealPm, 1000));
        }
        break;
      default:
        break;
    }
  }
}

/** One local tick before the world's; survival also mirrors the final position into world.heroes. */
export function stepLocal(local: LocalState, world: World, inputs: readonly LocalInput[]): void {
  local.tick = world.tick;
  readWorld(local, world);
  for (const input of inputs) applyLocalInput(local, input, world.stage, world.heroes !== undefined);
  stepMove(local, world.stage, world.heroes !== undefined);
  stepZones(local, world);
  stepConsumableEffects(local);
  stepDown(local);
  stepAuto(local, world);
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
