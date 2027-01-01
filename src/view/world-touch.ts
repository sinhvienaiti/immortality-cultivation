/**
 * What a skill's court (skills/world-court.ts) may do to the pictures of foes and plants. The sim never sees it: a beast's place, its hits and
 * its pushes stay the rules'. While no court is open every number here is 0 and both pictures are drawn exactly as without this file.
 */
import * as THREE from "three";
import type { BeastState } from "../content/types";
import type { CrowdInstance } from "./crowd";

/** Courts that can be open at once, and the bursts each one remembers. */
export const TOUCHES = 2, BLOWS = 4;

export interface Toucher {
  pose(beast: BeastState, drawn: CrowdInstance): void;
  /** A beast that has fallen and is about to be drawn: `age` seconds ago, `gone` 0…1 dissolved. True: it lies on a burning court, is drawn black and goes slowly to ash. */
  fallen?(serial: number, age: number, gone: number, drawn: CrowdInstance): boolean;
}
const open: (Toucher | null)[] = Array.from({ length: TOUCHES }, () => null);
let some = 0;

const vec4s = (n: number) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));
/** Shared by every plant material. `at`: x, z, how far it is felt (0: closed), how hard it draws 0…1. `blow`: age, reach, strength, and for a blast (outwards only, radians) its speed. `lamp`: x, y, z, power. */
export const TOUCH = {
  uTouchAt: { value: vec4s(TOUCHES) },
  uTouchBlow: { value: vec4s(TOUCHES * BLOWS) },
  uTouchLamp: { value: vec4s(TOUCHES) },
  uTouchHue: { value: Array.from({ length: TOUCHES }, () => new THREE.Vector3()) },
  /** What stood here is gone for now: x, z, radius, 0…1. */
  uTouchGone: { value: vec4s(TOUCHES) },
  uTouchTime: { value: 0 },
};

/** A place for `who`, or -1 when both are taken (the third court still breaks its floor, it only moves nothing). */
export function takeTouch(who: Toucher): number {
  const i = open.indexOf(null);
  if (i >= 0) { open[i] = who; some++; }
  return i;
}
export function dropTouch(slot: number): void {
  if (slot < 0 || open[slot] === null) return;
  open[slot] = null; some--;
  TOUCH.uTouchAt.value[slot]!.set(0, 0, 0, 0); TOUCH.uTouchLamp.value[slot]!.set(0, 0, 0, 0); TOUCH.uTouchGone.value[slot]!.set(0, 0, 0, 0);
  for (let k = 0; k < BLOWS; k++) TOUCH.uTouchBlow.value[slot * BLOWS + k]!.set(0, 0, 0, 0);
}
/** Called with each beast just before the crowd takes it (actors.ts). */
export function touchFoe(beast: BeastState, drawn: CrowdInstance): void {
  if (some === 0) return;
  for (let i = 0; i < TOUCHES; i++) open[i]?.pose(beast, drawn);
}
/** The same for a beast that has fallen. */
export function touchFallen(serial: number, age: number, gone: number, drawn: CrowdInstance): boolean {
  if (some === 0) return false;
  let burns = false;
  for (let i = 0; i < TOUCHES; i++) burns = open[i]?.fallen?.(serial, age, gone, drawn) === true || burns;
  return burns;
}

/** Seconds a ring needs to `r` metres when it runs to `reach`: fast at first, slower at its end. The shaders hold the same curve. */
export const passes = (reach: number, r: number): number => .3 * (1 - (1 - Math.min(1, r / reach)) ** (1 / 2.4));

/** How a standing thing sways, in radians towards the middle: blown back as each ring passes, bent far over by the breath in, let go, through upright and still. */
const SWAY = /* glsl */ `
uniform vec4 uTouchAt[${TOUCHES}], uTouchBlow[${TOUCHES * BLOWS}], uTouchLamp[${TOUCHES}], uTouchGone[${TOUCHES}]; uniform vec3 uTouchHue[${TOUCHES}]; uniform float uTouchTime, uTouchSoft; varying vec3 vTouch;
float touchEase(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
vec3 touchSway(vec3 foot, float tall, float up) {
  vec3 move = vec3(0.); vTouch = vec3(0.);
  for (int c = 0; c < ${TOUCHES}; c++) {
    vec4 at = uTouchAt[c]; if (at.z <= 0.) continue;
    vec2 to = at.xy - foot.xz; float r = max(length(to), .4), lean = 0., blown = 0.; to /= r;
    for (int k = 0; k < ${BLOWS}; k++) {
      vec4 b = uTouchBlow[c * ${BLOWS} + k]; if (b.y <= 0.) continue;
      if (b.w > 0.) { float g = b.x - r / b.w; if (g > 0.) blown += max(0., b.z - .015 * r) * (1. - touchEase((r - b.y) / 8.)) * (g < .12 ? touchEase(g / .12) : exp(-2.1 * (g - .12)) * cos(6.5 * (g - .12))); continue; } // a blast bends it away; it swings back and stands
      float e = b.x - .105 * (1. - pow(1. - min(1., r / b.y), .41667)); if (e <= 0.) continue;
      lean -= .17 * sqrt(b.z) * exp(-pow((e - .07) / .055, 2.));
      float loose = e - .36; lean += .62 * pow(b.z, .38) * (loose < 0. ? touchEase((e - .1) / .24) : exp(-3.4 * loose) * cos(10.5 * loose));
    }
    float h = fract(sin(dot(foot.xz, vec2(12.9898, 78.233))) * 43758.5453);
    lean = (lean + .4 * max(0., at.w - 1.)) * (1. - .4 * touchEase((r - 8.) / 12.)) * (1. - touchEase((r - at.z) / 8.)) + .03 * at.w * sin(uTouchTime * (17. + 9. * h) + h * 40.) - blown;
    float a = lean * uTouchSoft * up, rise = tall * up; move += vec3(to.x * sin(a), cos(a) - 1., to.y * sin(a)) * rise; vec4 gone = uTouchGone[c]; if (gone.w > 0.) move.y -= rise * cos(a) * gone.w * (1. - smoothstep(gone.z * .85, gone.z, length(gone.xy - foot.xz)));
    vec3 l = uTouchLamp[c].xyz - foot - vec3(0., rise, 0.); vTouch += uTouchHue[c] * uTouchLamp[c].w * 14. / (14. + dot(l, l));
  }
  return move;
}`;
/** Lets a standing picture (a quad from its foot up, instanced) sway and take the light of an open court. `soft` 1: a young tree, 0.1: a stone pillar. */
export function swaying(material: THREE.MeshBasicMaterial, soft: number): THREE.MeshBasicMaterial {
  const own = { value: soft };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, TOUCH); shader.uniforms.uTouchSoft = own;
    shader.vertexShader = SWAY + "\n" + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      vTouch = vec3(0.);
      if (uTouchAt[0].z + uTouchAt[1].z > 0.) { vec4 tStand = modelMatrix * instanceMatrix * vec4(transformed, 1.); tStand.xyz += touchSway((modelMatrix * instanceMatrix[3]).xyz, length(instanceMatrix[1].xyz), position.y); gl_Position = projectionMatrix * viewMatrix * tStand; }`);
    shader.fragmentShader = "varying vec3 vTouch;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight *= 1. + vTouch;\n#include <opaque_fragment>");
  };
  material.customProgramCacheKey = () => "open-scatter-touch";
  return material;
}
/** How far each picture on the open field gives way. */
export const SOFT: Readonly<Record<string, number>> = { pine: 1, a: .45, b: .45, c: .45, d: .45, lantern: .28, pillar: .08 };
