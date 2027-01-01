/** Pooled hit sparks and ink smoke. Damage labels share one screen-space pass. */
import * as THREE from "three";
import type { FeedbackProfile } from "../kit/feedback/profiles";
import { IC_FEEDBACK_PROFILE } from "./feedback-profile";
import { TIERS, tier as tierRow, type TierProfile } from "../kit/feedback/tiers";
import type { Renderer3D } from "./renderer";
import { MERGE_SECONDS } from "./damage-numbers";
export { createDamageNumbers, type DamageNumbers } from "./damage-numbers";

export { STYLE } from "../kit/feedback/numbers";

export const IC_NUMBERS: FeedbackProfile = { ...IC_FEEDBACK_PROFILE, numbers: { ...IC_FEEDBACK_PROFILE.numbers, mergeS: MERGE_SECONDS } };

/** A float uniform with its own hidden class (crowd.ts: a `{ value }` literal boxes each write). */
class FloatUniform {
  value = 0;
  constructor(value = 0) {
    this.value = value;
  }
}

/** Event calls made at load so V8 compiles spark() and puff() before the first blow (an unoptimised function boxes every float). */
const WARM_EVENTS = 400;

/** Draws in a random table (a power of two): read `table[(cursor = (cursor + 1) & RANDOM_MASK)]`. */
export const RANDOM_SIZE = 4096;
export const RANDOM_MASK = RANDOM_SIZE - 1;

/**
 * View-only randomness: RANDOM_SIZE xorshift32 draws in [0, 1), read round by
 * a cursor in the caller. A method returning a fresh double may run without
 * being inlined, and V8 then boxes every value it returns; a table read is a
 * plain load.
 */
export function randomTable(seed: number): Float32Array {
  const values = new Float32Array(RANDOM_SIZE);
  let s = seed >>> 0 || 1;
  for (let k = 0; k < RANDOM_SIZE; k += 1) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    values[k] = (s >>> 0) / 4_294_967_296;
  }
  return values;
}

// ── Hit sparks ──────────────────────────────────────────────────────────────

export interface HitFx {
  /** A blow of feedback tier `tier` (T0–T5) at a point (m): the tier's sparks and a flash. */
  spark(x: number, y: number, z: number, tier: number): void;
  /** L1 of the ladder: 0.5 spawns half the sparks. */
  setShare(share: number): void;
  debugPoolCounts(): { live: number; capacity: number; kind: "pool" };
  readonly live: number;
  update(dt: number): void;
  drawCalls(): number;
  clear(): void;
  dispose(): void;
}

export interface HitFxOptions {
  /** Live sparks at most (default 1 200). */
  readonly capacity?: number;
  readonly share?: number;
  readonly seed?: number;
}

const SPARK_VERTEX = /* glsl */ `
attribute vec4 iA;
attribute vec4 iB;
attribute vec4 iC;
varying vec2 vUv;
varying vec4 vColor;
varying float vKind;
void main() {
  vUv = uv;
  vColor = vec4(iC.rgb, iB.w);
  vKind = iC.a;
  vec4 p = viewMatrix * vec4(iA.xyz, 1.0);
  vec2 offset;
  if (iC.a < 0.5) {
    // A streak along its flight on screen.
    vec4 q = viewMatrix * vec4(iA.xyz + iB.xyz * 0.035, 1.0);
    vec2 dir = q.xy - p.xy;
    float len = length(dir);
    dir = len > 1e-5 ? dir / len : vec2(0.0, 1.0);
    vec2 perp = vec2(-dir.y, dir.x);
    offset = perp * position.x * iA.w * 0.35 + dir * (position.y * (len + iA.w));
  } else {
    offset = position.xy * iA.w;
  }
  gl_Position = projectionMatrix * vec4(p.xy + offset, p.z, 1.0);
}`;

const SPARK_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying vec4 vColor;
varying float vKind;
void main() {
  vec2 c = vUv - 0.5;
  float a = vKind < 0.5 ? (1.0 - smoothstep(0.1, 0.5, abs(c.x))) * (1.0 - smoothstep(0.25, 0.5, abs(c.y))) : pow(1.0 - smoothstep(0.0, 0.5, length(c)), 2.0);
  a *= vColor.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor.rgb * a, a);
}`;

/** Spark colours (HDR, they bloom at Medium/High): ivory, pale jade. Never gold (money) or red (enemy danger). */
const SPARK_COLOURS = [new THREE.Color("#fff4e2").multiplyScalar(2.4), new THREE.Color("#bff7ec").multiplyScalar(2.2)];

class HitFxImpl implements HitFx {
  private readonly capacity: number;
  private readonly a: Float32Array;
  private readonly b: Float32Array;
  private readonly c: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly total: Float32Array;
  private readonly size0: Float32Array;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly random: Float32Array;
  private rc = 0;
  private cursor = 0;
  private high = 0;
  private liveCount = 0;
  private share = 1;
  private dt = 0.5;

  constructor(renderer: Renderer3D, options: HitFxOptions) {
    const n = Math.max(8, Math.floor(options.capacity ?? 1200));
    this.capacity = n;
    this.a = new Float32Array(n * 4);
    this.b = new Float32Array(n * 4);
    this.c = new Float32Array(n * 4);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.total = new Float32Array(n);
    this.size0 = new Float32Array(n);
    this.random = randomTable(options.seed ?? 99);
    this.share = options.share ?? 1;
    const base = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = base.index;
    geometry.setAttribute("position", base.getAttribute("position"));
    geometry.setAttribute("uv", base.getAttribute("uv"));
    geometry.setAttribute("iA", new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("iB", new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("iC", new THREE.InstancedBufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({ vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = "hit-sparks";
    renderer.layers.fx.add(this.mesh);
    // Warm-up (swords.ts warm()): spark() compiled at load, then the pool emptied.
    for (let k = 0; k < WARM_EVENTS; k += 1) this.spark(k % 5, 0.5, -k % 7, 1 + (k % 3));
    this.life.fill(0);
    this.a.fill(0);
    this.b.fill(0);
    this.cursor = 0;
    this.high = 0;
    this.rc = 0;
  }

  debugPoolCounts() { return { live: this.live, capacity: this.capacity, kind: "pool" as const }; }

  get live(): number {
    return this.liveCount;
  }

  setShare(share: number): void {
    this.share = Math.min(1, Math.max(0, share));
  }

  /** Takes the next slot (the oldest goes when the pool is full). */
  private take(): number {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    if (i + 1 > this.high) this.high = i + 1;
    return i;
  }

  spark(x: number, y: number, z: number, tier: number): void {
    const row: TierProfile = tierRow(tier, TIERS);
    const jade = tier >= 3 ? 1 : 0;
    const count = Math.max(1, Math.round(row.sparks * this.share));
    const random = this.random;
    for (let k = 0; k < count; k += 1) {
      const i = this.take();
      const angle = random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * Math.PI * 2;
      const up = 0.25 + random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * 0.75;
      const speed = 4 + random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * 5 + tier;
      this.a[i * 4] = x;
      this.a[i * 4 + 1] = y;
      this.a[i * 4 + 2] = z;
      this.size0[i] = 0.05 + 0.015 * tier;
      this.vel[i * 3] = Math.cos(angle) * speed * (1 - up * 0.5);
      this.vel[i * 3 + 1] = up * speed;
      this.vel[i * 3 + 2] = Math.sin(angle) * speed * (1 - up * 0.5);
      const life = 0.22 + random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * 0.2;
      this.life[i] = life;
      this.total[i] = life;
      const colour = SPARK_COLOURS[jade]!;
      this.c[i * 4] = colour.r;
      this.c[i * 4 + 1] = colour.g;
      this.c[i * 4 + 2] = colour.b;
      this.c[i * 4 + 3] = 0;
    }
    // The flash: one soft glow, bigger with the tier.
    const i = this.take();
    this.a[i * 4] = x;
    this.a[i * 4 + 1] = y;
    this.a[i * 4 + 2] = z;
    this.size0[i] = 0.5 + 0.22 * tier;
    this.vel[i * 3] = 0;
    this.vel[i * 3 + 1] = 0;
    this.vel[i * 3 + 2] = 0;
    this.life[i] = 0.12 + 0.02 * tier;
    this.total[i] = this.life[i]!;
    const colour = SPARK_COLOURS[jade]!;
    this.c[i * 4] = colour.r;
    this.c[i * 4 + 1] = colour.g;
    this.c[i * 4 + 2] = colour.b;
    this.c[i * 4 + 3] = 1;
  }

  update(dt: number): void {
    this.dt = Math.max(0, dt);
    const step = this.dt;
    const drag = Math.exp(-2.2 * step);
    let live = 0;
    let high = 0;
    for (let i = 0; i < this.high; i += 1) {
      if (this.life[i]! <= 0) {
        this.b[i * 4 + 3] = 0;
        this.a[i * 4 + 3] = 0;
        continue;
      }
      const left = this.life[i]! - step;
      this.life[i] = left;
      if (left <= 0) {
        this.b[i * 4 + 3] = 0;
        this.a[i * 4 + 3] = 0;
        continue;
      }
      live += 1;
      high = i + 1;
      const v = i * 3;
      this.vel[v] = this.vel[v]! * drag;
      this.vel[v + 1] = this.vel[v + 1]! * drag - 9 * step;
      this.vel[v + 2] = this.vel[v + 2]! * drag;
      this.a[i * 4] = this.a[i * 4]! + this.vel[v]! * step;
      this.a[i * 4 + 1] = this.a[i * 4 + 1]! + this.vel[v + 1]! * step;
      this.a[i * 4 + 2] = this.a[i * 4 + 2]! + this.vel[v + 2]! * step;
      const k = left / this.total[i]!;
      this.a[i * 4 + 3] = this.size0[i]! * (this.c[i * 4 + 3]! > 0.5 ? 1 + (1 - k) * 0.8 : 1);
      this.b[i * 4] = this.vel[v]!;
      this.b[i * 4 + 1] = this.vel[v + 1]!;
      this.b[i * 4 + 2] = this.vel[v + 2]!;
      this.b[i * 4 + 3] = k;
    }
    this.liveCount = live;
    // Draw up to the last live spark (spark() raises it again).
    this.high = high;
    const geometry = this.mesh.geometry;
    geometry.instanceCount = high;
    if (high > 0) {
      geometry.attributes.iA!.needsUpdate = true;
      geometry.attributes.iB!.needsUpdate = true;
      geometry.attributes.iC!.needsUpdate = true;
    }
  }

  drawCalls(): number {
    return this.mesh.geometry.instanceCount > 0 ? 1 : 0;
  }

  clear(): void { this.life.fill(0); this.a.fill(0); this.b.fill(0); this.cursor = this.high = this.liveCount = 0; this.mesh.geometry.instanceCount = 0; }

  dispose(): void {
    this.clear();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Hit sparks on the renderer's fx layer. */
export function createHitFx(renderer: Renderer3D, options: HitFxOptions = {}): HitFx {
  return new HitFxImpl(renderer, options);
}

// ── Ink smoke ───────────────────────────────────────────────────────────────

export interface InkSmoke {
  /** A death's smoke at a point (m), `size` the body's size (m). */
  puff(x: number, y: number, z: number, size: number): void;
  debugPoolCounts(): { live: number; capacity: number; kind: "pool" };
  readonly live: number;
  update(dt: number): void;
  drawCalls(): number;
  clear(): void;
  dispose(): void;
}

const SMOKE_VERTEX = /* glsl */ `
attribute vec4 iA;
attribute vec4 iB;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vAlpha = iB.x;
  vSeed = iB.y;
  vec3 right = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x);
  vec3 up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
  vec3 world = iA.xyz + (right * position.x + up * position.y) * iA.w;
  vec4 mvPosition = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const SMOKE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
#include <fog_pars_fragment>
float smokeHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vSeed * 91.7) * 43758.5453); }
float smokeNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(smokeHash(i), smokeHash(i + vec2(1.0, 0.0)), f.x), mix(smokeHash(i + vec2(0.0, 1.0)), smokeHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 p = vUv - 0.5;
  float d = length(p) * 2.0 + (smokeNoise(vUv * 5.0) - 0.5) * 0.6 + (smokeNoise(vUv * 13.0) - 0.5) * 0.2;
  float a = (1.0 - smoothstep(0.35, 1.0, d)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.07, 0.075, 0.095, a);
  #include <fog_fragment>
}`;

class InkSmokeImpl implements InkSmoke {
  private readonly capacity: number;
  private readonly a: Float32Array;
  private readonly b: Float32Array;
  private readonly life: Float32Array;
  private readonly total: Float32Array;
  private readonly size0: Float32Array;
  private readonly rise: Float32Array;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly random: Float32Array;
  private rc = 0;
  private cursor = 0;
  private liveCount = 0;
  private dt = 0.5;

  constructor(renderer: Renderer3D, capacity: number, seed: number) {
    const n = Math.max(8, Math.floor(capacity));
    this.capacity = n;
    this.a = new Float32Array(n * 4);
    this.b = new Float32Array(n * 4);
    this.life = new Float32Array(n);
    this.total = new Float32Array(n);
    this.size0 = new Float32Array(n);
    this.rise = new Float32Array(n);
    this.random = randomTable(seed);
    const base = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = base.index;
    geometry.setAttribute("position", base.getAttribute("position"));
    geometry.setAttribute("uv", base.getAttribute("uv"));
    geometry.setAttribute("iA", new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("iB", new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage));
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      vertexShader: SMOKE_VERTEX,
      fragmentShader: SMOKE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.name = "ink-smoke";
    renderer.layers.fx.add(this.mesh);
    // Warm-up (swords.ts warm()): puff() compiled at load, then the pool emptied.
    for (let k = 0; k < WARM_EVENTS; k += 1) this.puff(k % 5, 0, -k % 7, 1 + (k % 3) * 0.25);
    this.life.fill(0);
    this.a.fill(0);
    this.b.fill(0);
    this.cursor = 0;
    this.rc = 0;
  }

  debugPoolCounts() { return { live: this.live, capacity: this.capacity, kind: "pool" as const }; }

  get live(): number {
    return this.liveCount;
  }

  puff(x: number, y: number, z: number, size: number): void {
    const blots = 5;
    const random = this.random;
    for (let k = 0; k < blots; k += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const angle = random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * Math.PI * 2;
      const r = random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * size * 0.45;
      this.a[i * 4] = x + Math.cos(angle) * r;
      this.a[i * 4 + 1] = y + size * (0.2 + random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * 0.5);
      this.a[i * 4 + 2] = z + Math.sin(angle) * r;
      this.size0[i] = size * (0.55 + random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * 0.4);
      this.a[i * 4 + 3] = this.size0[i]!;
      this.rise[i] = 0.4 + random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * 0.5;
      const life = 0.9 + random[(this.rc = (this.rc + 1) & RANDOM_MASK)]! * 0.5;
      this.life[i] = life;
      this.total[i] = life;
      this.b[i * 4] = 0;
      this.b[i * 4 + 1] = random[(this.rc = (this.rc + 1) & RANDOM_MASK)]!;
    }
  }

  update(dt: number): void {
    this.dt = Math.max(0, dt);
    const step = this.dt;
    let live = 0;
    for (let i = 0; i < this.capacity; i += 1) {
      if (this.life[i]! <= 0) continue;
      const left = this.life[i]! - step;
      this.life[i] = left;
      if (left <= 0) {
        this.b[i * 4] = 0;
        this.a[i * 4 + 3] = 0;
        continue;
      }
      live += 1;
      const k = 1 - left / this.total[i]!;
      this.a[i * 4 + 1] = this.a[i * 4 + 1]! + this.rise[i]! * step;
      this.a[i * 4 + 3] = this.size0[i]! * (1 + 1.4 * k);
      // In fast, out slow.
      this.b[i * 4] = Math.min(1, k * 8) * (1 - k) * 0.8;
    }
    this.liveCount = live;
    const geometry = this.mesh.geometry;
    geometry.instanceCount = live > 0 ? this.capacity : 0;
    if (live > 0) {
      geometry.attributes.iA!.needsUpdate = true;
      geometry.attributes.iB!.needsUpdate = true;
    }
  }

  drawCalls(): number {
    return this.mesh.geometry.instanceCount > 0 ? 1 : 0;
  }

  clear(): void { this.life.fill(0); this.a.fill(0); this.b.fill(0); this.cursor = this.liveCount = 0; this.mesh.geometry.instanceCount = 0; }

  dispose(): void {
    this.clear();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Ink smoke on the renderer's fx layer (`capacity` blots, 5 a puff; default 320). */
export function createInkSmoke(renderer: Renderer3D, capacity = 320, seed = 77): InkSmoke {
  return new InkSmokeImpl(renderer, capacity, seed);
}
