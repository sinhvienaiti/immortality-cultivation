// Source: games/.wt-ic-lab-all/src/lab/sword-guard-claude.ts @deb5902 (r16, adapted to sim events and the play camera).
/**
 * Sword Ward r16 (owner 13/12/2026, in game 20/12/2026): three upright swords orbit the hero; about every 5 s one
 * gathers force for 2 s, shoots straight in 0.2 s and stabs the foes with a big blast; launched swords never come back.
 * The sim (sword-aegis.ts) picks every land point and every victim; this view draws the lab's picture on the sim's
 * clock and never looks for foes. Changes from the lab: StarInst → CardPool, no sound (src/audio/sword-guard-r16.ts),
 * no foe reactions (actors.ts), no hero clip calls, a cancel fade for swords a recast or a fall drops.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { SimEvent } from "../../content/types";
import { CardPool } from "./crescent-w1-cards";
import type { CrescentW1Host } from "./crescent-barrage-w1";

type Host = Omit<CrescentW1Host, "time">;
type Event = Extract<SimEvent, { type: "skill-fx" }>;
type Model = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
const base = "/assets/immortality-cultivation/fx/sword-guard-r16/vfx/";
/** Survival's 8 s cooldown, cards and upgrades can overlap three 17.2 s casts. */
export const GUARD_CASTS = 3;

const TAU = Math.PI * 2, BLADE = 2.3, RADIUS = 2, YC = 1.45, OMEGA = 1.1, LEAN_OUT = 7 * Math.PI / 180;
const ARRIVE = .62, C0 = 1, CADENCE = 5;
const DETACH = .45, SPIN = 1.3, AIM = .25, CHARGE = DETACH + SPIN + AIM, SPIN_Y = 4.6;
const FLIGHT = .2, BURY = .3;
const SIDE = [-1, 1, 0] as const;
const DIVE_LEN = [3.6, 3.6, 4.4];
const RING = [8.5, 8.5, 11] as const, AMP = [.85, .92, 1.15] as const;
const chargeAt = (k: number) => C0 + k * CADENCE;
const releaseAt = (k: number) => chargeAt(k) + CHARGE;
const contactAt = (k: number) => releaseAt(k) + FLIGHT;
export const GUARD_DISSOLVE = contactAt(2) + 2.8, GUARD_END = contactAt(2) + 4;
const DISSOLVE = GUARD_DISSOLVE, END = GUARD_END;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const smoother = (v: number) => { const x = clamp(v); return x * x * x * (x * (x * 6 - 15) + 10); };
const easeOutBack = (v: number) => { const x = clamp(v) - 1, c = 1.9; return 1 + (c + 1) * x * x * x + c * x * x; };
const fade = (v: number, t: number, d: number) => 1 - ease((v - t) / d);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const hash = (i: number) => { const n = Math.sin(i * 51.37 + 1.7) * 43758.5453; return n - Math.floor(n); };
const pearl = [.92, .9, .86] as const, hot = [3.8, 3.74, 3.6] as const, white = [.9, .89, .87] as const;
const dustGrey = [.5, .5, .51] as const, ink = [.07, .063, .05] as const;
const soil = [.16, .15, .14] as const, ash = [.42, .42, .43] as const;
const silver = "flying-sword-v3/recolor/", rings = "flying-sword-v3/rings-v1/";
const parts = {
  sigCore: ["sigils/sword/sword-core.v1-try2.png", 3, 1],
  sigRunes: ["sigils/sword/sword-blades.v1-try2.png", 3, 1],
  sigArcs: ["sigils/sword/sword-arcs.v1-try2.png", 5, 1],
  core: ["metal-components/core-burst.v1-try2.alpha.png", 7, 13],
  spark: ["../tex/star_06.png", 360, 14],
  glint: [silver + "glint-white.png", 48, 10],
  rays: [silver + "rays-white.png", 8, 11],
  shock: [rings + "shockring-a.v1.png", 8, 6],
  wave: [rings + "dustring-a.v1.png", 8, 5],
  fault: [silver + "crack-a.v1-white.png", 6, 3],
  branch: [silver + "crack-f.v1-white.png", 4, 3],
  scar: ["../tex/scorch_02.png", 4, 1],
  smoke: ["../tex/smoke_01.png", 110, 2],
  light: ["../tex/star_05.png", 8, 3],
} as const;
type Part = keyof typeof parts;
type Impact = { land: THREE.Vector3; time: number; hitCount: number; side: number };
const TRACE = "../tex/trace_06.png", MINERAL = "../third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg";
const SWORD = "metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1";
const models = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"];

/** Source: games/.wt-ic-lab-all/src/lab/flying-sword-v3.ts buryBelowGround: the steel under the ground is not drawn. */
function buryBelowGround(m: THREE.Material): void {
  m.onBeforeCompile = sh => {
    sh.vertexShader = "varying float vBuryY;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nvBuryY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;\n#else\nvBuryY = (modelMatrix * vec4(transformed, 1.0)).y;\n#endif");
    sh.fragmentShader = "varying float vBuryY;\n" + sh.fragmentShader.replace("void main() {", "void main() {\n  if (vBuryY < 0.02) discard;");
  };
}

// Orbit wind (owner's pick r3): thin broken ribbons on wide arcs behind each orbiting blade.
const SEG = 24, PER = 7;
class OrbitWind {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly pos: THREE.BufferAttribute;
  private readonly fx: THREE.BufferAttribute;
  constructor(parent: THREE.Object3D, map: THREE.Texture) {
    const strips = 3 * PER, verts = strips * (SEG + 1) * 2;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.fx = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(verts * 2), index: number[] = [];
    for (let s = 0; s < strips; s++) for (let k = 0; k <= SEG; k++) {
      const v = (s * (SEG + 1) + k) * 2;
      uv.set([k / SEG, 0, k / SEG, 1], v * 2);
      if (k < SEG) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    g.setAttribute("position", this.pos);
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("fx", this.fx);
    g.setIndex(index);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 fx; varying vec2 vUv; varying vec3 vFx;
        void main(){ vUv = uv; vFx = fx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vFx;
        void main(){
          float stroke = .55 + .45 * texture2D(map, vec2(vUv.x * .62 + vFx.y, vUv.y)).r;
          float gaps = smoothstep(.05, .3, sin(vUv.x * 3.1 + vFx.z) * .5 + .5);
          float edge = smoothstep(0., .5, vUv.y) * smoothstep(1., .5, vUv.y);
          float a = min(stroke * gaps * edge * vFx.x * 1.2, .8);
          gl_FragColor = vec4(vec3(.95,.94,.91) * a, a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.name = "aegis-orbit-wind";
    this.mesh.renderOrder = 9;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  update(origin: THREE.Vector3, angles: readonly number[], radius: readonly number[], blade: readonly number[], time: number, alpha: number, yBase = .8, ySpan = 1.4, spread = 1) {
    this.mesh.visible = alpha > 0;
    if (!this.mesh.visible) return;
    let v = 0;
    for (let b = 0; b < 3; b++) for (let s = 0; s < PER; s++) {
      const h = hash(b * 17 + s * 5), out = (-.35 + s * .38 + .25 * h) * spread;
      const r = radius[b]! + out, lag = .1 + .3 * h, span = 1.1 + 1.2 * hash(s * 3 + b);
      const width = .05 + .07 * hash(s + 9 * b), y0 = yBase + ySpan * hash(b + s * 11);
      const a = alpha * blade[b]! * (1.15 - .1 * s) * (.8 + .2 * Math.sin(time * 2.1 + s + b));
      for (let k = 0; k <= SEG; k++) {
        const u = k / SEG, ang = angles[b]! - lag - span * (1 - u);
        const rr = r + .18 * Math.sin(u * 3 + s);
        const x = origin.x + rr * Math.cos(ang), z = origin.z + rr * Math.sin(ang);
        const y = y0 + .12 * Math.sin(u * 4 + b), tilt = .25;
        const ox = Math.cos(ang) * width, oz = Math.sin(ang) * width;
        this.pos.setXYZ(v, x - ox, y - tilt * width, z - oz);
        this.pos.setXYZ(v + 1, x + ox, y + tilt * width, z + oz);
        const taper = a > 0 ? ease(u / .55) * fade(u, .9, .1) : 0;
        for (const w of [v, v + 1]) this.fx.setXYZ(w, a * taper, -time * .35 + h, h * 30 + time * 1.3);
        v += 2;
      }
    }
    this.pos.needsUpdate = this.fx.needsUpdate = true;
  }
}

// Launch wind (sword-command-v3.ts CutWind): two widths of the painted trace following the
// exact flight, sampled parametrically; never bridges the hidden gap.
const STEPS = 14;
class LaunchWind {
  private readonly position: THREE.BufferAttribute;
  private readonly opacity: THREE.BufferAttribute;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly side = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private used = 0;
  constructor(parent: THREE.Group, map: THREE.Texture) {
    const n = 3 * 2 * (STEPS + 1) * 2;
    const geo = new THREE.BufferGeometry(), indices: number[] = [];
    this.position = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.opacity = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    const uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
    for (let k = 0; k < n; k += 2) {
      const j = k / 2 % (STEPS + 1);
      uv.setXY(k, 0, j / STEPS);
      uv.setXY(k + 1, 1, j / STEPS);
      if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    geo.setAttribute("position", this.position);
    geo.setAttribute("opacity", this.opacity);
    geo.setAttribute("uv", uv);
    geo.setIndex(indices);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.AdditiveBlending, uniforms: { ink: { value: map } },
      vertexShader: `attribute float opacity; varying vec3 sampleAt;
        void main() { sampleAt = vec3(uv, opacity); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D ink; varying vec3 sampleAt;
        void main() {
          float v = .47 + .44 * sampleAt.y;
          float soft = texture2D(ink, vec2(.5 + (sampleAt.x-.5)*.38, v)).a;
          float edge = texture2D(ink, vec2(.5 + (sampleAt.x-.43)*.88, v)).a;
          gl_FragColor = vec4(.89,.88,.86,min(.8,(.55*soft+1.32*edge)*sampleAt.z));
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = "aegis-launch-wind";
    this.mesh.renderOrder = 8;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  begin() { this.used = 0; (this.opacity.array as Float32Array).fill(0); }
  /** pose(seconds) fills p (centre) and d (tip direction) and returns the blade length. */
  draw(slot: number, t: number, start: number, stop: number, falling: boolean, phase: number, gain: number,
    camera: THREE.Camera, pose: (s: number, p: THREE.Vector3, d: THREE.Vector3) => number, p: THREE.Vector3, d: THREE.Vector3) {
    if (t < start || t > stop + .12) return;
    const span = falling ? .073 : .098;
    for (let pass = 0; pass < 2; pass++) {
      let k = (slot * 2 + pass) * (STEPS + 1) * 2;
      for (let j = 0; j <= STEPS; j++) {
        const u = j / STEPS, lag = .005 + span * (pass * 1.06 + u);
        const s = Math.min(t - lag, stop), age = s - start;
        const len = pose(s, p, d);
        p.addScaledVector(d, -.4 * len);
        const side = this.side.crossVectors(d, this.eye.subVectors(camera.position, p)).normalize();
        const drift = (.14 + .22 * u) * Math.sin(phase + age * 9 + pass * 2.4);
        const width = (.67 - .23 * u) * (pass ? .83 : 1) * Math.min(1, Math.max(.4, len / 6));
        const strength = falling ? .7 * fade(t, stop, .12) : .9;
        const a = age < 0 ? 0 : gain * (pass ? .41 : .8) * ease(age / .14) * ease(u * 5) * fade(u, .45, .55)
          * strength * (.76 + .24 * Math.cos(age * 21 + phase));
        for (let e = -1; e <= 1; e += 2) {
          const w = drift + width * e;
          this.position.setXYZ(k, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
          this.opacity.setX(k++, a);
        }
      }
    }
    this.used++;
  }
  end() {
    this.mesh.visible = this.used > 0;
    if (this.used) this.position.needsUpdate = this.opacity.needsUpdate = true;
  }
}

// Real stones (cloudpiercer-v3.ts CleaveRocks): three sets thrown radially, one per blast.
const PER_SET = 36, GRAVITY = 18;
const UP = THREE.Object3D.DEFAULT_UP;
class RadialRocks {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly stones = Array.from({ length: 3 * PER_SET }, () => ({
    model: 0, x: 0, z: 0, vx: 0, vz: 0, vy: 0, spin: 0, yaw: 0, delay: 0,
    size: new THREE.Vector3(), axis: new THREE.Vector3(), tint: new THREE.Color(), rest: 0,
  }));
  readonly live = [false, false, false];
  private readonly point = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly color = new THREE.Color();

  prepare(parent: THREE.Group, sources: Model[], mineral: THREE.Texture) {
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
      material.onBeforeCompile = shader => {
        shader.uniforms.mineral = { value: mineral };
        shader.vertexShader = "varying vec3 rockP, rockN;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
          #include <begin_vertex>
          rockP = position * .74 + instanceColor;
          rockN = normal;
        `);
        shader.fragmentShader = "uniform sampler2D mineral; varying vec3 rockP, rockN;\n" +
          shader.fragmentShader.replace("#include <map_fragment>", `
            #include <map_fragment>
            vec3 weights = rockN * rockN;
            vec3 detail = vec3(texture2D(mineral, rockP.zy).g, texture2D(mineral, rockP.xz).g, texture2D(mineral, rockP.xy).g);
            float grain = dot(detail, weights) / max(.001, dot(weights,vec3(1.)));
            float baseTone = dot(diffuseColor.rgb, vec3(.3,.59,.11));
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(baseTone),.94) * clamp(grain * 6.2 - .09, .37, 1.52);
          `);
      };
      const mesh = new THREE.InstancedMesh(geo, material, PER_SET);
      mesh.name = "aegis-" + name;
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

  /** One set at g; stones heading toward the hero are slowed so they rest ≥ 2.5 m from it. */
  reset(set: number, g: THREE.Vector3, hero: THREE.Vector3, seed: number, amp: number, rubble: { minClearance: number }) {
    this.live[set] = true;
    for (let j = 0; j < PER_SET; j++) {
      const r = this.stones[set * PER_SET + j]!, h = seed * 101 + j * 19;
      const big = j % 11 === 0, size = big ? .68 + .48 * hash(h) : .21 + .5 * hash(h) ** 2;
      const a = j * 2.4 + hash(h + 1) * .8;
      r.model = (j + set) % 3;
      r.x = g.x + Math.cos(a) * .5;
      r.z = g.z + Math.sin(a) * .5;
      r.delay = .016 + hash(h + 3) * .05;
      r.yaw = hash(h + 4) * TAU;
      r.size.set(.74 + .54 * hash(h + 6), .58 + .43 * hash(h + 7), .63 + .67 * hash(h + 8)).multiplyScalar(size);
      const warm = hash(h + 9);
      r.tint.setRGB(.98 + .1 * warm, .97 + .06 * warm, 1 - .04 * warm).multiplyScalar(.35 + .43 * hash(h + 10));
      r.vy = 4.3 + 7.8 * hash(h + 11);
      let speed = (2.4 + 5 * hash(h + 12)) * amp;
      const reach = RadialRocks.reach(r.vy), dx = Math.cos(a), dz = Math.sin(a);
      for (let n = 0; n < 12; n++) {
        const d = Math.hypot(r.x + dx * speed * reach - hero.x, r.z + dz * speed * reach - hero.z);
        if (d >= 2.5) { rubble.minClearance = Math.min(rubble.minClearance, d); break; }
        speed *= .8;
      }
      r.vx = dx * speed;
      r.vz = dz * speed;
      r.spin = 5 + 9 * hash(h + 14);
      r.axis.set(r.vz, hash(h + 15) - .5, -r.vx).normalize();
      r.rest = 0;
    }
  }

  clear() { this.live.fill(false); for (const mesh of this.meshes) { mesh.count = 0; mesh.visible = false; } }

  update(ages: readonly number[], cools: readonly number[], reduced: boolean, smoke: CardPool, camera: THREE.Camera) {
    for (const mesh of this.meshes) mesh.count = 0;
    const p = this.point, q = this.q;
    for (let s = 0; s < 3; s++) {
      if (!this.live[s]) continue;
      const cool = cools[s]!;
      for (let j = 0; j < PER_SET; j++) {
        const r = this.stones[s * PER_SET + j]!, age = ages[s]! - r.delay;
        if (age <= 0 || (reduced && j >= 20)) continue;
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
        this.color.copy(r.tint).multiplyScalar(1 + .78 * fade(ages[s]!, .08, .38));
        mesh.setColorAt(mesh.count, this.color);
        mesh.setMatrixAt(mesh.count++, this.matrix);
      }
    }
    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}

export interface GuardAssets { maps: Map<string, THREE.Texture>; sword: Model; rocks: Model[] }
export const GUARD_ART = { parts: Object.values(parts).map(p => p[0]), trace: TRACE, mineral: MINERAL } as const;

/** One cast of the lab's SwordGuardClaude, driven by the sim's aegis events. */
export class GuardCastView {
  readonly group = new THREE.Group();
  readonly origin = new THREE.Vector3();
  readonly rubble = { minClearance: Infinity };
  readonly impacts: Impact[] = Array.from({ length: 3 }, () => ({ land: new THREE.Vector3(), time: 0, hitCount: 0, side: 0 }));
  readonly state = ["orbit", "orbit", "orbit"];
  private readonly cards = {} as Record<Part, CardPool>;
  private readonly pools: CardPool[] = [];
  private readonly blades: Model[] = [];
  private readonly rocks = new RadialRocks();
  private readonly orbitWind: OrbitWind;
  private readonly launchWind: LaunchWind;
  private readonly vortex: OrbitWind;
  // Orbit: one shared spin ψ and common phase φ; per-sword slot offsets.
  private psi = 0;
  private phi = 0;
  private phiFrom = 0;
  private phiTo = 0;
  private phiT0 = 0;
  private phiT1 = 0;
  private start = 0;
  private readonly off = [0, TAU / 3, 2 * TAU / 3];
  private readonly offFrom = [0, 0, 0];
  private readonly offTo = [0, 0, 0];
  private offT0 = -1;
  private readonly launchOf = [-1, -1, -1];
  private readonly swordOf = [-1, -1, -1];
  private next = 0;
  private lastRelease = -10;
  private readonly leaver = new THREE.Vector3();
  // Per launch.
  private readonly thetaC = [0, 0, 0];
  private readonly dirT = Array.from({ length: 3 }, () => new THREE.Vector3(0, 0, -1));
  private readonly target = Array.from({ length: 3 }, () => new THREE.Vector3());
  private readonly crouch = Array.from({ length: 3 }, () => new THREE.Vector3());
  private readonly down = Array.from({ length: 3 }, () => new THREE.Vector3(0, -1, 0));
  private readonly holdDir = Array.from({ length: 3 }, () => new THREE.Vector3(0, 1, 0));
  private readonly spinAt = Array.from({ length: 3 }, () => new THREE.Vector3());
  private readonly vortexAngles = [0, 0, 0];
  private readonly vortexCentre = new THREE.Vector3();
  private readonly vortexRadii = [1, 1, 1];
  private readonly zAxis = new THREE.Vector3(0, 0, 1);
  private readonly ghosts: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly spinQ = new THREE.Quaternion();
  private readonly planeQ = new THREE.Quaternion();
  private readonly gm = new THREE.Matrix4();
  private readonly midP = new THREE.Vector3();
  private readonly dirN = new THREE.Vector3();
  private readonly path = Array.from({ length: 3 }, () => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const);
  private readonly seam = [0, 0, 0];
  private readonly angles = [0, 0, 0];
  private readonly radii = [RADIUS, RADIUS, RADIUS];
  private readonly windAlpha = [1, 1, 1];
  private readonly windAngles = [0, 0, 0];
  private readonly windRadii = [RADIUS, RADIUS, RADIUS];
  private readonly windOn = [1, 1, 1];
  private readonly ages = [0, 0, 0];
  private readonly cools = [1, 1, 1];
  /** Sim strike radius over the lab ring (radiusM / RING[k]): card area, grade and slot upgrades grow the drawn blast with the damage area. */
  readonly scale = [1, 1, 1];
  private readonly p = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly X = new THREE.Vector3();
  private readonly Y = new THREE.Vector3();
  private readonly Z = new THREE.Vector3();
  private readonly S = new THREE.Vector3();
  private readonly w1 = new THREE.Vector3();
  private readonly w2 = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly rotY = new THREE.Matrix4();
  private readonly centre = Array.from({ length: 3 }, () => new THREE.Vector3());
  private readonly tipDir = Array.from({ length: 3 }, () => new THREE.Vector3(0, 1, 0));
  private seed = 0;
  private seat = 0;
  private follow = false;
  /** Swords from this launch index on never fire (recast, fall, match end); they fade from cancelAt. */
  private limit = 3;
  private cancelAt = Infinity;
  castId = -1;
  castTick = -1;
  active = false;
  clock = 0;
  launches = 0;

  constructor(private readonly host: Host, assets: GuardAssets, index: number) {
    this.group.name = "sword-guard-r16-" + index;
    this.group.visible = false;
    host.layer.add(this.group);
    const { maps } = assets;
    for (const key of Object.keys(parts) as Part[]) {
      const [path, cap, order] = parts[key];
      const fracture = key === "fault" || key === "branch";
      const dark = fracture || key === "scar" || key === "smoke";
      const pool = new CardPool(this.group, "aegis-" + key, cap, dark ? "normal" : "add", maps.get(path)!, pearl, order);
      pool.mesh.name = "aegis-" + key;
      pool.mesh.material.uniforms.uMax!.value = key === "core" || key === "spark" ? 4 : .9;
      this.cards[key] = pool;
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
            float line = texture2D(uMap, vUv).r;
            float lip = texture2D(uMap, vUv + vec2(.0026, -.0035)).r;
            float cut = smoothstep(.015, .29, line);
            float rim = smoothstep(.03, .33, lip) * (1. - cut);
            vec3 rgb = vec3(.012,.01,.008) + vec3(.36,.33,.29) * rim
              + vec3(.89,.86,.8) * smoothstep(.52, 1., line) * vTint.y;
            gl_FragColor = vec4(min(rgb, vec3(.9)), max(cut, rim) * vAlpha * front);
          }`;
      } else if (!dark) {
        mat.fragmentShader = mat.fragmentShader.replace("c.rgb * vTint", "vec3(max(c.r, max(c.g, c.b))) * vTint");
      }
    }
    {
      const src = assets.sword;
      const geo = src.geometry;
      geo.center();
      geo.computeBoundingBox();
      const length = geo.boundingBox!.getSize(this.p).y;
      // Tip at local -Y, unit scale = BLADE metres.
      geo.scale(BLADE * .74 / length, BLADE / length, BLADE / length);
      geo.computeVertexNormals();
      for (let i = 0; i < 3; i++) {
        // One clone per blade so only the leaving sword brightens; one shared program.
        const mat = src.material.clone();
        mat.emissive.setHex(0xfffbf4);
        mat.emissiveMap = mat.map;
        mat.emissiveIntensity = .3;
        mat.color.setScalar(.8);
        mat.metalness = .7;
        mat.roughness = .3;
        mat.transparent = true;
        buryBelowGround(mat);
        mat.customProgramCacheKey = () => "aegis-blade-bury";
        const blade = new THREE.Mesh(geo, mat);
        blade.name = "aegis-blade";
        blade.matrixAutoUpdate = false;
        // Drawn before the cards so they depth-test against the steel: rings behind it hide, rings in front cross it.
        blade.renderOrder = 0;
        blade.frustumCulled = false;
        this.group.add(blade);
        this.blades.push(blade);
      }
      // Sword qi at the launch: two additive afterimages of the blade that trail the shot.
      for (let j = 0; j < 2; j++) {
        const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xf4f2ee, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        ghost.name = "aegis-qi";
        ghost.matrixAutoUpdate = false;
        ghost.renderOrder = 1;
        ghost.frustumCulled = false;
        ghost.visible = false;
        this.group.add(ghost);
        this.ghosts.push(ghost);
      }
    }
    const trace = maps.get(TRACE)!;
    this.orbitWind = new OrbitWind(this.group, trace);
    this.launchWind = new LaunchWind(this.group, trace);
    this.vortex = new OrbitWind(this.group, trace);
    this.rocks.prepare(this.group, assets.rocks, maps.get(MINERAL)!);
  }

  get orbiting() { return 3 - this.launches; }
  private get reduced() { return this.host.reduced(); }

  clear() {
    this.active = this.group.visible = false;
    this.clock = this.psi = this.phi = 0;
    this.rocks.clear();
    for (const pool of this.pools) pool.clear();
  }

  /** aegis-open: the lab's cast(); the sim's first land point stands in for planBearing(0). */
  cast(e: Event) {
    const a = e.aegis!;
    this.clear();
    this.launches = 0;
    this.rubble.minClearance = Infinity;
    this.group.visible = this.active = true;
    this.castId = a.castId;
    this.castTick = a.castTick;
    this.seat = e.seat;
    this.follow = a.follow === true;
    this.limit = 3;
    this.cancelAt = Infinity;
    this.seed = a.castId;
    this.origin.set(e.x, 0, e.z);
    if (this.follow) this.feet();
    this.target[0]!.set(e.toX, 0, e.toZ);
    this.launchOf.fill(-1);
    this.swordOf.fill(-1);
    for (let i = 0; i < 3; i++) { this.off[i] = i * TAU / 3; this.state[i] = "emerge"; this.impacts[i]!.hitCount = 0; this.scale[i] = 1; }
    this.offT0 = -1;
    this.phiFrom = this.phiTo = 0;
    this.phiT0 = this.phiT1 = 0;
    this.next = 0;
    this.lastRelease = -10;
    // Sword 0 reaches the first launch bearing at C0 (the spin ramp integrates to 0.31 s in the emerge).
    const plan = this.bearing(0) + .25 * (hash(this.seed) - .5);
    this.start = plan - .3 - OMEGA * (.31 + C0 - ARRIVE);
    this.draw(0);
  }

  /** The sim's choices for sword k: plan, charge, aim and strike points; a cancel drops the swords not yet shot. */
  onEvent(e: Event) {
    const a = e.aegis!;
    if (e.stage === "aegis-cancel") {
      if (a.k < this.limit) { this.limit = a.k; this.cancelAt = Math.min(this.cancelAt, this.clock); }
      return;
    }
    if (a.k < 0 || a.k > 2) return;
    if (e.stage === "aegis-plan" || e.stage === "aegis-charge" || e.stage === "aegis-aim" || e.stage === "aegis-strike") {
      this.target[a.k]!.set(e.toX, 0, e.toZ);
      if (e.stage === "aegis-strike") {
        this.impacts[a.k]!.hitCount = a.hits ?? 0;
        if (e.radiusM !== undefined && e.radiusM > 0) this.scale[a.k] = e.radiusM / RING[a.k]!;
      }
    }
  }

  private feet() {
    this.host.feet(this.seat, this.origin);
    this.origin.y = 0;
  }

  /** The bearing of sword k's land point plus the lab's side offset. */
  private bearing(k: number) {
    const o = this.origin, out = this.target[k]!;
    return Math.atan2(out.z - o.z, out.x - o.x) + SIDE[k]! * .35;
  }

  /** At P_k: choose the sword due next and ease the common phase so it reaches the launch bearing at C. */
  private plan(k: number, now: number) {
    const bearing = this.bearing(k), c = chargeAt(k);
    let pick = -1, delta = 0, best = Infinity;
    for (let j = 0; j < 3; j++) {
      if (this.launchOf[j]! >= 0) continue;
      const offT = this.offT0 >= 0 ? this.offTo[j]! : this.off[j]!;
      const theta = this.start + this.psi + OMEGA * (c - now) + offT + this.phi + .3;
      const d = wrap(bearing - theta);
      if (Math.abs(d) < best) { best = Math.abs(d); pick = j; delta = d; }
    }
    if (pick < 0) return;
    this.next = pick;
    this.phiFrom = this.phi;
    this.phiTo = this.phi + Math.max(-1.2, Math.min(1.6, delta));
    this.phiT0 = now;
    this.phiT1 = c - .2;
  }

  /** At R + 0.15: re-rank the remaining swords evenly round the hero, keeping their circular mean. */
  private respace(now: number) {
    const left: number[] = [];
    for (let j = 0; j < 3; j++) if (this.launchOf[j]! < 0) left.push(j);
    const n = left.length;
    if (!n) return;
    const norm = (v: number) => ((v % TAU) + TAU) % TAU;
    left.sort((a, b) => norm(this.off[a]!) - norm(this.off[b]!));
    let sx = 0, sy = 0;
    left.forEach((j, r) => { const v = this.off[j]! - r * TAU / n; sx += Math.cos(v); sy += Math.sin(v); });
    const base = Math.atan2(sy, sx);
    left.forEach((j, r) => {
      this.offFrom[j] = this.off[j]!;
      this.offTo[j] = this.off[j]! + wrap(base + r * TAU / n - this.off[j]!);
    });
    this.offT0 = now;
  }

  /** `t`: seconds since the cast on the sim's clock; the lab's update(dt) with dt = t − clock. */
  update(t: number) {
    if (!this.active) return;
    const prev = this.clock, dt = Math.max(0, t - prev);
    this.clock = t;
    if (t >= END) { this.clear(); return; }
    if (this.follow) this.feet();
    const h = this.host;
    // Shared spin: ramps in the emerge, holds its breath (0.6×) while a sword charges.
    let spin = ease(t / ARRIVE);
    for (let k = 0; k < this.limit; k++) {
      const c = chargeAt(k), r = releaseAt(k);
      if (t >= c && t < r + .6) spin *= 1 - .4 * ease((t - c) / .55) * (t < r ? 1 : 1 - ease((t - r) / .6));
    }
    this.psi += OMEGA * spin * dt;
    if (this.phiT1 > this.phiT0) this.phi = this.phiFrom + (this.phiTo - this.phiFrom) * smoother((t - this.phiT0) / (this.phiT1 - this.phiT0));
    if (this.offT0 >= 0) {
      const u = smoother((t - this.offT0) / 1.1);
      for (let j = 0; j < 3; j++) if (this.launchOf[j]! < 0) this.off[j] = this.offFrom[j]! + (this.offTo[j]! - this.offFrom[j]!) * u;
    }
    if (prev < ARRIVE && t >= ARRIVE) {
      h.light(this.p.copy(this.origin).setY(.8), 2);
      h.slam(this.seat, 0, .9);
    }
    for (let k = 0; k < 3; k++) {
      const c = chargeAt(k), r = releaseAt(k), im = contactAt(k);
      const cross = (at: number) => prev < at && t >= at;
      if (k >= this.limit) break;
      if (k > 0 && cross(releaseAt(k - 1) + .6)) this.plan(k, t);
      if (cross(c)) {
        const i = this.next;
        this.launchOf[i] = k;
        this.swordOf[k] = i;
        this.dirT[k]!.set(this.target[k]!.x - this.origin.x, 0, this.target[k]!.z - this.origin.z).normalize();
        this.thetaC[k] = this.start + this.psi + this.off[i]! + this.phi;
        // Gather beside the hero, not straight ahead: the blade then lies across the screen on a diagonal, so the
        // 55° camera reads the rings round it in depth instead of as a flat ellipse (owner 13/12: "rất 2d").
        const side = SIDE[k] || -1, d = this.dirT[k]!;
        this.spinAt[k]!.set(this.origin.x + d.x * .6 - d.z * side * 3.4, SPIN_Y, this.origin.z + d.z * .6 + d.x * side * 3.4);
      }
      if (cross(r)) {
        this.launches = k + 1;
        this.lastRelease = r;
        this.leaver.copy(this.crouch[k]!);
        this.buildPath(k);
        h.slam(this.seat, 0, .9);
        h.light(this.crouch[k]!, 3);
      }
      if (cross(r + .15)) this.respace(t);
      if (cross(r - AIM - .05)) {
        // The sim re-aimed (aegis-aim): only the drawn heading follows here.
        const g = this.target[k]!;
        this.dirT[k]!.set(g.x - this.origin.x, 0, g.z - this.origin.z).normalize();
      }
      if (cross(im)) this.strike(k);
    }
    this.draw(t);
  }

  private strike(k: number) {
    const h = this.host, g = this.target[k]!;
    const hit = this.impacts[k]!;
    hit.land.copy(g);
    hit.time = contactAt(k);
    hit.side = SIDE[k]!;
    this.rocks.reset(k, g, this.origin, this.seed * 13 + k, AMP[k]! * this.scale[k]!, this.rubble);
    // Lab quake(finale): 60 / 65 ms stop, 10 / 14 px shake.
    h.slam(this.seat, k === 2 ? 65 : 60, k === 2 ? 14 : 10);
    h.light(this.p.copy(g).setY(1.6), this.reduced ? 7 : k === 2 ? 17 : 12);
  }

  /** Orbit pose of sword i (no launch). */
  private orbitPose(i: number, t: number, p: THREE.Vector3, d: THREE.Vector3) {
    const o = this.origin;
    const theta = this.start + this.psi + this.off[i]! + this.phi;
    const bob = .1 * Math.sin(1.9 * t + i * 2.1);
    const e = t / ARRIVE;
    let r = RADIUS + .3 * Math.sin(Math.PI * clamp((t - this.lastRelease) / .5));
    let y = YC + bob;
    if (e < 1.4) {
      // Tip first out of the formation, settling with a small overshoot.
      y = THREE.MathUtils.lerp(-1.3, YC, easeOutBack(e)) + bob * ease(e);
      r = THREE.MathUtils.lerp(1.2, r, ease(e));
    }
    this.angles[i] = theta;
    this.radii[i] = r;
    p.set(o.x + r * Math.cos(theta), y, o.z + r * Math.sin(theta));
    d.set(Math.cos(theta) * Math.sin(LEAN_OUT), Math.cos(LEAN_OUT), Math.sin(theta) * Math.sin(LEAN_OUT));
    // Lean 6° away from a sword that just left.
    const away = Math.sin(Math.PI * clamp((t - this.lastRelease) / .5));
    if (away > 0) {
      this.w1.set(p.x - this.leaver.x, 0, p.z - this.leaver.z).normalize();
      d.addScaledVector(this.w1, Math.tan(6 * Math.PI / 180) * away).normalize();
    }
  }

  /** Charge of launch k at τ = t − C (owner 13/12, r10): the sword leaves the ring for a point above and
   * ahead of the hero, turns its tip onto the foes while force gathers on the blade; it trembles, draws back, and the tip flashes. */
  private chargePose(k: number, tau: number, p: THREE.Vector3, d: THREE.Vector3) {
    const o = this.origin, sp = this.spinAt[k]!, g = this.target[k]!;
    const v = clamp(tau / DETACH), e = smoother(v);
    const theta = this.thetaC[k]! + OMEGA * DETACH * (v - v * v / 2);
    const a = smoother((tau - DETACH - SPIN) / AIM);
    // Owner r14: one straight line from the gathering point into the ground at the foes, no end curve.
    const aim = this.w1.set(g.x - sp.x, -sp.y, g.z - sp.z).normalize();
    const shake = .035 * ease((tau - CHARGE + .55) / .3) * (1 - a);
    p.set(THREE.MathUtils.lerp(o.x + RADIUS * Math.cos(theta), sp.x, e) + shake * Math.sin(tau * 71),
      THREE.MathUtils.lerp(YC, sp.y, e) + .15 * Math.sin(Math.PI * v) + shake * Math.sin(tau * 89 + 1),
      THREE.MathUtils.lerp(o.z + RADIUS * Math.sin(theta), sp.z, e)).addScaledVector(aim, -.55 * Math.sin(Math.PI * .5 * a));
    // Upright in the ring → tip onto the foes during the detach, then it stays aimed.
    d.set(Math.cos(theta) * Math.sin(LEAN_OUT), Math.cos(LEAN_OUT), Math.sin(theta) * Math.sin(LEAN_OUT)).lerp(aim, smoother((tau - .05) / (DETACH + .15))).normalize();
    this.holdDir[k]!.copy(d);
    // A gentle roll only, so the flat of the blade keeps reading from the play camera.
    return .22 * Math.sin(tau * 2.6);
  }

  /** At release: a straight shot from the drawn-back tip to the land point. */
  private buildPath(k: number) {
    // Owner r14 ("phi thẳng đâm theo hướng phi xuống mặt đất"): a single straight line along the aimed blade.
    const b0 = this.path[k]![0], g = this.target[k]!;
    b0.copy(this.crouch[k]!).addScaledVector(this.holdDir[k]!, BLADE * .5);
    this.down[k]!.subVectors(g, b0).normalize();
  }

  /** Flight pose: seconds since release → centre and tip direction; returns the blade length. */
  private flightPose(k: number, s: number, p: THREE.Vector3, d: THREE.Vector3) {
    const x = clamp(s / FLIGHT), u = .45 * x + .55 * x * x;
    d.copy(this.down[k]!);
    const len = BLADE + (DIVE_LEN[k]! - BLADE) * ease(x);
    p.copy(this.path[k]![0]).lerp(this.target[k]!, u).addScaledVector(d, -.5 * len);
    return len;
  }

  private placeGhost(j: number, p: THREE.Vector3, d: THREE.Vector3, len: number, alpha: number) {
    const cam = this.host.camera, ghost = this.ghosts[j]!;
    this.Y.copy(d).negate();
    this.X.setFromMatrixColumn(cam.matrixWorld, 2);
    this.Z.crossVectors(this.X, this.Y).normalize();
    this.X.crossVectors(this.Y, this.Z).normalize();
    this.gm.makeBasis(this.X, this.Y, this.Z).scale(this.S.setScalar(len / BLADE * (1.04 + .05 * j))).setPosition(p);
    ghost.matrix.copy(this.gm);
    ghost.matrixWorldNeedsUpdate = true;
    ghost.visible = alpha > .01;
    ghost.material.opacity = alpha;
  }

  private place(i: number, p: THREE.Vector3, d: THREE.Vector3, len: number, yaw: number, alpha: number, emissive: number) {
    const cam = this.host.camera, blade = this.blades[i]!;
    this.Y.copy(d).negate();
    this.X.setFromMatrixColumn(cam.matrixWorld, 2);
    this.Z.crossVectors(this.X, this.Y);
    if (this.Z.lengthSq() < 1e-4) this.Z.setFromMatrixColumn(cam.matrixWorld, 0);
    this.Z.normalize();
    this.X.crossVectors(this.Y, this.Z).normalize();
    this.m.makeBasis(this.X, this.Y, this.Z);
    if (yaw) this.m.multiply(this.rotY.makeRotationY(yaw));
    this.m.scale(this.S.setScalar(len / BLADE)).setPosition(p);
    blade.matrix.copy(this.m);
    blade.matrixWorldNeedsUpdate = true;
    blade.visible = alpha > 0;
    blade.material.opacity = alpha;
    blade.material.emissiveIntensity = emissive;
    this.centre[i]!.copy(p);
    this.tipDir[i]!.copy(d);
  }

  /** A sword the sim dropped before it left: the lab's dissolve (glint, 0.8 s fade) from the cancel. */
  private dropped(i: number, t: number) {
    const k = this.launchOf[i]!;
    return (k < 0 || k >= this.limit) && t >= this.cancelAt && (k < 0 || t < releaseAt(k) || k >= this.limit);
  }

  private draw(t: number) {
    const cam = this.host.camera, camQ = cam.quaternion, c = this.cards, o = this.origin, p = this.p, q = this.a;
    for (const pool of this.pools) pool.begin();
    this.launchWind.begin();
    for (const ghost of this.ghosts) ghost.visible = false;
    const live = ease(t / .25) * fade(t, DISSOLVE, .8);
    const gone = this.limit < 3 ? fade(t, this.cancelAt, .8) : 1;
    const orbitEnd = fade(t, releaseAt(2), 1) * gone;
    // Faint sword formation, dimmer as swords leave, a small pulse at each release.
    const pulse = .12 * Math.max(0, 1 - Math.abs(t - this.lastRelease - .2) / .2);
    const ring = (.2 * (.55 + .45 * this.orbiting / 3) + pulse) * ease(t / .4) * orbitEnd * (this.reduced ? .7 : 1);
    if (ring > 0) {
      p.copy(o).setY(.035);
      c.sigCore.ground(p, 3.1, ring * .9, 0, t * .25);
      c.sigRunes.ground(p.setY(.04), 4.6, ring * .7, 0, -t * .18);
      c.sigArcs.ground(p.setY(.045), 5.6, ring * .8, 0, t * .1);
    }
    let charging = false;
    for (let k = 0; k < this.limit; k++) if (t >= chargeAt(k) && t < releaseAt(k)) charging = true;
    for (let i = 0; i < 3; i++) {
      const k = this.launchOf[i]!, d = this.b;
      if (this.dropped(i, t)) {
        // Dropped before its shot: it stays where it was and fades with a glint.
        const u = (t - this.cancelAt) / .8;
        if (u >= 1) { this.blades[i]!.visible = false; this.windAlpha[i] = 0; continue; }
        if (k < 0) this.orbitPose(i, t, p, d); else this.chargePose(k, t - chargeAt(k), p, d);
        this.place(i, p, d, BLADE, 0, live * (1 - ease(u)), .3);
        q.copy(p).addScaledVector(d, BLADE * .5);
        c.glint.billboard(camQ, q, 1.2, .6 * Math.sin(Math.PI * clamp(u)));
        continue;
      }
      if (k < 0 || t < chargeAt(k)) {
        this.orbitPose(i, t, p, d);
        this.place(i, p, d, BLADE, .28 * Math.sin(.9 * t + i * 1.7), live, charging ? .22 : .3);
        this.state[i] = t < ARRIVE ? "emerge" : "orbit";
        this.windAlpha[i] = 1;
        this.presence(i, t, live);
        if (t < ARRIVE + .1) for (let j = 0; j < 6; j++) {
          q.copy(p).addScaledVector(d, (j / 5 - .5) * BLADE);
          if (q.y > .05) c.spark.billboard(camQ, q, .25 - j * .03, .6 * fade(t, ARRIVE - .15, .25) * (1 - j / 6));
        }
        continue;
      }
      const tau = t - chargeAt(k), s = t - releaseAt(k);
      this.windAlpha[i] = fade(tau, 0, .4);
      if (s < 0) {
        const ang = this.chargePose(k, tau, p, d);
        this.crouch[k]!.copy(p);
        const gain = ease((tau - DETACH) / SPIN);
        this.place(i, p, d, BLADE, ang, live, .3 + .6 * gain);
        this.state[i] = tau < DETACH ? "detach" : tau < DETACH + SPIN ? "spin" : "aim";
        this.chargeLayers(k, i, tau, p, d, ang);
        continue;
      }
      const im = t - contactAt(k);
      if (im < 0) {
        const len = this.flightPose(k, s, p, d);
        // Bank into the curve: a partial roll about the blade shows its thickness, never a flat slap.
        const roll = .22 * Math.sin(CHARGE * 2.6);
        this.state[i] = "fly";
        this.place(i, p, d, len, roll, live, .62);
        this.flightLayers(k, i, t, s, p, d, len, live);
        continue;
      }
      // Planted until the shared dissolve.
      const len = DIVE_LEN[k]!;
      p.copy(this.target[k]!).addScaledVector(this.down[k]!, -.5 * len);
      p.addScaledVector(this.down[k]!, BURY * len * ease(im / .08));
      this.place(i, p, this.down[k]!, len, 0, live, .3 + .24 * Math.max(0, 1 - Math.abs(im) / .28));
      this.state[i] = t < DISSOLVE + .8 ? "planted" : "gone";
      q.copy(p).addScaledVector(this.down[k]!, -.5 * len);
      c.glint.billboard(camQ, q, .6, live * (.3 + .2 * Math.sin(t * 3 + i)));
      if (t > DISSOLVE) c.glint.billboard(camQ, q, 1.2, .6 * Math.sin(Math.PI * clamp((t - DISSOLVE) / .8)));
    }
    // The swirl belongs to the ring, not to one sword (owner 13/12: a launch must not cut a gap in it):
    // three evenly spaced groups spin with the ring and stay whole until the last sword leaves.
    const ringAngle = this.start + this.psi + this.phi;
    for (let b = 0; b < 3; b++) { this.windAngles[b] = ringAngle + b * TAU / 3; this.windRadii[b] = RADIUS + .3 * Math.sin(Math.PI * clamp((t - this.lastRelease) / .5)); }
    this.orbitWind.update(o, this.windAngles, this.windRadii, this.windOn, t, live * orbitEnd * ease((t - .3) / .4) * (this.reduced ? .6 : 1));
    this.vortex.update(this.vortexCentre, this.vortexAngles, this.vortexRadii, this.windOn, t, 0);
    // Lock pulse when the swords settle.
    const lk = t - ARRIVE;
    if (lk > 0 && lk < .5) c.wave.ground(p.copy(o).setY(.06), 3 + 5 * ease(lk / .45), .38 * fade(lk, .12, .35), 0, 0, dustGrey);
    for (let k = 0; k < 3; k++) {
      const age = t - contactAt(k);
      this.ages[k] = age;
      this.cools[k] = fade(age, 2.4, 1.6) * fade(t, END - .5, .5);
      if (age >= 0 && k < this.limit) this.impact(k, age);
    }
    this.rocks.update(this.ages, this.cools, this.reduced, c.smoke, cam);
    this.launchWind.end();
    for (const pool of this.pools) pool.end();
  }

  /** Pale presence of an orbiting sword: tip glint and wake motes. */
  private presence(i: number, t: number, live: number) {
    const camQ = this.host.camera.quaternion, c = this.cards, p = this.p;
    p.copy(this.centre[i]!).addScaledVector(this.tipDir[i]!, BLADE * .5);
    c.glint.billboard(camQ, p, .45, live * .55);
    if (this.reduced) return;
    const ang = this.angles[i]!, r = this.radii[i]!;
    for (let j = 0; j < 5; j++) {
      const u = (t * 1.7 + j * .2 + i * .33) % 1;
      const ma = ang - .15 - u * .9, mr = r + .25 * (hash(j + i * 7) - .5);
      p.set(this.origin.x + mr * Math.cos(ma), .9 + 1.4 * hash(j * 3 + i) + u * .4, this.origin.z + mr * Math.sin(ma));
      c.spark.billboard(camQ, p, .12 + .1 * hash(j), live * .55 * Math.sin(u * Math.PI));
    }
  }

  /** Draw a sigil card on the plane facing d, turned by `turn` about d. */
  private shieldCard(pool: CardPool, at: THREE.Vector3, d: THREE.Vector3, size: number, alpha: number, turn: number, tint?: readonly number[]) {
    if (alpha <= .005) return;
    this.planeQ.setFromUnitVectors(this.zAxis, d).multiply(this.spinQ.setFromAxisAngle(this.zAxis, turn));
    pool.plane(at, this.planeQ, size, alpha, 0, tint);
  }

  /** Owner 13/12 (r11, r12): an energy shield barrel round the hilt, perpendicular to the blade, that grows
   * denser as the sword gathers qi; layers counter-rotate and motes run its rim so the force moves. */
  private chargeLayers(k: number, _i: number, tau: number, centre: THREE.Vector3, d: THREE.Vector3, _ang: number) {
    const camQ = this.host.camera.quaternion, c = this.cards, p = this.p, sp = this.spinAt[k]!;
    const x = ease((tau - DETACH * .6) / (SPIN + AIM * .6)), fadeOut = fade(tau, CHARGE - .02, .06), reach = this.reduced ? .7 : 1;
    const tip = this.w2.copy(centre).addScaledVector(d, BLADE * .5);
    const hub = this.a.copy(centre).addScaledVector(d, -BLADE * .22);
    const speed = 1 + 5 * x, turn = tau * speed;
    // Five upright rings a little apart along the blade give the barrel real thickness from the 55° camera.
    const r = 2.3 + .7 * x, dn = this.dirN.set(d.x, 0, d.z).normalize();
    const at = (k2: number) => this.midP.copy(hub).addScaledVector(dn, k2);
    this.shieldCard(c.sigArcs, at(-.3), dn, r * 1.2, (.06 + .25 * x) * fadeOut * reach, -turn * .4);
    this.shieldCard(c.sigArcs, at(0), dn, r * 1.25, (.14 + .55 * x) * fadeOut * reach, turn * .6);
    this.shieldCard(c.shock, at(.05), dn, r * 1.45 + .15 * Math.sin(tau * 11), (.12 + .3 * x) * (.75 + .25 * Math.sin(tau * 9)) * fadeOut, turn * .3);
    this.shieldCard(c.sigRunes, at(.45), dn, r * .85, ease((x - .2) / .4) * .7 * fadeOut * reach, -turn);
    this.shieldCard(c.sigCore, at(.9), dn, r * .55, ease((x - .45) / .4) * .8 * fadeOut * reach, turn * 1.4);
    // Motes ride the rim and stream inward along the shield.
    const sx = this.X.crossVectors(d, Math.abs(d.y) > .9 ? this.zAxis : UP).normalize();
    const sy = this.Z.crossVectors(d, sx).normalize();
    for (let j = 0; j < (this.reduced ? 10 : 18); j++) {
      const a = turn * 1.3 + j * TAU / 18, rr = r * .55 * (.92 + .08 * Math.sin(j * 3.1 + tau * 7));
      p.copy(hub).addScaledVector(sx, Math.cos(a) * rr).addScaledVector(sy, Math.sin(a) * rr);
      c.spark.billboard(camQ, p, .12 + .08 * hash(j), (.25 + .65 * x) * fadeOut);
    }
    for (let j = 0; j < (this.reduced ? 6 : 12); j++) {
      const u = (hash(j + 5 * k) + tau * (.9 + .8 * x)) % 1, a = j * 2.4 - turn * .5, rr = r * .9 * (1 - u);
      p.copy(hub).addScaledVector(sx, Math.cos(a) * rr).addScaledVector(sy, Math.sin(a) * rr);
      c.spark.billboard(camQ, p, .1 + .1 * hash(j + 2), x * Math.sin(u * Math.PI) * .8 * fadeOut);
    }
    // The blade glows with the gathered force; the tip holds a small glint.
    c.glint.billboard(camQ, tip, .45 + .6 * x, .5 + .3 * x);
    if (x > 0) c.wave.ground(p.set(sp.x, .06, sp.z), 3.4 + .5 * Math.sin(tau * 6), .16 * x, 0, -turn * .1, dustGrey);
    const kiran = tau - (CHARGE - .05);
    if (kiran > -.03) {
      c.spark.billboard(camQ, tip, 1.36, .9 * fade(kiran, 0, .12), 0, 0, hot);
      c.glint.billboard(camQ, tip, 1.6, .9 * fade(kiran, 0, .15));
    }
  }

  private flightLayers(k: number, i: number, t: number, s: number, centre: THREE.Vector3, d: THREE.Vector3, len: number, alpha: number) {
    const cam = this.host.camera, camQ = cam.quaternion, c = this.cards, p = this.p, q = this.a, P0 = this.crouch[k]!, g = this.target[k]!;
    const ph = hash(this.seed + k * 7) * TAU, R = releaseAt(k), I = contactAt(k), left = I - t;
    const pose = (sec: number, pp: THREE.Vector3, dd: THREE.Vector3) => this.flightPose(k, sec - R, pp, dd);
    // Release flash at the cocked point (pale; nothing hot) and a grey downwash under it.
    if (s < .3) {
      const flash = (1 - ease((s / .3 - .1) / .75)) * (this.reduced ? .6 : 1);
      c.glint.billboard(camQ, P0, 3.2, .7 * flash);
      c.rays.billboard(camQ, P0, 5, .5 * flash, 0, ph);
    }
    if (s < .5) c.wave.ground(q.copy(P0).setY(.06), 2.5 + 4.5 * ease(s / .45), .38 * fade(s, .1, .4), 0, ph, dustGrey);
    // The shield bursts outward as the blade breaks through it.
    if (s < .3) {
      const hub = q.copy(P0).addScaledVector(this.holdDir[k]!, -BLADE * .22), burst = ease(s / .22);
      const dn = this.dirN.set(this.holdDir[k]!.x, 0, this.holdDir[k]!.z).normalize();
      this.shieldCard(c.sigArcs, hub, dn, 3.75 + 3 * burst, .67 * fade(s, .02, .2), s * 8);
      this.shieldCard(c.shock, hub, dn, 4.3 + 6 * burst, .5 * fade(s, .03, .22), 0);
    }
    // Sword qi: two afterimages trail the shot for its first part.
    if (s < FLIGHT) for (let j = 0; j < 2; j++) {
      const lag = .035 * (j + 1);
      if (s - lag < 0) continue;
      const L = this.flightPose(k, s - lag, p, this.w1);
      this.placeGhost(j, p, this.w1, L, (j ? .2 : .34) * fade(s, .12, .18) * alpha);
    }
    // Narrow pommel tail and a tip glint; the steel itself stays clear.
    p.copy(centre).addScaledVector(d, -len * .5 - 1.6);
    c.spark.plane(p, camQ, 1, .7 * alpha * ease(s / .05), 0, pearl, 6);
    c.glint.billboard(camQ, q.copy(centre).addScaledVector(d, len * .5), 1.2, .7 * alpha);
    // Depth cues: a soft shadow and a faint light pool slide on the ground under the blade.
    const height = Math.max(0, centre.y);
    p.set(centre.x, .04, centre.z);
    c.smoke.ground(p, 1.4 + len * .3 + height * .15, .42 * alpha * fade(height, 3, 4), 0, ph, ink);
    c.light.ground(p.setY(.05), 2.4 + height * .3, .16 * alpha);
    // Wake motes peel off the edges along the arc.
    if (!this.reduced) for (let j = 0; j < 10; j++) {
      const lag = .02 + .045 * j;
      if (s - lag < 0) continue;
      this.flightPose(k, s - lag, p, this.w2);
      p.x += .25 * Math.sin(j * 2.4 + ph); p.y += .25 * Math.cos(j * 1.7 + ph);
      c.spark.billboard(camQ, p, .14 + .12 * hash(j + k), .6 * alpha * (1 - j / 10));
    }
    this.launchWind.draw(i, t, R, I, true, ph, this.reduced ? .55 : 1, cam, pose, this.w1, this.w2);
    if (left < .14) {
      const u = 1 - left / .14, gust = ease((.17 - left) / .07);
      p.copy(centre).addScaledVector(d, len * .5);
      c.spark.billboard(camQ, p, 1.36, alpha * .9 * u, 0, 0, hot);
      c.glint.billboard(camQ, p, 2.5, .63 * alpha * u);
      for (let j = 0; gust > 0 && j < (this.reduced ? 4 : 7); j++) {
        const kk = hash(j + 52), a = j * 2.4, r = (2 + kk) * (1 - .52 * u);
        p.set(g.x + Math.cos(a) * r, .4 + 2.6 * kk, g.z + Math.sin(a) * r);
        c.spark.plane(p, camQ, .44, .75 * gust, 0, pearl, 9 + 8 * kk);
      }
      c.light.ground(p.copy(g).setY(.06), 4.8, .36 * ease(u));
    }
  }

  private fracture(pool: CardPool, origin: THREE.Vector3, size: number, angle: number, age: number, alpha: number) {
    this.seam[0] = .55 * ease(age / .34);
    this.seam[1] = .016 + .98 * fade(age, .24, 1.84);
    pool.ground(this.p.copy(origin).setY(.19), size, alpha, 0, angle, this.seam);
  }

  private impact(k: number, age: number) {
    const camQ = this.host.camera.quaternion, c = this.cards, p = this.p, g = this.target[k]!;
    const s = this.scale[k]!, amp = AMP[k]! * s, ring = RING[k]! * s, gain = this.reduced ? .6 : 1, cool = this.cools[k]!;
    const turn = hash(this.seed + k * 7) * TAU, finale = k === 2;
    // A. Per-stake set (sword-command-v3 skyLayers impact).
    if (age < .76) {
      c.core.billboard(camQ, p.copy(g).setY(.52), (4.5 + 2 * ease(age / .23)) * amp, .51 * gain * fade(age, .025, .16), 0, 0, hot);
      c.shock.ground(p.copy(g).setY(.068), (ring * AMP[k]! + ease(age / .3)) * 1536 / 471, .32 * fade(age, .018, .16), 0, turn);
      c.wave.ground(p.setY(.064), (2.4 + 2.8 * ease(age / .53)) * s * 1536 / 364, .48 * gain * fade(age, .08, .68), 0, turn);
    }
    c.scar.ground(p.copy(g).setY(.036), 9 * amp, .91 * cool, 0, turn, ink);
    this.fracture(c.fault, g, (9.4 + 3 * AMP[k]!) * s, turn, age, .85 * cool);
    if (k > 0) {
      const prev = this.impacts[k - 1]!.land, dx = prev.x - g.x, dz = prev.z - g.z;
      this.fracture(c.branch, g, Math.hypot(dx, dz) * 3.15, Math.atan2(-dz, dx) - .19, age, cool);
    }
    // B. Strike set (sword-command-v3 impact()).
    if (age < 1.2) {
      c.shock.ground(p.copy(g).setY(.075), (ring + 1.35 * s * ease(age / .52)) * 1536 / 471, .5 * fade(age, .06, .3));
      c.core.billboard(camQ, p.copy(g).setY(1.15), (9 + ease(age / .38) * 3) * amp,
        gain * (.21 * fade(age, .08, .37) + .51 * fade(age, .025, .05)), 0, 0, hot);
      if (age > .033) {
        c.wave.ground(p.copy(g).setY(.06), (10.8 * amp + 2 * ease(age / .8)) * 1536 / 364, .16 * gain * ease((age - .033) / .07) * fade(age, .12, .5));
        for (let j = 0; j < (finale ? 4 : 2); j++) {
          const a = Math.PI * (finale ? .5 : 1) * j + turn;
          c.rays.billboard(camQ, p.set(g.x + 3 * Math.cos(a), 1.4 + 3 * Math.sin(a), g.z), 10, .74 * gain * fade(age, .13, .45), 0, a - .78);
        }
      }
      if (age > .08) c.shock.ground(p.copy(g).setY(.08), (6 + (finale ? 18 : 13) * ease((age - .08) / .65)) * s, .3 * fade(age, .21, .54), 0, turn);
      for (let j = 0; j < (this.reduced ? 32 : finale ? 90 : 54); j++) {
        const hv = hash(j + 16 + k), u = age / (.52 + .56 * hv);
        if (u >= 1) continue;
        const a = turn + j * 2.4, r = (3 + hash(j) * 8) * amp * (1 - (1 - u) ** 3);
        p.set(g.x + r * Math.cos(a), .25 + u * (1 - u) * (5 + 12 * hv), g.z + r * Math.sin(a));
        c.spark.billboard(camQ, p, .45 + .84 * hv, fade(u, .36, .64), 0, 0, white);
      }
    }
    if (age < 2) for (let j = 0; j < 14; j++) {
      const a = j * 2.4, r = (1.5 + 6 * hash(j)) * (.74 + .35 * ease(age)) * amp;
      p.set(g.x + r * Math.cos(a), .08, g.z + r * Math.sin(a));
      c.smoke.ground(p, 5.6 + 2 * age, .48 * gain * ease(age / .16) * fade(age, .48, 1.5), 0, a, ink);
    }
    if (finale) this.fracture(c.fault, g, 21 * s, turn + 1.1, age, cool);
    // C. Grey rolling dust walls (cloudpiercer r8, made radial).
    for (let j = 0; j < (this.reduced ? 6 : 14); j++) {
      const hv = hash(j + 13 * k), local = age - .03 - .006 * j;
      if (local <= 0 || local > 1.6) continue;
      const a = j * 2.4 + turn, dist = (.4 + (2.6 + 2.6 * hash(j * 3)) * ease(local / .7)) * amp;
      p.set(g.x + Math.cos(a) * dist, .35 + .9 * ease(local / .5) + .3 * hv, g.z + Math.sin(a) * dist);
      c.smoke.billboard(camQ, p, 2.6 + 3.2 * ease(local / .9) + .8 * hv, .78 * ease(local / .06) * fade(local, .35, 1.15), 0, j, dustGrey);
    }
  }
}

/** Loads the art once and keeps GUARD_CASTS pooled casts; the sim's aegis events drive them. */
export class SwordGuardR16 {
  readonly ready: Promise<void>;
  private readonly casts: GuardCastView[] = [];
  private readonly textures = new Set<THREE.Texture>();
  private disposed = false;

  constructor(host: Host) {
    const loader = new THREE.TextureLoader();
    const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const maps = new Map<string, THREE.Texture>();
    const paths = new Set<string>(Object.values(parts).map(p => p[0]));
    paths.add(TRACE);
    paths.add(MINERAL);
    const images = [...paths].map(async path => {
      const map = await loader.loadAsync(base + path);
      if (path === TRACE) { map.wrapS = THREE.RepeatWrapping; map.anisotropy = 4; }
      else if (path === MINERAL) map.wrapS = map.wrapT = THREE.RepeatWrapping;
      else map.colorSpace = THREE.SRGBColorSpace;
      maps.set(path, map);
      this.textures.add(map);
    });
    const shapes = [SWORD, ...models.map(name => "../models/stress-props/" + name)];
    const meshes = shapes.map(async path => {
      const { scene } = await gltf.loadAsync(base + path + ".glb");
      scene.updateMatrixWorld(true);
      const mesh = scene.getObjectByProperty("isMesh", true) as Model;
      for (const value of Object.values(mesh.material)) if (value instanceof THREE.Texture) this.textures.add(value);
      return mesh;
    });
    this.ready = Promise.all([Promise.all(meshes), Promise.all(images)]).then(async ([sources]) => {
      if (this.disposed) return;
      for (let i = 0; i < GUARD_CASTS; i++) {
        const [sword, ...rocks] = sources.map(src => {
          const copy = new THREE.Mesh(src.geometry.clone(), src.material.clone()) as Model;
          copy.matrixWorld.copy(src.matrixWorld);
          return copy;
        });
        const cast = new GuardCastView(host, { maps, sword: sword!, rocks }, i);
        this.casts.push(cast);
        // compile() only walks visible objects: show the hidden pools while the match prepares.
        const shown: [THREE.Object3D, boolean][] = [];
        cast.group.traverse(o => { shown.push([o, o.visible]); o.visible = true; });
        try { await host.warm?.(cast.group, i ? [] : [...this.textures]); }
        finally { for (const [o, visible] of shown) o.visible = visible; }
        if (this.disposed) return;
      }
    }).finally(() => { if (this.disposed) this.release(); });
  }

  get live(): number { return this.casts.filter(c => c.active).length; }
  get capacity(): number { return this.casts.length; }

  onEvent(e: Event) {
    if (!e.aegis || !this.casts.length) return;
    if (e.stage === "aegis-open") {
      const cast = this.casts.find(c => !c.active) ?? this.casts.reduce((a, b) => a.castTick <= b.castTick ? a : b);
      cast.cast(e);
    } else this.casts.find(c => c.active && c.castId === e.aegis!.castId)?.onEvent(e);
  }

  /** `tick`: the last stepped tick plus alpha, so a mark shows only once the sim has made it. */
  update(tick: number) {
    for (const cast of this.casts) if (cast.active) cast.update(Math.max(0, (tick - cast.castTick) / 60));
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
