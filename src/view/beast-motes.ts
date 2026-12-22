/** Death aftermath: existing star_07 motes and a faint circle_05 ground halo in one fixed pool. */
import * as THREE from "three";

export const BEAST_MOTE_CAPACITY = 256;
export const BEAST_MOTE_ALPHA = 0.32;
export const BEAST_MOTE_MAX_S = 0.8;
export const BEAST_MOTE_MIN_M = 0.65;
export const BEAST_HALO_ALPHA = 0.055;

export interface BeastMotesOptions {
  readonly texture: THREE.Texture;
  readonly haloTexture?: THREE.Texture;
  readonly capacity?: number;
}

export interface BeastMotes {
  debugPoolCounts(): { live: number; capacity: number; kind: "pool" };
  readonly object3d: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly active: number;
  readonly spawned: number;
  spawn(x: number, y: number, z: number, rgb: readonly [number, number, number], n: number): void;
  update(nowS: number): void;
  clear(): void;
  dispose(): void;
}

const VERTEX = /* glsl */ `
attribute vec4 iSpawn;
attribute vec4 iDrift;
attribute vec4 iTint;
attribute float iKind;
uniform float uNow;
varying vec2 vUv;
varying vec4 vTint;
varying float vKind;
void main() {
  float age = max(0.0, uNow - iSpawn.w);
  float u = clamp(age / iDrift.w, 0.0, 1.0);
  float fade = smoothstep(0.0, 0.06, age) * (1.0 - u) * (1.0 - u);
  vUv = uv;
  vKind = iKind;
  vTint = vec4(iTint.rgb, fade * (iKind > 0.5 ? ${BEAST_HALO_ALPHA} : ${BEAST_MOTE_ALPHA}));
  vec3 centre = iSpawn.xyz + iDrift.xyz * age;
  if (iKind > 0.5) {
    // The supplied circle art sits under the body, in this same instanced draw.
    centre += vec3(position.x, 0.0, position.y) * iTint.w * (0.8 + 0.3 * u);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(centre, 1.0);
    return;
  }
  vec4 view = modelViewMatrix * vec4(centre, 1.0);
  // Camera-facing art; code only places and fades the supplied sprite.
  view.xy += position.xy * iTint.w * (0.8 + 0.2 * u);
  gl_Position = projectionMatrix * view;
}`;
const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uHalo;
varying vec2 vUv;
varying vec4 vTint;
varying float vKind;
void main() {
  vec4 art = vKind > 0.5 ? texture2D(uHalo, vUv) : texture2D(uMap, vUv);
  gl_FragColor = vec4(art.rgb * vTint.rgb, art.a * vTint.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The caller owns the injected texture. All records, attributes and meshes are created here. */
export function createBeastMotes(opts: BeastMotesOptions): BeastMotes {
  const capacity = Math.max(1, Math.floor(opts.capacity ?? BEAST_MOTE_CAPACITY));
  const geometry = new THREE.PlaneGeometry(1, 1);
  const starts = new Float32Array(capacity * 4);
  const drifts = new Float32Array(capacity * 4);
  const colours = new Float32Array(capacity * 4);
  const kinds = new Float32Array(capacity);
  const births = new Float64Array(capacity).fill(-1e9);
  const lifetimes = new Float64Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    starts[i * 4 + 3] = -1e9;
    drifts[i * 4 + 3] = 1;
  }
  const startAttr = new THREE.InstancedBufferAttribute(starts, 4).setUsage(THREE.DynamicDrawUsage);
  const driftAttr = new THREE.InstancedBufferAttribute(drifts, 4).setUsage(THREE.DynamicDrawUsage);
  const colourAttr = new THREE.InstancedBufferAttribute(colours, 4).setUsage(THREE.DynamicDrawUsage);
  const kindAttr = new THREE.InstancedBufferAttribute(kinds, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("iSpawn", startAttr);
  geometry.setAttribute("iDrift", driftAttr);
  geometry.setAttribute("iTint", colourAttr);
  geometry.setAttribute("iKind", kindAttr);
  const material = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: opts.texture }, uHalo: { value: opts.haloTexture ?? opts.texture }, uNow: { value: 0 } },
    vertexShader: VERTEX, fragmentShader: FRAGMENT,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = "beast-death-motes";
  mesh.frustumCulled = false;
  mesh.visible = false;
  let cursor = 0;
  let total = 0;
  let active = 0;
  let now = 0;
  return {
    debugPoolCounts: () => ({ live: active, capacity, kind: "pool" }),
    object3d: mesh,
    get active(): number { return active; },
    get spawned(): number { return total; },
    spawn(x, y, z, rgb, n): void {
      const count = Math.max(0, Math.floor(n));
      const halo = opts.haloTexture !== undefined && count > 2;
      for (let i = 0; i < count + (halo ? 1 : 0); i += 1) {
        const isHalo = i === count;
        const slot = cursor;
        cursor = (cursor + 1) % capacity;
        const k = slot * 4;
        // Deterministic variation independent of render rate and simulation RNG.
        const phase = total * 2.39996323;
        const life = 0.5 + (total % 4) * 0.1;
        const dx = Math.cos(phase);
        const dz = Math.sin(phase);
        starts[k] = x + (isHalo ? 0 : dx * 0.18);
        starts[k + 1] = isHalo ? 0.035 : y + (total % 3) * 0.08;
        starts[k + 2] = z + (isHalo ? 0 : dz * 0.18);
        starts[k + 3] = now;
        drifts[k] = isHalo ? 0 : dx * 0.6;
        drifts[k + 1] = isHalo ? 0 : 0.65 + (total % 3) * 0.15;
        drifts[k + 2] = isHalo ? 0 : dz * 0.6;
        drifts[k + 3] = life;
        colours[k] = Math.max(0, Math.min(0.9, rgb[0]));
        colours[k + 1] = Math.max(0, Math.min(0.9, rgb[1]));
        colours[k + 2] = Math.max(0, Math.min(0.9, rgb[2]));
        colours[k + 3] = isHalo ? 1.8 : BEAST_MOTE_MIN_M + (total % 4) * 0.06;
        kinds[slot] = isHalo ? 1 : 0;
        if (now - births[slot]! >= lifetimes[slot]! - 1e-9) active += 1;
        births[slot] = now;
        lifetimes[slot] = life;
        total += 1;
      }
      startAttr.needsUpdate = driftAttr.needsUpdate = colourAttr.needsUpdate = kindAttr.needsUpdate = true;
      mesh.visible = count > 0 || active > 0;
    },
    update(nowS): void {
      now = nowS;
      material.uniforms.uNow!.value = nowS;
      active = 0;
      for (let i = 0; i < capacity; i += 1) if (nowS - births[i]! < lifetimes[i]! - 1e-9) active += 1;
      mesh.visible = active > 0;
    },
    clear(): void { births.fill(-Infinity); lifetimes.fill(0); active = 0; mesh.visible = false; },
    dispose(): void {
      mesh.removeFromParent();
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
