import type { WebGLRenderer } from "three";
import type { SettingsV1 } from "../app/storage";
import type { ScreenPoint } from "../app/contracts";
import type { LocalState, Quality, World } from "../content/types";
import { uToM } from "../sim/fixed";
import { STYLE } from "../kit/feedback/numbers";
import type { Overlay, Renderer3D } from "./renderer";
import { DamageAtlas, FALL_S, SPARK_S, tintOf, type Tint } from "./damage-atlas";
import { GOLD, SWORD } from "./damage-glyphs";

export type WordLayout = { film?: boolean; slots: readonly Rect[]; extras: readonly Rect[]; pouch: readonly Rect[] };
type Mode = SettingsV1["damageNumbers"];
type Rect = { x: number; y: number; w: number; h: number };
export const NUMBER_CAP: Record<Quality, number> = { low: 20, medium: 40, high: 64, ultra: 64 };
/** Big numbers standing at once, and gold ones among them. */
export const PACK_CAP: Record<Quality, number> = { low: 6, medium: 9, high: 12, ultra: 12 };
export const GOLD_CAP = 3;
export const enum Kind {
  Small,
  Skill,
  Burn,
  Hurt,
  Block,
  Heal,
  Total,
  Pack,
}
const IVORY = 0xfdf6e3;
export const MERGE_SECONDS = 0.35;
/** Foes this close, struck this soon after each other, share one big number. */
export const PACK_M = 2.5,
  PACK_SECONDS = 0.15;
/** A foe's own number inside a pack: thrown out, read in passing, gone. */
export const SPARK_LIFE = 0.35;
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const out3 = (t: number) => 1 - (1 - t) ** 3;
/** Codes in damage-glyphs.ts order. */
const DOT = 10, K = 11, M = 12, TIMES = 13, MINUS = 14, PLUS = 15, BLOCK = 16;
/** Painted digits lean and nest: neighbours share this much of a digit height, the torn set more than the cast one. */
const NEST = 0.26,
  NEST_GOLD = 0.2;
const RISE = -0.105;

/** Six elements, ivory, and room for custom lab colours. One tally per pooled pack or release. */
export class ElementDamage {
  private readonly colors = new Uint32Array(16);
  private readonly sums = new Float64Array(this.colors.length);
  private used = 0;
  private leader = 0;
  reset() {
    this.used = this.leader = 0;
    this.sums.fill(0);
  }
  add(color: number, amount: number) {
    let i = 0;
    while (i < this.used && this.colors[i] !== color) i++;
    if (i === this.colors.length) return this.colors[this.leader]!;
    if (i === this.used) this.colors[this.used++] = color;
    this.sums[i]! += amount;
    if (this.sums[i]! > this.sums[this.leader]!) this.leader = i;
    return this.colors[this.leader]!;
  }
}

export class DamageRow {
  live = false;
  target = 0;
  cast = 0;
  kind = Kind.Small;
  rank = 0;
  priority = 0;
  firstFrame = true;
  newBeat = true;
  mergeAge = 0;
  value = 0;
  count = 0;
  previous = 0;
  age = 0;
  idle = 0;
  life = 0;
  order = 0;
  crit = false;
  killed = false;
  tint: Tint = tintOf(IVORY);
  wx = 0;
  wy = 0;
  wz = 0;
  x = 0;
  y = 0;
  width = 0;
  height = 0;
  /** Digit height in px now, and how far it stands above its rest size. */
  size = 0;
  pop = 1;
  shift = 0;
  alpha = 0;
  turn = 0;
  /** White heat of the face 0–1; the sheen's and the breaking edge's place along the number (99: none). */
  heat = 0;
  sheen = 99;
  front = 99;
  gold = false;
  visible = false;
  seed = 0;
  pack: Pack | null = null;
  slot = -1;
  readonly codes = new Uint8Array(20);
  readonly offsets = new Float32Array(20);
  length = 0;
  suffix = 0;
  units = 0;
  private glyph(code: number) {
    const g = (this.gold ? GOLD : SWORD)[code] ?? SWORD[code]!, scale = this.length >= this.suffix ? 0.62 : 1;
    this.codes[this.length] = code;
    // The point stands free on both sides, or 12.4K reads as 124K.
    const point = code === DOT ? 0.1 : 0;
    this.offsets[this.length++] = this.units + (g[3] * 0.5 + point) * scale;
    this.units += (g[3] + point - (this.gold ? NEST_GOLD : NEST) * (point || code === MINUS || code === PLUS ? 0.3 : 1)) * scale;
  }
  private integer(n: number) {
    let div = 1;
    while (div * 10 <= n) div *= 10;
    for (; div >= 1; div /= 10) this.glyph(Math.floor(n / div) % 10);
  }
  // The raw sum never goes through the compact representation.
  label(n: number, simple: boolean) {
    this.length = this.units = 0;
    this.suffix = 20;
    if (this.kind === Kind.Block) this.glyph(BLOCK);
    else {
      if (this.kind === Kind.Hurt || this.kind === Kind.Heal) this.glyph(this.kind === Kind.Hurt ? MINUS : PLUS);
      if (n < 10000) this.integer(n);
      else {
        const million = n >= 999950,
          tenths = Math.round(n / (million ? 100000 : 100));
        this.integer(Math.floor(tenths / 10));
        if (tenths % 10) {
          this.glyph(DOT);
          this.glyph(tenths % 10);
        }
        this.glyph(million ? M : K);
      }
      if (!simple && this.kind === Kind.Total) {
        this.suffix = this.length;
        this.units += 0.16;
        this.glyph(TIMES);
        this.integer(this.count);
      }
    }
    this.units += (this.gold ? NEST_GOLD : NEST) * (this.length > this.suffix ? 0.62 : 1);
  }
  rolling(reduced: boolean) {
    return reduced || this.idle >= 0.09
      ? this.value
      : Math.round(this.value - (this.value - this.previous) * (1 - this.idle / 0.09) ** 3);
  }
  /** Digits strike one after another, left to right: 1 as a digit lands, 0 at rest. */
  landing(_i: number) {
    return 0;
  }
  /** The breath: a slow small wave through the digits, in digit heights. */
  bob(_i: number) {
    return 0;
  }
  protected box() {
    const c = Math.cos(this.turn), s = Math.abs(Math.sin(this.turn));
    const w = this.size * this.units, h = this.size;
    this.width = w * c + h * s;
    this.height = h * c + w * s;
  }
  pose(scale: number, simple: boolean, reduced: boolean) {
    const total = this.kind === Kind.Total, elapsed = Math.max(0, this.age), beat = this.idle, inPack = this.pack !== null && !simple;
    let px = 24;
    if (!simple) {
      if (total) px = 70;
      else if (this.kind === Kind.Burn) px = 22;
      else if (this.kind >= Kind.Hurt) px = 36;
      else if (this.kind === Kind.Skill) px = 26;
    }
    this.pop = 1;
    this.heat = 0;
    this.sheen = this.front = 99;
    if (!reduced) {
      const strike = out3(clamp(elapsed / 0.12));
      this.pop += (total ? 0.6 : 0.4) * (1 - strike);
      this.heat = clamp(1 - elapsed / 0.1);
      if (!simple && total) {
        // Each beat swells the sum; the last one, with nothing behind it, lands once more.
        if (this.previous > 0 && beat < 0.2) this.pop = Math.max(this.pop, 1 + 0.12 * clamp(1 - beat / 0.12));
        if (beat >= 0.2) this.pop = 1 + 0.22 * (1 - out3(clamp((beat - 0.2) / 0.16)));
        this.heat = Math.max(this.heat, 0.5 * clamp(1 - beat / 0.07), beat >= 0.2 ? 0.8 * clamp(1 - (beat - 0.2) / 0.1) : 0);
        if (beat >= 0.2 && beat < 0.42) this.sheen = ((beat - 0.2) / 0.2 - 0.5) * (this.units + 0.8);
      }
    }
    this.size = Math.max(simple ? 16 : 20, px * scale) * this.pop;
    this.turn = total ? -0.045 : this.kind >= Kind.Hurt || simple ? 0 : -0.06;
    this.alpha = clamp((this.life - beat) / 0.12) * clamp(0.7 + elapsed * 6);
    // The outer ring is quieter than the inner one, and both than the big number.
    if (inPack) {
      this.alpha *= this.slot < INNER ? 0.9 : 0.72;
      if (this.slot >= INNER) this.size *= 0.9;
    }
    this.label(this.rolling(reduced || simple), simple);
    if (total && !reduced && this.life - beat < FALL_S) {
      this.alpha = 1;
      this.front = ((beat - this.life) / FALL_S + 0.5) * (this.units + 0.9) + 0.0;
    }
    this.box();
  }
}

/** One big number for a crowd, or for a foe that stands alone. It counts every blow its members take. */
export class Pack extends DamageRow {
  readonly members = new Int32Array(128);
  readonly damage = new ElementDamage();
  private readonly positions = new Float64Array(this.members.length * 3);
  private sumX = 0;
  private sumY = 0;
  private sumZ = 0;
  private slide = 0;
  drawX = 0;
  drawY = 0;
  drawZ = 0;
  n = 0;
  dead = 0;
  spread = 0;
  /** Seconds since it began to break, −1 while it stands. */
  fall = -1;
  cutAge = -1;
  split = 0;
  slope = 0.62;
  sweep = 9;
  ghost = 0;
  ghostSize = 0;
  quiet = false;
  wantsGold = false;
  taken = 0;
  /** Middle of the crowd on screen, and how far the number stands from it (shares of the screen's height). */
  ax = 0;
  ay = 0;
  ox = 0;
  oy = 0;
  side = 0;
  settled = false;
  rest = 0;
  private stiff = false;
  begin(target: number, cast: number, rank: number, seed: number) {
    this.damage.reset();
    this.sumX = this.sumY = this.sumZ = this.slide = 0;
    this.live = this.firstFrame = this.newBeat = true;
    this.kind = Kind.Pack;
    this.target = target;
    this.cast = cast;
    this.rank = rank;
    this.seed = seed;
    this.n = this.dead = this.value = this.previous = this.count = this.age = this.idle = this.spread = this.taken = this.rest = 0;
    this.split = this.ghost = this.ox = this.oy = this.side = 0;
    this.fall = this.cutAge = -1;
    this.sweep = 9;
    this.crit = this.gold = this.wantsGold = this.killed = this.settled = this.visible = false;
  }
  has(serial: number) {
    for (let i = 0; i < this.n; i++) if (this.members[i] === serial) return true;
    return false;
  }
  join(serial: number, x: number, y: number, z: number) {
    let i = 0;
    while (i < this.n && this.members[i] !== serial) i++;
    const k = i * 3, pos = this.positions;
    if (i === this.n) {
      if (i >= this.members.length) return;
      this.members[this.n++] = serial;
      // Only the first contact determines grouping. A knockback must not pull in another crowd.
      const share = 1 / this.n, dx = x - this.wx, dz = z - this.wz;
      if (this.n > 1) this.spread = Math.max(this.spread, Math.sqrt(dx * dx + dz * dz) * (1 - share));
      this.wx += dx * share;
      this.wy += (y - this.wy) * share;
      this.wz += dz * share;
    } else {
      if (pos[k] === x && pos[k + 1] === y && pos[k + 2] === z) return;
      this.sumX -= pos[k]!;
      this.sumY -= pos[k + 1]!;
      this.sumZ -= pos[k + 2]!;
    }
    pos[k] = x;
    pos[k + 1] = y;
    pos[k + 2] = z;
    this.sumX += x;
    this.sumY += y;
    this.sumZ += z;
    if (this.firstFrame) {
      this.drawX = this.sumX / this.n;
      this.drawY = this.sumY / this.n;
      this.drawZ = this.sumZ / this.n;
    } else this.slide = 0.12;
  }
  follow(dt: number) {
    if (this.slide <= 0) return;
    const t = Math.min(1, dt / this.slide);
    this.drawX += (this.sumX / this.n - this.drawX) * t;
    this.drawY += (this.sumY / this.n - this.drawY) * t;
    this.drawZ += (this.sumZ / this.n - this.drawZ) * t;
    this.slide -= dt;
  }
  /** Seconds after the last blow before the number goes. */
  get hold() {
    return this.killed ? 0.4 : this.gold || this.rank >= 3 ? 0.9 : 0.62;
  }
  override landing(i: number) {
    return this.stiff ? 0 : 1 - out3(clamp((this.age - i * 0.014) / 0.11));
  }
  override bob(i: number) {
    return this.stiff ? 0 : 0.014 * Math.sin((this.age * 0.55 - i * 0.13) * Math.PI * 2);
  }
  /** `mean`: shown health of an ordinary foe now. A blow worth one foe is small, a dozen foes at once is as large as it gets. */
  posePack(scale: number, mean: number, reduced: boolean) {
    const t = Math.max(0, this.age), beat = this.idle, weight = clamp(Math.log2(1 + this.value / Math.max(1, mean)) / Math.log2(13));
    this.stiff = this.quiet = reduced;
    // 58–110 px by weight, a lone foe's scratch a little less; gold a third larger, never past 122.
    const plain = this.n < 2 && this.rank < 2 ? 46 + 64 * weight : 58 + 52 * weight;
    const px = (this.gold ? Math.min(122, 14 + plain * 1.22) : plain) * scale;
    this.rest = this.rest ? this.rest + (px - this.rest) * 0.3 : px;
    this.pop = 1;
    this.heat = this.ghost = this.split = 0;
    this.sheen = this.front = 99;
    this.turn = this.gold ? RISE * 1.15 : RISE;
    this.alpha = 1;
    this.label(this.rolling(reduced), false);
    const half = this.units * 0.5 + 0.45;
    if (reduced) {
      this.alpha = clamp(t / 0.08) * (this.fall < 0 ? 1 : clamp(1 - this.fall / 0.15));
    } else {
      this.pop += 0.6 * (1 - out3(clamp(t / 0.12)));
      if (this.count > 1 && t > 0.1) this.pop = Math.max(this.pop, 1 + 0.12 * clamp(1 - beat / 0.12));
      this.heat = Math.max(clamp(1.15 - t / 0.09), 0.6 * clamp(1 - this.sweep / 0.05) * clamp(t / 0.1), 0.1 * clamp((this.count - 6) / 20));
      if (t < 0.13) {
        this.ghost = 0.3 * (1 - t / 0.13);
        this.ghostSize = this.rest * (2.6 - 1.3 * out3(clamp(t / 0.13)));
      }
      if (this.sweep < 0.17) this.sheen = (this.sweep / 0.15) * (half * 2 + 0.5) - half - 0.25;
      if (this.cutAge >= 0) this.split = out3(clamp((this.cutAge - 0.03) / 0.34));
      if (this.fall >= 0) this.front = (this.fall / FALL_S) * (half * 2 + 0.5) - half - 0.35;
      if (this.gold && t < 0.085) {
        // Recoil: the blow shoves the number for the first frames.
        const kick = 1 - t / 0.085;
        this.turn += 0.05 * kick * Math.sin(t * 190);
      }
    }
    this.size = this.rest * this.pop;
    this.box();
  }
}

// Candidate offsets are in digit heights. Try the last fit first to
// prevent rows from shuffling when a neighbouring label disappears.
const steps = [0, -0.9, 0.9, -1.5, 1.5, 0, 0, -1, -1, 1, 1];
const sides = [0, 0, 0, 0, 0, -1.5, 1.5, -1, 1, -1, 1];
/** Where a pack's small numbers land: two loose rings round the big one. */
const INNER = 11, SLOTS = 26;
export class DamageNumbers implements Overlay {
  readonly rows = Array.from({ length: 64 }, () => new DamageRow());
  /** Standing and breaking big numbers. */
  readonly packs = Array.from({ length: 20 }, () => new Pack());
  /** Shown health of an ordinary foe now: the measure of a big number (damage-compile.ts keeps it). */
  meanHp = 300;
  private readonly screen: ScreenPoint = { x: 0, y: 0, visible: false };
  private readonly hero: ScreenPoint = { x: 0, y: 0, visible: false };
  private disposed = false;
  private readonly remove: () => void;
  private readonly atlas?: DamageAtlas;
  private readonly placed: DamageRow[] = [];
  private readonly keep: Rect[] = [];
  private readonly heroBox = { x: 0, y: 0, w: 0, h: 0 };
  /** Heads of bosses and generals, in metres; big numbers stand beside them. */
  private readonly guards = Array.from({ length: 4 }, () => ({ x: 0, y: 0, z: 0, r: 0, box: { x: 0, y: 0, w: 0, h: 0 } }));
  private guarded = 0;
  private readonly zones: Rect[] = [];
  private words = 0;
  private cacheAge = 1;
  private hasWordLayout = false;
  private lastW = 0;
  private lastH = 0;
  private hx = 0;
  private hz = 0;
  private lastHp = -1;
  private down = false;
  private sequence = 0;
  private mode: Mode = "full";
  private reduced = false;
  private scale = 1;
  private layoutOf?: () => WordLayout | null;
  /** Small numbers, sums and the hero's own; big numbers are counted by standing(). */
  live = 0;
  dropped = 0;
  limit = 64;
  constructor(
    private readonly renderer: Renderer3D,
    private readonly capacity = 64,
  ) {
    this.limit = this.room();
    if (typeof Image !== "undefined" && typeof document !== "undefined") this.atlas = new DamageAtlas(renderer.quality === "low", renderer.stage?.renderer);
    this.remove = renderer.addOverlay(this);
  }
  async warm(gl: WebGLRenderer) {
    await this.atlas?.warm(gl);
  }
  textureBytes() {
    return this.atlas?.bytes() ?? 0;
  }
  drawCalls() {
    return this.live || this.standing() ? 1 : 0;
  }
  debugPoolCounts() {
    return { live: this.live + this.standing(), capacity: this.limit + this.packs.length, kind: "pool" as const };
  }
  /** The tier's cap covers both kinds: what the big numbers may take is kept free. */
  private room() {
    const q = this.renderer.quality;
    return Math.min(this.capacity, (NUMBER_CAP[q] ?? 64) - (PACK_CAP[q] ?? 12));
  }
  private standing() {
    let n = 0;
    for (let i = 0; i < this.packs.length; i++) if (this.packs[i]!.live) n++;
    return n;
  }
  clear() {
    for (const r of this.rows) {
      r.live = r.visible = false;
      r.pack = null;
    }
    for (const p of this.packs) p.live = p.visible = false;
    this.live = this.sequence = this.dropped = this.guarded = 0;
    this.lastHp = -1;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.remove();
    this.atlas?.dispose();
    this.clear();
  }
  configure(mode: Mode, reduced = false, scale = 1, words?: () => WordLayout | null) {
    if (mode !== this.mode) this.clear();
    this.mode = mode;
    this.reduced = reduced;
    this.scale = scale;
    this.layoutOf = words;
    this.limit = this.room();
    while (this.live > this.limit) {
      const r = this.weakest();
      if (!r) break;
      this.free(r);
    }
  }
  private free(r: DamageRow) {
    r.live = r.visible = false;
    if (r.pack && r.slot >= 0) r.pack.taken &= ~(1 << r.slot);
    r.pack = null;
    r.slot = -1;
    this.live--;
  }
  private weakest(protectHurt = false) {
    let w: DamageRow | undefined;
    for (let i = 0; i < 64; i++) {
      const r = this.rows[i]!;
      if (
        r.live && (!protectHurt || r.kind !== Kind.Hurt) &&
        (!w ||
          r.priority < w.priority ||
          (r.priority === w.priority && (r.value < w.value || (r.value === w.value && r.order < w.order))))
      )
        w = r;
    }
    return w;
  }
  show(
    target: number,
    amount: number,
    x: number,
    y: number,
    z: number,
    tier: number,
    style: number = STYLE.normal,
    cast = 0,
    kind = Kind.Small,
    element = IVORY,
    rank = 0,
    kill = false,
    delay = 0,
    hits = 1,
  ) {
    if (this.mode === "off" || (amount <= 0 && kind !== Kind.Block)) return false;
    const simple = this.mode === "simple",
      total = kind === Kind.Total;
    if (simple && total) return false;
    if (simple && kind <= Kind.Burn) kind = Kind.Small;
    const crit = !simple && style === STYLE.crit && kind !== Kind.Burn;
    const priority = kind === Kind.Hurt ? 7 : kind === Kind.Block ? 6 : total ? 5 : rank >= 3 ? 4 : rank === 2 ? 3 : crit || tier >= 4 || kind >= Kind.Hurt ? 2 : 0;
    // The big number first: it must count this blow even when the small one finds no room.
    const pack = !simple && kind <= Kind.Skill ? this.gather(target, amount, x, y, z, cast, kind, element, rank, crit, kill) : null;
    let free: DamageRow | undefined,
      row: DamageRow | undefined;
    for (let i = 0; i < 64; i++) {
      const r = this.rows[i]!;
      if (!r.live) {
        free ??= r;
        continue;
      }
      if (total && r.kind === Kind.Total && r.target === target && r.cast !== cast) {
        this.free(r);
        free ??= r;
        continue;
      }
      if (
        r.target === target &&
        r.cast === cast &&
        r.kind === kind &&
        (total || (kind !== Kind.Burn && r.mergeAge <= (kind === Kind.Heal ? 0.5 : MERGE_SECONDS) + 1e-8)) &&
        (!row || r.order > row.order)
      )
        row = r;
    }
    if (!row) {
      if (this.live >= this.limit) {
        free = this.weakest(kind !== Kind.Hurt);
        this.dropped++;
        // The crowd's number still tells the blow.
        if (!free) return pack !== null;
        if (free.priority > priority || (free.priority === priority && free.value > amount)) return pack !== null;
        this.free(free);
      }
      this.live++;
      row = free!;
      row.live = true;
      row.kind = kind;
      row.target = target;
      row.cast = cast;
      row.firstFrame = true;
      row.age = -(this.reduced || simple ? 0 : delay);
      row.rank = row.idle = row.count = row.value = row.shift = row.priority = 0;
      row.crit = row.killed = row.visible = false;
      row.slot = -1;
      row.pack = null;
    }
    const r = row;
    if (pack !== r.pack) {
      if (r.pack && r.slot >= 0) r.pack.taken &= ~(1 << r.slot);
      r.pack = pack;
      r.slot = -1;
    }
    // A burst of packets can arrive in one frame. Keep the value from
    // before that burst, and advance even when there is a hit every frame.
    this.beat(r, amount, total);
    r.count = total ? hits : r.count + hits;
    r.order = r.seed = ++this.sequence;
    r.priority = Math.max(r.priority, priority);
    r.crit ||= crit;
    r.killed ||= kill && !simple;
    r.rank = Math.max(r.rank, rank);
    r.tint = tintOf(element);
    r.wx = x;
    r.wy = y;
    r.wz = z;
    r.mergeAge = 0;
    r.life = simple ? 0.45 : total ? 1.4 : pack ? SPARK_LIFE : r.crit || rank >= 3 ? 0.9 : kind === Kind.Small || kind === Kind.Burn ? 0.45 : 0.6;
    return true;
  }
  private beat(r: DamageRow, amount: number, total = false) {
    // Everything that lands in a number's first frame belongs to its first look.
    const next = total ? amount : r.value + amount;
    if (!r.value || r.firstFrame) r.previous = next;
    else if (!r.newBeat) r.previous = Math.max(r.rolling(this.reduced), r.value - Math.floor((r.value - r.previous) * 0.5));
    r.value = next;
    r.idle = 0;
    r.newBeat = true;
  }
  private drop(p: Pack) {
    p.live = p.visible = false;
    for (let j = 0; j < 64; j++) if (this.rows[j]!.pack === p) this.rows[j]!.pack = null;
  }
  /** Finds the big number this blow belongs to, or starts one. */
  private gather(target: number, amount: number, x: number, y: number, z: number, cast: number, kind: Kind, element: number, rank: number, crit: boolean, kill: boolean) {
    let pack: Pack | null = null, best = Infinity, spare: Pack | null = null, standing = 0, least: Pack | null = null;
    for (let i = 0; i < this.packs.length; i++) {
      const p = this.packs[i]!;
      if (!p.live) {
        spare ??= p;
        continue;
      }
      if (p.fall >= 0 || p.cutAge >= 0) continue;
      standing++;
      if (!least || p.rank < least.rank || (p.rank === least.rank && p.value < least.value)) least = p;
      if (rank >= 2 || p.rank >= 2) {
        // Elites, generals and bosses keep a number of their own.
        if (p.target === target && (p.cast === cast || p.idle <= MERGE_SECONDS + 1e-8)) {
          pack = p;
          best = -1;
        }
        continue;
      }
      // One cast keeps adding to its number for as long as that stands; another cast only joins in the same instant.
      if (p.cast !== cast && p.idle > PACK_SECONDS + 1e-8) continue;
      // A foe thrown clear by the first blow is still counted with its crowd.
      const dx = x - p.wx, dz = z - p.wz, d = p.cast === cast && p.has(target) ? -1 : Math.sqrt(dx * dx + dz * dz);
      if (d < best && d <= PACK_M + Math.min(1, p.spread * 0.5)) {
        best = d;
        pack = p;
      }
    }
    if (!pack) {
      if (standing >= (PACK_CAP[this.renderer.quality] ?? 12)) {
        if (!least || least.rank > rank || least.value > amount) return null;
        if (least.firstFrame) {
          // Not drawn yet: its foes keep their small numbers.
          this.drop(least);
          spare = least;
        } else least.fall = 0;
      }
      if (!spare) return null;
      pack = spare;
      pack.begin(target, cast, rank, ++this.sequence);
      pack.wx = x;
      pack.wy = y;
      pack.wz = z;
    }
    const p = pack;
    p.join(target, x, y, z);
    if (kill) p.dead++;
    // Restart the sheen on a beat, but let a fast chain finish the one it is showing.
    if (p.count > 0 && p.sweep > 0.16) p.sweep = 0;
    this.beat(p, amount);
    p.count++;
    p.order = ++this.sequence;
    p.tint = tintOf(p.damage.add(element, amount));
    if (kind === Kind.Skill) p.cast = cast;
    p.crit ||= crit;
    p.wantsGold ||= crit && !p.gold;
    p.killed = p.dead >= p.n && (p.n >= 3 || p.rank >= 2);
    return p;
  }
  /**
   * A fast, clean word makes every blow of its cast a crit. Gold stays an accent: the strongest number of the cast
   * wears it, another only when it hits half as hard again, three on screen at most; the rest keep their element.
   */
  private crown() {
    let gold = 0;
    for (let i = 0; i < this.packs.length; i++) if (this.packs[i]!.live && this.packs[i]!.gold && this.packs[i]!.fall < 0) gold++;
    while (gold < GOLD_CAP) {
      let best: Pack | null = null, power = 0;
      for (let i = 0; i < this.packs.length; i++) {
        const p = this.packs[i]!;
        if (!p.live || !p.wantsGold || p.fall >= 0 || p.cutAge >= 0) continue;
        const own = p.value * (1 + p.rank);
        let top = 0;
        for (let j = 0; j < this.packs.length; j++) {
          const q = this.packs[j]!;
          if (q.live && q.gold && q.fall < 0 && q.cast === p.cast) top = Math.max(top, q.value * (1 + q.rank));
        }
        if (own > top * 1.5 && own > power) {
          best = p;
          power = own;
        }
      }
      if (!best) break;
      best.gold = true;
      best.wantsGold = false;
      gold++;
    }
    for (let i = 0; i < this.packs.length; i++) this.packs[i]!.wantsGold = false;
  }
  player(local: LocalState) {
    this.hx = uToM(local.x);
    this.hz = uToM(local.z);
    if (this.lastHp > 0 && !this.down && !local.down && local.hp > this.lastHp)
      this.show(-3, local.hp - this.lastHp, this.hx, 1, this.hz, 0, 0, 0, Kind.Heal, 0x85ffcf);
    this.down = local.down;
    this.lastHp = local.hp;
  }
  /** Where bosses and generals stand now: a crowd's number never lies over them. */
  guard(world: World) {
    this.guarded = 0;
    const list = world.beasts?.list;
    if (!list || this.mode !== "full") return;
    for (let i = 0; i < list.length && this.guarded < this.guards.length; i++) {
      const b = list[i]!;
      if (!b.alive || !(b.boss || b.general)) continue;
      const g = this.guards[this.guarded++]!;
      g.x = uToM(b.x);
      g.z = uToM(b.z);
      g.y = b.boss ? 2.2 : 1.2;
      g.r = b.boss ? 0.095 : 0.058;
    }
  }
  update(dt: number) {
    this.cacheAge += dt;
    for (let i = 0; i < 64; i++) {
      const r = this.rows[i]!;
      if (!r.live) continue;
      // A long loading frame must not swallow the first oversized glyph.
      // The merge window always uses real time, even during the ripple delay.
      r.mergeAge += dt;
      if (!r.firstFrame || dt > 0.05) r.age += dt;
      if ((!r.newBeat || dt > 0.05) && r.age > 0) r.idle += Math.min(r.age, dt);
      r.firstFrame = r.newBeat = false;
      // A finished sum leaves sparks behind for a moment.
      if (r.idle >= r.life + (r.kind === Kind.Total && !this.reduced ? SPARK_S : 0)) this.free(r);
    }
    for (let i = 0; i < this.packs.length; i++) {
      const p = this.packs[i]!;
      if (!p.live) continue;
      p.follow(dt);
      if (!p.firstFrame) {
        p.age += dt;
        p.sweep += dt;
        // The first sheen follows the landing.
        if (p.count === 1 || p.sweep > 5) if (p.age >= 0.1 && p.age - dt < 0.1) p.sweep = 0;
      }
      if (!p.newBeat || dt > 0.05) p.idle += dt;
      p.firstFrame = p.newBeat = false;
      if (p.cutAge >= 0) p.cutAge += dt;
      if (p.fall >= 0) p.fall += dt;
      else if (p.cutAge >= 0.1) p.fall = 0;
      else if (p.cutAge < 0 && p.idle >= p.hold) {
        if (p.killed && !this.reduced) p.cutAge = 0;
        else p.fall = 0;
      }
      if (p.fall >= (this.reduced ? 0.15 : FALL_S + SPARK_S)) {
        this.drop(p);
      }
    }
    this.crown();
  }
  private obstacles(w: number, h: number) {
    const layout = this.layoutOf?.();
    this.hasWordLayout = !!layout;
    if (this.cacheAge >= 0.25 || w !== this.lastW || h !== this.lastH) {
      this.lastW = w;
      this.lastH = h;
      this.cacheAge = 0;
      this.keep.length = 0;
      const doc = this.renderer.canvas?.ownerDocument;
      if (doc)
        for (const el of doc.querySelectorAll<HTMLElement>("[data-keepout], .ic-bq:not(.ic-hud-wings), .kit-learning-frame")) {
          if (layout && el.matches(".ic-wing-slot,.ic-pouch-cell,.ic-bq")) continue;
          const b = el.getBoundingClientRect();
          if (b.width && b.height && b.height < h * 0.9) this.keep.push({ x: b.left, y: b.top, w: b.width, h: b.height });
        }
    }
    this.zones.length = 0;
    if (layout) {
      for (const r of layout.slots) this.zones.push(r);
      for (const r of layout.pouch) this.zones.push(r);
      for (const r of layout.extras) this.zones.push(r);
    }
    for (let i = 0; i < this.keep.length; i++) this.zones.push(this.keep[i]!);
    // Words come first in the list; the hero and the great foes may be brushed only when nothing else is free.
    this.words = this.zones.length;
    if (this.hero.visible) {
      const b = this.heroBox;
      b.w = h * 0.086;
      b.h = h * 0.135;
      b.x = this.hero.x - b.w / 2;
      b.y = this.hero.y - b.h * 0.58;
      this.zones.push(b);
    }
  }
  private guardZones(h: number) {
    for (let i = 0; i < this.guarded; i++) {
      const g = this.guards[i]!, b = g.box;
      this.renderer.project(g.x, g.y, g.z, this.screen);
      if (!this.screen.visible) continue;
      b.w = h * g.r * 1.7;
      b.h = h * g.r * 2;
      b.x = this.screen.x - b.w / 2;
      b.y = this.screen.y - b.h / 2;
      this.zones.push(b);
    }
  }
  private avoid(x: number, y: number, hw: number, hh: number, top: number, bottom: number) {
    // In either direction, advance to the next free interval. No cascading
    // pairwise pushes can send a label back through the typing strip.
    let up = y,
      down = y;
    for (let k = 0; k <= this.zones.length; k++) {
      const a = up,
        b = down;
      for (let i = 0; i < this.zones.length; i++) {
        const r = this.zones[i]!;
        if (x + hw <= r.x || x - hw >= r.x + r.w) continue;
        const lo = r.y - hh,
          hi = r.y + r.h + hh;
        if (up > lo && up < hi) up = lo;
        if (down > lo && down < hi) down = hi;
      }
      if (a === up && b === down) break;
    }
    return up < top ? down : down > bottom || y - up <= down - y ? up : down;
  }
  private place(r: DamageRow, x: number, y: number, w: number, h: number) {
    const hw = r.width * 0.5 + 4;
    const hh = r.height * 0.5 + 4;
    const top = Math.max(h * 0.074, this.renderer.viewInsets?.top ?? 0) + hh;
    const bottom = h - hh - (this.hasWordLayout ? 0 : (this.renderer.viewInsets?.bottom ?? 0));
    x = clamp(x, hw, w - hw);
    y = this.avoid(x, clamp(y, top, bottom), hw, hh, top, bottom);
    if (y > bottom || y < top) {
      for (let k = 1; k <= 20; k++) {
        const sx = clamp(x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * w * 0.1, hw, w - hw);
        const sy = this.avoid(sx, clamp(y, top, bottom), hw, hh, top, bottom);
        if (sy >= top && sy <= bottom) {
          x = sx;
          y = sy;
          break;
        }
      }
    }
    let best = Infinity,
      shift = 0,
      chosenX = x,
      chosenY = y;
    for (let j = -1; j < steps.length; j++) {
      if (j === r.shift) continue;
      const index = j < 0 ? r.shift : j;
      const cx = x + sides[index]! * r.size,
        cy = y + steps[index]! * r.size;
      if (cx < hw || cx > w - hw || cy < top || cy > bottom || (index && this.avoid(cx, cy, hw, hh, top, bottom) !== cy))
        continue;
      const score = this.overlap(r, cx, cy);
      if (score < best) {
        best = score;
        shift = index;
        chosenX = cx;
        chosenY = cy;
      }
      if (best <= 0.06) break;
    }
    r.x = chosenX;
    r.y = chosenY;
    r.shift = shift;
    this.placed.push(r);
  }
  /** Share of the smaller label that would be covered, summed over everything already standing. */
  private overlap(r: DamageRow, x: number, y: number) {
    let score = 0;
    for (let i = 0; i < this.placed.length; i++) {
      const other = this.placed[i]!;
      const dy = (r.height + other.height) * 0.5 - Math.abs(y - other.y);
      if (dy <= 0) continue;
      const dx = (r.width + other.width) * 0.5 - Math.abs(x - other.x);
      if (dx > 0)
        score +=
          (Math.min(dx, r.width, other.width) * Math.min(dy, r.height, other.height)) /
          Math.min(r.width * r.height, other.width * other.height);
    }
    return score;
  }
  /** Cost of a big number at this place: 100 a word, 6 the hero or a great foe, then other numbers. */
  private toll(p: Pack, x: number, y: number, hw: number, hh: number) {
    let cost = 0;
    for (let i = 0; i < this.zones.length; i++) {
      const r = this.zones[i]!;
      if (x + hw > r.x && x - hw < r.x + r.w && y + hh > r.y && y - hh < r.y + r.h) cost += i < this.words ? 100 : 6;
    }
    return cost + this.overlap(p, x, y) * 5;
  }
  private settle(p: Pack, ax: number, ay: number, w: number, h: number) {
    // Judge the rest size: the entrance and a beat may brush a neighbour for a few frames, never a word.
    const rest = p.rest / p.size, hw = p.width * 0.5 * Math.min(1.25, 1 / rest) * (p.pop > 1.25 ? 1.25 * rest : 1) + 6, hh = p.height * 0.5 * (p.pop > 1.25 ? 1.25 * rest : 1) + 6;
    const top = Math.max(h * 0.074, this.renderer.viewInsets?.top ?? 0) + hh;
    const bottom = h - hh - (this.hasWordLayout ? 0 : (this.renderer.viewInsets?.bottom ?? 0));
    const at = (v: number, lo: number, hi: number) => clamp(v, lo, Math.max(lo, hi));
    const stay = p.settled ? this.toll(p, at(ax + p.ox * h, hw, w - hw), at(ay + p.oy * h, top, bottom), hw, hh) : Infinity;
    if (stay > 0.35) {
      let best = Infinity, ox = 0, oy = 0;
      const W = p.width * rest, H = p.height * rest;
      for (let i = 0; i < 9; i++) {
        const dy = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.62 * H;
        for (let j = 0; j < 7; j++) {
          const dx = (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.42 * W;
          const x = at(ax + dx, hw, w - hw), y = at(ay + dy, top, bottom);
          const cost = this.toll(p, x, y, hw, hh) + (Math.abs(x - ax) + Math.abs(y - ay) * 1.3) / h * 3;
          if (cost < best) {
            best = cost;
            ox = (x - ax) / h;
            oy = (y - ay) / h;
          }
        }
      }
      if (best < stay - 0.2) {
        // Slide to the new place; jump only out of a word's way.
        const k = !p.settled || stay >= 100 ? 1 : 0.3;
        p.ox += (ox - p.ox) * k;
        p.oy += (oy - p.oy) * k;
        p.settled = true;
      }
    }
    p.x = at(ax + p.ox * h, hw, w - hw);
    p.y = at(ay + p.oy * h, top, bottom);
    // Last resort, and for the oversized first frames: straight up or down out of the words.
    const ew = p.width * 0.5 + 4, eh = p.height * 0.5 + 4;
    for (let i = 0; i < this.words; i++) {
      const r = this.zones[i]!;
      if (p.x + ew > r.x && p.x - ew < r.x + r.w && p.y + eh > r.y && p.y - eh < r.y + r.h) {
        p.y = this.avoid(p.x, p.y, ew, eh, top, bottom);
        break;
      }
    }
  }
  private layoutPacks(w: number, h: number) {
    // Oldest first: a standing number keeps its place and the new one looks for room.
    let after = 0;
    for (;;) {
      let p: Pack | null = null;
      for (let i = 0; i < this.packs.length; i++) {
        const q = this.packs[i]!;
        if (q.live && q.seed > after && (!p || q.seed < p.seed)) p = q;
      }
      if (!p) return;
      after = p.seed;
      this.renderer.project(p.drawX, p.drawY, p.drawZ, this.screen);
      p.visible = this.screen.visible;
      if (!p.visible) continue;
      p.posePack((h / 1080) * this.scale, this.meanHp, this.reduced);
      let x = (p.ax = this.screen.x), y = (p.ay = this.screen.y);
      if (p.rank >= 2) {
        // Pick the roomier side once so a moving boss cannot flip its number across its head.
        if (!p.side) p.side = x > w * 0.62 ? -1 : 1;
        x += p.side * (h * (p.rank === 4 ? 0.2 : p.rank === 3 ? 0.085 : 0.04) + p.units * p.rest * 0.42);
        y += h * 0.03;
      }
      if (p.fall < 0 || !p.settled) this.settle(p, x, y, w, h);
      else {
        p.x = x + p.ox * h;
        p.y = y + p.oy * h;
      }
      if (p.fall < 0) this.placed.push(p);
      if (!this.reduced) {
        p.y -= h * 0.009 * out3(clamp(p.age / 1.2));
        if (p.gold && p.age < 0.06) p.x += (p.age < 0.025 ? 0.075 : -0.045) * p.rest;
      }
    }
  }
  /** Small numbers of a pack burst from its middle and land on two loose rings, each towards its foe. */
  private scatter(r: DamageRow, p: Pack, w: number, h: number) {
    const half = p.units * 0.5 * p.rest, tall = p.rest * 0.5;
    if (r.slot < 0) {
      let want = Math.atan2(this.screen.y - p.ay, this.screen.x - p.ax), best = Infinity;
      if (!Number.isFinite(want)) want = r.seed;
      for (let i = 0; i < SLOTS; i++) {
        if (p.taken & (1 << i)) continue;
        const inner = i < INNER, a = this.angle(i, p.seed);
        let d = Math.abs(a - want) % (Math.PI * 2);
        if (d > Math.PI) d = Math.PI * 2 - d;
        d += inner ? 0 : 0.75;
        if (d < best) {
          best = d;
          r.slot = i;
        }
      }
      if (r.slot < 0) return false;
      p.taken |= 1 << r.slot;
    }
    const inner = r.slot < INNER, a = this.angle(r.slot, p.seed), loose = Math.sin(r.slot * 12.9 + p.seed * 4.1);
    const far = h * ((inner ? 0.038 : 0.084) + 0.013 * loose), t = this.reduced ? 1 : out3(clamp(r.age / 0.2));
    const go = 0.25 + 0.75 * t, fallen = this.reduced ? 0 : h * 0.016 * clamp(r.idle / SPARK_LIFE) ** 2;
    const x = p.x + Math.cos(a) * (half + far * 1.15 + r.size * r.units * 0.3) * go, y = p.y + Math.sin(a) * (tall + far) * go + fallen;
    const hw = r.width * 0.5 + 2, hh = r.height * 0.5 + 2;
    if (x < hw || x > w - hw || y < h * 0.06 || y > h - hh) return false;
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i]!;
      if (x + hw > z.x && x - hw < z.x + z.w && y + hh > z.y && y - hh < z.y + z.h) return false;
    }
    r.x = x;
    r.y = y;
    // Under another crowd's big number it would only be noise.
    if (t > 0.6) for (let i = 0; i < this.placed.length; i++) {
      const q = this.placed[i]!;
      if (q !== p && q.kind === Kind.Pack && Math.abs(q.x - x) < q.width * 0.42 && Math.abs(q.y - y) < q.height * 0.42) return false;
    }
    return true;
  }
  private angle(slot: number, seed: number) {
    const inner = slot < INNER, n = inner ? INNER : SLOTS - INNER, i = inner ? slot : slot - INNER;
    return ((i + 0.5 + 0.3 * Math.sin(slot * 5.3 + seed)) / n) * Math.PI * 2 + (inner ? 0.2 : 0);
  }
  layout(w: number, h: number) {
    this.renderer.project(this.hx, 1, this.hz, this.hero);
    this.obstacles(w, h);
    this.placed.length = 0;
    // Sums hold the right edge and the hero's own numbers his side; big numbers come next, the small ones take what is left.
    for (let i = 0; i < 64; i++) {
      const r = this.rows[i]!;
      if (r.live && r.kind >= Kind.Hurt) this.row(r, w, h);
    }
    const plain = this.zones.length;
    this.guardZones(h);
    this.layoutPacks(w, h);
    this.zones.length = plain;
    for (let i = 0; i < 64; i++) {
      const r = this.rows[i]!;
      if (r.live && r.kind < Kind.Hurt) this.row(r, w, h);
    }
  }
  private row(r: DamageRow, w: number, h: number) {
    const total = r.kind === Kind.Total, simple = this.mode === "simple";
    this.renderer.project(r.wx, r.wy, r.wz, this.screen);
    r.visible = r.age >= -1e-8 && (total || this.screen.visible);
    // A foe alone is already told by its big number.
    if (!r.visible || (r.pack && r.pack.n < 2)) {
      if (r.pack) r.visible = false;
      return;
    }
    const depth = total || r.kind >= Kind.Hurt ? 1 : clamp(1 + ((this.screen.y - this.hero.y) / h) * 0.24, 0.85, 1);
    r.pose((h / 1080) * this.scale * depth, simple, this.reduced);
    let x = this.screen.x,
      y = this.screen.y;
    if (r.pack) {
      r.visible = this.scatter(r, r.pack, w, h);
      return;
    }
    if (total) {
      x = w * 0.953 - r.width / 2;
      y = h * (0.19 + r.target * 0.095);
      if (r.life < r.idle) {
        // Breaking: it stays where it stood.
        r.x = clamp(r.x, 0, w);
        return;
      }
    } else if (r.kind >= Kind.Hurt) {
      x += (r.kind === Kind.Heal ? -1 : 1) * (h * 0.055 + r.width * 0.5);
    } else if (!this.reduced) {
      const dx = x - this.hero.x,
        dy = y - this.hero.y;
      const distance = (40 * (1 - (1 - clamp(r.age / 0.2)) ** 2)) / Math.max(1, Math.sqrt(dx * dx + dy * dy));
      x += distance * dx;
      y += distance * dy;
    }
    this.place(r, x, y, w, h);
  }
  // A moving word can cross an already settled number during the slide.
  private yieldToWords(row: DamageRow) {
    if (!row.visible || !row.live) return;
    for (let i = 0; i < this.words; i++) {
      const z = this.zones[i]!, x = row.width * .6 + 6, y = row.height * .6 + 6;
      if (row.x + x > z.x && row.x - x < z.x + z.w && row.y + y > z.y && row.y - y < z.y + z.h) {
        row.visible = false;
        return;
      }
    }
  }
  draw(gl: WebGLRenderer, w: number, h: number) {
    const atlas = this.atlas;
    if (!atlas) return;
    if (!this.live && !this.standing()) return;
    this.layout(w, h);
    if (this.layoutOf?.()?.film) {
      for (const p of this.packs) this.yieldToWords(p);
      for (const r of this.rows) this.yieldToWords(r);
    }
    atlas.count = 0;
    for (let i = 0; i < this.packs.length; i++) if (this.packs[i]!.live && this.packs[i]!.visible) atlas.back(this.packs[i]!);
    for (let i = 0; i < 64; i++) {
      const r = this.rows[i]!;
      if (r.live && r.visible && r.kind < Kind.Hurt) atlas.small(r);
    }
    // What is breaking lies under what stands, gold over all.
    for (let layer = 0; layer < 3; layer++)
      for (let i = 0; i < this.packs.length; i++) {
        const p = this.packs[i]!;
        if (p.live && p.visible && (p.fall >= 0 ? 0 : p.gold ? 2 : 1) === layer) atlas.pack(p);
      }
    for (let i = 0; i < 64; i++) {
      const r = this.rows[i]!;
      if (!r.live || !r.visible || r.kind < Kind.Hurt) continue;
      if (r.kind !== Kind.Total) {
        atlas.small(r);
        continue;
      }
      atlas.total(r);
      if (!this.reduced && r.idle > r.life - FALL_S) atlas.embers(r, r.idle - r.life + FALL_S, r.tint, r.size / r.pop);
    }
    for (let i = 0; i < this.packs.length; i++) if (this.packs[i]!.live && this.packs[i]!.visible) atlas.front(this.packs[i]!);
    atlas.draw(gl, w, h);
  }
}

export function createDamageNumbers(renderer: Renderer3D, capacity: number) {
  return new DamageNumbers(renderer, capacity);
}
