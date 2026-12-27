// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell-pearl.ts sha256 39618b46cbfc @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The bright pearl over the great bell (Claude, 24/12/2026, round 10; owner: "để 1 viên minh châu đẹp ở trên là được"). A real sphere with depth, not a drawn
 * disc: the eye's ray is bent as it enters and meets, one behind the other, three shells of nacre that turn against the bell at their own pace, a light that
 * wanders slowly inside, and a small crisp core; its skin carries a soft window of light, a breath of rose and jade, and a thin rim that splits the light.
 * Round it a fine halo of motes on slanting paths, wisps, and three ribbons of light that wind down and feed the dome; under it a low wreath of cloud scrolls.
 * Everything is a sum in the shader. Comments inside the shaders are written between stars only. */
import * as THREE from "three";
import { LIB, type Kit } from "../meteor/element-gather-kit";
import { hash, TAU } from "../light-skill-kit";
import { GOLD } from "./heaven-bell-forms";
import { LEAN, TALL } from "./heaven-bell-forms-shape";

/** Middle of the pearl over the top of the dome, its radius: the bell's own metres. */
export const PEARL_UP = 1.60, PEARL_R = .76;
const MOTES = 120;
/** The dome under the crown: how far it has sunk at a distance from the axis. */
const dome = (r: number) => -.056 * r ** 2.3, ease = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

/** Scrolls of cloud raised from the dome in a low wreath. Not leaned: the shader turns them with the bell and leans them afterwards. */
function wreath(): THREE.BufferGeometry {
  const pos: number[] = [], k: number[] = [], index: number[] = [];
  const scroll = (x0: number, z0: number, R: number, turn: number, hand: number, seed: number) => {
    const N = 56, M = 10, pts: [number, number][] = []; for (let i = 0; i <= N; i++) { const v = i / N, tail = Math.max(0, (.30 - v) / .30), a = turn + hand * (Math.max(0, v - .30) / .70) * TAU * 1.55, r = R * (1 - .80 * ease(Math.max(0, v - .30) / .70)); pts.push([x0 + r * Math.cos(a) + tail * tail * R * 1.9 * Math.cos(turn - hand * 1.25) + tail * R * .9 * Math.sin(turn) * hand, z0 + r * Math.sin(a) + tail * tail * R * 1.9 * Math.sin(turn - hand * 1.25) - tail * R * .9 * Math.cos(turn) * hand]); }
    const first = pos.length / 3; for (let i = 0; i <= N; i++) { const v = i / N, p = pts[i]!, q = pts[Math.min(N, i + 1)]!, o = pts[Math.max(0, i - 1)]!, l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, tx = (q[0] - o[0]) / l, tz = (q[1] - o[1]) / l, w = R * (.05 + .19 * Math.sin(Math.PI * Math.min(1, .06 + v * .80)) ** .8); for (let j = 0; j <= M; j++) { const a = j / M * TAU, x = p[0] - tz * Math.cos(a) * w, z = p[1] + tx * Math.cos(a) * w; pos.push(x, TALL + dome(Math.hypot(x, z)) + w * (.25 + .95 * Math.sin(a)) + .06 * R * v, z); k.push(j / M, v, seed); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = first + i * (M + 1) + j, b = a + 1, c = a + M + 1; index.push(a, c, b, b, c, c + 1); } };
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; scroll(1.06 * Math.cos(a), 1.06 * Math.sin(a), .34, a + 2.2, 1, i * 1.7); } for (let i = 0; i < 9; i++) { const a = (i + .5) / 9 * TAU; scroll(1.58 * Math.cos(a), 1.58 * Math.sin(a), .23, a + 2.6, -1, 20 + i * 2.3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aK", new THREE.Float32BufferAttribute(k, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** What floats round it: 0 a mote on its path, 1 a ribbon, 2 the glow behind it. */
function halo(): THREE.BufferGeometry {
  const pos: number[] = [], k: number[] = [], index: number[] = []; const quad = (make: (x: number, y: number) => void) => { const v = pos.length / 3; make(-1, -1); make(1, -1); make(1, 1); make(-1, 1); index.push(v, v + 1, v + 2, v, v + 2, v + 3); };
  quad((x, y) => { pos.push(x, y, 0); k.push(2, 0, 0); });
  for (let r = 0; r < 3; r++) { const N = 48, first = pos.length / 3; for (let i = 0; i <= N; i++) for (const s of [-1, 0, 1]) { pos.push(s, i / N, r); k.push(1, r, 0); } for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const a = first + i * 3 + j; index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } }
  for (let i = 0; i < MOTES; i++) quad((x, y) => { pos.push(x, y, i); k.push(0, hash(i * 3.7 + 1), hash(i * 7.3 + 2)); });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aK", new THREE.Float32BufferAttribute(k, 3)); g.setIndex(index); return g;
}

const NACRE = /* glsl */ `
  uniform float uSpin, uHeat, uLive, uGain, uShow; varying vec3 vN, vV;
  vec3 about(vec3 p, vec3 k, float t) { return p * cos(t) + cross(k, p) * sin(t) + k * dot(k, p) * (1. - cos(t)); }
  void main() {
    vec3 V = normalize(vV), n = normalize(vN); float f = clamp(dot(n, V), 0., 1.), T = uTime; vec3 d = refract(-V, n, .72); float b = dot(n, d), miss = sqrt(max(0., 1. - b * b));
    const vec3 AX = vec3(.301, .927, .222);
    /* its body: a warm dusk, so that what shines in it has something to shine out of */
    vec3 col = mix(vec3(.44, .255, .165), vec3(.215, .112, .070), smoothstep(.10, .95, f));
    /* three shells of nacre: silk drawn out along the turning, warped, one over the other; they turn against the bell, the inner ones faster */
    for (int k = 0; k < 3; k++) { float fk = float(k), rho = .95 - .24 * fk, disc = b * b - (1. - rho * rho); if (disc <= 0.) continue; vec3 q = about(n + d * (-b - sqrt(disc)), AX, -uSpin * (.8 + .5 * fk)); vec4 w = texture(uVol, q * .26 + .37 * fk + vec3(0., T * .012, 0.)); vec3 q2 = q + (w.rgb - .5) * vec3(.9, 1.5, .9); float lat = q2.y * 1.15 + .55 * (w.r - .5);
      float silk = texture(uVol, vec3(q2.x * .16, lat * .95 + .31 * fk, q2.z * .16)).r, fine = texture(uVol, vec3(q2.x * .30, lat * 2.5 + .17 * fk, q2.z * .30)).r, sheet = smoothstep(.36, .66, silk * .68 + fine * .32), crest = smoothstep(.60, .70, silk * .55 + fine * .45);
      float ph = lat * .85 + .24 * fk + .34 * (1. - f); vec3 orient = .5 + .5 * cos(6.2831853 * (ph + vec3(.00, .22, .52))); vec3 c = mix(vec3(1.02, .80, .60), vec3(.42, .38, .40) + .78 * orient, .50 + .32 * (1. - f)); float in_ = smoothstep(0., .16, disc); col = mix(col, c, in_ * sheet * (.52 - .10 * fk) * (.55 + .45 * smoothstep(0., .5, f))); col += vec3(1.15, 1.04, .92) * crest * in_ * (.30 - .05 * fk); }
    col = col * 1.06 + vec3(.95, .60, .36) * (.045 + .15 * exp(-miss * miss / .26)); /* it is lit from within, all of it */
    /* a light that wanders inside, and the core: small, crisp, white */
    vec3 lp = .46 * vec3(cos(-uSpin * .9), .45 * sin(T * .43), sin(-uSpin * .9)); vec3 m = n + d * dot(lp - n, d); float wander = exp(-dot(m - lp, m - lp) / .045); col += vec3(1.20, .78, .44) * wander * .34;
    float beat_ = 1. + .10 * sin(T * 2.1) + .06 * sin(T * 5.3); col += vec3(1.30, .84, .46) * exp(-miss * miss / .060) * .30 * beat_ + vec3(2.5, 2.35, 2.05) * exp(-miss * miss / .0055) * 1.25 * beat_;
    /* its skin: a dark breath inside the edge, a soft window of light, a small second one, the rim that splits */
    col *= 1. - .50 * smoothstep(.66, .36, f) * smoothstep(.08, .28, f); vec3 r = reflect(-V, n), L1 = normalize(vec3(-.60, .72, .34)); float w1 = dot(r, L1); vec3 U1 = normalize(cross(L1, vec3(0., 1., 0.))), W1 = cross(U1, L1); vec2 q1 = vec2(dot(r, U1), dot(r, W1)) / max(w1, .05); float win = step(.05, w1) * smoothstep(.70, .10, length(q1 * vec2(1., .70))); col += vec3(1.22, 1.16, 1.08) * win * win * (.42 + .40 * pow(1. - f, 2.)); col += vec3(1.3, 1.22, 1.1) * pow(max(0., dot(r, normalize(vec3(.55, .45, .70)))), 60.) * .45;
    float e = 1. - f; col += vec3(1.45 * pow(e, 3.0), 1.22 * pow(e, 3.7), 1.18 * pow(e, 4.6)) * .95 + vec3(.28, .92, .72) * exp(-pow((f - .26) / .07, 2.)) * .26 + vec3(1.15, .50, .60) * exp(-pow((f - .40) / .08, 2.)) * .22;
    col += vec3(1.15, .60, .16) * pow(max(0., -n.y * .8 + n.z * .25), 1.5) * .42; /* the gold below it shines up */
    col = col * uLive + vec3(1.6, 1.35, .95) * uHeat * (.35 + .65 * f); float a = clamp(f / max(fwidth(f), 1e-4), 0., 1.) * uShow; gl_FragColor = vec4(col * uGain * a, a);
  }`;

export class Pearl {
  readonly group = new THREE.Group(); readonly u: Record<string, THREE.IUniform>; private readonly ball: THREE.Mesh; private readonly soft: THREE.Mesh; private readonly ring: THREE.Mesh; readonly triangles: number;
  constructor(parent: THREE.Object3D, kit: Kit) {
    const f = (x: number) => x.toFixed(4), over = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;
    this.u = { uRamp: { value: kit.tone.ramp }, uNoise: kit.tone.grain, uVol: kit.vol, uTime: kit.tone.time, uSpin: { value: 0 }, uHeat: { value: 0 }, uLive: { value: 1 }, uGain: { value: 1 }, uShow: { value: 1 }, uAt: { value: new THREE.Vector3() }, uR: { value: 1 }, uFoot: { value: new THREE.Vector3() }, uSize: { value: 1.16 }, uTurn: { value: 0 }, uFeed: { value: 0 }, uHalo: { value: 1 }, uGrow: { value: 0 }, uPress: { value: 0 }, uTip: { value: new THREE.Vector2() }, uLoose: { value: 0 } };
    const g = new THREE.SphereGeometry(1, 72, 54), h = halo(), w = wreath();
    this.ball = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...over, uniforms: this.u, depthWrite: true, vertexShader: "uniform vec3 uAt; uniform float uR; varying vec3 vN, vV; void main() { vec4 w = vec4(uAt + position * uR, 1.); vN = position; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: LIB + NACRE })); this.ball.renderOrder = 13; this.ball.name = "bell-pearl";
    this.soft = new THREE.Mesh(h, new THREE.ShaderMaterial({ ...over, uniforms: this.u, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, vertexShader: /* glsl */ `
      attribute vec3 aK; uniform vec3 uAt, uFoot; uniform float uR, uSize, uTurn, uSpin, uFeed, uTime, uLoose; varying vec2 vQ; varying vec3 vK;
      float hash1(float x) { return fract(sin(x * 127.1 + 311.7) * 43758.5453); }
      /* a ribbon: it leaves the pearl at its waist, swings out, winds down and in to the wreath on the dome */
      vec3 way(float k, float v) { float a = k * 2.0944 + uTurn + 1.9 * v + .22 * sin(uTime * 1.3 + k * 2. - v * 4.), r = mix(uR * 1.03, .95 * uSize, smoothstep(.25, 1., v)) - uR * .30 * sin(3.14159 * v); vec3 end = uFoot + vec3(0., (@TALL - .04) * uSize, -@LEAN * @TALL * uSize), c = mix(uAt - vec3(0., .30 * uR, 0.), end, v); return c + vec3(cos(a) * r, .05 * uR * sin(a * 2. + uTime), sin(a) * r * .86); }
      void main() {
        vK = aK; vec3 rx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), ry = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), w;
        if (aK.x > 1.5) { vQ = position.xy * 3.4; w = uAt + (rx * vQ.x + ry * vQ.y) * uR; }
        else if (aK.x > .5) { float v = position.y; vQ = position.xy; vec3 p = way(aK.y, v), t = normalize(way(aK.y, v + .02) - p), s = normalize(cross(t, normalize(cameraPosition - p))); w = p + s * position.x * uR * (.10 + .10 * sin(3.14159 * pow(v, .8)) + .035 * sin(v * 9. - uTime * 2.6 + aK.y * 2.)) * (1. - .40 * smoothstep(.75, 1., v)); }
        else { float i = position.z, h1 = aK.y, h2 = aK.z, h3 = hash1(i * 1.9), r = uR * (1.22 + 1.05 * h1 * h1), tilt = (h2 - .5) * 2.2, a = h3 * 6.2832 - uSpin * (1.5 - .8 * h1) - uTime * .25, yaw = hash1(i * 2.7) * 6.2832; vec3 p = vec3(cos(a) * r, sin(a) * r * sin(tilt), sin(a) * r * cos(tilt)); p = vec3(p.x * cos(yaw) - p.z * sin(yaw), p.y, p.x * sin(yaw) + p.z * cos(yaw)); float s = uR * (.022 + .055 * pow(hash1(i * 5.1), 3.)); vQ = position.xy; w = uAt + p + (rx * position.x + ry * position.y) * s; }
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`.replaceAll("@TALL", f(TALL)).replaceAll("@LEAN", f(LEAN)), fragmentShader: LIB + GOLD.replaceAll("@LEAN", f(LEAN)) + /* glsl */ `
      uniform float uFeed, uHalo, uGain, uShow, uSpin, uLive, uHeat; varying vec2 vQ; varying vec3 vK;
      void main() {
        if (vK.x > 1.5) { /* glow: close to the skin, uneven, slow wisps in it */ float r = length(vQ), a = atan(vQ.y, vQ.x), n = textureLod(uNoise, vec2(a / 6.2831853 * 2. + .1, r * .10 - uTime * .035), 3.).r, n2 = textureLod(uNoise, vec2(a / 6.2831853 * 3. + uSpin * .05, r * .22 - uTime * .06), 2.).g; float g = exp(-max(0., r - .96) * 2.5) * (.55 + 1.1 * smoothstep(.36, .64, n)) + .28 * exp(-max(0., r - 1.) * 1.1) * smoothstep(.40, .70, n2); g *= smoothstep(3.3, 1.6, r) * smoothstep(.80, .98, r); vec3 c = mix(vec3(1.35, .66, .13), vec3(1.5, 1.22, .78), exp(-max(0., r - 1.) * 3.)) * g * .24 * (uLive + 1.4 * uHeat); gl_FragColor = vec4(c * uHalo * uGain * uShow, 0.); return; }
        if (vK.x > .5) { float v = vQ.y, x = abs(vQ.x), run = textureLod(uNoise, vec2(vK.y * .31 + vQ.x * .06, v * .34 - uTime * .30), 1.6).r * .6 + textureLod(uNoise, vec2(vK.y * .7 + vQ.x * .13, v * .8 - uTime * .55), 1.).r * .4, st = smoothstep(.40, .62, run + .10 * (1. - x)), on = smoothstep(uFeed * 1.12, uFeed * 1.12 - .14, v), body = smoothstep(1., .35, x) * smoothstep(0., .10, v) * smoothstep(1., .84, v) * on; float a = body * (.04 + .74 * st * st); vec3 c = gild(.34 + .50 * st + .40 * exp(-v * 6.) + .30 * exp(-x * x * 9.) * st); gl_FragColor = vec4(c * a * uGain * uShow, a * .72 * uShow); return; }
        float r2 = dot(vQ, vQ), tw = .45 + .55 * sin(uTime * (2. + 4. * vK.y) + vK.z * 40.), a = exp(-r2 * 5.5) * smoothstep(1., .5, r2) * tw * uHalo; gl_FragColor = vec4(mix(vec3(1.7, .95, .28), vec3(1.9, 1.75, 1.4), vK.z) * a * uGain * uShow * uLive, a * .3 * uShow);
      }` })); this.soft.renderOrder = 14; this.soft.name = "bell-pearl-halo";
    this.ring = new THREE.Mesh(w, new THREE.ShaderMaterial({ ...over, uniforms: this.u, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: true, vertexShader: /* glsl */ `
      attribute vec3 aK; uniform vec3 uFoot; uniform vec2 uTip; uniform float uSize, uTurn, uPress; varying vec3 vP, vN, vV, vK; varying float vR;
      void main() { float c = cos(uTurn), s = sin(uTurn); mat3 m = mat3(c, 0., s, 0., 1., 0., -s, 0., c); vec3 p = m * position, n = m * normal; vR = length(position.xz); p.z = p.z * .74 - @LEAN * p.y; n = normalize(vec3(n.x, n.y + @LEAN / .74 * n.z, n.z / .74)); p.y -= uPress * .75 / 1.; p.xz += uTip * p.y; vP = p; vN = n; vK = aK; vec4 w = vec4(uFoot + p * uSize, 1.); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`.replaceAll("@LEAN", f(LEAN)), fragmentShader: LIB + GOLD.replaceAll("@LEAN", f(LEAN)) + /* glsl */ `
      uniform float uGrow, uGain, uShow, uHeat; varying vec3 vP, vN, vV, vK; varying float vR; float still(vec2 p) { return textureLod(uNoise, p, 1.8).r; }
      void main() { vec3 V = normalize(vV), n = normalize(vN); if (dot(n, V) < 0.) n = -n; float u = vK.x, v = vK.y, e = uGrow * 2.9 - vR; if (e < 0.) discard; float run = smoothstep(.42, .66, still(vec2(u * .20 + vK.z * .37, v * 1.1 - uTime * .40)) * .6 + still(vec2(u * .5 + vK.z * .71, v * 2.0 - uTime * .75)) * .4), rim = pow(1. - clamp(dot(n, V), 0., 1.), 2.2);
        float L = shine(n, V, 1., vP) * 1.0 + .05 + .36 * exp(-vR * vR * .7) * max(0., n.y) + .50 * run + .42 * rim + .5 * uHeat * exp(-vR); L *= mix(1., gleam(vP, 7.), .5); L += .9 * exp(-e * 3.) * step(uGrow, .999); float al = smoothstep(0., .12, v) * smoothstep(0., .22, e) * uShow; gl_FragColor = vec4(gild(L) * uGain * al, al); }` })); this.ring.renderOrder = 11; this.ring.name = "bell-wreath";
    this.group.name = "bell-pearl"; this.group.visible = false; for (const m of [this.ball, this.soft, this.ring]) { m.frustumCulled = false; this.group.add(m); } parent.add(this.group); this.triangles = (g.index!.count + h.index!.count + w.index!.count) / 3;
  }
  /** `at`: its middle; `r`: its radius (world); `foot`, `size`, `turn`: the bell it feeds; `spin`: its own turning. */
  update(at: THREE.Vector3, r: number, foot: THREE.Vector3, size: number, turn: number, spin: number) { const u = this.u; (u.uAt!.value as THREE.Vector3).copy(at); u.uR!.value = r; (u.uFoot!.value as THREE.Vector3).copy(foot); u.uSize!.value = size; u.uTurn!.value = turn; u.uSpin!.value = spin; this.ring.visible = (u.uGrow!.value as number) > .001; }
}
