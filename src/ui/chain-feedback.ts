import { Vector3, type Camera } from "three";
import type { SilentMixer } from "../audio/hooks";
import { WORD_CHAIN } from "../content/data/souls";
import type { SimEvent, WordChain } from "../content/types";
import { soulBurst } from "../view/souls/field";
import { rewardArrival, type FlameField6 } from "../view/souls/hoa6-field";
import { soulAbsorbEndMs } from "../view/souls/absorb-times";
import { look } from "../view/souls/hoa5-layer";
import { drift, living, restPose } from "./living-text";
import type { Rect } from "./screen-zones";

const marks = WORD_CHAIN.milestones;
const rates = [.86, .98, 1.11, 1.26, 1.43];
export const REWARD_SLOTS = 6;
const milestoneHit = { hit: 680, gap: 60 }, rhythmHit = { hit: 570, gap: 35 };
const souls = (n: number) => n === 0 ? "Store full" : n === 1 ? "+1 soul" : "+" + n + " souls";
const tier = (n: number) => {
  let i = marks.length - 1;
  while (i >= 0 && marks[i]!.at > n) i--;
  return i;
};

/** Dimensions in CSS pixels. Reserve both reward lines even with an empty chain. */
export function chainBounds(rect: Rect, w: number, h: number) {
  rect.x = 0;
  rect.y = .36 * h;
  rect.w = Math.min(32, Math.max(12, .0166 * w)) + .224 * h;
  rect.h = .185 * h;
  return rect;
}

type Hero = { x: number; z: number };
export function fromScreen(out: Vector3, camera: Camera, hero: Hero, x: number, y: number, w: number, h: number) {
  const z = out.set(hero.x, 1.05, hero.z).project(camera).z;
  return out.set(x * 2 / w - 1, 1 - y * 2 / h, z).unproject(camera);
}

/** Transients only. Count, progress and persistent rhythm always come from this seat's snapshot. */
export class ChainFeedback {
  readonly bounds = { x: 0, y: 0, w: 0, h: 0 };
  private readonly breath = restPose();
  private readonly lamp = new Vector3();
  private readonly credited = new Uint8Array(REWARD_SLOTS);
  readonly flights = Array.from({ length: REWARD_SLOTS }, (_, i) => {
    const b = soulBurst();
    b.rewardSlot = i;
    b.id = -2 - i;
    return b;
  });
  private cursor = 0;
  private strike = -Infinity;
  private mark = -Infinity;
  private damageAt = -Infinity;
  private rhythm = -Infinity;
  private broken = -Infinity;
  private saved = -Infinity;
  private rank = 0;
  reward = "";
  paceReward = "";
  damage = "";
  old = 0;
  fall = 1;
  scale = 1;
  gold = false;
  steady = false;
  shield = false;
  visible = false;
  numbered = false;
  landed = false;
  x = 0;
  y = 0;
  get hasLamp() { return this.steady || this.shield; }
  savedAt(time: number) { return time - this.saved; }
  constructor(private readonly mixer?: Pick<SilentMixer, "play">) {}

  private grant(gain: number, rhythm: boolean, time: number) {
    if (!gain) return;
    const b = this.flights[this.cursor++ % REWARD_SLOTS]!;
    this.credited[b.rewardSlot] = 0;
    b.gain = gain;
    b.start = time;
    b.hit = rhythm ? rhythmHit : milestoneHit;
    b.power = rhythm ? .62 : .72 + this.rank * .10;
    b.last = -1;
  }

  read(e: SimEvent, time: number) {
    switch (e.type) {
      case "chain-up":
        this.strike = time;
        break;
      case "chain-milestone": {
        const i = tier(e.at);
        const previous = marks[i - 1]?.damagePm ?? 0;
        if (e.at === marks[i]?.at && e.damagePm > previous) {
          this.damage = "+" + e.damagePm / 10 + "% damage";
          this.damageAt = time;
        }
        if (!e.first) {
          this.mark = -Infinity;
          break;
        }
        this.rank = i;
        this.mark = time;
        this.reward = souls(e.gain);
        this.grant(e.gain, false, time);
        this.mixer?.play("proc-chain", performance.now(), { bus: "self", rate: rates[i], gainDb: -12 + i, duration: .36 });
        break;
      }
      case "chain-drop":
      case "chain-reset":
        this.old = e.from;
        this.broken = time;
        this.strike = this.mark = this.damageAt = -Infinity;
        this.mixer?.play("foe-elite-armor-break", performance.now(), { bus: "self", rate: .73, gainDb: -19, duration: .103 });
        break;
      case "rhythm-start": this.steady = true; break;
      case "rhythm-end": this.steady = false; break;
      case "rhythm-reward":
        this.shield = true;
        this.rhythm = time;
        this.paceReward = souls(e.gain);
        this.grant(e.gain, true, time);
        this.mixer?.play("proc-shield", performance.now(), { bus: "self", rate: 1.12, gainDb: -16, duration: .30 });
        break;
      case "chain-shield-used":
        this.shield = false;
        this.saved = time;
        break;
    }
  }

  update(state: WordChain, time: number, w: number, h: number, live: boolean, wave: boolean, reduced: boolean) {
    chainBounds(this.bounds, w, h);
    this.x = this.bounds.w - .157 * h;
    this.y = (.431 + (reduced ? 0 : .006 * drift(time, 1, this.breath).y)) * h;
    this.visible = live && !wave;
    this.numbered = state.count >= 3;
    this.steady = state.steady;
    this.shield = state.shield;
    this.gold = time - this.mark < 900;
    if (time - this.mark >= 1200) this.reward = "";
    if (time - this.damageAt >= 1200) this.damage = "";
    if (time - this.rhythm >= 1200) this.paceReward = "";
    this.fall = reduced || this.old < 3 ? 1 : Math.min(1, (time - this.broken) / 600);
    const beat = Math.max(0, 1 - (time - this.strike) / 130);
    const swell = Math.max(0, 1 - (time - this.mark) / 310);
    this.scale = reduced ? 1 : 1 + .45 * (living("breath", time, 0, 1, 1, false, this.breath).scale - 1) +
      Math.max(.105 * beat, (.13 + .042 * this.rank) * swell * swell);
    let withheld = 0;
    this.landed = false;
    for (let j = 0; j < this.flights.length; j++) {
      const b = this.flights[j]!, age = time - b.start;
      if (!b.gain) continue;
      if (reduced || age > soulAbsorbEndMs(b.hit)) { b.gain = 0; continue; }
      let received = this.credited[j]!;
      while (received < b.gain && age >= rewardArrival(b, received)) received++;
      if (received !== this.credited[j]) {
        this.credited[j] = received;
        this.landed = this.visible;
      }
      withheld += b.gain - received;
    }
    return withheld;
  }

  paint(stage: FlameField6, lens: Camera, hero: Hero, time: number, reduced: boolean, typing?: Vector3) {
    const { W, H, focal } = stage.projection;
    if (!this.visible) return;
    // Place on the plane through the hero, even when the film uses a different lens.
    const m = lens.matrixWorldInverse.elements;
    const px = -(hero.x * m[2]! + 1.05 * m[6]! + hero.z * m[10]! + m[14]!) / focal;
    if (this.hasLamp) {
      const p = fromScreen(this.lamp, lens, hero, this.x + .105 * H, .423 * H, W, H);
      const size = px * H * .018;
      stage.layer.card("tho1", p.x, p.y, p.z, 0, size, size, reduced ? 12 : time * .030,
        this.steady ? 1 : .64, look(this.steady ? 1.08 : .76, .52, .42));
    }
    if (reduced) return;
    for (let i = 0; i < this.flights.length; i++) {
      const b = this.flights[i]!;
      if (!b.gain) continue;
      if (b.last < 0) {
        fromScreen(b.at, lens, hero, this.x, this.y, W, H);
        b.em = px * H * .03;
        b.w = b.em * 1.8;
        b.h = b.em;
      }
      stage.burst(b, time, hero, 1, false, typing);
    }
  }
}
