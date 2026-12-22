/** Energy dragon body as a code-built tube (07/12 round 3: reference proportions, dorsal spikes, fringes, tail plume; was round 2, dev-only lab, never built). Scope: Travel phase only
 * (dragon-PHASES.md phase 3, flying S-curve). Shape is code: smooth radius profile r(s), tube along the head's trail with
 * parallel-transport frames banked ±25° through turns; scales mapped length-wise by ∫ds/r so they stay square.
 * Look (target side.v6-try1): gold-ivory qi on dark. scales.v2 rims (gold saturation) → bright emissive lines, interiors
 * dark translucent; edge-glow Fresnel rim ≤0.9; one HDR accent = thin core line at the shoulders s 0.18–0.25.
 * Head: the b3 Blender rig's head (triangles skinned to the "head" bone, bind pose) with the same qi shader.
 * Legs: 4 tapered code limbs with 4 claw spikes, folded back. Mane locks s 0.02–0.14, whiskers, tail tuft: ribbons.
 * URL: ?cam=play|side&t=<s>&pause=1 ; window.__lab.set(t), .cam(name), .ready */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createRenderer, placeCamera } from "../view/renderer";
import { applyLook, LAB_ASSETS } from "./look";

const params = new URLSearchParams(location.search);
const host = document.getElementById("ic-lab");
if (!host) throw new Error("Lab host missing");
const view = createRenderer(host, "high");
view.pinPixelRatio(Number(params.get("dpr") ?? 1));
applyLook(view, { exposure: 0.8, bloom: 0.45, shadows: false, env: 0.15, sun: 0.4 });
view.scene.fog = null;
view.scene.background = new THREE.Color("#07090c");
// Dark night ground for this lab (no bright cobble, no formation prop).
const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: "#0b0e12", roughness: 0.95 }));
groundMesh.rotation.x = -Math.PI / 2; view.layers.ground.add(groundMesh);

const ART = LAB_ASSETS + "vfx/dragon-vfx/";
const L = 24, R = 0.5, RINGS = 240, RADIAL = 40, SPEED = 5.5, HOVER = 4.5;
const SCALES_AROUND = 4.5; // r4: tiles around the girth (≈27 scales, ~10 rows on the visible side)
const RS_ = R / 0.9; // r3 → r4 length scale for absolute-metre parts
const GOLD = new THREE.Color(1.0, 0.55, 0.16);

// ---------- Radius profile: neck 0.8R → shoulders 1.0R at s 0.2 → slow taper to 0.1R at the tail. No bumps. ----------
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Round 3 (reference side.v6): even cylinder. Neck 0.85R → 1.0R by s 0.08, constant to 0.65, long smooth taper to 0.15R.
export function radius(s: number): number {
  if (s < 0.65) return R * (0.85 + 0.15 * smooth(0, 0.08, s) - 0.3 * (1 - smooth(0, 0.03, s))); // last 3% tucks inside the skull
  const t = (s - 0.65) / 0.35;
  return R * (1 - 0.85 * (0.4 * t + 0.6 * t * t * (3 - 2 * t)));
}
// Length-wise tile coordinate: one tile spans the same length as its width around the girth → square scales everywhere.
const U = new Float32Array(RINGS + 1);
for (let i = 1; i <= RINGS; i++) { const s = (i - 0.5) / RINGS; U[i] = U[i - 1]! + (L / RINGS) / (2 * Math.PI * radius(s) / SCALES_AROUND); }

// ---------- Head path: a flying S-curve (travel), analytic so any time is exact. ----------
const headAt = (d: number, out: THREE.Vector3): THREE.Vector3 =>
  out.set(-14 + d * 0.8, HOVER + 0.9 * Math.sin(d * 0.2), -5 + 5.5 * Math.sin(d * 0.26));

// ---------- Geometry (rebuilt on CPU each frame). ----------
const geo = new THREE.BufferGeometry();
const nV = (RINGS + 1) * (RADIAL + 1);
const pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), uv = new Float32Array(nV * 2), tile = new Float32Array(nV), down = new Float32Array(nV);
{
  const idx: number[] = [];
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < RADIAL; j++) {
    const a = i * (RADIAL + 1) + j, b = a + RADIAL + 1; idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  geo.setIndex(idx);
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= RADIAL; j++) { const k = i * (RADIAL + 1) + j; uv[k * 2] = i / RINGS; uv[k * 2 + 1] = j / RADIAL; tile[k] = U[i]!; }
}
geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
geo.setAttribute("aTile", new THREE.BufferAttribute(tile, 1));
geo.setAttribute("aDown", new THREE.BufferAttribute(down, 1).setUsage(THREE.DynamicDrawUsage));

const P: THREE.Vector3[] = [], T: THREE.Vector3[] = [], N: THREE.Vector3[] = [], B: THREE.Vector3[] = [];
const bank = new Float32Array(RINGS + 1);
for (let i = 0; i <= RINGS; i++) { P.push(new THREE.Vector3()); T.push(new THREE.Vector3()); N.push(new THREE.Vector3()); B.push(new THREE.Vector3()); }
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const BANK_MAX = THREE.MathUtils.degToRad(25);

function buildBody(dHead: number): void {
  for (let i = 0; i <= RINGS; i++) headAt(dHead - L * (i / RINGS), P[i]!);
  for (let i = 0; i <= RINGS; i++) T[i]!.subVectors(P[Math.max(0, i - 1)]!, P[Math.min(RINGS, i + 1)]!).normalize(); // head-ward
  N[0]!.copy(UP).addScaledVector(T[0]!, -UP.dot(T[0]!)).normalize();
  for (let i = 1; i <= RINGS; i++) {
    const axis = tmp.crossVectors(T[i - 1]!, T[i]!); const sn = axis.length();
    N[i]!.copy(N[i - 1]!);
    if (sn > 1e-6) N[i]!.applyAxisAngle(axis.multiplyScalar(1 / sn), Math.asin(Math.min(1, sn)));
    N[i]!.addScaledVector(T[i]!, -N[i]!.dot(T[i]!)).normalize();
  }
  for (let i = 0; i <= RINGS; i++) B[i]!.crossVectors(T[i]!, N[i]!);
  // Bank into turns: roll about T by the horizontal turn rate (smoothed), capped at ±25°.
  const ds = L / RINGS;
  for (let i = 0; i <= RINGS; i++) {
    const a = T[Math.max(0, i - 2)]!, b = T[Math.min(RINGS, i + 2)]!;
    const turn = (a.x * b.z - a.z * b.x) / (ds * (Math.min(RINGS, i + 2) - Math.max(0, i - 2)));
    bank[i] = THREE.MathUtils.clamp(turn * 7, -BANK_MAX, BANK_MAX);
  }
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < RINGS; i++) bank[i] = (bank[i - 1]! + 2 * bank[i]! + bank[i + 1]!) / 4;
  for (let i = 0; i <= RINGS; i++) { N[i]!.applyAxisAngle(T[i]!, bank[i]!); B[i]!.crossVectors(T[i]!, N[i]!); }
  for (let i = 0; i <= RINGS; i++) {
    const s = i / RINGS, r = radius(s);
    for (let j = 0; j <= RADIAL; j++) {
      const a = (j / RADIAL) * Math.PI * 2, k = i * (RADIAL + 1) + j; // a = 0 → back (N)
      tmp2.copy(N[i]!).multiplyScalar(Math.cos(a)).addScaledVector(B[i]!, Math.sin(a));
      nor[k * 3] = tmp2.x; nor[k * 3 + 1] = tmp2.y; nor[k * 3 + 2] = tmp2.z;
      pos[k * 3] = P[i]!.x + tmp2.x * r; pos[k * 3 + 1] = P[i]!.y + tmp2.y * r; pos[k * 3 + 2] = P[i]!.z + tmp2.z * r;
      down[k] = -Math.cos(a);
    }
  }
  geo.attributes.position!.needsUpdate = true; geo.attributes.normal!.needsUpdate = true; geo.attributes.aDown!.needsUpdate = true;
  geo.computeBoundingSphere();
}

// ---------- Qi materials. ----------
const loader = new THREE.TextureLoader();
const tex = (f: string, repeat = true): THREE.Texture => {
  const t = loader.load(ART + f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; return t;
};
const scalesTex = tex("body-tile/scales.v2.png"), bellyTex = tex("body-tile/belly.v2.png"), edgeTex = tex("body-tile/edge-glow.v1.png");
// Shared GLSL: scale tile → emissive (gold rims bright, interiors dark translucent), Fresnel rim from edge-glow.
const QI_GLSL = /* glsl */`
  uniform sampler2D uScales; uniform sampler2D uBelly; uniform sampler2D uEdge; uniform vec3 uGold;
  vec3 qiSkin(vec3 t, float rimGain, float inGain) {
    float sat = (t.r - t.b) / max(t.r, .01), lum = dot(t, vec3(.299, .587, .114));
    float rimM = smoothstep(.45, .75, sat);
    vec3 rimC = vec3(1., .62, .2);                         // r4: orange-gold rims (#ffb347)
    vec3 inC = vec3(.26, .11, .025);                          // dark translucent amber-brown interior
    return rimC * rimM * rimGain + inC * lum * (1. - rimM) * inGain;
  }
  vec3 qiRim(float fres, float edge) { return min(vec3(1., .66, .26) * (.55 + .45 * edge) * fres * 1.5, vec3(.9)); }`;
const qiUniforms = { uScales: { value: scalesTex }, uBelly: { value: bellyTex }, uEdge: { value: edgeTex }, uGold: { value: GOLD } };
const uniforms = { ...qiUniforms, uAround: { value: SCALES_AROUND }, uTime: { value: 0 } };
const premul = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const shell = new THREE.Mesh(geo, new THREE.ShaderMaterial({
  uniforms, ...premul,
  vertexShader: /* glsl */`
    attribute float aDown; attribute float aTile; varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vDown; varying float vTile;
    void main() { vUv = uv; vTile = aTile; vDown = aDown; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`
    ${QI_GLSL}
    uniform float uAround; uniform float uTime;
    varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vDown; varying float vTile;
    void main() {
      float s = vUv.x;
      vec2 st = vec2(vUv.y * uAround, -vTile);               // rows stack along the body, arcs toward the tail
      vec3 sk = qiSkin(texture2D(uScales, st).rgb, .85, .4);
      vec3 be = qiSkin(texture2D(uBelly, vec2(vUv.y * 4.0, -vTile)).rgb, .9, .8);
      float bellyW = smoothstep(.45, .8, vDown);
      vec3 skin = mix(sk, be, bellyW);
      vec3 V = normalize(cameraPosition - vW); float ndv = abs(dot(normalize(vN), V));
      float fres = pow(1.0 - ndv, 2.2);
      float edge = texture2D(uEdge, vec2(vTile * .25, clamp(1.0 - fres, .02, .98))).r;
      vec3 rim = qiRim(fres, edge);
      // Thin HDR outline at the silhouette only (the reference reads by its glowing outline); no shoulder blob.
      float line = smoothstep(.12, .2, 1.0 - ndv) * 0.0 + smoothstep(.78, .9, 1.0 - ndv) * (1.0 - smoothstep(.97, 1.0, 1.0 - ndv));
      vec3 coreC = vec3(1.0, .72, .3) * line * .9;
      float tailDim = 1.0 - .25 * smoothstep(.7, 1.0, s);   // dim, never cut
      float a = clamp(.55 + .35 * fres, 0.0, .9);
      vec3 col = min(skin * tailDim + rim, vec3(.9)) + coreC;
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`,
}));
shell.frustumCulled = false; shell.renderOrder = 2;
view.scene.add(shell);

// Generic qi material for head and legs: object-space triplanar scales + the same rim.
function qiMeshMat(tileM: number, rimGain: number, ivoryY = 1e9, ivory = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...qiUniforms, uTileM: { value: tileM }, uRimGain: { value: rimGain }, uIvoryY: { value: ivoryY }, uIvory: { value: ivory } }, ...premul, side: THREE.FrontSide,
    vertexShader: /* glsl */`
      varying vec3 vO; varying vec3 vON; varying vec3 vN; varying vec3 vW;
      void main() { vO = position; vON = normal; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      ${QI_GLSL}
      uniform float uTileM; uniform float uRimGain; uniform float uIvoryY; uniform float uIvory;
      varying vec3 vO; varying vec3 vON; varying vec3 vN; varying vec3 vW;
      void main() {
        vec3 w = abs(normalize(vON)); w = pow(w, vec3(4.)); w /= (w.x + w.y + w.z);
        vec3 p = vO / uTileM;
        vec3 t = texture2D(uScales, p.zy).rgb * w.x + texture2D(uScales, p.zx).rgb * w.y + texture2D(uScales, p.xy).rgb * w.z;
        vec3 V = normalize(cameraPosition - vW); float ndv = abs(dot(normalize(vN), V));
        float fres = pow(1.0 - ndv, 2.2);
        float iv = max(uIvory, smoothstep(uIvoryY, uIvoryY + .25, vO.y));
        vec3 col = min(qiSkin(t, .9, .45) * (1. - .6 * iv) + qiRim(fres, .8) * uRimGain + vec3(.9, .82, .66) * iv * (.45 + .45 * fres), vec3(.9));
        gl_FragColor = vec4(col, clamp(.5 + .35 * fres + .3 * iv, 0., .9));
        #include <colorspace_fragment>
      }`,
  });
}

// ---------- Legs: tapered limb tubes + 4 claw spikes, folded back along the body. Local frame: x = tail-ward, y = up (N), z = outward. ----------
const legMat = qiMeshMat(0.1, 1.1); legMat.side = THREE.DoubleSide; // one side is a mirrored basis
function limbGeometry(pts: THREE.Vector3[], r0: number, r1: number, swell = 1): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts), TS = 24, RS = 12;
  const g = new THREE.TubeGeometry(curve, TS, 1, RS, false), p = g.attributes.position!, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= TS; i++) {
    const u = i / TS; curve.getPointAt(u, c); const r = r0 + (r1 - r0) * u + swell * 0.3 * r0 * Math.exp(-(((u - 0.18) / 0.2) ** 2)) + swell * 0.1 * r0 * Math.exp(-(((u - 0.55) / 0.1) ** 2)); // thigh mass + forearm swell
    for (let j = 0; j <= RS; j++) { const k = i * (RS + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); }
  }
  g.computeVertexNormals(); return g;
}
interface Leg { g: THREE.Group; s: number; side: number; elbow: THREE.Vector3; heel: THREE.Vector3 }
const legs: Leg[] = [];
const clawMat = qiMeshMat(0.1, 1, 1e9, 0.85); clawMat.side = THREE.DoubleSide;
// Reference pose: front leg — thigh down-back, forearm forward, claws forward; hind leg — thigh down-forward, shin back, foot tail-ward.
for (const [s, front] of [[0.14, true], [0.52, false]] as [number, boolean][]) for (const side of [1, -1]) {
  const g = new THREE.Group(); g.matrixAutoUpdate = false;
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x * R, y * R, z * R);
  // r4: longer limbs — thigh (hip→elbow/knee), forearm/shin, wrist, long foot.
  const pts = front ? [V(0.1, -0.2, 0.55), V(0.85, -1.6, 0.85), V(0.0, -2.25, 0.9), V(-1.1, -2.4, 0.9)]
    : [V(-0.1, -0.2, 0.55), V(-0.9, -1.5, 0.85), V(0.4, -2.2, 0.9), V(1.6, -2.35, 0.9)];
  g.add(new THREE.Mesh(limbGeometry(pts, 0.6 * R, 0.16 * R), legMat));
  const foot = pts[3]!, dirX = front ? -1 : 1;
  for (let c = 0; c < 4; c++) { // 4 long hooked claws: forward, then curling down
    const z = foot.z / R + (c - 1.5) * 0.18, y0 = foot.y / R - 0.02 * Math.abs(c - 1.5), x0 = foot.x / R;
    const cp = [V(x0, y0, z), V(x0 + dirX * 0.45, y0 - 0.05, z + (c - 1.5) * 0.1), V(x0 + dirX * 0.8, y0 - 0.25, z + (c - 1.5) * 0.14), V(x0 + dirX * 0.85, y0 - 0.5, z + (c - 1.5) * 0.15)];
    g.add(new THREE.Mesh(limbGeometry(cp, 0.09 * R, 0.008 * R, 0), clawMat));
  }
  view.scene.add(g); g.traverse((o) => { o.frustumCulled = false; o.renderOrder = 3; });
  legs.push({ g, s, side, elbow: pts[1]!.clone(), heel: (front ? pts[2]! : pts[2]!).clone() });
}
const m4 = new THREE.Matrix4();
const fr = { p: new THREE.Vector3(), t: new THREE.Vector3(), n: new THREE.Vector3(), b: new THREE.Vector3() };
function sampleFrame(s: number, o: typeof fr): void {
  const i = Math.min(RINGS, Math.round(s * RINGS)); o.p.copy(P[i]!); o.t.copy(T[i]!); o.n.copy(N[i]!); o.b.copy(B[i]!);
}
function placeLegs(): void {
  for (const l of legs) {
    sampleFrame(l.s, fr);
    m4.makeBasis(tmp.copy(fr.t).negate(), fr.n, tmp2.copy(fr.b).multiplyScalar(l.side)).setPosition(fr.p);
    l.g.matrix.copy(m4); l.g.matrixWorldNeedsUpdate = true;
  }
}

// ---------- Head: the b3 rig's head (bind pose, triangles skinned to the "head" bone). Local: x = snout-ward, y = up. ----------
const headGroup = new THREE.Group(); headGroup.matrixAutoUpdate = false; view.scene.add(headGroup);
const headInfo = { loaded: false, tris: 0, lenM: 1.8, method: "b3 GLB, triangles weighted >0.6 to bone 'head', bind pose" };
new GLTFLoader().load(LAB_ASSETS + "models/energy-dragon-v2/energy-dragon.b3.rig.glb", (gltf) => {
  let sk: THREE.SkinnedMesh | null = null;
  gltf.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) sk = o as THREE.SkinnedMesh; });
  if (!sk) return;
  const mesh: THREE.SkinnedMesh = sk;
  gltf.scene.updateMatrixWorld(true);
  const bones = mesh.skeleton.bones, hi = bones.findIndex((b) => b.name === "head"), s3 = bones.findIndex((b) => b.name === "spine_03");
  const bindPos = (i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i]!.clone().invert());
  const g = mesh.geometry, p = g.getAttribute("position"), n = g.getAttribute("normal"), si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight");
  const idx = g.index;
  const wHead = (v: number): number => { let w = 0; for (let c = 0; c < 4; c++) if (si.getComponent(v, c) === hi) w += sw.getComponent(v, c); return w; };
  const keep: number[] = [];
  const triCount = idx ? idx.count / 3 : p.count / 3;
  for (let t = 0; t < triCount; t++) {
    const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    if (wHead(a) > 0.6 && wHead(b) > 0.6 && wHead(c) > 0.6) keep.push(a, b, c);
  }
  // Frame in geometry space: forward = neck axis spine_03 → spine_01; up = world up mapped into geometry space.
  const cen = new THREE.Vector3(), v = new THREE.Vector3();
  for (const k of keep) cen.add(v.fromBufferAttribute(p, k)); cen.multiplyScalar(1 / keep.length);
  const fwd = bindPos(bones.findIndex((b) => b.name === "spine_01")).sub(bindPos(s3)).normalize(); // neck axis
  const inv3 = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert();
  const up = new THREE.Vector3(0, 1, 0).applyMatrix3(inv3); up.addScaledVector(fwd, -up.dot(fwd)).normalize();
  const side = new THREE.Vector3().crossVectors(fwd, up);
  const loc = new Float32Array(keep.length * 3), ln = new Float32Array(keep.length * 3);
  const mn = new THREE.Vector3(Infinity, Infinity, Infinity), mx = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  keep.forEach((k, i) => {
    v.fromBufferAttribute(p, k).sub(cen); const q = new THREE.Vector3(v.dot(fwd), v.dot(up), v.dot(side));
    loc.set([q.x, q.y, q.z], i * 3); mn.min(q); mx.max(q);
    v.fromBufferAttribute(n, k); ln.set([v.dot(fwd), v.dot(up), v.dot(side)], i * 3);
  });
  // Round 3: skull length 2.6R measured on the jaw-level verts (antlers/whiskers excluded by height band);
  // vertical centre = mean height of the rear quarter so the neck flows straight into the skull.
  const pct = (arr: number[], q: number): number => { const c = [...arr].sort((u, w) => u - w); return c[Math.min(c.length - 1, Math.floor(q * c.length))]!; };
  const allX: number[] = [], allY: number[] = [];
  for (let i = 0; i < keep.length; i++) { allX.push(loc[i * 3]!); allY.push(loc[i * 3 + 1]!); }
  const skMin = pct(allX, 0.03), skMax = pct(allX, 0.985);
  const frontY: number[] = []; for (let i = 0; i < keep.length; i++) if (allX[i]! > skMin + 0.55 * (skMax - skMin)) frontY.push(allY[i]!);
  const sc = (2.6 * R) / (skMax - skMin), cy = pct(frontY, 0.5) + 0.05 * (skMax - skMin), cz = 0;
  mn.x = skMin;
  for (let i = 0; i < keep.length; i++) { loc[i * 3] = (loc[i * 3]! - mn.x) * sc; loc[i * 3 + 1] = (loc[i * 3 + 1]! - cy) * sc * 1.2; loc[i * 3 + 2] = (loc[i * 3 + 2]! - cz) * sc * 1.2; } // ×1.2 height/width → ≈1.6R skull
  const hg = new THREE.BufferGeometry();
  hg.setAttribute("position", new THREE.BufferAttribute(loc, 3)); hg.setAttribute("normal", new THREE.BufferAttribute(ln, 3));
  const hm = new THREE.Mesh(hg, qiMeshMat(0.22 * RS_, 1.2, 0.75 * R)); hm.frustumCulled = false; hm.renderOrder = 4; headGroup.add(hm);
  hg.computeBoundingBox(); const bb = hg.boundingBox!;
  headInfo.loaded = true; headInfo.tris = keep.length / 3; headInfo.lenM = (skMax - skMin) * sc;
  Object.assign(headInfo, { bbox: [bb.min.toArray().map((v) => +v.toFixed(2)), bb.max.toArray().map((v) => +v.toFixed(2))], skullLenR: +(headInfo.lenM / R).toFixed(2) });
});
function placeHead(): void {
  sampleFrame(0, fr);
  m4.makeBasis(fr.t, fr.n, fr.b).setPosition(tmp.copy(fr.p).addScaledVector(fr.t, -0.75 * R));
  headGroup.matrix.copy(m4); headGroup.matrixWorldNeedsUpdate = true;
}

// ---------- Camera-facing ribbons (mane, whiskers, tuft) with spring lag. ----------
interface Ribbon { phase?: number; mesh: THREE.Mesh; s: number; side: number; lenM: number; widthM: number; dir: THREE.Vector3; kind: "mane" | "whisker" | "tuft" | "fringe"; anchorBottom: boolean; tilt: number; leg?: Leg; at?: THREE.Vector3 }
const ribbons: Ribbon[] = [];
function ribbon(file: string, kind: Ribbon["kind"], s: number, side: number, lenM: number, aspect: number, anchorBottom: boolean, gain: number, tilt = 0): void {
  const g = new THREE.PlaneGeometry(1, 1); g.translate(anchorBottom ? 0 : 0.5, anchorBottom ? 0.5 : 0, 0);
  const tint = kind === "whisker" ? new THREE.Color(1, .88, .66) : new THREE.Color(1, .66, .26); // r4: orange-gold, ivory whiskers
  const m = new THREE.MeshBasicMaterial({ map: tex("mane/" + file, false), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: tint.multiplyScalar(gain), side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; view.scene.add(mesh);
  ribbons.push({ mesh, s, side, lenM, widthM: anchorBottom ? lenM * aspect : lenM / aspect, dir: new THREE.Vector3(), kind, anchorBottom, tilt });
}
const A = 2172 / 724, AM = 1774 / 887;
const MANE: [string, number, number, number, number][] = [ // file, s, side, length m, tilt
  ["mane-long", 0.02, 1, 1.6, 0.1], ["mane-mid", 0.035, -1, 1.2, -0.15], ["mane-long", 0.055, -1, 1.4, 0.2], ["mane-short", 0.07, 1, 0.9, -0.1],
  ["mane-mid", 0.09, 1, 1.05, 0.15], ["mane-short", 0.105, -1, 0.85, 0.05], ["mane-mid", 0.12, -1, 0.95, -0.2], ["mane-short", 0.14, 1, 0.75, 0.1],
];
for (const [f, s, side, len, tilt] of MANE.slice(0, 4)) ribbon(f + ".v2-try1-alpha-v3.png", "mane", s, side, len * 0.75 * RS_, f === "mane-long" ? 1 / A : AM, f !== "mane-long", 0.35, tilt);
ribbon("whisker-1.v2-try1-alpha-v3.png", "whisker", 0, 1, 3.2 * RS_, A * 1.4, false, 1.0);
ribbon("whisker-2.v2-try1-alpha-v3.png", "whisker", 0, -1, 2.8 * RS_, A * 1.4, false, 1.0);
// r4 tail plume: 5 long wisps lying in the body's own T–N plane (not camera-facing), fanned, 4–6R, flowing.
for (const [len, tilt, ph] of [[6, 0, 0], [5.4, 0.22, 1.3], [5, -0.18, 2.1], [4.4, 0.42, 3.4], [4.2, -0.36, 4.6]] as [number, number, number][]) {
  ribbon("mane-long.v2-try1-alpha-v3.png", "tuft", 1, 0, len * R, A / 0.8, false, 1.0, tilt);
  ribbons[ribbons.length - 1]!.phase = ph;
}
// Qi feather fringe trailing from each elbow / heel (2 cards per leg).
for (const leg of legs) for (const [k, len, tilt] of [[0, 4.2, -0.05], [1, 3.4, 0.1]] as [number, number, number][]) {
  ribbon("mane-long.v2-try1-alpha-v3.png", "fringe", leg.s, leg.side, len * R, A / 1.1, false, 1.15, tilt);
  const r = ribbons[ribbons.length - 1]!; r.leg = leg; r.at = (k === 0 ? leg.elbow : leg.heel);
}

const ax = new THREE.Vector3(), sd = new THREE.Vector3(), fw = new THREE.Vector3(), anc = new THREE.Vector3();
function placeRibbons(dt: number, snap: boolean, t: number): void {
  const cam = view.camera.position;
  for (const r of ribbons) {
    sampleFrame(r.s, fr); const rad = radius(r.s);
    anc.copy(fr.p);
    if (r.kind === "mane") {
      anc.addScaledVector(fr.n, rad * 0.7).addScaledVector(fr.b, r.side * rad * 0.35);
      tmp.copy(fr.t).multiplyScalar(-0.8).addScaledVector(fr.n, 0.5 + r.tilt).addScaledVector(fr.b, r.side * 0.25);
    } else if (r.kind === "whisker") {
      anc.addScaledVector(fr.t, headInfo.lenM * 0.85).addScaledVector(fr.b, r.side * rad * 0.35).addScaledVector(fr.n, -0.1 * rad);
      tmp.copy(fr.t).multiplyScalar(-0.75).addScaledVector(fr.b, r.side * 0.55).addScaledVector(fr.n, -0.15);
    } else if (r.kind === "fringe" && r.leg && r.at) {
      anc.addScaledVector(fr.t, -r.at.x).addScaledVector(fr.n, r.at.y).addScaledVector(fr.b, r.side * r.at.z);
      tmp.copy(fr.t).multiplyScalar(-1).addScaledVector(fr.n, -0.2 + r.tilt);
    } else { tmp.copy(fr.t).multiplyScalar(-1).addScaledVector(fr.n, r.tilt + 0.08 * Math.sin(t * 2.2 + (r.phase ?? 0))); anc.addScaledVector(fr.t, 0.15 * R); }
    tmp.normalize();
    if (snap || r.dir.lengthSq() < 0.5) r.dir.copy(tmp); else r.dir.lerp(tmp, 1 - Math.exp(-dt * 7)).normalize();
    ax.copy(r.dir);
    if (r.kind === "tuft") { sd.crossVectors(fr.b, ax).normalize(); fw.copy(fr.b); } // in the body plane
    else { fw.subVectors(cam, anc).normalize(); sd.crossVectors(ax, fw).normalize(); fw.crossVectors(sd, ax); }
    if (r.anchorBottom) m4.makeBasis(sd.multiplyScalar(r.widthM), ax.multiplyScalar(r.lenM), fw);
    else m4.makeBasis(ax.multiplyScalar(r.lenM), sd.multiplyScalar(r.widthM), fw);
    m4.setPosition(anc); r.mesh.matrix.copy(m4); r.mesh.matrixWorld.copy(m4);
  }
}

// ---------- Dorsal spike row: ivory crescent fins (code shape + glow ramp), s 0.02–0.85, in the back plane. ----------
const finShape = new THREE.Shape(); // unit height; x = tail-ward
// r4: thin swept-back crescent blade, tip leaning ~45° toward the tail.
finShape.moveTo(0, 0); finShape.quadraticCurveTo(0.15, 0.7, 1.0, 1.0); finShape.quadraticCurveTo(0.45, 0.55, 0.42, 0);
finShape.lineTo(0, 0);
const finGeo = new THREE.ShapeGeometry(finShape, 10);
const SPIKES = 64;
const spikes = new THREE.InstancedMesh(finGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: /* glsl */`varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`varying vec2 vP;
    void main() {
      float h = clamp(vP.y, 0., 1.);
      vec3 ivory = vec3(.9, .82, .64), amber = vec3(.75, .42, .12);
      vec3 c = mix(amber * .7, ivory, smoothstep(.05, .7, h)) * (.55 + .35 * h);
      gl_FragColor = vec4(min(c, vec3(.9)), 1.0);
      #include <colorspace_fragment>
    }`,
}), SPIKES);
spikes.frustumCulled = false; spikes.renderOrder = 5; view.scene.add(spikes);
function placeSpikes(): void {
  for (let i = 0; i < SPIKES; i++) {
    const s = 0.02 + (0.9 * i) / (SPIKES - 1); sampleFrame(s, fr);
    const vary = 1 + 0.25 * Math.sin(i * 12.9898) * Math.cos(i * 4.1414 + 1.3); // ±25%
    const h = vary * R * 1.25 * (s < 0.2 ? 0.75 + 0.25 * smooth(0.02, 0.15, s) : 1.0 - 0.8 * smooth(0.2, 0.92, s));
    const r = radius(s);
    m4.makeBasis(tmp.copy(fr.t).negate().multiplyScalar(h), tmp2.copy(fr.n).multiplyScalar(h), fr.b).setPosition(anc.copy(fr.p).addScaledVector(fr.n, r * 0.9));
    spikes.setMatrixAt(i, m4);
  }
  spikes.instanceMatrix.needsUpdate = true;
}

// ---------- Sparkle motes trailing the tail plume. ----------
const MOTES = 18, motePos = new Float32Array(MOTES * 3), moteSeed: [number, number, number][] = Array.from({ length: MOTES }, (_, i): [number, number, number] => [((i * 0.6180339) % 1), ((i * 0.7548776) % 1), ((i * 0.5698403) % 1)]);
const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3).setUsage(THREE.DynamicDrawUsage));
const motes = new THREE.Points(moteGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = 55. / -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */`void main() { float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .0, d); gl_FragColor = vec4(vec3(1., .82, .5) * (a * a * .9 + smoothstep(.12, 0., d) * .6), 1.); }`,
}));
motes.frustumCulled = false; motes.renderOrder = 6; view.scene.add(motes);
function placeMotes(t: number): void {
  sampleFrame(1, fr);
  for (let i = 0; i < MOTES; i++) {
    const [a, b, c] = moteSeed[i]!, life = (t * 0.35 + a) % 1;
    const back = 0.5 + life * 7 * R, spread = (b - 0.5) * 2.5 * R * (0.3 + life), lat = (c - 0.5) * 1.6 * R * (0.3 + life);
    tmp.copy(fr.p).addScaledVector(fr.t, -back).addScaledVector(fr.n, spread).addScaledVector(fr.b, lat);
    motePos.set([tmp.x, tmp.y, tmp.z], i * 3);
  }
  moteGeo.attributes.position!.needsUpdate = true;
}

// ---------- Cameras, time, API. ----------
let camName = params.get("cam") ?? "play", time = Number(params.get("t") ?? 0), paused = params.get("pause") === "1";
function placeCam(): void {
  if (camName === "side") {
    sampleFrame(0.3, fr);
    view.camera.position.set(fr.p.x, fr.p.y + 5, fr.p.z + 24); view.camera.lookAt(fr.p.x, fr.p.y - 0.5, fr.p.z - 1);
    view.camera.updateMatrixWorld(true);
  } else if (camName === "full") { // pure side-on whole body, for the reference compare
    sampleFrame(0, fr); const h = fr.p.clone(); sampleFrame(1, fr); const tl = fr.p.clone();
    const mid = h.clone().add(tl).multiplyScalar(0.5), dir = h.clone().sub(tl).setY(0).normalize(), perp = new THREE.Vector3(dir.z, 0, -dir.x);
    if (perp.z < 0) perp.negate();
    view.camera.position.copy(mid).addScaledVector(perp, 46).add(new THREE.Vector3(0, 1, 0)); view.camera.lookAt(mid);
    view.camera.updateMatrixWorld(true);
  } else placeCamera(view.camera, 55, 52, -2, -5);
}
function frame(dt: number, snap = false): void {
  uniforms.uTime.value = time;
  buildBody(time * SPEED + 8); placeCam(); placeLegs(); placeHead(); placeSpikes(); placeMotes(time); placeRibbons(dt, snap, time);
  view.render(dt);
}
let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!paused) { time += dt; if (time > 8) time = 0; }
  frame(dt); requestAnimationFrame(loop);
}
const api = {
  ready: false,
  set(t: number): void { paused = true; time = Math.max(0, t - 1); frame(1 / 60, true); for (let i = 0; i < 60; i++) { time += 1 / 60; frame(1 / 60); } time = t; frame(1 / 60); },
  cam(name: string): void { camName = name; frame(0, true); },
  pause(p: boolean): void { paused = p; },
  info: { L, R, SCALES_AROUND, head: headInfo, legs: "4 code limbs r4, s 0.14 / 0.52, thigh 0.6R+mass, reach 2.4R", spikes: SPIKES, bankMaxDeg: 25 },
};

(window as unknown as { __lab?: typeof api }).__lab = api;
api.ready = true; frame(0, true); requestAnimationFrame(loop);
