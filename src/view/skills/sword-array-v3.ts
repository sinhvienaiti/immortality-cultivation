import { backstage } from "../backstage";
import { disposeTree } from "../dispose-tree";
import { gameModels, gameImages } from "../game-assets";
// Source: games/.wt-ic-lab-all/src/lab/sword-array-v3.ts @deb5902 (xa158c r7, adapted to sim events and the play camera).
import * as THREE from "three";
import type { BeastRef, SimEvent } from "../../content/types";
import { uToM } from "../../sim/fixed";
import { CardPool } from "./crescent-w1-cards";
import type { CrescentW1Host } from "./crescent-barrage-w1";

type Host = Omit<CrescentW1Host, "time">;
type Event = Extract<SimEvent, { type: "skill-fx" }>;
type Model = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
const base = "/assets/immortality-cultivation/fx/sword-array-v3/vfx/";
export const ARRAY_CASTS = 2;

const RELEASE = .8, FLIGHT = .6, OPEN = 1.6, FALL = 6.4, END = 9;
const blades = 6, TAU = Math.PI * 2, vec = () => new THREE.Vector3();
const frost = [.39, .46, .55] as const;
const white = [.86, .88, .9] as const, hot = [3.75, 3.78, 3.8] as const;
const soil = [.055, .053, .052] as const, ash = [.44, .44, .46] as const;
const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const fade = (t: number, start: number, duration: number) => 1 - ease((t - start) / duration);

const silver = "flying-sword-v3/recolor/", rings = "flying-sword-v3/rings-v1/";
const parts = {
  sigCore: ["sigils/sword/sword-core.v1-try2.png", 6, 1],
  sigRunes: ["sigils/sword/sword-blades.v1-try2.png", 6, 1],
  sigArcs: ["sigils/sword/sword-arcs.v1-try2.png", 12, 1],
  core: ["metal-components/core-burst.v1-try2.alpha.png", 7, 13],
  spark: ["../tex/star_06.png", 360, 14],
  glint: [silver + "glint-white.png", 180, 10],
  rays: [silver + "rays-white.png", 8, 11],
  shock: [rings + "shockring-a.v1.png", 18, 6],
  wave: [rings + "dustring-a.v1.png", 8, 5],
  fault: [silver + "crack-a.v1-white.png", 8, 3],
  branch: [silver + "crack-f.v1-white.png", 18, 3],
  scar: ["../tex/scorch_02.png", 7, 1],
  smoke: ["../tex/smoke_01.png", 224, 9],
  bed: ["../tex/smoke_01.png", 1, 0],
} as const;

type Part = keyof typeof parts;
const CURVE_TIME = .5, ENTRY = 1.6, SAMPLES = 128;
const makeBlade = (i: number) => ({
  i, release: (48 + 2 * i) / 60, contact: (84 + 2 * i) / 60,
  phase: 0, length: 0, entrySpeed: 0,
  anchor: vec(), hold: vec(), tip: vec(), aim: vec(), down: vec(), land: vec(),
  curve: new THREE.CubicBezierCurve3(), times: new Float64Array(SAMPLES + 1),
  first: vec(), middle: vec(), last: vec(),
});
type Blade = ReturnType<typeof makeBlade>;

// Analytic derivative / 3 in Bernstein form. The three edges are fixed at cast.
function tangent(b: Blade, u: number, d: THREE.Vector3) {
  const v = 1 - u;
  return d.copy(b.first).multiplyScalar(v * v)
    .addScaledVector(b.middle, 2 * v * u).addScaledVector(b.last, u * u).normalize();
}

function planFlight(b: Blade, prev: THREE.Vector3, next: THREE.Vector3) {
  const { curve, times } = b, reach = b.tip.distanceTo(b.land);
  curve.v0.copy(b.tip);
  curve.v1.copy(b.tip).addScaledVector(b.aim, .45 * reach);
  curve.v3.copy(b.land).addScaledVector(b.down, -ENTRY);
  curve.v2.copy(curve.v3).addScaledVector(b.down, -2.6);
  b.first.subVectors(curve.v1, curve.v0);
  b.middle.subVectors(curve.v2, curve.v1);
  b.last.subVectors(curve.v3, curve.v2);

  // Spend more of the same 30 ticks where the tangent turns. Budget 500°/s
  // with headroom for interpolation. Only the curve parameter is retimed.
  tangent(b, 0, prev);
  let turns = 0;
  for (let i = 1; i <= SAMPLES; i++) {
    tangent(b, i / SAMPLES, next);
    times[i] = prev.angleTo(next) / (500 * Math.PI / 180);
    turns += times[i]!;
    prev.copy(next);
  }
  const base = Math.max(0, CURVE_TIME - turns) / SAMPLES;
  for (let i = 1; i <= SAMPLES; i++) {
    // Ease into the fast crossing instead of racing ahead and waiting over the stake.
    const weight = 1.65 - 1.3 * (i - .5) / SAMPLES;
    times[i] = times[i - 1]! + Math.hypot(base * weight, times[i]!);
  }
  const scale = CURVE_TIME / times[SAMPLES]!;
  for (let i = 1; i <= SAMPLES; i++) times[i] = times[i]! * scale;
  b.entrySpeed = 3 * b.last.length() / (SAMPLES * (CURVE_TIME - times[SAMPLES - 1]!));
}

function flight(b: Blade, seconds: number, p: THREE.Vector3, d: THREE.Vector3) {
  const t = Math.max(0, Math.min(seconds, FLIGHT));
  let u = 1;
  if (t < CURVE_TIME) {
    const times = b.times;
    let lo = 0, hi = SAMPLES;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (times[mid]! < t) lo = mid;
      else hi = mid;
    }
    u = (lo + (t - times[lo]!) / (times[hi]! - times[lo]!)) / SAMPLES;
  }
  tangent(b, u, d);
  b.curve.getPoint(u, p);
  // Run out along the terminal tangent, matching velocity at the join.
  if (t >= CURVE_TIME) {
    const duration = FLIGHT - CURVE_TIME, f = (t - CURVE_TIME) / duration;
    p.addScaledVector(d, ENTRY * f * f + b.entrySpeed * duration * f * (1 - f));
  }
  const length = 2.42 + (b.length - 2.42) * ease(t / FLIGHT);
  p.addScaledVector(d, -.5 * length);
  return length;
}

// Parametric history rather than a chain of frame samples. A slow frame or a recast
// cannot leave a long straight line between the last two rendered sword positions.
const steps = 14;
class CutWind {
  private readonly position: THREE.BufferAttribute;
  private readonly opacity: THREE.BufferAttribute;
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly point = vec();
  private readonly axis = vec();
  private readonly side = vec();
  private readonly eye = vec();
  constructor(parent: THREE.Group, map: THREE.Texture) {
    const n = blades * 2 * (steps + 1) * 2;
    const geo = new THREE.BufferGeometry(), indices: number[] = [];
    this.position = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.opacity = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    const uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
    for (let k = 0; k < n; k += 2) {
      const j = k / 2 % (steps + 1);
      uv.setXY(k, 0, j / steps);
      uv.setXY(k + 1, 1, j / steps);
      if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    geo.setAttribute("position", this.position);
    geo.setAttribute("opacity", this.opacity);
    geo.setAttribute("uv", uv);
    geo.setIndex(indices);
    // Two widths of the painted trace, as in windTrails. No geometric bright core.
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.AdditiveBlending, uniforms: { ink: { value: map } },
      vertexShader: `attribute float opacity;
        varying vec3 sampleAt;
        void main() {
          sampleAt = vec3(uv, opacity);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `uniform sampler2D ink;
        varying vec3 sampleAt;
        void main() {
          float v = .47 + .44 * sampleAt.y;
          float soft = texture2D(ink, vec2(.5 + (sampleAt.x-.5)*.38, v)).a;
          float edge = texture2D(ink, vec2(.5 + (sampleAt.x-.43)*.88, v)).a;
          gl_FragColor = vec4(.89,.88,.86,min(1.,(.55*soft+1.32*edge)*sampleAt.z));
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = "array-wind";
    this.mesh.renderOrder = 8;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  begin(t: number) { this.mesh.visible = t > RELEASE && t < 1.68; }
  draw(b: Blade, t: number, camera: THREE.Camera, gain: number) {
    if (!this.mesh.visible) return;
    for (let pass = 0; pass < 2; pass++) {
      let k = (b.i * 2 + pass) * (steps + 1) * 2;
      for (let j = 0; j <= steps; j++) {
        const u = j / steps, lag = pass ? .154 + .11 * u : .008 + .123 * u;
        const age = t - b.release - lag;
        const p = this.point, d = this.axis;
        const len = flight(b, age, p, d);
        p.addScaledVector(d, -.4 * len);
        const side = this.side.crossVectors(d, this.eye.subVectors(camera.position, p)).normalize();
        const drift = (.19 + .29 * u) * Math.sin(b.phase + age * 8 + pass * 2.4);
        const width = (.68 - .23 * u) * (pass ? .82 : 1);
        const a = gain * (pass ? .42 : .8) * ease(age / .09) * ease(u * 5) * fade(u, .46, .54)
          * fade(t, b.contact - .045, .15) * fade(age, .46, .12);
        for (let s = -1; s <= 1; s += 2) {
          const w = drift + width * s;
          this.position.setXYZ(k, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
          this.opacity.setX(k++, a);
        }
      }
    }
  }
  end() {
    if (this.mesh.visible) this.position.needsUpdate = this.opacity.needsUpdate = true;
  }
}

// Radial adaptation of r8 CleaveRocks and the guard's RadialRocks.
const models = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"];
const COUNT = 90, GRAVITY = 18;
const UP = THREE.Object3D.DEFAULT_UP;
class RadialRocks {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly stones = Array.from({ length: COUNT }, () => ({
    model: 0, x: 0, z: 0, vx: 0, vz: 0, vy: 0, spin: 0, yaw: 0, delay: 0,
    size: new THREE.Vector3(), axis: new THREE.Vector3(), tint: new THREE.Color(), rest: 0,
  }));
  private readonly point = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly color = new THREE.Color();

  prepare(parent: THREE.Group, sources: Model[]) {
    sources.forEach((source, i) => {
      const name = models[i]!;
      const geo = source.geometry, pos = geo.getAttribute("position");
      if (pos.normalized) {
        const positions = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3);
        for (let j = 0; j < pos.count; j++) positions.setXYZ(j, pos.getX(j), pos.getY(j), pos.getZ(j));
        geo.setAttribute("position", positions);
      }
      geo.applyMatrix4(source.matrixWorld);
      geo.center();
      const extent = geo.boundingBox!.getSize(new THREE.Vector3());
      geo.scale(1 / extent.x, 1 / extent.y, 1 / extent.z);
      const material = source.material;
      material.roughness = .95;
      material.emissive.setRGB(.022, .017, .014);
      // Keep the original GLB surface and desaturate the moss as it tumbles.
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
          #include <map_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),.89);
        `);
      };
      const mesh = new THREE.InstancedMesh(geo, material, COUNT / 3);
      mesh.name = "array-" + name;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, this.color);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.visible = false;
      parent.add(mesh);
      this.meshes[i] = mesh;
    });
  }

  /** Horizontal travel per unit speed after two rebounds and the roll (same closed form as update). */
  private static reach(vy: number) {
    let travel = 0, speed = 1;
    for (let b = 0; b < 3; b++) { travel += speed * 2 * vy / GRAVITY; vy *= .32; speed *= .58; }
    return travel + speed * .46 * .5;
  }

  reset(g: THREE.Vector3, hero: THREE.Vector3, seed: number, rubble: { minClearance: number }) {
    for (let j = 0; j < COUNT; j++) {
      const r = this.stones[j]!, h = seed * 101 + j * 19;
      const big = j % 8 === 0, size = big ? .76 + .54 * hash(h) : .18 + .54 * hash(h) ** 2;
      const a = j * 2.4 + hash(h + 1) * .8;
      const start = .4 + 4.1 * hash(h + 2);
      r.model = j % 3;
      r.x = g.x + Math.cos(a) * start;
      r.z = g.z + Math.sin(a) * start;
      r.delay = .016 + hash(h + 3) * .05;
      r.yaw = hash(h + 4) * TAU;
      r.size.set(.74 + .54 * hash(h + 6), .58 + .43 * hash(h + 7), .63 + .67 * hash(h + 8)).multiplyScalar(size);
      const warm = hash(h + 9);
      r.tint.setRGB(.98 + .1 * warm, .97 + .06 * warm, 1 - .04 * warm).multiplyScalar(.35 + .43 * hash(h + 10));
      r.vy = 4.3 + 6.7 * hash(h + 11);
      let speed = 2.4 + 5 * hash(h + 12);
      const reach = RadialRocks.reach(r.vy), dx = Math.cos(a), dz = Math.sin(a);
      // The closest point can be halfway along the path. Reserve the entire
      // bounding sphere through both rebounds and the final roll.
      const x = hero.x - r.x, z = hero.z - r.z, along = x * dx + z * dz;
      const radius = .5 * r.size.length();
      const gap = Math.max(0, Math.hypot(x, z) - 2.51 - radius);
      if (along > 0 && Math.abs(x * dz - z * dx) < 2.51 + radius) speed = Math.min(speed, gap / reach);
      const nearest = Math.max(0, Math.min(speed * reach, along));
      const distance = Math.hypot(x - dx * nearest, z - dz * nearest) - radius;
      rubble.minClearance = Math.min(rubble.minClearance, distance);
      r.vx = dx * speed;
      r.vz = dz * speed;
      r.spin = 5 + 9 * hash(h + 14);
      r.axis.set(r.vz, hash(h + 15) - .5, -r.vx).normalize();
      r.rest = 0;
    }
  }

  clear() { for (const mesh of this.meshes) { mesh.count = 0; mesh.visible = false; } }

  update(t: number, cool: number, reduced: boolean, smoke: CardPool, camera: THREE.Camera) {
    this.clear();
    const p = this.point, q = this.q;
    for (let j = 0; j < COUNT; j++) {
      const r = this.stones[j]!, age = t - r.delay;
      if (age <= 0 || (reduced && j >= 54)) continue;
      const mesh = this.meshes[r.model]!;
      q.setFromAxisAngle(UP, r.yaw);
      let vy = r.vy, left = age, travel = 0, speed = 1, y = 0;
      for (let b = 0; b < 3; b++) {
        const duration = 2 * vy / GRAVITY, dt = Math.min(left, duration);
        travel += speed * dt;
        y = dt * (vy - .5 * GRAVITY * dt);
        left -= dt;
        if (left <= 0) break;
        vy *= .32;
        speed *= .58;
      }
      const roll = clamp(left / .46);
      travel += speed * .46 * roll * (1 - .5 * roll);
      q.premultiply(this.turn.setFromAxisAngle(r.axis, r.spin * travel));
      this.matrix.makeRotationFromQuaternion(q).scale(r.size);
      const e = this.matrix.elements;
      if (roll >= 1 && !r.rest) {
        const a = mesh.geometry.getAttribute("position");
        for (let k = 0; k < a.count; k++) r.rest = Math.max(r.rest, -e[1]! * a.getX(k) - e[5]! * a.getY(k) - e[9]! * a.getZ(k));
      }
      const height = r.rest || .42 * Math.hypot(e[1]!, e[5]!, e[9]!);
      const altitude = y + height - r.size.y * (1 - ease(age / .055));
      p.set(r.x + travel * r.vx, altitude, r.z + travel * r.vz);
      if (r.size.x > .3 && y < .6) {
        smoke.ground(p.setY(.035), r.size.x * 2.45, .74 * cool * fade(y, 0, .6), 0, r.yaw, soil);
        p.y = altitude;
      }
      const land = age - 2 * r.vy / GRAVITY;
      if (r.size.x > .34 && land > 0 && land < .52) {
        smoke.billboard(camera.quaternion, p, 1.2 + land * 2, .42 * ease(land / .05) * fade(land, .07, .45), 0, 0, ash);
      }
      p.y -= (1 - cool) * (r.size.y + r.size.x + r.size.z);
      this.matrix.compose(p, q, r.size);
      this.color.copy(r.tint).multiplyScalar(1 + .78 * fade(t, .08, .38));
      mesh.setColorAt(mesh.count, this.color);
      mesh.setMatrixAt(mesh.count++, this.matrix);
    }

    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}

// Six spans, each made of two crossing strips. The three layers sample
// different widths and moving portions of the same vertical painted trace.
function links(map: THREE.Texture) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    uniforms: { ink: { value: map }, age: { value: 0 }, gain: { value: 0 } },
    vertexShader: `varying vec2 at;
      void main() {
        at = uv;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `uniform sampler2D ink;
      uniform float age, gain;
      varying vec2 at;
      void main() {
        float x = at.x - .5, y = at.y;
        float body = texture2D(ink, vec2(.5 + x*.13, .36 + .28*y + .09*sin(age*3.2 - y*4.))).a;
        float wave = texture2D(ink, vec2(.465 + x*.23, 1.22*y - age*1.04)).a;
        float flash = texture2D(ink, vec2(.55 + x*.28, 1.85*y + age*1.49)).a;
        float a = (.25*body + .22*wave + .16*flash)*gain;
        gl_FragColor = vec4(.79,.84,.9, min(a,.32));
      }`,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), mat, 12);
  mesh.name = "array-links";
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}

class CastView {
  readonly group = new THREE.Group();
  readonly centre = vec();
  private readonly pulses = Array.from({ length: 10 }, (_, i) => ({ at: (96 + i * 30) / 60, hit: [] as BeastRef[] }));
  private pulse = 0;
  private readonly camera = new THREE.Camera();
  private readonly inverse = new THREE.Quaternion();
  private readonly worldPoint = vec();
  private seat = 0;
  private fieldScale = 1;
  castId = -1;
  castTick = -1;
  readonly rubble = { minClearance: Infinity };
  active = false;
  clock = 0;
  stakes = 0;

  private readonly cards = {} as Record<Part, CardPool>;
  private readonly pools: CardPool[] = [];
  private readonly rocks = new RadialRocks();
  private readonly swords = Array.from({ length: blades }, (_, i) => makeBlade(i));
  private readonly from = vec();
  private readonly hand = vec();
  private readonly p = vec();
  private readonly d = vec();
  private readonly temp = vec();
  private readonly axis = vec();
  private readonly X = vec();
  private readonly Y = vec();
  private readonly Z = vec();
  private readonly zAxis = vec().set(0, 0, 1);
  private readonly planeQ = new THREE.Quaternion();
  private readonly spinQ = new THREE.Quaternion();
  private readonly matrix = new THREE.Matrix4();
  private readonly scale = vec();
  private readonly floorQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private readonly seam = [0, 0, 0];
  private readonly emission = new THREE.InstancedBufferAttribute(new Float32Array(blades), 1).setUsage(THREE.DynamicDrawUsage);
  private readonly shade = new THREE.Color();
  private steel!: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private ghosts!: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private wind!: CutWind;
  private spans!: ReturnType<typeof links>;
  private turn = 0;
  private get reduced() { return this.host.reduced(); }

  constructor(private readonly host: Host, maps: Map<string, THREE.Texture>, sword: Model, rocks: Model[]) {
    this.group.name = "array-v3";
    this.group.visible = false;
    host.layer.add(this.group);
    for (const key of Object.keys(parts) as Part[]) {
      const [path, cap, order] = parts[key];
      const fracture = key === "fault" || key === "branch";
      const dark = fracture || key === "bed" || key === "scar" || key === "smoke";
      const pool = new CardPool(this.group, "array-" + key, cap, dark ? "normal" : "add", maps.get(path)!, white, order);
      pool.mesh.material.uniforms.uMax!.value = key === "core" || key === "spark" ? 4 : .9;
      this.cards[key] = pool;
      pool.mesh.name = "array-" + key;
      this.pools.push(pool);
      const mat = pool.mesh.material;
      mat.forceSinglePass = true;
      if (key === "core" || key === "shock" || key === "wave") {
        mat.fragmentShader = mat.fragmentShader.replace("c.rgb * vTint", "vec3(max(c.r,c.g)) * vTint");
      } else if (fracture) {
        // sword-command-v3.ts fracture: reveal radius and heat ride in the tint (seam).
        mat.fragmentShader = `
          uniform sampler2D uMap;
          varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
          void main() {
            float front = 1. - smoothstep(vTint.x, vTint.x + .09, distance(vUv, vec2(.5)));
            // Filter the hairlines out of the painted mask before raising
            // the stone lip. Keep the full footprint of the centre fracture.
            float mass = texture2D(uMap, vUv, 1.2).r;
            float line = texture2D(uMap, vUv, -.55).r;
            float lip = texture2D(uMap, vUv + vec2(.0035, -.004), -.55).r;
            float cut = smoothstep(.135, .5, mix(line, mass, .36));
            float rim = smoothstep(.13, .52, lip) * (1. - cut);
            // The coarse sample keeps only substantial breaks. The original
            // paint supplies chips, the shaded wall and the light-facing edge.
            float body = smoothstep(.065, .22, mass);
            vec3 rgb = mix(vec3(.25,.27,.30), vec3(.092,.108,.13), smoothstep(.32,.95,line))
              + vec3(.39,.41,.44) * rim + vec3(.75,.77,.8) * smoothstep(.5,.98,line) * vTint.y;
            gl_FragColor = vec4(min(rgb, vec3(.9)), max(cut * body, rim * smoothstep(.04,.21,mass + .18 * lip)) * vAlpha * front);
          }`;
      } else if (!dark) {
        mat.fragmentShader = mat.fragmentShader.replace("c.rgb * vTint", "vec3(max(c.r, max(c.g, c.b))) * vTint");
      }
    }
    {
      const src = sword;
      const geo = src.geometry.center();
      const unit = 1 / geo.boundingBox!.getSize(this.p).y;
      geo.scale(.78 * unit, unit, .9 * unit);
      const m = src.material;
      m.emissive.setHex(0xfafcff);
      m.emissiveMap = m.map;
      m.color.setScalar(.69);
      m.metalness = .58;
      m.roughness = .32;
      m.transparent = true;
      m.depthWrite = true;
      geo.setAttribute("iEmission", this.emission);
      // Same ground clip as Sword Command. Keep the submerged point out of view.
      m.onBeforeCompile = shader => {
        shader.vertexShader = "attribute float iEmission; varying float emission; varying float worldY;\n" + shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\nemission = iEmission; worldY = (modelMatrix * instanceMatrix * vec4(transformed,1.)).y;");
        shader.fragmentShader = "varying float emission; varying float worldY;\n" + shader.fragmentShader.replace("void main() {",
          "void main() { if (worldY < .02) discard;")
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= emission;");
      };
      this.steel = new THREE.InstancedMesh(geo, m, blades);
      this.steel.renderOrder = 0;
      this.steel.name = "array-steel";
      this.ghosts = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }), blades * 2);
      this.ghosts.name = "array-qi";
      this.ghosts.renderOrder = 1;
      this.ghosts.setColorAt(0, this.shade);
      this.ghosts.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      for (const mesh of [this.ghosts, this.steel]) {
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(mesh);
      }
    }
    const wind = maps.get("../tex/trace_06.png")!;
    this.wind = new CutWind(this.group, wind);
    this.spans = links(wind);
    this.group.add(this.spans);
    this.rocks.prepare(this.group, rocks);
  }

  clear() {
    this.active = this.group.visible = false;
    this.clock = this.stakes = this.pulse = 0;
    for (const pulse of this.pulses) pulse.hit.length = 0;
    this.rubble.minClearance = Infinity;
    this.rocks.clear();
  }

  private local(p: THREE.Vector3) {
    return p.sub(this.group.position).applyQuaternion(this.inverse);
  }

  private syncCamera() {
    const cam = this.camera;
    this.local(cam.position.copy(this.host.camera.position));
    cam.quaternion.copy(this.inverse).multiply(this.host.camera.quaternion);
    cam.updateMatrixWorld();
  }

  private flash(at: THREE.Vector3, gain: number) {
    this.host.light(this.worldPoint.copy(at).applyQuaternion(this.group.quaternion).add(this.group.position), gain);
  }

  cast(e: Event) {
    this.clear();
    const a = e.array!, seed = this.castId = a.castId;
    this.castTick = a.castTick;
    this.seat = e.seat;
    this.fieldScale = (e.radiusM ?? 7) / 7;
    this.group.position.set(e.x, 0, e.z);
    const yaw = Math.atan2(e.x - e.toX, e.z - e.toZ);
    this.group.rotation.y = yaw;
    this.inverse.copy(this.group.quaternion).invert();
    this.syncCamera();
    this.local(this.centre.set(e.toX, 0, e.toZ));
    this.turn = a.stakes![0]!.angleDeg * Math.PI / 180 + yaw;
    for (const b of this.swords) {
      const stake = a.stakes![b.i]!;
      this.local(b.land.set(uToM(stake.x), 0, uToM(stake.z)));
      b.phase = hash(7 * seed + b.i * 17) * TAU;
      b.length = 4.14 + .21 * Math.cos(b.phase);
      b.down.subVectors(b.land, this.centre).multiplyScalar(.15 / 6).setY(-1).normalize();
    }
    // Match lateral order at both ends so the flight lanes stay legible.
    const ordered = this.swords.slice().sort((a, b) => a.land.x - b.land.x);
    for (let i = 0; i < blades; i++) {
      const b = ordered[i]!, lane = (i - 2.5) / 2.5;
      const x = lane * 2.09, z = Math.sqrt(2.18 ** 2 - x * x);
      b.anchor.set(this.from.x + x, 1.66 + .94 * (1 - lane * lane), this.from.z + z);
      // Keep the original whoosh anchors. Stage two banks beside the caster,
      // with space between the hilts for the upright, tapering shields.
      const side = Math.sign(lane), out = Math.abs(lane);
      b.hold.set(this.from.x + side * (.49 + 3.55 * out), 2.16 + .22 * out, this.from.z + 2.94 - 2.68 * out * out);
      b.aim.set(-side * (.41 + .27 * out), 0, -1).normalize();
      b.tip.copy(b.hold).addScaledVector(b.aim, 1.21);
      planFlight(b, this.X, this.Y);
      const next = this.swords[(b.i + 1) % blades]!.land;
      this.Y.subVectors(next, b.land).normalize();
      this.p.lerpVectors(b.land, next, .5).setY(.75);
      for (let j = 0; j < 2; j++) {
        this.X.crossVectors(this.Y, UP).multiplyScalar(j ? .66 : -.66).setY(.75).normalize();
        this.Z.crossVectors(this.X, this.Y);
        this.matrix.makeBasis(this.X, this.Y, this.Z).scale(this.scale.set(1.2, 6, 1)).setPosition(this.p);
        this.spans.setMatrixAt(2 * b.i + j, this.matrix);
      }
    }
    this.spans.instanceMatrix.needsUpdate = true;
    this.active = this.group.visible = true;
    this.update(0);
  }

  hit(e: Event) {
    const a = e.array!;
    if (a.kind === "pulse" && a.beast) this.pulses[(e.tick - a.castTick - 96) / 30]?.hit.push(a.beast);
  }

  private events(prev: number, t: number) {
    const h = this.host, g = this.centre, gain = this.reduced ? .6 : 1;
    if (prev < RELEASE && t >= RELEASE) {
      h.hand(this.seat, this.hand);
      this.local(this.hand);
      h.slam(this.seat, 0, 2.8);
      this.flash(this.hand, 4 * gain);
    }
    for (const b of this.swords) {
      if (prev < b.contact && t >= b.contact) {
        if (!this.stakes) h.slam(this.seat, 50, 2.8);
        this.stakes++;
        this.flash(this.p.copy(b.land).setY(1), 3.2 * gain);
      }
    }
    while (this.pulse < 9 && t >= this.pulses[this.pulse + 1]!.at) this.pulse++;
    if (prev < FALL && t >= FALL) {
      h.feet(this.seat, this.temp);
      this.rocks.reset(g, this.local(this.temp), this.turn, this.rubble);
      h.slam(this.seat, 65, 14);
      this.flash(this.p.copy(g).setY(1.55), 18 * gain);
    }
  }

  private basis(p: THREE.Vector3, d: THREE.Vector3, len: number) {
    const cam = this.camera;
    this.Y.copy(d).negate();
    this.X.setFromMatrixColumn(cam.matrixWorld, 2);
    this.Z.crossVectors(this.X, this.Y);
    if (this.Z.lengthSq() < 1e-5) this.Z.setFromMatrixColumn(cam.matrixWorld, 0);
    this.Z.normalize();
    this.X.crossVectors(this.Y, this.Z).normalize();
    return this.matrix.makeBasis(this.X, this.Y, this.Z).scale(this.scale.setScalar(len)).setPosition(p);
  }

  private shieldCard(pool: CardPool, b: Blade, offset: number, size: number, alpha: number, turn: number) {
    if (alpha <= .002) return;
    this.planeQ.setFromUnitVectors(this.zAxis, b.aim).multiply(this.spinQ.setFromAxisAngle(this.zAxis, turn));
    pool.plane(this.temp.copy(b.hold).addScaledVector(b.aim, offset), this.planeQ, size, alpha);
  }

  private chargeLayers(b: Blade, t: number, s: number, gain: number) {
    const c = this.cards, x = ease(t / b.release), burst = ease(s / .2);
    const force = gain * ease(t / .22) * fade(s, .01, .19);
    const turn = b.phase + t * (1 + 4 * x) * (this.reduced ? .42 : 1);
    const size = 1.52 + .46 * x, hub = -.69;
    // Like Guard r13, each ring intersects the steel at a different depth.
    this.shieldCard(c.sigArcs, b, hub - .24, size * .95, (.08 + .26 * x) * force, -.4 * turn);
    this.shieldCard(c.sigArcs, b, hub, size + 1.85 * burst, (.22 + .64 * x) * force, .6 * turn);
    const middle = ease((x - .12) / .46) * force, end = ease((x - .38) / .4) * force;
    this.shieldCard(c.sigRunes, b, hub + .55, .79 * size, .82 * middle, -turn);
    this.shieldCard(c.shock, b, hub + .55, 1.05 * size, .44 * middle, -turn);
    this.shieldCard(c.sigCore, b, hub + 1.1, .66 * size, .9 * end, 1.4 * turn);
    this.shieldCard(c.shock, b, hub + 1.1, .76 * size, .56 * end, 1.4 * turn);
    this.shieldCard(c.shock, b, hub + .03, 1.44 * size + 3.2 * burst,
      gain * (s < 0 ? .1 + .23 * x : .55) * ease(t / .22) * fade(s, .02, .22), .3 * turn);
    const at = this.temp, side = this.X.crossVectors(b.aim, UP);
    const count = this.reduced ? 6 : 12;
    for (let j = 0; j < count; j++) {
      const a = 1.3 * turn + j * TAU / count, r = size * .43 + burst * (.76 + hash(j + b.i));
      at.copy(b.hold).addScaledVector(b.aim, hub).addScaledVector(side, r * Math.cos(a));
      at.y += r * Math.sin(a);
      c.spark.billboard(this.camera.quaternion, at, .14 + .1 * hash(j), (.23 + .63 * x) * force);
    }
    if (s >= 0) c.rays.billboard(this.camera.quaternion, at.copy(b.hold).addScaledVector(b.aim, hub),
      3.8, .42 * gain * fade(s, .01, .2), 0, b.phase);
  }

  private blade(b: Blade, t: number, beat: number, gain: number) {
    const c = this.cards, cam = this.camera, s = t - b.release, age = t - b.contact;
    const p = this.p, d = this.d, at = this.temp, fadeIn = ease(t / .3);
    const len = flight(b, s, p, d);
    const bury = .5 * ease(age / .095) + 1.2 * ease((t - FALL) / .18);
    p.y -= bury;
    this.steel.setMatrixAt(b.i, this.basis(p, d, len));
    // Stagger the return to full emission with the six separate contacts.
    const flying = ease(s / .065) * fade(age, -.045, .045);
    this.emission.setX(b.i, 1 - .87 * flying);
    this.wind.draw(b, t, cam, .38 * gain);
    const alpha = fadeIn * fade(t, 8, .87);
    const shiver = .5 + .5 * Math.cos(t * 9 + b.phase);
    const shine = alpha * (1 - .73 * flying) * (.6 + .4 * ease(s / .065));
    at.copy(p).addScaledVector(d, -.29 * len);
    c.glint.billboard(cam.quaternion, at, 1.23 + .44 * beat, shine * (.45 + .33 * shiver));
    c.spark.billboard(cam.quaternion, at, .65 + .4 * beat, shine * (.54 + .42 * shiver));
    if (s < .25) this.chargeLayers(b, t, s, gain);
    if (age < 0) {
      const u = (t * 1.46 + b.phase) % 1;
      c.glint.billboard(cam.quaternion, at.copy(p).addScaledVector(d, (u - .35) * len), 1.6, shine * Math.sin(u * Math.PI));
      c.spark.billboard(cam.quaternion, at.copy(p).addScaledVector(d, len * .49), .93, shine * (.64 + .28 * shiver));
      const a = alpha * fade(age, -.1, .09);
      c.smoke.ground(at.copy(p).setY(.043), 2.5, .46 * a, 0, b.phase, soil);
      c.glint.ground(at.setY(.055), 3.4, .25 * a * (1 - .58 * flying));
      for (let j = 0; j < (this.reduced ? 6 : 11); j++) {
        const v = (hash(j + b.phase) + t * 1.62) % 1;
        const r = s < 0 ? .24 + .86 * v : .22 + .43 * v;
        const l = flight(b, s - v * .25, at, this.axis);
        at.addScaledVector(this.axis, l * (.36 - .83 * v));
        at.x += r * Math.cos(j * 2.4 + b.phase);
        at.y += r * Math.sin(j * 2.4 + b.phase);
        c.spark.billboard(cam.quaternion, at, .18 + .24 * hash(j), Math.sin(v * Math.PI) * a * (1 - .45 * flying));
      }
      for (let j = 0; j < 2 && s > 0; j++) {
        const l = flight(b, s - .034 * (j + 1), at, this.axis);
        const strength = (j ? .054 : .1) * gain * ease(s / .06) * fade(age, -.21, .18);
        this.ghosts.setColorAt(this.ghosts.count, this.shade.setScalar(strength));
        this.ghosts.setMatrixAt(this.ghosts.count++, this.basis(at, this.axis, l * (1.04 + .05 * j)));
      }
      return;
    }
    const g = b.land, cool = fade(t, 8.32, .68);
    if (age < .57) {
      // Two ticks between contacts. Hand the HDR accent to the next point.
      c.core.billboard(cam.quaternion, at.copy(g).setY(.49), 3.9 + 1.7 * ease(age / .23),
        gain * (.51 * fade(age, .004, .028) + .15 * fade(age, .035, .21)), 0, 0, hot);
      c.shock.ground(at.setY(.08), (2.7 + .55 * ease(age / .3)) * 1536 / 471,
        .5 * gain * fade(age, .02, .34), 0, b.phase);
      for (let j = 0; j < 12; j++) {
        const u = clamp(age / (.32 + hash(j) * .25)), a = b.phase + 2.4 * j;
        at.set(g.x + 2.3 * u * Math.cos(a), .16 + 6 * u * (1-u), g.z + 2.3 * u * Math.sin(a));
        c.spark.billboard(cam.quaternion, at, .6, gain * fade(u, .32, .68));
      }
    }
    // The reflection climbs the blade as the field contracts.
    if (beat > 0) {
      at.copy(p).addScaledVector(d, (.34 - .7 * (1 - beat)) * len);
      c.glint.billboard(cam.quaternion, at, 1.75, .65 * gain * beat);
    }
    const glow = (.46 + .24 * beat) * fade(t, FALL, .32);
    c.glint.billboard(cam.quaternion, at.copy(g).setY(.38), 2.8 + .5 * beat, glow);
    c.spark.billboard(cam.quaternion, at, 1.05 + .59 * beat, glow);
    c.scar.ground(at.setY(.043), 4.9, .8 * cool, 0, b.phase, soil);
    this.fracture(c.branch, g, 8.4, -b.phase, age, .86 * cool);
    if (t >= 8) for (let j = 0; j < (this.reduced ? 15 : 26); j++) {
      const v = hash(b.phase + j), u = clamp((t - 8 - v * .36) / .64);
      at.copy(p).addScaledVector(d, -v * len * .5);
      at.x += (.14 + .65 * u) * Math.cos(j * 2.4);
      at.z += (.18 + .56 * u) * Math.sin(j * 2.4);
      at.y += 3.3 * u * (.5 + hash(j));
      c.spark.billboard(cam.quaternion, at, .24 + .69 * hash(j * 23), Math.sin(Math.PI * u));
    }
  }

  private fracture(pool: CardPool, at: THREE.Vector3, size: number, turn: number, age: number, alpha: number) {
    this.seam[0] = .55 * ease(age / .34);
    this.seam[1] = fade(age, .16, 1.84);
    pool.ground(this.temp.copy(at).setY(.19), size, alpha, 0, turn, this.seam);
  }

  // Use the opposite long branches of F to meet both endpoints. Offset
  // their centres slightly so the two banks do not repeat as a rosette.
  private split(a: THREE.Vector3, b: THREE.Vector3, age: number, cool: number, phase: number) {
    const angle = Math.atan2(a.z - b.z, b.x - a.x) - .19;
    this.planeQ.setFromAxisAngle(UP, angle).multiply(this.floorQ);
    this.temp.lerpVectors(a, b, .48 + .045 * Math.sin(phase)).setY(.195);
    this.seam[0] = .55 * ease(age / .28);
    this.seam[1] = fade(age, .25, 1.75);
    this.cards.branch.plane(this.temp, this.planeQ, 11.2, cool, 0, this.seam, .72 + .12 * Math.cos(phase));
  }

  private formation(t: number, beat: number, gain: number) {
    const c = this.cards, g = this.centre, p = this.p, age = t - OPEN;
    const pulse = this.pulses[this.pulse]!;
    const since = t - pulse.at, fadeOut = fade(t, FALL, .88);
    const a = (.4 + .35 * fade(age, .06, .43)) * fadeOut;
    // A cool, translucent bed below the painted glyphs. Lift the core
    // briefly on each beat, leaving the perimeter and the creatures clear.
    const bed = (.38 + .12 * beat) * fadeOut * gain;
    c.bed.ground(p.copy(g).setY(.195), 16.5 * this.fieldScale, bed, 0, this.turn + .13 * age, frost);
    c.glint.ground(p.setY(.2), 11.4 * this.fieldScale, (.26 + .32 * beat) * fadeOut * gain);
    c.glint.billboard(this.camera.quaternion, p.setY(.48), 2.4 + 2 * beat, .52 * beat * gain);
    c.spark.billboard(this.camera.quaternion, p, 1.36, .63 * beat * gain, 0, 0, hot);
    const spin = this.turn + age * (this.reduced ? .11 : .3);
    c.sigCore.ground(p.copy(g).setY(.203), 12.4 * this.fieldScale, Math.min(.75, a * 1.16), 0, -.48 * spin);
    c.sigRunes.ground(p.setY(.21), 15.3 * this.fieldScale, a, 0, spin);
    c.sigArcs.ground(p.setY(.215), 15.98 * this.fieldScale, a, 0, -spin);
    const m = this.spans.material.uniforms;
    m.age!.value = age * (this.reduced ? .45 : 1);
    m.gain!.value = (.55 + .31 * beat * gain) * fade(t, FALL, .38);
    if (since < .5) {
      c.wave.ground(p.setY(.22), (4.9 + 2.1 * ease(since / .37)) * this.fieldScale * 1536 / 364,
        .35 * gain * fade(since, .025, .46), 0, spin);
      for (const ref of pulse.hit) {
        if (!this.host.locate?.(ref, p)) continue;
        this.local(p).y += .27 + since;
        c.glint.billboard(this.camera.quaternion, p, 1.42, .65 * gain * fade(since, .035, .22));
        c.spark.billboard(this.camera.quaternion, p, .74, .86 * gain * fade(since, .03, .24));
      }
    }
    for (let j = 0; j < (this.reduced ? 32 : 56); j++) {
      const u = (hash(j) + age * .84) % 1, angle = spin + j * 2.4;
      const r = 4.9 + hash(j + 12) * 2.14;
      p.set(g.x + r * Math.cos(angle), .27 + 1.86 * u, g.z + r * Math.sin(angle));
      c.spark.billboard(this.camera.quaternion, p, .24 + .58 * hash(j + 41), Math.sin(u * Math.PI) * fadeOut);
    }
  }

  private collapse(age: number, gain: number) {
    const g = this.centre, p = this.p, cam = this.camera, c = this.cards;
    const cool = fade(age, 1.94, .66);
    this.rocks.update(age, cool, this.reduced, c.smoke, cam);
    c.scar.ground(p.copy(g).setY(.06), 13, cool, 0, this.turn, soil);
    this.fracture(c.fault, g, 24, this.turn, age, cool * .89);
    for (const b of this.swords) {
      // A already breaks out from the hub. Use F only between neighbours.
      const v = b.land, next = this.swords[(b.i + 1) % blades]!.land;
      this.split(v, next, age, cool * .86, b.phase);
    }
    if (age < 1.1) {
      c.core.billboard(cam.quaternion, p.copy(g).setY(1.13), (this.reduced ? 7 : 9) + 3 * ease(age / .35),
        gain * (.51 * fade(age, .03, .06) + .25 * fade(age, .1, .34)), 0, 0, hot);
      c.shock.ground(p.setY(.24), (8.6 + 1.25 * ease(age / .46)) * 1536 / 471,
        .74 * gain * fade(age, .09, .52), 0, this.turn);
      c.wave.ground(p.setY(.22), (6 + 4 * ease(age / .63)) * 1536 / 364,
        .34 * gain * ease(age / .1) * fade(age, .19, .88));
      for (let j = 0; j < 4; j++) {
        const a = this.turn + j * TAU / 4;
        p.set(g.x + 2.7 * Math.cos(a), 1.3 + 2.5 * Math.sin(a), g.z);
        c.rays.billboard(cam.quaternion, p, 11, .75 * gain * fade(age, .11, .41), 0, a - .78);
      }
      for (let j = 0; j < (this.reduced ? 54 : 90); j++) {
        const v = hash(j + 16), u = age / (.47 + .61 * v);
        if (u >= 1) continue;
        const a = this.turn + j * 2.4, r = (3 + hash(j) * 8) * (1 - (1 - u) ** 3);
        p.set(g.x + r * Math.cos(a), .25 + u * (1-u) * (5 + 12 * v), g.z + r * Math.sin(a));
        c.spark.billboard(cam.quaternion, p, .45 + .84 * v, fade(u, .36, .64));
      }
    }
    // r8's two dust fronts, rolled out radially above the ground.
    for (let j = 0; j < (this.reduced ? 26 : 44); j++) {
      const v = hash(this.turn + j), u = clamp((age - .05 - .08 * v) / (1.37 + .84 * v));
      if (!u || u >= 1) continue;
      const a = j * 2.4 + this.turn, r = .8 + ((j % 2 ? 5.4 : 2) + 3 * v) * (1 - (1 - clamp(u * 1.9)) ** 3);
      p.set(g.x + Math.cos(a) * r, .26 + (1.54 + v) * Math.sin(Math.PI * u), g.z + Math.sin(a) * r);
      this.planeQ.copy(cam.quaternion).multiply(this.spinQ.setFromAxisAngle(this.zAxis, a + Math.cos(a) * u * 1.7));
      c.smoke.plane(p, this.planeQ, 4.6 + 3.7 * v + u * 2, .62 * gain * ease(u / .1) * fade(u, .23, .77), 0, ash);
    }
  }

  update(dt: number) {
    if (!this.active) return;
    const prev = this.clock, next = prev + dt, tick = Math.round(next * 60) / 60;
    const t = this.clock = Math.abs(next - tick) < 1e-9 ? tick : next;
    this.syncCamera();
    this.events(prev, t);
    // Keep the measurements after the last frame until reset/recast.
    if (t >= END) { this.active = this.group.visible = false; return; }
    const c = this.cards, gain = this.reduced ? .6 : 1;
    const beat = t < OPEN ? 0 : fade(t - this.pulses[this.pulse]!.at, .025, .28);
    for (const pool of this.pools) pool.begin();
    if (t < 1.4) {
      const rel = t - RELEASE;
      c.wave.ground(this.p.copy(this.from).setY(.07), 6.4 + 2 * ease(t), .33 * ease(t / .3) * fade(rel, 0, .25), 0, t, ash);
      if (rel >= 0) {
        c.wave.ground(this.p, 5 + 10 * ease(rel / .56), .53 * gain * fade(rel, .08, .48), 0, this.turn, ash);
        c.glint.billboard(this.camera.quaternion, this.hand, 4.2, .88 * gain * fade(rel, .04, .19));
      }
    }
    this.steel.material.opacity = ease(t / .28) * fade(t, 8, .85);
    this.steel.material.emissiveIntensity = .27 + gain * (.19 * ease(t / RELEASE) + .32 * beat);
    this.ghosts.count = 0;
    this.wind.begin(t);
    for (const b of this.swords) this.blade(b, t, beat, gain);
    this.wind.end();
    this.emission.needsUpdate = true;
    this.steel.instanceMatrix.needsUpdate = true;
    this.ghosts.visible = this.ghosts.count > 0;
    if (this.ghosts.visible) this.ghosts.instanceMatrix.needsUpdate = this.ghosts.instanceColor!.needsUpdate = true;
    this.spans.visible = t >= OPEN && t < FALL + .38;
    if (t >= OPEN && t < FALL + .88) this.formation(t, beat, gain);
    if (t >= FALL) this.collapse(t - FALL, gain);
    for (const pool of this.pools) pool.end();
  }
}

// Load each GLB once. The two casts have independent instanced attributes and
// materials (emissive intensity changes per cast), sharing all texture objects.
export class SwordArrayV3 {
  readonly ready: Promise<void>;
  private readonly casts: CastView[] = [];
  private readonly textures = new Set<THREE.Texture>();
  private disposed = false;

  constructor(host: Host) {
    const loader = gameImages;
    const gltf = gameModels;
    const maps = new Map<string, THREE.Texture>();
    const paths = new Set<string>(Object.values(parts).map(p => p[0]));
    paths.add("../tex/trace_06.png");
    const images = [...paths].map(async path => {
      const map = await loader.loadAsync(base + path);
      if (this.disposed) { map.dispose(); return; }
      if (path === "../tex/trace_06.png") { map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4; }
      else map.colorSpace = THREE.SRGBColorSpace;
      maps.set(path, map);
      this.textures.add(map);
    });
    const shapes = ["metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1", ...models.map(name => "../models/stress-props/" + name)];
    const meshes = shapes.map(async path => {
      const { scene } = await gltf.loadAsync(base + path + ".glb");
      if (this.disposed) { disposeTree([scene]); return null; }
      scene.updateMatrixWorld(true);
      const mesh = scene.getObjectByProperty("isMesh", true) as Model;
      for (const value of Object.values(mesh.material)) if (value instanceof THREE.Texture) this.textures.add(value);
      return mesh;
    });
    this.ready = Promise.all([Promise.all(meshes), Promise.all(images)]).then(async ([sources]) => {
      if (this.disposed || !sources.every((src): src is Model => src !== null)) return;
      for (let i = 0; i < ARRAY_CASTS; i++) {
        await backstage.turn(true);
        if (this.disposed) return;
        const [sword, ...rocks] = sources.map(src => {
          const copy = new THREE.Mesh(src.geometry.clone(), src.material.clone());
          copy.matrixWorld.copy(src.matrixWorld);
          return copy;
        });
        const cast = new CastView(host, maps, sword!, rocks);
        this.casts.push(cast);
        await host.warm?.(cast.group, i ? [] : [...this.textures]);
        if (this.disposed) return;
      }
    }).finally(() => { if (this.disposed) this.release(); });
  }

  onEvent(e: Event) {
    if (!e.array || !this.casts.length) return;
    if (e.stage === "zone-open" && e.array.stakes?.length === blades) {
      const cast = this.casts.find(c => !c.active) ?? this.casts.reduce((a, b) => a.castTick <= b.castTick ? a : b);
      cast.cast(e);
    } else if (e.stage === "zone-hit") this.casts.find(c => c.active && c.castId === e.array!.castId)?.hit(e);
  }

  update(tick: number) {
    for (const cast of this.casts) if (cast.active) cast.update(Math.max(0, (tick - cast.castTick) / 60 - cast.clock));
  }
  clear() { for (const cast of this.casts) cast.clear(); }

  private release() {
    for (const cast of this.casts) {
      cast.group.removeFromParent();
      cast.group.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        if (o instanceof THREE.InstancedMesh) o.dispose();
        o.geometry.dispose();
        o.material.dispose();
      });
    }
    this.casts.length = 0;
    for (const map of this.textures) map.dispose();
    this.textures.clear();
  }
  dispose() { this.disposed = true; this.release(); }
}
