/** Heaven Bell with the lessons: (1) its shadow lies on the court before it is seen and the world holds its breath before it bursts; (6) the rim first, then the body; (8) rings of script stacked up its height;
 * (2, 3, 10) black stones hang round it in the dark breath, one print of ink at the burst, and the glow comes behind stones and strokes. Clock, blows, sound, size and the bell itself are untouched. */
import * as THREE from "three";
import { BREATH, BURST, CALL, HOVER, LAND, POUR, SIZE } from "../../../../../content/data/bell-clock";
import { InkPrint } from "../../ink-print";
import type { ForgePage } from "../../view";
import { InkFront } from "./front";
import { Omen } from "./omen";
import { RingStack } from "./rings";
const clamp = (x: number) => Math.max(0, Math.min(1, x)), ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); }, back = (v: number) => { const x = clamp(v) - 1; return 1 + 2.2 * x * x * x + 1.2 * x * x; };
/** Height over the court, how far back the leaning bell stands there, inner and outer rim, when it is drawn, and when the gold has come down to it and it goes into the bell. */
const RINGS = [{ y: .62, r: 4.55, w: 1.75, from: .30, to: .70, into: 0 }, { y: 4.1, r: 3.65, w: 1.4, from: .62, to: 1.0, into: 1.86 }, { y: 7.2, r: 3.25, w: 1.2, from: .92, to: 1.28, into: 1.42 }] as const;
export class BellLessons {
  readonly front: InkFront; private readonly print: InkPrint; private readonly omen: Omen; private readonly rings: RingStack; private readonly at = new THREE.Vector3(); private burst = false; readonly loaded: Promise<unknown>; quiet = 1;
  constructor(private readonly group: THREE.Object3D, page: ForgePage, files: string, private readonly reduced: boolean) {
    this.front = new InkFront(group, page, { edge: 0xffb648, ink: 0x0b0705, paper: 0xdcab5c, hang: .42, from: 5.4, reach: 21, lift: .55, stone: 2.5, count: 40, free: [4.6, -10.5, 3] }, reduced);
    this.print = new InkPrint(page, { paper: 0xdcab5c, ink: 0x0b0705 }, reduced); this.omen = new Omen(group, "bell", 0x0a0603); this.rings = new RingStack(group, files, RINGS.length, t => page.upload?.(t)); this.loaded = Promise.all([this.front.loaded, this.print.loaded, this.rings.loaded]);
  }
  cast(seed: number) { this.burst = false; this.front.cast(seed); }
  update(t: number, age = t) {
    // The shadow: soft and huge at first, sharper and nearer as the bell is made.
    const grown = clamp((t - POUR) / (LAND - POUR)), big = 1.95 - .85 * ease(grown); this.omen.show(.6 * big, 4.6, 12 * big, 13.5 * big, .26 - .16 * grown, .86 * ease((t - .05) / .34) * (1 - ease((t - LAND + .5) / .7)), 1 - .85 * ease(t / .62), t);
    for (const [i, r] of RINGS.entries()) { const draw = ease((t - r.from) / (r.to - r.from)), melt = r.into ? ease((t - r.into) / .30) : 0, lock = clamp((t - LAND) / .10), gone = ease((age - LAND - .10) / .52), wide = 1 + .55 * gone * (1 - .15 * i) - .06 * Math.sin(lock * Math.PI) - .10 * melt, hot = Math.max(1 - ease((t - r.to) / .25), 0) * draw * .8 + .45 * Math.sin(Math.PI * clamp((t - LAND + .04) / .30));
      this.rings.show(i, { x: 0, y: r.y - .5 * (1 - back((t - r.from) / .4)), z: -.46 * SIZE * (r.y - HOVER) }, r.r * wide, (r.r + r.w * (1 - .35 * gone) * (1 - .7 * melt)) * wide, .75, (i % 2 ? -1 : 1) * (.55 * age + i), draw, .95 * (1 - gone) * (1 - melt), hot + .7 * Math.sin(Math.PI * melt), t); }
    // The breath: darker by a quarter while the light runs into the pearl.
    this.quiet = 1 - .30 * ease((t - CALL) / (BREATH - CALL - .1)) * (t < BURST ? 1 : 0);
    const e = t - BURST; if (!this.burst) { this.group.localToWorld(this.at.set(0, 0, 0)); if (e >= 0) this.burst = true; } this.front.update(e, this.at); this.print.update(e, this.at);
  }
  clear() { this.omen.hide(); this.rings.hide(); this.front.hide(); this.print.hide(); this.quiet = 1; this.burst = false; }
  dispose() { this.front.dispose(); this.print.dispose(); }
  /** Before the match: every program and picture of the stones and of the print once, unseen. */
  warm(r: THREE.WebGLRenderer) { this.front.warm(r); this.print.warm(r); }
}
