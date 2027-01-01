import type { HitSource, SimEvent, SkillId, World } from "../content/types";
import { skillById } from "../content/data/skill-registry";
import { STYLE } from "../kit/feedback/numbers";
import { ElementDamage, Kind, type DamageNumbers } from "./damage-numbers";

const colors = { kim: 0xffdb8f, thuy: 0x82deff, moc: 0x91efbf, tho: 0xf0b073, hoa: 0xff9053, loi: 0xb49cff };
/** What a skill looks like, for its numbers only. Most skill rows carry no element: the rules do not need one. */
const looks: Partial<Record<SkillId, keyof typeof colors>> = {
  "ngu-kiem-giang": "hoa", "hoa-long": "hoa", "thien-thach": "hoa", "hoa-hai": "hoa", "hoa-tu-quyet": "hoa",
  "thuy-long": "thuy", "phi-kinh": "thuy", "kiem-thuy": "thuy", "doc-long": "moc", "tho-long": "tho", "kiem-tho": "tho",
  "loi-long": "loi", "kiem-khong": "loi", "tram-huyet-nguyet": "loi",
};
const families: Record<HitSource, number> = {
  auto: 0,
  slot1: 1,
  slot2: 2,
  slot3: 3,
  slot4: 4,
  slot5: 5,
  seal: 6,
  cleanse: 7,
  mechanism: 8,
  consumable: 9,
  formation: 10,
};
const slots = ["auto", "slot1", "slot2", "slot3", "slot4", "slot5"] as const;
/** Owner 27/12/2026 ("Nhân 10"): what the player reads on foes is ten times the health taken. Display only. */
export const SHOWN_PER_HP = 10;
type Hit = Extract<SimEvent, { type: "hit" }>;
export function numberStyle(e: Pick<Hit, "source" | "tier" | "grade" | "crit" | "dot">) {
  return e.dot ? STYLE.tick : e.crit || e.grade === "flash" ? STYLE.crit : STYLE.normal;
}

// One counter per active release. Keep the serial set after the label fades,
// so another wave can resume the same raw total without double-counting foes.
class Release {
  id = -1;
  sum = 0;
  count = 0;
  lane = -1;
  x = 0;
  z = 0;
  radius = 0;
  stamp = 0;
  readonly victims = new Int32Array(2048);
  readonly damage = new ElementDamage();
  reset(id: number) {
    this.damage.reset();
    this.id = id;
    this.sum = this.count = this.radius = 0;
    this.lane = -1;
  }
}
export class DamageCompiler {
  private readonly releases = Array.from({ length: 32 }, () => new Release());
  private readonly family = new Int32Array(128);
  private readonly skills = Array.from({ length: 9 }, () => new Map<string, number>());
  private clock = 0;
  private serial = 1000;
  private lane = 0;
  private measured = -1;
  shown = 0;
  totalOnly = 0;
  readonly clusters = 0;
  constructor(private readonly numbers: DamageNumbers) {}
  reset() {
    this.family.fill(0);
    for (const map of this.skills) map.clear();
    for (const a of this.releases) a.reset(-1);
    this.shown = this.totalOnly = this.lane = 0;
    this.measured = -1;
  }
  private record(id: number) {
    let oldest = this.releases[0]!;
    for (let i = 0; i < this.releases.length; i++) {
      const a = this.releases[i]!;
      if (a.id === id) {
        a.stamp = ++this.clock;
        return a;
      }
      if (a.id === -1 || a.stamp < oldest.stamp) oldest = a;
    }
    oldest.reset(id);
    oldest.stamp = ++this.clock;
    return oldest;
  }
  event(e: Extract<SimEvent, { type: "cast" | "skill-fx" }>) {
    if (e.type === "cast" && e.state !== "resolved") return;
    const entry = e.skill ? skillById(e.skill) : undefined;
    const source = entry?.source ?? (e.type === "cast" ? (typeof e.slot === "number" ? slots[e.slot] : e.slot) : undefined);
    if (!source) return;
    const slot = (e.seat + 1) * 12 + families[source];
    const map = this.skills[e.seat + 1];
    if (!map) return;
    const fx = e.type === "skill-fx" ? e : null;
    const phase = fx?.frost ?? fx?.van ?? fx?.forge ?? fx?.crescent ?? fx?.array ?? fx?.aegis;
    const previous = (e.skill && map.get(e.skill)) || this.family[slot] || slot + 1;
    // Authoritative effect IDs distinguish simultaneous echoes and repeated
    // impacts. A resolved cast can follow the charge in the same tick.
    const id = phase && "castId" in phase ? -2 - phase.castId : !fx || fx.stage === "auto" ? ++this.serial : previous;
    this.family[slot] = id;
    if (e.skill) map.set(e.skill, id);
    if (
      fx &&
      (fx.stage === "frost-impact" ||
        fx.stage === "van-impact" ||
        fx.stage === "forge-strike" ||
        fx.radiusM ||
        fx.stage === "ultimate" ||
        fx.stage === "zone-hit")
    ) {
      const a = this.record(id);
      a.x = fx.toX;
      a.z = fx.toZ;
      a.radius = fx.radiusM || 10;
      if (phase && "radiusMm" in phase) {
        a.x = phase.x / 1000;
        a.z = phase.z / 1000;
        a.radius = phase.radiusMm / 1000;
      }
    }
  }
  /** Mean full health of the ordinary foes now, as shown: a big number is sized against it. Once a tick. */
  private measure(world: World) {
    if (this.measured === world.tick) return;
    this.measured = world.tick;
    const list = world.beasts?.list;
    let sum = 0,
      n = 0;
    if (list)
      for (let i = 0; i < list.length; i++) {
        const b = list[i]!;
        if (b.alive && b.hpMax > 0 && !b.boss && !b.general && !b.elite) {
          sum += b.hpMax;
          n++;
        }
      }
    if (n) this.numbers.meanHp = (sum / n) * SHOWN_PER_HP;
  }
  hit(e: Hit, world: World, x: number, y: number, z: number) {
    this.measure(world);
    const b = world.beasts?.list[e.beast.slot];
    // Xiangliu's outer heads span almost half the playfield at the play camera.
    const rank =
      b?.serial !== e.beast.serial ? 0 : b.boss && b.species === "tuong-lieu" ? 4 : b.boss || b.general ? 3 : b.elite ? 2 : 0;
    const slot = (e.seat + 1) * 12 + families[e.source];
    const id = (e.skill && this.skills[e.seat + 1]?.get(e.skill)) || this.family[slot] || slot + 1;
    const skill = e.skill ? skillById(e.skill) : undefined;
    const element = e.dot ? colors.hoa : colors[looks[e.skill as SkillId] ?? skill?.def.element ?? "kim"];
    const kind = e.dot
      ? Kind.Burn
      : e.source === "auto" || e.source === "slot1" || e.source === "mechanism"
        ? Kind.Small
        : Kind.Skill;
    // Only casts have a running total. Ambient mechanisms and item
    // procs without a release must not build a match-long headline.
    const a =
      kind === Kind.Skill &&
      (e.skill || this.family[slot] || e.source === "slot2" || e.source === "slot4" || e.source === "slot5")
        ? this.record(id)
        : null;
    const delay = a && a.radius > 0 ? Math.round(6 * Math.min(1, Math.hypot(x - a.x, z - a.z) / a.radius)) / 60 : 0;
    if (
      this.numbers.show(e.beast.serial, e.amount * SHOWN_PER_HP, x, y, z, e.tier, numberStyle(e), id, kind, element, rank, e.hpLeft === 0, delay)
    )
      this.shown++;
    else this.totalOnly++;
    if (a) this.credit(a, e.beast.serial, e.amount * SHOWN_PER_HP, element);
  }
  private credit(a: Release, target: number, amount: number, color: number) {
    a.sum += amount;
    const leading = a.damage.add(color, amount);
    let i = 0;
    while (i < a.count && a.victims[i] !== target) i++;
    if (i === a.count && i < a.victims.length) a.victims[a.count++] = target;
    if (a.lane < 0 && a.count >= 2) this.headline(a.id);
    if (a.lane >= 0) this.numbers.show(a.lane, a.sum, 0, 0, 0, 0, 0, a.id, Kind.Total, leading, 0, false, 0, a.count);
  }
  headline(id: number) {
    const a = this.record(id);
    if (a.lane < 0) a.lane = this.lane++ & 1;
  }
  // Lab adapter. Match events always use hit() above.
  add(
    id: number,
    target: number,
    value: number,
    crit: boolean,
    x: number,
    y: number,
    z: number,
    rgb: number,
    rank: number,
    _window: number,
    big: boolean,
    area: boolean,
  ) {
    value = Math.round(value);
    if (
      this.numbers.show(
        target,
        value,
        x,
        y,
        z,
        big ? 4 : 2,
        crit ? STYLE.crit : STYLE.normal,
        id,
        Kind.Skill,
        rgb,
        rank >= 4 ? 3 : rank >= 2 ? 2 : 0,
      )
    )
      this.shown++;
    else this.totalOnly++;
    if (area) this.headline(id);
    this.credit(this.record(id), target, value, rgb);
  }
}
