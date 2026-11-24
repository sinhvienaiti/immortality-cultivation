/** SERPENT_MOTION.md: distance-sampled ground trail; only the front quarter strikes. */
import * as THREE from "three";

export const SPINE_SEGMENTS = 48;
const CAPACITY = 4096;
const smooth = (x: number): number => { const t = THREE.MathUtils.clamp(x, 0, 1); return t * t * (3 - 2 * t); };

export class SerpentSpine {
  readonly points = Array.from({ length: SPINE_SEGMENTS + 1 }, () => new THREE.Vector3());
  private readonly rest = this.points.map(() => new THREE.Vector3());
  private readonly cancelled = this.points.map(() => new THREE.Vector3());
  private readonly path = Array.from({ length: CAPACITY }, () => new THREE.Vector3());
  private readonly guide = this.path.map(() => new THREE.Vector3());
  private readonly arc = new Float64Array(CAPACITY);
  private readonly probe = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private count = 0;
  private first = 0;
  private lastX = 0;
  private lastZ = 0;
  private distance = 0;
  private attackS = -1;
  private cancelS = -1;
  private windupS = 0.5;
  private strikeX = 0;
  private strikeZ = 1;

  constructor(readonly length: number) {
    if (!(length > 0)) throw new Error("Serpent length must be positive");
  }

  get attacking(): boolean { return this.attackS >= 0; }

  /** Explicit trails also support the shell-bound Xuanwu coil. Tail first, head last. */
  setTrail(points: readonly THREE.Vector3[]): void {
    if (points.length < 2 || points.length > CAPACITY) throw new Error("Invalid serpent trail");
    this.first = 0;
    this.count = 0;
    for (const p of points) this.append(p.x, p.z, p.x, p.z);
    const head = points[points.length - 1]!;
    this.lastX = head.x;
    this.lastZ = head.z;
    this.solve();
  }

  private index(i: number): number { return (this.first + i) % CAPACITY; }

  private append(x: number, z: number, gx: number, gz: number): void {
    const prev = this.count > 0 ? this.index(this.count - 1) : -1;
    const s = prev < 0 ? 0 : this.arc[prev]! + Math.hypot(x - this.path[prev]!.x, z - this.path[prev]!.z);
    let i: number;
    if (this.count === CAPACITY) { i = this.first; this.first = (this.first + 1) % CAPACITY; }
    else { i = this.index(this.count); this.count += 1; }
    this.path[i]!.set(x, 0, z);
    this.guide[i]!.set(gx, 0, gz);
    this.arc[i] = s;
  }

  private reset(x: number, z: number, heading: number): void {
    this.first = this.count = 0;
    this.distance = 0;
    const dx = Math.sin(heading), dz = Math.cos(heading);
    for (let i = 0; i <= 512; i += 1) {
      const s = (i / 512 - 1) * this.length * 2;
      const lateral = this.length * 0.04 * Math.sin(s * Math.PI * 2 / (this.length * 0.38));
      this.append(x + dx * s + dz * lateral, z + dz * s - dx * lateral, x + dx * s, z + dz * s);
    }
    this.lastX = x;
    this.lastZ = z;
    this.solve();
  }

  /** Append by travelled distance, independent of frame rate; standing does not slide the body. */
  follow(x: number, z: number, heading: number): void {
    if (this.attacking) return;
    const distance = Math.hypot(x - this.lastX, z - this.lastZ);
    if (this.count === 0 || distance > this.length * 2) { this.reset(x, z, heading); return; }
    if (distance < this.length / 1024) return;
    const steps = Math.max(1, Math.ceil(distance / (this.length / 256)));
    const dx = (x - this.lastX) / distance, dz = (z - this.lastZ) / distance;
    for (let j = 1; j <= steps; j += 1) {
      const f = j / steps;
      const gx = this.lastX + (x - this.lastX) * f, gz = this.lastZ + (z - this.lastZ) * f;
      const phase = this.distance + distance * f;
      const lateral = this.length * 0.04 * Math.sin(phase * Math.PI * 2 / (this.length * 0.38));
      this.append(gx + dz * lateral, gz - dx * lateral, gx, gz);
    }
    this.distance += distance;
    this.lastX = x;
    this.lastZ = z;
    this.solve();
  }

  /** Sample an absolute trail arc. Rear 60% follows it exactly, front amplitude tapers to 5%. */
  sample(s: number, u: number, out: THREE.Vector3): void {
    let lo = 0, hi = this.count - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (this.arc[this.index(mid)]! < s) lo = mid; else hi = mid;
    }
    const a = this.index(lo), b = this.index(hi);
    const f = THREE.MathUtils.clamp((s - this.arc[a]!) / Math.max(1e-9, this.arc[b]! - this.arc[a]!), 0, 1);
    out.copy(this.path[a]!).lerp(this.path[b]!, f);
    if (u > 0.6) {
      const damp = 0.95 * (u - 0.6) / 0.4;
      out.x += (this.guide[a]!.x + (this.guide[b]!.x - this.guide[a]!.x) * f - out.x) * damp;
      out.z += (this.guide[a]!.z + (this.guide[b]!.z - this.guide[a]!.z) * f - out.z) * damp;
    }
  }

  private solve(): void {
    let s = this.arc[this.index(this.count - 1)]!;
    this.sample(s, 1, this.points[SPINE_SEGMENTS]!);
    const segment = this.length / SPINE_SEGMENTS;
    // Re-sample the damped neck by distance too, avoiding shortened bones at the taper.
    for (let i = SPINE_SEGMENTS - 1; i >= 0; i -= 1) {
      const next = this.points[i + 1]!;
      let lo = 0, hi = segment * 4;
      for (let j = 0; j < 20; j += 1) {
        const d = (lo + hi) / 2;
        this.sample(s - d, i / SPINE_SEGMENTS, this.probe);
        if (this.probe.distanceTo(next) < segment) lo = d; else hi = d;
      }
      s -= (lo + hi) / 2;
      this.sample(s, i / SPINE_SEGMENTS, this.points[i]!);
    }
  }

  attack(strikeInS: number): void {
    if (this.count === 0) return;
    for (let i = 0; i <= SPINE_SEGMENTS; i += 1) this.rest[i]!.copy(this.points[i]!);
    const a = this.points[SPINE_SEGMENTS - 1]!, b = this.points[SPINE_SEGMENTS]!;
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    this.strikeX = (b.x - a.x) / d;
    this.strikeZ = (b.z - a.z) / d;
    this.windupS = Math.max(0.05, strikeInS - 0.17);
    this.cancelS = -1;
    this.attackS = 0;
  }

  cancel(): void {
    if (!this.attacking) return;
    this.cancelled.forEach((p, i) => p.copy(this.points[i]!));
    this.cancelS = 0;
  }

  update(dt: number): void {
    if (!this.attacking) return;
    if (this.cancelS >= 0) {
      this.cancelS += Math.max(0, dt);
      const f = smooth(this.cancelS / 0.3), seg = this.length / SPINE_SEGMENTS;
      for (let i = 1; i <= SPINE_SEGMENTS; i += 1) {
        this.direction.copy(this.rest[i]!).sub(this.rest[i - 1]!);
        this.probe.copy(this.cancelled[i]!).sub(this.cancelled[i - 1]!).lerp(this.direction, f).normalize().multiplyScalar(seg);
        this.points[i]!.copy(this.points[i - 1]!).add(this.probe);
      }
      if (f >= 1) { this.attackS = this.cancelS = -1; this.solve(); }
      return;
    }
    this.attackS += Math.max(0, dt);
    const t = this.attackS;
    const lunge = smooth((t - this.windupS) / 0.17);
    const recover = smooth((t - this.windupS - 0.17) / 0.3);
    const blend = smooth(t / this.windupS) * (1 - recover);
    const k0 = SPINE_SEGMENTS * 0.75, n = SPINE_SEGMENTS - k0;
    const seg = this.length / SPINE_SEGMENTS;
    const lift = (1 - lunge) * 55 * Math.PI / 180;
    // An S coil reserves exactly 18% length for a straight strike without stretching the skin.
    const endProjection = n * seg;
    const target = endProjection - this.length * 0.18 * (1 - lunge);
    let lo = 0, hi = 3;
    for (let j = 0; j < 20; j += 1) {
      const angle = (lo + hi) / 2;
      let projection = 0;
      for (let m = 0; m < n; m += 1) {
        const r = (m + 0.5) / n;
        projection += seg * Math.cos(angle * Math.sin(r * Math.PI * 2)) * Math.cos(lift * Math.sin(r * Math.PI));
      }
      if (projection > target) lo = angle; else hi = angle;
    }
    const coil = (lo + hi) / 2;
    for (let i = 0; i <= k0; i += 1) this.points[i]!.copy(this.rest[i]!);
    for (let m = 0; m < n; m += 1) {
      const r = (m + 0.5) / n;
      const yaw = coil * Math.sin(r * Math.PI * 2), pitch = lift * Math.sin(r * Math.PI);
      const forward = Math.cos(yaw) * Math.cos(pitch), side = Math.sin(yaw) * Math.cos(pitch);
      const i = k0 + m + 1;
      const p = this.probe.set(this.strikeX * forward + this.strikeZ * side, Math.sin(pitch), this.strikeZ * forward - this.strikeX * side);
      const prev = this.rest[i - 1]!, next = this.rest[i]!;
      p.set((next.x - prev.x) / seg * (1 - blend) + p.x * blend, (next.y - prev.y) / seg * (1 - blend) + p.y * blend, (next.z - prev.z) / seg * (1 - blend) + p.z * blend).normalize().multiplyScalar(seg);
      this.points[i]!.copy(this.points[i - 1]!).add(p);
    }
    if (recover >= 1) { this.attackS = -1; this.solve(); }
  }
}

/** Bend the supplied mesh in the vertex shader; source positions, UVs and geometry stay intact. */
export function deformSerpent(scene: THREE.Object3D, spine: SerpentSpine): { update(x: number, z: number, heading: number): void } {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const sourceLength = box.max.x - box.min.x;
  const scale = spine.length / sourceLength;
  const points = spine.points.map(() => new THREE.Vector3());
  const centres = spine.points.map((_, i) => new THREE.Vector3(box.min.x + sourceLength * i / SPINE_SEGMENTS, box.min.y, 0));
  const sums = new Float64Array(centres.length), counts = new Uint32Array(centres.length);
  const v = new THREE.Vector3();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const attr = mesh.geometry.getAttribute("position");
    for (let i = 0; i < attr.count; i += 1) {
      v.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
      const bin = THREE.MathUtils.clamp(Math.round((v.x - box.min.x) / sourceLength * SPINE_SEGMENTS), 0, SPINE_SEGMENTS);
      sums[bin]! += v.z; counts[bin]! += 1;
    }
  });
  centres.forEach((p, i) => { p.z = counts[i]! > 0 ? sums[i]! / counts[i]! : (centres[i - 1]?.z ?? 0); });
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const from = mesh.matrixWorld.clone().invert(), to = mesh.matrixWorld.clone();
    const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => {
      const material = m.clone();
      const deform: THREE.Material["onBeforeCompile"] = (shader) => {
        Object.assign(shader.uniforms, { uSpine: { value: points }, uCentres: { value: centres }, uSource: { value: to }, uSourceInv: { value: from }, uSpineScale: { value: scale } });
        shader.vertexShader = `
uniform vec3 uSpine[49]; uniform vec3 uCentres[49];
uniform mat4 uSource; uniform mat4 uSourceInv; uniform float uSpineScale;
void serpentFrame(out vec3 p, out vec3 f, out vec3 up, out vec3 side, out vec3 offset) {
  vec3 src = (uSource * vec4(position, 1.0)).xyz;
  float t = clamp((src.x - uCentres[0].x) / (uCentres[48].x - uCentres[0].x) * 48.0, 0.0, 48.0);
  int i = min(47, int(t)); float a = t - float(i);
  p = mix(uSpine[i], uSpine[i+1], a);
  f = normalize(uSpine[i+1] - uSpine[i]);
  side = normalize(cross(f, vec3(0.0, 1.0, 0.0))); up = cross(side, f);
  offset = (src - mix(uCentres[i], uCentres[i+1], a)) * uSpineScale;
}
` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
vec3 np, sf, su, ss, no; serpentFrame(np, sf, su, ss, no);
vec3 sn = normalize(mat3(uSource) * objectNormal);
objectNormal = mat3(uSourceInv) * (sf * sn.x + su * sn.y + ss * sn.z);`)
          .replace("#include <begin_vertex>", "vec3 sp, pf, pu, ps, so; serpentFrame(sp, pf, pu, ps, so);\nvec3 transformed = (uSourceInv * vec4(sp + pu * so.y + ps * so.z, 1.0)).xyz;");
      };
      material.onBeforeCompile = deform;
      material.customProgramCacheKey = () => "ic-serpent-ftl-531";
      if (!mesh.customDepthMaterial) {
        mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial();
        for (const shadow of [mesh.customDepthMaterial, mesh.customDistanceMaterial]) {
          shadow.onBeforeCompile = deform;
          shadow.customProgramCacheKey = () => "ic-serpent-ftl-shadow-531";
        }
      }
      return material;
    });
    mesh.material = Array.isArray(mesh.material) ? materials : materials[0]!;
    mesh.frustumCulled = false;
  });
  return {
    update(x, z, heading): void {
      const sin = Math.sin(heading), cos = Math.cos(heading);
      points.forEach((p, i) => {
        const q = spine.points[i]!, dx = q.x - x, dz = q.z - z;
        p.set(dx * cos - dz * sin, q.y, dx * sin + dz * cos);
      });
    },
  };
}
