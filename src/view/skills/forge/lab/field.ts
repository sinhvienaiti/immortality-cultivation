/** The game's paving for slabs that a lab court cuts itself: the field's own maps, tone and seed, laid where the slab came from whatever way the skill faces. */
import { ownedElsewhere } from "../../../match-resources";
import * as THREE from "three";
import { OPEN_ARENA } from "../../../../content/open-arena";
import { OPEN_DISC_M, OPEN_EDGE_BRIGHTNESS, openFloorMaterial } from "../../../open-ground";

/** In the vertex shader: `fieldUv(p)` for a place of the world; keep it in `vField`. In the fragment shader: `fieldTone(vField)` times the colour. */
const NOISE = "uniform float openSeed; float openHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + openSeed) * 43758.5453); } float openNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(openHash(i), openHash(i + vec2(1, 0)), f.x), mix(openHash(i + vec2(0, 1)), openHash(i + vec2(1, 1)), f.x), f.y); }\n";
export const FIELD_VERTEX = NOISE + "uniform mat4 uField; varying vec2 vField; vec2 fieldUv(vec2 p) { return p / 8. + vec2(openNoise(p / 24.), openNoise(p / 24. + vec2(37, 19))) * .44; }\n";
export const FIELD_FRAGMENT = NOISE + "varying vec2 vField; vec3 fieldTone(vec2 p) { float damp = smoothstep(.65, .9, openNoise(p / 20. + vec2(47, 3))), dust = smoothstep(.68, .92, openNoise(p / 14. + vec2(7, 61))); return (.94 + .12 * openNoise(p / 16.)) * mix(vec3(.97, 1., 1.03), vec3(1.03, 1., .97), openNoise(p / 12. + vec2(11, 29))) * (1. - .04 * damp - .025 * dust); }\n";
/** Null on a stage without the open field: the skill then breaks no ground. */
export function fieldPaving(from: THREE.Object3D): { material: THREE.MeshStandardMaterial; uniforms: Record<string, THREE.IUniform> } | null {
  let top = from, frame = from; while (top.parent) { if (top.userData.forgeFrame) frame = top; top = top.parent; }
  const floor = top.getObjectByName("ground-field") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined, { map, normalMap, roughnessMap } = floor?.material ?? {}; if (!map || !normalMap || !roughnessMap) return null;
  // These maps remain on the field after the skill releases its slabs.
  ownedElsewhere(map); ownedElsewhere(normalMap); ownedElsewhere(roughnessMap);
  const material = openFloorMaterial({ floor: map, normal: normalMap, roughness: roughnessMap, disc: map, emissive: map }, 0); material.onBeforeCompile = () => {};
  return { material, uniforms: { uField: { value: frame.matrixWorld }, openSeed: { value: Number(top.getObjectByName("open-scatter")?.userData.seed ?? 0) % 65536 } } };
}

/** The field ends and dims towards its edges as the ground does. `paint` goes into the slabs' fragment shader after the map is read (with FIELD_FRAGMENT's `vField`, `fieldTone`). */
export function fieldEdges(): { uniforms: Record<string, THREE.IUniform>; declare: string; paint: string } {
  const corners = OPEN_ARENA.play.vertices, hero = OPEN_ARENA.hero, edges = corners.map((a, i) => { const b = corners[(i + 1) % corners.length]!, dx = (b.xMm - a.xMm) / 1000, dz = (b.zMm - a.zMm) / 1000, l = Math.hypot(dx, dz); return new THREE.Vector3(-dz / l, dx / l, (dz * a.xMm - dx * a.zMm) / (1000 * l)); });
  return { uniforms: { uEdge: { value: edges }, uMiddle: { value: Math.min(...edges.map(e => (e.x * hero.xMm + e.y * hero.zMm) / 1000 + e.z)) } }, declare: "uniform float uMiddle; uniform vec3 uEdge[4];\n",
    paint: `float fieldNear = 1000.; for (int i = 0; i < 4; i++) fieldNear = min(fieldNear, dot(uEdge[i], vec3(vField, 1.))); if (fieldNear < 0.) discard; diffuseColor.rgb *= fieldTone(vField) * mix(${OPEN_EDGE_BRIGHTNESS.toFixed(2)}, 1., smoothstep(0., uMiddle, fieldNear));` };
}
/** The painted disc round the hero's place, worn by the slabs that are cut out under it: it breaks with the stones it lies on. While they carry it the disc itself is put away. */
export class FieldDisc {
  readonly uniforms; private away = false;
  private constructor(private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) { const { map, emissiveMap } = mesh.material; this.uniforms = { uDisc: { value: ownedElsewhere(map!) }, uDiscGlow: { value: ownedElsewhere(emissiveMap!) }, uDiscAt: { value: new THREE.Vector4(0, 0, 1, 0) }, uDiscLit: { value: 0 }, uDiscWay: { value: map!.matrix } }; }
  static find(from: THREE.Object3D): FieldDisc | null { let top = from; while (top.parent) top = top.parent; const mesh = top.getObjectByName("open-formation-disc") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined; return mesh?.material.map && mesh.material.emissiveMap ? new FieldDisc(mesh) : null; }
  readonly declare = "uniform sampler2D uDisc, uDiscGlow; uniform vec4 uDiscAt; uniform mat3 uDiscWay; uniform float uDiscLit;\n";
  /** After the map is read; `deep`: the varying that is 0 on top of a slab. */
  paint(deep: string): string { return ` vec2 discAt = vec2(vField.x - uDiscAt.x, uDiscAt.y - vField.y) / uDiscAt.z + .5; float discOn = uDiscAt.w * step(${deep}, .004) * step(abs(discAt.x - .5), .5) * step(abs(discAt.y - .5), .5); vec3 discGlow = vec3(0.); float discLod = log2(max(length(dFdx(discAt)), length(dFdy(discAt))) * 2048. + 1e-5) - .5; if (discOn > .001) { vec2 discUv = (uDiscWay * vec3(discAt, 1.)).xy; vec4 discInk = textureLod(uDisc, discUv, discLod); discOn *= discInk.a; diffuseColor.rgb = mix(diffuseColor.rgb, discInk.rgb, discOn); discGlow = textureLod(uDiscGlow, discUv, discLod).rgb * uDiscLit * mix(.4375, 1., smoothstep(.27, .42, length(discAt - .5))); }`; }
  readonly shine = " totalEmissiveRadiance += discGlow * discOn;";
  /** Its own surface: smoother than the paving, without the paving's relief. */
  surface(fragment: string): string { return fragment.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .78, discOn);").replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, .15, discOn);").replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, discOn));"); }
  /** Once a frame while the slabs are drawn, and `false` when they are not. */
  carry(on: boolean): void {
    const d = this.mesh; if (!on) { if (this.away) { this.away = false; d.visible = true; } return; }
    if (!this.away && d.visible) { this.away = true; d.visible = false; } const m = d.material; this.uniforms.uDiscAt.value.set(d.position.x, d.position.z, OPEN_DISC_M, this.away ? m.opacity : 0); this.uniforms.uDiscLit.value = m.emissiveIntensity;
  }
}
