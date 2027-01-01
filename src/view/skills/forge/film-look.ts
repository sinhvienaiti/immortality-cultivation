/** Two of the lab's sword films (earth/, water/) on the game's page, started by the rules (skill-views.ts), at the size their law uses. */
import * as THREE from "three";
import { labHost } from "./lab/host";
import type { GatherHost } from "./space/element-gather";
import { VoidWorld } from "./space/void-world";
import type { ForgeLook, ForgeModule, ForgePage } from "./view";

/** `daylight`: how light the world is, the darkest of what all skills ask. */
export type FilmHost = GatherHost & { daylight(): number };
/** A film as its lab made it. `clock` stands still for a moment when the blow lands; `watch`: seconds since the cast as the page counts them. */
export interface Film {
  readonly group: THREE.Group; readonly ready: boolean; readonly error: string | null; readonly active: boolean; readonly watch: number;
  /** What it marches in a picture of its own. */ readonly apart?: THREE.Object3D;
  prepareWater(renderer: THREE.WebGLRenderer): void | Generator<void, void>; cast(seed?: number): void; update(dt: number): void; clear(): void; dispose(): void;
}
class Played implements ForgeModule {
  constructor(private readonly film: Film) {}
  get group() { return this.film.group; } get ready() { return this.film.ready; } get error() { return this.film.error; } get active() { return this.film.active; } get clock() { return this.film.watch; } get apart() { return this.film.apart; }
  prepareWater(renderer: THREE.WebGLRenderer) { return this.film.prepareWater(renderer); }
  cast(seed?: number) { this.film.cast(seed); }
  update(dt: number) { this.film.update(dt); }
  clear() { this.film.clear(); }
  dispose() { this.film.dispose(); }
}
/** Beside a self of the hero: there is one ground to break, the hero's own. The self's blows land by the rules; nothing more is drawn for them. */
class Unseen implements ForgeModule {
  readonly group = new THREE.Group(); readonly ready = true; readonly error = null; active = false; clock = 0;
  constructor(parent: THREE.Object3D, name: string, private readonly end: number) { this.group.name = name + "-self"; parent.add(this.group); }
  cast() { this.active = true; this.clock = 0; }
  update(dt: number) { this.clock += dt; if (this.clock >= this.end) this.clear(); }
  clear() { this.active = false; this.clock = 0; }
}
const hostOf = (page: ForgePage, parent: THREE.Object3D): FilmHost => { const { view, ...lab } = labHost(page); return { ...lab, daylight: page.daylight, ...(view ? { view: { ...view, eye: page.eye, direct: () => page.low?.() === true, world: new VoidWorld(page.scene, parent) } } : {}) }; };

/** `end`: its last second; `scale`: its law's. */
export const filmLook = (o: { name: string; light: string; scale: number; end: number; film(parent: THREE.Object3D, host: FilmHost, files: string, reduced: boolean): Film }): ForgeLook => ({
  light: o.light, jolt: [[0, 0, 0, 0], [0, 0, 0, 0]], marched: true, exact: true, scale: o.scale, follows: true,
  make: (parent, page, files, reduced) => page.echo ? new Unseen(parent, o.name, o.end) : new Played(o.film(parent, hostOf(page, parent), files, reduced)),
});
