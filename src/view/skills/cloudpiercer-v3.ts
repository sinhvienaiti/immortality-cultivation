import { backstage } from "../backstage";
import { disposeTree } from "../dispose-tree";
import { gameModels, gameImages } from "../game-assets";
// Cloudpiercer r8, approved 13/12. Source: games/.wt-ic-lab-all/src/lab/cloudpiercer-v3.ts.
// Sim events own aim, hit order and time. All art below lives in the locked strike's -Z frame.
import * as THREE from "three";
import type { SimEvent } from "../../content/types";
import { CardPool } from "./crescent-w1-cards";
import type { CrescentW1Host } from "./crescent-barrage-w1";

type Host = Omit<CrescentW1Host, "time">;
type Line = Extract<SimEvent, { type: "skill-fx" }>;
type Hit = Extract<SimEvent, { type: "hit" }>;
type Model = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
const base = "/assets/immortality-cultivation/fx/cloudpiercer-v3/lab/vfx/";
const mineralPath = "../../third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg";
const END = 6.2, SWING = 1, SLAM = 1.2, LENGTH = 14;
const TAU = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const fade = (t: number, start: number, span: number) => 1 - ease((t - start) / span);
const hash = (i: number) => { const n = Math.sin(88.6 + i * 137.13) * 42753.14; return n - Math.floor(n); };
const pearl = [.9, .87, .81] as const, hot = [4, 3.79, 3.59] as const;
const soil = [.029, .02, .015] as const, bank = [.4, .33, .27] as const;
const dustSoil = [.34, .27, .21] as const;
const greyDust = [.46, .46, .47] as const;
const ash = [.105, .087, .067] as const;
const metal = "metal-components/", rings = "flying-sword-v3/rings-v1/", silver = "flying-sword-v3/recolor/";
const parts = {
  spray: ["../tex/trace_01.png", 116, 13],
  seal: [metal + "caster-seal.v1-try2.alpha.png", 1, 4],
  burst: [metal + "core-burst.v1-try1.alpha.png", 20, 14],
  shock: [rings + "shockring-a.v1.png", 2, 6],
  dust: [rings + "dustring-a.v1.png", 1, 5],
  split: [silver + "crack-b.v1-white.png", 6, 3],
  fault: [silver + "crack-a.v1-white.png", 1, 3],
  bed: ["../tex/scorch_02.png", 18, 1],
  glint: [silver + "glint-white.png", 32, 12],
  spark: ["../tex/star_06.png", 288, 13],
  rays: [silver + "rays-white.png", 8, 11],
  flare: [metal + "sword-streak.v1-try2.alpha.png", 10, 11],
  smoke: ["../tex/smoke_01.png", 184, 4],
  light: ["../tex/star_05.png", 8, 2],
} as const;
type Part = keyof typeof parts;

// A short painted stroke breaks off the bow wave and coasts outwards.
// Each pair gets a separate lifetime. No continuous path connects the strokes.
const strokes = 18, segments = 32;
class Shear {
  enabled = true;
  private readonly pos: THREE.BufferAttribute;
  private readonly alpha: THREE.BufferAttribute;
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(parent: THREE.Group, map: THREE.Texture) {
    const geo = new THREE.BufferGeometry(), index: number[] = [];
    const n = strokes * (segments + 1) * 2;
    const uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.alpha = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i += 2) {
      const j = (i / 2) % (segments + 1);
      uv.setXY(i, 0, j / segments);
      uv.setXY(i + 1, 1, j / segments);
      if (j) index.push(i - 2, i - 1, i, i, i - 1, i + 1);
    }
    geo.setAttribute("position", this.pos);
    geo.setAttribute("uv", uv);
    geo.setAttribute("opacity", this.alpha);
    geo.setIndex(index);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.AdditiveBlending, uniforms: { ink: { value: map } },
      vertexShader: `attribute float opacity; varying vec3 paint;
        void main() {
          paint = vec3(uv, opacity);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `uniform sampler2D ink; varying vec3 paint;
        void main() {
          float v = .48 + .46 * paint.y;
          float w = (paint.x - .5) / (.23 + .86 * sin(paint.y*3.14159));
          float body = texture2D(ink, vec2(.5 + w*.32, v)).a;
          float edge = texture2D(ink, vec2(.5 + w*1.62, v)).a;
          float split = texture2D(ink, vec2(.5 + (w-.24*paint.y)*2.1, v)).a;
          vec3 rgb = vec3(.89,.81,.71)*(.13*body + .65*split) + vec3(2.17,2.08,2.01)*edge*edge;
          gl_FragColor = vec4(rgb, paint.z);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.name = "cloudpiercer-shear";
    this.mesh.renderOrder = 8;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  downstroke(base: THREE.Vector3, tip: THREE.Vector3, t: number, turn: number, gain: number) {
    this.mesh.visible = false;
    if (!this.enabled || t > SLAM + .35) return;
    let k = 0;
    for (let i = 0; i < strokes; i++) {
      const side = i % 2 ? -1 : 1, h = hash(turn + i);
      const fall = i >= 10;
      const u = fall ? (t - SWING - (i - 10) * .014) / .34 : (t - .14 - i * .061) / .46;
      if (u <= 0 || u >= 1) continue;
      const power = gain * ease(u / .25) * fade(u, .44, .56);
      const along = .22 + .64 * h;
      const x = fall ? base.x : base.x + along * (tip.x - base.x);
      const z = fall ? base.z - along * LENGTH : base.z + along * (tip.z - base.z);
      const y = fall ? 6.4 * (1 - u) ** 2 : base.y + along * (tip.y - base.y);
      for (let j = 0; j <= segments; j++) {
        const v = j / segments, d = (v - .5) * (3 + h * 3);
        const a = power * (fall ? .88 : .56) * ease(v * 4) * fade(v, .46, .54);
        for (let s = -1; s <= 1; s += 2) {
          const drift = fall ? .94 + 6 * u * u - .36 * d : 1.9 + .21 * d + .48 * Math.sin(u * Math.PI + v * 2);
          this.pos.setXYZ(k, x + side * (drift + .63 * s), Math.max(.28, y + (fall ? d : .47 * d)), z + (fall ? .18 * d : 1.4 - 2.8 * u - .54 * d));
          this.alpha.setX(k++, a);
        }
      }
    }
    this.flush(k);
  }

  private flush(k: number) {
    this.mesh.visible = k > 0;
    this.mesh.geometry.setDrawRange(0, k / (2 * (segments + 1)) * segments * 6);
    this.pos.needsUpdate = this.alpha.needsUpdate = true;
  }
}

// xm129, black-backed painted masks. Offset sampling picks the illuminated
// lip of the split. Reveal in local metres, never stretch a growing decal.
function fractureMaterial(mat: THREE.ShaderMaterial, groove = false) {
  if (groove) mat.defines.CP_GROOVE = 1;
  mat.uniforms.casterZ = { value: 0 };
  mat.vertexShader = "uniform float casterZ; varying float laneZ;\n" + mat.vertexShader.replace("gl_Position =",
    "laneZ = (instanceMatrix * vec4(position, 1.)).z; gl_Position =");
  mat.fragmentShader = `
    uniform sampler2D uMap; uniform float casterZ;
    varying vec2 vUv; varying float vAlpha; varying vec3 vTint; varying float laneZ;
    void main() {
      float front = smoothstep(-.12, .25, laneZ - vTint.x) * smoothstep(.1, 1.15, casterZ - laneZ);
      #ifdef CP_GROOVE
        // Rotate the long arm of the painted B crack onto the lane.
        vec2 uv = mat2(.436,-.900,.900,.436) * (vUv - .5) + .5;
        vec2 edge = vec2(.006, .13);
        float threshold = .38;
        vec3 bed = vec3(.006,.004,.004);
      #else
        vec2 uv = vUv;
        vec2 edge = vec2(.045, .46);
        float threshold = .60;
        vec3 bed = vec3(.026,.019,.016);
      #endif
      float line = texture2D(uMap, uv).r;
      float lip = texture2D(uMap, uv + vec2(.0035, -.004)).r;
      float cut = smoothstep(edge.x, edge.y, line);
      float rim = smoothstep(.05, .41, lip) * (1. - cut);
      float heat = smoothstep(threshold, .98, line) * vTint.y;
      vec3 rgb = bed + vec3(.47,.39,.31)*rim + vec3(.87,.76,.61)*heat;
      float growth = 1. - smoothstep(vTint.z, vTint.z + .08, distance(vUv, vec2(.5)));
      gl_FragColor = vec4(min(rgb, vec3(.9)), max(cut, rim) * vAlpha * front * growth);
    }`;
}

// One batch per stress prop. Local Y points up, unit bounds let us fit
// individual slabs to the banks regardless of the asset's original long axis.
const models = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"];
const banks = 42, pieces = banks + 102, gravity = 18;
const up = THREE.Object3D.DEFAULT_UP;
class CleaveRocks {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly stones = Array.from({ length: pieces }, () => ({
    model: 0, delay: 0, x: 0, z: 0, vx: 0, vz: 0, vy: 0, spin: 0, yaw: 0, tilt: 0,
    size: new THREE.Vector3(), axis: new THREE.Vector3(), tint: new THREE.Color(), rest: 0,
  }));
  private readonly point = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly color = new THREE.Color();

  constructor(parent: THREE.Group, sources: Model[], mineral: THREE.Texture) {
    sources.forEach((source, i) => {
      const geo = source.geometry, pos = geo.getAttribute("position");
      // The cliffs arrive quantized. Expand before baking their node transforms.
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
        // The props have painted moss and broad highlights. Break them up
        // with Rock035 sampled in object space so grain follows the tumble.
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
      const mesh = new THREE.InstancedMesh(geo, material, pieces / 3);
      mesh.name = "cp-" + name;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, this.color);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      parent.add(mesh);
      this.meshes[i] = mesh;
    });
  }

  reset(from: THREE.Vector3, seed: number) {
    for (const mesh of this.meshes) mesh.count = 0;
    for (let i = 0; i < pieces; i++) {
      const r = this.stones[i]!, h = seed * 101 + i * 19, side = i % 2 ? 1 : -1;
      const rim = i < banks, big = rim ? i % 5 === 1 : i % 11 === 0;
      const size = rim ? (big ? 1.38 : .73) + .48 * hash(h)
        : big ? .68 + .48 * hash(h) : .09 + .5 * hash(h) ** 2;
      const foot = 2.5;
      const d = rim ? foot + .6 * Math.floor(i / 2) + .46 * hash(h + 1) : foot + (13.7 - foot) * hash(h + 1);
      r.model = (i + Math.floor(seed)) % 3;
      r.x = from.x + side * (rim ? .68 + hash(h + 2) * .52 + (big ? .43 : 0) : .52 + .28 * hash(h + 2));
      r.z = from.z - d;
      r.delay = (rim ? .016 : .033) + hash(h + 3) * .052;
      r.yaw = (hash(h + 4) - .5) * (rim ? 1.3 : TAU);
      r.tilt = side * (.31 + .63 * hash(h + 5));
      r.size.set(.74 + .54 * hash(h + 6), (rim ? .39 : .58) + .43 * hash(h + 7), .63 + .67 * hash(h + 8)).multiplyScalar(size);
      const warm = hash(h + 9);
      r.tint.setRGB(.95 + .42 * warm, .86 + .18 * warm, .86 - .18 * warm);
      r.tint.multiplyScalar(.35 + .43 * hash(h + 10));
      r.vy = 4.3 + 7.8 * hash(h + 11);
      r.vx = side * (2.2 + 4.9 * hash(h + 12));
      r.vz = 4 * (hash(h + 13) - .5);
      r.spin = 5 + 9 * hash(h + 14);
      r.axis.set(r.vz, hash(h + 15) - .5, -r.vx).normalize();
      r.rest = 0;
    }
  }

  update(t: number, cool: number, reduced: boolean, smoke: CardPool, camera: THREE.Quaternion) {
    for (const mesh of this.meshes) mesh.count = 0;
    const p = this.point, q = this.q, s = this.scale;
    for (let i = 0; i < pieces; i++) {
      const r = this.stones[i]!, age = t - r.delay;
      if (age <= 0 || (reduced && i >= banks && i % 5 >= 3)) continue;
      const mesh = this.meshes[r.model]!;
      s.copy(r.size);
      q.setFromAxisAngle(up, r.yaw);
      q.multiply(this.turn.setFromAxisAngle(this.point.set(1, 0, 0), (r.spin - 12) * .17));
      if (i < banks) {
        const lift = ease(age / .14), kick = .19 * Math.sin(Math.PI * lift);
        q.premultiply(this.turn.setFromAxisAngle(this.point.set(0, 0, 1), -r.tilt * lift));
        p.set(r.x + r.tilt * .19 * lift, s.y * (-1.12 + 1.17 * lift + kick), r.z);
      } else {
        // Closed-form flight, two inelastic rebounds and a friction-limited roll.
        let vy = r.vy, left = age, travel = 0, speed = 1, y = 0;
        for (let b = 0; b < 3; b++) {
          const duration = 2 * vy / gravity, dt = Math.min(left, duration);
          travel += speed * dt;
          y = dt * (vy - .5 * gravity * dt);
          left -= dt;
          if (left <= 0) break;
          vy *= .32;
          speed *= .58;
        }
        const roll = clamp(left / .46);
        travel += speed * .46 * roll * (1 - .5 * roll);
        q.premultiply(this.turn.setFromAxisAngle(r.axis, r.spin * travel));
        this.matrix.makeRotationFromQuaternion(q).scale(s);
        const e = this.matrix.elements;
        // Cache the exact support point for rest, so tilted chunks never hover.
        if (roll >= 1 && !r.rest) {
          const a = mesh.geometry.getAttribute("position");
          for (let j = 0; j < a.count; j++) r.rest = Math.max(r.rest, -e[1]! * a.getX(j) - e[5]! * a.getY(j) - e[9]! * a.getZ(j));
        }
        const height = r.rest || .42 * Math.hypot(e[1]!, e[5]!, e[9]!);
        const altitude = y + height - s.y * (1 - ease(age / .055));
        p.set(r.x + travel * r.vx, altitude, r.z + travel * r.vz);
        if (s.x > .3 && y < .6) {
          smoke.ground(p.setY(.035), s.x * 2.45, .74 * cool * fade(y, 0, .6), 0, r.yaw, soil);
          p.y = altitude;
        }
        const land = age - 2 * r.vy / gravity;
        if (s.x > .34 && land > 0 && land < .52) {
          smoke.billboard(camera, p, 1.2 + land * 2, .42 * ease(land / .05) * fade(land, .07, .45), 0, 0, ash);
        }
      }
      p.y -= (1 - cool) * (s.y + s.x + s.z);
      this.matrix.compose(p, q, s);
      this.color.copy(r.tint).multiplyScalar(1 + .78 * fade(t, .08, .38));
      mesh.setColorAt(mesh.count, this.color);
      mesh.setMatrixAt(mesh.count++, this.matrix);
    }
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}

class CastView {
  readonly group = new THREE.Group();
  private readonly rocks: CleaveRocks;
  private groove?: CardPool;
  private readonly cards = {} as Record<Part, CardPool>;
  private readonly pools: CardPool[] = [];
  private readonly from = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly pommel = new THREE.Vector3();
  private readonly spine = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private readonly end = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly rot = new THREE.Quaternion();
  private readonly roll = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3(0, 0, 1);
  private readonly seam = [0, 0, 0];
  private readonly camera = new THREE.Quaternion();
  private readonly inverse = new THREE.Quaternion();
  private readonly worldPoint = new THREE.Vector3();
  private readonly cuts = Array.from({ length: 32 }, () => ({ at: new THREE.Vector3(), power: 0 }));
  private readonly wind: Shear;
  private readonly sword: Model;
  private reduced = false;
  private turn = 0;
  private contacts = 0;
  seat = 0;
  active = false;
  castTick = 0;
  clock = 0;

  constructor(private readonly host: Host, maps: Map<string, THREE.Texture>, mesh: Model, rocks: Model[]) {
    this.group.name = "cloudpiercer-v3";
    this.group.visible = false;
    host.layer.add(this.group);
    for (const key of Object.keys(parts) as Part[]) {
      const [path, count, order] = parts[key], map = maps.get(path)!;
      const crack = key === "split" || key === "fault";
      const dark = crack || key === "bed" || key === "smoke";
      const pool = new CardPool(this.group, "cp-" + key, count, dark ? "normal" : "add", map, pearl, order);
      pool.mesh.name = "cp-" + key;
      if (key === "burst" || key === "spark" || key === "flare" || key === "spray") pool.mesh.material.uniforms.uMax!.value = 4;
      this.cards[key] = pool;
      this.pools.push(pool);
      const mat = pool.mesh.material;
      mat.forceSinglePass = true;
      if (crack) fractureMaterial(mat);
      if (key === "shock" || key === "dust") {
        // Leave the two sides of the painted wave, open over the caster and tip.
        mat.uniforms.sideWave = { value: false };
        mat.fragmentShader = "uniform bool sideWave;\n" + mat.fragmentShader.replace("if (a <",
          "if (sideWave) a *= smoothstep(.054, .155, abs(vUv.x - .5)); if (a <");
      }
      if (key === "burst" || key === "flare" || key === "shock" || key === "seal" || key === "dust") {
        mat.fragmentShader = mat.fragmentShader.replace("c.rgb * vTint", "vec3(max(c.r,c.g)) * vTint");
      }
      if (key === "split") {
        // Reuse B in a different projection, keeping its meandering edges.
        const groove = this.groove = new CardPool(this.group, "cp-groove", 2, "normal", map, pearl, 3.5);
        this.pools.push(groove);
        const m = groove.mesh.material;
        m.forceSinglePass = true;
        fractureMaterial(m, true);
      }
    }
    const m = mesh.material;
    m.emissive.setHex(0xfffbf4);
    m.emissiveMap = m.map;
    m.color.setScalar(.71);
    m.metalness = .65;
    m.roughness = .34;
    m.transparent = true;
    mesh.geometry.center();
    mesh.geometry.computeBoundingBox();
    const length = mesh.geometry.boundingBox!.getSize(this.tmp).y;
    mesh.geometry.scale(.74 / length, 1 / length, 1 / length);
    // Slim the broad Tripo blade and grip independently of its ornamental guard.
    const points = mesh.geometry.getAttribute("position");
    for (let i = 0; i < points.count; i++) {
      const u = points.getY(i) + .5;
      const guard = ease((u - .58) / .08) * fade(u, .685, .065);
      // The source has a detached fleck and a lopsided flare at the point.
      // Fit the tip to a straight taper, keeping the authored faces and UVs.
      const tip = clamp(u / .106), blade = fade(u, .57, .06);
      const width = (.036 + .021 * u) * tip;
      const z = points.getZ(i) * (.86 + .21 * guard);
      const x = points.getX(i);
      points.setXYZ(i, THREE.MathUtils.lerp(x, THREE.MathUtils.clamp(x, -.017 * tip, .017 * tip), blade),
        (u - .62) / (u < .62 ? .62 : 1), THREE.MathUtils.lerp(z, THREE.MathUtils.clamp(z, -width, width), blade));
    }
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
    mesh.renderOrder = 10;
    this.sword = mesh;
    this.group.add(mesh);
    this.wind = new Shear(this.group, maps.get("../tex/trace_06.png")!);
    this.rocks = new CleaveRocks(this.group, rocks, maps.get(mineralPath)!);
  }

  clear() {
    this.active = this.group.visible = false;
    this.contacts = this.clock = 0;
  }

  cast(e: Line, seed: number) {
    this.clear();
    this.castTick = e.tick;
    this.seat = e.seat;
    this.group.position.set(e.x, 0, e.z);
    this.group.rotation.y = Math.atan2(e.x - e.toX, e.z - e.toZ);
    this.inverse.copy(this.group.quaternion).invert();
    // Range bonuses stretch the lane. The nominal 14 m cast keeps the approved scale.
    this.group.scale.setScalar(Math.hypot(e.toX - e.x, e.toZ - e.z) / LENGTH || 1);
    this.end.set(0, 0, -LENGTH);
    this.center.lerpVectors(this.from, this.end, .5);
    this.turn = TAU * hash(seed);
    this.rocks.reset(this.from, this.turn);
    this.active = this.group.visible = true;
  }

  hit(e: Hit, y: number) {
    if (this.contacts >= this.cuts.length) return;
    const cut = this.cuts[this.contacts++]!;
    cut.at.set(e.x, y, e.z).sub(this.group.position).applyQuaternion(this.inverse).divideScalar(this.group.scale.x);
    cut.power = e.cleave!.powerPm / 1000;
  }

  update(t: number) {
    if (t >= END) { this.clear(); return; }
    const prev = this.clock;
    this.clock = t;
    this.reduced = this.host.reduced();
    this.camera.copy(this.inverse).multiply(this.host.camera.quaternion);
    for (const pool of this.pools) pool.begin();
    this.cleave(prev, t, this.reduced ? .6 : 1);
    for (const pool of this.pools) pool.end();
  }

  private cleave(prev: number, t: number, gain: number) {
    const h = this.host, age = t - SLAM;
    if (prev < SWING && t >= SWING) {
      h.hand(this.seat, this.hand);
      h.slam(this.seat, 0, 1.2);
      h.light(this.hand, 4 * gain);
      this.hand.sub(this.group.position).applyQuaternion(this.inverse).divideScalar(this.group.scale.x);
    }
    this.cards.shock.mesh.material.uniforms.sideWave!.value = age >= 0;
    this.cards.dust.mesh.material.uniforms.sideWave!.value = true;
    this.charge(t, gain, SWING);
    this.greatsword(t, gain);
    this.wind.downstroke(this.pommel, this.tip, t, this.turn, gain);
    if (age < 0) return;

    const contact = prev < SLAM;
    if (contact) {
      h.slam(this.seat, 68, 14);
      this.worldPoint.copy(this.center).multiplyScalar(this.group.scale.x).applyQuaternion(this.group.quaternion).add(this.group.position);
      h.light(this.worldPoint.setY(1.35), 18 * gain);
    }
    const elapsed = contact ? 0 : age;
    this.trench(elapsed, LENGTH, gain);
    this.impact(elapsed, gain);
    if (elapsed < .48) this.splinters(elapsed, gain);
    if (elapsed < .68) this.edgeFlash(elapsed, gain);
  }

  private charge(t: number, gain: number, release: number) {
    const cam = this.camera, c = this.cards, p = this.tmp;
    const rel = t - release, strength = ease(t / .42) * fade(rel, 0, .38);
    if (strength <= 0) return;
    c.seal.ground(p.copy(this.from).setY(.06), 4.7 + ease(t / release), .66 * strength, 0, t * .5);
    c.light.ground(p, 5.4, .53 * strength);
    for (let j = 0; j < (this.reduced ? 24 : 40); j++) {
      const v = (j * .618 + t * (.78 + hash(j))) % 1, a = j * 2.4 + this.turn + t;
      const r = (.8 + 2.1 * hash(j)) * (1 - v);
      p.set(this.from.x + Math.cos(a) * r, .18 + v * 1.14, this.from.z + Math.sin(a) * r - .64 * v);
      c.spark.billboard(cam, p, .23 + .41 * hash(j * 2), strength * Math.sin(Math.PI * v));
      if (j % 8 === 0) c.smoke.ground(p.setY(.08), 1.9, .35 * strength * gain, 0, a, ash);
    }
    if (rel < 0) return;
    c.shock.ground(p.copy(this.from).setY(.09), 6 + 6 * ease(rel / .34), .54 * strength * gain * fade(rel, .06, .14));
    c.burst.billboard(cam, this.hand, 3.87, gain * .66 * fade(rel, .034, .16), 0, 0, hot);
    c.glint.billboard(cam, this.hand, 3.3, strength * gain);
  }

  private trench(t: number, reach: number, gain: number) {
    const p = this.tmp, c = this.cards, age = t;
    const coolAt = 3.2;
    const cool = fade(age, coolAt, END - SLAM - coolAt);
    this.seam[0] = this.from.z - reach - 1.2;
    this.seam[2] = .6 * ease(age / .32);
    for (let j = 0; j < 6; j++) {
      const d = 1.65 + 2.24 * j;
      if (reach < d - 3) break;
      this.seam[1] = fade(age, .38, 2.68);
      p.set(this.from.x + (j % 2 ? -.87 : .9), .192, this.from.z - d);
      c.split.ground(p, 17.2 + 2 * hash(j), cool, 0, (j % 2 ? 1.67 : .79) + .18 * hash(j), this.seam);
    }
    for (let j = 0; j < 16; j++) {
      const d = 1 + j * .83;
      if (reach < d) break;
      p.set(this.from.x + .32 * (hash(j) - .5), .19, this.from.z - d);
      c.bed.ground(p, 6.6 + 2 * hash(j * 11), cool, 0, j * 2.4, soil);
    }
    if (age >= 0) {
      this.seam[0] = this.end.z - 10;
      this.seam[1] = fade(age, .32, 2.12) * .56;
      this.seam[2] = .55 * ease(age / .35);
      c.fault.ground(p.copy(this.center).setY(.194), 26, .85 * cool, 0, this.turn, this.seam);
    }
    if (this.groove) {
      // Two overlapping long arms of B line up with the strike. The hotter
      // centre outlives the branches, then leaves a narrow dark crevice.
      this.seam[0] = this.end.z - .9;
      this.seam[1] = fade(age, .92, 2.55);
      this.seam[2] = .62;
      for (let j = 0; j < 2; j++) {
        p.set(this.from.x, .205, this.from.z - 2.9 - 6.8 * j);
        const width = 11.2;
        this.groove.plane(p, this.flat, width, cool, 0, this.seam, 16.576 / width);
        c.smoke.plane(p.setY(.199), this.flat, 2.8, cool, 0, soil, 4.3);
      }
    }
    this.rocks.update(t, cool, this.reduced, c.smoke, this.camera);
    this.dustFront(t, gain);
    for (let j = 0; j < 66; j++) {
      const d = hash(j + 91) * LENGTH;
      if (d >= reach) continue;
      const v = (t * .84 + j * .618) % 1, h = hash(j + this.turn);
      p.set(this.from.x + (j % 2 ? 1 : -1) * (.54 + 1.37 * h), .24 + v * (1 + h), this.from.z - d);
      c.spark.billboard(this.camera, p, .17 + .28 * h, gain * Math.sin(v * Math.PI) * fade(age, 1.2, 2.6));
    }
  }

  private readonly dustAt = new THREE.Vector3();
  private impact(age: number, gain: number) {
    if (age > 1.45) return;
    const origin = this.center;
    const p = this.tmp, c = this.cards, cam = this.camera;
    const flash = .65 * fade(age, .026, .054) + .15 * fade(age, .04, .21);
    c.burst.billboard(cam, p.copy(origin).setY(1), (this.reduced ? 8 : 10) + 3 * ease(age / .27),
      gain * flash, 0, 0, hot);
    c.glint.billboard(cam, p, 9, gain * fade(age, .08, .32));
    p.setY(.21);
    {
      // Expand perpendicular to the cut, leaving the ends close to the blade.
      const spread = 1 - (1 - clamp(age / .55)) ** 3;
      const width = 3.3 + 9.35 * spread;
      c.shock.plane(p, this.flat, width * 1536 / 471, .18 * gain * fade(age, .04, .43), 0, pearl, (8 + 3 * spread) / width);
    }
    if (age < .033) return;
    const width = 3.2 + 8.55 * (1 - (1 - clamp((age - .033) / .68)) ** 3);
    c.dust.plane(p, this.flat, width * 1536 / 364, .56 * gain * ease((age - .033) / .08) * fade(age, .32, .95), 0, greyDust, 10 / width);
    c.shock.plane(p, this.flat, width * 1536 / 471, .14 * gain * ease((age - .033) / .08) * fade(age, .12, .38), 0, pearl, 10 / width);
    // Rolling dust walls along both lips of the cut, rising then settling.
    for (let j = 0; j < 22; j++) {
      const h = hash(j * 7 + this.turn), side = j % 2 ? 1 : -1, d = .9 + (LENGTH - 1.6) * (j / 21);
      const local = age - .04 - .012 * j * .3;
      if (local <= 0) continue;
      const out = .7 + 2.6 * ease(local / .6) * (.7 + .5 * h);
      this.dustAt.set(this.from.x + side * out, .5 + 1.1 * ease(local / .5) + .5 * h, this.from.z - d);
      c.smoke.billboard(cam, this.dustAt, 2.2 + 2.4 * ease(local / .8) + 1.2 * h, .62 * gain * ease(local / .07) * fade(local, .25, 1.05), 0, 0, greyDust);
    }
    for (let j = 0; j < 4; j++) {
      const a = Math.PI * .5 * j + this.turn;
      p.set(origin.x + 3 * Math.cos(a), 1.5 + 3 * Math.sin(a), origin.z);
      this.rot.copy(cam).multiply(this.roll.setFromAxisAngle(this.axis, a - .78));
      c.rays.plane(p, this.rot, 11, gain * .85 * fade(age, .09, .46));
    }
    for (let j = 0; j < (this.reduced ? 44 : 76); j++) {
      const h = hash(j + 11), u = age / (.53 + .74 * h);
      if (u > 1) continue;
      const r = (2 + hash(j) * 8) * (1 - (1 - u) ** 3), a = j * 2.4 + this.turn;
      p.set(origin.x + r * Math.cos(a), .23 + u * (1 - u) * (6 + 9 * h), origin.z + r * Math.sin(a));
      c.spark.billboard(cam, p, .31 + .89 * h, gain * fade(u, .31, .69), 0, 0, j % 6 ? pearl : hot);
    }
  }

  private dustFront(age: number, gain: number) {
    if (age > 2.4) return;
    const p = this.tmp;
    for (let i = 0; i < (this.reduced ? 34 : 56); i++) {
      const h = hash(this.turn + i), side = i % 2 ? -1 : 1;
      const u = clamp((age - .056 - h * .09) / (1.25 + .91 * h));
      if (!u || u >= 1) continue;
      const wave = i % 4 < 2;
      const drift = (wave ? 6 + 4 * h : 1.7 + 2 * h) * (1 - (1 - clamp(u * 2)) ** 3);
      p.set(this.from.x + side * (.81 + drift), .28 + (1.3 + h) * Math.sin(Math.PI * u),
        this.from.z - .46 - 13 * hash(63 + i) + u * (h - .5) * 5);
      this.rot.copy(this.camera).multiply(this.roll.setFromAxisAngle(this.axis, side * (h * TAU + u)));
      this.cards.smoke.plane(p, this.rot, 4.1 + 3.9 * h + u * 2, .5 * gain * ease(u / .1) * fade(u, .22, .78), 0, wave ? bank : dustSoil);
    }
  }

  private edgeFlash(age: number, gain: number) {
    const p = this.tmp, c = this.cards, cam = this.camera;
    if (age < .14) {
      // A single continuous white stroke. A glint races down it over two frames.
      p.copy(this.center).setY(.45);
      for (let side = -1; side <= 1; side += 2) {
        p.x = this.center.x + side * .22;
        c.spray.plane(p, this.flat, 4.1, gain * fade(age, .029, .065), 0, hot, 24 / 4.1);
      }
      p.x = this.center.x;
      p.z = this.from.z - LENGTH * clamp(age / .034);
      c.glint.billboard(cam, p, 5.4, gain * fade(age, .034, .1));
    }
    for (let i = 0; i < (this.reduced ? 62 : 104); i++) {
      const h = hash(i + this.turn), side = i % 2 ? -1 : 1;
      const t = age - .042 * hash(i + 7), u = t / (.21 + h * .39);
      if (u <= 0 || u >= 1) continue;
      const vx = side * (8 + hash(i + 43) * 17), vy = 3 + 10 * h, vz = -9 + hash(i + 55) * 15;
      const travel = t * (1 - t * .71);
      p.set(this.from.x + vx * travel, .35 + t * (vy - 12 * t), this.from.z - 14 * hash(i + 77) + travel * vz);
      this.offset.set(vx * (1 - 1.42 * t), vy - 24 * t, vz * (1 - 1.42 * t));
      this.rot.copy(cam).invert();
      this.offset.applyQuaternion(this.rot);
      const a = Math.atan2(-this.offset.x, this.offset.y);
      this.rot.copy(cam).multiply(this.roll.setFromAxisAngle(this.axis, a));
      c.spray.plane(p, this.rot, .31 + h * .38, gain * ease(u / .09) * fade(u, .19, .81), 0, i % 4 ? hot : pearl, 2.4 + 4 * (1 - u));
    }
  }

  private splinters(elapsed: number, gain: number) {
    // A fan of staggered painted Metal fragments carried out by the pressure front.
    for (let i = 0; i < 9; i++) {
      const variation = hash(i + this.turn), side = i % 2 ? -1 : 1;
      const u = (elapsed - .026 * (i % 3)) / (.27 + .13 * variation);
      if (u <= 0 || u >= 1) continue;
      const angle = side * (1.03 + .91 * hash(i + 3));
      const r = 1 + (6 + variation * 5) * (1 - (1 - u) ** 3);
      this.tmp.set(this.center.x + r * Math.sin(angle), .6 + 4 * variation * u * (1 - u), this.center.z + (i - 4) * 1.22 + r * Math.cos(angle));
      this.rot.copy(this.camera).multiply(this.roll.setFromAxisAngle(this.axis, -angle));
      this.cards.flare.plane(this.tmp, this.rot, 3.6, gain * .52 * ease(u / .16) * fade(u, .22, .78), 0, hot, this.cards.flare.aspect * (1 + variation));
    }
    if (elapsed < .22) {
      const c = this.cards, p = this.tmp;
      // The Metal brush has a bright lower point and an irregular split edge.
      p.copy(this.center).setY(.84);
      c.flare.plane(p, this.flat, 7.2, gain * fade(elapsed, .033, .105), 0, hot, 17 * c.flare.aspect / 7.2);
      for (let i = 0; i < 7; i++) {
        p.z = this.from.z - (1 + 2 * i);
        c.spark.billboard(this.camera, p, 2.6 + hash(i), .8 * gain * fade(elapsed, .028, .11), 0, 0, hot);
      }
      for (let i = 0; i < this.contacts; i++) {
        const cut = this.cuts[i]!;
        c.glint.billboard(this.camera, cut.at, 3.9 * cut.power, gain * cut.power * fade(elapsed, .025, .17));
      }
    }
  }

  private greatsword(t: number, gain: number) {
    const age = t - SLAM, c = this.cards, cam = this.camera, p = this.tmp;
    const mesh = this.sword, grow = ease(t / .91), lift = ease(t / .98);
    const u = clamp((t - SWING) / (SLAM - SWING)), swing = u * u * (1.6 - .6 * u);
    const alpha = ease(t / .26) * fade(age, .48, .36);
    mesh.visible = alpha > .001;
    if (age > 1.65) return;

    // Pivot at the guard.
    const length = 1.65 + (LENGTH - 1.65) * grow;
    {
      // Local -Y travels down the lane, +Z is the cutting edge. Remove the
      // display roll before release. The camera never enters this basis.
      const pitch = (.57 + 1.04 * lift) * (1 - swing) - .024 * swing;
      const cant = (.75 - .24 * lift) * fade(t, .78, .22);
      const base = this.pommel.copy(this.from);
      // Keep the hilt above the floor while the pivot sits at the guard.
      base.y = 1.03 * (1 - grow) + .47 + .45 * grow * (1 - swing)
        + .38 * length * Math.sin(pitch) * Math.cos(cant);
      base.z += .52 * lift * (1 - swing);
      this.spine.set(-Math.sin(cant) * Math.sin(pitch), Math.cos(cant) * Math.sin(pitch), -Math.cos(pitch));
      this.normal.set(Math.cos(cant), Math.sin(cant), 0);
      this.across.crossVectors(this.spine, this.normal);
      this.basis.makeBasis(this.normal, this.offset.copy(this.spine).negate(), this.across);
      mesh.quaternion.setFromRotationMatrix(this.basis).multiply(this.roll.setFromAxisAngle(up, 1.18 * fade(t, .77, .23)));
      this.normal.set(1, 0, 0).applyQuaternion(mesh.quaternion);
      this.across.set(0, 0, 1).applyQuaternion(mesh.quaternion);
      mesh.position.copy(base);
      mesh.scale.setScalar(length / Math.cos(.024));
      this.tip.copy(base).addScaledVector(this.spine, mesh.scale.y);
    }
    const base = this.pommel;
    mesh.material.opacity = alpha;
    mesh.material.emissiveIntensity = .13 + .28 * grow + .26 * ease(age / .6);
    const a = alpha * gain;
    // The point sinks below the lane. Lift only its glint above the floor
    // to avoid slicing the sprite horizontally at contact.
    const shine = p.copy(this.tip).setY(Math.max(.64, this.tip.y));
    c.glint.billboard(cam, shine, 2 + 2.6 * grow, a);
    c.spark.billboard(cam, shine, 1.12 + .62 * grow, .59 * a, 0, 0, hot);
    // Glancing reflection travelling from guard to point, easing out at the hold.
    const gleam = ease((t - .35) / .59);
    p.lerpVectors(base, this.tip, .35 + .65 * gleam).addScaledVector(this.across, .52 * (1 - gleam));
    c.spark.billboard(cam, p, 1.76, .7 * a * Math.sin(gleam * Math.PI), 0, 0, hot);
    c.glint.billboard(cam, p, 4.6, a * Math.sin(gleam * Math.PI));
    p.lerpVectors(base, this.tip, .025);
    c.spark.billboard(cam, p, 1.8, .52 * a, 0, 0, hot);
    c.glint.billboard(cam, p, 3.9, .83 * a);
    // The moving reflection compresses under the point before the flash.
    if (u > 0 && age < .23) {
      p.copy(this.tip).setY(.13);
      c.light.ground(p, 6.8, gain * .68 * swing * fade(age, .02, .21));
    }
    if (age < 0) {
      // Suction tracks the steel, away from the clear space around the guard.
      for (let j = 0; j < (this.reduced ? 34 : 56); j++) {
        const v = (t * (1.25 + hash(j)) + .618 * j) % 1;
        const r = (.9 + 2.5 * hash(j + 37)) * (1 - v);
        p.lerpVectors(base, this.tip, .35 + .64 * hash(j + 7))
          .addScaledVector(this.across, j % 2 ? r : -r).addScaledVector(this.normal, .7 * Math.sin(j + v * 4));
        c.spark.billboard(cam, p, .28 + .65 * hash(j + 73), a * Math.sin(Math.PI * v) * (1 - swing));
      }
      p.copy(this.center).setY(.1);
      c.smoke.plane(p, this.flat, 3.4, .45 * grow, 0, soil, 6);
      for (let i = 0; i < 14; i++) {
        p.set(this.from.x + (i % 2 ? 1 : -1) * (.7 + 2 * swing), .15, this.from.z - i);
        c.smoke.ground(p, 3.5, .54 * gain * swing, 0, i, ash);
      }
    }
    if (age < .46) return;
    for (let i = 0; i < (this.reduced ? 80 : 136); i++) {
      const f = hash(i + this.turn), elapsed = age - .46 - .23 * hash(i + 83);
      if (elapsed <= 0) continue;
      const v = elapsed / (.44 + .48 * f);
      if (v >= 1) continue;
      p.lerpVectors(base, this.tip, hash(i + 3)).addScaledVector(this.across, (i % 2 ? 1 : -1) * (.12 + v * (1 + f * 2)));
      p.y += v * (1.4 + 2.2 * f);
      c.spark.billboard(cam, p, .29 + .74 * f, gain * ease(v * 6) * fade(v, .17, .83), 0, 0, i % 5 ? pearl : hot);
    }
  }
}

export class CloudpiercerV3 {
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
    paths.add(mineralPath);
    const images = [...paths].map(async path => {
      const map = await loader.loadAsync(base + path);
      if (this.disposed) { map.dispose(); return; }
      if (path === "../tex/trace_06.png") { map.anisotropy = 4; }
      else if (path === mineralPath) map.wrapS = map.wrapT = THREE.RepeatWrapping;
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
      for (let i = 0; i < 2; i++) {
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

  private serial = 0;
  open(e: Line) {
    if (!this.casts.length) return;
    const cast = this.casts.find(c => !c.active) ?? this.casts.reduce((a, b) => a.castTick <= b.castTick ? a : b);
    cast.cast(e, ++this.serial);
  }
  hit(e: Hit, y: number) {
    this.casts.find(c => c.active && c.seat === e.seat && c.castTick === e.cleave?.launchTick)?.hit(e, y);
  }
  update(tick: number) {
    for (const cast of this.casts) if (cast.active) cast.update(Math.max(0, tick - cast.castTick) / 60);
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
