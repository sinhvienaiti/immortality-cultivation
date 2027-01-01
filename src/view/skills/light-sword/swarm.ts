// Source: captures/tu-tien/sword-galaxy-v13/APPROVED-r1/src/sword-galaxy-v13-kit.ts sha256 5847ada82e5f @22/12/2026 (owner-approved; GLSL and geometry unchanged; every layer takes its kit).
/**
 * Instanced relatives of the light-sword parts (kit.ts), for a skill that flies
 * dozens of swords at once: the same heat ramp, noise and clock.
 */
import * as THREE from "three";
import { ADD, moltenMaterial, WARP, type LightKit } from "./kit";
import { HEAT } from "./tone";

const dynamic = (n: number, size: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);

function strip(segments: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(), a: number[] = [], index: number[] = [];
  for (let j = 0; j <= segments; j++) {
    a.push(j / segments, -1, 0, j / segments, 1, 0);
    if (j) { const v = j * 2; index.push(v - 2, v - 1, v, v, v - 1, v + 1); }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
  g.setIndex(index);
  return g;
}

// ── Molten swords, instanced ─────────────────────────────────────────────────────────────────────────────────────────
/** Local steel of one model. iA: erode, hot, glow, seed. iB: cool, body scale, form (0 kit look … 1 carved mass), burn-down from the pommel. */
export class SwordPool {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly a: THREE.InstancedBufferAttribute;
  private readonly b: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(kit: LightKit, parent: THREE.Object3D, geometry: THREE.BufferGeometry, map: THREE.Texture, half: number, lum: readonly [number, number], readonly guard: number, readonly capacity: number, giant = false) {
    const mat = moltenMaterial(kit, map, half, lum, guard);
    mat.vertexShader = "attribute vec4 iA, iB; varying vec4 vA, vB;\n" + mat.vertexShader
      .replace("vec4 w = modelMatrix * vec4(position, 1.);", "vA = iA; vB = iB; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);")
      .replace("mat3(modelMatrix) * normal", "mat3(instanceMatrix) * normal");
    mat.fragmentShader = "varying vec4 vA, vB;\n#define uErode vA.x\n#define uHot vA.y\n#define uGlow vA.z\n#define uSeed vA.w\n#define uCool vB.x\n#define uBody vB.y\n" + mat.fragmentShader
      .replace("uniform float uTime, uHalf, uErode, uHot, uGlow, uSeed, uCool, uGuard, uBody;", "uniform float uTime, uHalf, uGuard;")
      // The pommel burns first; the front runs down to the point.
      .replace("float cut = grain - .22 - .56 * uErode;", "float gone = mix(uErode, clamp(uErode * 1.9 - (1. - L) * .9, 0., 1.), vB.w); float cut = grain - .22 - .56 * gone;")
      .replace("if (uErode > .001 && cut < 0.) discard;", "if (gone > .001 && cut < 0.) discard;")
      .replace("float lip = uErode > .001 ?", "float lip = gone > .001 ?")
      // Carved mass: a hot fuller, deep blue flats with light running in them, a lit edge. Never one white slab.
      .replace("vec3 c = ramp(", `
        float e = clamp(abs(vP.z) / uHalf, 0., 1.);
        float fuller = exp(-pow(e / .2, 2.)) * blade, rim = smoothstep(.66, .97, e) * blade;
        float vein = smoothstep(.3, .62, flow);
        float form = .17 + .32 * vein * (.45 + .55 * carve) + .52 * fuller * (.55 + .6 * f1) + .34 * rim + .26 * spec + .22 * fres * (1. - .5 * blade)
          + (1. - blade) * (.3 * carve * vein - .02) - .1 * (1. - carve) + uHot * (.3 + .5 * fuller) - uCool * (.6 - .35 * flow);
        heat = mix(heat, form, vB.z);
        vec3 c = ramp(`);
    if (mat.fragmentShader.includes("uniform float uTime, uHalf, uErode") || !mat.fragmentShader.includes("vB.z") || !mat.vertexShader.includes("instanceMatrix")) throw Error("light-sword kit changed: sword patch failed");
    const g = geometry.clone();
    this.a = dynamic(capacity, 4); this.b = dynamic(capacity, 4);
    g.setAttribute("iA", this.a); g.setAttribute("iB", this.b);
    this.mesh = new THREE.InstancedMesh(g, mat, capacity);
    this.mesh.name = giant ? "galaxy13-giant" : "galaxy13-sword";
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The giant is drawn over its body of light, so it keeps its own darks.
    if (giant) { mat.transparent = true; mat.depthWrite = true; mat.blending = THREE.NoBlending; this.mesh.renderOrder = 13; mat.forceSinglePass = true; }
    kit.place(parent, this.mesh);
  }
  begin() { this.n = 0; }
  push(m: THREE.Matrix4, erode: number, hot: number, glow: number, seed: number, cool = 0, body = 1, form = 0, down = 0) {
    if (this.n >= this.capacity || erode >= .995) return;
    this.a.setXYZW(this.n, erode, hot, glow, seed); this.b.setXYZW(this.n, cool, body, form, down);
    this.mesh.setMatrixAt(this.n++, m);
  }
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

/** Same vertices, fewer triangles: corners closer than `cell` (sword lengths) are welded. For blades about 150 px long. */
export function lighter(source: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const pos = source.getAttribute("position"), index = source.index!, first = new Map<string, number>(), seen = new Set<string>(), out: number[] = [];
  const at = (i: number) => {
    const key = Math.round(pos.getX(i) / cell) + "," + Math.round(pos.getY(i) / cell / 1.6) + "," + Math.round(pos.getZ(i) / cell);
    if (!first.has(key)) first.set(key, i);
    return first.get(key)!;
  };
  for (let i = 0; i < index.count; i += 3) {
    const a = at(index.getX(i)), b = at(index.getX(i + 1)), c = at(index.getX(i + 2));
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((p, q) => p - q).join();
    if (!seen.has(key)) { seen.add(key); out.push(a, b, c); }
  }
  const g = source.clone();
  g.setIndex(out);
  return g;
}

const SIDE = /* glsl */ `vec3 sideOf(vec3 p, vec3 dir) { return normalize(cross(dir, cameraPosition - p) + vec3(1e-5, 0., 0.)); }`;

// ── Wedge sheath and tongues of light ────────────────────────────────────────────────────────────────────────────────
/** kind 0: the light a flying sword presses ahead of it. Opens from the point to the guard as two lit flanks with a clear
 * middle, so the steel shows; behind the pommel one short core that tears. kind 1: a tongue of light thrown out of a blow. */
export class Sheaths {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly g = strip(48);
  private readonly h: THREE.InstancedBufferAttribute; private readonly t: THREE.InstancedBufferAttribute; private readonly k: THREE.InstancedBufferAttribute; private readonly l: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(kit: LightKit, parent: THREE.Object3D, private readonly cap: number, order: number) {
    this.g.setAttribute("iH", this.h = dynamic(cap, 4)); this.g.setAttribute("iT", this.t = dynamic(cap, 4));
    this.g.setAttribute("iK", this.k = dynamic(cap, 4)); this.g.setAttribute("iL", this.l = dynamic(cap, 2));
    this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: kit.shared(), vertexShader: SIDE + /* glsl */ `
      attribute vec4 iH, iT, iK; attribute vec2 iL; varying vec4 vK; varying float vU, vS, vX, vG, vC;
      void main() {
        vec3 axis = iT.xyz - iH.xyz; float len = length(axis); vec3 dir = axis / max(len, .001), p = iH.xyz + axis * position.x, side = sideOf(p, dir);
        // A tongue bends as it rises.
        p += side * iL.y * sin(position.x * 3.1416 * .5) * sin(position.x * 3.1416) * len;
        vU = position.x; vS = position.y; vX = len * position.x; vK = iK; vG = iT.w; vC = iL.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * iH.w, 1.);
      }`, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; varying vec4 vK; varying float vU, vS, vX, vG, vC; // iK: erode, seed, heat, guard share (0: tongue)
      void main() {
        float s = abs(vS), a, heat, g = vK.w;
        float n = texture2D(uNoise, vec2(vX * .17 - uTime * 2.9 + vK.y, vS * .3 + vK.y)).g, m = texture2D(uNoise, vec2(vX * .4 - uTime * 4.6, vS * .8 + vK.y)).r;
        if (g > 0.) {
          float b = clamp((vU - g) / (1. - g), 0., 1.);
          float w = vU < g ? .06 + .94 * pow(vU / g, .85) : mix(1., .16, pow(b, .55));
          w *= .74 + .4 * n;
          float flank = smoothstep(w * .5, w * .88, s) * (1. - smoothstep(w * .88, w * 1.02, s));
          flank *= smoothstep(0., .1, vU) * (1. - smoothstep(.0, .42, b)) * (.25 + 1.15 * n);
          float body = 1. - smoothstep(w * .2, w, s);
          float tail = exp(-pow(s / max(.02, .2 * (1. - b) + .03), 2.)) * smoothstep(0., .06, b) * pow(1. - b, 1.6);
          float torn = smoothstep(b * .75 - .16, b * .75 + .1, m * .75 + n * .3);
          float shred = body * smoothstep(0., .12, b) * pow(1. - b, 1.3) * smoothstep(.36, .75, n) * torn;
          float cut = smoothstep(vK.x - .1, vK.x + .06, m * .7 + n * .35);
          a = (flank * .95 + body * (vU < g ? .05 + .16 * n * n : 0.) + tail * torn * .95 + shred * .55) * cut;
          heat = .42 + .3 * tail * (1. - b) + .3 * n * flank + .22 * (1. - vU) - .22 * b;
        } else {
          float w = sin(3.1416 * pow(clamp(vU * .96 + .02, 0., 1.), .62)) * (.62 + .6 * n);   // full near the wound, drawn to a point
          float body = 1. - smoothstep(w * .25, w, s), core = exp(-pow(s / (.05 + .22 * w), 2.));
          float have = m * .55 + n * .5 + .25 * core;
          float cut = smoothstep(vK.x - .06, vK.x + .07, have), lip = (1. - smoothstep(vK.x + .02, vK.x + .17, have)) * step(.03, vK.x);
          a = (body * (.12 + .8 * n * n) + core * .8) * cut * smoothstep(1., .82, vU) * (.3 + .7 * smoothstep(0., .42, vU)) * smoothstep(0., .04, vU);
          heat = .36 + .4 * core + .24 * n + .1 * lip - .2 * vU;
        }
        gl_FragColor = vec4(ramp(heat * vK.z - vC) * a * vG, 1.);
      }` }));
    this.mesh.name = "galaxy13-sheath"; this.mesh.renderOrder = order; this.mesh.frustumCulled = false;
    kit.place(parent, this.mesh);
  }
  begin() { this.n = 0; }
  add(head: THREE.Vector3, tail: THREE.Vector3, width: number, gain: number, erode: number, seed: number, heat: number, guard: number, cool = 0, bend = 0) {
    if (this.n >= this.cap || gain < .005 || erode >= 1) return;
    const i = this.n++;
    this.h.setXYZW(i, head.x, head.y, head.z, width); this.t.setXYZW(i, tail.x, tail.y, tail.z, gain);
    this.k.setXYZW(i, erode, seed, heat, guard); this.l.setXY(i, cool, bend);
  }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.h.needsUpdate = this.t.needsUpdate = this.k.needsUpdate = this.l.needsUpdate = true; }
}

// ── What stays on the path ───────────────────────────────────────────────────────────────────────────────────────────
export interface Course { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; d: THREE.Vector3 }
const PATH_VERT = SIDE + /* glsl */ `
  attribute vec4 iA, iB, iC, iD, iE; // ctrl points + width, gain, erode, seed · u head, u tail, curl, kind
  uniform float uTime; uniform sampler2D uNoise; varying float vU, vS, vX, vKind; varying vec3 vL;
  vec3 path(float u) { float v = 1. - u; return v * v * v * iA.xyz + 3. * v * v * u * iB.xyz + 3. * v * u * u * iC.xyz + u * u * u * iD.xyz; }
  void main() {
    float s = position.x, u = mix(iE.x, iE.y, s), len = distance(iA.xyz, iD.xyz);
    vec3 p = path(u), dir = normalize(path(u - .01) - path(u + .01)), side = sideOf(p, dir), lift = cross(side, dir);
    float x = len * u, kind = iE.w;
    float a = texture2D(uNoise, vec2(x * .05 + iD.w, iD.w * .37)).r - .5, b = texture2D(uNoise, vec2(x * .13 + iD.w * 1.7, .3 + iD.w)).r - .5;
    p += (side * (a * 2.4 + b) + vec3(0., .5 * abs(a) + .1, 0.)) * iE.z * smoothstep(0., .12, s);
    // A wisp peels off one wing of the guard and winds slowly round the path.
    float ph = iD.w * 6.28 + s * 3.4;
    if (kind > .5) p += (side * cos(ph) + lift * sin(ph)) * (.34 + 1.5 * s * s) * iA.w;
    vU = s; vS = position.y; vX = x; vKind = kind; vL = vec3(iB.w, iC.w, iD.w);
    float w = iA.w * (kind > .5 ? smoothstep(0., .2, s) * (1. - .35 * s) : .35 + .65 * smoothstep(0., .25, s));
    p += side * position.y * w;
    if (p.y < .06) p.y = .06;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;
/** kind 0: the torn wake. kind 1: a soft wisp. The refraction plates share the geometry. */
export class Trails {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly g = strip(52);
  private readonly at: THREE.InstancedBufferAttribute[];
  private n = 0;
  constructor(kit: LightKit, parent: THREE.Object3D, warpScene: THREE.Object3D, private readonly cap: number, order: number) {
    this.at = ["iA", "iB", "iC", "iD", "iE"].map(name => { const a = dynamic(cap, 4); this.g.setAttribute(name, a); return a; });
    this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...ADD, uniforms: kit.shared(), vertexShader: PATH_VERT, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; varying float vU, vS, vX, vKind; varying vec3 vL;
      void main() {
        float e = vL.y * 1.15 + .3 * vU, s = abs(vS), a, heat;
        float n = texture2D(uNoise, vec2(vX * .1 + vL.z, vS * .14 + uTime * .05)).r, g = texture2D(uNoise, vec2(vX * .17 + vL.z * 2. - uTime * .3, vS * .3 + vL.z)).g;
        float ends = smoothstep(0., .03, vU) * smoothstep(1., .75, vU);
        if (vKind < .5) {
          // Shards: ridges of the grain drawn out along the flight, thick near the sword, crumbs at the far end.
          float f = texture2D(uNoise, vec2(vX * .3 + vL.z, vS * .5 + vL.z * 3.)).g;
          float mid = exp(-pow(s / .3, 2.));
          float have = g * .55 + f * .45 + .22 * mid - .12 * s;
          float cut = smoothstep(.42 + .5 * e, .56 + .5 * e, have);
          float lip = 1. - smoothstep(.5 + .5 * e, .72 + .5 * e, have);
          a = cut * (.35 + .75 * mid + .5 * lip) * (1. - smoothstep(.7, 1., s));
          heat = .46 + .34 * mid * (1. - vL.y) + .16 * f - .3 * vL.y - .16 * vU;
        } else {
          float edge = 1. - smoothstep(.45 + .5 * n, 1., s), fine = texture2D(uNoise, vec2(vX * .08 - uTime * .2 + vL.z, vS * .55 + vL.z)).g;
          a = edge * (.06 + 1.25 * pow(fine, 2.2)) * smoothstep(e - .12, e + .22, n * .85 + .2) * .8;
          heat = .34 + .28 * fine - .22 * vL.y - .1 * vU;
        }
        gl_FragColor = vec4(ramp(heat) * a * ends * vL.x, 1.);
      }` }));
    this.warp = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...WARP, uniforms: kit.shared(), vertexShader: PATH_VERT.replace("float w = iA.w * (", "float w = iA.w * 1.25 * ("), fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; varying float vU, vS, vX, vKind; varying vec3 vL;
      void main() {
        if (vKind > .5) discard;
        float n = texture2D(uNoise, vec2(vX * .09 + vL.z, vS * .16)).r, f = texture2D(uNoise, vec2(vX * .3 + vL.z, vS * .45 + uTime * .1)).r, rim = 1. - abs(vS);
        float in1 = smoothstep(0., .035, rim * .62 - (n - .3) * .8 - vL.y * .75);
        gl_FragColor = vec4(vec2((f - .5) * 1.4 + .5 * sign(vS), (n - .5) * 1.2) * .017 * in1 * min(1., vL.x) * smoothstep(0., .06, vU) * smoothstep(1., .8, vU), 0., 1.);
      }` }));
    this.mesh.name = "galaxy13-trail"; this.mesh.renderOrder = order;
    this.mesh.frustumCulled = this.warp.frustumCulled = false;
    this.mesh.visible = this.warp.visible = false;
    kit.place(parent, this.mesh); kit.place(warpScene, this.warp);
  }
  begin() { this.n = 0; }
  add(p: Course, head: number, tail: number, width: number, gain: number, erode: number, curl: number, seed: number, kind: 0 | 1) {
    if (this.n >= this.cap || gain < .005 || erode >= 1 || head - tail < .002) return;
    const i = this.n++, [a, b, c, d, e] = this.at as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    a.setXYZW(i, p.a.x, p.a.y, p.a.z, width); b.setXYZW(i, p.b.x, p.b.y, p.b.z, gain); c.setXYZW(i, p.c.x, p.c.y, p.c.z, erode); d.setXYZW(i, p.d.x, p.d.y, p.d.z, seed);
    e.setXYZW(i, head, tail, curl, kind);
  }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.warp.visible = this.n > 0; if (this.n) for (const a of this.at) a.needsUpdate = true; }
}

// ── Torn bells of pressed air ────────────────────────────────────────────────────────────────────────────────────────
/** The kit's shock front, instanced and lopsided: `lean` throws the rim out along local +X (the flight), `jag` cuts it into
 * uneven tongues, so a blow opens like a splash and never as a ring. Local +Y is the axis; the bell opens towards −Y. */
const BELL_VERT = /* glsl */ `
  attribute vec4 iQ, iP, iS, iT, iU; // quaternion · pos, r · l, bow, tear, gain · heat, shell, bend, seed · lean, jag, wild, freq
  uniform float uTime; uniform sampler2D uNoise; varying float vA, vU, vF; varying vec2 vN; varying vec4 vS1, vT1, vU1;
  vec3 turn(vec3 v) { return v + 2. * cross(iQ.xyz, cross(iQ.xyz, v) + iQ.w * v); }
  vec3 at(float a, float u) {
    float n = texture2D(uNoise, vec2(a * .95493 + iT.w, u * .22 + uTime * .3)).r - .5;
    float j = texture2D(uNoise, vec2(cos(a), sin(a)) * .42 + vec2(iT.w * .7, iT.w * .31)).r - .5, k = texture2D(uNoise, vec2(cos(a), sin(a)) * 1.3 + iT.w).r - .5;
    float r = iP.w * pow(u, iS.y) * (1. + .3 * n * u) * (1. + iU.x * (cos(a) + .3 * cos(2. * a)) * u) * (1. + iU.y * (j * 1.5 + k * 1.1) * u * u);
    return vec3(cos(a) * r, -iS.x * u * (1. + .35 * n + iU.y * j), sin(a) * r);
  }
  void main() {
    float a = position.x * 6.2831853, u = max(position.y, .015);
    vec3 p = at(a, u), t = at(a + .03, u) - p, b = at(a, u + .03) - p;
    vec3 n = turn(normalize(cross(b, t))), w = turn(p) + iP.xyz;
    vF = abs(dot(n, normalize(cameraPosition - w)));
    vN = (viewMatrix * vec4(n, 0.)).xy;
    vA = position.x; vU = u; vS1 = iS; vT1 = iT; vU1 = iU;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  }`;
const BELL_FRAG = HEAT + /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime; varying float vA, vU, vF; varying vec4 vS1, vT1, vU1;
  void main() {
    float tear = vS1.z, seed = vT1.w, freq = vU1.w, wild = vU1.z;
    float n = texture2D(uNoise, vec2(vA * 2. * freq + seed, vU * .5 - uTime * .5)).r, g = texture2D(uNoise, vec2(vA * 5. * freq + seed * 1.3, vU * .35 - uTime * .9)).g, h = texture2D(uNoise, vec2(vA * 3. * freq + seed, vU * 1.1 + seed)).r;
    float ph = vU * vT1.y + (n - .5) * wild + (g - .5) * .3 * wild;
    float crest = pow(.5 + .5 * sin(ph * 6.2831853), 18.) * smoothstep(.12, .4, vU) * (.35 + .9 * n), rays = pow(g, 4.) * (1. - vU * .5), edge = pow(clamp(1. - vF, 0., 1.), 2.2);
    float lead = smoothstep(.62, .93, vU + (h - .5) * .35) * smoothstep(1., .955, vU), have = h * .72 + n * .36 + .12 * lead;
    float cut = smoothstep(tear - .02, tear + .075, have), lip = (1. - smoothstep(tear + .02, tear + .15, have)) * step(.05, tear);
    float a = (.05 + 1.1 * edge) * (.035 + 1.2 * crest + .55 * rays) + lead * (.12 + .8 * edge) * (.05 + 1.7 * crest + .7 * rays) + lip * .22 * edge;
    a *= cut * smoothstep(0., .1, vU) * smoothstep(1., .97, vU);
    float heat = vT1.x * (.5 + .42 * crest * edge + .22 * lead + .2 * (1. - vU));
    gl_FragColor = vec4(ramp(heat) * a * vS1.w, 1.);
  }`;
const BELL_WARP = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime; varying float vA, vU, vF; varying vec2 vN; varying vec4 vS1, vT1, vU1;
  void main() {
    float n = texture2D(uNoise, vec2(vA * 2. * vU1.w + vT1.w, vU * .5 - uTime * .5)).r, h = texture2D(uNoise, vec2(vA * 3. * vU1.w + vT1.w, vU * 1.1 + vT1.w)).r;
    float k = smoothstep(vS1.z - .02, vS1.z + .02, h * .72 + n * .36) * smoothstep(.02, .2, vU) * smoothstep(1., .94, vU) * vT1.z;
    gl_FragColor = vec4((vN * (.5 + .9 * (n - .5)) + vec2(n - .5, h - .5) * .9) * k, 0., 1.);
  }`;
export interface Bell { r: number; l: number; bow: number; tear: number; gain: number; heat: number; shell: number; bend: number; seed: number; lean?: number; jag?: number; wild?: number; freq?: number }
export class Bells {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly g = new THREE.InstancedBufferGeometry();
  private readonly at: THREE.InstancedBufferAttribute[];
  private n = 0;
  private readonly q = new THREE.Quaternion(); private readonly m = new THREE.Matrix4();
  private readonly x = new THREE.Vector3(); private readonly z = new THREE.Vector3();
  constructor(kit: LightKit, parent: THREE.Object3D, warpScene: THREE.Object3D, private readonly cap: number, order: number) {
    const v: number[] = [], index: number[] = [], A = 96, B = 20;
    for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) {
      v.push(a / A, b / B, 0);
      if (a < A && b < B) { const i = b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); }
    }
    this.g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); this.g.setIndex(index);
    this.at = ["iQ", "iP", "iS", "iT", "iU"].map(name => { const a = dynamic(cap, 4); this.g.setAttribute(name, a); return a; });
    this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: kit.shared(), vertexShader: BELL_VERT, fragmentShader: BELL_FRAG }));
    this.warp = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...WARP, uniforms: kit.shared(), vertexShader: BELL_VERT, fragmentShader: BELL_WARP }));
    this.mesh.name = "galaxy13-bells"; this.mesh.renderOrder = order;
    this.mesh.frustumCulled = this.warp.frustumCulled = false;
    this.mesh.visible = this.warp.visible = false;
    kit.place(parent, this.mesh); kit.place(warpScene, this.warp);
  }
  begin() { this.n = 0; }
  /** axis: unit; lean direction `to` (any vector; its part across the axis is used). */
  add(p: THREE.Vector3, axis: THREE.Vector3, to: THREE.Vector3, o: Bell) {
    if (this.n >= this.cap || o.gain < .004 || o.tear >= 1.05) return;
    this.x.copy(to).addScaledVector(axis, -to.dot(axis));
    if (this.x.lengthSq() < 1e-5) this.x.set(1, 0, 0).addScaledVector(axis, -axis.x);
    this.x.normalize(); this.z.crossVectors(this.x, axis);
    this.q.setFromRotationMatrix(this.m.makeBasis(this.x, axis, this.z));
    const i = this.n++, [q, a, s, t, u] = this.at as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    q.setXYZW(i, this.q.x, this.q.y, this.q.z, this.q.w); a.setXYZW(i, p.x, p.y, p.z, o.r); s.setXYZW(i, o.l, o.bow, o.tear, o.gain);
    t.setXYZW(i, o.heat, o.shell, o.bend, o.seed); u.setXYZW(i, o.lean ?? 0, o.jag ?? 0, o.wild ?? 5.5, o.freq ?? 1);
  }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.warp.visible = this.n > 0; if (this.n) for (const a of this.at) a.needsUpdate = true; }
}

// ── The light the wheel leaves in the air ────────────────────────────────────────────────────────────────────────────
/** One annulus per rank, in the wheel's own plane: a short comet tail behind every blade, combed by the grain. The tails never
 * reach the next blade, so it stays a wheel of swords and never closes into a hoop. */
export class WheelVeil {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly u: Record<string, THREE.IUniform>;
  /** Presence of the sword in each place of the rank, 0–1: an empty place leaves no light. */
  readonly live = new Float32Array(32);
  constructor(kit: LightKit, parent: THREE.Object3D, order: number) {
    const g = new THREE.BufferGeometry(), v: number[] = [], index: number[] = [], A = 180, B = 6;
    for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { v.push(a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index);
    this.u = { ...kit.shared(), uR: { value: new THREE.Vector2(3, 6) }, uN: { value: 30 }, uAng: { value: 0 }, uDir: { value: 1 }, uGain: { value: 1 }, uDeep: { value: 0 }, uLive: { value: this.live } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: /* glsl */ `
      uniform vec2 uR; uniform float uDeep; varying float vA, vR;
      void main() { float a = position.x * 6.2831853, r = mix(uR.x, uR.y, position.y); vA = a; vR = position.y;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(cos(a) * r, sin(a) * r, uDeep, 1.); }`, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uN, uAng, uDir, uGain, uLive[32]; varying float vA, vR;
      void main() {
        float x = (vA - uAng) * uN / 6.2831853, near = uDir > 0. ? ceil(x) : floor(x), back = abs(near - x), id = mod(near + .5, uN);
        float live = uLive[int(id)];
        float comb = texture2D(uNoise, vec2(vA * .1592 * 2. - uTime * .06 * uDir, vR * .9)).r, fine = texture2D(uNoise, vec2(vA * .1592 * 3. - uTime * .1 * uDir + id * .13, vR * 2.3)).g;
        float tail = exp(-back * 3.2) * smoothstep(0., .07, back) * (1. - smoothstep(.4, .8, back));
        float band = smoothstep(0., .3, vR) * smoothstep(1., .72, vR);
        float a = tail * band * (.08 + comb * comb * .8 + fine * fine * .7);
        vec3 c = ramp(.42 + .3 * tail * fine); c *= .9 / max(.9, max(c.r, max(c.g, c.b)));
        gl_FragColor = vec4(c * a * live * uGain, 1.);
      }` }));
    this.mesh.name = "galaxy13-veil"; this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
    kit.place(parent, this.mesh);
  }
}
