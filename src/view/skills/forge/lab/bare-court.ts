/** What to hide while a skill takes its picture of the bare court (space, blood): the lab hid its actors and plants; in the game the warnings, wards and swords of the
 * effect layer are to go as well, or they are printed on the slabs. A group with a lamp in it stays and its other parts go: fewer lamps would relink every material. */
import type * as THREE from "three";

const lamp = (o: THREE.Object3D): boolean => (o as THREE.Light).isLight === true;
const lit = (o: THREE.Object3D): boolean => { let any = false; o.traverse(c => { any ||= lamp(c); }); return any; };
const parts = (o: THREE.Object3D): THREE.Object3D[] => lamp(o) ? [] : lit(o) ? o.children.flatMap(parts) : [o];
export const notTheCourt = (hide: readonly (THREE.Object3D | null)[], scene: THREE.Scene, /** Off: only what is named. */ all = true): THREE.Object3D[] => [...hide, all ? scene.children.find(o => o.name === "fx") ?? null : null].flatMap(o => o ? parts(o) : []);
