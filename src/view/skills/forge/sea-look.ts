import { backstage } from "../../backstage";
import { seaSteps } from "./sea/fire-sea-court";
/** The picture of Fire Sea: the lab's film r10 on the game's page, started by the rules (skill-views.ts), at the size its law uses. */
import * as THREE from "three";
import { END } from "../../../content/data/fire-sea-clock";
import { FIRE_SEA_SCALE } from "../../../content/data/fire-sea";
import { labHost } from "./lab/host";
import { FireSea } from "./sea/fire-sea";
import type { ForgeLook, ForgeModule } from "./view";

/** Beside a self of the hero: there is one sun and one court to burn, the hero's own. The self's blows land by the rules; nothing more is drawn for them. */
class Unseen implements ForgeModule {
  readonly group = new THREE.Group(); readonly ready = true; readonly error = null; active = false; clock = 0;
  constructor(parent: THREE.Object3D) { this.group.name = "fire-sea-self"; parent.add(this.group); }
  cast() { this.active = true; this.clock = 0; }
  update(dt: number) { this.clock += dt; if (this.clock >= END) this.clear(); }
  clear() { this.active = false; this.clock = 0; }
}

export const SEA_LOOK: ForgeLook = {
  async prepare() { await backstage.steps(seaSteps()); },
  light: "#ff8438", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], marched: true, exact: true, scale: FIRE_SEA_SCALE, court: true, follows: true,
  make: (parent, own, files, reduced) => own.echo ? new Unseen(parent) : new FireSea(parent, { ...labHost(own), low: () => own.low?.() === true }, files, reduced),
};
