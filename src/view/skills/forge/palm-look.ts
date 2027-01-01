/** The picture of Thousand Tempest Palms: the lab's film r6 (palms/) on the game's page, started by the rules. Its clock is content/data/tempest-palms-clock.ts's. */
import * as THREE from "three";
import { TEMPEST_PALMS_SCALE } from "../../../content/data/tempest-palms";
import { END } from "../../../content/data/tempest-palms-clock";
import { labHost } from "./lab/host";
import { GalePalms } from "./palms/gale6";
import type { ForgeLook } from "./view";

/** The rules' origin is the caster; in the film he stands at z = 3. */
export const PALM_LOOK: ForgeLook = {
  light: "#ffe2a4", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], marched: true, exact: true, scale: TEMPEST_PALMS_SCALE, forward: 3, court: true, follows: true,
  make(parent, page, files, reduced) {
    if (!page.echo) return new GalePalms(parent, { ...labHost(page), low: () => !!page.low?.(), overlay: page.overlay, shot: page.shot }, files, reduced);
    // Mirror Selves share the one storm, as in Fire Sea.
    const group = new THREE.Group(); parent.add(group);
    return { group, ready: true, error: null, active: false, clock: 0, cast() { this.active = true; this.clock = 0; }, update(dt) { this.clock += dt; if (this.clock * 60 >= END) this.clear(); }, clear() { this.active = false; this.clock = 0; } };
  },
};
