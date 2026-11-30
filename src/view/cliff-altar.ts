/** 644: seeded organic direction-C kit; presentation only. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { OPEN_ARENA } from "../content/open-arena";
import type { GroundTextureLoader } from "./ground";

const ROOT = "/assets/immortality-cultivation/ground/cliff-altar-v2/";
export const CLIFF_ALTAR_URLS = {
  a: ROOT + "rim-a.png", b: ROOT + "rim-b.png", c: ROOT + "rim-c.png", d: ROOT + "rim-d.png",
  cornerA: ROOT + "rim-corner-a.png", cornerB: ROOT + "rim-corner-b.png",
  pineA: ROOT + "bonsai-pine-a.png", pineB: ROOT + "bonsai-pine-b.png", pineC: ROOT + "bonsai-pine-c.png",
  pillarA: ROOT + "pillar-stone-a.png", pillarB: ROOT + "pillar-stone-b.png",
  lanternA: ROOT + "lantern-post-a.png", lanternB: ROOT + "lantern-post-b.png",
  bridge: ROOT + "arch-bridge.png", light: ROOT + "light-pool-warm.png",
  lotus: ROOT + "floor-lotus-engrave.v2.png",
  clouds: "/assets/immortality-cultivation/ground/cliff-altar-v1/cloud-sea.png",
} as const;
export const CLOUD_SPEED_MPS = 0.18;
export const OPEN_CLOUD_BACKGROUND = "#465b68";
export type CliffSide = "left" | "top" | "right";
type Variant = "a" | "b" | "c" | "d";
type Asset = keyof typeof CLIFF_ALTAR_URLS;
export interface CliffPiece {
  readonly side: CliffSide;
  readonly asset: Asset;
  readonly kind: "rim" | "corner" | "pine" | "pillar" | "lantern" | "bridge";
  readonly x: number; readonly z: number;
  readonly width: number; readonly height: number;
  readonly rotation: number;
  readonly upright: boolean;
  readonly mirror: boolean;
}
export interface CliffSegment extends CliffPiece {
  readonly start: number; readonly end: number; readonly variant: Variant;
  readonly outward: number; readonly jitter: number;
}
export function cliffEdge(side: CliffSide) {
  const v = OPEN_ARENA.play.vertices;
  const [a, b] = side === "left" ? [v[3], v[0]] : side === "top" ? [v[0], v[1]] : [v[1], v[2]];
  const x = a.xMm / 1000, z = a.zMm / 1000;
  const dx = (b.xMm - a.xMm) / 1000, dz = (b.zMm - a.zMm) / 1000;
  const length = Math.hypot(dx, dz), tx = dx / length, tz = dz / length;
  return { x, z, tx, tz, nx: tz, nz: -tx, length };
}

/** Separate view RNG: never consumes an authoritative simulation stream. */
export function cliffAltarLayout(seed: number): { segments: CliffSegment[]; corners: CliffPiece[]; props: CliffPiece[] } {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const segments: CliffSegment[] = [], corners: CliffPiece[] = [], props: CliffPiece[] = [];
  const variants: Variant[] = ["a", "b", "c", "d"];
  let previous: Variant | undefined;
  let remaining: Variant[] = [];
  for (const side of ["left", "top", "right"] as const) {
    const e = cliffEdge(side);
    // Full 8 m canvases overlap their shoulders; the bottom edge stays open.
    const start = side === "left" ? 6.3 : 2;
    const end = e.length - (side === "right" ? 6.3 : 2);
    const count = Math.ceil((end - start) / 7);
    for (let i = 0; i < count; i++) {
      const along = start + (end - start) * i / (count - 1);
      if (!remaining.length) remaining = [...variants];
      const choices = remaining.filter(v => v !== previous);
      const variant = choices[Math.floor(random() * choices.length)]!; previous = variant;
      remaining.splice(remaining.indexOf(variant), 1);
      const outward = random() * 0.6;
      // Correlate yaw with clearance so even the full canvas stays outside play.
      const maxYaw = Math.min(THREE.MathUtils.degToRad(4), outward / 4);
      const jitter = (random() * 2 - 1) * maxYaw;
      segments.push({ side, kind: "rim", asset: variant, variant, start: along - 4, end: along + 4,
        x: e.x + e.tx * along + e.nx * (2 + outward), z: e.z + e.tz * along + e.nz * (2 + outward),
        width: 8, height: 4, rotation: Math.atan2(e.nx, e.nz) + jitter,
        upright: false, mirror: false, outward, jitter });
    }
    const kinds = side === "top" ? ["pine", "lantern", "pine", "lantern"] as const
      : ["pine", "pillar", "lantern", "bridge", "pine", "pillar", "lantern"] as const;
    for (const [i, kind] of kinds.entries()) {
      const along = e.length * (0.13 + 0.74 * (i + 0.5) / kinds.length) + (random() - 0.5) * 0.8;
      const topProp = side === "top";
      const scale = kind === "bridge" ? 0.6 : topProp ? 0.6 : 1;
      const width = (kind === "bridge" ? 8 : kind === "pine" ? 4 : 2) * scale;
      const height = 4 * scale;
      const distance = kind === "bridge" ? 2.4 + 0.1 * random()
        : topProp ? 0.8 + 0.2 * random() : kind === "pine" ? 2.1 + 0.2 * random() : 1.2 + 0.3 * random();
      const asset: Asset = kind === "pine" ? (["pineA", "pineB", "pineC"] as const)[Math.floor(random() * 3)]!
        : kind === "bridge" ? "bridge" : kind === "pillar" ? (random() < 0.5 ? "pillarA" : "pillarB")
        : (random() < 0.5 ? "lanternA" : "lanternB");
      props.push({ side, kind, asset, x: e.x + e.tx * along + e.nx * distance,
        z: e.z + e.tz * along + e.nz * distance, width, height,
        rotation: 0, upright: true, mirror: side === "right" });
    }
  }
  for (const [i, v] of OPEN_ARENA.play.vertices.slice(0, 2).entries()) {
    const side = i === 0 ? "left" : "right";
    const e = cliffEdge(side), top = cliffEdge("top");
    const length = Math.hypot(e.nx + top.nx, e.nz + top.nz), distance = 1.2 + random() * 0.3;
    corners.push({ side, kind: "corner", asset: i === 0 ? "cornerA" : "cornerB",
      x: v.xMm / 1000 + (e.nx + top.nx) / length * distance,
      z: v.zMm / 1000 + (e.nz + top.nz) / length * distance,
      width: 8, height: 8, rotation: 0, upright: false, mirror: i === 1 });
  }
  return { segments, corners, props };
}

/** Clip transparent corner art out of play, and start the lower cloud sea at 4 m. */
function outsidePlay(material: THREE.MeshBasicMaterial, distance: number): void {
  material.onBeforeCompile = shader => {
    shader.uniforms.cliffEdges = { value: OPEN_ARENA.play.vertices.map((a, i, v) => {
      const b = v[(i + 1) % 4]!, dx = (b.xMm - a.xMm) / 1000, dz = (b.zMm - a.zMm) / 1000;
      const length = Math.hypot(dx, dz);
      return new THREE.Vector3(-dz / length, dx / length, (dz * a.xMm - dx * a.zMm) / (1000 * length));
    }) };
    shader.vertexShader = "varying vec2 vCliffWorld;\n" + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n vCliffWorld = (modelMatrix * vec4(transformed, 1.0)).xz;");
    shader.fragmentShader = "varying vec2 vCliffWorld; uniform vec3 cliffEdges[4];\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      float cliffNearest = 1000.0;
      for (int edge = 0; edge < 4; edge++) cliffNearest = min(cliffNearest, dot(cliffEdges[edge], vec3(vCliffWorld, 1.0)));
      if (cliffNearest > -${distance.toFixed(1)}) discard;
    `);
  };
  material.customProgramCacheKey = () => "cliff-outside-627b-" + distance;
}

/** Authored planes: upright props use the locked camera's Y-axis billboard. */
function pieceGeometry(piece: CliffPiece): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(piece.width, piece.height);
  if (piece.upright) geometry.translate(0, piece.height / 2, 0);
  else geometry.rotateX(-Math.PI / 2);
  if (piece.mirror) {
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  }
  geometry.rotateY(piece.rotation);
  geometry.translate(piece.x, piece.upright ? 0.03 : 0.024, piece.z);
  return geometry;
}

export function createCliffAltar(seed: number, loader: GroundTextureLoader): THREE.Group {
  const group = new THREE.Group(); group.name = "open-cliff-altar";
  const textures = {} as Record<Asset, THREE.Texture>;
  for (const key of Object.keys(CLIFF_ALTAR_URLS) as Asset[]) {
    const texture = loader.load(CLIFF_ALTAR_URLS[key]);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    textures[key] = texture;
  }
  const material = (map: THREE.Texture, opacity = 1) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity });
  const layout = cliffAltarLayout(seed); group.userData.layout = layout;
  const batch = (name: string, geometries: THREE.BufferGeometry[], mat: THREE.MeshBasicMaterial, order: number) => {
    const geometry = mergeGeometries(geometries)!;
    for (const part of geometries) part.dispose();
    const mesh = new THREE.Mesh(geometry, mat); mesh.name = name; mesh.renderOrder = order; group.add(mesh);
    return mesh;
  };
  for (const variant of ["a", "b", "c", "d"] as const) {
    const parts = layout.segments.filter(p => p.variant === variant).map(pieceGeometry);
    if (parts.length) batch("open-organic-rim-" + variant, parts, material(textures[variant]), 2);
  }
  for (const [i, piece] of layout.corners.entries()) {
    const mat = material(textures[piece.asset]); outsidePlay(mat, 0);
    batch("open-organic-corner-" + i, [pieceGeometry(piece)], mat, 3);
  }
  for (const asset of [...new Set(layout.props.map(p => p.asset))]) {
    batch("open-edge-props-" + asset, layout.props.filter(p => p.asset === asset).map(pieceGeometry), material(textures[asset]), 4);
  }
  const flat = (x: number, z: number, size: number, y: number) => {
    const geometry = new THREE.PlaneGeometry(size, size); geometry.rotateX(-Math.PI / 2); geometry.translate(x, y, z);
    return geometry;
  };
  const lanternPools = layout.props.filter(p => p.kind === "lantern").map(p => flat(p.x, p.z, 1.6, 0.035));
  batch("open-lantern-light-pools", lanternPools, material(textures.light, 0.75), 3.5);
  const poolMat = material(textures.light, 0.8);
  // Same world-space polygon equations as outsidePlay, with the interior kept.
  outsidePlay(poolMat, 0);
  const compilePool = poolMat.onBeforeCompile;
  poolMat.onBeforeCompile = (shader, renderer) => {
    compilePool(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("if (cliffNearest > -0.0) discard;", "if (cliffNearest < 0.0) discard;");
  };
  poolMat.customProgramCacheKey = () => "cliff-inside-light-644";
  batch("open-centre-light-pool", [flat(OPEN_ARENA.hero.xMm / 1000, OPEN_ARENA.hero.zMm / 1000, 14, 0.009)], poolMat, 0.5);
  const frame = OPEN_ARENA.frame;
  const frameWidth = (frame[1].xMm - frame[0].xMm) / 1000;
  const frameDepth = (frame[2].zMm - frame[0].zMm) / 1000;
  const cloudWidth = Math.max(112, frameWidth + 16), cloudDepth = Math.max(112, frameDepth + 16);
  const cloudGeometry = new THREE.PlaneGeometry(cloudWidth, cloudDepth); cloudGeometry.rotateX(-Math.PI / 2);
  textures.clouds.wrapS = textures.clouds.wrapT = THREE.RepeatWrapping;
  textures.clouds.repeat.set(cloudWidth / 32, cloudDepth / 8);
  const cloudMaterial = material(textures.clouds, 0.82); outsidePlay(cloudMaterial, 4);
  const clouds = new THREE.Mesh(cloudGeometry, cloudMaterial);
  clouds.name = "open-cloud-sea"; clouds.position.set(0, -2, (frame[0].zMm + frame[2].zMm) / 2000); clouds.renderOrder = -2; group.add(clouds);
  const lotusGeometry = new THREE.PlaneGeometry(16, 16); lotusGeometry.rotateX(-Math.PI / 2);
  const lotus = new THREE.Mesh(lotusGeometry, material(textures.lotus, 0.55));
  lotus.name = "open-floor-lotus"; lotus.position.set(OPEN_ARENA.hero.xMm / 1000, 0.006, OPEN_ARENA.hero.zMm / 1000);
  lotus.renderOrder = 0; group.add(lotus);
  clouds.material.addEventListener("dispose", () => { for (const texture of Object.values(textures)) texture.dispose(); });
  return group;
}

/** Integrate dt so enabling reduced motion freezes the current phase without a jump. */
export function updateCliffAltar(group: THREE.Object3D, seconds: number, reduced: boolean): void {
  const clouds = group.getObjectByName("open-cloud-sea") as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | undefined;
  if (!clouds) return;
  const previous = clouds.userData.seconds as number | undefined;
  clouds.userData.seconds = seconds;
  if (!reduced && previous !== undefined) {
    const dt = Math.max(0, seconds - previous);
    clouds.material.map!.offset.x = (clouds.material.map!.offset.x + dt * CLOUD_SPEED_MPS / 32) % 1;
  }
}
