import { backstage } from "../../backstage";
import { ONE_THOUGHT_SCALE } from "../../../content/data/one-thought";
import { END } from "../../../content/data/one-thought-clock";
import { OneThought } from "./thought/one-thought";
import type { ForgeLook } from "./view";
import * as THREE from "three";

/** The law's origin is the caster. In the film he stands at z=3. */
export const THOUGHT_LOOK: ForgeLook = {
  light: "#ffd890", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], marched: true, exact: true, scale: ONE_THOUGHT_SCALE,
  forward: 3, follows: true,
  async prepare() {
    const ground = await backstage.steps(OneThought.ground());
    return (parent, page, files, reduced) => new OneThought(parent, page, files, reduced, ground);
  },
  make(parent, page, files, reduced) {
    if (!page.echo) return new OneThought(parent, page, files, reduced);
    // Mirror Selves share the one field, as in Fire Sea.
    const group = new THREE.Group();
    parent.add(group);
    return { group, ready: true, error: null, active: false, clock: 0,
      cast() { this.active = true; this.clock = 0; },
      update(dt) { this.clock += dt; if (this.clock * 60 >= END) this.clear(); },
      clear() { this.active = false; this.clock = 0; } };
  },
};
