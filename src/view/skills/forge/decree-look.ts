import { plates } from "./decree/fire-write-court";
import { backstage } from "../../backstage";
import { inkSteps } from "./decree/fire-write-ink";
import { FLAME_DECREE_SCALE } from "../../../content/data/flame-decree";
import { END } from "../../../content/data/flame-decree-clock";
import { FireWrite } from "./decree/fire-write";
import { labHost } from "./lab/host";
import type { ForgeLook } from "./view";
import * as THREE from "three";

/** The law's origin is the caster. In the film he stands at z=3 and writes around z=-4. */
export const DECREE_LOOK: ForgeLook = {
  async prepare() {
    await backstage.steps(inkSteps());
    const slabs = await backstage.steps(plates());
    return (parent, page, files, reduced) =>
      new FireWrite(parent, { ...labHost(page), low: () => !!page.low?.() }, files, reduced, slabs);
  },
  light: "#ff7a30", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], marched: true, exact: true, scale: FLAME_DECREE_SCALE,
  forward: 3, court: true, follows: true,
  make(parent, page, files, reduced) {
    if (!page.echo) return new FireWrite(parent, { ...labHost(page), low: () => !!page.low?.() }, files, reduced);
    // Mirror Selves share the one field, as in Fire Sea.
    const group = new THREE.Group();
    parent.add(group);
    return { group, ready: true, error: null, active: false, clock: 0,
      cast() { this.active = true; this.clock = 0; },
      update(dt) { this.clock += dt; if (this.clock * 60 >= END) this.clear(); },
      clear() { this.active = false; this.clock = 0; } };
  },
};
