/** Energy dragon motion demo (06/12, DRAGON_REDO_ANALYSIS §2, §3 (b), §5). Dev-only: one straight tube mesh from
 * snout to tail, bent in the vertex shader along a 64-point path per dragon (DataTexture, parallel-transport frames,
 * bank in .w), drawn instanced in one call. The skin is the old lab stills, a stand-in to judge motion only. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createRenderer, placeCamera } from "../view/renderer";
import type { Quality } from "../app/contracts";
import { applyLook, buildField } from "./look";
import { createOpenGround } from "../view/open-ground";
import { THANH_THACH_AI } from "../content/data/stage-m0a";
import { createFormation } from "../view/fx/formation";
import type { DragonPath } from "./dragon-paths";
import { advanceHead, BODY_L, HERO, skillPlan, type SkillPlan } from "./dragon-skills-v3";

const params = new URLSearchParams(location.search);
const quality: Quality = params.get("q") === "medium" ? "medium" : "high";
const host = document.getElementById("ic-lab");
if (!host) throw new Error("Lab host missing");
const view = createRenderer(host, quality);
view.pinPixelRatio(Number(params.get("dpr") ?? 1));
const look = applyLook(view, { exposure: .72, bloom: .5 });
// v2 (06/12 notes): the game's real ground, bigger and thicker dragons, a full coil, a slower dive, a thin rim, tail spring.
// v3 (06/12 evening, DRAGON_MOTION_DESIGN): head paths from arcs/spirals per skill, no lateral sine, slow. ?v=1 / ?v=2 keep the old demos.
const VER = params.get("v") ?? "3", V2 = VER !== "1", V3 = VER === "3";
if (V2) view.layers.ground.add(createOpenGround(THANH_THACH_AI)); else buildField(view, { tint: "#7c848b", repeat: 6 });

const MAX = 32, SAMPLES = 64, STEP = 1 / 60, CENTRE = new THREE.Vector3(-2, 0, -5.5);
const STILLS = "/art-src/lab/firefly-sprint-2026-11-05/stills/skills/";

// ---------- Path texture: per dragon three rows (P + bank, T, N), 64 samples head → tail. ----------
const pathData = new Float32Array(SAMPLES * MAX * 3 * 4);
const pathTex = new THREE.DataTexture(pathData, SAMPLES, MAX * 3, THREE.RGBAFormat, THREE.FloatType);
pathTex.minFilter = pathTex.magFilter = THREE.NearestFilter; pathTex.needsUpdate = true;

// ---------- Tube geometry: s 0 (snout) → 1 (tail), ring angle 0 = back. ----------
const RINGS = 200, RADIAL = 28;
const base = new THREE.InstancedBufferGeometry();
{
  const pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= RADIAL; j++) pos.push(i / RINGS, (j / RADIAL) * 2 * Math.PI - Math.PI, 0);
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < RADIAL; j++) {
    const a = i * (RADIAL + 1) + j, b = a + RADIAL + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  base.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); base.setIndex(index);
}
const aParams = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); // rev, exit, cut, phase
const aShape = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); // length, row, amp, glow
aParams.setUsage(THREE.DynamicDrawUsage); aShape.setUsage(THREE.DynamicDrawUsage);
base.setAttribute("aParams", aParams); base.setAttribute("aShape", aShape);

const texLoader = new THREE.TextureLoader();
const tex = (name: string, wrap: THREE.Wrapping): THREE.Texture => {
  const t = texLoader.load(STILLS + name); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = wrap; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8; return t;
};
const uniforms = {
  uPath: { value: pathTex }, uTime: { value: 0 }, uThick: { value: V2 ? 1.5 : 1 }, uRim: { value: V2 ? 1 : 0 }, uTailFan: { value: 0 },
  uBody: { value: tex("energy-dragon-body.v2-try1.png", THREE.MirroredRepeatWrapping) },
  uHead: { value: tex("energy-dragon-head.v1-try2.png", THREE.ClampToEdgeWrapping) },
  uTail: { value: tex("energy-dragon-tail.v2-try3.png", THREE.ClampToEdgeWrapping) },
};
const material = new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  vertexShader: /* glsl */`
    uniform sampler2D uPath; uniform float uTime; uniform float uThick; uniform float uTailFan;
    attribute vec4 aParams; attribute vec4 aShape;
    varying float vS; varying float vAng; varying vec3 vN; varying vec3 vW; varying vec4 vP; varying float vGlow;
    vec4 fetchRow(float x, int row) {
      float fx = clamp(x, 0.0, 1.0) * 63.0; int i0 = int(floor(fx)); int i1 = min(i0 + 1, 63);
      return mix(texelFetch(uPath, ivec2(i0, row), 0), texelFetch(uPath, ivec2(i1, row), 0), fx - float(i0));
    }
    // Spine point at s: trail point + travelling wave (lateral) + small vertical wave 90° behind.
    vec3 spine(float s, out vec3 N, out vec3 B) {
      int r = int(aShape.y) * 3;
      vec4 P = fetchRow(s, r); vec3 T = normalize(fetchRow(s, r + 1).xyz); N = fetchRow(s, r + 2).xyz;
      N = normalize(N - T * dot(N, T));
      float c = cos(P.w), sn = sin(P.w); vec3 Bt = cross(T, N);
      N = N * c + Bt * sn; B = cross(T, N);
      float amp = aShape.z * aShape.x * (0.25 + 0.75 * smoothstep(0.0, 0.85, s));
      float ph = 6.2831853 * (2.0 * s - 0.8 * uTime) + aParams.w;
      return P.xyz + B * amp * sin(ph) + N * amp * 0.3 * cos(ph);
    }
    float radius(float s) {
      float r = mix(0.11, 0.42, smoothstep(0.0, 0.075, s));
      r -= 0.07 * exp(-pow((s - 0.145) / 0.035, 2.0));
      r *= mix(1.0, 0.05, smoothstep(0.32, 1.0, s));
      // Tail fan: a damped spring on the turn (uTailFan, rad) flares the last 15 % sideways.
      return r * min(aShape.x, 8.0) / 7.5 * uThick;
    }
    void main() {
      float s = position.x, ang = position.y;
      vec3 N, B, n1, b1;
      vec3 C = spine(s, N, B);
      vec3 T = normalize(spine(min(s + 0.008, 1.0), n1, b1) - spine(max(s - 0.008, 0.0), n1, b1));
      N = normalize(N - T * dot(N, T)); B = cross(T, N);
      float breath = 1.0 + 0.04 * sin(6.2831853 * (0.45 * uTime - 1.5 * s) + aParams.w);
      vec3 dir = N * cos(ang) + B * sin(ang);
      float fan = smoothstep(0.85, 1.0, s);
      vec3 w = C + dir * radius(s) * breath + B * fan * uTailFan * aShape.x * 0.06 * (s - 0.85) / 0.15;
      vS = s; vAng = ang; vN = dir; vW = w; vP = aParams; vGlow = aShape.w * (1.0 + 0.15 * sin(6.2831853 * (0.45 * uTime - 1.5 * s) + aParams.w));
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D uBody; uniform sampler2D uHead; uniform sampler2D uTail; uniform float uTime; uniform float uRim;
    varying float vS; varying float vAng; varying vec3 vN; varying vec3 vW; varying vec4 vP; varying float vGlow;
    void main() {
      float s = vS, v = abs(vAng) / 3.14159265;
      vec3 body = texture2D(uBody, vec2(s * 1.9, mix(0.06, 0.94, v))).rgb;
      float hx = clamp(s / 0.17, 0.0, 1.0);
      vec3 head = texture2D(uHead, vec2(mix(0.05, 0.98, hx), mix(0.12, 0.84, v))).rgb;
      float tx = clamp((s - 0.78) / 0.22, 0.0, 1.0);
      vec3 tail = texture2D(uTail, vec2(mix(0.0, 0.97, tx), 0.45 + (v - 0.5) * mix(0.62, 0.12, tx))).rgb;
      float wh = 1.0 - smoothstep(0.13, 0.18, s), wt = smoothstep(0.78, 0.84, s);
      vec3 col = mix(mix(body, head, wh), tail, wt);
      // Only the head goes HDR (> 1) so only the head blooms; the body stays ≤ 0.9.
      col *= mix(0.9, 1.9, wh);
      vec3 view = normalize(cameraPosition - vW);
      float ndv = abs(dot(normalize(vN), view));
      // v1: broad Fresnel (read as a milky shell). v2: a thin line only on the silhouette edge, masked by the skin.
      float skin = max(max(col.r, col.g), col.b);
      if (uRim > 0.5) col = max(col - 0.06, 0.0) * 1.07; // black point: the stills' dark haze no longer paints a shell
      float rim = uRim > 0.5 ? smoothstep(0.2, 0.0, ndv) * smoothstep(0.12, 0.45, skin) * 0.45 : pow(1.0 - ndv, 2.2) * 0.18;
      col += vec3(1.0, 0.8, 0.45) * rim;
      float rev = vP.x, ex = vP.y, cut = vP.z;
      float m = 1.0 - smoothstep(rev - 0.05, rev, s);
      m *= 1.0 - smoothstep(1.0 - ex * 1.06 - 0.05, 1.0 - ex * 1.06, s);
      m *= smoothstep(cut, cut + 0.04, s);
      float edge = (rev < 1.0 ? exp(-pow((s - rev + 0.025) / 0.02, 2.0)) : 0.0) + (ex > 0.0 ? exp(-pow((s - (1.0 - ex * 1.06) + 0.025) / 0.02, 2.0)) : 0.0);
      col += vec3(1.0, 0.85, 0.5) * edge * 0.8;
      gl_FragColor = vec4(col * m * vGlow, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const dragonsMesh = new THREE.Mesh(base, material);
dragonsMesh.frustumCulled = false; dragonsMesh.name = "energy-dragons"; view.layers.fx.add(dragonsMesh);

// ---------- Dragons on the CPU: head distance along a curve, trail-following body. ----------
interface Dragon {
  curve: THREE.CatmullRomCurve3; total: number; len: number; delay: number; cruise: number; stopAt: number;
  d: number; vel: number; phase: number; amp: number; glow: number; exitAt: number; sink: boolean; squeeze?: { at: number; centre: THREE.Vector3 };
  path?: DragonPath; born?: number; hitAt?: number;
}
let dragons: Dragon[] = [], mode = 1, time = 0, paused = false, last = 0, camMode = params.get("cam") ?? "play";
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const P = Array.from({ length: SAMPLES }, () => new THREE.Vector3()), T = P.map(() => new THREE.Vector3()), N = P.map(() => new THREE.Vector3());
const bank = new Float32Array(SAMPLES), tanScratch = new THREE.Vector3();
const v3 = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

function make(points: THREE.Vector3[], o: Partial<Dragon> = {}): Dragon {
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal"); curve.arcLengthDivisions = 400;
  const total = curve.getLength();
  return { curve, total, len: 7.5, delay: 0, cruise: 30, stopAt: Infinity, d: 0, vel: 0, phase: 0, amp: .08, glow: 1, exitAt: Infinity, sink: false, ...o };
}
/** Point on the trail at distance x; outside the curve, straight extrapolation along the end tangents. */
function trail(dr: Dragon, x: number, out: THREE.Vector3): THREE.Vector3 {
  if (dr.path) { dr.path.point(x, out); return out; }
  if (x <= 0) { dr.curve.getTangentAt(0, tanScratch); return dr.curve.getPointAt(0, out).addScaledVector(tanScratch, x); }
  if (x >= dr.total) { dr.curve.getTangentAt(1, tanScratch); return dr.curve.getPointAt(1, out).addScaledVector(tanScratch, x - dr.total); }
  dr.curve.getPointAt(x / dr.total, out);
  if (dr.squeeze && time > dr.squeeze.at) {
    // Squeeze: the coil near the foe tightens to 0.6 × its radius over 0.35 s.
    const k = THREE.MathUtils.smoothstep(time - dr.squeeze.at, 0, .35), c = dr.squeeze.centre;
    const dx = out.x - c.x, dz = out.z - c.z, near = 1 - THREE.MathUtils.smoothstep(Math.hypot(dx, dz), 2.4, 4.2);
    const f = 1 - .4 * k * near; out.x = c.x + dx * f; out.z = c.z + dz * f;
  }
  return out;
}

function setMode(n: number): void {
  if (V3) { setModeV3(n); return; }
  mode = n; time = 0; dragons = [];
  const rnd = mulberry(7 + n);
  if (n === 1) {
    // Corner to corner in ~0.85 s, 1.5–3 m high, two gentle S bends (turn radius ≥ 0.6 body length).
    dragons.push(make([v3(-19, 1.6, 6), v3(-11, 2.2, 2.5), v3(-4, 2.8, -2.5), v3(3, 2.2, -6), v3(10, 2.6, -11), v3(17, 3, -16)], { cruise: V2 ? 23 : 40, len: V2 ? 11 : 8, phase: .4 }));
  } else if (n === 2) {
    // Approach, then 1.75 turns around the foe (r 1.7 m) climbing 0.8 → 2.8 m in ~1.2 s, stop, squeeze to 0.6 ×.
    const c = FOE.clone(), pts = [v3(-14, 1.2, 2), v3(-8, 1, .5), v3(c.x - 3.2, .9, c.z + 1.2)];
    const a0 = Math.atan2(1.2, -3.2), turns = V2 ? 2 : 1.75;
    for (let i = 0; i <= 28; i++) {
      const k = i / 28, a = a0 - k * turns * Math.PI * 2, r = (V2 ? 1.35 : 1.7) + (1 - k) * .3 * (i < 3 ? 1 : 0);
      pts.push(v3(c.x + Math.cos(a) * r * (i === 0 ? 1.5 : 1), .8 + 2 * k, c.z + Math.sin(a) * r * (i === 0 ? 1.5 : 1)));
    }
    const dr = make(pts, { cruise: 17, len: V2 ? 12 : 9, amp: .06, phase: 1.1 });
    dr.stopAt = dr.total; dr.squeeze = { at: V2 ? 2.15 : 1.75, centre: c }; dr.exitAt = V2 ? 2.75 : 2.25; dragons.push(dr);
  } else if (n === 3) {
    // Six from the centre glow, log spiral 20° off radial, started 55 ms apart, phase and speed ±10 %.
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + .2, swirl = Math.tan(THREE.MathUtils.degToRad(15 + rnd() * 10)), pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const r = .4 + k * 2.1, th = a + swirl * Math.log(r / .4);
        pts.push(v3(CENTRE.x + Math.cos(th) * r, .6 + 1.8 * Math.min(1, k / 5) + (i % 2) * .4 * k / 8, CENTRE.z + Math.sin(th) * r));
      }
      dragons.push(make(pts, { delay: i * (.04 + rnd() * .03), cruise: 22 * (.9 + rnd() * .2), len: V2 ? 10 : 6.5, phase: rnd() * 6.28, amp: .07 + rnd() * .02 }));
    }
  } else {
    // Dragon sea: 24 at heights 0.5 / 2 / 4 m, alternate swirl, converge into the pearl and pour into it.
    for (let i = 0; i < 24; i++) {
      const layer = i % 3, h = [.5, 2, 4][layer]!, a = i / 24 * Math.PI * 2 + rnd() * .2, dir = i % 2 ? 1 : -1, pts: THREE.Vector3[] = [];
      const r0 = 11 + rnd() * 3;
      for (let k = 0; k <= 7; k++) {
        const t = k / 7, r = r0 * (1 - t) + .01, th = a + dir * .9 * Math.sin(t * Math.PI * .5) * (1 - t * .3);
        pts.push(v3(PEARL.x + Math.cos(th) * r, h + (PEARL.y - h) * THREE.MathUtils.smoothstep(t, .35, 1), PEARL.z + Math.sin(th) * r * .8));
      }
      dragons.push(make(pts, { delay: rnd() * .6, cruise: 16 * (.9 + rnd() * .2), len: (V2 ? 7 : 6) + rnd() * (V2 ? 1 : 1.5), phase: rnd() * 6.28, amp: .07 + rnd() * .03, glow: .8, sink: true }));
    }
  }
  foeMesh.visible = n === 2 || crowd > 0; pearl.visible = n === 4; v3Props.visible = false;
  for (const dr of dragons) { dr.d = 0; dr.vel = 0; }
  writeAll();
}

const fan = { x: 0, v: 0 };
function advance(dt: number): void {
  time += dt;
  // Tail-fan spring (k 60, ~12 % overshoot) chasing the bank at the tail: lags the turn and whips past it.
  const goal = -bank[SAMPLES - 8]! * .9;
  fan.v += ((goal - fan.x) * 60 - fan.v * 2 * .55 * Math.sqrt(60)) * dt; fan.x += fan.v * dt;
  if (V3) { advanceV3(dt); return; }
  for (const dr of dragons) {
    const tau = time - dr.delay;
    if (tau < 0) continue;
    if (tau < .1) { dr.d = -.35 * (1 - Math.cos(Math.PI * tau / .1)) / 2; dr.vel = 0; continue; } // 0.1 s draw-back
    // Smooth acceleration toward cruise; ease to a stop if this path ends in a hold (coil).
    let target = dr.cruise;
    if (dr.stopAt < Infinity) target *= Math.sqrt(THREE.MathUtils.clamp((dr.stopAt - dr.d) / 3, 0, 1));
    dr.vel += (target - dr.vel) * (1 - Math.exp(-dt / .12));
    dr.d += dr.vel * dt;
    if (dr.exitAt === Infinity && !dr.sink && dr.d >= dr.total) dr.exitAt = time;
  }
}

function writeAll(): void {
  uniforms.uTime.value = time;
  dragonsMesh.geometry.instanceCount = dragons.length;
  dragons.forEach((dr, row) => {
    const tau = time - dr.delay;
    const rev = THREE.MathUtils.clamp(tau / (V3 ? REVEAL_S : .4), 0, 1.06);
    const exit = dr.exitAt < Infinity ? THREE.MathUtils.clamp((time - dr.exitAt) / (V3 ? .7 : .4), 0, 1) : 0;
    const cut = dr.sink ? Math.max(0, (dr.d - dr.total) / dr.len) : 0;
    aParams.setXYZW(row, tau < 0 ? 0 : rev, exit, cut, dr.phase);
    aShape.setXYZW(row, dr.len, row, dr.amp, dr.glow * (V2 ? 1.4 : 1)); // v2: brighter on the light open ground
    for (let i = 0; i < SAMPLES; i++) trail(dr, dr.d - (i / (SAMPLES - 1)) * dr.len, P[i]!);
    for (let i = 0; i < SAMPLES; i++) {
      const s = i / (SAMPLES - 1), x = dr.d - s * dr.len;
      T[i]!.subVectors(trail(dr, x + .06, tmpA), trail(dr, x - .06, tmpB).clone()).normalize();
    }
    // Parallel transport from the head: start with world up, then carry the frame down the body (never flips).
    N[0]!.copy(up).addScaledVector(T[0]!, -up.dot(T[0]!));
    if (N[0]!.lengthSq() < 1e-4) N[0]!.set(1, 0, 0);
    N[0]!.normalize();
    for (let i = 1; i < SAMPLES; i++) N[i]!.copy(N[i - 1]!).addScaledVector(T[i]!, -N[i - 1]!.dot(T[i]!)).normalize();
    if (dr.path) v3Body(dr);
    // Bank from lateral curvature over a 1 m window: lean into the turn, ±50° at radius 0.6 body length.
    if (!dr.path) for (let i = 0; i < SAMPLES; i++) {
      const x = dr.d - (i / (SAMPLES - 1)) * dr.len;
      const t1 = trail(dr, x - .5, tmpA).clone(), t0 = trail(dr, x - .55, tmpB).clone();
      const d1 = t1.sub(t0).normalize();
      const t3 = trail(dr, x + .55, tmpA).clone(), t2 = trail(dr, x + .5, tmpB).clone();
      const d2 = t3.sub(t2).normalize();
      const side = tmpA.crossVectors(T[i]!, N[i]!);
      const curv = d2.sub(d1).dot(side) / 1.0;
      bank[i] = THREE.MathUtils.clamp(curv * .6 * dr.len * .873, -.873, .873);
    }
    for (let i = 0; i < SAMPLES; i++) {
      const o = ((row * 3) * SAMPLES + i) * 4, p = P[i]!, t = T[i]!, n = N[i]!;
      pathData[o] = p.x; pathData[o + 1] = p.y; pathData[o + 2] = p.z; pathData[o + 3] = bank[i]!;
      const ot = o + SAMPLES * 4, on = o + SAMPLES * 8;
      pathData[ot] = t.x; pathData[ot + 1] = t.y; pathData[ot + 2] = t.z;
      pathData[on] = n.x; pathData[on + 1] = n.y; pathData[on + 2] = n.z;
    }
  });
  pathTex.needsUpdate = true; aParams.needsUpdate = true; aShape.needsUpdate = true;
  uniforms.uTailFan.value = V2 ? fan.x : 0;
}

// ---------- Foe sample, pearl marker and the 200-foe perf crowd. ----------
const FOE = v3(0, 0, -6), PEARL = v3(-2, 2.2, -6);
const foeMesh = new THREE.Group(); view.layers.actors.add(foeMesh);
const pearl = new THREE.Mesh(new THREE.SphereGeometry(.35, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, .8) }));
pearl.position.copy(PEARL); view.layers.fx.add(pearl);
let crowd = 0;
const crowdParts: { mesh: THREE.InstancedMesh; transform: THREE.Matrix4 }[] = [];
async function loadFoe(): Promise<void> {
  const gltf = await new GLTFLoader().loadAsync("/art-src/lab/models/blight-wolf.glb");
  const root = gltf.scene; root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), f = 1.8 / Math.max(size.x, size.z);
  const norm = new THREE.Matrix4().makeScale(f, f, f);
  norm.setPosition(-(box.min.x + box.max.x) * f / 2, -box.min.y * f, -(box.min.z + box.max.z) * f / 2);
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const mesh = new THREE.InstancedMesh(o.geometry, mat, 201); mesh.frustumCulled = false; mesh.castShadow = true;
    crowdParts.push({ mesh, transform: new THREE.Matrix4().multiplyMatrices(norm, o.matrixWorld) }); foeMesh.add(mesh);
  });
}
function placeFoes(): void {
  const m = new THREE.Matrix4(), w = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  for (const p of crowdParts) {
    let n = 0;
    if (V3) for (const f of plan?.foes ?? []) { w.compose(tmpA.set(f.x, 0, f.z), q.setFromAxisAngle(up, Math.atan2(HERO.x - f.x, HERO.z - f.z)), sc.setScalar(1.1)); p.mesh.setMatrixAt(n++, m.multiplyMatrices(w, p.transform)); }
    else if (mode === 2) { w.compose(FOE, q.identity(), sc.setScalar(1.3)); p.mesh.setMatrixAt(n++, m.multiplyMatrices(w, p.transform)); }
    for (let i = 0; i < crowd; i++) {
      w.compose(tmpA.set((i % 20 - 9.5) * 1.8, 0, -16 + Math.floor(i / 20) * 2.1), q.identity(), sc.setScalar(1));
      p.mesh.setMatrixAt(n++, m.multiplyMatrices(w, p.transform));
    }
    p.mesh.count = n; p.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- v3: skill plans, slow head motion, birth mask, props (temporary stand-ins from the lab and game art). ----------
const REVEAL_S = 0.9, VFX = "/art-src/lab/vfx/";
let plan: SkillPlan | undefined;
const v3Props = new THREE.Group(); v3Props.visible = false; view.layers.fx.add(v3Props);
const pathLines = new THREE.Group(); pathLines.visible = false; view.layers.fx.add(pathLines);
interface Flip { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; cols: number; rows: number; frames: number; fps: number; at: number; loop: boolean; peak: number }
const atlas = (file: string): THREE.Texture => { const t = texLoader.load(VFX + file); t.colorSpace = THREE.SRGBColorSpace; return t; };
const planeGeo = new THREE.PlaneGeometry(1, 1);
function flip(file: string, cols: number, rows: number, frames: number, fps: number, size: number, ground: boolean, tint = "#ffffff", loop = false, peak = 1): Flip {
  const map = atlas(file); map.repeat.set(1 / cols, 1 / rows);
  const mat = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(tint), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(planeGeo, mat); mesh.scale.setScalar(size); if (ground) mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false; mesh.renderOrder = 2; v3Props.add(mesh);
  return { mesh, mat, cols, rows, frames, fps, at: Infinity, loop, peak };
}
function showFlip(f: Flip, age: number, fade = 1): void {
  const n = Math.floor(age * f.fps), alive = age >= 0 && (f.loop || n < f.frames);
  f.mesh.visible = alive && fade > 0.01; if (!alive) return;
  const i = f.loop ? n % f.frames : n, c = i % f.cols, r = Math.floor(i / f.cols);
  f.mat.map!.offset.set(c / f.cols, 1 - (r + 1) / f.rows); f.mat.opacity = fade * f.peak;
}
// Seal (tai-chi stand-in: light formation), sky gate (wind formation + cloud puffs), pearl, impact ring, pillars, head glows.
const seal = createFormation({ element: "light", radiusM: 3.2 }); v3Props.add(seal.group);
const gate = createFormation({ element: "wind", radiusM: 5 }); v3Props.add(gate.group);
const clouds: THREE.Sprite[] = [];
for (let i = 0; i < 6; i++) {
  const m = new THREE.SpriteMaterial({ map: atlas(`cloud-puffs/cloud0${1 + i % 4}.png`), transparent: true, depthWrite: false, opacity: 0 });
  const sp = new THREE.Sprite(m); sp.scale.setScalar(6 + (i % 3)); clouds.push(sp); v3Props.add(sp);
}
const pearlFlip = flip("dragon/dragon-pearl-loop.atlas.png", 8, 8, 48, 24, 2.6, false, "#ffffff", true, .9);
const burst = flip("light/light-big-burst.atlas.png", 8, 4, 32, 14, 8.5, false, "#ffe2a0", false, .9);
const ring = flip("light/light-ground-impact.atlas.png", 8, 4, 32, 14, 8, true, "#ffe7b0", false, .9);
const pillars = [0, 1, 2].map(() => flip("light/light-column-strike-w2.atlas.png", 8, 4, 32, 12, 1, false, "#fff2c0", false, .95));
const glows = Array.from({ length: 3 }, () => flip("dragon/dragon-pearl-loop.atlas.png", 8, 8, 48, 24, 3.2, true, "#ffffff", true, .5));
let hero: THREE.Object3D | undefined;
async function loadHero(): Promise<void> {
  const g = await new GLTFLoader().loadAsync("/art-src/lab/models/hero-royal-r1-rig.glb");
  const box = new THREE.Box3().setFromObject(g.scene), f = 1.85 / (box.max.y - box.min.y);
  g.scene.scale.setScalar(f); g.scene.position.set(HERO.x, -box.min.y * f, HERO.z); g.scene.rotation.y = Math.PI;
  hero = g.scene; view.layers.actors.add(hero);
}

function setModeV3(n: number): void {
  mode = n; time = 0; plan = skillPlan(n);
  dragons = plan.dragons.map((sd, i) => {
    const born = sd.path.marks.get("born")!, total = sd.path.marks.get("hit")!;
    return { curve: undefined as unknown as THREE.CatmullRomCurve3, total, len: BODY_L, delay: sd.delay, cruise: 0, stopAt: Infinity,
      d: born, vel: sd.path.speedAt(born), phase: i * 1.7, amp: 0, glow: 1, exitAt: Infinity, sink: true, path: sd.path, born };
  });
  pathLines.clear();
  plan.dragons.forEach(sd => {
    const born = sd.path.marks.get("born")!, pts: THREE.Vector3[] = [], hidden: THREE.Vector3[] = [];
    for (let x = 0; x <= sd.path.total; x += .2) { const q = sd.path.point(x, new THREE.Vector3()) as THREE.Vector3; (x <= born ? hidden : pts).push(new THREE.Vector3(q.x, .1, q.z)); }
    // Top-view path drawing: a flat tube (lines are 1 px on Metal), dashed-dim for the hidden birth stretch.
    const line = (p: THREE.Vector3[], c: string, o: number) => {
      if (p.length < 2) return;
      const l = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), p.length * 2, o < 1 ? .07 : .12, 4), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false }));
      l.renderOrder = 9; pathLines.add(l);
    };
    line(pts, sd.tint, 1); line(hidden, "#ffffff", .35);
  });
  foeMesh.visible = true; pearl.visible = false; v3Props.visible = true;
  seal.group.visible = !!plan.seal; gate.group.visible = !!plan.gate;
  if (plan.seal) { seal.group.position.set(plan.seal.x, plan.seal.y, plan.seal.z); seal.open(0, .4); }
  if (plan.gate) { gate.group.position.set(plan.gate.x, plan.gate.y, plan.gate.z); gate.open(0, .5); }
  for (const f of [burst, ring, ...pillars]) f.at = Infinity;
  writeAll();
}
function advanceV3(dt: number): void {
  for (const dr of dragons) {
    if (time - dr.delay < 0) continue;
    [dr.d, dr.vel] = advanceHead(dr.path!, dr.d, dr.vel, dt);
    if (dr.hitAt === undefined && dr.d >= dr.total) { dr.hitAt = time; dr.exitAt = time; onHit(dragons.indexOf(dr)); }
  }
}
function onHit(i: number): void {
  if (!plan) return;
  if (plan.pearl && burst.at === Infinity) { burst.at = time; burst.mesh.position.set(plan.pearl.x, plan.pearl.y, plan.pearl.z); }
  if (plan.ring && ring.at === Infinity) { ring.at = time; ring.mesh.position.set(plan.ring.x, .06, plan.ring.z); }
  const p = plan.pillars?.[i], f = pillars[i];
  if (p && f) { f.at = time; f.mesh.scale.set(6, 10.7, 1); f.mesh.position.set(p.x, 5.2, p.z); }
}
/** Body: breathing ripple ≤ 0.2 m (sideways, grows toward the tail) and a 0.4 m vertical swell at 0.25 Hz; fixed bank. */
function v3Body(dr: Dragon): void {
  const w = 2 * Math.PI * .25 * time;
  for (let i = 0; i < SAMPLES; i++) {
    const s = i / (SAMPLES - 1), x = dr.d - s * dr.len, side = tmpA.crossVectors(T[i]!, up);
    if (side.lengthSq() > 1e-4) P[i]!.addScaledVector(side.normalize(), .15 * s * Math.sin(w + Math.PI * s + dr.phase));
    P[i]!.y += .2 * Math.sin(w - Math.PI * s + dr.phase);
    bank[i] = dr.path!.bankAt(x);
  }
}
function updateV3Props(): void {
  if (!plan) return;
  const lastHit = Math.max(...dragons.map(d => d.hitAt ?? -1)), allHit = dragons.every(d => d.hitAt !== undefined);
  if (plan.seal) { if (allHit && time - lastHit > .3) seal.close(lastHit + .3, .9); seal.sample(time); }
  if (plan.gate) {
    gate.sample(time);
    clouds.forEach((c, i) => {
      const a = i / clouds.length * Math.PI * 2 + time * .08, r = 5.2 + (i % 2) * 1.2;
      c.position.set(plan!.gate!.x + Math.cos(a) * r, plan!.gate!.y + .4 * Math.sin(i), plan!.gate!.z + Math.sin(a) * r * .9);
      c.material.opacity = .55 * THREE.MathUtils.smoothstep(time, 0, .6) * (allHit ? 1 - THREE.MathUtils.smoothstep(time - lastHit, 0, 1) : 1);
    });
    if (allHit && time - lastHit > .2) gate.close(lastHit + .2, 1);
  }
  clouds.forEach(c => { c.visible = false; }); // cloud01-04 sprites render as grey tiles here; gate = wind formation only
  if (!plan.gate) gate.group.visible = false;
  if (!plan.seal) seal.group.visible = false;
  if (plan.pearl) {
    const rise = THREE.MathUtils.smoothstep(time, 0, .6), popped = burst.at < Infinity && time - burst.at > .08;
    pearlFlip.mesh.position.set(plan.pearl.x, .4 + (plan.pearl.y - .4) * rise, plan.pearl.z); pearlFlip.mesh.quaternion.copy(view.camera.quaternion);
    showFlip(pearlFlip, time, popped ? 0 : rise);
  } else pearlFlip.mesh.visible = false;
  burst.mesh.quaternion.copy(view.camera.quaternion); showFlip(burst, time - burst.at);
  showFlip(ring, time - ring.at);
  for (const f of pillars) { f.mesh.quaternion.copy(view.camera.quaternion); showFlip(f, time - f.at); }
  // Ground light under each head: stronger when the head is low, shown once the head is revealed.
  glows.forEach((g, i) => {
    const dr = dragons[i];
    if (!dr || time < dr.delay || dr.hitAt !== undefined) { g.mesh.visible = false; return; }
    const h = trail(dr, dr.d, tmpB), k = (1 - THREE.MathUtils.smoothstep(h.y, 1, 8)) * THREE.MathUtils.smoothstep(time - dr.delay, 0, REVEAL_S);
    g.mesh.position.set(h.x, .07, h.z); g.mat.color.set(plan!.dragons[i]!.tint); showFlip(g, time + i * .3, .25 + .75 * k);
  });
}

function mulberry(seed: number): () => number {
  return () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function camera(): void {
  if (camMode === "neck" && dragons[0]) {
    // Close look at the neck (s ≈ 0.18) from the outside of the bend, ~7 m away.
    const dr = dragons[0], neck = trail(dr, dr.d - .18 * dr.len, new THREE.Vector3());
    const out = neck.clone().sub(mode === 2 ? FOE : CENTRE).setY(0).normalize();
    view.camera.position.copy(neck).addScaledVector(out, 6.5).add(tmpA.set(0, 3.2, 0));
    view.camera.lookAt(neck); view.camera.updateMatrixWorld(true);
  } else if (camMode === "top") {
    view.camera.position.set(-2, 64, -5.5 + 1e-3); view.camera.up.set(0, 0, -1); view.camera.lookAt(-2, 0, -5.5); view.camera.updateMatrixWorld(true);
  } else placeCamera(view.camera, 55, 51, -2, -4.5);
}
function frame(dt: number): void {
  // Fixed-step clock: the same inputs always give the same frames.
  let left = dt;
  while (left > 1e-6) { const h = Math.min(STEP, left); advance(h); left -= h; }
  writeAll(); placeFoes(); camera(); if (V3) updateV3Props();
  pathLines.visible = camMode === "top";
  pearl.scale.setScalar(1 + .08 * Math.sin(time * 5));
  view.render(dt);
}
function loop(now: number): void {
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
  if (api.ready && !paused) frame(dt);
  requestAnimationFrame(loop);
}
const api = {
  ready: false, renderer: view.stage.renderer,
  mode: (n: number) => { setMode(n); placeFoes(); },
  crowd: (n: number) => { crowd = Math.max(0, Math.min(200, n)); foeMesh.visible = mode === 2 || crowd > 0; placeFoes(); },
  cam: (c: string) => { camMode = c; },
  pause: (v: boolean) => { paused = v; },
  step: (dt: number) => { if (!paused) throw new Error("Pause before stepping"); frame(dt); },
  state: () => ({ mode, time, dragons: dragons.length, draws: view.stage.renderer.info.render.calls, tris: view.stage.renderer.info.render.triangles,
    heads: dragons.map(d => +d.d.toFixed(2)), cam: camMode,
    v3: V3 ? dragons.map(d => ({ born: d.born, total: d.total, hitAt: d.hitAt, vel: +d.vel.toFixed(2), minR: +d.path!.minRadius((d.born ?? 0) + .6).toFixed(2) })) : undefined }),
  /** Mean and p95 CPU+GPU ms per frame (gl.finish) over n fixed steps. */
  bench: (n = 120) => {
    const gl = view.stage.renderer.getContext(), times: number[] = [];
    for (let i = 0; i < n; i++) { const t0 = performance.now(); frame(1 / 60); gl.finish(); times.push(performance.now() - t0); }
    times.sort((a, b) => a - b);
    return { mean: times.reduce((a, b) => a + b, 0) / n, p95: times[Math.floor(n * .95)] };
  },
};
declare global { interface Window { __dragon?: typeof api } }
window.__dragon = api;
await Promise.all([look.ready, loadFoe(), V3 ? loadHero() : Promise.resolve()]);
setMode(Number(params.get("mode") ?? 1)); placeFoes();
api.ready = true; frame(0); requestAnimationFrame(loop);
const NAMES = V3 ? ["", "Twin Dragons", "Returning Dragons", "Patrol of Dragons"] : ["", "Dive", "Coil", "Burst ×6", "Dragon sea ×24"];
window.addEventListener("keydown", e => {
  const n = Number(e.key);
  if (n >= 1 && n <= (V3 ? 3 : 4)) setMode(n), placeFoes();
  if (e.key === "t" || e.key === "T") camMode = camMode === "top" ? "play" : "top";
  if (e.code === "Space") { e.preventDefault(); setMode(mode); placeFoes(); }
  if (e.key === "c") camMode = camMode === "play" ? "neck" : "play";
});
if (params.get("ui") !== "0") {
  const panel = document.createElement("aside"); panel.textContent = "ENERGY DRAGON · motion demo";
  for (let n = 1; n <= NAMES.length - 1; n++) { const b = document.createElement("button"); b.textContent = `${NAMES[n]} · ${n}`; b.onclick = () => { setMode(n); placeFoes(); }; panel.append(b); }
  if (V3) { const t = document.createElement("button"); t.textContent = "Top view · T"; t.onclick = () => { camMode = camMode === "top" ? "play" : "top"; }; panel.append(t); }
  const c = document.createElement("button"); c.textContent = "Neck cam · C"; c.onclick = () => { camMode = camMode === "play" ? "neck" : "play"; }; panel.append(c);
  document.body.append(panel);
}
window.addEventListener("pagehide", () => view.dispose(), { once: true });
