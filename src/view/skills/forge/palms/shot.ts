/** The film's own camera (gale6-plan `film`) as a path of the game's: read off from the place it has reached to where it starts home. Metres of the game from the hero's feet. */
import * as THREE from "three";
import { TEMPEST_PALMS_SCALE as SCALE } from "../../../../content/data/tempest-palms";
import type { SkillCameraKey } from "../../../skill-camera";
import { film, HIT, LATE } from "./gale6-plan";

/** Ticks: the storm stands over the court; the camera leaves it. */
const THERE = 78, LEAVES = 580 + LATE;
/** Seconds it takes home (the film: till 18 ticks before its end). */
export const HOME = 3.9;
export function shotOf(play: THREE.PerspectiveCamera): SkillCameraKey[] {
  const hero = new THREE.Vector3(0, 0, 3), cam = new THREE.PerspectiveCamera(), way = new THREE.Vector3(), keys: SkillCameraKey[] = [];
  for (let f = THERE; f <= LEAVES; f += f >= HIT - 4 && f < HIT + 64 ? 2 : 12) {
    cam.fov = play.fov; cam.aspect = play.aspect; cam.position.copy(play.position); cam.quaternion.copy(play.quaternion); film(cam, f, true, hero, false);
    const e = cam.position; cam.getWorldDirection(way); const d = e.y / -way.y, at = (x: number, y: number, z: number) => [x * SCALE, y * SCALE, (z - hero.z) * SCALE] as const;
    keys.push({ tick: f, eye: at(e.x, e.y, e.z), look: at(e.x + way.x * d, 0, e.z + way.z * d), fov: cam.fov });
  }
  film(cam, 0, false, hero, true); return keys; // gives the borrowed lens back
}
