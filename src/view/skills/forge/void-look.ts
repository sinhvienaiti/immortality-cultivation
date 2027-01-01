/** The picture of Void Sword: the lab's film r19 on the game's page, started by the rules (skill-views.ts), at the size its law uses. */
import { backstage } from "../../backstage";
import * as THREE from "three";
import { BLAST, ENDS, OPENS, tickOf } from "../../../content/data/void-clock";
import { VOID_SCALE } from "../../../content/data/void-sword";
import { labHost } from "./lab/host";
import { ElementGather, type GatherHost } from "./space/element-gather";
import { spaceFloor, type SpaceFloor } from "./space/element-space";
import { VoidWorld } from "./space/void-world";
import type { ForgeLook, ForgeModule, ForgePage } from "./view";

/** The film's clock opens half a second before the gathering's; the page counts from the cast. */
class VoidSword implements ForgeModule {
  readonly group: THREE.Group; private readonly film: ElementGather;
  constructor(parent: THREE.Object3D, page: ForgePage, files: string, reduced: boolean, floor?: SpaceFloor) {
    const { view, ...lab } = labHost(page), host: GatherHost = { ...lab, floor, jolt: (px, seconds) => page.slam(0, px, seconds), ...(view ? { view: { ...view, eye: page.eye, direct: () => page.low?.() === true, world: new VoidWorld(page.scene, parent) } } : {}) };
    this.film = new ElementGather(parent, host, files, "space", reduced); this.group = this.film.group;
  }
  get ready() { return this.film.ready; } get error() { return this.film.error; } get active() { return this.film.active; }
  get apart() { return this.film.stage.act.apart ?? []; }
  get clock() { return this.film.active ? this.film.clock + OPENS : 0; }
  prepareWater(renderer: THREE.WebGLRenderer) { this.film.prepareWater(renderer); }
  cast(seed?: number) { this.film.cast(seed); }
  update(dt: number) { this.film.update(dt); }
  clear() { this.film.clear(); }
  dispose() { this.film.dispose(); }
}

/** Beside a self of the hero: there is one hole in space and one court to fall into it, the hero's own. The self's blows land by the rules; nothing more is drawn for them. */
class Unseen implements ForgeModule {
  readonly group = new THREE.Group(); readonly ready = true; readonly error = null; active = false; clock = 0;
  constructor(parent: THREE.Object3D) { this.group.name = "void-sword-self"; parent.add(this.group); }
  cast() { this.active = true; this.clock = 0; }
  update(dt: number) { this.clock += dt; if (this.clock * 60 >= tickOf(BLAST + ENDS)) this.clear(); }
  clear() { this.active = false; this.clock = 0; }
}

export const VOID_LOOK: ForgeLook = {
  async prepare() {
    const floor = await backstage.steps(spaceFloor());
    return (parent, page, files, reduced) => new VoidSword(parent, page, files, reduced, floor);
  },
  light: "#a58cff", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], marched: true, exact: true, scale: VOID_SCALE, follows: true,
  make: (parent, own, files, reduced) => own.echo ? new Unseen(parent) : new VoidSword(parent, own, files, reduced),
};
