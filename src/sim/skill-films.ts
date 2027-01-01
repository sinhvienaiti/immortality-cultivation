import { FILM_GRACE, FILM_SPREAD, SKILL_FILMS } from "../content/data/skill-films";
import type { BeastState, SkillId, World } from "../content/types";

export function beginFilm(world: World, seat: number, id: number, skill: SkillId): void {
  const film = SKILL_FILMS[skill];
  if (!film) return;
  (world.films ??= []).push({ seat, id, skill, first: world.tick + film.first, last: world.tick + film.last });
  // Commit the warning already on the field, even if the palm pins its source.
  for (const t of world.telegraphs.active) {
    if (!t.cancelled && t.strikeTick <= world.tick + film.last + FILM_GRACE) t.committed = true;
  }
}

export function cancelFilm(world: World, id: number): void {
  const film = world.films?.find(f => f.id === id);
  if (film) film.last = Math.min(film.last, world.tick + SKILL_FILMS[film.skill]!.home);
}

export function stepFilms(world: World): void {
  const list = world.films;
  if (!list) return;
  let keep = 0;
  // Local consumes the preceding tick. Retain the tail for staggered attack starts too.
  if (world.phase !== "victory" && world.phase !== "defeat")
    for (const f of list) if (world.tick <= f.last + FILM_GRACE + FILM_SPREAD) list[keep++] = f;
  list.length = keep;
  if (!keep) delete world.films;
}

export function filmAt(world: World, seat: number, tick: number, tail = 0): boolean {
  return world.films?.some(f => f.seat === seat && tick >= f.first && tick <= f.last + tail) ?? false;
}

/** The stagger affects the start only. Never retime a telegraph, or delay movement. */
export function filmSafe(world: World, seat: number, tick = world.tick, attacker?: BeastState): boolean {
  return !!world.films && filmAt(world, seat, tick, FILM_GRACE + (attacker ? (attacker.slot * 17) % FILM_SPREAD : 0));
}

export function canStartAttack(world: World, beast: BeastState): boolean {
  return !world.films || world.seats.some(s => s.downUntil <= world.tick && !filmSafe(world, s.seat, world.tick, beast));
}
