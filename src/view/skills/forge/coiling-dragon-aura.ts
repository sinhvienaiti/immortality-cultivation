// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon-aura.ts sha256 4ee8f8b0d1ab @24/12/2026
/** What the element does round a coiling dragon (Claude, 23/12/2026): the court under it, a low mist for the blow, and the solid things that fly
 * along on the far side of the body or turn in the ring. Everything reads the element from coiling-dragon-elements.ts. */
import * as THREE from "three";
import { FLIGHT_GLSL, LONG } from "./coiling-dragon-body";
import { blueNoise, CRUST, crustMap, MATTER, volumeNoise } from "./coiling-dragon-sea";
import { four, steps, type Element, type Solid } from "./coiling-dragon-elements";

const TAU = Math.PI * 2, hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
const PREMULTIPLIED = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;
const COMMON = /* glsl */`
  precision highp sampler3D;
  uniform sampler3D grain; uniform sampler2D uBlue; uniform float uTime;
  ${MATTER}
  float sat(float a) { return clamp(a, 0., 1.); }
  vec4 noise3(vec3 p) { return textureLod(grain, p, 0.); }
  // Where the ray takes its first step: blue noise, another one every frame, so the steps never line up into contour lines.
  float gritty() { return fract(texelFetch(uBlue, ivec2(gl_FragCoord.xy) & 63, 0).r + .618034 * floor(mod(uTime * 60. + .5, 89.))); }`;
/** The body's half width behind the nose. */
const BUILD = /* glsl */`
  float girth(float s) { return mix(.80, 1.08, smoothstep(4., 11., s)) * (1. - .95 * smoothstep(17.5, 34.8, s)); }`;

export interface AuraPose { line: number; d: number; scale: number; seed: number; from: number; to: number; gain: number; dust: number; swell: number }

/** The air the ring closes in, and the court under it. */
export class ElementRing {
  readonly air: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly floor: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly at = { value: new THREE.Vector3() };
  private readonly how = { value: new THREE.Vector4() };
  private readonly turn = { value: new THREE.Vector2(1, 0) };
  private readonly power = { value: 0 };
  private readonly under = { value: new THREE.Vector3() };
  private readonly flat = { value: new THREE.Vector4() };
  private readonly glow = { value: 0 };
  /** The face of the great one, seen from the middle: the air stays clear round it. */ readonly head = { value: new THREE.Vector3(0, 99, 0) };
  constructor(parent: THREE.Object3D, time: { value: number }, e: Element, high: number) {
    const shared = { grain: { value: volumeNoise() }, uBlue: { value: blueNoise() }, uHead: this.head, crust: { value: crustMap() }, uTime: time, uMatter: steps(e.matter), uAt: this.at, uHow: this.how, uTurn: this.turn, uPower: this.power };
    const court = { ...shared, uAt: this.under, uHow: this.flat, uPower: this.glow };
    this.air = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1).translate(0, .5, 0), new THREE.ShaderMaterial({ ...PREMULTIPLIED, side: THREE.BackSide,
      uniforms: { ...shared, uHigh: { value: high }, uShape: four(e.ringShape), uWay: four(e.ringWay), uBody: four(e.ringBody) },
      vertexShader: /* glsl */`uniform vec3 uAt; uniform vec4 uHow; uniform float uHigh; varying vec3 vP; void main() { vP = vec3(position.x * uHow.x, position.y * uHigh, position.z * uHow.x); gl_Position = projectionMatrix * viewMatrix * vec4(uAt + vP, 1.); }`,
      fragmentShader: /* glsl */`
      uniform mat4 projectionMatrix; uniform vec3 uAt; uniform vec4 uHow, uShape, uWay, uBody; uniform float uHigh, uPower; uniform vec3 uHead; varying vec3 vP; // uHow: radius, gain, seed, worn
      ${COMMON}
      void main() {
        vec3 eye = cameraPosition - uAt, dir = normalize(vP - eye); float R = uHow.x, qa = dot(dir.xz, dir.xz), qb = dot(eye.xz, dir.xz), qc = dot(eye.xz, eye.xz) - R * R, disc = max(0., qb * qb - qa * qc);
        float l0 = max((uHigh - eye.y) / dir.y, (-qb - sqrt(disc)) / qa), l1 = min(-eye.y / dir.y, (-qb + sqrt(disc)) / qa); if (l1 <= l0) discard;
        float dl = (l1 - l0) / 13., grit = gritty(), l = l0 + dl * grit, first = -1.; vec4 sum = vec4(0.);
        for (int i = 0; i < 13; i++) {
          vec3 p = eye + dir * l; float here = l; grit = fract(grit + .618034); l += dl * (.62 + .76 * grit); if (p.y < 0.) break;
          float r = length(p.xz), rim = r / R;
          // One whirl: everything is wound along the same curve and turns with the dragon, faster towards the middle.
          float wind = 1.35 * log(r + .8) - uTime * uWay.x; vec2 axis = mat2(cos(wind), sin(wind), -sin(wind), cos(wind)) * p.xz / max(.05, r); vec2 q = axis * (.62 * r + .4);
          vec4 a = noise3(vec3(q * .115, p.y * .10 - uTime * .10) + uHow.z); vec3 gb = vec3(q * .31, p.y * .26 - uTime * .30) + (a.rgb - .5) * .17 + uHow.z; vec4 b = noise3(gb), c = noise3(vec3(q * .72, p.y * .58 - uTime * .62) + (b.rgb - .5) * .17);
          float plume = .46 * a.r + .33 * b.r + .21 * c.r, fold = .48 * a.g + .32 * b.g + .20 * c.b, w = (rim - .86) / .13, m = r / max(uShape.z, .01);
          float H = (uShape.x * (.35 + 1.3 * a.b) + uShape.y * exp(-w * w) * (.4 + 1.2 * a.r) + uShape.w * exp(-m * m)) * uPower * (1. - smoothstep(.90, 1.04, rim + .10 * (a.g - .5))) * smoothstep(1.6, 4.6, length((p - uHead) * vec3(1., .55, 1.)));
          float e = p.y / max(H, .05), deep = .60 * H * (1. - e) + uWay.y * (plume - .5) * min(H + .2, 1.8) - .10 - uHow.w * 1.6, den = smoothstep(-.05, .50, deep); if (den < .003) continue;
          float soot = smoothstep(.50, .74, fold), own = uWay.z + .30 * (1. - e) + uWay.w * (plume - .5) + .4 * (c.a - .42) - uBody.z * soot * sat(.2 + e), cloud = 0.; if (uBody.x > 0.) { float shade = sat(.46 + 3.2 * (b.r - noise3(gb + vec3(axis * -.035, .075)).r)); cloud = .09 + uWay.z * 1.75 * ((.08 + .92 * shade) * (.42 + .58 * smoothstep(.24, .66, fold)) + .12 * e) + .4 * (plume - .5); }
          vec3 rgb = matter(mix(own, cloud, uBody.x) + .10 * (uPower - 1.)); if (uBody.w > 0.) { float beat = uTime * 9., id = floor(beat), h0 = fract(sin(id * 12.9 + 3.1) * 4375.5), h1 = fract(sin(id * 78.2 + 1.7) * 4375.5); vec2 at = R * .72 * vec2(cos(h0 * 6.2832), sin(h0 * 6.2832)) - p.xz; rgb += uMatter[4] * step(.35, h1) * smoothstep(1., .25, fract(beat)) * exp(-dot(at, at) * .16) * .62 * sat(cloud + .25); }
          if (uBody.w > 0.) rgb += uMatter[5] * smoothstep(.62, .84, b.a) * smoothstep(.36, .62, c.a) * uBody.w; else if (uBody.w < 0.) rgb = mix(rgb, uMatter[5] * .72, smoothstep(.44, .72, b.a * .55 + c.a * .45 + .10 * e) * -uBody.w);
          float al = (1. - sum.a) * (1. - exp(-1.5 * uBody.y * den * dl)); sum += vec4(rgb, 1.) * al; if (first < 0. && sum.a > .10) first = here; if (sum.a > .96) break;
        }
        if (sum.a < .004) discard; vec4 clip = projectionMatrix * viewMatrix * vec4(uAt + eye + dir * max(first, l0), 1.); gl_FragDepth = .5 + .5 * clip.z / clip.w; gl_FragColor = sum * uHow.y;
      }` }));
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...PREMULTIPLIED, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { ...court, uCourt: four(e.court), uSlab: { value: new THREE.Vector3(...e.slab) }, uFrom: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) } },
      vertexShader: /* glsl */`uniform vec3 uAt; uniform vec4 uHow; varying vec2 vP; void main() { vP = position.xz * (uHow.x * 1.75); gl_Position = projectionMatrix * viewMatrix * vec4(uAt + vec3(vP.x, .045, vP.y), 1.); }`,
      fragmentShader: /* glsl */`
      uniform sampler2D crust; uniform vec4 uHow, uCourt, uFrom[6]; uniform vec3 uSlab, uAt; uniform vec2 uTurn; uniform float uPower; varying vec2 vP; // uFrom: bodies passing over it, seen from the middle, and their light
      ${COMMON}
      void main() {
        vec2 p = vP; float r = length(p), wide = uHow.x * 1.24 * min(1.1, .55 + .5 * uPower); if (r > wide + 2.) discard;
        vec4 low = textureLod(crust, .5 + vec2(uTurn.x * p.x - uTurn.y * p.y, uTurn.y * p.x + uTurn.x * p.y) / ${CRUST.toFixed(1)}, 0.), fine = noise3(vec3(p.x * .21, .2 - uTime * .02, p.y * .21)), run = noise3(vec3(p.x * .10 + uTime * .05, uTime * .09, p.y * .10 - uTime * .035) + .2 * (fine.gbr - .5));
        float cover = 1. - smoothstep(wide - 3.4, wide, r + 3.4 * (low.b - .5) + 1.6 * (fine.r - .5)), wear = .16 * (fine.g - .5), rift = smoothstep(.70, .90, low.r + wear), hair = smoothstep(.62, .92, low.g + wear), seams = smoothstep(.12, .86, low.r);
        // Every body that goes by lights the stone under it and wakes the seams.
        vec3 L = vec3(0.); float near = 0.; vec3 n = normalize(vec3((run.r - .5) * .9 + (fine.r - .5) * .5, 1., (run.g - .5) * .9 + (fine.b - .5) * .5)), v = normalize(cameraPosition - uAt - vec3(p.x, 0., p.y)); float shine = 0.;
        for (int i = 0; i < 6; i++) { vec3 d = uFrom[i].xyz - vec3(p.x, 0., p.y); float k = uFrom[i].w / (1. + .22 * dot(d, d)); near += k; vec3 h = normalize(normalize(d) + v); shine += k * pow(max(0., dot(n, h)), 46.); }
        float glow = (rift * (.50 + .62 * run.r) * uCourt.x + hair * (.30 + .42 * seams) * (.55 + .9 * run.g) * uCourt.y + .22 * smoothstep(.35, .75, low.r) * run.r * uCourt.x) * (.30 + .22 * uPower + .80 * near); glow = min(.92, glow);
        vec3 slab = uSlab * (.35 + 1.3 * fine.r) * (.55 + .9 * low.a), rgb = mix(slab, matter(glow), smoothstep(.08, .34, glow)) + matter(.33) * .22 * smoothstep(.10, .75, low.r) * uCourt.x;
        rgb += (uMatter[4] * .16 + uSlab * 2.) * near * (.35 + uCourt.w * 1.6) * (.6 + .8 * fine.r) * (1. - .6 * low.r);
        // A film of the element over it: sliding light, and the body mirrored as a broken shine.
        float film = uCourt.z * smoothstep(.30, .56, run.r * .6 + low.b * .4); rgb = mix(rgb, uMatter[1] * 1.4 + uMatter[2] * .35 * smoothstep(.5, .75, fine.a + .3 * run.a), film * .55); rgb += uMatter[5] * film * (shine * 1.5 + .20 * smoothstep(.62, .80, run.a) * near);
        float al = cover * (.30 + .30 * smoothstep(.10, .40, glow) + .25 * min(1., near)) * uHow.y; gl_FragColor = vec4(rgb * al, al);
      }` }));
    this.air.renderOrder = 5; this.floor.renderOrder = 2; for (const m of [this.air, this.floor]) { m.frustumCulled = m.visible = false; parent.add(m); } this.air.name = "dragon-ring-air"; this.floor.name = "dragon-ring-court";
  }
  lights() { return this.floor.material.uniforms.uFrom!.value as THREE.Vector4[]; }
  /** The answer of the stone; `power` grows with the laps. */
  court(at: THREE.Vector3, radius: number, power: number, gain: number, seed: number) { const a = hash(seed) * TAU; this.under.value.copy(at); this.turn.value.set(Math.cos(a), Math.sin(a)); this.glow.value = power; this.flat.value.set(radius, gain, 0, 0); this.floor.visible = gain > .004; }
  /** Low mist that rolls out with the blow; `worn` 0…1 eats it away. */
  mist(at: THREE.Vector3, radius: number, power: number, gain: number, seed: number, worn: number) { this.at.value.copy(at); this.power.value = power; this.how.value.set(radius, gain, hash(seed + 3), worn); this.air.visible = gain > .004 && worn < 1; }
  hide() { this.air.visible = this.floor.visible = false; }
}

/** One of the things that fly along, about a metre long, nose along +z. */
export function solidOf(kind: Solid): THREE.BufferGeometry {
  if (kind === "blade") { // a slim leaf blade, ridge up both sides
    const p = [0, 0, .62, .10, 0, .34, 0, .022, .30, -.10, 0, .34, 0, -.022, .30, .075, 0, -.28, 0, .020, -.28, -.075, 0, -.28, 0, -.020, -.28, .13, .012, -.27, -.13, .012, -.27, -.13, .012, -.315, .13, .012, -.315, .022, .01, -.31, -.022, .01, -.31, -.022, .01, -.54, .022, .01, -.54], f = [0, 1, 2, 0, 2, 3, 0, 4, 1, 0, 3, 4, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 8, 3, 8, 4, 4, 8, 5, 4, 5, 1, 9, 10, 11, 9, 11, 12, 13, 14, 15, 13, 15, 16];
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(f); const q = g.toNonIndexed(); q.computeVertexNormals(); return q;
  }
  if (kind === "flake") { const p: number[] = [], f: number[] = []; for (let i = 0; i < 7; i++) { const w = i / 7 * TAU, r = .34 + .22 * hash(i + 2); p.push(r * Math.cos(w), .16 * Math.cos(w * 2 + 1), r * Math.sin(w) * 1.3); } p.push(0, .06, 0); for (let i = 0; i < 7; i++) f.push(7, (i + 1) % 7, i); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(f); const q = g.toNonIndexed(); q.computeVertexNormals(); return q; }
  if (kind === "stone" || kind === "shard") {
    const g = (kind === "stone" ? new THREE.IcosahedronGeometry(.5, 1) : new THREE.OctahedronGeometry(.5, 0)).toNonIndexed(), a = g.getAttribute("position"); // broken faces: every corner is pushed by its own place
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), h = kind === "stone" ? .72 + .5 * hash(Math.round(x * 50) * 1.3 + Math.round(y * 50) * 3.7 + Math.round(z * 50) * 7.1) : 1; a.setXYZ(i, x * h * (kind === "stone" ? 1.1 : .30), y * h * (kind === "stone" ? .72 : .30), z * h * (kind === "stone" ? 1 : 1.25)); }
    g.computeVertexNormals(); return g;
  }
  return new THREE.IcosahedronGeometry(.5, kind === "bubble" ? 3 : 2);
}
/** Solid things that stream along the great dragon and hang on behind it; all placing is done on the graphics card. */
export class ElementSwarm {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(parent: THREE.Object3D, path: THREE.Texture, time: { value: number }, e: Element, part: number, ring = false) {
    const base = solidOf(e.solid), g = new THREE.InstancedBufferGeometry(), n = Math.max(1, Math.round((ring ? e.orbit[0] : e.swarm[0]) * part)), seeds = new Float32Array(n * 4); g.setAttribute("position", base.getAttribute("position")); g.setAttribute("normal", base.getAttribute("normal")); if (base.index) g.setIndex(base.index);
    for (let i = 0; i < n * 4; i++) seeds[i] = hash(i * 1.37 + 5); g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4)); g.instanceCount = n;
    const clear = e.solid === "bubble" || e.solid === "drop";
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMULTIPLIED, depthWrite: !clear, side: clear ? THREE.FrontSide : THREE.DoubleSide, forceSinglePass: true, defines: { ...(clear ? { CLEAR: "" } : {}), ...(ring ? { RING: "" } : {}) },
      uniforms: { uPath: { value: path }, uTime: time, uMatter: steps(e.matter), uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() }, uSwarm: { value: ring ? new THREE.Vector3(e.orbit[0], e.orbit[1], 0) : new THREE.Vector3(...e.swarm) }, uOrbit: four([e.orbit[2], e.orbit[3], 0, 0]), uHow: four(e.swarmHow), uBoost: { value: 0 }, uSolid: steps([e.slab, ...e.rim]), uPlate: { value: e.solid === "blade" ? 1 : 0 } },
      vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform vec4 uA, uB, uHow; uniform vec3 uSwarm; uniform vec4 uOrbit; uniform float uTime, uBoost; varying vec3 vN, vW; varying vec4 vK;
      ${FLIGHT_GLSL}
      ${BUILD}
      float h1(float x) { return fract(sin(x * 91.7 + 13.1) * 4375.85); }
      mat3 spin(vec3 a, float w) { float c = cos(w), s = sin(w), k = 1. - c; return mat3(c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s, a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s, a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k); }
      void main() {
        #ifdef RING
        // Round the middle of the ring: uA.xyz where, uA.w how wide; uB: strength, height. The inner ones turn faster; they rise as they go.
        float own = h1(aSeed.z * 7. + aSeed.x * 3.), r = uA.w * (.22 + .78 * sqrt(aSeed.x)), climb = fract(aSeed.y + uTime * uOrbit.y * (.05 + .06 * own)), way = aSeed.z * 6.2831853 + uTime * uOrbit.x * (1.6 / (.55 + r / uA.w)) + climb * .8;
        vec3 t = vec3(-sin(way), .10, cos(way)), u = vec3(0., 1., 0.), side = cross(t, u); t = cross(u, side); vec3 c = uA.xyz + vec3(cos(way) * r, .35 + uB.y * (climb * (.55 + .45 * own)) + .25 * sin(uTime * 1.7 + own * 40.), sin(way) * r);
        float size = uSwarm.y * (.35 + 1.5 * aSeed.w * aSeed.w * aSeed.w + .35 * own) * uB.x * smoothstep(0., .12, climb) * smoothstep(1., .80, climb), sc = 1., k = .4;
        #else
        // Each has its own pace along the body; what falls off the end begins again behind the head.
        const float SPAN = ${(LONG + 9 - 5).toFixed(2)}; float sc = uA.z, drift = uTime * (1.2 + 3.4 * aSeed.y), s = 5. + mod(aSeed.x * SPAN + drift, SPAN), k = (s - 5.) / SPAN, lap = floor((aSeed.x * SPAN + drift) / SPAN), own = h1(aSeed.z * 7. + lap);
        vec3 p, t, u; flight(int(uA.x + .5), uA.y - s * sc, p, t, u); vec3 side = cross(t, u); float w = 6.2831853 * own + uTime * (.5 + .9 * aSeed.w) * (aSeed.z > .5 ? 1. : .55) + s * .24;
        float off = girth(s) + .35 + uSwarm.z * (.10 + own * own * 1.25) + 1.1 * smoothstep(${LONG.toFixed(1)}, ${(LONG + 9).toFixed(1)}, s) + uBoost;
        float size = uSwarm.y * (.35 + 1.5 * aSeed.w * aSeed.w * aSeed.w + .35 * own) * smoothstep(0., .06, k) * smoothstep(1., .82, k), room = min(uA.y - s * sc - uB.x, uB.y - uA.y + s * sc); size *= smoothstep(.2, 1.6, room);
        vec3 V = normalize(p - cameraPosition), ex = normalize(cross(t, V) + 1e-4), fx = normalize(V - t * dot(V, t) + 1e-4), c = p + (ex * cos(w) * off + fx * (girth(s) + .35 + .5 * abs(sin(w)) * off)) * sc + vec3(0., uHow.w * k * k * 1.2, 0.) * sc;
        #endif
        mat3 turn = mat3(side, u, t) * spin(normalize(aSeed.yzw - .5 + .01), uHow.y * (uTime * (1.5 + 3. * own) + own * 6.)) ; vec3 q = position; q.z *= uHow.z; vN = turn * normal; vW = c + turn * q * size * sc; vK = vec4(own, aSeed.w, k, size); if (vW.y < .02) vW.y = .02;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); if (size < .001) gl_Position = vec4(2., 2., 2., 1.);
      }`,
      fragmentShader: /* glsl */`
      uniform float uTime, uPlate; uniform vec4 uB, uHow; uniform vec3 uSolid[4]; varying vec3 vN, vW; varying vec4 vK;
      ${MATTER}
      void main() {
        vec3 n = normalize(vN), e = normalize(cameraPosition - vW), sun = vec3(-.4495, .7992, .4196); if (dot(n, e) < 0.) n = -n; float key = clamp(dot(n, sun) * .62 + .38, 0., 1.), hv = clamp(dot(n, normalize(sun + e)), 0., 1.), rim = pow(1. - clamp(dot(n, e), 0., 1.), 2.4);
        #ifdef CLEAR
        // Clear things: only the edge, the shine and a breath of colour.
        vec3 c = mix(uMatter[4], uMatter[5], .55) * (rim * 1.05 + .10) + uMatter[3] * .20 + vec3(1.1) * pow(hv, 120.); float a = clamp(.12 + .78 * rim + .8 * pow(hv, 90.), 0., 1.);
        #else
        // Solid things: their own stone or steel, the element glowing in the broken edges, a flash when a face turns to the light.
        float blink = pow(.5 + .5 * sin(uTime * (2.2 + 3. * vK.x) + vK.y * 40.), 14.); vec3 body = mix(uSolid[0] * 4. * key, mix(uMatter[2], uSolid[1], key) * (.35 + .9 * key), uPlate);
        vec3 c = body + matter(.42 + .55 * vK.x + .25 * rim) * uHow.x * (.16 + .84 * rim) * (1. - .5 * vK.z) + uSolid[2] * pow(hv, 26.) * (.5 + .5 * uPlate) + uSolid[3] * blink * (.25 + .75 * key) * (.25 + .75 * uPlate); float a = 1.;
        #endif
        a *= uB.z; gl_FragColor = vec4(c * a, a);
      }` }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = clear ? 9 : 6; this.mesh.name = "dragon-swarm"; parent.add(this.mesh);
  }
  /** The ring's own swarm: middle, how wide, how strong, how high. */
  orbit(at: THREE.Vector3, wide: number, power: number, high: number, gain: number) { this.mesh.visible = power > .01 && gain > .01; const u = this.mesh.material.uniforms; (u.uA!.value as THREE.Vector4).set(at.x, at.y, at.z, wide); (u.uB!.value as THREE.Vector4).set(power, high, gain, 0); }
  set(o: AuraPose | null) { this.mesh.visible = !!o; if (!o) return; const u = this.mesh.material.uniforms; (u.uA!.value as THREE.Vector4).set(o.line, o.d, o.scale, o.seed); (u.uB!.value as THREE.Vector4).set(o.from, o.to, o.gain * (1 - o.dust), 0); u.uBoost!.value = o.swell * .6; }
}
