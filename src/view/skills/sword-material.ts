/**
 * The real sword's look in every skill (owner 03/11/2026: "rõ ràng chúng ta đã có hình ảnh kiếm r, sao hình bạn
 * dùng trong skill lại như kiểu là tự style ra vậy"): the equipped weapon's own PBR material (its base colour,
 * ORM and normal maps, the full GLB or its textured LOD) under the scene's light, patched with only what may sit
 * around a real sword (the brief of 03/11):
 * - a narrow white-hot edge line along each cutting edge (the outer ~12 % of each half, so ≤ 30 % of the blade's
 *   width; HDR, the only part that blooms), brighter with the skill's charge (`glow`) and a hit (`flash`);
 * - a soft fresnel rim in the skill's colour (≤ 0.9);
 * - the jade's own soft light (a hue mask on the colour map, measured on the Tripo map; it only fills the headroom
 *   under the bloom threshold, so the ring and beads glow without blooming into a blob);
 * - a hit flash that lifts the sword toward its own colours, and a noisy dissolve with a light edge for appearing
 *   from and melting into light (instead of an alpha fade, which an opaque metal cannot do).
 * Never a tint over the texture, a glow card over the blade, or a stand-in shape. Per-instance values come from two
 * instanced attributes the sword sets own (blades.ts BladeSet): `iFx` (glow, flash, dissolve, seed) and `iRim`
 * (the rim colour, linear). `aEdge` (per vertex, `edgeField`) is the blade's edge field: |x| / the blade's half
 * width at that height, 0 on the spine, 1 at the edge, 0 off the blade.
 * SWORD_LIGHT is one uniform for every skill sword: while the screen effects dim the world's lights (darkening),
 * the host raises it by the inverse, so the swords keep the scene's normal light on a darkened field.
 */
import * as THREE from "three";

/** Gain on the skill swords' lit colour (direct and image-based light, not their emission); the host sets it. */
export const SWORD_LIGHT: { value: number } = { value: 1 };

/** The edge line's light (linear, HDR × glow): a cyan-tinted white, so its bloom reads cyan, not a white smear. */
export const EDGE_HOT: readonly [number, number, number] = [0.62 * 3.6, 0.88 * 3.6, 1.0 * 3.6];

/**
 * The element's look on every skill sword (canon D59; element-kit.ts BladeLook): one set of uniforms shared by the
 * swords' materials and the impostors. `edge` is the edge line's light (Metal: EDGE_HOT); `mode` 0 steel, 1 furnace.
 * Furnace (Fire, 03/11/2026): the same real sword, its body darkened to hot iron (× `char`), a heat band (`heat`,
 * ≤ 0.9 with its flicker) rising from the spine to the cutting edges and flickering along the blade on `time`, the
 * edge line in molten white-gold, and the jade turned to embers. Steel never reads `heat`, `char`, `heatFrom` or
 * `time`. `heatFrom` (SWORD_AURA Q3, owner 03/11: "Có, đổi"): where the heat band starts on the edge field; 0.05 is
 * the old furnace (the whole face glowing like heated iron), Fire's 0.55 leaves dark steel with hot edges and the fire
 * round the blade.
 */
export const SWORD_LOOK = {
  edge: { value: new THREE.Vector3(EDGE_HOT[0], EDGE_HOT[1], EDGE_HOT[2]) },
  mode: { value: 0 },
  heat: { value: new THREE.Vector3(0, 0, 0) },
  char: { value: 1 },
  heatFrom: { value: 0.05 },
  /** Seconds for the furnace's flicker (the element kit advances it while it draws). */
  time: { value: 0 },
};

/** Puts an element's blade look on every skill sword (no allocation). */
export function applyBladeLook(look: { readonly mode: "steel" | "furnace"; readonly edge: readonly [number, number, number]; readonly heat?: readonly [number, number, number]; readonly char?: number; readonly heatFrom?: number }): void {
  SWORD_LOOK.edge.value.set(look.edge[0], look.edge[1], look.edge[2]);
  SWORD_LOOK.mode.value = look.mode === "furnace" ? 1 : 0;
  const h = look.heat ?? [0, 0, 0];
  SWORD_LOOK.heat.value.set(h[0], h[1], h[2]);
  SWORD_LOOK.char.value = look.char ?? 1;
  SWORD_LOOK.heatFrom.value = look.heatFrom ?? 0.05;
}

/**
 * The heat band's start on the edge field: the old furnace keeps its constant expression (0.05, bit for bit), any
 * other start reads the uniform (GLSL, shared by the swords' material and the impostors).
 */
export const HEAT_BAND = (heatFrom: string, field: string): string => `(${heatFrom} <= 0.0501 ? smoothstep(0.05, 0.85, ${field}) : smoothstep(${heatFrom}, 0.85, ${field}))`;

const PARS_VERTEX = /* glsl */ `
attribute float aEdge;
attribute vec4 iFx;
attribute vec3 iRim;
varying vec3 vSwP;
varying float vSwE;
varying vec4 vSwFx;
varying vec3 vSwRim;
`;

const PARS_FRAGMENT = /* glsl */ `
uniform vec3 uSwEdge;
uniform float uSwMode;
uniform vec3 uSwHeat;
uniform float uSwChar;
uniform float uSwHeatFrom;
uniform float uSwTime;
uniform vec3 uSwJade;
uniform float uSwLight;
uniform float uSwBladeFrom;
varying vec3 vSwP;
varying float vSwE;
varying vec4 vSwFx;
varying vec3 vSwRim;
float swHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float swNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(swHash(i), swHash(i + vec3(1.0, 0.0, 0.0)), u.x), mix(swHash(i + vec3(0.0, 1.0, 0.0)), swHash(i + vec3(1.0, 1.0, 0.0)), u.x), u.y);
  float b = mix(mix(swHash(i + vec3(0.0, 0.0, 1.0)), swHash(i + vec3(1.0, 0.0, 1.0)), u.x), mix(swHash(i + vec3(0.0, 1.0, 1.0)), swHash(i + vec3(1.0, 1.0, 1.0)), u.x), u.y);
  return mix(a, b, u.z);
}
`;

/** Dissolve (iFx.z: 0 whole … 1 gone): noise in the unit blade's space, seeded per instance; sets swDe, its light edge. */
const DISSOLVE = /* glsl */ `
  float swD = vSwFx.z;
  float swF = swNoise(vSwP * vec3(16.0, 7.0, 16.0) + vSwFx.w * 13.7) * 0.8 + clamp(0.5 - vSwP.y * 0.35, 0.0, 1.0) * 0.2;
  if (swD > 0.002 && swF < swD * 1.04) discard;
  float swDe = swD > 0.002 ? (1.0 - smoothstep(0.0, 0.07, swF - swD * 1.04)) : 0.0;
`;

/** The jade mask from the colour map (pale grey-green: green over red, not under blue; hand-sword.ts measured it). */
const JADE = /* glsl */ `
  vec3 swC = diffuseColor.rgb;
  float swJade = smoothstep(0.07, 0.17, (swC.g - swC.r) / max(swC.g, 0.04)) * smoothstep(-0.05, 0.0, swC.g - swC.b);
  // Furnace: the body darkens to hot iron under the scene's light (its own heat is emitted below).
  if (uSwMode > 0.5) diffuseColor.rgb *= uSwChar;
`;

const EMIT = /* glsl */ `
  float swGlow = vSwFx.x;
  float swFlash = vSwFx.y;
  float swOn = smoothstep(uSwBladeFrom, uSwBladeFrom + 0.04, vSwP.y) * (1.0 - smoothstep(0.985, 1.0, vSwP.y));
  float swLine = smoothstep(0.8, 0.95, vSwE) * swOn;
  // Under a pixel wide (a small or far sword) the line keeps its share of the pixel, not the pixel: at full
  // strength it bloomed over the whole blade and turned it into a white tube.
  swLine *= clamp(0.18 / max(fwidth(vSwE), 1e-3), 0.2, 1.0);
  float swRoot = 0.45 + 0.55 * smoothstep(uSwBladeFrom, 0.6, vSwP.y);
  totalEmissiveRadiance += uSwEdge * swLine * swRoot * min(swGlow + swFlash, 1.6);
  float swFr = pow(clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.6);
  totalEmissiveRadiance += vSwRim * swFr * (0.22 + 0.4 * swGlow + 0.5 * min(swFlash, 1.0));
  vec3 swTint = swC / max(max(swC.r, swC.g), max(swC.b, 1e-3));
  vec3 swJadeE = swTint * uSwJade * swJade * (0.16 + 0.24 * swGlow + 0.4 * min(swFlash, 1.0));
  if (uSwMode > 0.5) {
    // Furnace: the jade burns as embers; a heat band rises from the spine to the cutting edges, flickering along the
    // blade as it flies (noise on the blade's own space and time); the edge line above is the molten white-gold.
    swJadeE = uSwHeat * swJade * (0.35 + 0.35 * swGlow + 0.4 * min(swFlash, 1.0));
    float swFl = swNoise(vec3(vSwP.x * 9.0, vSwP.y * 10.0 - uSwTime * 2.8, vSwFx.w * 5.0 + uSwTime * 0.6));
    float swBand = ${HEAT_BAND("uSwHeatFrom", "vSwE")} * swOn;
    totalEmissiveRadiance += uSwHeat * swBand * (0.55 + 0.45 * swFl) * (0.75 + 0.5 * swGlow + 0.5 * min(swFlash, 1.0));
  }
  totalEmissiveRadiance += swJadeE;
  totalEmissiveRadiance += swC * min(swFlash, 1.5) * 0.55;
  totalEmissiveRadiance += uSwEdge * swDe * 0.7;
`;

/**
 * The light gain undoes the darkening of the world's lights (sun, hemisphere, key, rims, image-based light); the
 * point lights (the impact flashes) are never dimmed, so they enter at 1 / gain and leave at their own strength
 * (with the gain on them, an impact flash lit the swords 1.8–3.3× brighter than the beasts beside them during key 7
 * and K5).
 */
const POINT_LIGHT = "getPointLightInfo( pointLight, geometryPosition, directLight );";

/** The lit colour takes the light gain; the jade fills only the headroom under luminance 0.95 (no bloom). */
const OUTGOING = /* glsl */ `
  vec3 outgoingLight = (totalDiffuse + totalSpecular) * uSwLight + totalEmissiveRadiance;
  float swBase = dot(outgoingLight - swJadeE, vec3(0.299, 0.587, 0.114));
  float swJl = dot(swJadeE, vec3(0.299, 0.587, 0.114));
  outgoingLight -= swJadeE * (1.0 - min(1.0, max(0.0, 0.95 - swBase) / max(swJl, 1e-4)));
`;

export interface SwordMaterialOptions {
  /** Where the blade starts on the unit blade (y; just past the guard's band). */
  readonly bladeFrom: number;
  /** The jade's soft light (linear, ≤ 0.86); black: no jade glow. */
  readonly jade: readonly [number, number, number];
  /** Optional ô 1 copy only: hilt/guard emission gain, capped at a quarter of the blade's gain. */
  readonly hiltEmission?: number;
}

/** Patches a weapon's own material (cloned by the caller) into the skill swords' look. Load time only. */
export function patchSwordMaterial(material: THREE.MeshStandardMaterial, opts: SwordMaterialOptions): THREE.MeshStandardMaterial {
  const hilt = opts.hiltEmission === undefined ? undefined : Math.min(0.25, Math.max(0, opts.hiltEmission));
  const uniforms = {
    uSwEdge: SWORD_LOOK.edge,
    uSwMode: SWORD_LOOK.mode,
    uSwHeat: SWORD_LOOK.heat,
    uSwChar: SWORD_LOOK.char,
    uSwHeatFrom: SWORD_LOOK.heatFrom,
    uSwTime: SWORD_LOOK.time,
    uSwJade: { value: new THREE.Vector3(opts.jade[0], opts.jade[1], opts.jade[2]) },
    uSwLight: SWORD_LIGHT,
    uSwBladeFrom: { value: opts.bladeFrom },
    ...(hilt === undefined ? {} : { uSwHiltEmission: { value: hilt } }),
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = PARS_VERTEX + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n\tvSwP = position;\n\tvSwE = aEdge;\n\tvSwFx = iFx;\n\tvSwRim = iRim;");
    const frag = shader.fragmentShader
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n" + DISSOLVE)
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + JADE)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + EMIT + (hilt === undefined ? "" : /* glsl */ `
  // Only the slot-1 material opts in; this includes the GLB's own emission, rim, jade and hit flash.
  totalEmissiveRadiance *= mix(uSwHiltEmission, 1.0, smoothstep(uSwBladeFrom, uSwBladeFrom + 0.04, vSwP.y));
`))
      .replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin.replace(POINT_LIGHT, POINT_LIGHT + "\n\t\tdirectLight.color /= uSwLight;"))
      .replace("vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;", OUTGOING);
    if (!frag.includes("uSwLight + totalEmissiveRadiance")) throw new Error("[sword-material] three's physical shader changed: the light gain hook is missing");
    if (!frag.includes("directLight.color /= uSwLight;")) throw new Error("[sword-material] three's light chunk changed: the point lights' gain hook is missing");
    shader.fragmentShader = (hilt === undefined ? "" : "uniform float uSwHiltEmission;\n") + PARS_FRAGMENT + frag;
  };
  material.customProgramCacheKey = () => hilt === undefined ? "real-sword" : "real-sword-slot1-hilt";
  material.needsUpdate = true;
  return material;
}

/**
 * The blade's edge field as a vertex attribute `aEdge` on a unit blade (jian convention: tip +Y at 1, spine on
 * x = 0, flat facing ±Z): |x| over the blade's half width at that height, for y from `bladeFrom` to the tip; 0
 * elsewhere. Returns the half widths it measured (96 slices from `bladeFrom` to the tip, unit): the sword aura's
 * blade profile (blades.ts AuraAnchors). Load time only.
 */
export function edgeField(geometry: THREE.BufferGeometry, bladeFrom: number): Float32Array {
  const pos = geometry.getAttribute("position");
  const S = 96;
  const half = new Float32Array(S);
  const span = 1 - bladeFrom;
  const slice = (y: number): number => Math.min(S - 1, Math.max(0, Math.floor(((y - bladeFrom) / span) * S)));
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y < bladeFrom || y > 1.001) continue;
    const s = slice(y);
    const x = Math.abs(pos.getX(i));
    if (x > half[s]!) half[s] = x;
  }
  // Empty slices take the nearest filled one toward the guard (the profile only narrows toward the tip).
  for (let s = 1; s < S; s += 1) if (half[s]! <= 0) half[s] = half[s - 1]!;
  const e = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y < bladeFrom || y > 1.001) continue;
    e[i] = Math.min(1, Math.abs(pos.getX(i)) / Math.max(half[slice(y)]!, 1e-4));
  }
  geometry.setAttribute("aEdge", new THREE.BufferAttribute(e, 1));
  return half;
}

/**
 * The roll (rad, round the blade's own axis) that turns a unit blade laid along a direction so its flat faces a
 * camera (WEAPON_DESIGN §2 rule 4: the motifs lie on the face toward the camera), so the hollow ring reads as an O
 * at any size. Continuous in the direction. No allocation.
 */
export class FaceRoll {
  private readonly q = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly d = new THREE.Vector3();
  private readonly e = new THREE.Vector3();
  private readonly n = new THREE.Vector3();

  of(cam: THREE.Vector3, x: number, y: number, z: number, dx: number, dy: number, dz: number): number {
    const d = this.d.set(dx, dy, dz);
    if (d.lengthSq() < 1e-10) return 0;
    d.normalize();
    this.q.setFromUnitVectors(this.up, d);
    const e = this.e.set(1, 0, 0).applyQuaternion(this.q);
    const n = this.n.set(0, 0, 1).applyQuaternion(this.q);
    let vx = cam.x - x;
    let vy = cam.y - y;
    let vz = cam.z - z;
    const vd = vx * d.x + vy * d.y + vz * d.z;
    vx -= d.x * vd;
    vy -= d.y * vd;
    vz -= d.z * vd;
    return Math.atan2(vx * e.x + vy * e.y + vz * e.z, vx * n.x + vy * n.y + vz * n.z);
  }
}
