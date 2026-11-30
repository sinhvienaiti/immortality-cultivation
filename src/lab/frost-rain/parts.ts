/**
 * Shared lab parts for the Frost Rain variant (dev-only, never built).
 * Source: games/immortality-cultivation/src/lab/aaa-vfx-test.ts @8b4d5fd (adapted: Flipbook, stillMat and SpriteBatch made
 * independent of the r9 module state; an atlas-cell flake batch and a path ribbon added for the rain).
 * Every visible shape is library art (art-src/lab/vfx); code only places, times, tints and fades it.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LAB_ASSETS } from "../look";

export const V = LAB_ASSETS + "vfx/";
export const ICE = new THREE.Color("#9fdcff");
export const screenRes = new THREE.Vector2(1920, 1080);
const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
export const loadJobs: Promise<unknown>[] = [];

export function loadTex(path: string, srgb = true, mips = true): THREE.Texture {
  const key = path + (srgb ? "|s" : "|l") + (mips ? "|m" : "|n");
  const hit = texCache.get(key);
  if (hit !== undefined) return hit;
  let done!: () => void;
  loadJobs.push(new Promise<void>((r) => (done = r)));
  const t = texLoader.load(path, () => done(), undefined, () => done());
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (!mips) {
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
  }
  texCache.set(key, t);
  return t;
}

export interface FbMeta {
  cols: number;
  rows: number;
  frames: number;
  fps: number;
  loop: boolean;
  aspect: number;
}

/** A flipbook (tools/vfx-flipbook atlas, additive on black): time → crossfaded frame pair; mono = luminance × tint. */
export class Flipbook {
  readonly mat: THREE.ShaderMaterial;
  meta: FbMeta = { cols: 8, rows: 4, frames: 32, fps: 12, loop: false, aspect: 1 };
  constructor(path: string, opts: { tint?: THREE.Color; mono?: number; boost?: number; ground?: boolean; repeatU?: boolean; cap?: number; hue?: boolean } = {}) {
    const tex = loadTex(V + path + ".atlas.png", true, false);
    if (opts.repeatU === true) tex.wrapS = THREE.RepeatWrapping;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      polygonOffset: opts.ground === true,
      polygonOffsetFactor: -1,
      uniforms: {
        uTex: { value: tex },
        uGrid: { value: new THREE.Vector3(8, 4, 32) },
        uFrame: { value: 0 },
        uTint: { value: (opts.tint ?? ICE).clone() },
        uMono: { value: opts.mono ?? 0 },
        uI: { value: 0 },
        uBoost: { value: opts.boost ?? 1 },
        uURep: { value: 1 },
        uUOff: { value: 0 },
        uCap: { value: opts.cap ?? 0.9 },
        uClip: { value: new THREE.Vector4(0, 0, 0, -1e6) },
        uSoft: { value: 0.35 },
        uHue: { value: opts.hue === true ? 1 : 0 },
        uVig: { value: 0 },
      },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec3 uGrid; uniform float uFrame; uniform vec3 uTint; uniform float uMono;
        uniform float uI; uniform float uBoost; uniform float uURep; uniform float uUOff; uniform float uCap; uniform vec4 uClip; uniform float uSoft; uniform float uHue; uniform float uVig;
        varying vec2 vUv; varying vec3 vW;
        vec3 cellAt(float f, vec2 uv) {
          float n = mod(f, uGrid.z);
          float cx = mod(n, uGrid.x);
          float cy = floor(n / uGrid.x);
          vec2 c = vec2((cx + uv.x) / uGrid.x, 1.0 - (cy + 1.0 - uv.y) / uGrid.y);
          return texture2D(uTex, c).rgb;
        }
        void main() {
          if (uI <= 0.001) discard;
          float clipK = smoothstep(uClip.w, uClip.w + uSoft, dot(vW, uClip.xyz));
          if (clipK <= 0.001) discard;
          vec2 uv = vec2(fract(vUv.x * uURep + uUOff), vUv.y);
          uv = clamp(uv, vec2(0.012), vec2(0.988));
          float f0 = floor(uFrame);
          vec3 c = mix(cellAt(f0, uv), cellAt(f0 + 1.0, uv), fract(uFrame));
          float l = max(c.r, max(c.g, c.b));
          vec3 col = mix(c, uTint * l * 1.15, uMono);
          col *= uI * uBoost * clipK;
          // hue-preserving cap (cold cyan stays cyan when it stacks) or the plain per-channel cap
          if (uHue > 0.5) col *= min(1.0, uCap / max(max(col.r, max(col.g, col.b)), 1e-4));
          col = min(col, vec3(uCap));
          col *= (uURep > 1.001 ? 1.0 : smoothstep(0.0, 0.03, uv.x) * smoothstep(1.0, 0.97, uv.x)) * smoothstep(0.0, 0.03, uv.y) * smoothstep(1.0, 0.97, uv.y);
          col *= mix(1.0, 1.0 - smoothstep(0.45, 1.0, length((vUv - 0.5) * 2.0)), uVig);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    loadJobs.push(
      fetch(V + path + ".json")
        .then((r) => r.json())
        .then((m: { cols: number; rows: number; fps: number; loop: boolean; cell: [number, number]; frames?: number; trim?: { indices?: number[] } }) => {
          const frames = m.frames ?? m.trim?.indices?.length ?? m.cols * m.rows;
          this.meta = { cols: m.cols, rows: m.rows, frames, fps: m.fps, loop: m.loop, aspect: m.cell[0] / m.cell[1] };
          (this.mat.uniforms.uGrid as THREE.IUniform).value = new THREE.Vector3(m.cols, m.rows, frames);
        })
        .catch(() => undefined),
    );
  }
  /** Frame from an age (s); one-shots clamp to the last frame. `rate` scales the clip's fps. */
  at(age: number, intensity: number, rate = 1): void {
    const m = this.meta;
    let f = Math.max(0, age) * m.fps * rate;
    if (m.loop) f = f % m.frames;
    else f = Math.min(f, m.frames - 1.001);
    (this.mat.uniforms.uFrame as THREE.IUniform).value = f;
    (this.mat.uniforms.uI as THREE.IUniform).value = intensity;
  }
  /** A copy sharing the atlas (own frame and intensity), for several live instances of one component. */
  clone(): Flipbook {
    const c = Object.create(Flipbook.prototype) as Flipbook;
    (c as { mat: THREE.ShaderMaterial }).mat = this.mat.clone();
    // ShaderMaterial.clone() deep-copies uniforms; share the texture and the meta-driven grid object.
    (c.mat.uniforms.uTex as THREE.IUniform).value = (this.mat.uniforms.uTex as THREE.IUniform).value;
    c.mat.uniforms.uGrid = this.mat.uniforms.uGrid as THREE.IUniform;
    Object.defineProperty(c, "meta", { get: () => this.meta });
    return c;
  }
}

/** A flipbook mapped along a ribbon: u runs tail → head with a soft tail fade (r9 ribbonFb). */
export function ribbonFb(path: string, opts: ConstructorParameters<typeof Flipbook>[1], column: boolean): Flipbook {
  const fb = new Flipbook(path, opts);
  const uvLine = "          vec2 uv = vec2(fract(vUv.x * uURep + uUOff), vUv.y);";
  const fs = fb.mat.fragmentShader;
  if (!fs.includes(uvLine)) throw new Error("flipbook shader changed");
  fb.mat.fragmentShader = fs
    .replace(uvLine, column ? "          vec2 uv = vec2(vUv.y, 1.0 - vUv.x);" : "          vec2 uv = vec2(fract((1.0 - vUv.x) * uURep + uUOff), vUv.y);")
    .replace("          col = min(col, vec3(uCap));", "          col *= pow(1.0 - vUv.x, 1.35) * smoothstep(0.0, 0.06, vUv.x + 0.02);\n          col = min(col, vec3(uCap));");
  return fb;
}

/**
 * A still (or one cell of a still atlas) with additive (RGB on black) or alpha (RGBA) look, intensity, tint, an
 * optional radial reveal (uR: 0..~1.5 of the half size, soft front) and an HDR cap.
 */
export function stillMat(path: string, additive: boolean, tint = new THREE.Color(1, 1, 1), cap = 0.9, cell: [number, number, number, number] = [0, 0, 1, 1]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTex: { value: loadTex(path) },
      uI: { value: 0 },
      uTint: { value: tint },
      uAdd: { value: additive ? 1 : 0 },
      uCap: { value: cap },
      uCell: { value: new THREE.Vector4(...cell) },
      uR: { value: 9 },
      uBias: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uI; uniform vec3 uTint; uniform float uAdd; uniform float uCap; uniform vec4 uCell; uniform float uR; uniform float uBias;
      varying vec2 vUv;
      void main() {
        if (uI <= 0.001) discard;
        float r = length(vUv - 0.5) * 2.0;
        float reveal = 1.0 - smoothstep(uR - 0.12, uR, r);
        if (reveal <= 0.001) discard;
        float front = uR < 1.3 ? 1.0 + 1.6 * exp(-pow((uR - r) * 9.0, 2.0)) : 1.0;
        vec4 t = texture2D(uTex, uCell.xy + vUv * uCell.zw, uBias);
        if (uAdd > 0.5) gl_FragColor = vec4(min(t.rgb * uTint * uI * front, vec3(uCap)) * reveal, 1.0);
        else gl_FragColor = vec4(min(t.rgb * uTint * front, vec3(uCap)), t.a * clamp(uI, 0.0, 1.0) * reveal);
      }
    `,
  });
}

/** The cell rect (u0, v0, du, dv) of cell `n` (row-major from the top-left) in a cols × rows atlas. */
export function cellRect(n: number, cols: number, rows: number): [number, number, number, number] {
  const cx = n % cols;
  const cy = Math.floor(n / cols);
  return [cx / cols, 1 - (cy + 1) / rows, 1 / cols, 1 / rows];
}

/**
 * Instanced sprites of one still: per instance a base position, size, in-plane rotation, alpha and heat (HDR lift).
 * axis 0: billboard about +Y with the pivot at the bottom (crystal clusters); axis 1: full billboard about the centre.
 */
export class SpriteBatch {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos: Float32Array;
  private readonly fxA: Float32Array;
  used = 0;
  constructor(parent: THREE.Object3D, path: string, readonly count: number, axis: 0 | 1, additive: boolean, tint = new THREE.Color(1, 1, 1), heatBoost = 2.2, cap = 0.9) {
    const geo = new THREE.PlaneGeometry(1, 1);
    if (axis === 0) geo.translate(0, 0.5, 0);
    this.pos = new Float32Array(count * 4);
    this.fxA = new Float32Array(count * 4);
    geo.setAttribute("iPos", new THREE.InstancedBufferAttribute(this.pos, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iFx", new THREE.InstancedBufferAttribute(this.fxA, 4).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTex: { value: loadTex(path) }, uTint: { value: tint }, uHeat: { value: heatBoost }, uAxis: { value: axis }, uAdd: { value: additive ? 1 : 0 }, uCap: { value: cap } },
      vertexShader: /* glsl */ `
        attribute vec4 iPos; attribute vec4 iFx; uniform float uAxis;
        varying vec2 vUv; varying vec2 vA;
        void main() {
          vUv = uv; vA = iFx.zw;
          vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 r; vec3 u;
          if (uAxis < 0.5) { r = normalize(vec3(camR.x, 0.0, camR.z) + vec3(1e-5)); u = vec3(0.0, 1.0, 0.0); }
          else { r = camR; u = camU; }
          float c = cos(iPos.w), s = sin(iPos.w);
          vec2 q = position.xy * iFx.xy;
          vec2 p = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
          vec3 w = iPos.xyz + r * p.x + u * p.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec3 uTint; uniform float uHeat; uniform float uAdd; uniform float uCap;
        varying vec2 vUv; varying vec2 vA;
        void main() {
          if (vA.x <= 0.002) discard;
          vec4 t = texture2D(uTex, vUv);
          vec3 col = min(t.rgb * uTint * (1.0 + vA.y * uHeat), vec3(uCap));
          if (uAdd > 0.5) gl_FragColor = vec4(col * vA.x * t.a, 1.0);
          else { if (t.a * vA.x < 0.01) discard; gl_FragColor = vec4(col, t.a * vA.x); }
        }
      `,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  begin(): void {
    this.used = 0;
  }
  /** Adds one sprite this frame (ignored when the batch is full). */
  add(x: number, y: number, z: number, w: number, h: number, rot: number, alpha: number, heat = 0): void {
    if (this.used >= this.count || alpha <= 0.002) return;
    const k = this.used * 4;
    this.pos[k] = x;
    this.pos[k + 1] = y;
    this.pos[k + 2] = z;
    this.pos[k + 3] = rot;
    this.fxA[k] = w;
    this.fxA[k + 1] = h;
    this.fxA[k + 2] = alpha;
    this.fxA[k + 3] = heat;
    this.used += 1;
  }
  commit(): void {
    for (let i = this.used; i < this.count; i += 1) this.fxA[i * 4 + 2] = 0;
    const g = this.mesh.geometry;
    (g.getAttribute("iPos") as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute("iFx") as THREE.BufferAttribute).needsUpdate = true;
    this.mesh.count = Math.max(1, this.used);
  }
  get material(): THREE.ShaderMaterial {
    return this.mesh.material as THREE.ShaderMaterial;
  }
}

/**
 * Snowflakes from the owner-approved 4×4 atlas (art-src/lab/vfx/ice-snow/snowflakes.v1-try1.png): per instance a
 * position, size, in-plane spin, a fake 3D flip (width squash), the cell, alpha, twinkle heat and a mip blur
 * (big soft flakes read defocused). Camera-facing, additive (the atlas is RGB on black).
 */
export class FlakeBatch {
  readonly mesh: THREE.InstancedMesh;
  private readonly a: Float32Array; // x y z size
  private readonly b: Float32Array; // rot flip cell alpha
  private readonly c: Float32Array; // heat blur
  used = 0;
  constructor(parent: THREE.Object3D, path: string, readonly count: number, cols: number, rows: number, cap = 1.6) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.a = new Float32Array(count * 4);
    this.b = new Float32Array(count * 4);
    this.c = new Float32Array(count * 2);
    geo.setAttribute("iA", new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iB", new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iC", new THREE.InstancedBufferAttribute(this.c, 2).setUsage(THREE.DynamicDrawUsage));
    const tex = loadTex(path);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTex: { value: tex }, uGrid: { value: new THREE.Vector2(cols, rows) }, uCap: { value: cap }, uTint: { value: new THREE.Color(0.92, 1.0, 1.12) } },
      vertexShader: /* glsl */ `
        attribute vec4 iA; attribute vec4 iB; attribute vec2 iC;
        varying vec2 vUv; varying vec3 vF; varying float vCell;
        void main() {
          vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float c = cos(iB.x), s = sin(iB.x);
          vec2 q = position.xy * vec2(iA.w * iB.y, iA.w);
          vec2 p = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
          vec3 w = iA.xyz + camR * p.x + camU * p.y;
          vUv = uv; vF = vec3(iB.w, iC.x, iC.y); vCell = iB.z;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec2 uGrid; uniform float uCap; uniform vec3 uTint;
        varying vec2 vUv; varying vec3 vF; varying float vCell;
        void main() {
          if (vF.x <= 0.002) discard;
          float cx = mod(vCell, uGrid.x);
          float cy = floor(vCell / uGrid.x);
          vec2 uv = clamp(vUv, vec2(0.02), vec2(0.98));
          vec2 st = vec2((cx + uv.x) / uGrid.x, 1.0 - (cy + 1.0 - uv.y) / uGrid.y);
          vec3 t = texture2D(uTex, st, vF.z).rgb;
          vec3 col = min(t * uTint * (1.0 + vF.y * 2.2), vec3(uCap));
          gl_FragColor = vec4(col * vF.x, 1.0);
        }
      `,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  begin(): void {
    this.used = 0;
  }
  add(x: number, y: number, z: number, size: number, rot: number, flip: number, cell: number, alpha: number, heat: number, blur: number): void {
    if (this.used >= this.count || alpha <= 0.002) return;
    const i = this.used;
    this.a.set([x, y, z, size], i * 4);
    this.b.set([rot, flip, cell, alpha], i * 4);
    this.c[i * 2] = heat;
    this.c[i * 2 + 1] = blur;
    this.used += 1;
  }
  commit(): void {
    for (let i = this.used; i < this.count; i += 1) this.b[i * 4 + 3] = 0;
    const g = this.mesh.geometry;
    for (const n of ["iA", "iB", "iC"]) (g.getAttribute(n) as THREE.BufferAttribute).needsUpdate = true;
    this.mesh.count = Math.max(1, this.used);
  }
}

/** A camera-facing ribbon rebuilt each frame from path points (head first), so it is exact under any frame step. */
export class PathRibbon {
  readonly mesh: THREE.Mesh;
  private readonly positions: Float32Array;
  private readonly attr: THREE.BufferAttribute;
  private readonly tan = new THREE.Vector3();
  private readonly toCam = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  constructor(parent: THREE.Object3D, readonly n: number, material: THREE.Material) {
    this.positions = new Float32Array(n * 6);
    const uvs = new Float32Array(n * 4);
    const idx: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const u = i / (n - 1);
      uvs.set([u, 0, u, 1], i * 4);
      if (i < n - 1) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", this.attr);
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  /** pts[0] is the head; width tapers linearly to 0 at the tail. */
  set(pts: readonly THREE.Vector3[], camPos: THREE.Vector3, width: number): void {
    const n = this.n;
    for (let i = 0; i < n; i += 1) {
      const p = pts[i]!;
      if (i === 0) this.tan.subVectors(pts[0]!, pts[1]!);
      else if (i === n - 1) this.tan.subVectors(pts[n - 2]!, pts[n - 1]!);
      else this.tan.subVectors(pts[i - 1]!, pts[i + 1]!);
      if (this.tan.lengthSq() < 1e-10) this.tan.set(0, 1, 0);
      this.tan.normalize();
      this.toCam.subVectors(camPos, p).normalize();
      this.side.crossVectors(this.tan, this.toCam);
      if (this.side.lengthSq() < 1e-10) this.side.set(1, 0, 0);
      this.side.normalize();
      const hw = width * 0.5 * (1 - (i / (n - 1)) * 0.85);
      this.positions.set([p.x - this.side.x * hw, p.y - this.side.y * hw, p.z - this.side.z * hw, p.x + this.side.x * hw, p.y + this.side.y * hw, p.z + this.side.z * hw], i * 6);
    }
    this.attr.needsUpdate = true;
  }
}

/** The r9 freeze crystal (a hexagonal prism with a pointed tip) and the thaw chunk (an irregular octahedron). */
export function crystalGeometry(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.2, 0.25, 0.7, 6, 1, true);
  body.translate(0, 0.25, 0);
  const tip = new THREE.ConeGeometry(0.2, 0.4, 6, 1, true);
  tip.translate(0, 0.8, 0);
  const g = mergeGeometries([body.toNonIndexed(), tip.toNonIndexed()]) ?? body;
  g.computeVertexNormals();
  return g;
}
export function chunkGeometry(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(0.5, 0);
  const pa = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i += 1) pa.setXYZ(i, pa.getX(i) * 0.75, pa.getY(i) * 1.25, pa.getZ(i) * 0.6);
  g.computeVertexNormals();
  return g;
}
/** The r9 ice shader for crystals and chunks (cracked-surface texture, cold Fresnel rim); per-instance opacity in instanceColor.r. */
export function iceSolidMat(crackedTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uCrack: { value: crackedTex } },
    vertexShader: /* glsl */ `
      varying vec3 vW; varying vec3 vN; varying float vO;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vec4 w = m * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(m) * normal + vec3(1e-5));
        #ifdef USE_INSTANCING_COLOR
        vO = instanceColor.r;
        #else
        vO = 1.0;
        #endif
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uCrack;
      varying vec3 vW; varying vec3 vN; varying float vO;
      void main() {
        if (vO <= 0.001) discard;
        vec3 N = normalize(vN + vec3(1e-5));
        vec3 V = normalize(cameraPosition - vW + vec3(1e-5));
        float fr = pow(max(0.0001, 1.0 - abs(dot(N, V))), 2.2);
        vec3 tex = texture2D(uCrack, vW.xy * 0.8 + vW.zy * 0.5).rgb;
        float ndl = clamp(dot(N, normalize(vec3(0.5, 0.8, 0.3))), 0.0, 1.0);
        vec3 col = mix(vec3(0.42, 0.62, 0.82), vec3(0.85, 0.95, 1.0), ndl * 0.6 + 0.2) * (0.6 + tex * 0.6);
        col += vec3(0.7, 0.9, 1.15) * fr * 0.9;
        gl_FragColor = vec4(min(col, vec3(1.2)), vO * (0.78 + fr * 0.2));
      }
    `,
  });
}

export function quad(parent: THREE.Object3D, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.frustumCulled = false;
  parent.add(m);
  return m;
}
export function groundQuad(parent: THREE.Object3D, mat: THREE.Material, y = 0.03): THREE.Mesh {
  const m = quad(parent, mat);
  m.rotation.set(-Math.PI / 2, 0, 0);
  m.position.y = y;
  return m;
}
export function setI(mat: THREE.ShaderMaterial, v: number): void {
  (mat.uniforms.uI as THREE.IUniform).value = v;
}

/**
 * v2 crystal lance / crown spike: a hexagonal bipyramid (short tail, long faceted body, sharp tip) along +Y, 0..1.
 * Flat facets come from the shader (screen-space derivatives), so the silhouette stays hard at the play camera.
 */
export function lanceGeometry(radius = 0.42, sides = 6): THREE.BufferGeometry {
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(radius * 0.7, 0.1), new THREE.Vector2(radius, 0.42), new THREE.Vector2(radius * 0.88, 0.68), new THREE.Vector2(0, 1)];
  const g = new THREE.LatheGeometry(pts, sides).toNonIndexed();
  g.computeVertexNormals();
  return g;
}
export function spikeGeometry(sides = 6): THREE.BufferGeometry {
  const pts = [new THREE.Vector2(0, -0.05), new THREE.Vector2(0.2, -0.02), new THREE.Vector2(0.17, 0.55), new THREE.Vector2(0.1, 0.8), new THREE.Vector2(0, 1)];
  const g = new THREE.LatheGeometry(pts, sides).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

/**
 * v2 hard crystal shading for the lances and crown spikes: flat facets (dFdx normals), a dark-to-bright body gradient
 * over the library cracked-frost texture, a cold Fresnel rim, a specular glint band sweeping along the length and an HDR
 * tip. Normal blending, so the solid shape survives over bright additive layers. Instanced: instanceColor = (alpha,
 * heat, seed); single meshes use uniforms uA / uHeat.
 */
export function crystalMat(crackedTex: THREE.Texture, instanced: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    uniforms: { uCrack: { value: crackedTex }, uTime: { value: 0 }, uA: { value: 0 }, uHeat: { value: 0 }, uTipHdr: { value: 1.8 }, uSeed: { value: 0 }, uInner: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vW; varying float vY; varying vec3 vC; varying vec3 vL;
      uniform float uA; uniform float uHeat; uniform float uSeed;
      void main() {
        ${instanced ? "mat4 m = modelMatrix * instanceMatrix;" : "mat4 m = modelMatrix;"}
        vec4 w = m * vec4(position, 1.0);
        vW = w.xyz; vY = position.y; vL = position;
        ${instanced ? "#ifdef USE_INSTANCING_COLOR\n vC = instanceColor;\n #else\n vC = vec3(1.0, 0.0, 0.0);\n #endif" : "vC = vec3(uA, uHeat, uSeed);"}
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uCrack; uniform float uTime; uniform float uTipHdr; uniform float uInner;
      varying vec3 vW; varying float vY; varying vec3 vC; varying vec3 vL;
      void main() {
        if (vC.x <= 0.002) discard;
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
        vec3 V = normalize(cameraPosition - vW);
        if (dot(N, V) < 0.0) N = -N;
        float fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0);
        vec3 Ld = normalize(vec3(0.45, 0.85, 0.35));
        float ndl = clamp(dot(N, Ld), 0.0, 1.0);
        vec3 H = normalize(Ld + V);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), 48.0);
        vec3 tex = texture2D(uCrack, vL.xz * 1.7 + vec2(vY * 0.9, vC.z)).rgb;
        float tl = dot(tex, vec3(0.3, 0.5, 0.2));
        // v3 facet value: saturated deep-blue body, pale lit faces, cracks inside, a cyan glow from within
        vec3 deep = vec3(0.01, 0.07, 0.26);
        vec3 pale = vec3(0.3, 0.68, 1.12);
        float facet = 0.5 + 0.5 * sin(dot(N, vec3(12.9, 78.2, 37.7)) * 3.0);
        vec3 col = mix(deep, pale, 0.04 + 0.5 * facet * facet + 0.28 * ndl) * (0.65 + 0.7 * tl);
        col += vec3(0.08, 0.5, 1.3) * (1.0 - fr) * (0.35 + 0.35 * tl) * uInner;
        col += vec3(0.25, 0.75, 1.6) * fr * 1.05;
        // a glint band sweeping along the length (refraction sparkle)
        float band = exp(-pow((fract(vY * 0.8 - uTime * 0.9 + vC.z) - 0.5) * 9.0, 2.0));
        col += vec3(0.85, 1.0, 1.2) * (spec * 2.0 + band * fr * 1.1);
        // HDR tip: the brightest point
        float tip = smoothstep(0.78, 1.0, vY);
        col += vec3(0.9, 1.0, 1.1) * tip * uTipHdr * (0.6 + vC.y);
        col *= 1.0 + vC.y * 0.8;
        gl_FragColor = vec4(min(col, vec3(3.0)), vC.x * (0.9 + 0.1 * fr));
      }
    `,
  });
}

/**
 * v2 storm-cloud annulus: a library storm-sky still (art-src/lab/vfx/world/night-sky) masked into a ring, spiral-twisted
 * and rotated by code, coloured by its own luminance (dark slate body, cold lit crests). Normal blending.
 */
export function stormMat(path: string): THREE.ShaderMaterial {
  const tex = loadTex(path);
  tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTex: { value: tex }, uI: { value: 0 }, uRot: { value: 0 }, uTwist: { value: 1.6 }, uInner: { value: 0.42 }, uOuter: { value: 1.0 }, uDark: { value: new THREE.Color(0.02, 0.04, 0.1) }, uLit: { value: new THREE.Color(0.24, 0.38, 0.64) }, uGlow: { value: 0.6 }, uNear: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uI; uniform float uRot; uniform float uTwist; uniform float uInner; uniform float uOuter;
      uniform vec3 uDark; uniform vec3 uLit; uniform float uGlow; uniform float uNear;
      varying vec2 vUv;
      void main() {
        if (uI <= 0.001) discard;
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float a = uRot + (1.0 - r) * uTwist;
        float c = cos(a), s = sin(a);
        vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        vec3 t = texture2D(uTex, q * vec2(0.36, 0.64) + 0.5).rgb;
        float l = smoothstep(0.05, 0.3, dot(t, vec3(0.3, 0.45, 0.25)));
        // v3: billowing, irregular edges (the cloud's own luminance pushes the rim in and out), no straight cut
        vec3 t2 = texture2D(uTex, q * vec2(0.9, 1.3) + vec2(0.31, 0.17)).rgb;
        float wob = (dot(t2, vec3(0.33)) - 0.25) * 0.55 + (l - 0.5) * 0.25;
        float ring = smoothstep(uInner - 0.18, uInner + 0.1, r + wob * 0.4) * (1.0 - smoothstep(uOuter - 0.3, uOuter + 0.02, r - wob * 0.6));
        if (ring <= 0.002) discard;
        vec3 col = mix(uDark, uLit, pow(l, 1.9));
        col += vec3(0.2, 0.55, 1.1) * uGlow * l * (1.0 - smoothstep(uInner, uInner + 0.3, r));
        // the near half (toward the camera) fades through the clouds' own shapes, so the storm frames the array
        float near = mix(1.0, smoothstep(0.12, 0.6, vUv.y + wob * 0.6), uNear);
        gl_FragColor = vec4(col, ring * near * (0.86 + 0.14 * l) * clamp(uI, 0.0, 1.0));
      }
    `,
  });
}

/**
 * v3 freeze shell: the ice block cut from the approved 2D demo (d2-block, RGB on black) over its painted fill mask
 * (d2-block-fill), alpha-blended so the foe reads encased in clear blue ice, not only a faint additive glow.
 * Per instance: base position (bottom pivot, Y-up billboard), size, alpha, heat.
 */
export class ShellBatch {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos: Float32Array;
  private readonly fxA: Float32Array;
  used = 0;
  constructor(parent: THREE.Object3D, rgbPath: string, maskPath: string, readonly count: number) {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    this.pos = new Float32Array(count * 4);
    this.fxA = new Float32Array(count * 4);
    geo.setAttribute("iPos", new THREE.InstancedBufferAttribute(this.pos, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iFx", new THREE.InstancedBufferAttribute(this.fxA, 4).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTex: { value: loadTex(rgbPath) }, uMask: { value: loadTex(maskPath, false) } },
      vertexShader: /* glsl */ `
        attribute vec4 iPos; attribute vec4 iFx;
        varying vec2 vUv; varying vec2 vA;
        void main() {
          vUv = uv; vA = iFx.zw;
          vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 r = normalize(vec3(camR.x, 0.0, camR.z) + vec3(1e-5));
          vec3 w = iPos.xyz + r * position.x * iFx.x + vec3(0.0, 1.0, 0.0) * position.y * iFx.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform sampler2D uMask;
        varying vec2 vUv; varying vec2 vA;
        void main() {
          if (vA.x <= 0.002) discard;
          vec3 t = texture2D(uTex, vUv).rgb;
          float m = texture2D(uMask, vUv).r;
          float l = max(t.r, max(t.g, t.b));
          vec3 body = vec3(0.06, 0.24, 0.55);
          vec3 col = mix(body, t * 1.35 + vec3(0.05, 0.12, 0.25), smoothstep(0.08, 0.55, l)) * (1.0 + vA.y * 1.6);
          float a = clamp(m * 0.42 + l * 0.75, 0.0, 0.95) * vA.x;
          if (a < 0.01) discard;
          gl_FragColor = vec4(min(col, vec3(1.6)), a);
        }
      `,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  begin(): void {
    this.used = 0;
  }
  add(x: number, y: number, z: number, w: number, h: number, alpha: number, heat = 0): void {
    if (this.used >= this.count || alpha <= 0.002) return;
    const k = this.used * 4;
    this.pos.set([x, y, z, 0], k);
    this.fxA.set([w, h, alpha, heat], k);
    this.used += 1;
  }
  commit(): void {
    for (let i = this.used; i < this.count; i += 1) this.fxA[i * 4 + 2] = 0;
    const g = this.mesh.geometry;
    (g.getAttribute("iPos") as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute("iFx") as THREE.BufferAttribute).needsUpdate = true;
    this.mesh.count = Math.max(1, this.used);
  }
}

/** v3 dark backing for an additive painting: the painting's own luminance as alpha, a deep navy colour (contrast on pale ground). */
export function backingMat(path: string, color: THREE.Color, gain = 1.2, cell: [number, number, number, number] = [0, 0, 1, 1]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    uniforms: { uTex: { value: loadTex(path) }, uI: { value: 0 }, uCol: { value: color }, uGain: { value: gain }, uCell: { value: new THREE.Vector4(...cell) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uI; uniform vec3 uCol; uniform float uGain; uniform vec4 uCell; varying vec2 vUv;
      void main() {
        if (uI <= 0.001) discard;
        vec3 t = texture2D(uTex, uCell.xy + clamp(vUv, vec2(0.01), vec2(0.99)) * uCell.zw, 2.0).rgb;
        float a = clamp(max(t.r, max(t.g, t.b)) * uGain, 0.0, 1.0) * uI;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uCol, a);
      }
    `,
  });
}
