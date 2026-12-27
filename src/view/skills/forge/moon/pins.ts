/** Blood Moon r4, herd.impale and blood-moon4.foes adapted to the game's crowd.
 * The simulation alone decides who is pinned, for how long and on which cast. */
import * as THREE from "three";
import { blows, BLOOD_MOON, BLOOD_MOON_SCALE as scale } from "../../../../content/data/blood-moon";
import type { BeastState, World } from "../../../../content/types";
import { uToM } from "../../../../sim/fixed";
import { CROWD_LOOKS, type CrowdInstance } from "../../../crowd";
import { takeTouch, dropTouch } from "../../../world-touch";
import { ease } from "../light-skill-kit";
import type { Spike } from "./blood-moon4-spikes";

const unit = 1000 * scale;
// Keep film order for the 13 foreground spears. The simulation sorts by tick.
const strikes = BLOOD_MOON.effect.strikes.filter(s => s.pin !== undefined);
export const stakes = blows.map(([, x, z]) => {
  const across = Math.round(x * unit), along = Math.round(-(z + 2.4) * unit);
  const s = strikes.find(s => s.acrossMm === across && s.alongMm === along)!;
  return { x: across / unit, z: -along / unit, at: s.tick / 60, until: s.pin! / 60 };
});

interface Pose { serial: number; lift: number; up: THREE.Vector3; size: number; x: number; z: number; k: number; sway: number }
const axis = new THREE.Vector3(), tilt = new THREE.Quaternion(), q = new THREE.Quaternion();
export class MoonPins {
  world?: World;
  castId = -1;
  private touch = -1;
  private checked = -1;
  private jerk = 0;
  private bones: Spike[] = [];
  private poses = new Map<number, Pose>();
  private held = new Map<number, { index: number; start: number; until: number }>();

  start(bones: Spike[]) { this.bones = bones; this.touch = takeTouch(this); }
  stop() { dropTouch(this.touch); this.touch = this.checked = -1; this.jerk = 0; this.poses.clear(); this.held.clear(); this.bones = []; }
  release(i: number) { this.poses.delete(i); }
  private get(b: BeastState) {
    let p = this.poses.get(b.slot);
    if (!p || p.serial !== b.serial) {
      p = { serial: b.serial, lift: 0, up: new THREE.Vector3(), size: 1, x: 0, z: 0, k: 0, sway: 0 };
      this.poses.set(b.slot, p);
    }
    return p;
  }
  pull(i: number, lift: number, rotation: THREE.Quaternion, limp: THREE.Vector3, fresh: boolean) {
    const b = this.world?.beasts.list.find(b => b.alive && b.slot === i);
    if (!b || (!fresh && this.poses.get(i)?.serial !== b.serial)) return;
    const p = this.get(b);
    p.lift = lift * scale; p.up.set(0, 1, 0).applyQuaternion(rotation); p.sway = limp.x * .10;
  }
  hang(t: number, jerk: number) {
    this.jerk = jerk;
    const w = this.world, cast = w?.skills.forge?.find(c => c.id === this.castId);
    if (!w || !cast?.pins) { this.poses.clear(); return; }
    for (const [i, p] of this.poses) {
      if ((cast.pins[p.serial]?.hardUntil ?? 0) <= w.tick ||
          !w.beasts.list.some(b => b.alive && b.serial === p.serial)) this.release(i);
    }
    for (const b of w.beasts.list) {
      const pin = cast.pins[b.serial];
      if (!b.alive || !pin || pin.hardUntil <= w.tick) continue;
      let h = this.held.get(b.serial);
      if (!h || h.until !== pin.hardUntil) {
        // No spear id in the replay. Match the release tick, then the nearest landed
        // shaft. A shortened control allowance can end before any shaft breaks.
        const x = uToM(b.x - cast.centre.x) / scale, z = uToM(b.z - cast.centre.z) / scale;
        let best = Infinity, index = -1;
        stakes.forEach((s,i) => {
          if (s.at > t + 1e-7 || s.until <= t) return;
          const score = (s.x - x) ** 2 + (s.z - z) ** 2 + (cast.castTick + Math.round(s.until * 60) === pin.hardUntil ? 0 : 1e4);
          if (score < best) { best = score; index = i; }
        });
        if (index < 0) continue;
        h = { index, start: stakes[index]!.at, until: pin.hardUntil };
        this.held.set(b.serial, h);
      }
      const s = this.bones[h.index]!, p = this.get(b), y = Math.max(0, t - h.start);
      const k = 1 - Math.exp(-y * 24), d = Math.hypot(s.way.x, s.way.z) || 1;
      const wobble = .14 * Math.exp(-y * 5) * Math.sin(y * 34) - .08 * jerk;
      tilt.setFromUnitVectors(axis.set(0, 1, 0), p.up.copy(s.stand).negate());
      q.identity().slerp(tilt, k).premultiply(tilt.setFromAxisAngle(axis.set(s.way.z / d, 0, -s.way.x / d), wobble));
      p.up.set(0, 1, 0).applyQuaternion(q);
      p.sway = (.55 * Math.exp(-y * 1.9) * Math.sin(y * 10 + s.seed * 5) + .10 * Math.sin(t * 2.3 + s.seed * 9)) * ease((y - .06) / .22);
      p.size = 1 + (h.index >= 7 && h.index < 20 ? .42 : .15) * ease(y / .12);
      p.k = 1 - Math.exp(-y * 26);
      p.x = uToM(cast.origin.x) + s.spot.x * scale; p.z = uToM(cast.origin.z) + s.spot.z * scale;
      p.lift = (s.spot.y * k + .10 * jerk) * scale;
    }
  }
  pose(b: BeastState, drawn: CrowdInstance) {
    // stage.ts draws actors before effects. Read new pins and expirations on
    // the first actor of this tick, even if a frame skipped several strikes.
    const world = this.world;
    if (world && this.checked !== world.tick) {
      this.checked = world.tick;
      const cast = world.skills.forge?.find(c => c.id === this.castId);
      if (cast?.pins) this.hang((world.tick - cast.castTick) / 60, this.jerk);
      else if (this.held.size) this.poses.clear();
    }
    const p = this.poses.get(b.slot);
    if (!p || p.serial !== b.serial || !b.alive) return;
    const { x, y, z } = p.up;
    drawn.size *= p.size;
    const mid = (CROWD_LOOKS[b.species]?.sizeM[1] ?? 1) * drawn.size * .5 * p.k;
    drawn.knockX = (p.x - drawn.x) * p.k - mid * x;
    drawn.knockZ = (p.z - drawn.z) * p.k - mid * z;
    drawn.lift = p.lift - mid * y;
    drawn.heading = Math.atan2(x, z) + p.sway;
    drawn.lean = -Math.acos(THREE.MathUtils.clamp(y, -1, 1));
    drawn.stride = 0;
  }
}
