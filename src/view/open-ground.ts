/** 647: D66 expanded stone field, formation and sparse seeded art props. View only. */
import * as THREE from "three";
import { ktx2Enabled } from "../kit/three/model-loader";
import { hasSidecar, loadArtHandle } from "./ktx2-assets";
import { OPEN_ARENA } from "../content/open-arena";
import type { StageDef } from "../content/types";
import type { GroundOptions } from "./ground";
import { createCliffAltar, updateCliffAltar } from "./cliff-altar";
import { openFloorGeometry } from "./open-rim";
import { SOFT, swaying } from "./world-touch";

const ROOT = "/assets/immortality-cultivation/ground/open-v1/";
export const OPEN_GROUND_URLS = {
  floor: ROOT + "floor-slab.v2.webp",
  normal: ROOT + "floor-slab.v2-normal.png",
  roughness: ROOT + "floor-slab.v2-roughness.png",
  disc: ROOT + "formation-disc.webp",
  emissive: ROOT + "formation-disc-emissive.webp",
} as const;
export const OPEN_TILE_M = 8;
// Peak values; the existing pulse only reduces these. Centre stays below 0.6.
export const OPEN_LIGHTING = { centreEmissive: 0.35, ringEmissive: 0.8, warm: 24, teal: 1.5 } as const;
export const OPEN_EDGE_BRIGHTNESS = 0.85;
// The painted disc occupies 1900 px of its 2048 px canvas (615i).
export const OPEN_DISC_M = 11 * 2048 / 1900;
export const OPEN_ENCLOSURE_ENABLED = false;
// Legacy camera/fog envelope for Van Kiem. No longer a slab of stone.
const apron = 4 + 12 * OPEN_TILE_M;
export const OPEN_GROUND_EXTENT = {
  minX: OPEN_ARENA.play.vertices[0].xMm / 1000 - apron,
  maxX: OPEN_ARENA.play.vertices[1].xMm / 1000 + apron,
  minZ: OPEN_ARENA.play.vertices[0].zMm / 1000 - apron,
  maxZ: OPEN_ARENA.play.vertices[2].zMm / 1000 + apron,
} as const;
export const OPEN_PROP_URLS = {
  a: ROOT + "edge-cluster-a.webp", b: ROOT + "edge-cluster-b.webp",
  c: ROOT + "edge-cluster-c.webp", d: ROOT + "edge-cluster-d.webp",
  pine: "/assets/immortality-cultivation/ground/cliff-altar-v2/bonsai-pine-a.png",
  lantern: "/assets/immortality-cultivation/ground/cliff-altar-v2/lantern-post-a.png",
  pillar: "/assets/immortality-cultivation/ground/cliff-altar-v2/pillar-stone-a.png",
} as const;
export interface OpenProp {
  readonly asset: keyof typeof OPEN_PROP_URLS; readonly x: number; readonly z: number;
  readonly width: number; readonly height: number; readonly radius: number; readonly yaw: number;
}
export const OPEN_PROP_COUNT = Math.round(OPEN_ARENA.play.widthMm * OPEN_ARENA.play.depthMm / 60_000_000);
/** Distance from a decoration to an entry→hero segment, in metres. */
export function openSpawnLaneDistance(x: number, z: number): number {
  const hx = OPEN_ARENA.hero.xMm / 1000, hz = OPEN_ARENA.hero.zMm / 1000;
  return Math.min(...Object.values(OPEN_ARENA.play.spawns).flat().map(p => {
    const dx = p.xMm / 1000 - hx, dz = p.zMm / 1000 - hz;
    const t = THREE.MathUtils.clamp(((x - hx) * dx + (z - hz) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.hypot(x - hx - t * dx, z - hz - t * dz);
  }));
}
/** Rejection sampling in the whole rectangle. Never reads or advances the sim RNG. */
export function openPropLayout(seed: number): OpenProp[] {
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const assets = Object.keys(OPEN_PROP_URLS) as (keyof typeof OPEN_PROP_URLS)[];
  const v = OPEN_ARENA.play.vertices, props: OpenProp[] = [];
  for (let attempt = 0; attempt < 100000 && props.length < OPEN_PROP_COUNT; attempt++) {
    const asset = assets[props.length % assets.length]!;
    const width = asset === "pine" ? 3 : asset === "lantern" ? 1.2 : asset === "pillar" ? 1.5 : 3;
    const height = asset === "lantern" ? 2.4 : 3;
    const radius = width / 2;
    const x = v[0].xMm / 1000 + radius + random() * ((v[1].xMm - v[0].xMm) / 1000 - 2 * radius);
    const z = v[0].zMm / 1000 + radius + random() * ((v[2].zMm - v[0].zMm) / 1000 - 2 * radius);
    if (Math.hypot(x - OPEN_ARENA.hero.xMm / 1000, z - OPEN_ARENA.hero.zMm / 1000) < 6 + radius || openSpawnLaneDistance(x, z) < 2 + radius) continue;
    if (props.some(p => Math.hypot(p.x - x, p.z - z) < p.radius + radius + 0.3)) continue;
    props.push({ asset, x, z, width, height, radius, yaw: (random() - 0.5) * 0.12 });
  }
  if (props.length !== OPEN_PROP_COUNT) throw new Error(`Open props: ${props.length}/${OPEN_PROP_COUNT}, seed ${seed}`);
  return props;
}
function placeOpenProps(group: THREE.Object3D, seed: number): void {
  const scatter = group.getObjectByName("open-scatter");
  if (!scatter || scatter.userData.seed === seed) return;
  const props = openPropLayout(seed), matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3();
  for (const child of scatter.children) {
    const mesh = child as THREE.InstancedMesh;
    mesh.count = 0;
    for (const p of props) if (p.asset === mesh.userData.asset) {
      rotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
      matrix.compose(new THREE.Vector3(p.x, 0.03, p.z), rotation, scale.set(p.width, p.height, 1));
      mesh.setMatrixAt(mesh.count++, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  scatter.userData.seed = seed; scatter.userData.layout = props;
}

export function openStageSeed(stage: StageDef): number {
  let seed = 2166136261;
  for (const c of stage.id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  return seed >>> 0;
}
/** Signed perpendicular distance to each positively oriented polygon edge. */
export function openEdgeDistances(x: number, z: number): number[] {
  return OPEN_ARENA.play.vertices.map((a, i, v) => {
    const b = v[(i + 1) % v.length]!;
    const dx = (b.xMm - a.xMm) / 1000, dz = (b.zMm - a.zMm) / 1000;
    return (dx * (z - a.zMm / 1000) - dz * (x - a.xMm / 1000)) / Math.hypot(dx, dz);
  });
}
/** Convex authored trapezoid; independent of the rectangular legacy bounds. */
export function insideOpenGround(x: number, z: number): boolean {
  return openEdgeDistances(x, z).every(d => d >= 0);
}
const CENTRE_EDGE_DISTANCE = Math.min(...openEdgeDistances(OPEN_ARENA.hero.xMm / 1000, OPEN_ARENA.hero.zMm / 1000));
export function openGroundBrightness(x: number, z: number): number {
  const t = THREE.MathUtils.clamp(Math.min(...openEdgeDistances(x, z)) / CENTRE_EDGE_DISTANCE, 0, 1);
  return OPEN_EDGE_BRIGHTNESS + (1 - OPEN_EDGE_BRIGHTNESS) * t * t * (3 - 2 * t);
}
const NOISE = /* glsl */ `
float openHash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7)) + openSeed) * 43758.5453); }
float openNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(openHash(i),openHash(i+vec2(1,0)),f.x),mix(openHash(i+vec2(0,1)),openHash(i+vec2(1,1)),f.x),f.y);
}`;
export function openFloorMaterial(textures: Record<keyof typeof OPEN_GROUND_URLS, THREE.Texture>, seed: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: textures.floor, normalMap: textures.normal, roughnessMap: textures.roughness, roughness: 1, normalScale: new THREE.Vector2(0.65, 0.65), metalness: 0 });
  material.onBeforeCompile = shader => {
    shader.uniforms.openSeed = { value: seed % 65536 };
    shader.uniforms.openCentreDistance = { value: CENTRE_EDGE_DISTANCE };
    shader.uniforms.openEdges = { value: OPEN_ARENA.play.vertices.map((a, i, v) => {
      const b = v[(i + 1) % v.length]!;
      const dx = (b.xMm - a.xMm) / 1000, dz = (b.zMm - a.zMm) / 1000, length = Math.hypot(dx, dz);
      return new THREE.Vector3(-dz / length, dx / length, (dz * a.xMm - dx * a.zMm) / (1000 * length));
    }) };
    const declarations = `uniform float openSeed; varying vec2 vOpenGround;\n${NOISE}\n`;
    shader.vertexShader = declarations + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>", `#include <uv_vertex>
      vOpenGround = position.xz;
      // Smooth hash offsets across 24 m cells: no UV seams or extra texture taps.
      vec2 openOffset = vec2(openNoise(position.xz/24.0), openNoise(position.xz/24.0+vec2(37,19))) * 0.44;
      vec2 openUv = normal.y < 0.5 ? uv : position.xz / 8.0 + openOffset;
      vMapUv = openUv; vNormalMapUv = openUv; vRoughnessMapUv = openUv;
    `);
    shader.fragmentShader = `uniform vec3 openEdges[4]; uniform float openCentreDistance;\n` + declarations + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      // Broad 12–20 m colour fields break the repeated slab rhythm.
      float openTone = openNoise(vOpenGround / 16.0);
      float openHue = openNoise(vOpenGround / 12.0 + vec2(11, 29));
      diffuseColor.rgb *= (0.94 + 0.12 * openTone) * mix(vec3(0.97, 1.0, 1.03), vec3(1.03, 1.0, 0.97), openHue);
      float openDamp = smoothstep(0.65, 0.9, openNoise(vOpenGround / 20.0 + vec2(47, 3)));
      float openDust = smoothstep(0.68, 0.92, openNoise(vOpenGround / 14.0 + vec2(7, 61)));
      diffuseColor.rgb *= 1.0 - 0.04 * openDamp - 0.025 * openDust;
      float openNearest = 1000.0;
      for (int edge = 0; edge < 4; edge++) openNearest = min(openNearest, dot(openEdges[edge], vec3(vOpenGround, 1.0)));
      diffuseColor.rgb *= mix(${OPEN_EDGE_BRIGHTNESS.toFixed(2)}, 1.0, smoothstep(0.0, openCentreDistance, openNearest));
    `);
    // r170 attenuates a finite point light to exactly zero at its radius.
    // Skip both attenuation and the physical BRDF outside the light, keeping
    // the original loop (including dark-light and shadow checks) intact.
    const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
      /getPointLightInfo\( pointLight,[\s\S]*?RE_Direct\( directLight,[^;]+;/,
      `if (pointLight.distance <= 0.0 || distance(pointLight.position, geometryPosition) <= pointLight.distance) {
        $&
      }`,
    );
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", lights);
  };
  material.customProgramCacheKey = () => "open-floor-xa314";
  return material;
}
export function openFormationPulse(seconds: number): number { return 0.9 - 0.1 * Math.cos(seconds * Math.PI * 2 / 3); }
/** Called before drawing each frame; lights already exist when shaders compile. */
export function updateOpenGround(group: THREE.Object3D, seconds: number, reduced = false, seed?: number): void {
  if (seed !== undefined) placeOpenProps(group, seed);
  if (OPEN_ENCLOSURE_ENABLED) updateCliffAltar(group, seconds, reduced);
  const pulse = reduced ? 0.9 : openFormationPulse(seconds);
  const disc = group.getObjectByName("open-formation-disc") as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | undefined;
  if (disc) disc.material.emissiveIntensity = OPEN_LIGHTING.ringEmissive * pulse;
  const warm = group.getObjectByName("open-ward-warm") as THREE.PointLight | undefined;
  const teal = group.getObjectByName("open-ward-teal") as THREE.PointLight | undefined;
  if (warm) warm.intensity = OPEN_LIGHTING.warm * pulse;
  if (teal) teal.intensity = OPEN_LIGHTING.teal * pulse;
}
export function createOpenGround(stage: StageDef, options: GroundOptions = {}): THREE.Group {
  const group = new THREE.Group(); group.name = "ground";
  const loader = options.textureLoader ?? (typeof document === "undefined" ? { load: () => new THREE.Texture() } : new THREE.TextureLoader());
  const textures = {} as Record<keyof typeof OPEN_GROUND_URLS, THREE.Texture>;
  for (const key of Object.keys(OPEN_GROUND_URLS) as (keyof typeof OPEN_GROUND_URLS)[]) {
    const url = OPEN_GROUND_URLS[key];
    const texture = !options.textureLoader && typeof document !== "undefined" && hasSidecar(url) && ktx2Enabled()
      ? loadArtHandle(url) : loader.load(url);
    texture.colorSpace = key === "normal" || key === "roughness" ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    if (key === "floor" || key === "normal" || key === "roughness") texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    textures[key] = texture;
  }
  const seed = options.seed ?? openStageSeed(stage);
  const floor = new THREE.Mesh(openFloorGeometry(), openFloorMaterial(textures, seed)); floor.name = "ground-field"; group.add(floor);
  floor.material.addEventListener("dispose", () => { for (const texture of Object.values(textures)) texture.dispose(); });
  const discGeometry = new THREE.PlaneGeometry(OPEN_DISC_M, OPEN_DISC_M); discGeometry.rotateX(-Math.PI/2);
  const disc = new THREE.Mesh(discGeometry, new THREE.MeshStandardMaterial({ map: textures.disc, emissiveMap: textures.emissive, emissive: 0xffffff, emissiveIntensity: OPEN_LIGHTING.ringEmissive * openFormationPulse(0), transparent: true, depthWrite: false, roughness: 0.78, metalness: 0.15 }));
  // Mask the existing emissive art: dim core, full strength only on its outer ring.
  disc.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      #ifdef USE_EMISSIVEMAP
        float openRing = smoothstep(0.27, 0.42, length(vEmissiveMapUv - vec2(0.5)));
        totalEmissiveRadiance *= mix(${(OPEN_LIGHTING.centreEmissive / OPEN_LIGHTING.ringEmissive).toFixed(6)}, 1.0, openRing);
      #endif
    `);
  };
  disc.material.customProgramCacheKey = () => "open-disc-615b-ring";
  disc.name = "open-formation-disc"; disc.position.set(0, 0.012, OPEN_ARENA.hero.zMm / 1000); disc.renderOrder = 1; group.add(disc);
  const warm = new THREE.PointLight(0xffce78, OPEN_LIGHTING.warm * openFormationPulse(0), 9, 2); warm.name = "open-ward-warm"; warm.position.set(0, 1.5, -18);
  const teal = new THREE.PointLight(0x65c8bc, OPEN_LIGHTING.teal * openFormationPulse(0), 7, 2); teal.name = "open-ward-teal"; teal.position.set(0, 0.8, -21.5);
  group.add(warm, teal);
  // Retain 627b/644 enclosure implementation behind an explicit disabled flag.
  if (OPEN_ENCLOSURE_ENABLED) group.add(createCliffAltar(seed, { load: url =>
    !options.textureLoader && typeof document !== "undefined" && hasSidecar(url) && ktx2Enabled()
      ? loadArtHandle(url) : loader.load(url) }));
  const scatter = new THREE.Group(); scatter.name = "open-scatter"; group.add(scatter);
  for (const [asset, url] of Object.entries(OPEN_PROP_URLS)) {
    const map = !options.textureLoader && typeof document !== "undefined" && hasSidecar(url) && ktx2Enabled()
      ? loadArtHandle(url) : loader.load(url);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const geometry = new THREE.PlaneGeometry(1, 1, 1, 4); geometry.translate(0, 0.5, 0); // four rows, so that it can bend (world-touch.ts)
    const material = swaying(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide }), SOFT[asset]!);
    material.addEventListener("dispose", () => map.dispose());
    const mesh = new THREE.InstancedMesh(geometry, material, OPEN_PROP_COUNT);
    material.addEventListener("dispose", () => mesh.dispose());
    mesh.name = "open-scatter-" + asset; mesh.userData.asset = asset; mesh.renderOrder = 2;
    scatter.add(mesh);
  }
  placeOpenProps(group, seed);
  return group;
}
