/** The field and its foes answer an element sword (23–24/12/2026): blown out and drawn in at the three beats beside the hero, thrown back by the blow, and
 * for the hole in space dragged in for three seconds, then thrown out. The swords break the court themselves; this only moves, lights and shades. */
import * as THREE from "three";
import type { LocalCourt } from "../local-court";

/** Seconds: the three beats, the loosing, the blow; the hole shuts and bursts. */
const BEATS = [.36, 1.0, 1.66] as const, LOOSED = 2.3, HIT = 2.433, SHUT = 3.5, BACK = 3.96;
export class SwordWorld {
  private next = 0; private phase = 0; private readonly at = new THREE.Vector3(); private readonly up = new THREE.Vector3();
  constructor(private readonly court: LocalCourt, private readonly hue: THREE.Color, private readonly hole: boolean) {}
  /** After the sword's own update. `t`: its seconds, below 0 while it is put away. */
  frame(t: number, hero: THREE.Vector3, foe: THREE.Vector3) {
    const { court, at, up, hue } = this; if (t < 0) { if (this.phase) { court.clear(); this.phase = this.next = 0; } return; }
    if (this.phase === 0) { this.phase = 1; this.next = 0; at.set(hero.x + 5.6, 0, hero.z + 1.6); court.open(at, hero, true); }
    if (this.phase === 1) {
      if (this.next < 3 && t >= BEATS[this.next]!) { court.burst(at, 9 + 2 * this.next, 1 + .35 * this.next, t - BEATS[this.next]!); this.next++; }
      court.draw(up.copy(at).setY(2.7), 11, t < LOOSED ? Math.min(.8, .30 * this.next) : 0); court.light(at, hue, 3.2, 0, 0);
      if (t >= HIT) { this.phase = 2; court.clear(); at.set(foe.x, 0, foe.z); court.open(at, hero, true); court.burst(at, 14, 2, t - HIT); }
    } else {
      const age = t - HIT; court.draw(up.copy(at).setY(this.hole ? -4 : 0), 14, this.hole && age > .5 && age < SHUT ? Math.min(1.3, .3 + .35 * age) : 0); court.light(at, hue, 4, 0, 0);
      if (this.hole && this.phase === 2 && age >= BACK) { this.phase = 3; court.burst(at, 14, 2.4, age - BACK); }
    }
  }
}
