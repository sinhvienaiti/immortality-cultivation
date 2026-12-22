/** Energy dragon motion demo (06/12, DRAGON_REDO_ANALYSIS §2, §3 (b), §5). Dev-only: one straight tube mesh from
 * snout to tail, bent in the vertex shader along a 64-point path per dragon (DataTexture, parallel-transport frames,
 * bank in .w), drawn instanced in one call. The skin is the old lab stills, a stand-in to judge motion only. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { createRenderer, placeCamera } from "../view/renderer";
import type { Quality } from "../app/contracts";
import { applyLook, buildField } from "./look";
import { createOpenGround } from "../view/open-ground";
import { THANH_THACH_AI } from "../content/data/stage-m0a";
import { createFormation } from "../view/fx/formation";
import type { DragonPath } from "./dragon-paths";
import { RigDragons } from "./dragon-rig";
import { advanceHead, BODY_L, HERO, skillPlan, type SkillPlan } from "./dragon-skills-v3";
import { bakeDragonHead, EYE, JAW_HINGE, NECK_R } from "./dragonHeadSdf";

const params = new URLSearchParams(location.search);
if (params.get("wings") === "4" && !params.get("head")) params.set("head", "dir8"); // dir1 (owner 09/12): the xm48 8-direction head atlas is the default head of the winged versions // flame1 (owner 08/12): energy flame tip is the default head of the winged versions
const quality: Quality = params.get("q") === "medium" ? "medium" : "high";
const host = document.getElementById("ic-lab");
if (!host) throw new Error("Lab host missing");
const view = createRenderer(host, quality);
view.pinPixelRatio(Number(params.get("dpr") ?? 1));
const look = applyLook(view, { exposure: .72, bloom: .5 });
// v2 (06/12 notes): the game's real ground, bigger and thicker dragons, a full coil, a slower dive, a thin rim, tail spring.
// v3 (06/12 evening, DRAGON_MOTION_DESIGN): head paths from arcs/spirals per skill, no lateral sine, slow. ?v=1 / ?v=2 keep the old demos.
const VER = params.get("v") ?? "3", V2 = VER !== "1", V3 = VER === "3";
if (V2) {
  const og = createOpenGround(THANH_THACH_AI); view.layers.ground.add(og);
  // r11 board: dark night stone like the board (judges: pale ground washed the gold out); the map's formation disc hidden.
  if (params.get("skin") === "board" || params.get("skin") === "rig") og.traverse(o => {
    if (o.name === "open-formation-disc") o.visible = false;
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && "color" in m && m.color) m.color.multiplyScalar(o.name === "ground-field" ? .2 : .3);
  });
} else buildField(view, { tint: "#7c848b", repeat: 6 });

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
const aTail = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); // r11 tail: spring-lag offset of the tuft (world x, z)
aParams.setUsage(THREE.DynamicDrawUsage); aShape.setUsage(THREE.DynamicDrawUsage);
base.setAttribute("aParams", aParams); base.setAttribute("aShape", aShape); base.setAttribute("aTail", aTail); aTail.setUsage(THREE.DynamicDrawUsage);

const texLoader = new THREE.TextureLoader();
const tex = (name: string, wrap: THREE.Wrapping): THREE.Texture => {
  const t = texLoader.load(STILLS + name); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = wrap; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8; return t;
};
const uniforms = {
  uWaveK: { value: 1 }, uPath: { value: pathTex }, uTime: { value: 0 }, uThick: { value: V2 ? 1.5 * (params.get("body") === "lush" ? 1.1 : 1) * (params.get("big") === "1" ? 1.7 : 1) : 1 }, uWarm: { value: params.get("body") === "lush" ? 1 : 0 }, uCoreBody: { value: params.get("core") === "gold" ? 1 : 0 }, uV5: { value: params.get("v5") === "1" ? 1 : 0 }, uHead2: { value: params.get("head2") === "1" ? 1 : 0 }, uWing2: { value: params.get("wing2") === "1" ? 1 : 0 }, uBig: { value: params.get("big") === "1" ? 1.3 : 1 }, uRim: { value: V2 ? 1 : 0 }, uTailFan: { value: 0 }, uHeadCut: { value: -1 }, uHeadCutW: { value: .1 }, uEnergy: { value: 0 }, uNeckFlat: { value: 0 }, uStroke: { value: 0 }, uBody2: { value: 0 }, uTuft: { value: params.get("tail") === "0" ? 0 : 1 }, uTuftArt: { value: params.get("tail") === "0" || params.get("tail") === "r11" ? 0 : 1 }, uTuftTex: { value: (() => { const t = texLoader.load(`/art-src/lab/vfx/dragon-vfx/tail-tuft-v1/tail-tuft-${/^[abcd]$/.test(params.get("tuft") ?? "") ? params.get("tuft") : "b"}.v1.png`) /* r13: ?tuft=a|b|c|d, b = thickest, softest lobes */; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; })() }, uBulb: { value: 0 }, u2L: { value: 0 }, uCoreK: { value: 1 }, uDHead: { value: params.get("head") === "old" ? 0 : 1 },
  uBody: { value: tex("energy-dragon-body.v2-try1.png", THREE.MirroredRepeatWrapping) },
  uHead: { value: tex("energy-dragon-head.v1-try2.png", THREE.ClampToEdgeWrapping) },
  uTail: { value: tex("energy-dragon-tail.v2-try3.png", THREE.ClampToEdgeWrapping) },
};
// ?head=3d (08/12): ONE energy skin shared by the Tripo head and the tube body: translucent ivory-gold, gold Fresnel,
// a thin blue rim. Output is additive light; the caller caps the body at 0.9 and lets only the head go HDR.
const ENERGY_GLSL = /* glsl */`
  vec3 energySkin(vec3 n, vec3 V, float detail, float core) {
    float ndv = clamp(abs(dot(n, V)), 0.0, 1.0), g = 1.0 - ndv;
    float lit = 0.55 + 0.45 * dot(n, normalize(vec3(0.25, 1.0, 0.3)));
    // r3: warmer ivory-gold core and a stronger gold shell so head and body read as one golden energy body.
    vec3 col = vec3(1.0, 0.86, 0.58) * (0.1 + 0.3 * lit) * detail * core;
    col += vec3(1.0, 0.68, 0.26) * pow(g, 1.8) * 0.85;                // gold Fresnel shell
    col += vec3(0.38, 0.66, 1.0) * smoothstep(0.86, 0.98, g) * 0.3;   // thin blue edge
    return col;
  }`;
// Tube vertex shader, shared by the additive energy shell and the opaque core (two layers, 08/12).
const TUBE_VS = /* glsl */`
    uniform sampler2D uPath; uniform float uTime; uniform float uThick; uniform float uTailFan; uniform float uWaveK; uniform float uNeckFlat; uniform float uStroke; uniform float uBody2; uniform float uBulb; uniform float u2L; uniform float uCoreK; uniform float uTuft; uniform float uTuftArt; uniform float uDHead; uniform float uCoreBody; uniform float uV5; uniform float uHead2; uniform float uWing2;
    attribute vec4 aParams; attribute vec4 aShape; attribute vec2 aTail;
    varying float vS; varying float vAng; varying vec3 vN; varying vec3 vW; varying vec4 vP; varying float vGlow; varying float vLen; varying float vHorn; varying float vUp; varying float vLat; varying float vSH;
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
      float amp = uWaveK * aShape.z * aShape.x * (0.25 + 0.75 * smoothstep(0.0, 0.85, s));
      float ph = 6.2831853 * (2.0 * s - 0.8 * uTime) + aParams.w;
      return P.xyz + B * amp * sin(ph) + N * amp * 0.3 * cos(ph);
    }
    float chestK(float s) { return 1.0 + uBody2 * (0.28 * exp(-pow((s - 0.24) / 0.13, 2.0)) - 0.12 * smoothstep(0.55, 1.0, s)); }
    // Head length in s: 1.6 × head width (2 × 1.4 × pinch radius, metres) / body length.
    float headS() { float L = aShape.x; return 1.6 * 2.0 * 1.5 * 0.85 * 0.36 * min(L, 8.0) / 7.5 * uThick * (1.0 + 0.18 * uBody2) * (1.0 + 0.4 * uV5) * (1.0 + 0.15 * uHead2 * (1.0 - uCoreBody)) / L; }
    float radius(float s) {
      float r = mix(mix(0.11, 0.3, uNeckFlat), 0.42, smoothstep(0.0, 0.075, s));
      r -= 0.07 * (1.0 - uNeckFlat) * exp(-pow((s - 0.145) / 0.035, 2.0)); // r3 ?head=3d: no snout taper, no neck pinch
      // ?head=stroke (08/12): the tube's front blooms into a head of the same energy strokes: tapered muzzle, brow, neck.
      float rh = 0.13 + 0.22 * smoothstep(0.0, 0.05, s) + 0.17 * exp(-pow((s - 0.072) / 0.022, 2.0));
      r = mix(r, mix(rh, r, smoothstep(0.1, 0.16, s)), uStroke);
      // uBulb (08/12, default v3 mode 1): simple head = the front of the same tube. Rounded nose cap, a teardrop
      // bulb a little wider than the neck, a soft neck waist, then the body. Same frame, so it can never flip.
      float e = clamp(s / 0.03, 0.0, 1.0), cap = sqrt(1.0 - (1.0 - e) * (1.0 - e));
      float rb = 0.66 * cap * (0.16 + 0.16 * smoothstep(0.0, 0.06, s) + 0.24 * exp(-pow((s - 0.085) / 0.028, 2.0)) - 0.08 * exp(-pow((s - 0.135) / 0.02, 2.0))); // 2lop r2: long tapered snout -> wide skull -> neck pinch
      r = mix(r, mix(rb, r, smoothstep(0.1, 0.17, s)), uBulb * u2L);
      // r1 head-follow (08/12, owner: "làm tạm 1 cái đầu đơn giản… xoay, uốn theo thân"): a smooth teardrop bulb at the
      // tube front, ~1.4× the neck pinch wide, 1.6× its width long, gentle neck pinch. Same frame and material as the body.
      if (uBulb > 0.5 && u2L < 0.5) {
        float sH = headS() * mix(1.0, 1.75, uDHead), u = s / sH, rp = 0.85 * 0.36; // r16: a long dragon snout
        float rh = 1.5 * rp * chestK(sH) / chestK(0.5 * sH); // head radius vs the pinch, chest-corrected
        // r2: a tapered nose (not a round ball) so the head has a readable forward axis; small rounded tip.
        float e = clamp(u / 0.1, 0.0, 1.0), cap = sqrt(1.0 - (1.0 - e) * (1.0 - e));
        float nose = mix(0.3 + 0.7 * smoothstep(0.0, 0.5, u), 0.34 + 0.4 * smoothstep(0.0, 0.45, u) + 0.26 * smoothstep(0.45, 0.72, u), uDHead); // r16: muzzle, then a wider skull
        float rHead = cap * nose * mix(rh, rp * chestK(sH) / chestK(s), smoothstep(0.5, 1.0, u)); // teardrop back to the pinch
        float rNeck = 0.42 - (0.42 - rp) * exp(-pow((s - sH) / (0.9 * sH), 2.0)); // r2: longer neck taper into the body
        // r16 dragon head: a long narrow muzzle, a brow bump, a wider skull, then the neck (no round bulb)
        float rD = rp * cap * (0.3 + 0.22 * smoothstep(0.0, 0.45, u) + 1.05 * exp(-pow((u - 0.74) / 0.15, 2.0)) - 0.1 * exp(-pow((u - 0.5) / 0.05, 2.0)));
        rHead = mix(rHead, 1.35 * rD * chestK(sH) / chestK(s), uDHead); // r18: a bigger head
        r = mix(s < sH ? rHead : rNeck, mix(rHead * 1.25, rNeck, smoothstep(0.8 * sH, 1.3 * sH, s)), uV5); // w5: bigger head, no kink at the neck
      }
      r *= mix(1.0, 0.05, smoothstep(mix(0.32, 0.2, uBulb * u2L), 1.0, s)); // 2lop r2: taper from the neck
      // uBody2 (08/12 long Song Long body): full chest behind the neck, slow taper to a thin tail.
      r *= 1.0 + uBody2 * (0.28 * exp(-pow((s - 0.24) / 0.13, 2.0)) - 0.12 * smoothstep(0.55, 1.0, s)) + uV5 * (0.12 * exp(-pow((s - 0.26) / 0.1, 2.0)) + 0.1 * exp(-pow((s - 0.56) / 0.08, 2.0))); // w5: chest + hip mass
      // Tail fan: a damped spring on the turn (uTailFan, rad) flares the last 15 % sideways.
      // two layers (08/12): the opaque core (uCoreK < 1) is thinner on the body, almost the shell's size on the head.
      float ck = uCoreK; // 2lop r4: core never wider than the shell on the head
      return r * min(aShape.x, 8.0) / 7.5 * uThick * (1.0 + 0.18 * uBody2) * ck;
    }
    void main() {
      float s = position.x, ang = position.y;
      vec3 N, B, n1, b1;
      vec3 C = spine(s, N, B);
      vec3 T = normalize(spine(min(s + 0.008, 1.0), n1, b1) - spine(max(s - 0.008, 0.0), n1, b1));
      N = normalize(N - T * dot(N, T)); B = cross(T, N);
      float breath = 1.0 + 0.04 * sin(6.2831853 * (0.45 * uTime - 1.5 * s) + aParams.w);
      float hf = uStroke * (1.0 - smoothstep(0.1, 0.15, s)); // head block: a little flat and wide
      if (uBulb > 0.5 && u2L > 0.5) { // ?head=2layer only: head ring aligned to world Y: the skull top, horns and jaw can never flip
        vec3 U = vec3(0.0, 1.0, 0.0) - T * T.y; float th = atan(dot(U, B), dot(U, N));
        ang += th * (1.0 - smoothstep(0.2, 0.32, s)) * smoothstep(0.05, 0.25, length(U)); // 2lop r4: no snap when steep
      }
      vec3 dir = N * cos(ang) * (1.0 - 0.22 * hf) + B * sin(ang) * (1.0 + 0.14 * hf);
      float fan = smoothstep(0.85, 1.0, s);
      // r2 simple head: two swept-back horns and a jaw line grow out of the same tube cross-section (world-up aware).
      vec3 dn = normalize(dir); float up = dn.y;
      // r3: horns longer (reach past the skull) and narrower so they read as two spikes; jaw deeper.
      float hornS = smoothstep(0.09, 0.115, s) * (1.0 - smoothstep(0.12, 0.145, s)); // 2lop r4: short spikes, not a swept sheet
      float horn = uBulb * u2L * hornS * exp(-pow((up - 0.72) / 0.07, 2.0)); // 2lop r3: longer horn spikes: two clear swept horns
      float fin = uBulb * u2L * smoothstep(0.17, 0.25, s) * (1.0 - smoothstep(0.65, 0.85, s)) * exp(-pow((up - 0.97) / 0.12, 2.0)); // dorsal crest line
      float jaw = uBulb * u2L * exp(-pow((s - 0.045) / 0.03, 2.0)) * smoothstep(-0.25, -0.8, up);
      vHorn = horn; vUp = up;
      // Tail tuft (08/12 owner: "đuôi giống đuôi rồng"): body A thins to a stalk, then opens into a flat flame-like fan
      // whose strands sway with a lag behind the motion. Same tube and skin; only the last ~20 % changes.
      float tq = uTuft * uBody2, stalk = smoothstep(0.8, 0.88, s), tuft = smoothstep(0.86, 0.95, s);
      float rTail = radius(0.5) * mix(0.2, 1.1, tuft) * (1.0 + 0.5 * smoothstep(0.92, 1.0, s)); // r2: a full fan, widest at the tip
      rTail = mix(rTail, radius(0.5) * mix(0.2, 2.2, smoothstep(0.84, 0.9, s)), uTuftArt); // r12 art: a wide flat card; the still gives the shape
      float rStalk = radius(0.5) * mix(0.6, 0.32, smoothstep(0.7, 0.86, s)); // r13: a little wider stalk // r11: a clearly thin stalk before the tuft opens
      float rS = mix(radius(s), mix(min(radius(s), max(rStalk, 0.6 * radius(s))), rTail, tuft), tq * smoothstep(0.66, 0.74, s));
      vec3 hz = normalize(cross(vec3(0.0, 1.0, 0.0), T) + vec3(1e-4, 0.0, 0.0));
      dir -= vec3(0.0, 1.0, 0.0) * dir.y * mix(0.8, 0.97, uTuftArt) * tuft * tq; vLat = dot(normalize(dir + vec3(1e-4)), hz); // flatten the fan toward the ground plane
      float sway = tq * pow(smoothstep(0.82, 1.0, s), 1.6) * aShape.x * 0.012 * sin(6.2831853 * (0.6 * uTime - 3.0 * s) + aParams.w);
      vec3 lagOff = tq * pow(smoothstep(0.74, 1.0, s), 1.7) * vec3(aTail.x, 0.0, aTail.y); // r11: spring-lagged whip
      vec3 w = C + lagOff + hz * sway + dir * rS * breath * (1.0 + 0.9 * horn + 0.35 * jaw + 0.28 * fin) + T * radius(s) * horn * 0.9 + B * fan * uTailFan * aShape.x * 0.06 * (s - 0.85) / 0.15;
      vSH = headS() * mix(1.0, 1.75, uDHead); vS = s; vAng = ang; vN = dir; vW = w; vP = aParams; vLen = aShape.x; vGlow = aShape.w * (1.0 + 0.15 * sin(6.2831853 * (0.45 * uTime - 1.5 * s) + aParams.w));
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    }`;
const material = new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  vertexShader: TUBE_VS,
  fragmentShader: /* glsl */`
    uniform float uTuft; uniform float uTuftArt; uniform sampler2D uTuftTex; uniform float uDHead; uniform sampler2D uBody; uniform sampler2D uHead; uniform sampler2D uTail; uniform float uTime; uniform float uRim; uniform float uHeadCut; uniform float uHeadCutW; uniform float uEnergy; uniform float uStroke; uniform float uBody2; uniform float uBulb; uniform float u2L; uniform float uWarm; uniform float uCoreBody; uniform float uV5;
    varying float vS; varying float vAng; varying vec3 vN; varying vec3 vW; varying vec4 vP; varying float vGlow; varying float vLen; varying float vHorn; varying float vUp; varying float vLat;
    ${ENERGY_GLSL}
    void main() {
      float s = vS, v = abs(vAng) / 3.14159265;
      vec3 body = texture2D(uBody, vec2(s * 1.9, mix(0.06, 0.94, v))).rgb;
      float hx = clamp(s / 0.17, 0.0, 1.0);
      vec3 head = texture2D(uHead, vec2(mix(0.05, 0.98, hx), mix(0.12, 0.84, v))).rgb;
      float tx = clamp((s - 0.78) / 0.22, 0.0, 1.0);
      vec3 tail = texture2D(uTail, vec2(mix(0.0, 0.97, tx), 0.45 + (v - 0.5) * mix(0.62, 0.12, tx))).rgb;
      float wh = (1.0 - smoothstep(0.13, 0.18, s)) * (1.0 - max(uStroke, uBulb)), wt = smoothstep(0.78, 0.84, s);
      float flowA = 1.0;
      if (uBody2 > 0.5) {
        // Qi drifting tailward along the body: the same body still, a second sample scrolling, blended over the scales.
        float L = vLen;
        vec3 flow = texture2D(uBody, vec2(s * 1.9 * L / 11.0 * 0.6 - uTime * 0.55, mix(0.1, 0.9, v))).rgb;
        body = texture2D(uBody, vec2(s * 1.9 * L / 11.0 - uTime * 0.12, mix(0.06, 0.94, v))).rgb * 0.8 + flow * 0.45;
        // Tail dissolves into a few qi strands: the stretched still's bright streaks become the mask.
        float st = dot(texture2D(uBody, vec2(s * 3.0 - uTime * 0.4, fract(v * 2.3))).rgb, vec3(0.333));
        flowA = mix(1.0, smoothstep(0.22, 0.55, st), smoothstep(0.72, 0.97, s));
        if (uTuft > 0.5) { // tuft: 3 lobes of wispy strands from the same still, ragged flame tips, lobes sway in time
          // r2: three lobes across the fan's width (centre and both edges), each its own length and slow flicker
          float la = vLat + 0.12 * sin(uTime * 2.3 + vP.w);
          float lob = max(max(exp(-pow(la / 0.28, 2.0)), 0.8 * exp(-pow((la - 0.78) / 0.24, 2.0))), 0.8 * exp(-pow((la + 0.78) / 0.24, 2.0)));
          float tip = 0.9 + 0.1 * lob;
          float str = smoothstep(0.06, 0.32, dot(texture2D(uBody, vec2(s * 4.0 - uTime * 0.9, fract(v * 3.1 + 0.2))).rgb, vec3(0.333)));
          float tm = smoothstep(0.86, 0.92, s);
          flowA = mix(mix(1.0, 0.7 + 0.3 * smoothstep(0.1, 0.4, st), smoothstep(0.7, 0.8, s)), (0.62 + 0.38 * str) * (1.0 - smoothstep(tip - 0.05 * (1.0 - str), tip, s)) * (0.75 + 0.25 * lob), tm);
        }
        wt *= 0.55;
      }
      vec3 col = mix(mix(body, head, wh), tail, wt);
      if (uBody2 > 0.5 && uTuft > 0.5) col *= 1.0 + 1.1 * smoothstep(0.84, 0.92, s) * (1.0 - uTuftArt); // tuft as bright as the body (clamped <= 0.9 below)
      float artK = 0.0; vec3 artC = vec3(0.0);
      if (uBody2 > 0.5 && uTuft > 0.5 && uTuftArt > 0.5) { // r12: the xm83 tuft still (stem at its left edge) laid along the tangent frame
        float tx = (s - 0.84) / 0.16;
        vec3 art = texture2D(uTuftTex, vec2(clamp(0.031 + 0.96 * tx, 0.031, 0.985), 0.5 + 0.44 * clamp(vLat, -1.0, 1.0)) /* stem at x 32 px (anchor json) */).rgb;
        artK = smoothstep(0.84, 0.88, s);
        artC = min(art * 1.05, vec3(0.9));
      }
      // Only the head goes HDR (> 1) so only the head blooms; the body stays ≤ 0.9.
      col *= mix(0.9, 1.9, wh) * (1.0 + 0.2 * uStroke * (1.0 - smoothstep(0.0, 0.14, s)));
      vec3 view = normalize(cameraPosition - vW);
      float ndv = abs(dot(normalize(vN), view));
      // v1: broad Fresnel (read as a milky shell). v2: a thin line only on the silhouette edge, masked by the skin.
      float skin = max(max(col.r, col.g), col.b);
      if (uRim > 0.5) col = max(col - 0.06, 0.0) * 1.07; // black point: the stills' dark haze no longer paints a shell
      float rim = uRim > 0.5 ? smoothstep(0.2, 0.0, ndv) * smoothstep(0.12, 0.45, skin) * 0.45 : pow(1.0 - ndv, 2.2) * 0.18;
      col += vec3(1.0, 0.8, 0.45) * rim;
      col += vec3(0.17, 0.11, 0.035) * uWarm * uCoreBody * smoothstep(0.0, 0.08, skin) * (1.0 - smoothstep(0.15, 0.45, skin)); // w4: lift the dark brown core toward warm gold
      if (uBody2 > 0.5) { // volume: bright along the spine ridge (world up), faint at the silhouette edge
        float ridge = smoothstep(0.2, 0.95, dot(normalize(vN), vec3(0.0, 1.0, 0.0)));
        col *= mix(0.35, 1.0, smoothstep(0.04, 0.55, ndv)) * (0.85 + 0.4 * ridge);
        if (uBulb > 0.5) { // simple head: brighter core on the bulb, warm soft rim; all <= 0.9 like the body
          // r3: no separate smooth core on the head; it keeps the body's own fibre texture (no seam).
        }
        col = mix(min(col, vec3(0.9)), col, wh); // body <= 0.9, only the old head may bloom
        if (uBulb > 0.5 && u2L > 0.5) { // two layers: the shell stays bản A white; fainter over the head so the core's form reads
          col *= mix(1.0, 0.75, 1.0 - smoothstep(0.12, 0.26, s)); // 2lop r4: fibre continues over the head // 2lop r3: the head keeps the body's glowing fibre (same material)
          col += vec3(0.75, 0.85, 1.0) * smoothstep(0.1, 0.6, vHorn) * 0.25;
        }
        if (uBulb > 0.5 && u2L < 0.5) { // r1 head-follow: one soft brighter spot on the upper front, so the facing reads
          float sH = 1.6 * 2.0 * 1.5 * 0.85 * 0.36 * min(vLen, 8.0) / 7.5 * 1.18 / vLen * mix(1.0, 1.75, uDHead);
          float spot = exp(-pow((s - 0.12 * sH) / (0.12 * sH), 2.0)); // r2: small soft glint at the nose tip
          // The bản A shell alone is almost invisible close up on grey stone: the bulb gets a soft white volume fill
          // (brighter where it faces the camera, so it reads round), fading into the neck. Same shell, same blending.
          // r2 (judges: solid blue ball, glare, seam): no separate fill; the head keeps the body's own fibre skin and
          // brightness (<= 0.9), only a small warm glint marks the nose.
          // r3 (judges: head lost in the fibre, no facing): a warm volume fill over the bulb, strongest at the nose and
          // fading to the neck, so the head reads as one rounded mass that points forward; tail stays fibre only.
          float hb = 1.0 - smoothstep(0.55 * sH, 1.15 * sH, s), fw = 1.0 - smoothstep(0.0, 0.9 * sH, s);
          col = mix(col, vec3(0.86, 0.8, 0.62) * mix(0.55, 1.0, smoothstep(0.15, 0.8, ndv)), 0.55 * hb * (1.0 - uDHead)); // r16: the dragon head keeps its fibre so the snout reads
          col += vec3(1.0, 0.82, 0.5) * (0.35 * fw * smoothstep(0.2, 0.7, ndv) * (1.0 - uDHead) + 0.5 * spot);
          col = min(col, vec3(mix(0.9, 1.15, hb))); // only the head may glow a little above the body
        }
      }
      col = mix(col, artC, artK); // r12: the tuft still after the body shading (its own light, <= 0.9)
      if (uEnergy > 0.5) { // ?head=3d: the shared energy skin; the body still's luminance only shades the scales
        float lum = dot(body, vec3(0.2126, 0.7152, 0.0722));
        // r2: the body still's scales become a bump (same role as the Tripo normal map on the head), so the light
        // breaks on scales like the head's instead of reading as a smooth milky tube.
        vec3 nb = normalize(vN), dpx = dFdx(vW), dpy = dFdy(vW); float hb = lum * 0.05;
        vec3 R1 = cross(dpy, nb), R2 = cross(nb, dpx); float det = dot(dpx, R1);
        nb = normalize(abs(det) * nb - sign(det) * (dFdx(hb) * R1 + dFdy(hb) * R2));
        col = energySkin(nb, view, mix(0.35, 1.7, smoothstep(0.05, 0.6, lum)), 1.0);
      }
      float rev = vP.x, ex = vP.y, cut = vP.z;
      float m = 1.0 - smoothstep(rev - 0.05, rev, s);
      // r14: the art tuft fades as a whole (no tail-first cut eating it into a bare spike); the body still dissolves tail-first
      float exCut = 1.0 - smoothstep(1.0 - ex * 1.06 - 0.05, 1.0 - ex * 1.06, s);
      m *= artK > 0.0 ? mix(exCut, (1.0 - smoothstep(0.0, 0.5, ex)) * smoothstep(0.8, 0.86, 1.0 - ex * 1.06), artK) : exCut;
      m *= smoothstep(cut, cut + 0.04, s);
      m *= smoothstep(uHeadCut, uHeadCut + uHeadCutW, s) * mix(flowA, 1.0, artK); // ?head=new: the painted head billboard replaces the tube snout
      float edge = (rev < 1.0 ? exp(-pow((s - rev + 0.025) / 0.02, 2.0)) : 0.0) + (ex > 0.0 ? exp(-pow((s - (1.0 - ex * 1.06) + 0.025) / 0.02, 2.0)) : 0.0);
      col += vec3(1.0, 0.85, 0.5) * edge * 0.8;
      col *= mix(1.0, mix(0.08 + 1.0 * smoothstep(0.5, 0.05, ndv), 0.04 + 0.6 * smoothstep(0.45, 0.05, ndv), uV5), uCoreBody); // w4 core=gold: the white shell is only a rim halo
      gl_FragColor = vec4(uEnergy > 0.5 ? min(col * m * vGlow, vec3(0.9 * m)) : col * m * vGlow, 1.0); // body ≤ 0.9
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
// ---------- ?skin=long (07/12): the approved 2D long dragon on a camera-facing ribbon bent along the same spine. ----------
// ?skin=board (07/12 round 10): head+neck billboard always upright + straight body strip on the ribbon (straight-dragon art).
const SKIN_RIG = params.get("skin") === "rig";
const SKIN_BOARD = params.get("skin") === "board" || SKIN_RIG; // rig: board props, rigged model body
const SKIN_LONG = params.get("skin") === "long" || SKIN_BOARD, RIBBON_W = Number(params.get("rw") ?? (SKIN_BOARD ? 1 : 1.15)), LONG_H = 800;
/** Board split of straight-dragon.gm-try1.png (1584×672): head piece x 0..HEAD_X, body strip x HEAD_X..1584, rows BODY_Y0..+BODY_H. */
const HEAD_X = 500, BODY_Y0 = 140, BODY_H = 420, HEAD_Y0 = 20, HEAD_H = 640, BOARD_SRC = "/art-src/lab/vfx/dragon-vfx/long/straight-dragon.gm-try1.png";
const headTex = new THREE.CanvasTexture(document.createElement("canvas"));
let boardBodyW = 1084;
async function splitBoard(): Promise<void> {
  const img = new Image(); img.src = BOARD_SRC; await img.decode();
  const W = img.naturalWidth; boardBodyW = W - HEAD_X;
  const body = document.createElement("canvas"); body.width = boardBodyW; body.height = BODY_H;
  const bc = body.getContext("2d")!; bc.drawImage(img, HEAD_X, BODY_Y0, boardBodyW, BODY_H, 0, 0, boardBodyW, BODY_H);
  // Neck end of the strip fades in over 40 px so the seam hides under the head billboard's neck base.
  bc.globalCompositeOperation = "destination-in"; const g = bc.createLinearGradient(0, 0, 40, 0); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "#000");
  bc.fillStyle = g; bc.fillRect(0, 0, boardBodyW, BODY_H);
  longTex.image = body; longTex.colorSpace = THREE.SRGBColorSpace; longTex.anisotropy = 8; longTex.wrapS = longTex.wrapT = THREE.ClampToEdgeWrapping; longTex.needsUpdate = true;
  const head = document.createElement("canvas"); head.width = HEAD_X; head.height = HEAD_H;
  const hc = head.getContext("2d")!; hc.drawImage(img, 0, HEAD_Y0, HEAD_X, HEAD_H, 0, 0, HEAD_X, HEAD_H);
  // Right edge (body cut) fades out over 30 px, under the strip start.
  hc.globalCompositeOperation = "destination-in"; const h = hc.createLinearGradient(HEAD_X - 30, 0, HEAD_X, 0); h.addColorStop(0, "#000"); h.addColorStop(1, "rgba(0,0,0,0)");
  hc.fillStyle = h; hc.fillRect(0, 0, HEAD_X, HEAD_H);
  headTex.image = head; headTex.colorSpace = THREE.SRGBColorSpace; headTex.anisotropy = 8; headTex.needsUpdate = true;
  boardMaterial.uniforms.uWidth!.value = BODY_H / boardBodyW * RIBBON_W;
}
/** r4 "Phóng to": whole-skill scale in the long skin (body length, paths, heights, speeds). */
const SCALE = SKIN_LONG ? Number(params.get("k") ?? 2.0) : Number(params.get("k") ?? 1); // w4: ?k scales a v3 skill about its centre
const longTex = new THREE.CanvasTexture(document.createElement("canvas"));
const signs = new Float32Array(MAX), tints = Array.from({ length: MAX }, () => new THREE.Vector3(1, 1, 1));
async function straightenLong(): Promise<void> {
  const img = new Image(); img.src = VFX_LONG; await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight, src = document.createElement("canvas"); src.width = W; src.height = H;
  const sc = src.getContext("2d")!; sc.drawImage(img, 0, 0); const px = sc.getImageData(0, 0, W, H).data;
  // r7: fit the spine to the BODY band (dorsal and belly edges), not to legs and mane. Per column take the bright run
  // (lum > 0.3) that continues the previous one; its midpoint is the spine. Where legs or mane merge into the run, keep
  // the width and follow the dorsal edge. Left of the neck, a ramp to the head centre. Then 3 × 81 px box smoothing.
  // Same algorithm saved as review captures/tu-tien/dragon-long-skin/debug-straight.png (body = straight band).
  const L = (x: number, y: number): number => { const o = (y * W + x) * 4; return (.2126 * px[o]! + .7152 * px[o + 1]! + .0722 * px[o + 2]!) / 255; };
  const TH = 0.3, mid = new Float32Array(W).fill(NaN);
  const runs = (x: number): [number, number][] => { const r: [number, number][] = []; let s = -1; for (let y = 0; y <= H; y++) { const b = y < H && L(x, y) > TH; if (b && s < 0) s = y; if (!b && s >= 0) { if (y - s >= 6) r.push([s, y - 1]); s = -1; } } return r; };
  const track = (from: number, to: number, dir: number): void => {
    let p = NaN, pw = 0;
    for (let x = from; x !== to; x += dir) {
      const r = runs(x); if (!r.length) continue;
      let best = r[0]!, bs = 1e9;
      for (const [a, b] of r) { const c = (a + b) / 2, w = b - a, sc = Number.isNaN(p) ? -w : Math.abs(c - p) + 0.3 * Math.abs(w - pw); if (sc < bs) { bs = sc; best = [a, b]; } }
      const c = (best[0] + best[1]) / 2, w = best[1] - best[0];
      if (!Number.isNaN(p) && (Math.abs(c - p) > 25 || w > pw * 2.2 + 20)) {
        let top = -1; for (let y = Math.max(0, Math.round(p - pw / 2 - 30)); y < Math.min(H, p + pw / 2); y++) if (L(x, y) > TH) { top = y; break; }
        if (top >= 0 && Math.abs(top + pw / 2 - p) < 6) { p = top + pw / 2; mid[x] = p; }
        continue;
      }
      mid[x] = c; p = c; pw = w;
    }
  };
  const seed = Math.round(W * 0.45); track(seed, W, 1); track(seed - 1, -1, -1);
  const nx = Math.round(W * 0.2424), hx = Math.round(W * 0.158), hy = H * 0.365, by = Number.isNaN(mid[nx]!) ? H / 2 : mid[nx]!;
  for (let x = 0; x < nx; x++) mid[x] = x <= hx ? hy : hy + (by - hy) * (x - hx) / (nx - hx);
  let last = NaN; for (let x = 0; x < W; x++) if (Number.isNaN(mid[x]!)) mid[x] = last; else last = mid[x]!;
  for (let x = W - 1; x >= 0; x--) if (Number.isNaN(mid[x]!)) mid[x] = Number.isNaN(last) ? H / 2 : last; else last = mid[x]!;
  let sm = mid; const R = 45;
  for (let pass = 0; pass < 3; pass++) { const c = sm, o = new Float32Array(W); for (let x = 0; x < W; x++) { let a = 0, n = 0; for (let k = Math.max(0, x - R); k <= Math.min(W - 1, x + R); k++) { a += c[k]!; n++; } o[x] = a / n; } sm = o; }
  const out = document.createElement("canvas"); out.width = W; out.height = LONG_H; const oc = out.getContext("2d")!;
  oc.fillStyle = "#000"; oc.fillRect(0, 0, W, LONG_H);
  for (let x = 0; x < W; x++) oc.drawImage(src, x, 0, 1, H, x, Math.round(LONG_H / 2 - sm[x]!), 1, H);
  longTex.image = out; longTex.colorSpace = THREE.SRGBColorSpace; longTex.anisotropy = 8;
  longTex.wrapS = longTex.wrapT = THREE.ClampToEdgeWrapping; longTex.needsUpdate = true;
}
const VFX_LONG = "/art-src/lab/vfx/dragon-vfx/long/long-dragon.gm-try1.png";
const longMaterial = new THREE.ShaderMaterial({
  uniforms: { ...uniforms, uLong: { value: longTex }, uSign: { value: signs }, uTint: { value: tints }, uWidth: { value: LONG_H / 1500 * RIBBON_W }, uWaveK: { value: 0.15 } },
  // r5: premultiplied alpha (not additive) so the scales' shading and the head's features keep contrast on light stone.
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
  vertexShader: material.vertexShader.replace("uniform float uTailFan;", "uniform float uTailFan; uniform float uSign[32]; uniform float uWidth;")
    .replace(/void main\(\) \{[\s\S]*$/, `
    // r9: Gaussian low-pass of the spine over ±0.1 s, so tight path corners read as round v3 arcs, not hairpins.
    vec3 n0, b0;
    vec3 sspine(float s, out vec3 N, out vec3 B) {
      vec3 acc = vec3(0.0); float wsum = 0.0;
      for (int k = -5; k <= 5; k++) {
        float o = float(k) * 0.02, w = exp(-float(k * k) / 12.0);
        float q = s + o; vec3 p = spine(clamp(q, 0.0, 1.0), N, B);
        if (q < 0.0 || q > 1.0) { vec3 p0 = spine(q < 0.0 ? 0.0 : 1.0, n0, b0); vec3 p1 = spine(q < 0.0 ? 0.02 : 0.98, n0, b0); p = p0 + (p0 - p1) * abs(q < 0.0 ? q : q - 1.0) / 0.02; }
        acc += p * w; wsum += w;
      }
      spine(s, N, B);
      return acc / wsum;
    }
    void main() {
      float s = position.x, a = position.y / 3.14159265; // a: -1 belly … +1 back (image top)
      vec3 N, B, n1, b1;
      vec3 C = sspine(s, N, B);
      vec3 T = normalize(sspine(min(s + 0.03, 1.0), n1, b1) - sspine(max(s - 0.03, 0.0), n1, b1)); // r9: low-passed spine, round arcs
      // r4: when T runs along the view ray, blend toward the camera's up axis (projected off T) so the width never collapses.
      vec3 Wc = cross(T, normalize(cameraPosition - C));
      vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); cu = cu - dot(cu, T) * T;
      float wl = length(Wc);
      vec3 W = normalize(Wc + (dot(cu, Wc) < 0.0 ? -cu : cu) * max(0.0, 0.6 - wl) * 2.0 + B * 1e-4) * uSign[int(aShape.y)];
      // r4: fold guard, the inner side offset never passes 0.9 × the local turn radius.
      vec3 dT = (normalize(sspine(min(s + 0.05, 1.0), n1, b1) - sspine(min(s + 0.02, 1.0), n1, b1)) - normalize(sspine(max(s - 0.02, 0.0), n1, b1) - sspine(max(s - 0.05, 0.0), n1, b1))) / max(0.07 * aShape.x, 1e-3);
      float off = a * 0.5 * uWidth * aShape.x, kc = length(dT);
      if (kc > 1e-3 && dot(W * off, dT) > 0.0) off = off / sqrt(1.0 + pow(abs(off) * kc / 0.7, 2.0)); // r8: soft compression, no clamp crease
      vec3 w = C + W * off;
      vS = s; vAng = a; vN = W; vW = w; vP = aParams; vGlow = aShape.w * (1.0 + 0.15 * sin(6.2831853 * (0.45 * uTime - 1.5 * s) + aParams.w));
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    }`),
  fragmentShader: /* glsl */`
    uniform sampler2D uLong; uniform vec3 uTint[32];
    varying float vS; varying float vAng; varying vec3 vN; varying vec3 vW; varying vec4 vP; varying float vGlow;
    flat varying int vRow;
    void main() {
      float s = vS;
      vec3 col = texture2D(uLong, vec2(mix(0.03, 0.98, s), 0.5 + 0.5 * vAng)).rgb;
      vec2 uv = vec2(mix(0.03, 0.98, s), 0.5 + 0.5 * vAng);
      vec3 halo = texture2D(uLong, uv, 4.0).rgb; // round 2: soft blurred mip as a gold glow sheath around the body
      // r5: keep the painting's own values (scales, eyes, horns), warm gold-white; head only slightly hotter; alpha from luminance.
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float cyan = smoothstep(0.04, 0.2, col.b - col.r);
      col = mix(col, uTint[vRow] * lum * 1.6, cyan * 0.6);
      float head = 1.0 - smoothstep(0.12, 0.2, s);
      col = pow(col, vec3(1.6)) * vec3(1.1, 1.0, 0.8) * mix(1.05, 2.2, head); // r9: deeper values, scales read // r7: less milk, scales read; HDR head only
      float al = smoothstep(0.08, 0.36, lum) * 0.95;
      float hl = dot(halo, vec3(0.333)), rimq = smoothstep(0.06, 0.16, hl) * (1.0 - smoothstep(0.03, 0.12, lum)); // r7: thin rim just outside the silhouette
      vec3 addc = vec3(0.2, 0.7, 1.0) * rimq * 0.3 + halo * vec3(1.0, 0.75, 0.35) * 0.0; // r6: stronger cyan qi rim, less fur haze // cyan qi rim + gold sheath, additive
      col = col * al + addc;
      float rev = vP.x, ex = vP.y, cut = vP.z;
      float m = 1.0 - smoothstep(rev - 0.05, rev, s);
      m *= 1.0 - smoothstep(1.0 - ex * 1.06 - 0.05, 1.0 - ex * 1.06, s);
      m *= smoothstep(cut, cut + 0.04, s);
      float edge = (rev < 1.0 ? exp(-pow((s - rev + 0.025) / 0.02, 2.0)) : 0.0) + (ex > 0.0 ? exp(-pow((s - (1.0 - ex * 1.06) + 0.025) / 0.02, 2.0)) : 0.0);
      col += vec3(1.0, 0.85, 0.5) * edge * 0.5 * lum * 3.0;
      float g = m * min(vGlow, 1.4);
      gl_FragColor = vec4(col * g, clamp(al * g, 0.0, 1.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
longMaterial.vertexShader = longMaterial.vertexShader.replace("varying float vGlow;", "varying float vGlow; flat varying int vRow;").replace("vS = s; vAng = a;", "vRow = int(aShape.y); vS = s; vAng = a;");
// ---------- ?skin=board body: per-vertex screen-up test; the strip's back (spines) is always sampled toward screen-up,
// the hind legs fade while the strip turns through edge-on, so it never reads upside down. Body ≤ 0.9, no HDR. ----------
const boardVS = longMaterial.vertexShader.replace("varying float vGlow;", "varying float vGlow; varying float vFlip; uniform float uSide; uniform float uSilk;")
  .replace("vec3 w = C + W * off;", `vec3 Wv = (viewMatrix * vec4(W, 0.0)).xyz;
      vFlip = smoothstep(-0.35, 0.35, Wv.y / max(length(Wv.xy), 1e-3));
      vec3 w = C + W * (off * uSilk + uSide * 0.5 * uWidth * aShape.x * (vFlip * 2.0 - 1.0));`);
const boardMaterial = new THREE.ShaderMaterial({
  uniforms: { ...longMaterial.uniforms, uWidth: { value: 0.38 }, uSide: { value: 0 }, uSilk: { value: 1 } },
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
  vertexShader: boardVS,
  fragmentShader: /* glsl */`
    uniform sampler2D uLong;
    varying float vS; varying float vAng; varying vec3 vN; varying vec3 vW; varying vec4 vP; varying float vGlow; varying float vFlip;
    void main() {
      float s = vS, u = s;
      vec3 up = texture2D(uLong, vec2(u, 0.5 + 0.5 * vAng)).rgb, dn = texture2D(uLong, vec2(u, 0.5 - 0.5 * vAng)).rgb;
      vec3 col = mix(dn, up, vFlip);
      float img = mix(0.5 - 0.5 * vAng, 0.5 + 0.5 * vAng, step(0.5, vFlip)); // image v (0 = belly/legs side)
      float legs = smoothstep(0.42, 0.3, img) * (1.0 - smoothstep(0.55, 0.95, abs(vFlip * 2.0 - 1.0)));
      col *= 1.0 - legs;
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = pow(col, vec3(1.15)) * vec3(1.1, 1.0, 0.82) * 1.3; // r12: crisper, less milky (capped 0.9)
      float edge = smoothstep(1.0, 0.72, abs(vAng)); // r12: no hard ribbon edge
      float al = smoothstep(0.1, 0.36, lum) * 0.97 * edge;
      float rev = vP.x, ex = vP.y, cut = vP.z;
      float m = 1.0 - smoothstep(rev - 0.08, rev, s);
      m *= 1.0 - smoothstep(1.0 - ex * 1.06 - 0.05, 1.0 - ex * 1.06, s);
      m *= smoothstep(cut, cut + 0.04, s);
      // Release: just behind the reveal front the body is still a golden light stream (additive gold, no alpha).
      float stream = (rev < 1.0 ? smoothstep(rev + 0.35, rev, s) * step(rev - 0.02, s) : 0.0) * smoothstep(0.6, 0.1, abs(vAng)) * (0.25 + al);
      vec3 gold = vec3(0.9, 0.62, 0.22) * stream * 0.6;
      vec3 sheath = vec3(0.55, 0.38, 0.14) * al * m * 0.25; // r12 rim glow follows the art alpha (no slab)
      gl_FragColor = vec4(min(col * al * m + sheath, vec3(0.9)) + gold, clamp(al * m, 0.0, 1.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
// Silk trails (board): the silk-wind v2 flipbook strip (art-src/lab/vfx/silk-wind/flipbook) laid along each body,
// offset above (gold) and below (cyan) the spine on the same path rows. Additive, ≤ 0.8.
const silkTex = texLoader.load("/art-src/lab/vfx/silk-wind/flipbook/silk-wind-v2.8x4-256x144.png"); silkTex.colorSpace = THREE.SRGBColorSpace;
const silkMats = [["#ffc65a", 0.55], ["#6fdcff", -0.62]].map(([c, side]) => new THREE.ShaderMaterial({
  uniforms: { ...longMaterial.uniforms, uWidth: { value: 0.3 }, uSide: { value: side as number }, uSilk: { value: 0.35 }, uSilkTex: { value: silkTex }, uCol: { value: new THREE.Color(c as string) } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: boardVS,
  fragmentShader: /* glsl */`
    uniform sampler2D uSilkTex; uniform vec3 uCol; uniform float uTime;
    varying float vS; varying float vAng; varying vec4 vP; varying float vGlow;
    void main() {
      float f = floor(mod(uTime * 18.0 + vP.w * 5.0, 32.0)), cx = mod(f, 8.0), cy = 3.0 - floor(f / 8.0);
      vec2 uv = vec2((cx + 0.04 + 0.92 * fract(vS * 1.6)) / 8.0, (cy + 0.5 + 0.42 * vAng) / 4.0);
      float a = dot(texture2D(uSilkTex, uv).rgb, vec3(0.333));
      float m = (1.0 - smoothstep(vP.x - 0.1, vP.x, vS)) * (1.0 - vP.y) * smoothstep(0.0, 0.12, vS) * (1.0 - smoothstep(0.7, 1.0, vS));
      a = smoothstep(0.12, 0.6, a) * smoothstep(1.0, 0.5, abs(vAng)); // r12 feathered, thin
      gl_FragColor = vec4(uCol * a * m * 0.35, 1.0);
      #include <colorspace_fragment>
    }`,
}));
if (SKIN_RIG) silkMats.forEach(m => { m.uniforms.uWidth!.value = .16; (m.uniforms.uCol!.value as THREE.Color).multiplyScalar(.6); }); // r2: thin, faint wisps
// Tube Song Long (uBody2): the same silk-wind strips as thin ivory/pale-azure wisps clinging just off the body.
if (!SKIN_LONG) silkMats.forEach((m, i) => { m.uniforms.uWidth!.value = .085; m.uniforms.uSilk!.value = .9; (m.uniforms.uCol!.value as THREE.Color).set(i ? "#bfe2ff" : "#fff1d6").multiplyScalar(.85); });
const silkMeshes = silkMats.map(m => { const me = new THREE.Mesh(base, m); me.frustumCulled = false; me.visible = SKIN_BOARD; me.renderOrder = 1; view.layers.fx.add(me); return me; });
// Head billboards (board): camera-facing, always upright, mirrored by screen heading with a short scale-x flip.
const headMat = new THREE.ShaderMaterial({
  uniforms: { uMap: { value: headTex }, uFade: { value: 1 }, uMirror: { value: 1 } },
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: /* glsl */`
    uniform sampler2D uMap; uniform float uFade; varying vec2 vUv;
    void main() {
      vec3 col = texture2D(uMap, vUv).rgb; float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float al = smoothstep(0.06, 0.32, lum) * uFade;
      col = pow(col, vec3(1.35)) * vec3(1.1, 1.0, 0.82) * 1.45; // the head alone goes HDR (> 1) and blooms
      gl_FragColor = vec4(col * al, al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
interface HeadBB { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; mirror: number; target: number }
const heads: HeadBB[] = [0, 1].map(() => {
  const mat = headMat.clone(); mat.uniforms.uMap!.value = headTex;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false; view.layers.fx.add(mesh);
  return { mesh, mat, mirror: 1, target: 1 };
});
// ?head=new (default in v3 tube skin, 07/12): painted head (straight-dragon crop, parts/head-straight.fade.png) at the
// path nose; camera-facing, always upright, mirrored by screen heading with a smooth flip. Motion is untouched.
const HEAD_NEW = V3 && !SKIN_LONG && params.get("head") === "new", NEW_HEAD_H = Number(params.get("hh") ?? 3.9);
const newHeadTex = new THREE.TextureLoader().load("/art-src/lab/vfx/dragon-vfx/long/parts/head-straight.fade.png", t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; });
// r2: ivory, translucent like the v3 silk body (no gold tint); only the eyes and brightest crests go HDR for bloom.
const newHeadMat = headMat.clone();
newHeadMat.fragmentShader = /* glsl */`
    uniform sampler2D uMap; uniform float uFade; varying vec2 vUv;
    float L(vec2 o) { return dot(texture2D(uMap, vUv + o).rgb, vec3(0.2126, 0.7152, 0.0722)); }
    void main() {
      vec3 col = texture2D(uMap, vUv).rgb; float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // r3: opaque core + soft dark under-shadow so the silhouette reads on light stone; warm gold-ivory, deeper values.
      float al = smoothstep(0.02, 0.14, lum);
      float sh = 0.0; const float d = 0.018;
      sh = max(sh, max(L(vec2(d, 0.0)), L(vec2(-d, 0.0)))); sh = max(sh, max(L(vec2(0.0, d)), L(vec2(0.0, -d))));
      sh = max(sh, max(L(vec2(d, d)), L(vec2(-d, -d)))); sh = max(sh, max(L(vec2(d, -d)), L(vec2(-d, d))));
      float sha = smoothstep(0.04, 0.2, sh) * 0.5;
      col = mix(vec3(dot(col, vec3(0.333))), col, 0.6); col = pow(col, vec3(1.3)) * vec3(1.06, 1.0, 0.9) * 1.3; // ivory like the body
      float eye = smoothstep(0.55, 0.8, lum) * smoothstep(0.05, 0.2, col.r - col.b); // golden eye/crest highlights
      col *= 1.0 + 1.4 * eye;
      float a = max(al, sha) * uFade;
      gl_FragColor = vec4(col * al * uFade, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
const newHeads: HeadBB[] = [0, 1, 2].map(() => {
  const mat = newHeadMat.clone(); mat.uniforms.uMap!.value = newHeadTex;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false; view.layers.fx.add(mesh);
  return { mesh, mat, mirror: 1, target: 1 };
});
if (HEAD_NEW) { uniforms.uHeadCut.value = .02; uniforms.uThick.value *= 2.3; } // r3: thicker body to match the head; tube starts under the neck
let lastNewHead = 0;
function updateNewHeads(): void {
  const dt = Math.max(0, time - lastNewHead); lastNewHead = time;
  const cam = view.camera, right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  newHeads.forEach((hb, i) => {
    const dr = dragons[i];
    if (!dr) { hb.mesh.visible = false; return; }
    const tau = time - dr.delay, rev = THREE.MathUtils.clamp(tau / REVEAL_S, 0, 1);
    const exit = dr.exitAt < Infinity ? THREE.MathUtils.clamp((time - dr.exitAt) / .25, 0, 1) : 0;
    const fade = THREE.MathUtils.smoothstep(rev, 0, .35) * (1 - exit);
    hb.mesh.visible = tau >= 0 && fade > .01; if (!hb.mesh.visible) return;
    const head = trail(dr, dr.d, new THREE.Vector3()), back = trail(dr, dr.d - 1.5, new THREE.Vector3());
    const sx = head.clone().project(cam).x - back.clone().project(cam).x;
    // r2: wider dead band so the head does not flicker between facings on near-vertical screen motion.
    if (sx > .03) hb.target = -1; else if (sx < -.03) hb.target = 1;
    hb.mirror += THREE.MathUtils.clamp(hb.target - hb.mirror, -dt / .14, dt / .14);
    const m = Math.abs(hb.mirror) < .25 ? Math.sign(hb.mirror || 1) * .25 : hb.mirror;
    const h = NEW_HEAD_H, w = h * 400 / 380;
    // r3: the image's neck base (uv 0.55, 0.04) sits exactly on the tube start, so head and body are one piece.
    const neck = trail(dr, dr.d - .05 * BODY_L, new THREE.Vector3());
    hb.mesh.quaternion.copy(cam.quaternion); hb.mesh.scale.set(w * m, h, 1);
    hb.mesh.position.copy(neck).addScaledVector(right, (.5 - .55) * w * m).addScaledVector(camUp, (.5 - .04) * h);
    hb.mat.uniforms.uFade!.value = fade;
  });
}
// ?head=3d (08/12): the Tripo head v4 as a real mesh at the path nose, oriented by the body frame at s = 0 (forward =
// head-ward tangent, up = banked N; no billboard). Its neck stub fades into the tube start; one energy skin for both.
const HEAD_3D = V3 && !SKIN_LONG && params.get("head") === "3d";
const H3 = { pitch: THREE.MathUtils.degToRad(Number(params.get("hp") ?? -15)), join: Number(params.get("hj") ?? .05),
  neckR: .185, neck: new THREE.Vector3(-.155, -.28, 0), fit: Number(params.get("hf") ?? .72), upright: Number(params.get("hu") ?? .65) };
const head3dMat = new THREE.ShaderMaterial({
  uniforms: { uNormal: { value: null as THREE.Texture | null }, uFade: { value: 1 }, uHot: { value: 1.7 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  vertexShader: /* glsl */`
    varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying float vY;
    void main() { vUv = uv; vY = position.y; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`
    uniform sampler2D uNormal; uniform float uFade; uniform float uHot;
    varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying float vY;
    ${ENERGY_GLSL}
    void main() {
      // Tripo normal map in a derivative tangent frame (scales, brows, mane), no base colour.
      vec3 n = normalize(vN), dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
      vec3 t = dp1 * du2.y - dp2 * du1.y, b = dp2 * du1.x - dp1 * du2.x; float sc = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-12));
      vec3 mn = texture2D(uNormal, vUv, 1.5).xyz * 2.0 - 1.0; mn.xy *= 0.6; // r3: softer, larger scale forms; no powdery speckle
      vec3 pn = normalize(t * sc * mn.x + b * sc * mn.y + n * mn.z);
      if (!gl_FrontFacing) pn = -pn;
      if (!(dot(pn, pn) > 0.5) || dot(t, t) < 1e-14 || dot(b, b) < 1e-14) pn = n; // r2: degenerate UV derivatives gave black speckles
      vec3 V = normalize(cameraPosition - vW);
      float cav = clamp(mn.z, 0.0, 1.0);
      // Additive layers (mane, horns, far side) stack, so the head core is thinner than the body's; same recipe.
      // r2: a depth pre-pass keeps only the front surface, so the head is a solid translucent volume like the tube
      // (no stacked line-art layers) and takes the body's full core.
      vec3 col = energySkin(pn, V, mix(0.5, 1.5, cav * cav), 0.85); // r3: same core as the body // front surface only, but at the body's brightness: no white-out
      float g = 1.0 - clamp(abs(dot(n, V)), 0.0, 1.0);
      col += vec3(1.0, 0.8, 0.45) * smoothstep(0.8, 0.97, g) * (uHot - 1.0) * 0.5; // only the head's rim goes HDR (> 1) for bloom
      float neck = smoothstep(-0.46, -0.3, vY); // short fade only: the tube end hides inside the neck (depth)
      gl_FragColor = vec4(max(col, 0.0) * neck * uFade, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const heads3d: THREE.Mesh[] = [];
async function loadHead3d(): Promise<void> {
  if (!HEAD_3D) return;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync("/art-src/lab/models/dragon-head-v4/dragon-head-v4.tripo-web.glb");
  let geo: THREE.BufferGeometry | undefined;
  gltf.scene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || geo) return;
    geo = o.geometry as THREE.BufferGeometry;
    const src = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
    head3dMat.uniforms.uNormal!.value = src.normalMap; // the Tripo colour map is never shown
  });
  for (let i = 0; i < 3; i++) {
    const mesh = new THREE.Mesh(geo, head3dMat.clone()); (mesh.material as THREE.ShaderMaterial).uniforms.uNormal!.value = head3dMat.uniforms.uNormal!.value;
    mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false; mesh.matrixAutoUpdate = false; view.layers.fx.add(mesh); heads3d.push(mesh);
    // Depth-only pre-pass (opaque queue, drawn first): hides the head's back layers and the tube snout inside it.
    const pre = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 })); pre.frustumCulled = false; pre.matrixAutoUpdate = false;
    mesh.add(pre); pre.matrix.identity();
  }
}
if (HEAD_3D) { uniforms.uEnergy.value = 1; uniforms.uNeckFlat.value = 1; uniforms.uThick.value *= 1.45; uniforms.uHeadCut.value = H3.join - .035; uniforms.uHeadCutW.value = .05; }
/** Tube spine on the CPU, as the vertex shader builds it (v3 has no travelling wave: amp 0). */
function rowAt(x: number, row: number, k: number, out: THREE.Vector4): THREE.Vector4 {
  const fx = THREE.MathUtils.clamp(x, 0, 1) * 63, i0 = Math.floor(fx), i1 = Math.min(i0 + 1, 63), f = fx - i0;
  const o0 = ((row * 3 + k) * SAMPLES + i0) * 4, o1 = ((row * 3 + k) * SAMPLES + i1) * 4;
  return out.set(pathData[o0]! + (pathData[o1]! - pathData[o0]!) * f, pathData[o0 + 1]! + (pathData[o1 + 1]! - pathData[o0 + 1]!) * f,
    pathData[o0 + 2]! + (pathData[o1 + 2]! - pathData[o0 + 2]!) * f, pathData[o0 + 3]! + (pathData[o1 + 3]! - pathData[o0 + 3]!) * f);
}
const q4 = new THREE.Vector4(), hT = new THREE.Vector3(), hN = new THREE.Vector3(), hB = new THREE.Vector3();
function spineAt(s: number, row: number, out: THREE.Vector3, n?: THREE.Vector3): THREE.Vector3 {
  rowAt(s, row, 0, q4); out.set(q4.x, q4.y, q4.z); const bk = q4.w;
  if (n) {
    rowAt(s, row, 1, q4); hT.set(q4.x, q4.y, q4.z).normalize(); rowAt(s, row, 2, q4); n.set(q4.x, q4.y, q4.z);
    n.addScaledVector(hT, -n.dot(hT)).normalize(); hB.crossVectors(hT, n);
    n.multiplyScalar(Math.cos(bk)).addScaledVector(hB, Math.sin(bk));
  }
  return out;
}
function tubeRadius(s: number, len: number): number {
  const nf = uniforms.uNeckFlat.value;
  let r = THREE.MathUtils.lerp(THREE.MathUtils.lerp(.11, .3, nf), .42, THREE.MathUtils.smoothstep(s, 0, .075));
  r -= .07 * (1 - nf) * Math.exp(-(((s - .145) / .035) ** 2));
  r *= THREE.MathUtils.lerp(1, .05, THREE.MathUtils.smoothstep(s, .32, 1));
  return r * Math.min(len, 8) / 7.5 * uniforms.uThick.value;
}
const hBasis = new THREE.Matrix4(), hPitch = new THREE.Matrix4(), hJ = new THREE.Vector3(), hF = new THREE.Vector3(), hU = new THREE.Vector3(), hS = new THREE.Vector3(), hQ = new THREE.Vector3();
function updateHeads3d(): void {
  heads3d.forEach((mesh, i) => {
    const dr = dragons[i], mat = mesh.material as THREE.ShaderMaterial;
    if (!dr) { mesh.visible = false; return; }
    const tau = time - dr.delay, rev = THREE.MathUtils.clamp(tau / REVEAL_S, 0, 1);
    const exit = dr.exitAt < Infinity ? THREE.MathUtils.clamp((time - dr.exitAt) / .25, 0, 1) : 0;
    const fade = THREE.MathUtils.smoothstep(rev, 0, .35) * (1 - exit);
    mesh.visible = tau >= 0 && fade > .01; if (!mesh.visible) return;
    // Frame at s = 0: forward = head-ward tangent of the tube spine, up = banked N, side = forward × up.
    spineAt(0, i, hF, hU); hF.sub(spineAt(.008, i, hJ)).normalize();
    hU.addScaledVector(hF, -hU.dot(hF)).normalize();
    // r3: keep the crown up: blend the banked up toward world +Y (projected), so a hard bank never lays the head flat.
    hS.set(0, 1, 0).addScaledVector(hF, -hF.y); if (hS.lengthSq() > 1e-4) hU.lerp(hS.normalize(), H3.upright).normalize();
    hS.crossVectors(hF, hU);
    const k = tubeRadius(H3.join, dr.len) / H3.neckR * H3.fit;
    hBasis.makeBasis(hF, hU, hS).multiply(hPitch.makeRotationZ(H3.pitch)).scale(hQ.setScalar(k));
    // The model's neck centre sits on the tube axis at s = join.
    spineAt(H3.join, i, hJ); hQ.copy(H3.neck).applyMatrix4(hBasis);
    mesh.matrix.copy(hBasis).setPosition(hJ.sub(hQ)); mesh.matrixWorldNeedsUpdate = true;
    mat.uniforms.uFade!.value = fade; mesh.children[0]!.visible = fade > .6;
  });
}
// ?head=sdf (08/12, research approach 1): the code-drawn SDF head baked once with surface nets, attached at the tube
// front like ?head=3d (frame from the spine at s = 0, crown kept up). core=gold: opaque tinted core + additive rim;
// otherwise the body's additive feather look over a depth pre-pass. Fur by triplanar mapping of the body still.
const HEAD_SDF = V3 && !SKIN_LONG && params.get("head") === "sdf", SDF_CUT = Number(params.get("hj") ?? .1), SDF_FIT = Number(params.get("hf") ?? 1);
const SDF_CORE = params.get("core") === "gold";
const sdfVS = /* glsl */`
  varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN;
  void main() { vL = position; vLN = normal; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const sdfFur = /* glsl */`
  float fur(vec3 p, vec3 n) { vec3 b = pow(abs(n), vec3(4.0)); b /= b.x + b.y + b.z;
    return dot(texture2D(uBody, p.yz * 1.6).rgb, vec3(0.333)) * b.x + dot(texture2D(uBody, p.xz * 1.6).rgb, vec3(0.333)) * b.y + dot(texture2D(uBody, p.xy * 1.6).rgb, vec3(0.333)) * b.z; }`;
function sdfMat(kind: "core" | "shell" | "pre"): THREE.Material {
  if (kind === "pre") return new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4, side: THREE.DoubleSide });
  return new THREE.ShaderMaterial({
    uniforms: { uBody: uniforms.uBody, uTint: { value: new THREE.Color(1, .7, .26) }, uFade: { value: 1 }, uCore: { value: SDF_CORE ? 1 : 0 } },
    transparent: kind === "shell", depthWrite: kind === "core", blending: kind === "shell" ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
    vertexShader: sdfVS,
    fragmentShader: /* glsl */`
      uniform sampler2D uBody; uniform vec3 uTint; uniform float uFade; uniform float uCore;
      varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN;
      ${sdfFur}
      void main() {
        vec3 n = normalize(vN), V = normalize(cameraPosition - vW); if (dot(n, V) < 0.0) n = -n;
        float ndv = clamp(dot(n, V), 0.0, 1.0), f = fur(vL, normalize(vLN)), neck = smoothstep(-0.5, -0.3, vL.x);
        vec3 col;
        ${kind === "core" ? `vec3 L = normalize(vec3(0.35, 1.0, 0.25)); float lam = clamp(dot(n, L) * 0.6 + 0.4, 0.0, 1.0);
        col = mix(uTint * 0.12, uTint, lam * lam) * (0.55 + 0.8 * smoothstep(0.1, 0.6, f)) + vec3(1.0, 0.95, 0.85) * pow(max(dot(reflect(-L, n), V), 0.0), 18.0) * 0.35;
        float sock = 1.0 - smoothstep(0.1, 0.2, length(vec3(vL.x - 0.62, vL.y - 0.17, abs(vL.z) - 0.21))); col *= 1.0 - 0.8 * sock; // dark eye socket
        float lip = exp(-pow((vL.y + 0.2) / 0.03, 2.0)) * smoothstep(0.5, 0.65, vL.x); col *= 1.0 - 0.7 * lip; // mouth line
        gl_FragColor = vec4(col, 1.0);` : `if (uCore > 0.5) col = (vec3(1.0, 0.92, 0.75) * 0.6 + uTint * 0.5) * pow(1.0 - ndv, 2.2) * (0.8 + 0.8 * f);
        else col = vec3(1.0, 0.95, 0.88) * (f * 1.7 + 0.1) * mix(0.4, 1.0, smoothstep(0.04, 0.55, ndv)) + vec3(1.0, 0.72, 0.32) * smoothstep(0.35, 0.05, ndv) * 0.7;
        gl_FragColor = vec4(min(col, vec3(0.9)) * neck * uFade, 1.0);`}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
interface SdfHead { root: THREE.Group; jaw: THREE.Group; mats: THREE.ShaderMaterial[]; lastQ?: THREE.Quaternion }
const sdfLog: { t: number; row: number; rot: number }[] = [];
const headsSdf: SdfHead[] = [];
let sdfBakeMs = -1;
if (HEAD_SDF) {
  const g = bakeDragonHead(Number(params.get("hres") ?? 64)); sdfBakeMs = g.ms; console.info(`[dragon] SDF head baked in ${g.ms.toFixed(1)} ms`);
  const eyeGeo = new THREE.SphereGeometry(.1, 16, 12), eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, .95, .2), toneMapped: false }), pupilMat = new THREE.MeshBasicMaterial({ color: 0x120800 });
  for (let i = 0; i < 3; i++) {
    const root = new THREE.Group(); root.matrixAutoUpdate = false; root.visible = false; view.layers.fx.add(root);
    const jaw = new THREE.Group(); jaw.position.set(...JAW_HINGE); root.add(jaw);
    const mats: THREE.ShaderMaterial[] = [];
    for (const [geo, parent] of [[g.head, root], [g.jaw, jaw]] as const) {
      if (SDF_CORE) { const m = sdfMat("core") as THREE.ShaderMaterial; mats.push(m); const c = new THREE.Mesh(geo, m); c.renderOrder = 3; c.frustumCulled = false; parent.add(c); }
      else { const pre = new THREE.Mesh(geo, sdfMat("pre")); pre.frustumCulled = false; parent.add(pre); }
      const sm = sdfMat("shell") as THREE.ShaderMaterial; mats.push(sm); const sh = new THREE.Mesh(geo, sm); sh.renderOrder = 4; sh.frustumCulled = false; parent.add(sh);
    }
    for (const z of [-1, 1]) {
      const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(EYE[0] + .02, EYE[1] - .01, EYE[2] * z); e.scale.set(1.25, .85, 1); e.renderOrder = 5; root.add(e);
      const pu = new THREE.Mesh(eyeGeo, pupilMat); pu.position.set(EYE[0] + .03, EYE[1] - .01, EYE[2] * z + z * .075); pu.scale.set(.16, .7, .25); pu.renderOrder = 6; root.add(pu); // slit pupil
    }
    headsSdf.push({ root, jaw, mats });
  }
}
function updateHeadsSdf(): void {
  headsSdf.forEach((h, i) => {
    const dr = dragons[i];
    if (!dr) { h.root.visible = false; return; }
    const tau = time - dr.delay, exit = dr.exitAt < Infinity ? THREE.MathUtils.clamp((time - dr.exitAt) / .25, 0, 1) : 0;
    const fade = THREE.MathUtils.smoothstep(THREE.MathUtils.clamp(tau / REVEAL_S, 0, 1), 0, .35) * (1 - exit);
    h.root.visible = tau >= 0 && fade > .01; if (!h.root.visible) return;
    // sdf4: exactly the tube head's own frame (follow-r3: carried normal, 1.5 s ease to upright, lead 0.8 m, w 0.38,
    // 12° clamp; same basis headLog measures), anchored on the tube end at s = SDF_CUT of the same spine. No world-up override.
    if (!dr.hq || !dr.hpos) { h.root.visible = false; return; }
    if (Math.max(0, (dr.d - dr.total) / dr.len) > SDF_CUT * .5) { h.root.visible = false; return; } // eaten at the hit like the tube head
    const k = SDF_CUT * dr.len / 1.36 * SDF_FIT; // snout tip lands on the old tube tip (s = 0)
    hBasis.makeRotationFromQuaternion(dr.hq).scale(hQ.setScalar(k)).setPosition(dr.hpos);
    h.root.matrix.copy(hBasis); h.root.matrixWorldNeedsUpdate = true;
    { const q = new THREE.Quaternion().setFromRotationMatrix(hPitch.extractRotation(hBasis)); if (h.lastQ && dr.lastT !== undefined) sdfLog.push({ t: +time.toFixed(4), row: i, rot: +THREE.MathUtils.radToDeg(h.lastQ.angleTo(q)).toFixed(2) }); h.lastQ = q; }
    h.jaw.rotation.z = -(.06 + .06 * Math.sin(time * 1.7 + i)); // jaw breathes open a little
    const tint = i === 1 ? [.3, .62, 1] : [1, .7, .26];
    h.mats.forEach(m => { m.uniforms.uFade!.value = fade; (m.uniforms.uTint!.value as THREE.Color).setRGB(tint[0]!, tint[1]!, tint[2]!); });
  });
}
// ?head=flame (flame1, owner 08/12: "k cần giống rồng nữa"): an energy flame / comet tip on the exact follow-r3 head
// frame and anchor of the tube head (dr.hq / dr.hpos, the same basis headLog measures). A tapered spearhead (hot
// white-gold core -> tint), a soft halo, 3 flickering flame tongues peeling back with lag, and shed sparks.
const HEAD_FLAME = V3 && !SKIN_LONG && params.get("head") === "flame", FLAME_CUT = Number(params.get("fj") ?? .09), FLAME_TIP = 1.5;
const flameGeo = (() => { // lathe along +x: neck (x = -0.35, r 0.3) -> slight bulge -> sharp point at x = FLAME_TIP
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40, x = -0.35 + t * (FLAME_TIP + 0.35); pts.push(new THREE.Vector2(0.34 * (1 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.6))) * Math.pow(1 - t, 0.85) + 1e-3, x)); }
  const g = new THREE.LatheGeometry(pts, 32); g.rotateZ(-Math.PI / 2); return g; // lathe axis y -> +x
})();
const flameMat = (halo: boolean): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uTint: { value: new THREE.Color(1, .7, .26) }, uFade: { value: 1 }, uTime: uniforms.uTime },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: halo ? THREE.BackSide : THREE.FrontSide,
  vertexShader: /* glsl */`varying vec3 vW; varying vec3 vN; varying vec3 vL; uniform float uTime;
    void main() { vec3 p = position; ${halo ? "p *= vec3(1.08, 1.45, 1.45);" : ""} float fl = sin(uTime * 23.0 + p.x * 9.0) * 0.03 * smoothstep(0.2, 1.4, p.x); p.y += fl; p.z += fl * 0.7;
      vL = p; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`uniform vec3 uTint; uniform float uFade; uniform float uTime; varying vec3 vW; varying vec3 vN; varying vec3 vL;
    void main() { vec3 V = normalize(cameraPosition - vW), n = normalize(vN); float ndv = abs(dot(n, V));
      float neck = smoothstep(-0.35, 0.05, vL.x), t = clamp((vL.x + 0.35) / ${(FLAME_TIP + .35).toFixed(3)}, 0.0, 1.0);
      float flick = 0.85 + 0.15 * sin(uTime * 31.0 + vL.x * 14.0) * sin(uTime * 17.0 - vL.x * 6.0);
      ${halo ? `vec3 col = uTint * 0.35 * pow(ndv, 2.0) * (1.0 - t * 0.6); col = min(col, vec3(0.9));`
        : `float core = pow(ndv, 3.0); vec3 hot = vec3(1.0, 0.95, 0.8);
      vec3 col = mix(uTint * 0.75, hot, core) * (0.6 + 0.6 * smoothstep(0.3, 1.0, t)) * flick;
      col = min(col, vec3(0.9)) + hot * 0.6 * smoothstep(0.75, 1.0, core) * smoothstep(0.45, 0.95, t); // only the thin core blooms (> 1)`}
      gl_FragColor = vec4(col * neck * uFade, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const tongueMat = new THREE.ShaderMaterial({
  uniforms: { uTint: { value: new THREE.Color(1, .7, .26) }, uFade: { value: 1 }, uTime: uniforms.uTime, uBend: { value: 0 }, uSeed: { value: 0 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: /* glsl */`uniform float uTime; uniform float uBend; uniform float uSeed; varying vec2 vUv;
    void main() { vUv = uv; float u = uv.x, k = uSeed; // ribbon from the tip back along the body: x = 1.2 -> -1.6, peeling out
      float ang = k * 2.094 + 0.4 * sin(uTime * 3.0 + k * 5.0);
      vec3 out1 = vec3(0.0, cos(ang), sin(ang));
      vec3 p = vec3(mix(1.0, -1.8, u), 0.0, 0.0) + out1 * (0.18 + 0.55 * u * u + 0.05 * sin(uTime * 9.0 + u * 8.0 + k * 3.0));
      p.z += uBend * u * u * 1.2; // lag: the tongues trail to the outside of the turn
      p += cross(out1, vec3(1.0, 0.0, 0.0)) * (uv.y - 0.5) * 0.38 * (1.0 - 0.6 * u);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
  fragmentShader: /* glsl */`uniform vec3 uTint; uniform float uFade; uniform float uTime; varying vec2 vUv;
    void main() { float d = abs(vUv.y - 0.5) * 2.0, u = vUv.x;
      float a = (1.0 - smoothstep(0.2, 1.0, d)) * smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.55, 1.0, u)) * (0.75 + 0.25 * sin(uTime * 20.0 + u * 12.0));
      vec3 col = min(mix(vec3(1.0, 0.92, 0.75), uTint, smoothstep(0.1, 0.7, u)) * 0.85, vec3(0.9));
      gl_FragColor = vec4(col * a * uFade, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const SPARK_N = 160;
interface FlameHead { root: THREE.Group; mats: THREE.ShaderMaterial[]; tongues: THREE.ShaderMaterial[]; sparks: THREE.Points; sp: Float32Array; sv: Float32Array; sl: Float32Array; next: number; lastQ?: THREE.Quaternion }
const headsFlame: FlameHead[] = [];
if (HEAD_FLAME) {
  const tongueGeo = new THREE.PlaneGeometry(1, 1, 24, 2);
  const dotTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d")!; const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  for (let i = 0; i < 3; i++) {
    const root = new THREE.Group(); root.matrixAutoUpdate = false; root.visible = false; view.layers.fx.add(root);
    const halo = flameMat(true), tip = flameMat(false);
    const hm = new THREE.Mesh(flameGeo, halo); hm.renderOrder = 4; hm.frustumCulled = false; root.add(hm);
    const tm = new THREE.Mesh(flameGeo, tip); tm.renderOrder = 5; tm.frustumCulled = false; root.add(tm);
    const tongues: THREE.ShaderMaterial[] = [];
    for (let k = 0; k < 3; k++) { const m = tongueMat.clone(); m.uniforms.uTime = uniforms.uTime; m.uniforms.uSeed!.value = k; tongues.push(m); const me = new THREE.Mesh(tongueGeo, m); me.renderOrder = 5; me.frustumCulled = false; root.add(me); }
    const sp = new Float32Array(SPARK_N * 3), sc = new Float32Array(SPARK_N * 3), geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(sp, 3)); geo.setAttribute("color", new THREE.BufferAttribute(sc, 3));
    const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ size: .2, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sparks.frustumCulled = false; view.layers.fx.add(sparks);
    headsFlame.push({ root, mats: [halo, tip], tongues, sparks, sp, sv: new Float32Array(SPARK_N * 3), sl: new Float32Array(SPARK_N), next: 0 });
  }
}
let flameRnd = mulberry(91);
const fTip = new THREE.Vector3(), fBack = new THREE.Vector3();
function updateHeadsFlame(): void {
  headsFlame.forEach((h, i) => {
    const dr = dragons[i], dt = 1 / 60;
    if (!dr || !dr.hq || !dr.hpos) { h.root.visible = false; h.sparks.visible = false; return; }
    const tau = time - dr.delay, exit = dr.exitAt < Infinity ? THREE.MathUtils.clamp((time - dr.exitAt) / .25, 0, 1) : 0;
    const fade = THREE.MathUtils.smoothstep(THREE.MathUtils.clamp(tau / REVEAL_S, 0, 1), 0, .35) * (1 - exit);
    const eaten = Math.max(0, (dr.d - dr.total) / dr.len) > FLAME_CUT * .5;
    h.root.visible = tau >= 0 && fade > .01 && !eaten; h.sparks.visible = tau >= 0;
    const k = FLAME_CUT * dr.len / FLAME_TIP;
    hBasis.makeRotationFromQuaternion(dr.hq).scale(hQ.setScalar(k)).setPosition(dr.hpos);
    h.root.matrix.copy(hBasis); h.root.matrixWorldNeedsUpdate = true;
    const q = new THREE.Quaternion().setFromRotationMatrix(hPitch.extractRotation(hBasis));
    // lag: yaw rate (deg/frame) bends the tongues to the outside of the turn
    let bend = 0; if (h.lastQ) { const dq = h.lastQ.clone().invert().multiply(q); bend = THREE.MathUtils.clamp(-2 * dq.y * 8, -1, 1); }
    h.lastQ = q;
    const tint = i === 1 ? [.3, .62, 1] : [1, .7, .26];
    [...h.mats, ...h.tongues].forEach(m => { m.uniforms.uFade!.value = fade; (m.uniforms.uTint!.value as THREE.Color).setRGB(tint[0]!, tint[1]!, tint[2]!); });
    h.tongues.forEach(m => { m.uniforms.uBend!.value += (bend - m.uniforms.uBend!.value) * .15; });
    // sparks: emit from the tip, drift back and out, 0.5 s life
    fTip.set(FLAME_TIP * .85, 0, 0).applyMatrix4(hBasis); fBack.set(-1, 0, 0).transformDirection(hBasis);
    if (h.root.visible) for (let e = 0; e < 3; e++) {
      const j = h.next; h.next = (h.next + 1) % SPARK_N;
      h.sp[j * 3] = fTip.x; h.sp[j * 3 + 1] = fTip.y; h.sp[j * 3 + 2] = fTip.z; h.sl[j] = .35 + .3 * flameRnd();
      h.sv[j * 3] = fBack.x * 3 + (flameRnd() - .5) * 2.4; h.sv[j * 3 + 1] = fBack.y * 3 + (flameRnd() - .5) * 2.4; h.sv[j * 3 + 2] = fBack.z * 3 + (flameRnd() - .5) * 2.4;
    }
    const col = h.sparks.geometry.getAttribute("color") as THREE.BufferAttribute;
    for (let j = 0; j < SPARK_N; j++) {
      h.sl[j] = Math.max(0, h.sl[j]! - dt); const a = Math.min(1, h.sl[j]! / .3) * .85;
      for (let c = 0; c < 3; c++) h.sp[j * 3 + c] = h.sp[j * 3 + c]! + h.sv[j * 3 + c]! * dt;
      col.setXYZ(j, (.5 + .5 * tint[0]!) * a, (.5 + .5 * tint[1]!) * a, (.45 + .5 * tint[2]!) * a);
    }
    h.sparks.geometry.getAttribute("position").needsUpdate = true; col.needsUpdate = true;
  });
}
// ?head=dir8 (dir1, owner 09/12): the Codex xm48 8-direction head atlas (4×2: E SE S SW / W NW N NE, screen
// directions; try1 gold, try2 azure). A camera-facing card at the follow-r3 head point (same dr.hq / dr.hpos the
// headLog measures); each frame the head's forward is projected to the screen, the two nearest cells crossfade and
// the card turns by the residual angle, so a turn never pops. Halo card + shed sparks. Alpha blend from luminance.
const HEAD_DIR8 = V3 && !SKIN_LONG && params.get("head") === "dir8", DIR_CUT = Number(params.get("dj") ?? .12), DIR_SIZE = Number(params.get("hs") ?? 1), DIR_OFF = Number(params.get("doff") ?? 0);
const DIR_ANG = [0, -45, -90, -135, 180, 135, 90, 45];
/** dir2: per atlas cell, the neck/mane root (cell uv, y down) and the head's width there (cell units), measured from the pixels (try1, try2). */
const DIR_ROOT: Record<string, { rx: number; ry: number; w: number; len: number }[]> = {"1": [{"rx": 0.2266, "ry": 0.4467, "w": 0.1797, "len": 0.6289}, {"rx": 0.3645, "ry": 0.2527, "w": 0.2431, "len": 0.6049}, {"rx": 0.4939, "ry": 0.2031, "w": 0.3438, "len": 0.5547}, {"rx": 0.6338, "ry": 0.2509, "w": 0.2486, "len": 0.6049}, {"rx": 0.7812, "ry": 0.445, "w": 0.1719, "len": 0.6367}, {"rx": 0.7271, "ry": 0.6089, "w": 0.2265, "len": 0.5911}, {"rx": 0.4947, "ry": 0.7031, "w": 0.2266, "len": 0.5508}, {"rx": 0.2697, "ry": 0.6095, "w": 0.221, "len": 0.5939}], "2": [{"rx": 0.2461, "ry": 0.4472, "w": 0.3789, "len": 0.5938}, {"rx": 0.2889, "ry": 0.2306, "w": 0.1851, "len": 0.6795}, {"rx": 0.4972, "ry": 0.1914, "w": 0.3945, "len": 0.5352}, {"rx": 0.706, "ry": 0.2333, "w": 0.1795, "len": 0.674}, {"rx": 0.7617, "ry": 0.443, "w": 0.3711, "len": 0.5938}, {"rx": 0.6644, "ry": 0.609, "w": 0.2817, "len": 0.4447}, {"rx": 0.499, "ry": 0.707, "w": 0.3398, "len": 0.5234}, {"rx": 0.3321, "ry": 0.6094, "w": 0.2955, "len": 0.4475}]};
 // cell i -> screen angle (deg, x right, y up)
const dirMat = (atlas: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uAtlas: { value: (() => { const t = texLoader.load(atlas); t.colorSpace = THREE.SRGBColorSpace; return t; })() }, uA: { value: 0 }, uB: { value: 1 }, uMix: { value: 0 }, uTint: { value: new THREE.Color(1, .7, .26) }, uFade: { value: 1 } },
  transparent: true, depthWrite: false, depthTest: false,
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`uniform sampler2D uAtlas; uniform float uA; uniform float uB; uniform float uMix; uniform vec3 uTint; uniform float uFade; varying vec2 vUv;
    vec3 cell(float i) { vec2 o = vec2(mod(i, 4.0), 1.0 - floor(i / 4.0)), q = clamp(vUv, 0.002, 0.998); return texture2D(uAtlas, (o + q) / vec2(4.0, 2.0)).rgb; } /* flipY texture: atlas row 0 at v 0.5..1 */
    void main() { vec3 c = mix(cell(uA), cell(uB), uMix); float l = dot(c, vec3(0.333));
      float a = smoothstep(0.04, 0.45, l) * uFade * smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
      vec3 col = min(mix(uTint * 0.9, vec3(1.0, 0.97, 0.9), smoothstep(0.45, 0.95, l)) * (0.35 + 0.75 * l), vec3(0.9));
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
interface Dir8Head { card: THREE.Mesh; halo: THREE.Mesh; mat: THREE.ShaderMaterial; sparks: THREE.Points; sp: Float32Array; sv: Float32Array; sl: Float32Array; next: number; ang?: number }
const headsDir8: Dir8Head[] = [];
if (HEAD_DIR8) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const dotTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!; const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  for (let i = 0; i < 3; i++) {
    const mat = dirMat(`/art-src/lab/vfx/dragon-vfx/head/head-8dir.v1-try${i === 1 ? 2 : 1}.png`);
    const card = new THREE.Mesh(quad, mat); card.renderOrder = 6; card.frustumCulled = false; card.visible = false; view.layers.fx.add(card);
    const halo = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ map: dotTex, color: new THREE.Color(1, .7, .26), transparent: true, opacity: .35, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    halo.renderOrder = 5; halo.frustumCulled = false; halo.visible = false; view.layers.fx.add(halo);
    const sp = new Float32Array(SPARK_N * 3), sc = new Float32Array(SPARK_N * 3), geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(sp, 3)); geo.setAttribute("color", new THREE.BufferAttribute(sc, 3));
    const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ size: .16, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sparks.frustumCulled = false; view.layers.fx.add(sparks);
    headsDir8.push({ card, halo, mat, sparks, sp, sv: new Float32Array(SPARK_N * 3), sl: new Float32Array(SPARK_N), next: 0 });
  }
}
const dP = new THREE.Vector3(), dF = new THREE.Vector3(), dS0 = new THREE.Vector3(), dS1 = new THREE.Vector3();
function updateHeadsDir8(): void {
  const cam = view.camera;
  headsDir8.forEach((h, i) => {
    const dr = dragons[i], dt = 1 / 60;
    if (!dr || !dr.hq || !dr.hpos) { h.card.visible = h.halo.visible = false; return; }
    const tau = time - dr.delay, exit = dr.exitAt < Infinity ? THREE.MathUtils.clamp((time - dr.exitAt) / .25, 0, 1) : 0;
    const fade = THREE.MathUtils.smoothstep(THREE.MathUtils.clamp(tau / REVEAL_S, 0, 1), 0, .35) * (1 - exit);
    const eaten = Math.max(0, (dr.d - dr.total) / dr.len) > DIR_CUT * .5, vis = tau >= 0 && fade > .01 && !eaten;
    h.card.visible = h.halo.visible = vis; h.sparks.visible = tau >= 0;
    dF.set(1, 0, 0).applyQuaternion(dr.hq);                                    // head forward (same frame as headLog)
    dP.copy(dr.hpos);                                                          // dir2: neck end = tube end at s = DIR_CUT
    dS0.copy(dP).project(cam); dS1.copy(dP).addScaledVector(dF, 1).project(cam);
    const sx = (dS1.x - dS0.x) * cam.aspect, sy = dS1.y - dS0.y;
    let ang = THREE.MathUtils.radToDeg(Math.atan2(sy, sx)) + DIR_OFF; if (h.ang !== undefined) { let dd = ang - h.ang; dd -= 360 * Math.round(dd / 360); ang = h.ang + dd * .5; } h.ang = ang;
    const a8 = ((ang % 360) + 360) % 360, f = a8 / 45, lo = Math.floor(f) % 8, hi = (lo + 1) % 8, w = f - Math.floor(f);
    const idx = (deg: number): number => DIR_ANG.findIndex(x => ((x + 360) % 360) === deg);
    const ca = idx(lo * 45), cb = idx(hi * 45), mixW = THREE.MathUtils.smoothstep(w, .2, .8);
    h.mat.uniforms.uA!.value = ca; h.mat.uniforms.uB!.value = cb; h.mat.uniforms.uMix!.value = mixW; h.mat.uniforms.uFade!.value = fade;
    if (params.get("dcell")) { h.mat.uniforms.uA!.value = h.mat.uniforms.uB!.value = Number(params.get("dcell")); }
    // card turns so the blended cell axis lines up with the neck's screen direction
    const cellAng = (Math.floor(f) + mixW) * 45, resid = THREE.MathUtils.degToRad(a8 - cellAng);
    const rt = DIR_ROOT[i === 1 ? "2" : "1"]!, ra = rt[ca]!, rb = rt[cb]!;
    const rx = ra.rx + (rb.rx - ra.rx) * mixW, ry = ra.ry + (rb.ry - ra.ry) * mixW, rw = ra.w + (rb.w - ra.w) * mixW;
    const neckW = 2 * tubeRadius(DIR_CUT, dr.len) * (1 + .18 * uniforms.uBody2.value) * DIR_SIZE;
    const size = neckW / Math.max(.12, rw);                                    // mane root as wide as the neck on screen
    const ox0 = (rx - .5) * size, oy0 = (.5 - ry) * size, c = Math.cos(resid), sn = Math.sin(resid);
    const ox = ox0 * c - oy0 * sn, oy = ox0 * sn + oy0 * c;                    // root offset after the card turn
    const camR = dS0.set(1, 0, 0).applyQuaternion(cam.quaternion), camU = dS1.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const dirX = Math.cos(THREE.MathUtils.degToRad(a8)), dirY = Math.sin(THREE.MathUtils.degToRad(a8)), back = .15 * neckW; // root overlaps the neck by ~15 %
    h.card.position.copy(dP).addScaledVector(camR, -ox - dirX * back).addScaledVector(camU, -oy - dirY * back);
    h.card.quaternion.copy(cam.quaternion); if (!params.get("dcell")) h.card.rotateZ(resid); h.card.scale.setScalar(size);
    h.halo.visible = false;
    const tint = !SDF_CORE ? [1, 1, 1] : i === 1 ? [.3, .62, 1] : [1, .7, .26]; // dir2: white version untinted
    (h.mat.uniforms.uTint!.value as THREE.Color).setRGB(tint[0]!, tint[1]!, tint[2]!); (h.halo.material as THREE.MeshBasicMaterial).color.setRGB(tint[0]!, tint[1]!, tint[2]!); (h.halo.material as THREE.MeshBasicMaterial).opacity = .18 * fade;
    if (vis) for (let e = 0; e < 2; e++) {
      const j = h.next; h.next = (h.next + 1) % SPARK_N;
      h.sp[j * 3] = dP.x + (flameRnd() - .5) * size * .4; h.sp[j * 3 + 1] = dP.y + (flameRnd() - .5) * size * .3; h.sp[j * 3 + 2] = dP.z + (flameRnd() - .5) * size * .4; h.sl[j] = .35 + .35 * flameRnd();
      for (let c = 0; c < 3; c++) h.sv[j * 3 + c] = -dF.getComponent(c) * 2.5 + (flameRnd() - .5) * 1.6;
    }
    const col = h.sparks.geometry.getAttribute("color") as THREE.BufferAttribute;
    for (let j = 0; j < SPARK_N; j++) {
      h.sl[j] = Math.max(0, h.sl[j]! - dt); const al = Math.min(1, h.sl[j]! / .3) * .8;
      for (let c = 0; c < 3; c++) h.sp[j * 3 + c] = h.sp[j * 3 + c]! + h.sv[j * 3 + c]! * dt;
      col.setXYZ(j, (.5 + .5 * tint[0]!) * al, (.5 + .5 * tint[1]!) * al, (.45 + .5 * tint[2]!) * al);
    }
    h.sparks.geometry.getAttribute("position").needsUpdate = true; col.needsUpdate = true;
  });
}
const dragonsMesh = new THREE.Mesh(base, SKIN_BOARD ? boardMaterial : SKIN_LONG ? longMaterial : material);
dragonsMesh.frustumCulled = false; dragonsMesh.name = "energy-dragons"; view.layers.fx.add(dragonsMesh);
// ---------- r16 dragon parts (08/12 owner: "vẽ theo cách bạn vẽ hình trong video… chân rồng co lại khi bay"): horns,
// whiskers, mane and four tucked legs built like the body: ribbons and cards placed on the same curve frame in the
// vertex shader (spine() of the path texture), textured with the existing feather / mane / leg stills, additive, <= 0.9.
// ?head=old hides horns, mane and whiskers (and keeps the teardrop head); ?legs=0 hides the legs.
const PART_N = 113; // + 109-112 wingtip streaks (?wing2=1)
const PART_N_W3 = 109; // w3: 63-64 snout wedge, 65-84 mane crest, 85-108 side fur tufts (?body=lush)
const PART_N_W2 = 63; // + 31-32 wings (?wings=1), 33-56 western wings (?wings=4), 57-62 simple head parts // r25: 15-30 tube legs (leg + 3 claws, ×4)
const PART_N_OLD = 15; // 0-1 horns, 2-3 whiskers, 4-5 mane, 6-7 front legs, 8-9 rear legs, 10 head card, 11-14 leg cards (fl fr rl rr)
const LUSH = params.get("body") === "lush"; // w3: mane crest, side tufts, a little more volume
const HEAD_SIMPLE = params.get("headArt") === "simple", WINGS4 = params.get("wings") === "4"; // w2: simple code-drawn head, 4 western wings
const HEAD_ART = HEAD_SIMPLE ? "0" : /^([abc]2?|0)$/.test(params.get("headArt") ?? "") ? params.get("headArt")! : "b2", LEG_ART = params.get("legArt") === "v1" || params.get("legArt") === "v3", LEG_TUBE = !params.get("legArt") || params.get("legArt") === "tube" || params.get("legArt") === "small" || params.get("legArt") === "brush" || params.get("legArt") === "brush2", LEG_SMALL = params.get("legArt") === "small", LEG_BRUSH = params.get("legArt") === "brush" || params.get("legArt") === "brush2", LEG_BRUSH2 = params.get("legArt") === "brush2";
const HEAD_V2 = HEAD_ART.endsWith("2"), LEG_V = params.get("legArt") === "v1" ? 1 : 3; // r22: v2 top-down heads, v3 sleek legs by default
const partsGeo = new THREE.InstancedBufferGeometry();
{
  const pos: number[] = [], index: number[] = [], NU = 28, NV = 10; // r28: 10 ring segments so the legs are round tubes
  for (let id = 0; id < PART_N; id++) {
    const o = pos.length / 3;
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) pos.push(i / NU, j / NV, id);
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = o + i * (NV + 1) + j, b = a + NV + 1; index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  partsGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); partsGeo.setIndex(index);
  partsGeo.setAttribute("aParams", aParams); partsGeo.setAttribute("aShape", aShape); partsGeo.setAttribute("aTail", aTail);
}
const partTex = (path: string): THREE.Texture => { const t = texLoader.load(path); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
const PARTS_VS = TUBE_VS.split("void main()")[0] + /* glsl */`
    uniform float uShowHead; uniform float uShowLegs; uniform float uShowHeadArt; uniform float uShowLegArt; uniform float uHeadAy; uniform float uHeadTop; uniform float uLegV3; uniform float uShowLegTube; uniform float uLegSmall; uniform float uLegBrush; uniform float uWings; uniform float uWings4; uniform float uHeadSimple; uniform float uLush; uniform float uBig; uniform float uSdfHead; uniform float uFlameHead;
    varying vec2 vUv; varying float vId; varying float vM; varying vec3 vNp; varying vec3 vWp;
    void frameAt(float s, out vec3 C, out vec3 T, out vec3 U, out vec3 Sd) {
      vec3 N, B, n1, b1; C = spine(s, N, B);
      T = normalize(spine(min(s + 0.008, 1.0), n1, b1) - spine(max(s - 0.008, 0.0), n1, b1)); // head → tail
      vec3 up = vec3(0.0, 1.0, 0.0); U = up - T * dot(up, T);
      U = length(U) > 0.05 ? normalize(U) : normalize(N); Sd = normalize(cross(T, U));
    }
    void main() {
      float u = position.x, v = position.y, id = position.z, L = aShape.x;
      float sH = headS() * mix(1.0, 1.75, uDHead), side = mod(id, 2.0) < 0.5 ? -1.0 : 1.0;
      vec3 C, T, U, Sd, p; float sAt = 0.0, show = 1.0;
      if (id < 1.5) { // horns: thin bent ribbons from the skull top, swept back and up, tapering
        sAt = 0.36 * sH; frameAt(sAt, C, T, U, Sd); float r = radius(sAt), Lh = 2.8 * r * (1.0 + 0.4 * uHeadSimple + 0.4 * uV5 + 0.25 * uHead2 * (1.0 - uCoreBody));
        vec3 dirH = normalize(T * (0.55 + 0.6 * u) + U * (0.9 - 0.7 * u) + Sd * side * 0.32);
        p = C + U * r * 0.75 + Sd * side * r * 0.45 + dirH * Lh * u + U * Lh * 0.35 * u * (1.0 - u);
        if (uHeadSimple > 0.5 && (uCoreBody > 0.5 || uHead2 > 0.5)) { // w4: volumetric horn tube
          vec3 hn1 = normalize(cross(dirH, U) + vec3(1e-4, 0.0, 0.0)), hn2 = cross(hn1, dirH); float ang = v * 6.2831853;
          p += (hn1 * cos(ang) + hn2 * sin(ang)) * r * (0.2 + 0.06 * uHead2 * (1.0 - uCoreBody)) * (1.0 - 0.85 * u);
        } else p += (Sd * side * 0.6 + U * 0.4) * (v - 0.5) * r * (1.0 + 0.8 * uHeadSimple) * (1.0 - 0.8 * u);
        show = uShowHead * (1.0 - uSdfHead);
      } else if (id < 3.5) { // whiskers: ride the spine behind the snout, so they trail and bend with the path (lag for free)
        sAt = 0.15 * sH; float sw = sAt + u * 0.16; frameAt(sw, C, T, U, Sd); float r0 = radius(0.5 * sH);
        p = C + Sd * side * (r0 * 0.9 + u * L * 0.05) - U * r0 * (0.25 + 0.6 * u) + Sd * side * 0.25 * sin(6.2831853 * (1.4 * u - 0.7 * uTime) + aParams.w) * u;
        p += (U * 0.7 + Sd * 0.7) * (v - 0.5) * 0.2 * (1.0 - 0.7 * u);
        show = uShowHead * (1.0 - uHeadSimple) * (1.0 - uFlameHead);
      } else if (id < 5.5) { // mane: two feathery cards on the neck, rooted on the back, flowing tailward and out
        sAt = 0.5 * sH; float sm = sAt + u * 0.12; frameAt(sm, C, T, U, Sd); float r = radius(sm);
        vec3 out1 = normalize(U * 0.75 + Sd * side * 0.66);
        p = C + U * r * 0.8 + out1 * (r * 0.2 + v * r * mix(1.0, 0.45, u)) + Sd * side * 0.12 * sin(6.2831853 * (1.2 * u - 0.6 * uTime) + aParams.w) * u;
        show = uShowHead * (1.0 - uFlameHead);
      } else if (id > 64.5 && id < 108.5) { // w3 lush body: mane crest along the spine (65-84) and side fur tufts (85-108), mane stills, lag + wave
        bool crest = id < 84.5; float k = crest ? id - 65.0 : id - 85.0, n = crest ? 20.0 : 24.0;
        float sd = crest ? (mod(k, 2.0) < 0.5 ? -1.0 : 1.0) : (k < 11.5 ? -1.0 : 1.0), kk = crest ? k : mod(k, 12.0);
        float hs = fract(sin(id * 12.9898) * 43758.5453); float s0 = (crest ? mix(0.11, 0.7, kk / (n - 1.0)) : mix(0.16, 0.78, kk / 11.0) + 0.012 * sd) + (hs - 0.5) * 0.022 * uCoreBody;
        float len = crest ? mix(0.13, 0.04, kk / (n - 1.0)) : mix(0.07, 0.035, kk / 11.0);
        sAt = s0; float sm = s0 + u * len; frameAt(sm, C, T, U, Sd); float r = radius(s0), rm = radius(sm);
        float wv = sin(6.2831853 * (1.1 * u - 0.5 * uTime) + s0 * 30.0 + aParams.w);
        vec3 out1 = crest ? normalize(U * 0.85 + Sd * sd * 0.5) : normalize(Sd * sd * 0.8 - U * 0.25);
        float hgt = (crest ? r * mix(1.3, 0.55, kk / (n - 1.0)) * (1.0 + 0.3 * uV5) : r * 0.75) * mix(1.0, 0.65 + 0.7 * hs, uCoreBody);
        p = C + (crest ? U * rm * 0.75 : Sd * sd * rm * 0.85 + U * rm * 0.05) + out1 * (r * 0.1 + v * hgt * mix(1.0, 0.4, u)) + (Sd * sd * 0.6 + U * 0.4) * 0.1 * r * wv * u;
        show = uLush * (crest ? 1.0 : 1.0 - uCoreBody);
      } else if (id > 62.5 && id < 64.5) { // w3 snout wedge: a flat top plane over the snout, narrow at the nose, widening to the brow
        sAt = mix(0.0, 0.42, u) * sH; frameAt(sAt, C, T, U, Sd); float r = radius(0.45 * sH);
        p = C + U * r * mix(0.42, 0.72, u) + Sd * side * r * mix(0.12, 0.62, u) * v - T * r * 0.05 * (1.0 - u);
        show = uHeadSimple;
      } else if (id > 56.5 && id < 62.5) { // w2 simple head: brow ridge, glowing eye, jaw line per side (camera-facing strokes on the head frame)
        float k = id - 57.0, part = floor(k / 2.0); float sd = mod(k, 2.0) < 0.5 ? -1.0 : 1.0; vec3 V0; vec3 c, tg; float w;
        if (part < 0.5) { sAt = mix(0.12, 0.55, u) * sH; frameAt(sAt, C, T, U, Sd); float r = radius(0.45 * sH); c = C + U * r * mix(0.55, 0.85, u) + Sd * sd * r * mix(0.35, 0.62, u); tg = T; w = r * mix(0.2, 0.3, uCoreBody) * (0.6 + 0.6 * sin(3.14159 * u)); }
        else if (part < 1.5) { sAt = 0.36 * sH; frameAt(sAt, C, T, U, Sd); float r = radius(0.45 * sH); c = C + U * r * 0.5 + Sd * sd * r * mix(0.72, 0.78, uCoreBody) + U * r * 0.25 * uHead2 + T * r * (u - 0.5) * mix(mix(0.45, 0.6, uCoreBody), 0.9, uHead2); tg = T; w = r * mix(mix(0.16, 0.26, uCoreBody), 0.42, uHead2) * mix(sin(3.14159 * u), sqrt(max(sin(3.14159 * u), 0.0)), uHead2); }
        else { sAt = mix(0.02, 0.6, u) * sH; frameAt(sAt, C, T, U, Sd); float r = radius(0.45 * sH); c = C - U * r * mix(0.25, 0.6, u) + Sd * sd * r * mix(0.3, 0.7, u); tg = T; w = r * mix(mix(0.11, 0.16, uCoreBody), 0.22, uHead2 * (1.0 - uCoreBody)) * (0.5 + 0.5 * sin(3.14159 * u)); }
        V0 = normalize(cameraPosition - c); vec3 Wd = normalize(cross(normalize(tg), V0) + vec3(1e-4, 0.0, 0.0));
        p = c + Wd * (v - 0.5) * 2.0 * w; show = uHeadSimple;
      } else if (id > 32.5) { // w2 western wings: per wing 0 membrane, 1 arm, 2-4 finger spars, 5 wrist claw
        float k = id - 33.0, wg = id > 108.5 ? id - 109.0 : floor(k / 6.0), part = id > 108.5 ? 6.0 : k - wg * 6.0; bool front = wg < 1.5; float sd = mod(wg, 2.0) < 0.5 ? -1.0 : 1.0;
        sAt = front ? 0.2 : 0.55; frameAt(sAt, C, T, U, Sd); float r = radius(sAt), W = 0.12 * L * (front ? 1.0 : mix(0.45, 0.55, uCoreBody)) * mix(1.0, uBig, uCoreBody);
        float fold = smoothstep(0.25, 0.7, T.y); // head-down dive: wings fold back
        float ph = fract(0.38 * uTime + (front ? 0.0 : 0.143)), ph2 = fract(ph - 0.06); // wing2: fast downstroke (35 %), slow upstroke; tips follow through
        float fy = ph < 0.35 ? cos(3.14159 * ph / 0.35) : -cos(3.14159 * (ph - 0.35) / 0.65), fy2 = ph2 < 0.35 ? cos(3.14159 * ph2 / 0.35) : -cos(3.14159 * (ph2 - 0.35) / 0.65);
        float fl = mix(mix(0.3 + 0.5 * sin(6.2831853 * 0.38 * uTime + (front ? 0.0 : 0.9)), 0.3 + 0.5 * fy, uWing2), -0.1, fold);
        float flT = mix(fl, mix(0.3 + 0.58 * fy2, -0.1, fold), uWing2);
        vec3 D = normalize(Sd * sd * cos(fl) + U * sin(fl));
        vec3 C2, T2, U2, S2; frameAt(min(sAt + 0.06, 1.0), C2, T2, U2, S2); // the outer wing lags along the path in turns
        vec3 D2 = normalize(S2 * sd * cos(flT) + U2 * sin(flT)), Tb = normalize(mix(T2, T2 * 1.0 + D2 * 0.0, 0.0));
        float sp = mix(1.0, 0.45, fold);
        vec3 R0 = C + U * r * 0.45 + Sd * sd * r * 0.5;
        vec3 E = R0 + D * W * 0.38 * sp - T * W * 0.1;
        vec3 Wt = mix(E + D * W * 0.42 * sp + T * W * 0.12, C2 + U2 * r * 0.45 + D2 * W * 0.8 * sp + T2 * W * 0.02, 0.5) + U * W * 0.06;
        vec3 F0 = Wt + D2 * W * 0.55 * sp + Tb * W * (0.18 + 0.4 * fold);
        vec3 F1 = Wt + D2 * W * 0.32 * sp + Tb * W * (0.55 + 0.2 * fold);
        vec3 F2 = Wt + D2 * W * 0.05 * sp + Tb * W * 0.78;
        frameAt(min(sAt + (front ? 0.11 : 0.06), 1.0), C2, T2, U2, S2); vec3 B = C2 + U2 * r * 0.35 + S2 * sd * r * 0.5;
        vec3 c, tg; float w;
        if (part < 0.5) { // membrane: fan from the wrist to the boundary E-F0-F1-F2-B-R0, scalloped between spars
          float q = u * 6.0, sg = floor(min(q, 5.999)), t = q - sg; // boundary E-F0-F1-F2-B-R0-E
          vec3 a0 = sg < 0.5 ? E : sg < 1.5 ? F0 : sg < 2.5 ? F1 : sg < 3.5 ? F2 : sg < 4.5 ? B : R0;
          vec3 a1 = sg < 0.5 ? F0 : sg < 1.5 ? F1 : sg < 2.5 ? F2 : sg < 3.5 ? B : sg < 4.5 ? R0 : E;
          vec3 bd = mix(a0, a1, t);
          float sc = (sg > 0.5 && sg < 3.5) ? 0.22 * sin(3.14159 * t) : 0.0; bd = mix(bd, Wt, sc);
          p = mix(Wt, bd, v);
          c = p; tg = vec3(1.0, 0.0, 0.0); w = 0.0;
        } else {
          if (part < 1.5) { if (u < 0.5) { c = mix(R0, E, u * 2.0); tg = E - R0; } else { c = mix(E, Wt, u * 2.0 - 1.0); tg = Wt - E; } w = W * mix(mix(0.06, 0.035, u), mix(0.09, 0.055, u), uCoreBody) * (1.0 + 0.2 * uWing2); }
          else if (part < 4.5) { vec3 F = part < 2.5 ? F0 : part < 3.5 ? F1 : F2; c = mix(Wt, F, u) + U * W * 0.04 * sin(3.14159 * u); tg = F - Wt; w = W * mix(0.03 * (1.0 - 0.85 * u), 0.05 * (1.0 - 0.8 * u), uCoreBody) * (1.0 + 0.25 * uWing2); }
          else if (part > 5.5) { vec3 bk = normalize(T2 * 0.9 - D2 * 0.15); c = F0 + bk * W * 0.7 * u - D2 * W * 0.05 * u * u; tg = bk; w = W * 0.07 * (1.0 - 0.8 * u); } // wingtip streak
          else { vec3 tipc = Wt - T * W * 0.12 + U * W * 0.06; c = mix(Wt, tipc, u) + U * W * 0.04 * u * u; tg = tipc - Wt; w = W * 0.025 * (1.0 - 0.9 * u); }
          vec3 V0 = normalize(cameraPosition - c), Wd = normalize(cross(normalize(tg), V0) + vec3(1e-4, 0.0, 0.0));
          p = c + Wd * (v - 0.5) * 2.0 * w;
        }
        show = uWings4 * (part > 5.5 ? uWing2 : 1.0); vNp = vec3(aParams.w, 0.0, 0.0); // dragon id for the tint
      } else if (id > 30.5) { // w1 wings (owner: try wings): flowing feather-energy sheets from the shoulders, swept back, slow flap, tip lags along the path
        sAt = 0.2; float sw2 = sAt + 0.07 * u; frameAt(sw2, C, T, U, Sd); float r = radius(sAt), Lw = 0.2 * L;
        float fl = 0.32 + 0.28 * sin(6.2831853 * 0.35 * uTime + aParams.w) * u - 0.1 * u;
        vec3 dir = normalize(Sd * side * cos(fl) + U * sin(fl));
        vec3 lead = C + U * r * 0.45 + dir * (r * 0.5 + Lw * u) + T * Lw * 0.45 * u * u + U * Lw * 0.12 * sin(3.14159 * u);
        float chord = Lw * mix(0.55, 0.12, u) * (1.0 + 0.15 * sin(6.2831853 * (v * 0.8 - 0.4 * uTime) + u * 4.0) * v);
        p = lead + T * chord * v + dir * Lw * 0.12 * v * v;
        show = uWings;
      } else if (id > 14.5) { // r25 tube legs: hip inside the belly -> thigh -> knee -> shin folded back -> foot, + 3 claws
        float k = id - 15.0, leg = floor(k / 4.0), j = k - leg * 4.0; bool front = leg < 1.5; float sd = mod(leg, 2.0) < 0.5 ? -1.0 : 1.0;
        sAt = front ? 0.2 : 0.55; frameAt(sAt, C, T, U, Sd); float r = L * (front ? 0.045 : 0.055); // r29: leg length from the body length so it reads at 55°
        vec3 V = normalize(cameraPosition - C);
        float sw = 0.18 * sin(6.2831853 * 0.45 * uTime + aParams.w + (front ? 0.0 : 1.4) + sd * 0.7); // slight lagging sway
        float R0 = max(radius(sAt), 0.85 * r); // r28: real tube legs, hip radius 0.45 × the body radius
        // r31: hip bulge starts inside the body; gentle knee pressed to the belly; shin folds back under it
        vec3 H = C + Sd * sd * radius(sAt) * 0.15 - U * radius(sAt) * 0.15;
        vec3 K = H + Sd * sd * r * 0.65 - U * r * 0.55 - T * r * 0.1;
        vec3 A = K + T * r * (1.35 + sw) + U * r * 0.22 - Sd * sd * r * 0.1;
        vec3 P = A + T * r * 0.5 + U * r * 0.08;
        vec3 c, tg; float w;
        if (uLegBrush > 0.5) { // brush legs (owner 08/12): 1 curved ink stroke per leg, root lost in the belly fur, 3 crisp gold claw tips
          float Rb = radius(sAt) * (front ? 0.72 : 0.78), lag = 0.12 * sw;
          vec3 V0 = normalize(cameraPosition - C);
          H = C + Sd * sd * Rb * 0.5 - U * Rb * 0.3 - T * Rb * 0.15;
          vec3 Q = H - U * Rb * 0.75 + Sd * sd * Rb * 0.15 + T * Rb * 0.1;
          P = H + T * Rb * (1.45 + lag) - U * Rb * 0.55 + Sd * sd * Rb * 0.1;
          if (uLegBrush > 1.5) { // brush2 v2 (owner: folded Z): thigh down-forward 40°, crisp knee ~110°, shin back along the belly, foot down, claws curled under
            float rb = radius(sAt), R = rb * (front ? 0.62 : 1.05); // z5: front legs 0.65x (owner), rear unchanged
            H = C + Sd * sd * rb * 0.45 - U * rb * 0.6;
            vec3 Dn = normalize(U * 0.55 - Sd * sd * 0.84); // fold plane tilted outward so the Z reads from the 55° camera above
            vec3 dTh = normalize(-T * 0.68 - Dn * 0.73), dSh = normalize(T * 0.96 + Dn * (0.08 - 0.12 * lag)), dFt = normalize(T * 0.4 - Dn * 0.92);
            K = H + dTh * R * 1.1;
            A = K + dSh * R * 1.25;
            P = A + dFt * R * 0.42;
            if (j < 0.5) {
              const float J1 = 10.0 / 28.0, J2 = 22.0 / 28.0; // joints on grid vertices so they stay crisp
              // z5: rounded joints: average the Z polyline over a small window (keeps the fold angles, softens the corners)
              vec3 acc = vec3(0.0);
              for (int q = -2; q <= 2; q++) { float uq = clamp(u + float(q) * 0.03, 0.0, 1.0);
                acc += uq <= J1 ? mix(H, K, uq / J1) : uq <= J2 ? mix(K, A, (uq - J1) / (J2 - J1)) : mix(A, P, (uq - J2) / (1.0 - J2)); }
              c = acc / 5.0;
              float ua = clamp(u - 0.04, 0.0, 1.0), ub = clamp(u + 0.04, 0.0, 1.0);
              vec3 pa = ua <= J1 ? mix(H, K, ua / J1) : ua <= J2 ? mix(K, A, (ua - J1) / (J2 - J1)) : mix(A, P, (ua - J2) / (1.0 - J2));
              vec3 pb = ub <= J1 ? mix(H, K, ub / J1) : ub <= J2 ? mix(K, A, (ub - J1) / (J2 - J1)) : mix(A, P, (ub - J2) / (1.0 - J2));
              tg = pb - pa;
              w = u <= J1 ? R * mix(0.75, 0.32, smoothstep(0.0, 0.6, u / J1)) // fur cover at the thigh root
                : u <= J2 ? R * mix(0.3, 0.19, (u - J1) / (J2 - J1)) + R * 0.06 * exp(-pow((u - J1) / 0.05, 2.0))
                : R * mix(0.2, 0.16, (u - J2) / (1.0 - J2));
            } else {
              float f = j - 2.0; vec3 tip = P + dFt * R * 0.42 + T * R * 0.2 + Sd * sd * R * f * 0.26;
              c = mix(P, tip, u) - T * R * 0.2 * sin(3.14159 * u) + T * R * 0.3 * u * u * u; tg = tip - P; w = R * 0.12 * (1.0 - 0.9 * u);
            }
          } else
          if (j < 0.5) {
            float t = u, it = 1.0 - t; c = it * it * H + 2.0 * it * t * Q + t * t * P + Sd * sd * Rb * lag * t * t + U * Rb * 0.12 * sin(6.2831853 * t) * t;
            tg = 2.0 * it * (Q - H) + 2.0 * t * (P - Q); w = Rb * 0.2 * smoothstep(0.0, 0.3, t) * (1.0 - 0.7 * t * t);
          } else {
            float f = j - 2.0; vec3 dP = normalize(P - Q), tip = P + dP * Rb * 0.3 + Sd * sd * Rb * f * 0.2 - U * Rb * 0.1 * (1.0 - abs(f));
            c = mix(P - dP * Rb * 0.06, tip, u) - U * Rb * 0.06 * sin(3.14159 * u) + U * Rb * 0.07 * u * u; tg = tip - P; w = Rb * 0.045 * (1.0 - 0.92 * u);
          }
          vec3 tn = normalize(tg), Wd = normalize(cross(tn, V0) + vec3(1e-4, 0.0, 0.0));
          p = c + Wd * (v - 0.5) * 2.0 * w; vNp = V0; vWp = p;
        } else
        if (uLegSmall > 0.5) { // study r1 (owner: small, short, compact): fully folded under the belly, sizes from the body radius
          float Rb = radius(sAt) * (front ? 0.74 : 0.8), sw2 = 0.05 * sw;
          H = C + Sd * sd * Rb * 0.6 - U * Rb * 0.55;
          K = H - U * Rb * 0.5 + Sd * sd * Rb * 0.12 - T * Rb * 0.38;
          A = K + T * Rb * (0.8 + sw2) + U * Rb * 0.3 - Sd * sd * Rb * 0.04;
          P = A + T * Rb * 0.16 - U * Rb * 0.1;
          if (j < 0.5) {
            if (u < 0.4) { float t = u / 0.4; c = mix(H, K, t) - T * Rb * 0.06 * sin(3.14159 * t); tg = K - H; w = mix(0.3, 0.2, smoothstep(0.0, 1.0, t)); }
            else if (u < 0.85) { float t = (u - 0.4) / 0.45; c = mix(K, A, t); tg = mix(K - H, A - K, smoothstep(0.0, 0.35, t)); w = mix(0.17, 0.12, t) + 0.06 * exp(-pow(t / 0.1, 2.0)); }
            else { float t = (u - 0.85) / 0.15; c = mix(A, P, t); tg = P - A; w = mix(0.12, 0.14, t) * (1.0 - 0.3 * smoothstep(0.7, 1.0, t)); }
            w *= Rb;
          } else { // three short claws curled closed under the foot
            float f = j - 2.0; vec3 tip = P + T * Rb * 0.34 + Sd * sd * Rb * f * 0.13 - U * Rb * 0.06;
            c = mix(P, tip, u) - U * Rb * 0.14 * sin(3.14159 * u) + U * Rb * 0.12 * u * u; tg = tip - P; w = Rb * 0.075 * (1.0 - 0.8 * u); // hooked, tip curls back up to the belly
          }
        } else
        if (j < 0.5) { // the leg: three segments with eased joints
          if (u < 0.4) { float t = u / 0.4; c = mix(H, K, t); tg = K - H; w = mix(0.75, 0.42, smoothstep(0.0, 1.0, t)); } // hip bulge -> thick thigh
          else if (u < 0.85) { float t = (u - 0.4) / 0.45; c = mix(K, A, t); tg = mix(K - H, A - K, smoothstep(0.0, 0.3, t)); w = mix(0.42, 0.3, t) + 0.06 * exp(-pow(t / 0.15, 2.0)); }
          else { float t = (u - 0.85) / 0.15; c = mix(A, P, t); tg = P - A; w = mix(0.3, 0.36, t) * (1.0 - 0.35 * smoothstep(0.75, 1.0, t)); }
          w *= R0;
        } else { // claws: short curved hooks fanning from the foot
          float f = j - 2.0; vec3 tip = P + T * r * 0.7 + Sd * sd * r * f * 0.32 - U * r * 0.2;
          c = mix(P, tip, u) - U * r * 0.08 * sin(3.14159 * u); tg = tip - P; w = R0 * 0.14 * (1.0 - 0.92 * u);
        }
        if (uLegBrush < 0.5) {
        vec3 tn = normalize(tg), n1 = normalize(cross(tn, U) + vec3(1e-4, 0.0, 0.0)), n2 = cross(n1, tn);
        float ang = v * 6.2831853; vec3 nrm = n1 * cos(ang) + n2 * sin(ang);
        p = c + nrm * w; vNp = nrm; vWp = p; }
        show = uShowLegTube;
      } else if (id > 9.5) { // r19 art cards (xm86 head, xm87 tucked legs): billboard roll about the tangent, never upside down
        vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        if (id < 10.5) { // head: neck anchor on the tube, snout along the head's forward axis
          sAt = 0.1; frameAt(sAt, C, T, U, Sd); vec3 V = normalize(cameraPosition - C), F = normalize(-T + V * dot(T, V) * 0.7); // r20: tilt toward the screen plane so it never goes edge-on
          vec3 Wd = normalize(cross(V, F) + vec3(0.0, 1e-4, 0.0)); if (dot(Wd, camUp) < 0.0) Wd = -Wd;
          if (uHeadTop > 0.5) { vec3 Fs = -T + V * dot(T, V); F = length(Fs) > 0.25 ? normalize(Fs) : normalize(mix(camUp, Fs, 0.5)); /* r29: snout kept in the screen plane */ Wd = normalize(cross(V, F) + vec3(0.0, 1e-4, 0.0)); if (dot(Wd, Sd) < 0.0) Wd = -Wd; } // r29: billboard about the snout axis, so the top-down head is never seen edge-on (it was the bright "blade") // r22: the top-down head lies in the body's dorsal plane
          float Wc = min(mix(0.22, 0.26, uHeadTop) * L, mix(4.4, 5.0, uHeadTop)), Hc = 0.5 * Wc;
          p = C + F * (u - 0.031) * Wc + Wd * (v - uHeadAy) * Hc;
          show = uShowHeadArt;
        } else { // legs: hip on the belly side, the card hangs back along the body (tucked) with a slight lagging sway
          bool front = id < 12.5; float sd = mod(id, 2.0) < 0.5 ? 1.0 : -1.0; // fl, rl: -1; fr, rr: +1
          sAt = front ? 0.2 : 0.55; frameAt(sAt, C, T, U, Sd); float r = radius(sAt);
          float Hg = min(mix(0.12, 0.105, uLegV3) * L, 2.4) * (front ? 1.0 : 1.2), sw = 0.12 * sin(6.2831853 * 0.45 * uTime + aParams.w + (front ? 0.0 : 1.4));
          vec3 D = normalize(T * (mix(0.6, 0.85, uLegV3) + sw) - U * 0.3 + Sd * sd * mix(0.75, 0.58, uLegV3)), V = normalize(cameraPosition - C);
          vec3 Wd = normalize(cross(V, D) + vec3(0.0, 1e-4, 0.0)); if (dot(Wd, T) * sd < 0.0) Wd = -Wd;
          vec3 hip = C + Sd * sd * r * mix(0.75, 0.6, uLegV3) - U * r * 0.35;
          vec2 hipUv = uLegV3 > 0.5 ? (id < 11.5 ? vec2(283.0, 90.0) : id < 12.5 ? vec2(297.0, 90.0) : id < 13.5 ? vec2(282.0, 90.0) : vec2(300.0, 85.0))
            : (id < 11.5 ? vec2(273.0, 94.0) : id < 12.5 ? vec2(239.0, 94.0) : id < 13.5 ? vec2(262.0, 93.0) : vec2(246.0, 89.0));
          hipUv = vec2(hipUv.x / 512.0, 1.0 - hipUv.y / 512.0);
          p = hip + Wd * (u - hipUv.x) * Hg - D * (v - hipUv.y) * Hg;
          show = uShowLegArt;
        }
      } else { // legs: cards folded flat back along the belly, claws closed; slight lagging sway
        bool front = id < 7.5; sAt = front ? 0.2 : 0.55; frameAt(sAt, C, T, U, Sd); float r = radius(sAt);
        float Lg = (front ? 3.0 : 3.4) * r, Wg = (front ? 1.4 : 1.6) * r;
        vec3 outD = normalize(Sd * side * 0.75 - U * 0.65);
        float sw = 0.08 * sin(6.2831853 * (0.5 * uTime) + aParams.w + (front ? 0.0 : 1.3) + side) * u;
        p = C + Sd * side * r * 0.7 - U * r * 0.45 + T * Lg * u + outD * Wg * (v - 0.15) + Sd * side * sw * Lg - U * 0.1 * r * u;
        show = uShowLegs;
      }
      float rev = aParams.x, ex = aParams.y, cut = aParams.z;
      vM = show * (1.0 - smoothstep(rev - 0.05, rev, sAt)) * (1.0 - smoothstep(1.0 - ex * 1.06 - 0.05, 1.0 - ex * 1.06, sAt)) * smoothstep(cut, cut + 0.04, max(sAt, 0.05)) * uBody2;
      vUv = vec2(u, v); vId = id; vGlow = aShape.w;
      gl_Position = vM > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
    }`;
const partsMat = new THREE.ShaderMaterial({
  uniforms: { ...uniforms, uShowHead: { value: params.get("head") === "old" || HEAD_ART !== "0" ? 0 : 1 }, uShowLegs: { value: params.get("legs") === "0" || LEG_ART || LEG_SMALL || LEG_BRUSH || params.get("legArt") === "0" || WINGS4 ? 0 : 1 },
    uShowHeadArt: { value: HEAD_ART !== "0" && params.get("head") !== "old" ? 1 : 0 }, uShowLegArt: { value: LEG_ART ? 1 : 0 }, uShowLegTube: { value: LEG_TUBE && !WINGS4 ? 1 : 0 }, uLegSmall: { value: LEG_SMALL ? 1 : 0 }, uLegBrush: { value: LEG_BRUSH2 ? 2 : LEG_BRUSH ? 1 : 0 }, uWings: { value: params.get("wings") === "1" ? 1 : 0 }, uWings4: { value: WINGS4 ? 1 : 0 }, uHeadSimple: { value: HEAD_SIMPLE && params.get("head") !== "sdf" && params.get("head") !== "flame" && params.get("head") !== "dir8" ? 1 : 0 }, uSdfHead: { value: ["sdf", "flame", "dir8"].includes(params.get("head") ?? "") ? 1 : 0 }, uFlameHead: { value: params.get("head") === "flame" || params.get("head") === "dir8" ? 1 : 0 }, uLush: { value: LUSH ? 1 : 0 },
    uHeadAy: { value: 1 - ({ a: 259, b: 266, c: 253, a2: 253, b2: 252, c2: 251 } as Record<string, number>)[HEAD_ART === "0" ? "b" : HEAD_ART]! / 512 },
    uHeadArt: { value: partTex(`/art-src/lab/vfx/dragon-vfx/head-play-v1/head-play-${HEAD_ART === "0" ? "b" : HEAD_ART[0]}.${HEAD_V2 ? "v2" : "v1"}.png`) },
    uHeadTop: { value: HEAD_V2 ? 1 : 0 }, uLegV3: { value: LEG_V === 3 ? 1 : 0 },
    uLegFl: { value: partTex(`/art-src/lab/vfx/dragon-vfx/legs-tucked-v1/legs-tucked-fl-v${LEG_V}.png`) }, uLegFr: { value: partTex(`/art-src/lab/vfx/dragon-vfx/legs-tucked-v1/legs-tucked-fr-v${LEG_V}.png`) },
    uLegRl: { value: partTex(`/art-src/lab/vfx/dragon-vfx/legs-tucked-v1/legs-tucked-rl-v${LEG_V}.png`) }, uLegRr: { value: partTex(`/art-src/lab/vfx/dragon-vfx/legs-tucked-v1/legs-tucked-rr-v${LEG_V}.png`) },
    uMane: { value: partTex("/art-src/lab/vfx/dragon-vfx/mane/mane-long.v2-try1-alpha-v3.png") },
    uLegs: { value: partTex("/art-src/lab/vfx/dragon-vfx/legs/legs.v1-try1.png") } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: PARTS_VS,
  fragmentShader: /* glsl */`
    uniform sampler2D uBody; uniform sampler2D uMane; uniform sampler2D uLegs; uniform sampler2D uHeadArt; uniform sampler2D uLegFl; uniform sampler2D uLegFr; uniform sampler2D uLegRl; uniform sampler2D uLegRr; uniform float uTime; uniform float uLegV3; uniform float uLegSmall; uniform float uLegBrush; uniform float uWings4; uniform float uHeadSimple; uniform float uCoreBody; uniform float uV5; uniform float uHead2; uniform float uWing2;
    varying vec2 vUv; varying float vId; varying float vM; varying float vGlow; varying vec3 vNp; varying vec3 vWp;
    void main() {
      float u = vUv.x, v = vUv.y; vec3 col; float a;
      if (vId > 64.5 && vId < 108.5) { // w3 mane crest / side tufts: mane still (alpha v3), gold tips, soft root
        vec4 m = texture2D(uMane, vec2(0.03 + 0.94 * u, 0.85 - 0.7 * v));
        if (uV5 > 0.5 && vId < 84.5) { // w5: thick layered ribbon instead of the scribble still
          float fs = dot(texture2D(uBody, vec2(u * 0.6 - uTime * 0.15, v)).rgb, vec3(0.333));
          float band = smoothstep(0.0, 0.25, v) * (1.0 - smoothstep(0.75, 1.0, v));
          m = vec4(mix(vec3(0.85, 0.55, 0.18), vec3(1.0, 0.92, 0.75), v) * (0.6 + 0.6 * fs), band * (1.0 - smoothstep(0.8, 1.0, u)));
        }
        col = uCoreBody < 0.5 ? m.rgb * (vId < 84.5 ? 1.15 : 0.95) + vec3(1.0, 0.72, 0.32) * 0.35 * smoothstep(0.6, 1.0, u) * m.a : m.rgb * (uV5 > 0.5 && vId < 84.5 ? vec3(0.3) : vec3(0.55, 0.48, 0.36) * (vId < 84.5 ? 1.0 : 0.7) * (1.0 - 0.45 * uCoreBody)) + vec3(1.0, 0.7, 0.3) * 0.4 * smoothstep(0.5, 1.0, u) * m.a;
        a = m.a * smoothstep(0.0, 0.08, u) * (vId < 84.5 ? 1.0 : 0.8);
      } else if (vId > 62.5 && vId < 64.5) { // snout wedge: pale translucent plane, bright ridge line and side edge
        float d = v; col = vec3(0.95, 0.9, 0.82) * 0.22 + vec3(1.0, 0.9, 0.7) * 0.6 * (1.0 - smoothstep(0.0, 0.12, d)) + vec3(1.0, 0.8, 0.5) * 0.45 * smoothstep(0.85, 1.0, d);
        a = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.92, 1.0, u)) * (1.0 - smoothstep(0.97, 1.0, d));
      } else if (vId > 56.5 && vId < 62.5) { // simple head strokes: brow gold-white, eyes hot amber glow, jaw pale
        float k = vId - 57.0, part = floor(k / 2.0), d = abs(v - 0.5) * 2.0;
        col = part < 0.5 ? vec3(1.0, 0.86, 0.55) : part < 1.5 ? vec3(1.0, 0.62, 0.2) * 1.6 : vec3(0.95, 0.9, 0.82);
        a = (1.0 - smoothstep(0.4, 1.0, d)) * smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.9, 1.0, u));
        if (uHead2 > 0.5) {
          if (part > 0.5 && part < 1.5 && uCoreBody < 0.5) { float rr = length(vec2((u - 0.5) * 2.0, d)); col = mix(vec3(1.0, 0.95, 0.6), vec3(1.0, 0.55, 0.08), smoothstep(0.1, 0.5, rr)) * 1.3; a = 1.0 - smoothstep(0.6, 0.75, rr); } // crisp amber eye, hot centre
          else if (part > 1.5 && uCoreBody < 0.5) { col = vec3(1.0, 0.78, 0.4); a = (1.0 - smoothstep(0.3, 0.8, d)) * smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.9, 1.0, u)); } // gold jaw line
        }
      } else if (vId > 32.5) { // western wings: bright fur-textured spars, translucent veined membrane
        float k = vId - 33.0, part = vId > 108.5 ? 6.0 : k - floor(k / 6.0) * 6.0;
        vec3 fb = texture2D(uBody, vec2(u * 0.8 - uTime * 0.08 * (1.0 - uCoreBody), mix(0.2, 0.8, v))).rgb;
        if (part < 0.5) {
          float q = u * 6.0, vein = smoothstep(0.9, 1.0, 1.0 - abs(fract(q * 2.0) - 0.5) * 2.0) * smoothstep(0.1, 0.6, v) * step(q, 4.0);
          vec3 wt = mix(vec3(0.95, 0.85, 0.68), vNp.x > 0.85 ? vec3(0.3, 0.6, 1.0) : vec3(1.0, 0.66, 0.2), uCoreBody);
          col = wt * (0.07 + 0.2 * uCoreBody) + mix(vec3(1.0, 0.8, 0.45), wt, uCoreBody) * 0.32 * vein + vec3(1.0, 0.85, 0.6) * 0.35 * smoothstep(0.9, 1.0, v);
          if (uCoreBody < 0.5) col = vec3(0.95, 0.88, 0.74) * (0.02 + 0.04 * v) + fb * 0.035 + vec3(1.0, 0.8, 0.5) * 0.2 * vein + vec3(1.0, 0.9, 0.75) * 0.28 * smoothstep(0.92, 1.0, v); // w3 membrane
          if (uWing2 > 1.5) { vec3 wt2 = uCoreBody > 0.5 ? wt : vec3(0.95, 0.82, 0.6); float vein2 = smoothstep(0.82, 1.0, 1.0 - abs(fract(q * 2.0) - 0.5) * 2.0) * smoothstep(0.05, 0.5, v) * step(q, 4.0);
            col = col * 0.6 + wt2 * (0.06 + 0.05 * v) + wt2 * 0.45 * vein2 + vec3(1.0, 0.88, 0.65) * 0.25 * smoothstep(0.9, 1.0, v); } // wing2: fuller tinted membrane, stronger veins
          a = 1.0;
        } else { float d = abs(v - 0.5) * 2.0;
          col = mix(fb * 1.5 + vec3(1.0, 0.95, 0.85) * 0.55 * (1.0 - d), (fb * 0.9 + vec3(1.0, 0.86, 0.6) * 0.75 * (1.0 - d * d)) * 0.6, uCoreBody) + (part > 4.5 ? vec3(0.4, 0.25, 0.05) : vec3(0.0));
          a = 1.0 - smoothstep(0.45, 1.0, d);
          if (uWing2 > 1.5 && part < 5.5) { vec3 wt2 = uCoreBody > 0.5 ? (vNp.x > 0.85 ? vec3(0.35, 0.65, 1.0) : vec3(1.0, 0.72, 0.3)) : vec3(1.0, 0.9, 0.7); col = col * 0.75 + vec3(1.0, 0.97, 0.9) * 0.35 * (1.0 - smoothstep(0.0, 0.3, d)); a = 1.0 - smoothstep(0.6, 0.95, d); } // rigid spar: original look, crisp bright core line
          if (part > 5.5) { vec3 wt2 = uCoreBody > 0.5 ? (vNp.x > 0.85 ? vec3(0.4, 0.7, 1.0) : vec3(1.0, 0.78, 0.4)) : vec3(1.0, 0.92, 0.75); col = wt2 * 0.45; a = pow(1.0 - u, 2.0) * (1.0 - smoothstep(0.0, 1.0, d)); } }
      } else
      if (vId > 30.5) { // w1 wings: the body's fur + gold vein still along the span, feathered trailing edge, soft tip
        vec3 fb = texture2D(uBody, vec2(u * 1.2 - uTime * 0.06, mix(0.1, 0.9, v))).rgb; float fl = dot(fb, vec3(0.333));
        col = fb * 1.7 + vec3(1.0, 0.85, 0.6) * 0.05 * (1.0 - v);
        a = mix(1.0, smoothstep(0.08, 0.4, fl), smoothstep(0.35, 0.9, v)) * (1.0 - smoothstep(0.82, 1.0, u)) * smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.9, 1.0, v)) * 0.85;
      } else
      if (vId < 3.5) { // horns and whiskers: the body's feather still along the ribbon, soft edges, tapered tip
        vec3 f = texture2D(uBody, vec2(u * (vId < 1.5 ? 0.8 : 1.6) - uTime * 0.2, mix(0.3, 0.7, v))).rgb;
        a = (1.0 - pow(abs(v - 0.5) * 2.0, 2.0)) * (1.0 - smoothstep(0.75, 1.0, u)) * smoothstep(0.0, 0.08, u);
        col = mix(vec3(0.95), f * 1.6, 0.25) * 1.6; a *= smoothstep(0.0, 0.35, 1.0 - abs(v - 0.5) * 2.0) * 1.2; // r18: a solid bright core
        if (uHeadSimple > 0.5 && (uCoreBody > 0.5 || uHead2 > 0.5) && vId < 1.5) { float sh = 0.55 + 0.45 * sin(v * 6.2831853); col = mix(vec3(0.85, 0.8, 0.7), vec3(1.0, 0.75, 0.35), u) * (0.35 + 0.5 * sh) * (1.0 + 0.6 * uV5); a = (1.0 - smoothstep(0.85, 1.0, u)) * smoothstep(0.0, 0.05, u);
          if (uHead2 > 0.5 && uCoreBody < 0.5) { col = mix(vec3(0.22, 0.19, 0.15), vec3(0.5, 0.45, 0.36), 0.5 + 0.5 * sh) * (1.0 - 0.3 * u) * (1.0 - 0.4 * uCoreBody) + vec3(1.0, 0.72, 0.28) * (0.4 - 0.15 * uCoreBody) * smoothstep(0.25, -0.6, sin(v * 6.2831853)) + vec3(1.0, 0.75, 0.3) * 0.35 * smoothstep(0.6, 1.0, u); a = (1.0 - smoothstep(0.9, 1.0, u)); } } // w4: horn tube, ivory to gold tip
      } else if (vId < 5.5) { // mane still: root at its left, wisps to the right; alpha from the still
        vec4 m = texture2D(uMane, vec2(0.03 + 0.94 * u, 0.85 - 0.7 * v)); col = m.rgb; a = m.a * smoothstep(0.0, 0.06, u);
      } else if (vId > 14.5) { // r28 round tube legs shaded like body A: fibre still, view falloff, spine ridge, faint gold rim
        if (uLegBrush > 0.5) { // dry-brush stroke: bright core, soft streaky edges; claws crisp warm gold-white
          bool clw = vId - 15.0 - floor((vId - 15.0) / 4.0) * 4.0 > 0.5; float d = abs(v - 0.5) * 2.0;
          float st = dot(texture2D(uBody, vec2(u * 0.7 - uTime * 0.1, mix(0.1, 0.9, v))).rgb, vec3(0.333));
          if (uLegBrush > 1.5) { // brush2: fur-strand texture along the stroke, solid root, warm edge; claws crisp gold-white
            float fs = dot(texture2D(uBody, vec2(u * 0.5 - uTime * 0.08, mix(0.25, 0.75, v))).rgb, vec3(0.333));
            if (clw) { col = mix(vec3(1.0, 0.96, 0.86), vec3(1.0, 0.74, 0.36), u * u) * 1.25; a = (1.0 - smoothstep(0.5, 0.8, d)) * (1.0 - smoothstep(0.92, 1.0, u)); }
            else { // z5: the body's own fur + gold vein still (rgb), fibre fringe at the edges, furry root
              vec3 fb = texture2D(uBody, vec2(u * 0.9 - uTime * 0.1, mix(0.08, 0.92, v))).rgb; float fl = dot(fb, vec3(0.333));
              float root = 1.0 - smoothstep(0.0, 0.3, u);
              col = fb * 1.9 * mix(1.0, 0.75, d) + vec3(1.0, 0.92, 0.8) * 0.12 * (1.0 - d);
              a = mix(1.0 - smoothstep(0.6, 1.0, d), smoothstep(0.08, 0.35, fl), max(smoothstep(0.35, 0.8, d), root * 0.8)) * smoothstep(0.0, 0.08, u); }
          } else
          if (clw) { col = mix(vec3(1.0, 0.89, 0.63), vec3(1.0, 0.7, 0.32), u) * 0.85; a = (1.0 - smoothstep(0.55, 0.9, d)) * (1.0 - smoothstep(0.9, 1.0, u)); }
          else { col = mix(vec3(1.0, 0.92, 0.78) * (0.7 + 0.9 * st), vec3(0.85, 0.58, 0.25), smoothstep(0.35, 0.8, d)) + vec3(1.0, 0.8, 0.5) * 0.3 * smoothstep(0.6, 1.0, u);
            a = (1.0 - smoothstep(0.1, 0.95, d)) * mix(0.25, 1.0, smoothstep(0.12, 0.45, st + (1.0 - d) * 0.25)) * smoothstep(0.0, 0.3, u) * (1.0 - smoothstep(0.92, 1.0, u)); }
          col = min(col * a * vM * vGlow, vec3(0.9)); gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        vec3 vw = normalize(cameraPosition - vWp), nn = normalize(vNp); float ndv = dot(nn, vw);
        if (ndv < 0.0) discard; // front wall only, like the body's FrontSide
        vec3 f = texture2D(uBody, vec2(u * 0.9 - uTime * 0.12, mix(0.06, 0.94, abs(v - 0.5) * 2.0))).rgb;
        float ridge = smoothstep(0.2, 0.95, nn.y);
        // r31: body brightness (no hard core), feather fringe at the silhouette from the fibre still, soft gold rim
        float fl = dot(f, vec3(0.333));
        col = f * 1.9 * mix(0.45, 1.0, smoothstep(0.04, 0.55, ndv)) * (0.9 + 0.2 * ridge) + vec3(1.0, 0.7, 0.32) * smoothstep(0.32, 0.08, ndv) * 0.8; // r32: stronger gold rim outlines the leg
        if (uLegSmall > 0.5) { bool claw = vId - 15.0 - floor((vId - 15.0) / 4.0) * 4.0 > 0.5; float jn = claw ? smoothstep(0.3, 0.9, u) : exp(-pow((u - 0.4) / 0.07, 2.0)) * 0.7;
          col = (f * 1.1 + vec3(0.16)) * mix(0.3, 0.75, smoothstep(0.04, 0.6, ndv)) * (claw ? 1.15 : 1.0) + vec3(1.0, 0.72, 0.34) * (claw ? 0.75 : smoothstep(0.45, 0.1, ndv) * 0.6) * jn; // study r4 (best)
          a *= mix(0.55, 1.0, smoothstep(0.1, 0.4, fl)) * (claw ? 1.0 : smoothstep(0.0, 0.3, u)); }
        a = mix(1.0, smoothstep(0.05, 0.3, fl), smoothstep(0.2, 0.0, ndv)) * smoothstep(0.0, 0.15, u) * (vId - 15.0 - floor((vId - 15.0) / 4.0) * 4.0 > 0.5 ? 1.0 - smoothstep(0.7, 1.0, u) : 1.0);
      } else if (vId > 99.0) {
        float d = abs(v - 0.5) * 2.0;
        vec3 f = texture2D(uBody, vec2(u * 0.9 - uTime * 0.15, mix(0.2, 0.8, v))).rgb;
        // r26: the body's own feather fibre (alpha from its streaks), soft core, thin gold rim; root fades into the body
        float fl = dot(f, vec3(0.333));
        col = mix(vec3(0.5, 0.52, 0.56), f, 0.5) * 0.55 + vec3(0.95) * 0.45 * (1.0 - smoothstep(0.0, 0.22, d))
            + vec3(1.0, 0.68, 0.28) * 0.85 * smoothstep(0.6, 0.82, d) * (1.0 - smoothstep(0.86, 1.0, d));
        a = (1.0 - smoothstep(0.85, 1.0, d)) * smoothstep(0.0, 0.06, u);
      } else if (vId > 9.5) { // r19 art cards: black-background stills, additive; soft card edges
        vec3 t = vId < 10.5 ? texture2D(uHeadArt, vUv).rgb : vId < 11.5 ? texture2D(uLegFl, vUv).rgb : vId < 12.5 ? texture2D(uLegFr, vUv).rgb : vId < 13.5 ? texture2D(uLegRl, vUv).rgb : texture2D(uLegRr, vUv).rgb;
        float e = smoothstep(0.0, 0.04, u) * smoothstep(1.0, 0.96, u) * smoothstep(0.0, 0.04, v) * smoothstep(1.0, 0.96, v);
        col = t * (vId < 10.5 ? 1.35 : mix(1.6, 1.3, uLegV3)); a = e * smoothstep(0.02, 0.08, max(t.r, max(t.g, t.b)));
      } else { // leg still (xm50 try1, folded row), recoloured to bản A white by its luminance
        bool front = vId < 7.5; vec2 c0 = front ? vec2(0.25, 0.0) : vec2(0.75, 0.0);
        vec3 l = texture2D(uLegs, c0 + vec2(0.03 + 0.2 * u, 0.04 + 0.42 * v)).rgb; float lum = dot(l, vec3(0.299, 0.587, 0.114));
        col = vec3(1.0, 0.98, 0.94) * min(1.0, lum * 4.0); a = smoothstep(0.03, 0.12, lum); // r18: bright leg contours
      }
      col = min(col * a * vM * vGlow, vec3(0.9));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
if (HEAD_ART !== "0" && params.get("head") !== "old" && !HEAD_NEW && !HEAD_3D) { uniforms.uHeadCut.value = .055; uniforms.uHeadCutW.value = .06; } // r19: the head card replaces the tube snout, soft neck crossfade
const partsMesh = new THREE.Mesh(partsGeo, partsMat);
partsMesh.frustumCulled = false; partsMesh.renderOrder = 2; partsMesh.name = "dragon-parts"; view.layers.fx.add(partsMesh);
// ---------- Two layers (08/12, Gemini research energy-dragon-research-gemini-2026-12-07): an opaque lit CORE under the
// additive shell. Same geometry, path texture and vertex shader; NormalBlending, depth write, alpha test. Real light and
// dark (wrap lambert from a fixed key, darker belly, cool blue-grey -> pearl ramp, Fresnel rim) so the head has volume.
const coreMaterial = new THREE.ShaderMaterial({
  uniforms: { ...uniforms, uCoreK: { value: .86 } }, transparent: true, depthWrite: true, blending: THREE.NormalBlending, side: THREE.DoubleSide, // 2lop r4: the tube winding faces inward; draw both, depth keeps the near wall
  vertexShader: TUBE_VS,
  fragmentShader: /* glsl */`
    uniform sampler2D uBody; uniform float uTime; uniform float uCoreBody; uniform float uV5; uniform float uHead2; uniform float uHeadCut; uniform float uHeadCutW;
    varying float vS; varying float vAng; varying vec3 vN; varying vec3 vW; varying vec4 vP; varying float vGlow; varying float vLen; varying float vHorn; varying float vUp; varying float vLat; varying float vSH;
    void main() {
      float s = vS, rev = vP.x, ex = vP.y, cut = vP.z;
      float m = (1.0 - smoothstep(rev - 0.05, rev, s)) * (1.0 - smoothstep(1.0 - ex * 1.06 - 0.05, 1.0 - ex * 1.06, s)) * smoothstep(cut, cut + 0.04, s);
      float hk = mix((1.0 - smoothstep(0.11, 0.19, s)) * 0.9, 0.97 * (1.0 - smoothstep(0.8, 0.88, s)), uCoreBody); // w4: solid core along the body // 2lop r4: core = head only, the neck is the shell's fibre // 2lop r3: long soft fade, shell fibre shows through // 2lop r2: the core is the head and neck only; the body stays the bản A white shell
      m *= smoothstep(uHeadCut, uHeadCut + uHeadCutW, s); // sdf head replaces the tube snout
      if (m < 0.5 || hk < 0.01) discard;
      vec3 V = normalize(cameraPosition - vW), n = normalize(vN); n = dot(n, V) < 0.0 ? -n : n; vec3 L = normalize(vec3(0.35, 1.0, 0.25));
      float lam = clamp(dot(n, L) * 0.6 + 0.4, 0.0, 1.0), ndv = clamp(dot(n, V), 0.0, 1.0);
      float belly = smoothstep(0.05, -0.7, n.y), head = 1.0 - smoothstep(0.12, 0.2, s);
      float v = abs(vAng) / 3.14159265;
      float tex = dot(texture2D(uBody, vec2(s * 1.9 * vLen / 11.0 - uTime * 0.12, mix(0.06, 0.94, v))).rgb, vec3(0.333));
      vec3 dark = vec3(0.36, 0.42, 0.55), pearl = vec3(0.86, 0.87, 0.88); // r3: glowing pearl, darks only cool shadow
      vec3 col = mix(dark, pearl, pow(lam, 2.0)) * (1.0 - 0.5 * belly); // 2lop r4: deeper form shadow
      col *= mix(0.7 + 0.6 * tex, 1.0, head);
      col += vec3(0.85, 0.9, 1.0) * smoothstep(0.75, 0.98, n.y) * 0.25 * (1.0 - belly); // faint qi along the spine ridge                                    // scales on the body, smooth head
      col += vec3(0.9, 0.95, 1.0) * pow(1.0 - ndv, 2.2) * 0.5 + vec3(0.12, 0.13, 0.15) * tex; // r3 glow rim + fibre               // cool Fresnel rim: crisp silhouette
      col = mix(col, pearl * (0.75 + 0.35 * lam), smoothstep(0.15, 0.6, vHorn)) + vec3(0.25, 0.3, 0.4) * smoothstep(0.3, 0.9, vHorn); // glowing horns
      if (uCoreBody > 0.5) { // w4: solid tinted core (gold / azure per dragon), lambert + darker belly + scale texture
        vec3 tint = vP.w > 0.85 ? mix(vec3(0.3, 0.62, 1.0), vec3(0.12, 0.38, 0.95), uV5) : mix(vec3(1.0, 0.7, 0.26), vec3(0.85, 0.55, 0.15), uV5);
        col = mix(tint * 0.12, tint * 1.0, pow(lam, 2.0)) * (1.0 - 0.55 * belly) * (0.55 + 0.8 * smoothstep(0.1, 0.6, tex)) + vec3(1.0, 0.95, 0.85) * pow(max(dot(reflect(-L, n), V), 0.0), 18.0) * 0.35 + tint * pow(1.0 - ndv, 2.5) * 0.4;
        col = mix(col, tint * 0.08, smoothstep(0.22, 0.06, ndv) * uV5); // thin dark outline
      }
      float mouth = (1.0 - smoothstep(0.04, 0.06, s)) * smoothstep(0.004, 0.012, s) * exp(-pow((vUp + 0.2) / 0.09, 2.0));
      col *= 1.0 - 0.85 * mouth * (1.0 - uHead2 * (1.0 - uCoreBody));
      if (uHead2 > 0.5 && uCoreBody < 0.5) { float hs2 = vSH;
        float sock = exp(-pow((s - 0.36 * hs2) / (0.07 * hs2), 2.0)) * exp(-pow((abs(vLat) - 0.75) / 0.22, 2.0));
        float mth = (1.0 - smoothstep(0.35 * hs2, 0.5 * hs2, s)) * smoothstep(0.0, 0.04 * hs2, s) * exp(-pow((vUp + 0.3) / 0.08, 2.0));
        col *= (1.0 - 0.8 * sock * (1.0 - uCoreBody)) * (1.0 - 0.85 * mth); }                                                  // dark jaw line
      float brow = exp(-pow((s - 0.088) / 0.02, 2.0)) * exp(-pow((vUp - 0.35) / 0.12, 2.0));
      col *= 1.0 - 0.45 * brow;                                                  // brow shadow over the eye
      float ey = (1.0 - uHead2 * (1.0 - uCoreBody)) * exp(-pow((s - 0.074) / mix(0.013, 0.02, uCoreBody), 2.0)) * exp(-pow((vUp - 0.3) / mix(0.16, 0.24, uCoreBody), 2.0)) * step(0.0, ndv - 0.15);
      ey *= step(uHeadCut, 0.0); // no tube eye under the sdf / flame head
      col = mix(col, mix(vec3(0.6, 0.95, 1.0) * 3.2, vec3(1.0, 0.55, 0.1) * 2.0, uV5), smoothstep(0.3, 0.75, ey));   // small bright eyes (only they bloom)
      float fib = smoothstep(0.15, 0.7, tex);
      float a = hk * (0.65 + 0.35 * fib) * smoothstep(0.0, 0.25, ndv); // 2lop r4: fibre-broken alpha, edge dissolves like the shell
      a = mix(max(a, hk * smoothstep(0.3, 0.75, ey)), hk, uCoreBody); if (a < 0.04) discard;
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const coreMesh = new THREE.Mesh(base, coreMaterial);
coreMesh.renderOrder = -1; coreMesh.frustumCulled = false; coreMesh.name = "energy-dragons-core"; coreMesh.visible = false; view.layers.fx.add(coreMesh);
if (SKIN_RIG) dragonsMesh.visible = false;
const rig = SKIN_RIG ? new RigDragons(view.layers.fx) : undefined;

// ---------- Dragons on the CPU: head distance along a curve, trail-following body. ----------
interface Dragon {
  curve: THREE.CatmullRomCurve3; total: number; len: number; delay: number; cruise: number; stopAt: number;
  d: number; vel: number; phase: number; amp: number; glow: number; exitAt: number; sink: boolean; squeeze?: { at: number; centre: THREE.Vector3 };
  path?: DragonPath; born?: number; hitAt?: number; sign?: number; tail?: { x: number; z: number; vx: number; vz: number };
  /** r1 head-follow: head-end normal carried from the last frame, smoothed look-ahead aim, last head basis. */
  n0?: THREE.Vector3; aim?: THREE.Vector3; lastT?: number; hq?: THREE.Quaternion; hpos?: THREE.Vector3;
}
/** r1 head-follow log: per written frame and dragon, head forward vs path tangent and head rotation since the last frame (deg). */
const headLog: { t: number; row: number; lead: number; rot: number }[] = [];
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
  if (V3) {
    advanceV3(dt);
    // r11 tail: the tuft chases the real tail tip on its own spring (~0.3 s lag, light overshoot) so it whips behind turns.
    for (const dr of dragons) {
      const tip = trail(dr, dr.d - dr.len, tmpB), t = dr.tail ??= { x: tip.x, z: tip.z, vx: 0, vz: 0 }, k = 110, c = 2 * .5 * Math.sqrt(k);
      t.vx += ((tip.x - t.x) * k - t.vx * c) * dt; t.vz += ((tip.z - t.z) * k - t.vz * c) * dt; t.x += t.vx * dt; t.z += t.vz * dt;
    }
    return;
  }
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
  partsGeo.instanceCount = dragons.length; partsMesh.visible = !!uniforms.uBody2.value && V3;
  dragons.forEach((dr, row) => {
    const tau = time - dr.delay;
    const rev = THREE.MathUtils.clamp(tau / (V3 ? REVEAL_S : .4), 0, 1.06);
    const exit = dr.exitAt < Infinity ? THREE.MathUtils.clamp((time - dr.exitAt) / (V3 ? .7 : .4), 0, 1) : 0;
    const cut = dr.sink ? Math.max(0, (dr.d - dr.total) / dr.len) : 0;
    aParams.setXYZW(row, tau < 0 ? 0 : rev, exit, cut, dr.phase);
    aShape.setXYZW(row, dr.len, row, dr.amp, dr.glow * (V2 ? 1.4 : 1)); // v2: brighter on the light open ground
    { const tip = trail(dr, dr.d - dr.len, tmpB), t = dr.tail; let ox = t ? t.x - tip.x : 0, oz = t ? t.z - tip.z : 0; const m = Math.hypot(ox, oz), cap = .09 * dr.len;
      if (m > cap) { ox *= cap / m; oz *= cap / m; } aTail.setXY(row, ox, oz); }
    for (let i = 0; i < SAMPLES; i++) trail(dr, dr.d - (i / (SAMPLES - 1)) * dr.len, P[i]!);
    for (let i = 0; i < SAMPLES; i++) {
      const s = i / (SAMPLES - 1), x = dr.d - s * dr.len;
      T[i]!.subVectors(trail(dr, x + .06, tmpA), trail(dr, x - .06, tmpB).clone()).normalize();
    }
    // Parallel transport from the head down the body. r1 head-follow: the head normal is also carried in TIME (last
    // frame's normal re-projected on the new tangent), so a near-vertical tangent or an inflection never flips it;
    // it only relaxes slowly (1.5 s) toward world up while the tangent is not steep. Path dragons only (v3).
    const dtw = dr.lastT === undefined ? 0 : Math.max(0, time - dr.lastT);
    const upP = tmpA.copy(up).addScaledVector(T[0]!, -up.dot(T[0]!));
    if (!dr.path || !dr.n0 || dtw === 0 && dr.lastT === undefined) {
      N[0]!.copy(upP); if (N[0]!.lengthSq() < 1e-4) N[0]!.set(1, 0, 0);
    } else {
      N[0]!.copy(dr.n0).addScaledVector(T[0]!, -dr.n0.dot(T[0]!));
      if (N[0]!.lengthSq() < 1e-6) N[0]!.copy(upP);
      const steep = THREE.MathUtils.smoothstep(upP.length(), .3, .6);
      N[0]!.normalize().addScaledVector(upP.normalize(), (1 - Math.exp(-dtw / 1.5)) * steep);
    }
    N[0]!.normalize(); if (dr.path) (dr.n0 ??= new THREE.Vector3()).copy(N[0]!);
    for (let i = 1; i < SAMPLES; i++) N[i]!.copy(N[i - 1]!).addScaledVector(T[i]!, -N[i - 1]!.dot(T[i]!)).normalize();
    if (dr.path) { v3Body(dr); headLead(dr, row, dtw); }
    dr.lastT = time;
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
    if (SKIN_LONG) {
      // Ribbon side fixed at birth: the image's back (top) faces up on screen; kept for the whole flight.
      if (dr.sign === undefined || tau <= 0) {
        const view = tmpA.copy(view_cam().position).sub(P[0]!).normalize(), w = tmpB.crossVectors(T[0]!, view);
        const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(view_cam().quaternion);
        dr.sign = w.dot(camUp) >= 0 ? 1 : -1;
      }
      signs[row] = dr.sign;
      const tint = plan?.dragons[row]?.tint; if (tint) { const c = new THREE.Color(tint); tints[row]!.set(c.r, c.g, c.b); }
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
    if (V3) for (const f of plan?.foes ?? []) { const kb = knock(f.x, f.z); w.compose(tmpA.set(f.x + kb.x, 0, f.z + kb.z), q.setFromAxisAngle(up, Math.atan2(HERO.x - f.x, HERO.z - f.z)), sc.setScalar(1.1)); p.mesh.setMatrixAt(n++, m.multiplyMatrices(w, p.transform)); }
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
  softEdge(mat);
  const mesh = new THREE.Mesh(planeGeo, mat); mesh.scale.setScalar(size); if (ground) mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false; mesh.renderOrder = 2; v3Props.add(mesh);
  return { mesh, mat, cols, rows, frames, fps, at: Infinity, loop, peak };
}
/** r5: radial fade to zero at the quad's edge so no flipbook or sprite shows its square bounds. */
function softEdge(m: THREE.Material): void {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace("void main() {", "varying vec2 vLoc; void main() { vLoc = uv;");
    sh.fragmentShader = sh.fragmentShader.replace("void main() {", "varying vec2 vLoc; void main() {")
      .replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor *= smoothstep(0.5, 0.36, length(vLoc - 0.5));");
  };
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
// r4 release + impact (existing art only): gold release ring, radial rays flash, shock ring at the impact ground.
const relRing = flip("light/light-ground-impact.atlas.png", 8, 4, 32, 16, 6 * SCALE, true, "#ffc860", false, .45);
const shock = flip("light/light-ground-impact.atlas.png", 8, 4, 32, 14, 9 * Math.min(SCALE, 1.6), true, "#ffd27a", false, 1);
const raysTex = texLoader.load("/art-src/skills/impact-tex/radial-rays-mask.png"); raysTex.colorSpace = THREE.SRGBColorSpace;
const rays = new THREE.Sprite(new THREE.SpriteMaterial({ map: raysTex, color: new THREE.Color(3.2, 2.3, .9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
softEdge(rays.material); rays.visible = false; rays.renderOrder = 3; v3Props.add(rays);
let raysAt = Infinity;
const relRays = new THREE.Sprite(new THREE.SpriteMaterial({ map: raysTex, color: new THREE.Color(2.4, 1.8, .8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
softEdge(relRays.material); relRays.visible = false; relRays.position.set(HERO.x, 1.6, HERO.z); v3Props.add(relRays);
const heroRing = flip("light/light-ground-impact.atlas.png", 8, 4, 32, 18, 5, true, "#ffc860", false, .7);
const groundLight = flip("dragon/dragon-pearl-loop.atlas.png", 8, 8, 48, 24, 16, true, "#ffb040", true, .55);
if (SKIN_LONG) { seal.group.scale.setScalar(SCALE * .75); burst.mesh.scale.setScalar(SKIN_BOARD ? 6.5 : 11); if (SKIN_BOARD) burst.peak = .35; }
// Board impact extras (existing art): ground crack decal tinted gold, gold motes along the bodies; foes knocked back.
const crackTex = texLoader.load("/art-src/lab/vfx/ice-ult/cracked-surface.png"); crackTex.colorSpace = THREE.SRGBColorSpace;
const crack = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: crackTex, color: new THREE.Color(1.0, .62, .2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
softEdge(crack.material); crack.rotation.x = -Math.PI / 2; crack.scale.setScalar(13); crack.visible = false; v3Props.add(crack);
// Tube Song Long: gold dust motes (existing flipbook) shed behind each body, two per dragon.
const tubeMotes = !SKIN_LONG ? Array.from({ length: params.get("core") === "gold" ? (params.get("v5") === "1" ? 18 : 12) : 4 }, (_, i) => i).map(() => flip("light/gold-dust-motes-loop-w2.atlas.png", 8, 8, 48, 24, 4.5, false, "#fff0c8", true, .45)) : [];
function updateTubeMotes(): void {
  tubeMotes.forEach((f, i) => {
    const dr = dragons[i % 2];
    if (!uniforms.uBody2.value || !dr || dr.hitAt !== undefined || time < dr.delay + .4) { f.mesh.visible = false; return; }
    const p = trail(dr, dr.d - dr.len * (tubeMotes.length > 4 ? (i >= 12 ? [.97, .9, .2][Math.floor((i - 12) / 2)]! : .12 + .065 * Math.floor(i / 2)) + .02 * Math.sin(time * 3 + i) : i < 2 ? .35 : .7), tmpB);
    f.mesh.position.copy(p); f.mesh.quaternion.copy(view.camera.quaternion); showFlip(f, time + i * .4, .8);
  });
}
const motes = SKIN_BOARD ? [0, 1, 2, 3].map(() => flip("light/gold-dust-motes-loop-w2.atlas.png", 8, 8, 48, 24, 6, false, "#ffd890", true, .5)) : [];
function knock(x: number, z: number): { x: number; z: number } {
  const a = time - raysAt, c = plan?.pearl;
  if (!SKIN_BOARD || !c || !(a > 0)) return { x: 0, z: 0 };
  const dx = x - c.x, dz = z - c.z, d = Math.max(.5, Math.hypot(dx, dz)), k = 2.2 * (1 - Math.exp(-a / .12)) * (1 - THREE.MathUtils.smoothstep(a, .9, 1.6) * .5);
  return { x: dx / d * k, z: dz / d * k };
}
let lastBoard = 0;
function updateBoard(): void {
  const dt = Math.max(0, time - lastBoard); lastBoard = time;
  const cam = view.camera, right = tmpA.set(1, 0, 0).applyQuaternion(cam.quaternion).clone(), camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  heads.forEach((hb, i) => {
    const dr = dragons[i];
    if (SKIN_RIG) { hb.mesh.visible = false; return; }
    if (!dr || mode !== 1 && i >= dragons.length) { hb.mesh.visible = false; return; }
    const tau = time - dr.delay, rev = THREE.MathUtils.clamp(tau / REVEAL_S, 0, 1);
    const exit = dr.exitAt < Infinity ? THREE.MathUtils.clamp((time - dr.exitAt) / .25, 0, 1) : 0;
    const fade = THREE.MathUtils.smoothstep(rev, 0, .35) * (1 - exit);
    hb.mesh.visible = tau >= 0 && fade > .01; if (!hb.mesh.visible) return;
    const head = trail(dr, dr.d, new THREE.Vector3()), back = trail(dr, dr.d - 1.5, new THREE.Vector3());
    const sx = head.clone().project(cam).x - back.clone().project(cam).x;
    if (sx > .004) hb.target = -1; else if (sx < -.004) hb.target = 1;
    hb.mirror += THREE.MathUtils.clamp(hb.target - hb.mirror, -dt / .09, dt / .09);
    const m = Math.abs(hb.mirror) < .08 ? Math.sign(hb.mirror || 1) * .08 : hb.mirror;
    const mpp = dr.len / boardBodyW, w = HEAD_X * mpp, h = HEAD_H * mpp;
    hb.mesh.quaternion.copy(cam.quaternion); hb.mesh.scale.set(w * m, h, 1);
    hb.mesh.position.copy(head).addScaledVector(right, -.5 * w * m).addScaledVector(camUp, .02 * h);
    hb.mat.uniforms.uFade!.value = fade;
  });
  silkMeshes.forEach(me => { me.visible = true; });
  motes.forEach((f, i) => {
    const dr = dragons[i % 2];
    if (!dr || dr.hitAt !== undefined || time < dr.delay + .3) { f.mesh.visible = false; return; }
    const p = trail(dr, dr.d - dr.len * (i < 2 ? .3 : .6), tmpB);
    f.mesh.position.copy(p); f.mesh.quaternion.copy(cam.quaternion); showFlip(f, time + i * .4, .8);
  });
  const a = time - raysAt, c = plan?.pearl;
  crack.visible = !!c && a >= 0 && a < 2.4;
  if (crack.visible && c) { crack.position.set(c.x, .09, c.z); (crack.material as THREE.MeshBasicMaterial).opacity = (a < .1 ? a / .1 : 1 - THREE.MathUtils.smoothstep(a, 1, 2.4)) * .9; }
}
const glows = Array.from({ length: 3 }, () => flip("dragon/dragon-pearl-loop.atlas.png", 8, 8, 48, 24, 3.2, true, "#ffffff", true, .5));
let hero: THREE.Object3D | undefined;
async function loadHero(): Promise<void> {
  const g = await new GLTFLoader().loadAsync("/art-src/lab/models/hero-royal-r1-rig.glb");
  const box = new THREE.Box3().setFromObject(g.scene), f = 1.85 / (box.max.y - box.min.y);
  g.scene.scale.setScalar(f); g.scene.position.set(HERO.x, -box.min.y * f, HERO.z); g.scene.rotation.y = Math.PI;
  hero = g.scene; view.layers.actors.add(hero);
}

function setModeV3(n: number): void {
  mode = n; time = 0; lastBoard = 0;
  plan = skillPlan(n, SCALE, SKIN_BOARD);
  const bodyL = plan.bodyL ?? BODY_L, body2 = !SKIN_LONG && !HEAD_3D && !!plan.bodyL; uniforms.uBody2.value = body2 ? 1 : 0;
  const head2l = params.get("head") === "2layer"; uniforms.uBulb.value = body2 && (!params.get("head") || head2l || params.get("head") === "old" || HEAD_SDF || HEAD_FLAME || HEAD_DIR8) ? 1 : 0; if (HEAD_SDF || HEAD_FLAME || HEAD_DIR8) { uniforms.uHeadCut.value = HEAD_DIR8 ? DIR_CUT - .05 : HEAD_FLAME ? FLAME_CUT : SDF_CUT; uniforms.uHeadCutW.value = .03; } uniforms.u2L.value = head2l ? 1 : 0; coreMesh.visible = (head2l || params.get("core") === "gold") && body2 && params.get("core") !== "0"; // r1 head-follow: simple bulb by default; the two-layer core only with ?head=2layer // simple head by default; any ?head= opt-in turns it off
  silkMeshes.forEach(me => { me.visible = SKIN_BOARD || body2; });
  dragons = plan.dragons.map((sd, i) => {
    const born = sd.path.marks.get("born")!, total = sd.path.marks.get("hit")!;
    return { curve: undefined as unknown as THREE.CatmullRomCurve3, total, len: bodyL * SCALE, delay: sd.delay, cruise: 0, stopAt: Infinity,
      d: born, vel: sd.path.speedAt(born), tail: undefined, phase: i * 1.7, amp: 0, glow: 1, exitAt: Infinity, sink: true, path: sd.path, born };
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
  foeMesh.visible = n !== 9; pearl.visible = false; v3Props.visible = n !== 9;
  seal.group.visible = !!plan.seal && !SKIN_LONG; // r4 long: the flat white seal disc is replaced by the gold release ring gate.group.visible = !!plan.gate;
  if (plan.seal) { seal.group.position.set(plan.seal.x, plan.seal.y, plan.seal.z); seal.open(0, .4); }
  if (plan.gate) { gate.group.position.set(plan.gate.x, plan.gate.y, plan.gate.z); gate.open(0, .5); }
  for (const f of [burst, ring, shock, ...pillars]) f.at = Infinity;
  raysAt = Infinity; relRing.at = SKIN_LONG && plan.seal ? .15 : Infinity;
  if (plan.seal) relRing.mesh.position.set(plan.seal.x, .07, plan.seal.z);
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
  if (SKIN_LONG && raysAt === Infinity) {
    const c = plan.pearl ?? plan.ring; raysAt = time;
    if (c) { rays.position.set(c.x, Math.max(1.5, c.y * .7), c.z); shock.at = time; shock.mesh.position.set(c.x, .07, c.z); }
  }
  const p = plan.pillars?.[i], f = pillars[i];
  if (p && f) { f.at = time; f.mesh.scale.set(6, 10.7, 1); f.mesh.position.set(p.x, 5.2, p.z); }
}
/** Body: breathing ripple ≤ 0.2 m (sideways, grows toward the tail) and a 0.4 m vertical swell at 0.25 Hz; fixed bank. */
// r1 head-follow: the head and neck samples aim a little ahead along the path (smoothed), so in a turn the head leads
// into the curve; arc lengths are kept. The shader frame then comes from these points, so the head bends with the body.
const HEAD_K = 12; // samples from the snout that may lead (head + neck, ~19 % of the body)
const headLeadOn = params.get("lead") !== "0";
const aimT = new THREE.Vector3(), seg = new THREE.Vector3(), lhF = new THREE.Vector3(), lhU = new THREE.Vector3(), lhM = new THREE.Matrix4(), lhQ = new THREE.Quaternion();
function headLead(dr: Dragon, row: number, dt: number): void {
  const step = dr.len / (SAMPLES - 1);
  // Target: half neck direction, half the path tangent 1.2 m ahead of the snout.
  const ahead = trail(dr, dr.d + 0.8, new THREE.Vector3()).sub(trail(dr, dr.d + 0.7, new THREE.Vector3())).normalize();
  aimT.subVectors(P[0]!, P[HEAD_K]!).normalize().add(ahead).normalize();
  // r3: cap the aim at 12° off the path tangent at the snout, so in tight turns the head leads but never swings out.
  { const c = THREE.MathUtils.clamp(aimT.dot(T[0]!), -1, 1), ang = Math.acos(c), cap = THREE.MathUtils.degToRad(12);
    if (ang > cap) { seg.copy(aimT).addScaledVector(T[0]!, -c).normalize(); aimT.copy(T[0]!).multiplyScalar(Math.cos(cap)).addScaledVector(seg, Math.sin(cap)); } }
  if (!dr.aim || dt === 0) dr.aim = (dr.aim ?? new THREE.Vector3()).copy(aimT);
  else dr.aim.lerp(aimT, 1 - Math.exp(-dt / .12)).normalize();
  if (headLeadOn) for (let i = HEAD_K - 1; i >= 0; i--) {
    const w = .38 * THREE.MathUtils.smoothstep(HEAD_K - i, 0, HEAD_K); // r3: lead peak ~30° -> lower
    seg.subVectors(P[i]!, P[i + 1]!).normalize().lerp(dr.aim, w).normalize();
    P[i]!.copy(P[i + 1]!).addScaledVector(seg, step);
  }
  // Log: head forward (snout - 3 samples back) vs the path tangent at the snout; rotation of the head basis since last frame.
  lhF.subVectors(P[0]!, P[3]!).normalize();
  const lead = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(lhF.dot(T[0]!), -1, 1)));
  const b = bank[0] ?? 0; lhU.copy(N[0]!).addScaledVector(lhF, -N[0]!.dot(lhF)).normalize();
  const side = seg.crossVectors(lhF, lhU); lhU.multiplyScalar(Math.cos(b)).addScaledVector(side, Math.sin(b)).normalize();
  lhM.makeBasis(lhF, lhU, side.crossVectors(lhF, lhU)); lhQ.setFromRotationMatrix(lhM);
  const rot = dr.hq && dt > 0 ? THREE.MathUtils.radToDeg(dr.hq.angleTo(lhQ)) : 0;
  (dr.hq ??= new THREE.Quaternion()).copy(lhQ);
  { const f = (HEAD_DIR8 ? DIR_CUT : HEAD_FLAME ? FLAME_CUT : SDF_CUT) * (SAMPLES - 1), i0 = Math.floor(f); (dr.hpos ??= new THREE.Vector3()).lerpVectors(P[i0]!, P[i0 + 1]!, f - i0); } // sdf head anchor: the tube end on the same lead-bent spine
  if (dt > 0) headLog.push({ t: +time.toFixed(4), row, lead: +lead.toFixed(2), rot: +rot.toFixed(2) });
  if (headLog.length > 20000) headLog.splice(0, 10000);
}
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
  if (plan.seal) { if (allHit && time - lastHit > .3) seal.close(lastHit + .3, .9); seal.sample(time, SKIN_LONG ? .5 : 1); }
  showFlip(relRing, time - relRing.at); showFlip(shock, time - shock.at);
  if (SKIN_LONG) { // r5: foes flash gold on the hit (0.4 s)
    const a = time - raysAt, k = a >= 0 && a < .45 ? 1 - a / .45 : 0;
    for (const p of crowdParts) { const fm = p.mesh.material as THREE.MeshStandardMaterial; if (fm.emissive) { fm.emissive.setRGB(1, .8, .4); fm.emissiveIntensity = 2.5 * k; } }
  }
  { const a = time - raysAt, on = a >= 0 && a < 1.1 && !!raysTex.image; rays.visible = on;
    if (on) { const k = a < .06 ? a / .06 : a < .4 ? 1 : 1 - (a - .4) / .7; rays.material.opacity = k; rays.scale.setScalar(9 * (.7 + .5 * Math.min(1, a / .4))); rays.material.rotation = a * .3; if (SKIN_LONG) rays.scale.multiplyScalar(1.7); } }
  if (SKIN_LONG) { // r6: caster-side release at the hero (gold flash + ring) and a wide ground light at the impact
    const a = time - .05, on = a >= 0 && a < .6 && !!raysTex.image; relRays.visible = on; // r12: no untextured quad before load
    if (on) { relRays.material.opacity = (a < .08 ? a / .08 : 1 - (a - .08) / .52) * .8; relRays.scale.setScalar(SKIN_BOARD ? 7 + 6 * a : 4 + 3 * a); relRays.material.rotation = -a; }
    heroRing.mesh.position.set(HERO.x, .07, HERO.z); showFlip(heroRing, time - .05);
    const g = time - raysAt; groundLight.mesh.position.set(rays.position.x, .08, rays.position.z); showFlip(groundLight, g, g < .4 ? 1 : Math.max(0, 1 - (g - .4) / .8));
  }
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
  if (!plan.seal || SKIN_LONG) seal.group.visible = false;
  if (plan.pearl) {
    const rise = THREE.MathUtils.smoothstep(time, 0, .6), popped = burst.at < Infinity && time - burst.at > .08;
    pearlFlip.mesh.position.set(plan.pearl.x, .4 + (plan.pearl.y - .4) * rise, plan.pearl.z); pearlFlip.mesh.quaternion.copy(view.camera.quaternion);
    showFlip(pearlFlip, time, popped ? 0 : rise);
  } else pearlFlip.mesh.visible = false;
  updateTubeMotes();
  if (SKIN_BOARD) updateBoard(); else if (HEAD_NEW) updateNewHeads(); else if (HEAD_3D) updateHeads3d(); if (HEAD_SDF) updateHeadsSdf(); if (HEAD_FLAME) updateHeadsFlame(); if (HEAD_DIR8) updateHeadsDir8();
  burst.mesh.quaternion.copy(view.camera.quaternion); showFlip(burst, time - burst.at);
  showFlip(ring, time - ring.at);
  for (const f of pillars) { f.mesh.quaternion.copy(view.camera.quaternion); showFlip(f, SKIN_BOARD ? -1 : time - f.at); } // r12 board: no stick column
  // Ground light under each head: stronger when the head is low, shown once the head is revealed.
  glows.forEach((g, i) => {
    const dr = dragons[i];
    if (!dr || time < dr.delay || dr.hitAt !== undefined) { g.mesh.visible = false; return; }
    const h = trail(dr, dr.d, tmpB), k = (1 - THREE.MathUtils.smoothstep(h.y, 1, 8)) * THREE.MathUtils.smoothstep(time - dr.delay, 0, REVEAL_S);
    g.mesh.position.set(h.x, .07, h.z); g.mat.color.set(SKIN_LONG ? "#ffb24a" : plan!.dragons[i]!.tint); showFlip(g, time + i * .3, (.25 + .75 * k) * (SKIN_LONG ? .4 : 1));
  });
}

function view_cam(): THREE.PerspectiveCamera { camera(); return view.camera as THREE.PerspectiveCamera; }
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
  } else if (camMode === "head" && dragons[0]) {
    // ?head=3d review: close look at the head and neck join from the play-camera side, ~6 m away.
    const dr = dragons[0], h = trail(dr, dr.d - .06 * dr.len, new THREE.Vector3()), b = trail(dr, dr.d - .3 * dr.len, new THREE.Vector3());
    const fwd = h.clone().sub(b).setY(0).normalize(), side = new THREE.Vector3(-fwd.z, 0, fwd.x);
    if (side.z < 0) side.negate();
    view.camera.position.copy(h).addScaledVector(side, 7).addScaledVector(fwd, 2).add(tmpA.set(0, 4.5, 0));
    view.camera.up.set(0, 1, 0); view.camera.lookAt(h); view.camera.updateMatrixWorld(true);
  } else if (camMode.startsWith("follow") && dragons.length) {
    // r1 head-follow: fixed play-angle offset (~55°) over one dragon's head, ~9 m away; cam=follow0 / follow1.
    const dr = dragons[Number(camMode.slice(6)) || 0] ?? dragons[0]!, h = trail(dr, dr.d, new THREE.Vector3());
    view.camera.position.copy(h).add(tmpA.set(0, 7.5, 5.2)); view.camera.up.set(0, 1, 0); view.camera.lookAt(h); view.camera.updateMatrixWorld(true);
  } else if (camMode === "legw" && dragons.length) {
    // r25: leg close-up at the play angle (~55°), ~10 m from the body between the front and rear legs.
    const dr = dragons[0]!, h = trail(dr, dr.d - .37 * dr.len, new THREE.Vector3());
    view.camera.position.copy(h).add(tmpA.set(0, 7.5, 5.2).multiplyScalar(params.get("study") ? 1.35 : 1)); view.camera.up.set(0, 1, 0); view.camera.lookAt(h); view.camera.updateMatrixWorld(true);
  } else if (camMode === "leg34" && dragons.length) {
    // study: 3/4 close from the side and a little below the play angle (~25°), ~8 m from the mid body.
    const dr = dragons[0]!, h = trail(dr, dr.d - .37 * dr.len, new THREE.Vector3()), b = trail(dr, dr.d - .45 * dr.len, new THREE.Vector3());
    const fwd = h.clone().sub(b).setY(0).normalize(), side = new THREE.Vector3(-fwd.z, 0, fwd.x);
    view.camera.position.copy(h).addScaledVector(side, 9.5).addScaledVector(fwd, 1).add(tmpA.set(0, 4.2, 0)); view.camera.up.set(0, 1, 0); view.camera.lookAt(h); view.camera.updateMatrixWorld(true);
  } else if (camMode === "legside" && dragons.length) {
    // study: pure side view of the leg region at body height, ~9 m, to check the fold
    const dr = dragons[0]!, h = trail(dr, dr.d - .37 * dr.len, new THREE.Vector3()), b = trail(dr, dr.d - .45 * dr.len, new THREE.Vector3());
    const fwd = h.clone().sub(b).setY(0).normalize(), side = new THREE.Vector3(-fwd.z, 0, fwd.x);
    view.camera.position.copy(h).addScaledVector(side, 9).add(tmpA.set(0, .3, 0)); view.camera.up.set(0, 1, 0); view.camera.lookAt(h); view.camera.updateMatrixWorld(true);
  } else if (camMode === "headw" && dragons.length) {
    // r19: head close-up at the play angle (~55°), ~11 m away, looking a little ahead of the head so it stays in frame.
    const dr = dragons[0]!, h = trail(dr, dr.d - (params.get("study") ? (params.get("v5") === "1" ? .03 : params.get("core") === "gold" ? .07 : .04) : .04) * dr.len, new THREE.Vector3());
    view.camera.position.copy(h).add(tmpA.set(0, 9, 6.3).multiplyScalar(params.get("study") ? (params.get("v5") === "1" ? 1.8 : params.get("core") === "gold" ? 1.35 : 1) : 1)); view.camera.up.set(0, 1, 0); view.camera.lookAt(h); view.camera.updateMatrixWorld(true);
  } else if (camMode === "tail" && dragons.length) {
    // 08/12 tail tuft review: play-angle offset (~55°) over dragon 0's tail tip, ~8 m away.
    const dr = dragons[0]!, h = trail(dr, dr.d - .75 * dr.len, new THREE.Vector3()).lerp(trail(dr, dr.d - dr.len, tmpB), .5);
    view.camera.position.copy(h).add(tmpA.set(0, 10, 7)); // r3: frame the whole last quarter (stalk to tuft) view.camera.up.set(0, 1, 0); view.camera.lookAt(h); view.camera.updateMatrixWorld(true);
  } else if (camMode === "top") {
    view.camera.position.set(-2, 64, -5.5 + 1e-3); view.camera.up.set(0, 0, -1); view.camera.lookAt(-2, 0, -5.5); view.camera.updateMatrixWorld(true);
  } else placeCamera(view.camera, 55, 51, -2, -4.5);
}
function frame(dt: number): void {
  // Fixed-step clock: the same inputs always give the same frames.
  let left = dt;
  while (left > 1e-6) { const h = Math.min(STEP, left); advance(h); left -= h; }
  writeAll(); placeFoes(); camera(); if (V3) updateV3Props();
  if (rig) dragons.forEach((dr, i) => {
    // r2: whole body from the first frame (no growing reveal) and it stays into the blast before fading.
    const tau = time - dr.delay, exit = dr.exitAt < Infinity ? THREE.MathUtils.clamp((time - dr.exitAt - .3) / .6, 0, 1) : 0;
    rig.update(i, { visible: tau >= 0 && exit < 1, d: Math.min(dr.d, dr.total), len: dr.len, rev: 1.06,
      exit, cut: Math.max(0, (dr.d - dr.total) / dr.len), tint: plan?.dragons[i]?.tint ?? "#7fd8ff",
      point: (x, out) => trail(dr, x, out), bank: x => dr.path?.bankAt(x) ?? 0 }, dt, time);
  });
  pathLines.visible = camMode === "top" && params.get("guides") === "1"; // r8: guides off in captures
  pearl.scale.setScalar(1 + .08 * Math.sin(time * 5));
  view.render(dt);
}
function loop(now: number): void {
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
  if (api.ready && !paused) frame(dt);
  requestAnimationFrame(loop);
}
const api = {
  ready: false, layers: view.layers, renderer: view.stage.renderer, longTexURL: (): string => (longTex.image as HTMLCanvasElement).toDataURL("image/png"),
  mode: (n: number) => { setMode(n); placeFoes(); },
  crowd: (n: number) => { crowd = Math.max(0, Math.min(200, n)); foeMesh.visible = mode === 2 || crowd > 0; placeFoes(); },
  cam: (c: string) => { camMode = c; },
  pause: (v: boolean) => { paused = v; },
  dirDbg: () => headsDir8.map((h, i) => ({ ang: h.ang, cells: [h.mat.uniforms.uA!.value, h.mat.uniforms.uB!.value, h.mat.uniforms.uMix!.value], f: dragons[i] && dragons[i]!.hq ? new THREE.Vector3(1, 0, 0).applyQuaternion(dragons[i]!.hq!).toArray().map(v => +v.toFixed(2)) : null, p: dragons[i]?.hpos?.toArray().map(v => +v.toFixed(2)), cam: view.camera.position.toArray().map(v => +v.toFixed(2)) })),
  sdfLog: (clear = false) => { const l = sdfLog.slice(); if (clear) sdfLog.length = 0; return l; },
  headLog: (clear = false) => { const l = headLog.slice(); if (clear) headLog.length = 0; return l; },
  step: (dt: number) => { if (!paused) throw new Error("Pause before stepping"); frame(dt); },
  state: () => ({ sdfBakeMs, mode, time, dragons: dragons.length, draws: view.stage.renderer.info.render.calls, tris: view.stage.renderer.info.render.triangles,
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
await Promise.all([SKIN_BOARD ? splitBoard() : SKIN_LONG ? straightenLong() : Promise.resolve(), look.ready, loadFoe(), rig ? rig.load(2, BODY_L * SCALE * .95) : Promise.resolve(), V3 ? loadHero() : Promise.resolve(), loadHead3d()]);
const STUDY = params.get("study") === "legs";
if (STUDY) { view.layers.ground.visible = false; (view as unknown as { stage: { scene: THREE.Scene } }).stage.scene.background = new THREE.Color("#0d0f14"); (view as unknown as { stage: { scene: THREE.Scene } }).stage.scene.fog = null; }
setMode(STUDY ? 9 : Number(params.get("mode") ?? 1)); placeFoes();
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
