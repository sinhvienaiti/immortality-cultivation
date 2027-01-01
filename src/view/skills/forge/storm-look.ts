import { SWORD_RAIN_SCALE } from "../../../content/data/sword-rain";
import { END } from "../../../content/data/sword-rain-clock";
import { SwordStorm } from "./storm/sword-storm";
import { labHost } from "./lab/host";
import type { ForgeLook } from "./view";
import * as THREE from "three";

/** The law's origin is the caster. In the film he stands at z=3 and the field is centred at z=-4.2. */
export const STORM_LOOK: ForgeLook = {
  light: "#dce2ff", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], marched: true, exact: true, scale: SWORD_RAIN_SCALE,
  forward: 3, court: true, follows: true,
  make(parent, page, files, reduced) {
    if (!page.echo) return new SwordStorm(parent, { ...labHost(page), low: () => !!page.low?.() }, files, reduced);
    // Mirror Selves share the one field, as in Fire Sea.
    const group = new THREE.Group();
    parent.add(group);
    return { group, ready: true, error: null, active: false, clock: 0,
      cast() { this.active = true; this.clock = 0; },
      update(dt) { this.clock += dt; if (this.clock * 60 >= END) this.clear(); },
      clear() { this.active = false; this.clock = 0; } };
  },
};
