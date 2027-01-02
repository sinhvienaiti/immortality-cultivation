/** Who says what on the road, and when. Pure: the lines come in, seconds come in, one line at a time goes out. */
import { RngStream } from "../../kit/platform/rng";
import type { LINES, SCENES, Who } from "../data/talk";

export type Moment = "see" | "near" | "far" | "road" | "idle" | "fall" | "rise" | "slain" | "hurt" | "trapped" | "jumped" | "drop" | "toss" | "gift" | "missed" | "slap" | "drink" | "trip" | "won" | "caught";
export interface Said { readonly who: Who; readonly text: string; readonly ms: number; /** Cuts in on the others. */ readonly cut: boolean }
/** What the road looks like now. */
export interface Road {
  readonly metres: number;
  /** The other one is in the picture. */
  readonly seen: boolean;
  /** The player runs as the bandit. */
  readonly flee: boolean;
  readonly running: boolean;
  /** The caret is on a coloured word, or the next word is one: nobody starts a chat now. */
  readonly busy: boolean;
}
export type Chatter = "some" | "often";

/** Milliseconds of quiet after a line before the next unasked one, before the next small remark, and between two laughs at a fall. */
const QUIET = { some: { road: [13_000, 20_000], remark: 5_500, fall: 4_200 }, often: { road: [5_500, 9_000], remark: 2_200, fall: 2_600 } } as const;
/** Cut in on whoever is talking. */
const URGENT: ReadonlySet<Moment> = new Set(["fall", "trapped", "hurt", "slap", "trip", "won", "caught"]);
/** How near is at his heels, in metres, and how long nobody types before they wonder. */
const HEELS_M = 11;
const STILL_MS = 6_000;
/** A moment that waited longer than this has passed. */
const STALE_MS = 2_500;

export const lasts = (text: string) => Math.min(3_800, Math.max(1_600, 1_100 + 55 * text.length));
type Turn = readonly [Who, string];

export class Director {
  private readonly rng: RngStream;
  /** The lines of each pool in turn: one is picked from the half heard longest ago and goes to the back. */
  private readonly bags = new Map<readonly unknown[], number[]>();
  private line: Turn[] = [];
  private cut = false;
  private nextAt = 0;
  private endAt = 0;
  private roadAt = 4_000;
  private fellAt = -Infinity;
  private sawAt = -Infinity;
  private seen = false;
  private near = false;
  private stillSince: number | null = null;
  private wait: { readonly moment: Moment; readonly at: number } | null = null;
  chatter: Chatter = "some";

  constructor(private readonly lines: typeof LINES, private readonly scenes: typeof SCENES, seed: number) { this.rng = new RngStream(seed); }

  /** A new page: what was being said is over, the bags stay. */
  reset(): void {
    this.line = [];
    this.nextAt = this.endAt = 0;
    this.roadAt = 4_000;
    this.fellAt = this.sawAt = -Infinity;
    this.seen = this.near = false;
    this.stillSince = null;
    this.wait = null;
  }

  tell(moment: Moment, now: number): void {
    if (moment === "fall" || moment === "trapped" || moment === "hurt" || moment === "trip") {
      if (now - this.fellAt < QUIET[this.chatter].fall) return;
      this.fellAt = now;
    }
    if (URGENT.has(moment)) this.start(moment, now);
    else if (this.wait === null || now - this.wait.at > 600) this.wait = { moment, at: now };
  }

  /** The line that starts now, if any. */
  tick(now: number, road: Road): Said | null {
    this.watch(now, road);
    if (this.line.length === 0 && this.wait !== null) {
      const { moment, at } = this.wait;
      if (now - at > STALE_MS) this.wait = null;
      else if (!road.busy && now >= this.endAt + (moment === "see" ? 300 : QUIET[this.chatter].remark)) { this.wait = null; this.start(moment, now); }
    }
    if (this.line.length === 0 && road.running && !road.busy && now >= this.roadAt && now >= this.endAt + QUIET[this.chatter].remark) {
      this.start(road.flee ? (road.seen ? "near" : "far") : road.metres <= HEELS_M ? "near" : road.seen ? "road" : "far", now, road.flee);
    }
    const turn = this.line[0];
    if (turn === undefined || now < this.nextAt) return null;
    this.line.shift();
    const ms = lasts(turn[1]);
    // An answer comes while the question still hangs in the air.
    this.nextAt = now + ms * 0.62;
    this.endAt = now + ms;
    const [from, to] = QUIET[this.chatter].road;
    this.roadAt = this.endAt + this.rng.int(from, to);
    const { cut } = this;
    this.cut = false;
    return { who: turn[0], text: turn[1], ms, cut };
  }

  private watch(now: number, road: Road): void {
    if (road.running) this.stillSince = null;
    else if (this.stillSince === null) this.stillSince = now;
    else if (now - this.stillSince > STILL_MS) { this.stillSince = now + 9_000; this.tell("idle", now); }
    if (!road.running) return;
    if (road.seen && !this.seen && now - this.sawAt > 9_000) { this.sawAt = now; if (!road.flee) this.tell("see", now); }
    this.seen = road.seen;
    const near = road.metres <= HEELS_M;
    if (near && !this.near && !road.flee) this.tell("near", now);
    this.near = near;
  }

  private start(moment: Moment, now: number, flee = false): void {
    this.line = this.cast(moment, flee);
    this.cut = URGENT.has(moment);
    // The last scene is set first: he springs, she is caught.
    this.nextAt = now + (moment === "won" || moment === "caught" ? 1_300 : 0);
  }

  private cast(moment: Moment, flee: boolean): Turn[] {
    const { hero, thief, lady } = this.lines;
    const H = (pool: readonly string[]): Turn => ["hero", this.draw(pool)];
    const T = (pool: readonly string[]): Turn => ["thief", this.draw(pool)];
    const L = (pool: readonly string[]): Turn => ["lady", this.draw(pool)];
    const scene = (from: readonly (readonly Turn[])[]): Turn[] => [...this.draw(from)];
    const odds = (p: number) => this.rng.float() < p;
    const one = (...turns: (() => Turn)[]): Turn[] => [turns[this.rng.int(0, turns.length - 1)]!()];
    switch (moment) {
      case "see": return odds(0.25) ? scene(this.scenes.see) : odds(0.2) ? [T(thief.seen), H(hero.see)] : [H(hero.see), T(thief.answer), ...(odds(0.35) ? [L(lady.see)] : [])];
      case "near": return odds(0.3) && !flee ? scene(this.scenes.near) : odds(0.5) ? [H(hero.near), T(thief.near)] : one(() => T(thief.near), () => L(lady.near), () => H(hero.near));
      case "far": return flee ? (odds(0.6) ? [T(thief.free)] : scene(this.scenes.road)) : odds(0.35) ? scene(this.scenes.far) : one(() => H(hero.far), () => T(thief.far), () => L(lady.far));
      case "road": return odds(0.4) ? scene(this.scenes.road) : odds(0.5) ? [H(hero.see), T(thief.answer)] : one(() => T(thief.road), () => L(lady.road));
      case "idle": return one(() => T(thief.idle), () => H(hero.idle), () => L(lady.idle));
      // He always has the first word when the swordsman is on the ground.
      case "fall": return odds(0.3) ? scene(this.scenes.fall) : [T(thief.fall), ...(odds(0.3) ? [H(hero.fall)] : odds(0.35) ? [L(lady.fall)] : [])];
      case "rise": return odds(0.6) ? [H(hero.rise)] : [L(lady.rise)];
      case "slain": return one(() => H(hero.foe), () => T(thief.slain), () => L(lady.foe));
      case "hurt": return odds(0.6) ? [T(thief.hurt), ...(odds(0.35) ? [H(hero.hurt)] : [])] : [H(hero.hurt), L(lady.hurt)];
      case "trapped": return [T(thief.trapped), ...(odds(0.45) ? [H(hero.trapped)] : odds(0.4) ? [L(lady.trapped)] : [])];
      case "jumped": return [H(hero.jumped)];
      case "drop": return odds(0.55) ? [T(thief.drop)] : [L(lady.trap)];
      case "toss": return [L(lady.toss), ...(odds(0.5) ? [T(thief.tossed)] : [])];
      case "gift": return odds(0.65) ? [H(hero.gift)] : [L(lady.gift)];
      case "missed": return odds(0.5) ? [H(hero.missed)] : [L(lady.missed)];
      case "slap": return [T(thief.hit)];
      case "drink": return [H(hero.drink), ...(odds(0.5) ? [T(thief.drunk)] : odds(0.4) ? [L(lady.drink)] : [])];
      case "trip": return odds(0.3) ? scene(this.scenes.trip) : [T(thief.trip), ...(odds(0.5) ? [H(hero.mock)] : odds(0.5) ? [L(lady.trip)] : [])];
      case "won": case "caught": return [odds(0.5) ? L(lady.win) : H(hero.win), T(thief.down)];
    }
  }

  private draw<T>(pool: readonly T[]): T {
    let bag = this.bags.get(pool);
    if (bag === undefined) this.bags.set(pool, bag = pool.map((_, i) => i).map((i) => [this.rng.float(), i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i));
    const next = bag.splice(this.rng.int(0, Math.ceil(bag.length / 2) - 1), 1)[0]!;
    bag.push(next);
    return pool[next]!;
  }
}
