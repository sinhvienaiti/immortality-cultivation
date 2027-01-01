import * as THREE from "three";
/** Stands in for a point light of the lab's scene: the page burns one of the four lamps every skill shares in its place, so nothing is relinked.
 * Set its `position`, `intensity` and `color` as on a light; it may hang anywhere in the skill's tree or nowhere. */
export class PageLamp extends THREE.Object3D {
  readonly color: THREE.Color;
  constructor(colour: number, public intensity: number, public distance: number, public decay = 2) { super(); this.color = new THREE.Color(colour); }
}
