import { Arc, Flame, hill } from "./hoa5-flame";

/** Round 6 (owner, 28/12: "sửa nốt cho đẹp và mượt với chuẩn hơn"): a way that may curl, and a fire that sets off as a flame. */
const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Round a word: off at once, then one even speed, so that it turns evenly too, and a soft stop. */
export const gliding = hill(k => smooth(-.03, .17, k) * (1 - .97 * smooth(.66, 1, k)));
/** Home: already moving when it is seen, faster to the very end, and never more than 1.3 times as far as in the frame before. */
const short = hill(k => (1 + .25 * k) / (1 + 4 * Math.exp(-4 * k))), long = hill(k => (1 + .25 * k) / (1 + 9 * Math.exp(-4.1 * k)));
/** `metres`: how long its way is. A long one starts with a smaller share of its speed, so that it, too, comes out of the letters softly. */
export const homing6 = (k: number, metres = 5) => { const far = smooth(5.5, 9, metres), a = short(k); return a + (long(k) - a) * far; };

/** Round 5's bend for a word that lies away from its body; an open curl, part of a circle, for one right over it; everything between. */
export class Bow extends Arc {
  /** 0: the curl. 1: round 5's bend. */
  private far = 1;
  private cx = 0;
  private cy = 0;
  private r = 1;
  private a0 = 0;
  private turn = 0;
  /** `turn`: radians, more than 0 to the left. Call before `lay`. */
  curl(x0: number, y0: number, x3: number, y3: number, turn: number, far: number) {
    const w = Math.atan2(y3 - y0, x3 - x0) - turn / 2, r = this.r = Math.hypot(x3 - x0, y3 - y0) / (2 * Math.sin(turn / 2));
    this.far = far; this.turn = turn; this.cx = x0 - r * Math.sin(w); this.cy = y0 + r * Math.cos(w); this.a0 = w - Math.PI / 2;
    return this;
  }
  plain() { this.far = 1; return this; }
  protected override on(u: number) {
    super.on(u);
    if (this.far >= 1) return;
    const a = this.a0 + this.turn * u, x = this.cx + this.r * Math.cos(a), y = this.cy + this.r * Math.sin(a);
    this.x = x + (this.x - x) * this.far; this.y = y + (this.y - y) * this.far;
  }
}

export class Flame6 extends Flame {
  /** It is a whole flame from its first moment: a head, and tongues behind it where `light` laid them. */
  whole() { this.round = this.drawn = 1; return this; }
}
