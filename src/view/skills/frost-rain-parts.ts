/*
 * MIT License
 *
 * Copyright (c) 2026 Majid Manzarpour
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
// Source: games/immortality-cultivation/src/lab/frost-rain/{main,parts}.ts (29/11/2026; adapted: authoritative world ticks, runtime assets, no lab host).
import * as THREE from "three";
import { loadGrid, loadPixels } from "../asset-cache";
import { warmTextures } from "../warm-textures";

export const V = "/assets/immortality-cultivation/fx/frost-lance/";
export const ICE = new THREE.Color("#9fdcff");
export const screenRes = new THREE.Vector2(1920, 1080);

const texCache = new Map<string, THREE.Texture>();
export const loadJobs: Promise<unknown>[] = [];
/** xa7 v4: uHole (x, z, radius m; radius 0 = off) on flipbook and still materials - the ground layers the frost rain
 *  opts in fade out over the caster's own dais, so the frost never covers the player's ring. */
export function setHole(mat: THREE.ShaderMaterial, x: number, z: number, r: number): void {
  (mat.uniforms.uHole?.value as THREE.Vector3 | undefined)?.set(x, z, r);
}

/** Protect the projected ground disc even when a tall billboard crosses the hero in screen space. */
export const DAIS_MASK_GLSL = `
  uniform mat4 projectionMatrix;
  uniform vec3 uDais;
  uniform vec4 uHeroScr;
  float daisMask(vec3 worldPos) {
    vec4 clip = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
    vec2 screen = clip.xy / max(clip.w, 0.0001);
    if (uHeroScr.z <= 0.0 || uHeroScr.w <= 0.0) return 1.0;
    float d = length((screen - uHeroScr.xy) / uHeroScr.zw);
    return mix(0.35, 1.0, smoothstep(1.0, 1.18, d));
  }
`;
export function setScreenHole(mat: THREE.ShaderMaterial, x: number, z: number, r: number): void {
  (mat.uniforms.uDais?.value as THREE.Vector3 | undefined)?.set(x,z,r);
}

export function loadTex(path: string, srgb = true, mips = true): THREE.Texture {
  const key = path + (srgb ? "|s" : "|l") + (mips ? "|m" : "|n");
  const hit = texCache.get(key);
  if (hit !== undefined) return hit;
  let done!: () => void;
  loadJobs.push(new Promise<void>((r) => (done = r)));
  const t = loadPixels(path, done, done);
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
      uAlpha: { value: 1 },
        uBoost: { value: opts.boost ?? 1 },
        uURep: { value: 1 },
        uUOff: { value: 0 },
        uCap: { value: opts.cap ?? 0.9 },
        uClip: { value: new THREE.Vector4(0, 0, 0, -1e6) },
        uSoft: { value: 0.35 },
        uHue: { value: opts.hue === true ? 1 : 0 },
        uVig: { value: 0 },
        uBand: { value: new THREE.Vector2(-1,2) },
        uHole: { value: new THREE.Vector3(0, 0, 0) },
        uDais: { value: new THREE.Vector3(0, 0, 0) },
        uHeroScr: { value: new THREE.Vector4() },
      },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec3 uGrid; uniform float uFrame; uniform vec3 uTint; uniform float uMono;
        uniform float uAlpha; uniform float uI; uniform float uBoost; uniform float uURep; uniform float uUOff; uniform float uCap; uniform vec4 uClip; uniform float uSoft; uniform float uHue; uniform float uVig; uniform vec3 uHole;
        varying vec2 vUv; varying vec3 vW;
        uniform vec2 uBand;
        ${DAIS_MASK_GLSL}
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
          col *= (uURep > 1.001 ? 1.0 : smoothstep(0.0, 0.03, uv.x) * (1.0 - smoothstep(0.97, 1.0, uv.x))) * smoothstep(0.0, 0.03, uv.y) * (1.0 - smoothstep(0.97, 1.0, uv.y));
          col *= mix(1.0, 1.0 - smoothstep(0.45, 1.0, length((vUv - 0.5) * 2.0)), uVig);
          col *= smoothstep(uBand.x,uBand.x+0.08,vUv.y)*(1.0-smoothstep(uBand.y-0.08,uBand.y,vUv.y));
          if (uHole.z > 0.0) col *= smoothstep(uHole.z * 0.7, uHole.z, length(vW.xz - uHole.xy));
          gl_FragColor = vec4(col * daisMask(vW), uAlpha);
        }
      `,
    });
    loadJobs.push(
      loadGrid(V + path + ".json")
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
      uAlpha: { value: 1 },
      uTint: { value: tint },
      uAdd: { value: additive ? 1 : 0 },
      uCap: { value: cap },
      uCell: { value: new THREE.Vector4(...cell) },
      uR: { value: 9 },
      uBias: { value: 0 },
      uHole: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: `varying vec2 vUv; varying vec2 vWz; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWz = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uAlpha; uniform float uI; uniform vec3 uTint; uniform float uAdd; uniform float uCap; uniform vec4 uCell; uniform float uR; uniform float uBias; uniform vec3 uHole;
      varying vec2 vUv; varying vec2 vWz;
      void main() {
        if (uI <= 0.001) discard;
        float r = length(vUv - 0.5) * 2.0;
        float reveal = 1.0 - smoothstep(uR - 0.12, uR, r);
        if (reveal <= 0.001) discard;
        float front = uR < 1.3 ? 1.0 + 1.6 * exp(-pow((uR - r) * 9.0, 2.0)) : 1.0;
        vec4 t = texture2D(uTex, uCell.xy + vUv * uCell.zw, uBias);
        if (uHole.z > 0.0) reveal *= smoothstep(uHole.z * 0.7, uHole.z, length(vWz - uHole.xy));
        if (uAdd > 0.5) gl_FragColor = vec4(min(t.rgb * uTint * uI * front, vec3(uCap)) * reveal, uAlpha);
        else gl_FragColor = vec4(min(t.rgb * uTint * front, vec3(uCap)), t.a * clamp(uI, 0.0, 1.0) * reveal * uAlpha);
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
/** Only the live prefix is drawn; untouched pool capacity must not be uploaded each frame. */
function uploadPrefix(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, count: number): void {
  if (count === 0 || !(attribute instanceof THREE.BufferAttribute)) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

export class SpriteBatch {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos: Float32Array;
  private readonly fxA: Float32Array;
  used = 0;
  private reduced = false;
  private asked = 0;
  constructor(parent: THREE.Object3D, path: string, readonly count: number, axis: 0 | 1, additive: boolean, tint = new THREE.Color(1, 1, 1), heatBoost = 2.2, cap = 0.9, maxAlpha = 0.5) {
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
      uniforms: { uTex: { value: loadTex(path) }, uTint: { value: tint }, uHeat: { value: heatBoost }, uAxis: { value: axis }, uAdd: { value: additive ? 1 : 0 }, uCap: { value: cap }, uMaxA: { value: maxAlpha } },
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
        uniform sampler2D uTex; uniform vec3 uTint; uniform float uHeat; uniform float uAdd; uniform float uCap; uniform float uMaxA;
        varying vec2 vUv; varying vec2 vA;
        void main() {
          if (vA.x <= 0.002) discard;
          vec4 t = texture2D(uTex, vUv);
          vec3 col = min(t.rgb * uTint * (1.0 + vA.y * uHeat), vec3(uCap));
          if (uAdd > 0.5) gl_FragColor = vec4(col * vA.x * t.a, 1.0);
          else { if (t.a * vA.x < 0.01) discard; gl_FragColor = vec4(col, min(uMaxA, t.a * vA.x)); }
        }
      `,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  begin(reduced = false): void {
    this.used = 0; this.asked = 0; this.reduced = reduced;
  }
  /** Adds one sprite this frame (ignored when the batch is full). */
  add(x: number, y: number, z: number, w: number, h: number, rot: number, alpha: number, heat = 0): void {
    if (this.used >= this.count || alpha <= 0.002) return;
    if (this.reduced && ++this.asked % 2 !== 0) return;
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
    const g = this.mesh.geometry;
    uploadPrefix(g.getAttribute("iPos"), this.used);
    uploadPrefix(g.getAttribute("iFx"), this.used);
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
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
  private reduced = false;
  private asked = 0;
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
  begin(reduced = false): void {
    this.used = 0; this.asked = 0; this.reduced = reduced;
  }
  add(x: number, y: number, z: number, size: number, rot: number, flip: number, cell: number, alpha: number, heat: number, blur: number): void {
    if (this.used >= this.count || alpha <= 0.002) return;
    if (this.reduced && ++this.asked % 2 !== 0) return;
    const i = this.used;
    const k = i * 4;
    this.a[k] = x; this.a[k + 1] = y; this.a[k + 2] = z; this.a[k + 3] = size;
    this.b[k] = rot; this.b[k + 1] = flip; this.b[k + 2] = cell; this.b[k + 3] = alpha;
    this.c[i * 2] = heat;
    this.c[i * 2 + 1] = blur;
    this.used += 1;
  }
  commit(): void {
    const g = this.mesh.geometry;
    uploadPrefix(g.getAttribute("iA"), this.used);
    uploadPrefix(g.getAttribute("iB"), this.used);
    uploadPrefix(g.getAttribute("iC"), this.used);
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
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
      const k = i * 6;
      this.positions[k] = p.x - this.side.x * hw;
      this.positions[k + 1] = p.y - this.side.y * hw;
      this.positions[k + 2] = p.z - this.side.z * hw;
      this.positions[k + 3] = p.x + this.side.x * hw;
      this.positions[k + 4] = p.y + this.side.y * hw;
      this.positions[k + 5] = p.z + this.side.z * hw;
    }
    this.attr.needsUpdate = true;
  }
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
    uniforms: { uTex: { value: tex }, uI: { value: 0 },
      uAlpha: { value: 1 }, uRot: { value: 0 }, uTwist: { value: 1.6 }, uInner: { value: 0.42 }, uOuter: { value: 1.0 }, uDark: { value: new THREE.Color(0.02, 0.04, 0.1) }, uLit: { value: new THREE.Color(0.24, 0.38, 0.64) }, uGlow: { value: 0.6 }, uNear: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uAlpha; uniform float uI; uniform float uRot; uniform float uTwist; uniform float uInner; uniform float uOuter;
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
          vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 w = iPos.xyz + camR * position.x * iFx.x + camU * position.y * iFx.y;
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
          vec3 body = vec3(0.18, 0.42, 0.75);
          vec3 col = mix(body, t * 1.35 + vec3(0.05, 0.12, 0.25), smoothstep(0.08, 0.55, l)) * (1.0 + vA.y * 1.6);
          float a = clamp(m * 0.7 + l * 0.8, 0.0, 0.95) * vA.x;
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
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; this.pos[k + 3] = 0;
    this.fxA[k] = w; this.fxA[k + 1] = h; this.fxA[k + 2] = alpha; this.fxA[k + 3] = heat;
    this.used += 1;
  }
  commit(): void {
    const g = this.mesh.geometry;
    uploadPrefix(g.getAttribute("iPos"), this.used);
    uploadPrefix(g.getAttribute("iFx"), this.used);
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
  }
}

/** v3 dark backing for an additive painting: the painting's own luminance as alpha, a deep navy colour (contrast on pale ground). */
export function backingMat(path: string, color: THREE.Color, gain = 1.2, cell: [number, number, number, number] = [0, 0, 1, 1]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    uniforms: { uTex: { value: loadTex(path) }, uI: { value: 0 },
      uAlpha: { value: 1 }, uCol: { value: color }, uGain: { value: gain }, uDais: { value: new THREE.Vector3() }, uHeroScr: { value: new THREE.Vector4() }, uCell: { value: new THREE.Vector4(...cell) } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uAlpha; uniform float uI; uniform vec3 uCol; uniform float uGain; uniform vec4 uCell; varying vec2 vUv; varying vec3 vW;
      ${DAIS_MASK_GLSL}
      void main() {
        if (uI <= 0.001) discard;
        vec3 t = texture2D(uTex, uCell.xy + clamp(vUv, vec2(0.01), vec2(0.99)) * uCell.zw, 2.0).rgb;
        float a = clamp(max(t.r, max(t.g, t.b)) * uGain, 0.0, 1.0) * uI;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uCol, a * daisMask(vW));
      }
    `,
  });
}

/** Upload shared atlas and still textures during prep, including non-material masks. */
export function warmRainTextures(gl: THREE.WebGLRenderer, signal?: AbortSignal): Promise<void> {
  return warmTextures(gl, texCache.values(), undefined, signal);
}

let users = 0;
export function retainRainTextures(): void { users++; }
export function releaseRainTextures(): void {
  if (--users > 0) return;
  for (const t of texCache.values()) t.dispose();
  texCache.clear(); loadJobs.length = 0;
}
