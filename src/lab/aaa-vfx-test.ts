/**
 * AAA VFX lab (/aaa-vfx-test.html, dev-only, never built; vite.config.ts lists only the game pages).
 * Owner request 28/11/2026: try ONE signature skill at the quality of the threejs-game-skills showcase
 * (github.com/majidmanzarpour/threejs-game-skills, MIT); its starter kit is copied into src/lab/aaa-vfx/.
 * Round 2 (owner: "khá đẹp đó, ý tôi là vfx"): the kit's pipeline stays (5-beat timing, ImpactPostPass optical
 * shockwave + flash + chroma, hitstop, trauma shake, selective HDR bloom); every code-drawn shape is replaced by
 * art from the library or by the two new Firefly components the owner picked (docs/work/tasks/frost-lance-art.md):
 *   frost-lance-head (B1 → i2v loop flipbook). frost-impact-frame (A3) was removed after owner review (28/11:
 *   "cái khung băng hình chữ nhật này có vẻ không đẹp lắm"); it stays in the library, unused.
 * Code only places, times, tints and fades the art. The hero's cast (clip A3_P8) and the foe's reaction
 * (knock back, flinch, freeze tint, ice crust) stay in code.
 *
 * Beats (s): anticipation 0–1.15 (hand orb + suction vortex + glints in, caster seal + body sheath + rising
 * glints) · telegraph 0.35–1.1 (ice-arrow lane + ice-hex runes + big hex under the foe) · release 1.28 (the A3_P8
 * strike: lance leaves the hand, crystal clusters erupt in its wake) · impact 1.62 (2-frame capped flash, frost burst,
 * rays, expanding ring, ground dust, debris, light chroma + optical shockwave, 80 ms hitstop, shake) · payload 1.62–2.5 (beam: light column + ice ribbon + arc rings)
 * · aftermath 2.45–4.1 (clusters dissolve, cracked frost decal cools, mist and motes drift).
 * Keys: Space casts, B toggles bloom. Flags: ?ui=0, ?fixed=1 (no rAF; __lab.step), ?dpr=1, ?cam=close.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createRenderer, placeCamera } from "../view/renderer";
import { loadHeroA3 } from "../view/hero-a3";
import { BEAST_MODEL_BASE, loadBeastGltf } from "../view/beast-models";
import type { Walker } from "../view/walker-rig";
import { applyLook, buildField, LAB_ASSETS, pbr, withUv1 } from "./look";
import {
  clamp01,
  createImpactPostPass,
  createPolarRingGeometry,
  createRibbonTrail,
  createSeededRng,
  createVfxTextureAtlas,
  easeInCubic,
  easeOutBack,
  easeOutCubic,
  easeOutExpo,
  pulseEnvelope,
  remap,
  resetImpactPostUniforms,
  setImpactTargetWorldPos,
  smoothstep,
} from "./aaa-vfx";

const params = new URLSearchParams(location.search);
const fixed = params.get("fixed") === "1";
const showUi = params.get("ui") !== "0";
/** Owner 28/11 ("nhìn nó xấu quá … thử triển khai bằng cả firefly để so sánh"): ?variant=firefly (or key F) swaps every
 * phase's look to Adobe Firefly clips (art-src/lab/vfx/frost-lance-ff/); timing, knockback, hitstop and shake stay. */
let FF = params.get("variant") === "firefly";
/** Owner 28/11 approved the 2D demo "try 2" (art-src/concept/frost-lance-2d/fl2d-*.v1-try2.png): ?variant=demo2d (or key D)
 * builds each phase from those frames: stills cut from them plus library art and the Firefly impact. */
let D2 = params.get("variant") === "demo2d";
/** Owner 28/11 picked round 8 (library art) as the most beautiful and asked to fix its faults: ?variant=r9 (the default; key R
 * toggles back to ?variant=round8). Fixes only the judges' notes: one small caster seal during the charge (no lane, runes or
 * seals under the foe), no white flash frame, the lance shatters on contact (Firefly fl-shatter), a short curling mist tail
 * instead of a beam-like trail, faceted tumbling shard debris. Everything else is round 8. */
const VARIANT = params.get("variant");
let R9 = VARIANT === null || VARIANT === "r9";
/** v3: the caster stands closer in demo2d (x = 0.6, gap to the chest ~3.2 m) so the 2D demo's framing fits with the knockback. */
const D2_HERO_X = Number(params.get("d2hx") ?? 0.6);
const V = LAB_ASSETS + "vfx/";

// ---------------------------------------------------------------- timing (s of effect time)
const T0 = {
  antEnd: 1.15,
  telStart: 0.35,
  telEnd: 1.1,
  release: 1.28,
  holdStart: 1.52,
  impact: 1.58, // release + 300 ms flight (round 6: long enough for the travel layers to read; was 220 ms)
  beamEnd: 2.4, // end of the frozen hold (the beam itself was removed in round 5)
  coolStart: 2.45,
  end: 4.1,
} as const;
/** Live timing: r9 v2 stretches the flight by R9_FLIGHT (judges: "flight too short and thin"); every beat after the
 * contact shifts with it, so the hold, thaw and cool-down keep their round-8 lengths. */
const T: Record<keyof typeof T0, number> = { ...T0 };
/** r9 v8 (owner: "đường bay cũng ngắn"): the foe stands farther away and the flight lasts 0.64 s on screen (was 0.5 s),
 * at the same lance speed, so the dressed flight has room to read. */
const R9_FLIGHT = 0.34;
function applyTiming(): void {
  const sh = R9 && !FF && !D2 ? R9_FLIGHT : 0;
  T.holdStart = T0.holdStart + sh;
  T.impact = T0.impact + sh;
  T.beamEnd = T0.beamEnd + sh;
  T.coolStart = T0.coolStart + sh;
  T.end = T0.end + sh;
}
applyTiming();
/** Seconds the r9 beats after the release sit later than the round-8 seeded layouts (motes, crust) were laid out for. */
const tShift = (): number => T.impact - T0.impact;
const HITSTOP_S = 0.08;
/** The lance stays stuck in the foe this long after contact, then bursts (round 5). */
const STICK = 0.45; // round 7: the lance rides the knockback and bursts after the push lands
/** Effect time after the impact during which the foe stays frozen; the thaw shatter starts here. */
const frozenSpan = T.beamEnd - T.impact + 0.6;
/** Round 8: the freeze (crust, affliction ring) starts after the knockback lands, keeping the silhouette clear while it moves. */
const FREEZE_AT = 0.36;
const KB_START = 0.0; // round 6: the hitstop (5 frames) ends 3 frames after the 2-frame flash; the push starts there // ia after the hitstop: the flash (2 frames) is over and 2 more frames pass

// ---------------------------------------------------------------- layout (m)
/** r9 v8 layout (only when the page opens on r9, so ?variant=round8/firefly/demo2d keep their own framing): caster and foe
 * 10.8 m apart (was 8.2 m), the camera a little higher and wider so both, the knockback and the ring stay in frame. */
const R9_LAYOUT = R9;
const HERO = R9_LAYOUT ? new THREE.Vector3(-5.3, 0, 0.3) : new THREE.Vector3(-4.0, 0, 0.3);
const TARGET = R9_LAYOUT ? new THREE.Vector3(5.5, 0, 0) : new THREE.Vector3(4.2, 0, 0);
const LANE_START = -2.1;
const LANE_END = 2.6;
const CHEST = new THREE.Vector3(TARGET.x, 1.35, TARGET.z);
const CAM = params.get("cam") === "close" ? { tilt: 40, dist: 7, x: -3.2, z: 0, y: 1.0 } : R9_LAYOUT ? { tilt: 55, dist: 18.2, x: 0.2, z: 0, y: 0.9 } : { tilt: 55, dist: 15.5, x: 0.1, z: 0, y: 0.9 };

/** r9 v9 (owner 28/11 on v8: "cái vòng tròn lúc đạn bắn vào nên rộng ra … kỹ năng diện rộng, nên nó sẽ phải nổ to hơn, và
 * rộng hơn, phạm vi sát thương phải rộng hơn"): the impact is an area blast. R9_AOE_R is the shock ring's widest radius (m,
 * game scale) and the recommended damage radius; R9_AOE_K scales the blast body (spikes, spray, burst) with it. */
const R9_AOE_R = 8.5;
const R9_AOE_K = 1.6;
/** r9 v9: the camera eases out at the contact so the caster, the foe group and the whole ring stay in frame. */
const R9_AOE_CAM = { dist: Number(params.get("aoed") ?? 14), x: Number(params.get("aoex") ?? 2.2), z: Number(params.get("aoez") ?? 1.6) };

const ICE = new THREE.Color("#9fdcff");
const ICE_HOT = new THREE.Color("#eaf8ff");

// ---------------------------------------------------------------- renderer + kit post
const host = document.getElementById("ic-lab");
if (host === null) throw new Error("lab host missing");
const view = createRenderer(host, "high");
const pinDpr = Number(params.get("dpr") ?? "");
if (pinDpr > 0) view.pinPixelRatio(pinDpr);
const look = applyLook(view, { exposure: 0.6, bloom: 0.4, sun: 1.0, env: 0.35 });
const stage = view.stage;
stage.bloom.threshold = 1.05;
stage.bloom.radius = 0.3;
const BLOOM_BASE = 0.4;
stage.bloom.strength = BLOOM_BASE;
buildField(view, { tint: "#646c74" });
if (R9_LAYOUT) {
  // r9 v9: the wider AoE framing sees past the lab field's front edge (z = 8); the same paving continues seamlessly
  // (integer repeat, the shared edge at v 0 / 1).
  const extMat = pbr({ id: "PavingStones128", repeat: 9, ao: true, tint: "#646c74" });
  for (const [ex, ez] of [[0, 21], [40, -5], [40, 21]] as const) {
    const ext = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(40, 26, 1, 1)), extMat);
    ext.rotation.x = -Math.PI / 2;
    ext.position.set(ex, 0, ez);
    ext.receiveShadow = true;
    view.layers.ground.add(ext);
  }
}
const impactPass = createImpactPostPass(16 / 9);
stage.composer.addPass(impactPass);
const uni = (name: string): THREE.IUniform => {
  const u = (impactPass.uniforms as Record<string, THREE.IUniform>)[name];
  if (u === undefined) throw new Error("impact uniform " + name);
  return u;
};
(uni("uWashColorA").value as THREE.Color).set("#8fdcff");
(uni("uWashColorB").value as THREE.Color).set("#ffffff");
uni("uShockChroma").value = 0; // round 4: no rainbow fringe on the ring
const noise = createVfxTextureAtlas(false).noise; // masks only (decal edge), never a visible shape
const rng = createSeededRng(20261128);
const fx = view.layers.fx;
const texLoader = new THREE.TextureLoader();
const screenRes = new THREE.Vector2(1920, 1080);

// ---------------------------------------------------------------- art loading
function loadTex(path: string, srgb = true): THREE.Texture {
  const t = texLoader.load(path);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
interface FbMeta {
  cols: number;
  rows: number;
  frames: number;
  fps: number;
  loop: boolean;
  aspect: number; // cell w / h
}
const FB_DEFAULT: FbMeta = { cols: 8, rows: 4, frames: 32, fps: 12, loop: false, aspect: 1 };
const fbJobs: Promise<void>[] = [];

/** A flipbook (tools/vfx-flipbook atlas, additive on black): time → frame pair, crossfaded; mono = luminance × tint. */
class Flipbook {
  readonly mat: THREE.ShaderMaterial;
  meta: FbMeta = { ...FB_DEFAULT };
  constructor(path: string, opts: { tint?: THREE.Color; mono?: number; boost?: number; ground?: boolean; repeatU?: boolean; cap?: number } = {}) {
    const tex = loadTex(V + path + ".atlas.png");
    // Round 4: no mipmaps (a mip level blends neighbouring cells into thin lines at the quad edges).
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    if (opts.repeatU === true) tex.wrapS = THREE.RepeatWrapping;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      polygonOffset: opts.ground === true,
      polygonOffsetFactor: -1,
      uniforms: {
        uTex: { value: tex },
        uGrid: { value: new THREE.Vector3(8, 4, 32) },
        uFrame: { value: 0 },
        uTint: { value: (opts.tint ?? ICE).clone() },
        uMono: { value: opts.mono ?? 0 },
        uI: { value: 0 },
        uBoost: { value: opts.boost ?? 1 },
        uURep: { value: 1 },
        uUOff: { value: 0 },
        uCorner: { value: 0 },
        uCap: { value: opts.cap ?? 0.9 }, // round 8: ≤ 0.9 per channel; only the lance and its core streak go higher
        uClip: { value: new THREE.Vector4(0, 0, 0, -1e6) },
        uSoft: { value: 0.35 }, // r9: a longer soft edge tapers the lance's tail instead of a hard cut
        uRes: { value: screenRes },
      },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec3 uGrid; uniform float uFrame; uniform vec3 uTint; uniform float uMono;
        uniform float uI; uniform float uBoost; uniform float uURep; uniform float uUOff; uniform float uCorner; uniform vec2 uRes; uniform float uCap; uniform vec4 uClip; uniform float uSoft;
        varying vec2 vUv; varying vec3 vW;
        vec3 cellAt(float f, vec2 uv) {
          float n = mod(f, uGrid.z);
          float cx = mod(n, uGrid.x);
          float cy = floor(n / uGrid.x);
          vec2 c = vec2((cx + uv.x) / uGrid.x, 1.0 - (cy + 1.0 - uv.y) / uGrid.y);
          return texture2D(uTex, c).rgb;
        }
        void main() {
          if (uI <= 0.001) discard;
          // Round 7 spawn plane: nothing behind the hand's aim point (soft over 0.35 m), so the lance never crosses the hero.
          float clipK = smoothstep(uClip.w, uClip.w + uSoft, dot(vW, uClip.xyz));
          if (clipK <= 0.001) discard;
          vec2 uv = vec2(fract(vUv.x * uURep + uUOff), vUv.y);
          uv = clamp(uv, vec2(0.012), vec2(0.988));
          float f0 = floor(uFrame);
          vec3 c = mix(cellAt(f0, uv), cellAt(f0 + 1.0, uv), fract(uFrame));
          float l = max(c.r, max(c.g, c.b));
          vec3 col = mix(c, uTint * l * 1.15, uMono);
          col *= uI * uBoost;
          col *= clipK;
          col = min(col, vec3(uCap)); // round 4: per-layer HDR cap, so stacked additive layers bloom without a white-out
          col *= (uURep > 1.001 ? 1.0 : smoothstep(0.0, 0.03, uv.x) * smoothstep(1.0, 0.97, uv.x)) * smoothstep(0.0, 0.03, uv.y) * smoothstep(1.0, 0.97, uv.y);
          if (uCorner > 0.5) {
            vec2 q = abs(gl_FragCoord.xy / max(uRes, vec2(1.0)) * 2.0 - 1.0);
            col *= smoothstep(0.35, 0.85, q.x) * smoothstep(0.25, 0.8, q.y);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    fbJobs.push(
      fetch(V + path + ".json")
        .then((r) => r.json())
        .then((m: { cols: number; rows: number; fps: number; loop: boolean; cell: [number, number]; frames?: number; trim?: { indices?: number[] } }) => {
          const frames = m.frames ?? m.trim?.indices?.length ?? m.cols * m.rows;
          this.meta = { cols: m.cols, rows: m.rows, frames, fps: m.fps, loop: m.loop, aspect: m.cell[0] / m.cell[1] };
          (this.mat.uniforms.uGrid as THREE.IUniform).value = new THREE.Vector3(m.cols, m.rows, frames);
        })
        .catch(() => undefined),
    );
  }
  /** Sets the frame from an age (s); one-shots clamp to the last frame. `rate` scales the clip's fps. */
  at(age: number, intensity: number, rate = 1): void {
    const m = this.meta;
    let f = Math.max(0, age) * m.fps * rate;
    if (m.loop) f = f % m.frames;
    else f = Math.min(f, m.frames - 1.001);
    (this.mat.uniforms.uFrame as THREE.IUniform).value = f;
    (this.mat.uniforms.uI as THREE.IUniform).value = intensity;
  }
}

/** A still with an additive (RGB on black) or alpha (RGBA) look, intensity and tint. */
function stillMat(path: string, additive: boolean, tint = new THREE.Color(1, 1, 1)): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: { uTex: { value: loadTex(path) }, uI: { value: 0 }, uTint: { value: tint }, uReveal: { value: 2 }, uAdd: { value: additive ? 1 : 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uI; uniform vec3 uTint; uniform float uReveal; uniform float uAdd;
      varying vec2 vUv;
      void main() {
        if (uI <= 0.001 || vUv.x > uReveal) discard;
        vec4 t = texture2D(uTex, vUv);
        float front = 1.0 + 2.5 * exp(-pow((uReveal - vUv.x) * 18.0, 2.0)) * step(uReveal, 1.5);
        if (uAdd > 0.5) gl_FragColor = vec4(min(t.rgb * uTint * uI * front, vec3(0.9)), 1.0);
        else gl_FragColor = vec4(t.rgb * uTint * front, t.a * clamp(uI, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Instanced sprites of one still: per instance a base position, size, in-plane rotation, alpha and heat (HDR lift).
 * axis 0: billboard about +Y with the pivot at the bottom (crystal clusters standing on the ground);
 * axis 1: full billboard about the centre (shards, glints, mist).
 */
class SpriteBatch {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos: Float32Array;
  private readonly fxA: Float32Array;
  constructor(path: string, readonly count: number, axis: 0 | 1 | 2, additive: boolean, tint = new THREE.Color(1, 1, 1), heatBoost = 2.2, cap = 0.9) {
    let geo: THREE.BufferGeometry = new THREE.PlaneGeometry(1, 1);
    if (axis === 0) geo.translate(0, 0.5, 0);
    if (axis === 2) {
      // Round 6: two crossed quads (XY and ZY) so a shard keeps volume from every angle (no paper cards).
      const b = new THREE.PlaneGeometry(1, 1);
      b.rotateY(Math.PI / 2);
      geo = mergeGeometries([geo, b]) ?? geo;
    }
    this.pos = new Float32Array(count * 4); // x y z rot
    this.fxA = new Float32Array(count * 4); // w h alpha heat
    geo.setAttribute("iPos", new THREE.InstancedBufferAttribute(this.pos, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iFx", new THREE.InstancedBufferAttribute(this.fxA, 4).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTex: { value: loadTex(path) }, uTint: { value: tint }, uHeat: { value: heatBoost }, uAxis: { value: axis }, uAdd: { value: additive ? 1 : 0 }, uCap: { value: cap }, uSF: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 iPos; attribute vec4 iFx; uniform float uAxis; uniform float uSF;
        varying vec2 vUv; varying vec2 vA;
        void main() {
          vUv = uv; vA = iFx.zw;
          vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 r; vec3 u;
          float c = cos(iPos.w), s = sin(iPos.w);
          vec3 w;
          if (uAxis > 1.5) {
            // World-space tumble: yaw by 0.7·a, then roll by a; width on x and z, height on y.
            vec3 q = position * vec3(iFx.x, iFx.y, iFx.x);
            float cy = cos(iPos.w * 0.7), sy = sin(iPos.w * 0.7);
            q = vec3(q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy);
            q = vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.z);
            w = iPos.xyz + q;
          } else {
            if (uAxis < 0.5) { r = normalize(vec3(camR.x, 0.0, camR.z) + vec3(1e-5)); u = vec3(0.0, 1.0, 0.0); }
            else { r = camR; u = camU; }
            vec2 p = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * iFx.xy;
            if (uSF > 0.5) { vec2 q = position.xy * iFx.xy; p = vec2(q.x * c - q.y * s, q.x * s + q.y * c); } // r9 v8: size, then turn
            w = iPos.xyz + r * p.x + u * p.y;
          }
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec3 uTint; uniform float uHeat; uniform float uAdd; uniform float uCap;
        varying vec2 vUv; varying vec2 vA;
        void main() {
          if (vA.x <= 0.002) discard;
          vec4 t = texture2D(uTex, vUv);
          vec3 col = min(t.rgb * uTint * (1.0 + vA.y * uHeat), vec3(uCap)); // 0.9 by default; r9 v4 flares go HDR
          if (uAdd > 0.5) gl_FragColor = vec4(col * vA.x * t.a, 1.0);
          else { if (t.a * vA.x < 0.01) discard; gl_FragColor = vec4(col, t.a * vA.x); }
        }
      `,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
    fx.add(this.mesh);
  }
  set(i: number, x: number, y: number, z: number, w: number, h: number, rot: number, alpha: number, heat = 0): void {
    const k = i * 4;
    this.pos[k] = x;
    this.pos[k + 1] = y;
    this.pos[k + 2] = z;
    this.pos[k + 3] = rot;
    this.fxA[k] = w;
    this.fxA[k + 1] = h;
    this.fxA[k + 2] = alpha;
    this.fxA[k + 3] = heat;
  }
  hide(i: number): void {
    this.fxA[i * 4 + 2] = 0;
  }
  /** r9 v8: size the card before turning it, so a long shard or streak points where it is turned (the older order
   * scaled after the turn, so every stretched r9 card stood upright: the "curtain of vertical cards" at the impact). */
  scaleFirst(): this {
    ((this.mesh.material as THREE.ShaderMaterial).uniforms.uSF as THREE.IUniform).value = 1;
    return this;
  }
  commit(): void {
    const g = this.mesh.geometry;
    (g.getAttribute("iPos") as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute("iFx") as THREE.BufferAttribute).needsUpdate = true;
  }
}

function quad(mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.frustumCulled = false;
  fx.add(m);
  return m;
}
function groundQuad(mat: THREE.Material, y = 0.03): THREE.Mesh {
  const m = quad(mat);
  m.rotation.set(-Math.PI / 2, 0, 0);
  m.position.y = y;
  return m;
}

// ---------------------------------------------------------------- components (docs/work/tasks/frost-lance-art.md)
// Anticipation: hand orb, suction vortex, spiral seal behind the hand, caster seal + body sheath.
const fbOrb = new Flipbook("ice/ice-orb-loop", { boost: 1.6 });
const handOrb = quad(fbOrb.mat);
const fbVortex = new Flipbook("ice/ice-vortex-loop", { boost: 1.1 });
const handVortex = quad(fbVortex.mat);
const spiralMat = stillMat(V + "sigils/ice/ice-spiral.png", true, new THREE.Color(1.3, 1.5, 1.7));
const handSpiral = quad(spiralMat);
const fbSeal = new Flipbook("ice/ice-caster-seal", { boost: 1.5, ground: true });
const footSeal = groundQuad(fbSeal.mat, 0.04);
const fbSheath = new Flipbook("ice/ice-sheath-loop", { boost: 1.0 });
const bodySheath = quad(fbSheath.mat);
const handLight = new THREE.PointLight(0x7fd4ff, 0, 7, 2);
fx.add(handLight);

// Glints (suction in, rising around the hero, motes after), mist, debris and crust shards, crystal clusters.
// Round 5 lance trail: frost mist cards left along the flight path.
const trailMist = new SpriteBatch(V + "ice-ult/dust.png", 12, 1, false, new THREE.Color(0.9, 0.97, 1.05));
const glints = new SpriteBatch(V + "ice-ult/glint.png", 120, 1, true, new THREE.Color(1.6, 1.9, 2.2));
const sparkles = new SpriteBatch(V + "ice-ult/sparkles.png", 10, 1, true, new THREE.Color(1.2, 1.4, 1.6));
const mist = new SpriteBatch(V + "ice-ult/dust.png", 26, 1, false, new THREE.Color(0.95, 1.0, 1.05));
const shardTex = [0, 1, 2].map((k) => new SpriteBatch(V + `ice-ult/shard-${k}.png`, 28, 2, false, new THREE.Color(1, 1, 1), 2.6));
const clusterTex = [0, 1, 2, 3].map((k) => new SpriteBatch(V + `ice-ult/cluster-${k}.png`, 14, 0, false, new THREE.Color(1, 1, 1), 1.0));

// Telegraph: ice-arrow lane on the ground, ice-hex runes, big hex under the foe.
const laneLen = TARGET.x - 1.0 - (HERO.x + 0.6);
const laneMat = stillMat(V + "sigils/ice/ice-arrow.png", true, new THREE.Color(1.2, 1.4, 1.6));
const lane = groundQuad(laneMat, 0.03);
lane.scale.set(laneLen, 1.2, 1);
lane.position.set(HERO.x + 0.6 + laneLen / 2, 0.03, 0);
const RUNES = 5;
const runes: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; x: number; at: number }[] = [];
for (let k = 0; k < RUNES; k += 1) {
  const mat = stillMat(V + "sigils/ice/ice-hex.png", true, new THREE.Color(1.1, 1.3, 1.5));
  const mesh = groundQuad(mat, 0.035);
  const x = LANE_START + 0.4 + (k / (RUNES - 1)) * (LANE_END - LANE_START - 0.6);
  mesh.position.x = x;
  runes.push({ mesh, mat, x, at: T.telStart + 0.15 + (k / (RUNES - 1)) * 0.4 });
}
const bigHexMat = stillMat(V + "sigils/ice/ice-hex.png", true, new THREE.Color(1.2, 1.4, 1.7));
const bigHex = groundQuad(bigHexMat, 0.04);
bigHex.position.set(TARGET.x, 0.04, TARGET.z);

// Release + travel: the lance (B1 loop flipbook), muzzle flower at the hand.
const fbLance = new Flipbook("ice/frost-lance-head", { mono: 0.8, tint: new THREE.Color("#c8ecff"), boost: 2.6, cap: 2.6 });
// Round 6: HDR core streak along the lance axis (light column clip, run along the axis), the brightest layer in flight.
const fbStreak = new Flipbook("light/light-column-loop-w2", { mono: 1, tint: new THREE.Color("#e8f8ff"), boost: 3.2, cap: 3.2 });
const streak = quad(fbStreak.mat);
streak.matrixAutoUpdate = false;
// Round 6 travel layers (owner: the flight was bare): sheath around the lance, tapered ribbon trail, launch ring,
// a cold light pool on the ground under it. All library art; the lance core stays the brightest layer.
const fbSheath2 = new Flipbook("ice/ice-sheath-loop", { boost: 1.0, cap: 0.95 });
const lanceSheath = quad(fbSheath2.mat);
lanceSheath.matrixAutoUpdate = false;
const fbTrail = new Flipbook("ice/ice-ribbon-loop", { boost: 1.1, cap: 0.9, repeatU: true });
fbTrail.mat.uniforms.uTaper = { value: 1 };
fbTrail.mat.fragmentShader = fbTrail.mat.fragmentShader.replace("uniform float uCap;", "uniform float uCap; uniform float uTaper;").replace("          col = min(col, vec3(uCap));", "          col *= mix(1.0, pow(vUv.x, 1.6), uTaper); // tail (u 0) fades out, head (u 1) full\n          col = min(col, vec3(uCap));");
const trailRibbon = quad(fbTrail.mat);
trailRibbon.matrixAutoUpdate = false;
const launchRingMat = stillMat(V + "sigils/ice/ice-arcs.png", true, new THREE.Color(1.0, 1.2, 1.4));
const launchRing = quad(launchRingMat);
const fbPool = new Flipbook("ice/ice-ground-mark", { boost: 0.7, cap: 0.7, ground: true });
const lightPool = groundQuad(fbPool.mat, 0.05);
const tailMist = new SpriteBatch(V + "ice-ult/dust.png", 9, 1, false, new THREE.Color(0.92, 0.98, 1.06));
const lance = quad(fbLance.mat);
lance.matrixAutoUpdate = false;
// Round 7: a second lance plane crossed with the first (±45° about the axis) so it has volume from the 55° camera.
const lanceB = quad(fbLance.mat);
lanceB.matrixAutoUpdate = false;
const fbMuzzle = new Flipbook("ice/ice-release", { boost: 1.4 });
const muzzle = quad(fbMuzzle.mat);

// ---------------------------------------------------------------- Firefly variant components (one component per clip)
const FFV = "frost-lance-ff/";
const ffCharge = new Flipbook(FFV + "fl-charge", { boost: 1.25, cap: 1.2 });
const ffChargeQ = quad(ffCharge.mat);
const ffLance = new Flipbook(FFV + "fl-lance", { mono: 0.75, tint: new THREE.Color("#cdeeff"), boost: 1.5, cap: 2.2 }); // mono: the tool tints crossfades orange
const ffLanceQ = quad(ffLance.mat);
ffLanceQ.matrixAutoUpdate = false;
const ffImpact = new Flipbook(FFV + "fl-shatter", { mono: 0.6, tint: new THREE.Color("#d2f0ff"), boost: 1.35, cap: 1.6 }); // B1 lance shattering from the tip
const ffImpactQ = quad(ffImpact.mat);
const ffThaw = new Flipbook(FFV + "fl-impact", { mono: 0.5, tint: new THREE.Color("#d2f0ff"), boost: 0.9, cap: 0.9 }); // symmetric shard bloom
const ffThawQ = quad(ffThaw.mat);
const ffMist = new Flipbook(FFV + "fl-mist", { boost: 0.55, cap: 0.5 });
const ffMistQ = quad(ffMist.mat);
const ffCrustMat = stillMat(V + FFV + "fl-crust.png", true, new THREE.Color(0.9, 1.0, 1.1));
const ffCrustQ = groundQuad(ffCrustMat, 0.045);
/** Where the lance tip and the band centre sit in the fl-lance cell (u from the left, v offset from the centre). */
const FF_TIP_U = 0.95;
const FF_BAND_V = 0.0;
const ffMeshes = [ffChargeQ, ffLanceQ, ffImpactQ, ffThawQ, ffMistQ, ffCrustQ];

// ---------------------------------------------------------------- r9 components (round 8 + the judges' fixes)
/** The lance shatters on contact: the Firefly fl-shatter clip the owner liked, tinted cold cyan and capped so its core stays
 * mostly blue (no white blob); it is the one strong accent on the hit. */
const r9Shatter = new Flipbook(FFV + "fl-shatter", { mono: 0.8, tint: new THREE.Color("#8fd0ff"), boost: 1.25, cap: 1.0 });
const r9ShatterQ = quad(r9Shatter.mat);
/** Explosion debris: the library's faceted shard stills (shard-0 splinter, shard-1 blade, shard-2 chunk) at their own aspect,
 * sizes from chips to fist-sized chunks, tumbling (in-plane spin + a flip that narrows the card), spread in depth. */
const r9Debris = [0, 1, 2].map((k) => new SpriteBatch(V + `ice-ult/shard-${k}.png`, 16, 1, false, new THREE.Color(0.86, 0.96, 1.08), 0.7));
const r9Rng = createSeededRng(20261129); // own stream: the round-8 layouts keep their seeds
const r9Pieces = Array.from({ length: 46 }, (_, k) => {
  const big = r9Rng();
  const s = 0.14 + Math.pow(big, 2.4) * 0.85; // mostly chips, a few big chunks
  const az = (r9Rng() - 0.5) * Math.PI * 1.5; // the forward hemisphere (away from the caster), wide
  const sp = (2.2 + r9Rng() * 4.5) * (1.15 - s * 0.5); // big pieces fly slower
  return {
    tex: k % 3,
    slot: Math.floor(k / 3),
    s,
    vx: Math.cos(az) * sp * 0.9,
    vz: Math.sin(az) * sp * 1.1, // depth spread toward and away from the camera
    vy: 1.2 + r9Rng() * 4.8,
    oz: (r9Rng() - 0.5) * 0.6,
    oy: (r9Rng() - 0.5) * 0.7,
    rot0: r9Rng() * Math.PI * 2,
    spin: (r9Rng() - 0.5) * 14 * (1.2 - s * 0.6),
    flip: 5 + r9Rng() * 9,
    ph: r9Rng() * 6.28,
    delay: r9Rng() * 0.05,
    life: 0.9 + r9Rng() * 0.45,
  };
});
const r9Contact = new THREE.Vector3();
const r9At = new THREE.Vector3();
const R9_SHATTER_SIZE = 6.4; // r9 v4: ~1.8× (owner: the burst must be big, as in the kit sample)
const R9_LANCE_LEN = 4.8;
/** r9 v2: the contact sits on the foe's front surface (0.95 m short of the chest centre), so the lance never sinks into the
 * body before it breaks and the hit core is not hidden inside the mesh. */
const R9_CONTACT_BACK = 0.95;
/** Travel ground light: the library's soft dust still, additive cold blue, a smear on the floor under the lance (the round-8
 * ice-ground-mark is a round snowflake seal, which read as one more seal on the lane). */
const r9GroundLightMat = stillMat(V + "ice-ult/dust.png", false, new THREE.Color(0.55, 0.85, 1.25)); // alpha mode: the still has straight RGB, its alpha gives the soft edge
const r9GroundLight = groundQuad(r9GroundLightMat, 0.05);
/** r9 v2 ground light (judges: "the blue smear is a detached flat rectangle"): real cold light cast by the lance head on the
 * floor, a soft falloff that moves with it; the dust smear decal is no longer shown in r9. */
const r9LanceLight = new THREE.PointLight(0x8fd8ff, 0, 4.5, 1.6);
fx.add(r9LanceLight);
// r9 v2 (judges' second pass): every shape below is library art; code only places, times and tints it.
/** Release: a thick crystal ring band (ice-ring-burst) opening toward the foe, replacing round 8's thin ice-arcs rings. */
const r9RelRing = new Flipbook("ice/ice-ring-burst", { mono: 0.35, tint: new THREE.Color("#bfe6ff"), boost: 1.3, cap: 0.85 });
const r9RelRingQ = quad(r9RelRing.mat);
/** Release: a directional flash down the lane (the light-column clip run along the aim, short and brief). */
const r9Muzzle = new Flipbook("ice/ice-sheath-loop", { mono: 0.4, tint: new THREE.Color("#cdeeff"), boost: 1.8, cap: 0.9 }); // a frosted flare (no streak lines)
const r9MuzzleQ = quad(r9Muzzle.mat);
r9MuzzleQ.matrixAutoUpdate = false;
/** Frost puffs (release cone, crown bases, crumble): the library dust still, pale. */
const r9Puff = new SpriteBatch(V + "ice-ult/dust.png", 280, 1, false, new THREE.Color(0.86, 0.95, 1.08));
/** r9's own glints (shaft glints, impact spray, ring sparkle, crumble), so the shared batch never overflows. */
const r9Glints = new SpriteBatch(V + "ice-ult/glint.png", 460, 1, true, new THREE.Color(1.3, 1.6, 2.0));
/** Impact core: the library ice-impact crystal starburst, toned white-blue (mono), compact (≈1.6 m), held through the hit-stop. */
const r9Core = new Flipbook("ice/ice-impact", { mono: 0.8, tint: new THREE.Color("#b4dcff"), boost: 1.5, cap: 0.9 });
r9Core.mat.depthTest = false; // the hit core reads over the foe's front, never swallowed by the mesh
const r9CoreQ = quad(r9Core.mat);
r9CoreQ.renderOrder = 5;
/** Impact shock ring: the crystal ring burst, ≤ 0.9 a channel, opening fast round the contact. */
const r9Shock = new Flipbook("ice/ice-ring-burst", { mono: 0.3, tint: new THREE.Color("#a8dcff"), boost: 1.4, cap: 0.9 });
const r9ShockQ = quad(r9Shock.mat);
/** Ground anchor at the foe: the library ice-crack still, pale and dim, spreading on the hit and fading in the aftermath. */
const r9CrackMat = stillMat(V + "sigils/ice/ice-crack.png", true, new THREE.Color(0.55, 0.8, 1.05));
const r9Crack = groundQuad(r9CrackMat, 0.045);
/** Shards shed along the path and at the launch: camera-facing (so a streak can lie along the flight), library shard stills. */
const r9Shed = [0, 1, 2].map((k) => new SpriteBatch(V + `ice-ult/shard-${k}.png`, 12, 1, false, new THREE.Color(0.86, 0.96, 1.08), 1.2));
const r9V2Meshes = [...r9Shed.map((b) => b.mesh), r9RelRingQ, r9MuzzleQ, r9Puff.mesh, r9Glints.mesh, r9CoreQ, r9ShockQ, r9Crack];
for (const m of r9V2Meshes) m.visible = false;
for (const m of ffMeshes) m.visible = false;

// ---------------------------------------------------------------- demo2d variant components (owner-approved 2D try 2)
// Stills cut from the approved frames (art-src/concept/frost-lance-2d/fl2d-*.v1-try2.png) with magick: the effect
// pixels kept, hero, foe and floor masked out (art-src/vfx/frost-lance-demo2d/*.prompt.txt). Code only places them.
const D2V = "/art-src/vfx/frost-lance-demo2d/";
/** Additive still with a bottom-up wipe (uWipe 0..1, ≥ 1.2 shows all), a spawn clip plane and a per-channel cap. */
function d2Mat(file: string, cap = 0.9, depthTest = true): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTex: { value: loadTex(file.startsWith("/") ? file : D2V + file) }, uI: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uWipe: { value: 2 }, uCap: { value: cap }, uHot: { value: 0 }, uLo: { value: 0 }, uClip: { value: new THREE.Vector4(0, 0, 0, -1e6) } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uI; uniform vec3 uTint; uniform float uWipe; uniform float uCap; uniform float uHot; uniform float uLo; uniform vec4 uClip;
      varying vec2 vUv; varying vec3 vW;
      void main() {
        if (uI <= 0.001) discard;
        float clipK = smoothstep(uClip.w, uClip.w + 0.35, dot(vW, uClip.xyz));
        float wipe = 1.0 - smoothstep(uWipe - 0.06, uWipe, vUv.y);
        if (clipK * wipe <= 0.001) discard;
        float front = uWipe < 1.1 ? 1.6 * exp(-pow((uWipe - vUv.y) * 22.0, 2.0)) : 0.0;
        vec4 tx = texture2D(uTex, vUv);
        vec3 c = max(tx.rgb * tx.a - uLo, 0.0) / (1.0 - uLo); // uLo drops leftover floor texture in the cut stills
        float edge = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x) * smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.96, vUv.y);
        // uHot pushes the brightest crystal edges toward white above the bloom threshold (main strike only).
        float hi = pow(max(c.r, max(c.g, c.b)), 3.0);
        vec3 col = min(c * uTint * uI * (1.0 + front) + vec3(0.92, 0.97, 1.0) * hi * uHot * uI, vec3(uCap));
        gl_FragColor = vec4(col * edge * clipK * wipe, 1.0);
      }
    `,
  });
}
const d2FlowerMat = d2Mat("d2-flower.png", 1.05);
const d2Flower = quad(d2FlowerMat);
// v3: soft translucent arcs (d2-wind-soft: blurred, highlights compressed, the opaque crescents faded out).
const d2WindMat = d2Mat("d2-wind-soft.png", 0.6);
const d2Wind = quad(d2WindMat);
const d2WindBMat = d2Mat("d2-wind-soft.png", 0.45);
const d2WindB = quad(d2WindBMat);
// v3: capped near the bloom threshold and tinted cold so the facets, cyan core and pale edges stay readable (was a white blur).
const d2LanceMat = d2Mat("d2-lance.png", 1.12);
(d2LanceMat.uniforms.uTint!.value as THREE.Color).setRGB(0.8, 0.98, 1.18);
const d2Lance = quad(d2LanceMat);
const d2RingMat = d2Mat("d2-ring.png", 0.75);
(d2RingMat.uniforms.uTint!.value as THREE.Color).setRGB(0.85, 0.97, 1.12);
const d2Ring = quad(d2RingMat);
d2Lance.matrixAutoUpdate = false;
/** Cold light gliding on the floor under the lance (a real light, no decal shape). */
const d2Light = new THREE.PointLight(0x7fc8ff, 0, 7, 1.4);
fx.add(d2Light);
/** Caster glow: a cold light at the casting hand (release flare, then a faint leftover). */
const d2HandLight = new THREE.PointLight(0x9fd8ff, 0, 5, 1.5);
fx.add(d2HandLight);
/** White-hot star at the lance tip and the palm flare at the release (library glint still, uncapped for bloom). */
const D2_GLINT = LAB_ASSETS + "vfx/ice-ult/glint.png";
/** Where the star sits in glint.png (u from the left, v from the top): off-centre, so billboards are pinned by it. */
const D2_GLINT_U = 0.72;
const D2_GLINT_V = 0.52;
const d2TipMat = d2Mat(D2_GLINT, 1.35, false);
(d2TipMat.uniforms.uTint!.value as THREE.Color).setRGB(0.75, 0.95, 1.2);
const d2Tip = quad(d2TipMat);
const d2FlareMat = d2Mat(D2_GLINT, 1.6, false);
(d2FlareMat.uniforms.uTint!.value as THREE.Color).setRGB(0.8, 0.97, 1.2);
const d2Flare = quad(d2FlareMat);
/** Floor glow under the lance (v3 d2-ground-glow: the lance still blurred into a tapered ellipse, bright head, fading tail). */
const d2StreakMat = d2Mat("d2-ground-glow.png", 0.75);
d2StreakMat.polygonOffset = true;
d2StreakMat.polygonOffsetFactor = -2;
const d2Streak = groundQuad(d2StreakMat, 0.05);
const d2TailMat = d2Mat("d2-mist-tail.png", 0.6);
const d2Tail = quad(d2TailMat);
d2Tail.matrixAutoUpdate = false;
const d2BurstMat = d2Mat("d2-burst.png", 1.55);
d2BurstMat.uniforms.uHot!.value = 0.5;
(d2BurstMat.uniforms.uTint!.value as THREE.Color).setRGB(0.9, 1.0, 1.1);
const d2Burst = quad(d2BurstMat);
/**
 * v3 radial frost cracks (d2-cracks-radial.png: the owner-approved metal impact crack recoloured to ice) and their soft
 * glow. Flat on the floor; uR reveals them outward from the impact point, uD dissolves them through noise.
 */
function d2CrackMat(file: string, cap: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    uniforms: { uTex: { value: loadTex(D2V + file) }, uNoise: { value: noise }, uI: { value: 0 }, uR: { value: 0 }, uD: { value: 0 }, uCap: { value: cap } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform sampler2D uNoise; uniform float uI; uniform float uR; uniform float uD; uniform float uCap;
      varying vec2 vUv;
      void main() {
        if (uI <= 0.001) discard;
        float r = length(vUv - 0.5) * 2.0;
        float n = texture2D(uNoise, vUv * 1.7).r;
        float reveal = 1.0 - smoothstep(uR - 0.12, uR, r + n * 0.08);
        float front = uR < 1.2 ? exp(-pow((uR - r) * 9.0, 2.0)) * 0.8 : 0.0; // bright growing tips
        float keep = smoothstep(uD - 0.15, uD + 0.05, n * 0.7 + (1.0 - r) * 0.3);
        vec3 c = texture2D(uTex, vUv).rgb;
        gl_FragColor = vec4(min(c * uI * reveal * keep * (1.0 + front), vec3(uCap)), 1.0);
      }
    `,
  });
}
const d2CracksMat = d2CrackMat("d2-cracks-radial.png", 0.78);
const d2Cracks = groundQuad(d2CracksMat, 0.05);
const d2CrackGlowMat = d2CrackMat("d2-cracks-radial-glow.png", 0.5);
d2CrackGlowMat.polygonOffsetFactor = -1;
const d2CrackGlow = groundQuad(d2CrackGlowMat, 0.045);
/** The ice block: drawn over the foe (no depth test), its facet edges cross the body as in frame 5. */
const d2BlockMat = d2Mat("d2-block.png", 1.2, false);
d2BlockMat.uniforms.uHot!.value = 0.45;
const d2Block = quad(d2BlockMat);
d2Block.renderOrder = 5;
/** Ice body inside the block (normal blend, under the facets): the block's hull filled with frost so the foe reads
 * frozen inside thick ice, with an inner light toward the centre. Mask: d2-block-fill.png (hull of the frame-5 block). */
const d2BlockFillMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  depthTest: false,
  uniforms: { uMask: { value: loadTex(D2V + "d2-block-fill.png") }, uFrost: { value: loadTex(V + "ice-ult/cracked-surface.png") }, uI: { value: 0 }, uWipe: { value: 2 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uMask; uniform sampler2D uFrost; uniform float uI; uniform float uWipe;
    varying vec2 vUv;
    void main() {
      if (uI <= 0.001) discard;
      float wipe = 1.0 - smoothstep(uWipe - 0.06, uWipe, vUv.y);
      // Hull mask, rounded by an ellipse so its straight hull edges never show outside the facets.
      float m = texture2D(uMask, vUv).r * wipe * (1.0 - smoothstep(0.84, 0.98, length((vUv - vec2(0.53, 0.47)) * vec2(2.1, 2.05))));
      if (m <= 0.01) discard;
      vec2 q = (vUv - vec2(0.5, 0.47)) * vec2(2.1, 2.0);
      float r = length(q);
      float frost = smoothstep(0.45, 0.8, dot(texture2D(uFrost, vUv * 0.95 + 0.02).rgb, vec3(0.3, 0.5, 0.2)));
      float edge = smoothstep(0.55, 1.0, r);
      // v3: deep blue body (the foe inside reads darker and bluer), frosted streaks and a pale inner rim toward the hull.
      vec3 col = mix(vec3(0.12, 0.27, 0.48), vec3(0.62, 0.82, 1.0), frost * 0.45 + edge * 0.55);
      col += vec3(0.05, 0.14, 0.26) * (1.0 - smoothstep(0.0, 0.8, r));
      gl_FragColor = vec4(col, m * uI * (0.42 + 0.12 * frost + 0.2 * edge));
    }
  `,
});
const d2BlockFill = quad(d2BlockFillMat);
d2BlockFill.renderOrder = 4;
/** v3 facet highlights (d2-block-edges.png: high-pass of the block still): a slow specular band sweeps across the facets
 * and a bright rim holds on the hull, so the shell reads as solid refracting ice (code only moves light over the art). */
const d2BlockEdgeMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: THREE.AdditiveBlending,
  uniforms: { uTex: { value: loadTex(D2V + "d2-block-edges.png") }, uMask: { value: loadTex(D2V + "d2-block-fill.png") }, uI: { value: 0 }, uWipe: { value: 2 }, uSweep: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex; uniform sampler2D uMask; uniform float uI; uniform float uWipe; uniform float uSweep;
    varying vec2 vUv;
    void main() {
      if (uI <= 0.001) discard;
      float wipe = 1.0 - smoothstep(uWipe - 0.06, uWipe, vUv.y);
      vec3 e = texture2D(uTex, vUv).rgb;
      float hull = texture2D(uMask, vUv).r;
      float rim = smoothstep(0.05, 0.4, hull) * (1.0 - smoothstep(0.4, 0.85, hull)); // band just inside the hull edge
      float band = exp(-pow((vUv.x + vUv.y * 0.6 - uSweep) * 5.0, 2.0));
      vec3 c = e * (0.55 + 1.4 * band + 0.6 * rim) * vec3(0.85, 0.97, 1.12);
      gl_FragColor = vec4(min(c * uI * wipe, vec3(1.15)), 1.0);
    }
  `,
});
const d2BlockEdge = quad(d2BlockEdgeMat);
d2BlockEdge.renderOrder = 6;
// Soft-edged ground crust: the library's cracked-surface texture under a round noise-edged mask (normal blend).
const d2CrackTex = loadTex(V + "ice-ult/cracked-surface.png");
d2CrackTex.wrapS = d2CrackTex.wrapT = THREE.RepeatWrapping;
const d2CrustMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  uniforms: { uTex: { value: d2CrackTex }, uNoise: { value: noise }, uI: { value: 0 }, uR: { value: 1 } },
  vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex; uniform sampler2D uNoise; uniform float uI; uniform float uR;
    varying vec2 vUv; varying vec3 vW;
    void main() {
      if (uI <= 0.001) discard;
      float n = texture2D(uNoise, vW.xz * 0.23).r;
      float r = length(vUv - 0.5) * 2.0 / max(uR, 0.001);
      float m = 1.0 - smoothstep(0.45 + n * 0.25, 1.0, r);
      if (m <= 0.01) discard;
      vec4 t = texture2D(uTex, vW.xz * 0.34);
      float lum = dot(t.rgb, vec3(0.3, 0.5, 0.2));
      float crack = smoothstep(0.55, 0.72, lum);
      vec3 col = mix(vec3(0.62, 0.74, 0.86), vec3(0.88, 0.96, 1.0), crack);
      gl_FragColor = vec4(col, m * uI * (0.22 + 0.55 * crack));
    }
  `,
});
const d2Crust = groundQuad(d2CrustMat, 0.04);
const d2Mist = new SpriteBatch(V + "ice-ult/dust.png", 90, 1, false, new THREE.Color(0.82, 0.93, 1.08));
/** v3 cold frost wisps (additive, cyan, dim): the sheath of mist around the flying lance, never a grey veil. */
const d2Wisp = new SpriteBatch(V + "ice-ult/dust.png", 60, 1, true, new THREE.Color(0.28, 0.5, 0.75));
const d2Glints = new SpriteBatch(V + "ice-ult/glint.png", 90, 1, true, new THREE.Color(1.4, 1.7, 2.0));
const d2Sparkles = new SpriteBatch(V + "ice-ult/sparkles.png", 4, 1, true, new THREE.Color(1.1, 1.3, 1.5));
const d2Shards = [0, 1, 2].map((k) => new SpriteBatch(V + `ice-ult/shard-${k}.png`, 48, 2, false, new THREE.Color(0.74, 0.9, 1.12), 1.8)); // v3: cyan, no paper-white
const d2Meshes: THREE.Object3D[] = [d2Ring, d2Lance, d2Flower, d2Wind, d2WindB, d2Tail, d2Burst, d2Cracks, d2Block, d2Crust, d2Tip, d2Flare, d2Streak, d2CrackGlow, d2BlockFill, d2BlockEdge, d2Wisp.mesh, d2Mist.mesh, d2Glints.mesh, d2Sparkles.mesh, ...d2Shards.map((b) => b.mesh)];
for (const m of d2Meshes) m.visible = false;

// Impact: bursts, rays (light-impact tinted ice), ground impact + expanding ring, foe affliction ring.
// Round 4: a dark, normal-blended backing card behind the burst so its shapes read against the flash.
const backing = new SpriteBatch(V + "ice-ult/dust.png", 2, 1, false, new THREE.Color(0.05, 0.09, 0.16), 0);
backing.mesh.renderOrder = 1;
const fbBig = new Flipbook("ice/ice-big-burst", { boost: 0.85 });
const bigBurst = quad(fbBig.mat);
const fbImpact = new Flipbook("ice/ice-impact", { boost: 0.85 });
const impactBurst = quad(fbImpact.mat);
const fbRays = new Flipbook("light/light-impact", { mono: 1, tint: new THREE.Color("#cfefff"), boost: 0.9 });
const rays = quad(fbRays.mat);
const fbGround = new Flipbook("ice/ice-ground-impact", { boost: 1.4, ground: true });
const groundImpact = groundQuad(fbGround.mat, 0.05);
const fbRing = new Flipbook("ice/ice-ring-burst", { boost: 1.5, ground: true });
const groundRing = groundQuad(fbRing.mat, 0.06);
const fbAffliction = new Flipbook("ice/ice-hit-affliction", { boost: 1.2 });
const affliction = quad(fbAffliction.mat);


// Aftermath: cracked frost decal (art texture, soft lane + hex mask), mist, motes.
const decalW = TARGET.x + 3.2 - (HERO.x + 0.4);
const crackedTex = loadTex(V + "ice-ult/cracked-surface.png");
crackedTex.wrapS = crackedTex.wrapT = THREE.RepeatWrapping;
const decalMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  uniforms: { uTex: { value: crackedTex }, uNoise: { value: noise }, uReveal: { value: -99 }, uOpacity: { value: 0 }, uGlow: { value: 0 }, uTarget: { value: new THREE.Vector2(TARGET.x, TARGET.z) }, uLaneK: { value: 1 }, uLaneEnd: { value: LANE_END + 0.6 }, uT: { value: 0 }, uPass: { value: new THREE.Vector4(T.release, T.impact - T.release, HERO.x + 0.5, TARGET.x - HERO.x - 0.5) } },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex; uniform sampler2D uNoise; uniform float uReveal; uniform float uOpacity; uniform float uGlow;
    uniform vec2 uTarget; uniform float uLaneK; uniform float uLaneEnd; uniform float uT; uniform vec4 uPass;
    varying vec3 vW;
    void main() {
      if (uOpacity <= 0.001 || vW.x > uReveal) discard;
      float n = texture2D(uNoise, vW.xz * 0.21).r;
      float laneW = 0.45 + n * 0.35;
      float lane = (1.0 - smoothstep(laneW - 0.75, laneW, abs(vW.z))) * (1.0 - smoothstep(uLaneEnd - 0.6, uLaneEnd + 0.4, vW.x)) * smoothstep(-3.6, -2.4, vW.x + n * 0.6);
      float passT = uPass.x + uPass.y * pow(clamp((vW.x - uPass.z) / uPass.w, 0.0, 1.0), 0.625);
      lane *= uLaneK; // r9: no frost line between caster and foe, only the pool at the foe
      lane *= 1.0 - smoothstep(0.6, 1.2, uT - passT); // round 8: the lane frost melts ~1.2 s after the lance passed
      float r = length(vW.xz - uTarget) / (1.3 + n * 0.4);
      float pool = 1.0 - smoothstep(0.55, 1.0, r);
      float m = max(lane, pool) * smoothstep(uReveal, uReveal - 1.4, vW.x);
      if (m <= 0.01) discard;
      vec4 t = texture2D(uTex, vW.xz * 0.34);
      float lum = dot(t.rgb, vec3(0.3, 0.5, 0.2));
      float crack = smoothstep(0.58, 0.72, lum); // the texture's bright crack lines, kept crisp
      vec3 col = mix(t.rgb * 0.7, vec3(0.85, 0.95, 1.0), crack) * (1.0 + uGlow * 1.4 * crack);
      gl_FragColor = vec4(col, m * uOpacity * (0.12 + 0.75 * crack));
    }
  `,
});
const decal = new THREE.Mesh(new THREE.PlaneGeometry(decalW, 8), decalMat);
decal.rotation.x = -Math.PI / 2;
decal.position.set(HERO.x + 0.4 + decalW / 2, 0.012, 0);
decal.renderOrder = -1;
fx.add(decal);

// ---------------------------------------------------------------- r9 v3 components (judges' third pass; library art only)
/** Painted rime: the library's cracked-surface frost texture (world space) inside the dust-puff still's soft alpha, normal
 * blending, pale; it reads as frozen ground with thickness, not thin crack lines (replaces the ice-crack sigil in r9). */
const r9DustTex = loadTex(V + "ice-ult/dust.png");
function r9RimeMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    uniforms: { uTex: { value: crackedTex }, uMask: { value: r9DustTex }, uI: { value: 0 }, uGlow: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform sampler2D uMask; uniform float uI; uniform float uGlow;
      varying vec2 vUv; varying vec3 vW;
      void main() {
        if (uI <= 0.001) discard;
        float m = texture2D(uMask, vUv).a * (1.0 - smoothstep(0.3, 0.5, length(vUv - 0.5)));
        if (m < 0.01) discard;
        vec3 t = texture2D(uTex, vW.xz * 0.42).rgb;
        float lum = dot(t, vec3(0.3, 0.5, 0.2));
        float hi = smoothstep(0.45, 0.85, lum);
        vec3 col = mix(vec3(0.32, 0.55, 0.82), vec3(0.8, 0.93, 1.0), hi);
        col *= 0.8 + uGlow * 0.8 * hi;
        gl_FragColor = vec4(min(col, vec3(0.9)), m * clamp(uI, 0.0, 1.0) * (0.25 + 0.6 * hi));
      }
    `,
  });
}
/** Frost scar along the line of fire: separate rime patches laid where the lance passed (gaps between them, never a line),
 * fading over ~0.9 s. */
const R9_SCAR = [0.3, 0.47, 0.68, 0.86].map((f, k) => {
  const mat = r9RimeMat();
  const mesh = groundQuad(mat, 0.02 + k * 0.001);
  return { f, mat, mesh, z: Math.sin(k * 2.7) * 0.25, s: 1.5 + ((k * 5) % 3) * 0.3, rot: k * 1.37 };
});
/** Rime under the contact (3 overlapping patches, spreading fast, fading through the thaw). */
const R9_RIME = [
  { dx: -0.2, dz: 0.05, s: 2.6, rot: 0.3, d: 0.0 },
  { dx: 0.9, dz: -0.4, s: 2.0, rot: 1.9, d: 0.04 },
  { dx: -0.9, dz: 0.45, s: 1.5, rot: 3.1, d: 0.07 },
].map((r, k) => {
  const mat = r9RimeMat();
  return { ...r, mat, mesh: groundQuad(mat, 0.03 + k * 0.001) };
});
/** Lance-shaped light on the floor (judges: "a flat rectangle that slides"): cold light cast under the lance, a soft
 * falloff that is brightest under the head and tapers to nothing along the shaft (u 1 = head), its brightness tied to the
 * lance. Light falloff only, no drawn shape; the dust still's alpha breaks its edge up. */
const r9GroundLanceMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  uniforms: { uMask: { value: r9DustTex }, uI: { value: 0 }, uCol: { value: new THREE.Color(0.32, 0.6, 0.95) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uMask; uniform float uI; uniform vec3 uCol;
    varying vec2 vUv;
    void main() {
      if (uI <= 0.001) discard;
      float head = smoothstep(1.0, 0.8, vUv.x);                 // soft front edge just past the tip
      float taper = pow(clamp(vUv.x, 0.0, 1.0), 2.2);           // fades out toward the tail
      float w = mix(0.08, 0.32, smoothstep(0.2, 0.85, vUv.x));  // narrow at the tail, widest under the head
      float side = exp(-pow((vUv.y - 0.5) / w, 2.0) * 2.0);
      float m = 0.55 + 0.45 * texture2D(uMask, vec2(vUv.x * 0.8 + 0.1, vUv.y)).a;
      gl_FragColor = vec4(min(uCol * head * taper * side * m * uI, vec3(0.5)), 1.0);
    }
  `,
});
const r9GroundLanceQ = quad(r9GroundLanceMat);
r9GroundLanceQ.matrixAutoUpdate = false;
/** Impact core: the library's ice-ground-impact clip (irregular shattered glass round a bright core; its early frames),
 * billboarded on the contact: the 2–3 frame flash and an irregular shard burst, replacing the radial ice-impact disc. */
const r9Burst = new Flipbook("ice/ice-ground-impact", { mono: 0.45, tint: new THREE.Color("#bfe2ff"), boost: 1.6, cap: 0.9 });
r9Burst.mat.depthTest = false;
const r9BurstQ = quad(r9Burst.mat);
r9BurstQ.renderOrder = 5;
const r9V3Meshes: THREE.Object3D[] = [...R9_SCAR.map((p) => p.mesh), ...R9_RIME.map((p) => p.mesh), r9GroundLanceQ, r9BurstQ];
for (const m of r9V3Meshes) m.visible = false;

// ---------------------------------------------------------------- r9 v4 components (owner 28/11, power pass)
// "phần chiêu băng, sao vụ nổ nó nhìn yếu vậy, không như lib video mẫu" and "lúc bắn ra cục băng, nó không hề có đường bay
// sáng mạnh mẽ, sáng mạnh, loá … và vụ nổ cần phải mạnh mẽ": the kit sample's power comes back (HDR bloom burst, rays,
// chroma, zoom blur, optical shockwave, the blast lighting the scene, strong shake) on library art and kit geometry only.
/** HDR flares (the library glint star, cap 3): tip star, anamorphic streaks, muzzle and blast stars, impact spray. */
const r9Flare = new SpriteBatch(V + "ice-ult/glint.png", 140, 1, true, new THREE.Color(1.15, 1.55, 2.1), 2.4, 3.0);
/** A flipbook laid on the kit's ribbon-trail strip (u 0 at the head, 1 at the tail): `column` turns a column clip
 * (v along its axis) to run along the strip; the strip tapers from the head and fades to nothing at the tail. */
function ribbonFb(path: string, opts: ConstructorParameters<typeof Flipbook>[1], column: boolean): Flipbook {
  const fb = new Flipbook(path, opts);
  const uvLine = "          vec2 uv = vec2(fract(vUv.x * uURep + uUOff), vUv.y);";
  const fs = fb.mat.fragmentShader;
  if (!fs.includes(uvLine)) throw new Error("flipbook shader changed");
  fb.mat.fragmentShader = fs
    .replace(uvLine, column ? "          vec2 uv = vec2(vUv.y, 1.0 - vUv.x);" : "          vec2 uv = vec2(fract((1.0 - vUv.x) * uURep + uUOff), vUv.y);")
    .replace("          col = min(col, vec3(uCap));", "          col *= pow(1.0 - vUv.x, 1.35) * smoothstep(0.0, 0.06, vUv.x + 0.02);\n          col = min(col, vec3(uCap));");
  return fb;
}
/** The blazing wake: the library ice ribbon, thick and bright, on the kit's camera-facing ribbon trail (≈0.3 s of path). */
const r9WakeFb = ribbonFb("ice/ice-ribbon-loop", { mono: 0.45, tint: new THREE.Color("#bfe8ff"), boost: 2.0, cap: 1.3, repeatU: true }, false);
(r9WakeFb.mat.uniforms.uURep as THREE.IUniform).value = 1.6;
const r9Wake = createRibbonTrail(28, r9WakeFb.mat);
/** Its HDR core: the library light column run along the same trail, narrower (white-cyan, the brightest flight layer). */
const r9WakeCoreFb = ribbonFb("light/light-column-loop-w2", { mono: 1, tint: new THREE.Color("#e6f8ff"), boost: 3.0, cap: 2.6 }, true);
const r9WakeCore = createRibbonTrail(28, r9WakeCoreFb.mat);
/** Release: the library light-impact rays at the hand (a short muzzle burst). */
const r9RelRays = new Flipbook("light/light-impact", { mono: 1, tint: new THREE.Color("#c8ecff"), boost: 1.8, cap: 1.6 });
const r9RelRaysQ = quad(r9RelRays.mat);
/** Impact: a big shockwave ring on the floor, the library ice ribbon wrapped round the kit's polar ring (u = angle). */
const r9ShockRingFb = new Flipbook("ice/ice-ribbon-loop", { mono: 0.8, tint: new THREE.Color("#bfe8ff"), boost: 2.2, cap: 1.5, repeatU: true, ground: true });
(r9ShockRingFb.mat.uniforms.uURep as THREE.IUniform).value = 9; // r9 v9: the ring is ~2x wider, so twice the repeats keep the texel size
const r9ShockRing = new THREE.Mesh(createPolarRingGeometry(0.7, 1.0, 96, 4), r9ShockRingFb.mat);
r9ShockRing.frustumCulled = false;
fx.add(r9ShockRing);
const r9V4Meshes: THREE.Object3D[] = [r9Flare.mesh, r9Wake.mesh, r9WakeCore.mesh, r9RelRaysQ, r9ShockRing];
for (const m of r9V4Meshes) m.visible = false;
fx.add(r9Wake.mesh, r9WakeCore.mesh);

// ---------------------------------------------------------------- r9 v5 components (judges' faults on v4; library art + kit geometry)
/** Frost ribbons spiralling round the flight path (a corkscrew left in the air, each fading along its own strip). */
const r9SpiralFb = ribbonFb("ice/ice-ribbon-loop", { mono: 0.35, tint: new THREE.Color("#cdeeff"), boost: 2.2, cap: 1.5, repeatU: true }, false);
(r9SpiralFb.mat.uniforms.uURep as THREE.IUniform).value = 2.2;
const r9Spirals = [0, 1].map(() => createRibbonTrail(32, r9SpiralFb.mat));
/** The floor streak: the light column laid flat on the floor under the path (the lance's light dragged along the ground). */
const r9FloorFb = ribbonFb("ice/ice-sheath-loop", { mono: 0.7, tint: new THREE.Color("#8fd2ff"), boost: 1.6, cap: 0.9 }, true);
r9FloorFb.mat.polygonOffset = true;
r9FloorFb.mat.polygonOffsetFactor = -1;
const r9Floor = createRibbonTrail(32, r9FloorFb.mat);
/** Second, larger shock pulse and an uneven ring: inner radii jittered per angle (thick and thin arcs, no template circle). */
function r9JaggedRing(seed: number): THREE.BufferGeometry {
  const g = createPolarRingGeometry(0.62, 1.0, 96, 4);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const rng = createSeededRng(seed);
  const n = Array.from({ length: 13 }, () => rng());
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    const f = (a / (Math.PI * 2) + 1) % 1 * 12;
    const k = Math.floor(f);
    const w = n[k]! + (n[k + 1]! - n[k]!) * (f - k) * (f - k) * (3 - 2 * (f - k)); // smooth noise round the ring
    const v = (r - 0.62) / 0.38; // 0 inner .. 1 outer
    const inner = 0.7 + w * 0.22; // band width 0.08..0.3 of the radius
    const outer = 1.0 + (w - 0.5) * 0.06;
    const nr = inner + (outer - inner) * v;
    pos.setXYZ(i, Math.cos(a) * nr, 0, Math.sin(a) * nr);
  }
  pos.needsUpdate = true;
  return g;
}
r9ShockRing.geometry.dispose();
r9ShockRing.geometry = r9JaggedRing(5101);
const r9Shock2Fb = new Flipbook("ice/ice-ribbon-loop", { mono: 0.75, tint: new THREE.Color("#c4ecff"), boost: 2.0, cap: 1.3, repeatU: true, ground: true });
(r9Shock2Fb.mat.uniforms.uURep as THREE.IUniform).value = 12;
const r9Shock2 = new THREE.Mesh(r9JaggedRing(7717), r9Shock2Fb.mat);
r9Shock2.frustumCulled = false;
fx.add(r9Shock2);
/** Inner energy of the shockwave: the ice-ground-impact clip laid flat inside the ring (shards and light on the floor). */
const r9InnerFb = new Flipbook("ice/ice-ground-impact", { mono: 0.4, tint: new THREE.Color("#bfe6ff"), boost: 1.8, cap: 1.4, ground: true });
const r9Inner = groundQuad(r9InnerFb.mat, 0.06);
/** Crystal eruption spikes thrown up round the blast (library cluster stills, bottom-anchored), and the chips they break into. */
const r9EruptTex = [0, 1, 2, 3].map((k) => new SpriteBatch(V + `ice-ult/cluster-${k}.png`, 6, 0, false, new THREE.Color(1, 1, 1), 1.4, 1.2));
const r9Chips = [0, 1, 2].map((k) => new SpriteBatch(V + `ice-ult/shard-${k}.png`, 48, 1, false, new THREE.Color(0.9, 0.98, 1.1), 1.0));
const r9Erupt = (() => {
  const rng = createSeededRng(20261205);
  const out: { tex: number; slot: number; dx: number; dz: number; h: number; w: number; lean: number; delay: number; brk: number; ph: number }[] = [];
  const slots = [0, 0, 0, 0];
  const spots = [
    [-0.2, -1.1, 4.2], [0.9, -1.4, 3.6], [-1.2, -1.3, 3.0], [1.8, -0.9, 2.8], [-2.0, -0.6, 2.2], [2.6, -0.2, 2.0],
    [0.3, -2.2, 3.2], [-0.9, -2.3, 2.4], [1.6, -2.0, 2.3], [-2.4, 0.5, 1.3], [2.9, 0.7, 1.2], [-0.4, 1.3, 0.9],
  ];
  for (const [x, z, h] of spots) {
    const tex = Math.floor(rng() * 4) % 4;
    if (slots[tex]! >= 6) continue;
    const slot = slots[tex]!;
    slots[tex] = slot + 1;
    const dist = Math.hypot(x!, z!);
    out.push({
      tex,
      slot,
      dx: x! + (rng() - 0.5) * 0.4,
      dz: z! + (rng() - 0.5) * 0.3,
      h: h! * (0.85 + rng() * 0.3),
      w: h! * (0.42 + rng() * 0.3),
      lean: Math.sign(x! || 0.3) * (0.1 + rng() * 0.35), // tops thrown away from the contact
      delay: dist * 0.028 + rng() * 0.03,
      brk: 0.5 + rng() * 0.22,
      ph: rng() * 10,
    });
  }
  return out;
})();
const r9V5Meshes: THREE.Object3D[] = [...r9Spirals.map((s) => s.mesh), r9Floor.mesh, r9Shock2, r9Inner, ...r9EruptTex.map((b) => b.mesh), ...r9Chips.map((b) => b.mesh)];
for (const m of r9V5Meshes) m.visible = false;
fx.add(...r9Spirals.map((s) => s.mesh), r9Floor.mesh);
/** Arc of the r9 flight (v5: lower, so the lance and the light it lays on the floor read as one). */
const R9_ARC = 0.18;

// ---------------------------------------------------------------- r9 v6 components (owner 28/11: "v5 is the right direction")
// Fixes only: no ghost streak under the lance, a hard crystal spearhead, an impact peak with shape. Library art only.
/** The spearhead: the library's faceted shard still, alpha-blended over the glow so its facets read (tip at v ≈ 0.97). */
const r9TipMat = stillMat(V + "ice-ult/shard-0.png", false, new THREE.Color(1.0, 1.12, 1.3));
r9TipMat.depthTest = false;
const r9Tip = quad(r9TipMat);
r9Tip.matrixAutoUpdate = false;
r9Tip.renderOrder = 6;
/** Soft cold light pool on the floor directly under the lance head (radial falloff, broken up by the dust still's alpha);
 * it travels with the head and replaces the v5 floor streak and lance-shaped floor light (read as a second bolt). */
const r9PoolMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  uniforms: { uMask: { value: r9DustTex }, uI: { value: 0 }, uCol: { value: new THREE.Color(0.34, 0.62, 1.0) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uMask; uniform float uI; uniform vec3 uCol;
    varying vec2 vUv;
    void main() {
      if (uI <= 0.001) discard;
      vec2 d = (vUv - 0.5) * 2.0;
      float r = dot(d, d);
      float fall = exp(-r * 3.2) * (1.0 - smoothstep(0.7, 1.0, r));
      float m = 0.6 + 0.4 * texture2D(uMask, vUv * 0.9 + 0.05).a;
      gl_FragColor = vec4(min(uCol * fall * m * uI, vec3(0.45)), 1.0);
    }
  `,
});
const r9Pool = groundQuad(r9PoolMat, 0.045);
/** Impact spray: dense library shards (alpha-blended, HDR-lifted) drawn over the blast core, so the peak frame shows radial
 * crystal shapes inside the flash, then flying out with motion stretch. */
const r9Spray = [0, 1, 2].map((k) => new SpriteBatch(V + `ice-ult/shard-${k}.png`, 16, 1, false, new THREE.Color(0.82, 0.96, 1.15), 1.6, 1.15));
for (const b of r9Spray) b.mesh.renderOrder = 6;
/** Vertical eruption spires: the single sharp shard still standing on the floor round the blast (bottom pivot). */
const r9Spires = new SpriteBatch(V + "ice-ult/shard-0.png", 12, 0, false, new THREE.Color(0.95, 1.0, 1.12), 1.4, 1.25);
const r9SpireLayout = (() => {
  const rng = createSeededRng(20261206);
  return Array.from({ length: 12 }, (_, k) => {
    const ang = (k / 12) * Math.PI * 2 + (rng() - 0.5) * 0.5;
    const rr = 0.9 + rng() * 1.6;
    return {
      dx: Math.cos(ang) * rr,
      dz: Math.sin(ang) * rr * 0.8,
      h: 2.0 + rng() * 2.4 - rr * 0.3,
      lean: Math.cos(ang) * (0.15 + rng() * 0.3),
      delay: k % 2 === 0 ? rng() * 0.03 : 0.03 + rng() * 0.06, // two staggered waves
      brk: 0.42 + rng() * 0.25,
      ph: rng() * 10,
    };
  });
})();
// r9 v6 shock ring (owner: "clean, thick and layered, not wobbly or doubled"): clean circles, both layers on one front:
// a thick frost band and a thin bright rim riding its outer edge (the v5 jagged geometry and the delayed pulse go).
/** A clean ring whose radial v runs only over the ribbon clip's filled band (v 0.3–0.72), so the band fills the ring's
 * width as one thick body instead of drawing two thin edge lines inside it. */
function r9CleanRing(inner: number): THREE.BufferGeometry {
  const g = createPolarRingGeometry(inner, 1.0, 160, 4);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 0.3 + uv.getY(i) * 0.42);
  uv.needsUpdate = true;
  return g;
}
r9ShockRing.geometry.dispose();
r9ShockRing.geometry = r9CleanRing(0.7); // r9 v8: a thicker band (r9 v9: 0.7 of an 8.5 m ring is a 2.5 m band)
r9Shock2.geometry.dispose();
r9Shock2.geometry = r9CleanRing(0.86); // r9 v9: the outer frost wave is a band too
r9Flare.mesh.renderOrder = 7; // the hot core line, tip star and blast cross draw over the spearhead and spray
const r9V6Meshes: THREE.Object3D[] = [r9Tip, r9Pool, ...r9Spray.map((b) => b.mesh), r9Spires.mesh];
for (const m of r9V6Meshes) m.visible = false;

// ---------------------------------------------------------------- r9 v7 components (both judges' notes on v6; library art only)
/** The spearhead with thickness (judges: "a flat lavender card blown to white"): the same library shard still, but its own
 * alpha gives a rim highlight on the silhouette, its axis a cyan-white inner glow, a refraction sheen sweeps across the
 * facets, and only the last fifth (the tip) runs hot above the bloom threshold. The facets keep their dark/bright range. */
const r9CrystalMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  depthTest: false,
  side: THREE.DoubleSide,
  uniforms: { uTex: { value: loadTex(V + "ice-ult/shard-0.png") }, uI: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uTime: { value: 0 }, uHot: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex; uniform float uI; uniform vec3 uTint; uniform float uTime; uniform float uHot;
    varying vec2 vUv;
    void main() {
      if (uI <= 0.001) discard;
      vec4 t = texture2D(uTex, vUv);
      if (t.a <= 0.01) discard;
      // rim: how fast the alpha falls off around this texel (silhouette edge), 3 texels out
      float o = 3.0 / 512.0;
      float aMin = min(min(texture2D(uTex, vUv + vec2(o, 0.0)).a, texture2D(uTex, vUv - vec2(o, 0.0)).a),
                       min(texture2D(uTex, vUv + vec2(0.0, o)).a, texture2D(uTex, vUv - vec2(0.0, o)).a));
      float rim = clamp((t.a - aMin) * 3.0, 0.0, 1.0);
      // the crystal's axis runs from (0.47, 0.04) to (0.61, 0.96); distance to it, in half-widths
      float ax = abs(vUv.x - mix(0.47, 0.61, vUv.y)) / 0.12;
      float inner = (1.0 - smoothstep(0.0, 0.85, ax)) * smoothstep(0.05, 0.6, vUv.y);
      float lum = dot(t.rgb, vec3(0.3, 0.5, 0.2));
      // cold facets: the still's luminance carried into cyan-blue (no lavender cast), dark facets kept dark
      vec3 col = mix(vec3(0.16, 0.34, 0.62), vec3(0.72, 0.92, 1.05), smoothstep(0.15, 0.85, lum)) * (0.55 + 0.6 * lum);
      col += vec3(0.42, 0.8, 1.0) * inner * 0.55; // cyan-white glow inside the body
      // refraction sheen: a diagonal light band sweeping tail to tip
      float sweep = fract(uTime * 1.7) * 1.6 - 0.3;
      float sheen = exp(-pow((vUv.y - sweep + (vUv.x - 0.54) * 1.4) * 7.0, 2.0));
      col += vec3(0.75, 0.92, 1.0) * sheen * (0.25 + 0.55 * lum);
      col += vec3(0.85, 0.97, 1.0) * rim * 0.75; // rim highlight on the facets' outer edge
      float tip = smoothstep(0.78, 0.97, vUv.y);
      col = min(col * uTint, vec3(0.98)) + vec3(0.9, 0.98, 1.0) * tip * (0.6 + inner) * uHot; // hot only at the tip
      gl_FragColor = vec4(col, t.a * clamp(uI, 0.0, 1.0));
    }
  `,
});
r9Tip.material = r9CrystalMat;
/** One radial frost-crack decal under the foe (library: d2-cracks-radial, the approved metal crack recoloured to ice) and
 * its soft glow; replaces the streaky rime stamps. It opens from the contact, holds, then dissolves through noise. */
const r9CracksMat = d2CrackMat("d2-cracks-radial.png", 0.72);
const r9Cracks = groundQuad(r9CracksMat, 0.05);
const r9CrackGlowMat = d2CrackMat("d2-cracks-radial-glow.png", 0.42);
r9CrackGlowMat.polygonOffsetFactor = -1;
const r9CrackGlow = groundQuad(r9CrackGlowMat, 0.045);
const r9V7Meshes: THREE.Object3D[] = [r9Cracks, r9CrackGlow];
for (const m of r9V7Meshes) m.visible = false;
/** Screen-aligned ground point: where the camera ray through `p` meets the floor (the floor spot that sits right behind
 * `p` on screen), so a contact glow there never reads as a second orb below the lance. */
const r9RayD = new THREE.Vector3();
function r9ScreenGround(p: THREE.Vector3, y: number, out: THREE.Vector3): THREE.Vector3 {
  const c = view.camera.position;
  r9RayD.subVectors(p, c);
  const k = r9RayD.y < -1e-4 ? (y - c.y) / r9RayD.y : 1;
  return out.copy(c).addScaledVector(r9RayD, k);
}
const r9Gp = new THREE.Vector3();

// ---------------------------------------------------------------- r9 v8 components (owner 28/11 on v7)
// "đạn băng bay ra cũng đẹp r, nhưng xung quanh thiếu đi vfx quá, đường bay cũng ngắn, thiếu đi sự hào nhoáng": the lance
// stays; the flight gets a rich dress (frost ribbons spiralling round it, orbiting crystals, a sparkle cloud, a light halo
// on the head, rolling mist, a frost trail on the floor). Every shape is library art; code places, times and tints it.
/** Thick frost-energy ribbons spiralling round the lance (the library ice ribbon on the kit's ribbon trail). */
const r9CoilFb = ribbonFb("ice/ice-ribbon-loop", { mono: 0.55, tint: new THREE.Color("#bfe8ff"), boost: 2.8, cap: 1.3, repeatU: true }, false);
(r9CoilFb.mat.uniforms.uURep as THREE.IUniform).value = 1.8;
// the ribbon clip's filled band (v 0.3–0.72) spans the strip's whole width: one thick energy band, never two thin edge lines
r9CoilFb.mat.fragmentShader = r9CoilFb.mat.fragmentShader.replace("uUOff), vUv.y);", "uUOff), 0.3 + vUv.y * 0.42);");
const r9Coils = [0, 1, 2].map(() => createRibbonTrail(30, r9CoilFb.mat));
fx.add(...r9Coils.map((c) => c.mesh));
/** The glowing frost trail laid on the floor under the path: the library ice ribbon run flat along the ground, revealed
 * as the lance passes and fading over ~0.9 s behind it (u 0 at the head). */
const r9FrostTrailFb = ribbonFb("ice/ice-ribbon-loop", { mono: 0.8, tint: new THREE.Color("#86ccff"), boost: 1.3, cap: 0.5, repeatU: true }, false);
r9FrostTrailFb.mat.fragmentShader = r9FrostTrailFb.mat.fragmentShader.replace("uUOff), vUv.y);", "uUOff), 0.3 + vUv.y * 0.42);");
(r9FrostTrailFb.mat.uniforms.uURep as THREE.IUniform).value = 2.4;
r9FrostTrailFb.mat.polygonOffset = true;
r9FrostTrailFb.mat.polygonOffsetFactor = -1;
const r9FrostTrail = createRibbonTrail(40, r9FrostTrailFb.mat);
fx.add(r9FrostTrail.mesh);
/** A sparkle cloud along the path: the library ice-sparkle loop (twinkling stars and glitter), tinted cold. */
const R9_SPARK_N = 10;
const r9SparkFbs = Array.from({ length: R9_SPARK_N }, () => new Flipbook("ice/ice-sparkle", { mono: 0.85, tint: new THREE.Color("#d2f2ff"), boost: 2.2, cap: 1.3 }));
const r9SparkQs = r9SparkFbs.map((f) => quad(f.mat));
/** Soft light rays round the lance head: a held frame of the library light-impact rays, cold, slowly turning. */
const r9HaloRays = new Flipbook("light/light-impact", { mono: 1, tint: new THREE.Color("#bfe8ff"), boost: 1.4, cap: 1.05 });
const r9HaloRaysQ = quad(r9HaloRays.mat);
r9HaloRaysQ.renderOrder = 4;
/** Soft round glow (radial falloff broken by the dust still's alpha, as the floor pool): the head halo and the blast bloom. */
function r9SoftGlowMat(col: THREE.Color, capV: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uMask: { value: r9DustTex }, uI: { value: 0 }, uCol: { value: col }, uCap: { value: capV } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMask; uniform float uI; uniform vec3 uCol; uniform float uCap;
      varying vec2 vUv;
      void main() {
        if (uI <= 0.001) discard;
        vec2 d = (vUv - 0.5) * 2.0;
        float r = dot(d, d);
        float fall = exp(-r * 4.0) * (1.0 - smoothstep(0.75, 1.0, r));
        float m = 0.75 + 0.25 * texture2D(uMask, vUv * 0.8 + 0.1).a;
        gl_FragColor = vec4(min(uCol * fall * m * uI, vec3(uCap)), 1.0);
      }
    `,
  });
}
const r9HeadGlowMat = r9SoftGlowMat(new THREE.Color(0.45, 0.8, 1.2), 0.85);
const r9HeadGlow = quad(r9HeadGlowMat);
r9HeadGlow.renderOrder = 3;
const r9BloomMat = r9SoftGlowMat(new THREE.Color(0.55, 0.85, 1.25), 1.1);
const r9Bloom = quad(r9BloomMat);
r9Bloom.renderOrder = 4;
/** Small ice crystals orbiting and trailing the shaft, and the release's forward shard fan (library shard stills). */
const r9Orbit = [0, 1, 2].map((k) => new SpriteBatch(V + `ice-ult/shard-${k}.png`, 14, 1, false, new THREE.Color(0.88, 0.98, 1.14), 1.5, 1.2));
for (const b of r9Orbit) b.mesh.renderOrder = 5;
/** Star twinkles along the path, the chunk tumble streaks and the impact spike glints (the library glint star, HDR). */
const r9Twinkle = new SpriteBatch(V + "ice-ult/glint.png", 120, 1, true, new THREE.Color(1.1, 1.5, 2.0), 2.0, 2.0);
r9Twinkle.mesh.renderOrder = 7;
/** Cold mist: the frost sheath round the shaft and the mist rolling off in the wake (the library dust still). */
const r9Mist = new SpriteBatch(V + "ice-ult/dust.png", 70, 1, false, new THREE.Color(0.86, 0.95, 1.1));
/** Impact: frost spikes radiating out of the contact in every direction (the single sharp shard still, tip outward). */
const r9Rad = [0, 1].map((k) => new SpriteBatch(V + `ice-ult/shard-${k}.png`, 14, 1, false, new THREE.Color(0.9, 1.0, 1.16), 1.6, 1.25));
for (const b of r9Rad) b.mesh.renderOrder = 6;
/** Shock ring leading edge: a thin, bright band of the same ribbon on the ring's outer edge for the first ~0.12 s. */
const r9EdgeFb = new Flipbook("ice/ice-ribbon-loop", { mono: 0.9, tint: new THREE.Color("#e2f6ff"), boost: 3.2, cap: 1.8, repeatU: true, ground: true });
(r9EdgeFb.mat.uniforms.uURep as THREE.IUniform).value = 11;
const r9Edge = new THREE.Mesh(r9CleanRing(0.93), r9EdgeFb.mat);
r9Edge.frustumCulled = false;
fx.add(r9Edge);
/** Aftermath frost veins: the library's wide tapered crack (metal-ult impact-crack-b) and its glow, carried into pale cyan
 * by luminance, opening from the contact and thawing away through noise (replaces the thin lightning-like crack). */
function r9VeinMat(path: string, col: THREE.Color, capV: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    uniforms: { uTex: { value: loadTex(path) }, uNoise: { value: noise }, uI: { value: 0 }, uR: { value: 0 }, uD: { value: 0 }, uCap: { value: capV }, uCol: { value: col } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform sampler2D uNoise; uniform float uI; uniform float uR; uniform float uD; uniform float uCap; uniform vec3 uCol;
      varying vec2 vUv;
      void main() {
        if (uI <= 0.001) discard;
        float r = length(vUv - 0.5) * 2.0;
        float n = texture2D(uNoise, vUv * 1.7).r;
        float reveal = 1.0 - smoothstep(uR - 0.14, uR, r + n * 0.08);
        float front = uR < 1.2 ? exp(-pow((uR - r) * 8.0, 2.0)) * 0.6 : 0.0;
        float keep = smoothstep(uD - 0.2, uD + 0.05, n * 0.6 + (1.0 - r) * 0.4);
        // widen the veins: the brightest of five taps round the texel (a small dilation), so they read as frost, not lightning
        float l = 0.0;
        for (int i = 0; i < 5; i++) {
          float fi = float(i);
          vec2 o = i == 0 ? vec2(0.0) : vec2(cos(fi * 1.5708), sin(fi * 1.5708)) * 0.0042;
          vec4 t = texture2D(uTex, vUv + o);
          l = max(l, max(t.r, max(t.g, t.b)) * t.a * (i == 0 ? 1.0 : 0.85));
        }
        vec3 c = uCol * pow(l, 0.8);
        gl_FragColor = vec4(min(c * uI * reveal * keep * (1.0 + front), vec3(uCap)), 1.0);
      }
    `,
  });
}
const r9VeinsMat = r9VeinMat(V + "metal-ult/impact-crack-b.png", new THREE.Color(0.5, 0.8, 0.98), 0.55);
const r9Veins = groundQuad(r9VeinsMat, 0.052);
const r9VeinGlowMat = r9VeinMat(V + "metal-ult/impact-crack-b-glow.png", new THREE.Color(0.3, 0.6, 1.0), 0.38);
r9VeinGlowMat.polygonOffsetFactor = -1;
const r9VeinGlow = groundQuad(r9VeinGlowMat, 0.047);
for (const b of [...r9Spray, ...r9Debris, ...r9Shed, ...r9Chips, r9Glints, r9Flare, ...r9Orbit, r9Twinkle, ...r9Rad]) b.scaleFirst();
const r9V8Meshes: THREE.Object3D[] = [
  ...r9Coils.map((c) => c.mesh), r9FrostTrail.mesh, ...r9SparkQs, r9HaloRaysQ, r9HeadGlow, r9Bloom, ...r9Orbit.map((b) => b.mesh),
  r9Twinkle.mesh, r9Mist.mesh, ...r9Rad.map((b) => b.mesh), r9Edge, r9Veins, r9VeinGlow,
];
for (const m of r9V8Meshes) m.visible = false;

// Round 7 freeze crust: real crystal geometry clustered on the foe (hex prisms with a point), shaded as ice: pale
// body, the library's cracked-surface texture in world space, a cold Fresnel rim; opaque enough to read as solid.
function crystalGeometry(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.2, 0.25, 0.7, 6, 1, true);
  body.translate(0, 0.25, 0);
  const tip = new THREE.ConeGeometry(0.2, 0.4, 6, 1, true);
  tip.translate(0, 0.8, 0);
  const g = mergeGeometries([body.toNonIndexed(), tip.toNonIndexed()]) ?? body;
  g.computeVertexNormals();
  return g;
}
const crustMat = new THREE.ShaderMaterial({
  transparent: true,
  uniforms: { uCrack: { value: crackedTex }, uOpacity: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec3 vW; varying vec3 vN;
    void main() {
      mat4 m = modelMatrix * instanceMatrix;
      vec4 w = m * vec4(position, 1.0);
      vW = w.xyz; vN = normalize(mat3(m) * normal + vec3(1e-5));
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D uCrack; uniform float uOpacity;
    varying vec3 vW; varying vec3 vN;
    void main() {
      if (uOpacity <= 0.001) discard;
      vec3 N = normalize(vN + vec3(1e-5));
      vec3 V = normalize(cameraPosition - vW + vec3(1e-5));
      float fr = pow(max(0.0001, 1.0 - abs(dot(N, V))), 2.2);
      vec3 tex = texture2D(uCrack, vW.xy * 0.8 + vW.zy * 0.5).rgb;
      float ndl = clamp(dot(N, normalize(vec3(0.5, 0.8, 0.3))), 0.0, 1.0);
      vec3 col = mix(vec3(0.42, 0.62, 0.82), vec3(0.85, 0.95, 1.0), ndl * 0.6 + 0.2) * (0.6 + tex * 0.6);
      col += vec3(0.7, 0.9, 1.15) * fr * 0.9;
      gl_FragColor = vec4(min(col, vec3(1.2)), uOpacity * (0.78 + fr * 0.2));
    }
  `,
});
const CRUST_N = 16;
const crustMesh = new THREE.InstancedMesh(crystalGeometry(), crustMat, CRUST_N);
crustMesh.frustumCulled = false;
crustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
view.layers.actors.add(crustMesh);
// Round 8 thaw chunks: chunky low-poly ice (an irregular octahedron, 8 faces) with the same ice shader.
const chunkGeo = new THREE.OctahedronGeometry(0.5, 0);
{
  const pa = chunkGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i += 1) pa.setXYZ(i, pa.getX(i) * 0.75, pa.getY(i) * 1.25, pa.getZ(i) * 0.6);
  chunkGeo.computeVertexNormals();
}
const chunkMat = crustMat.clone();
chunkMat.uniforms.uCrack = { value: crackedTex };
chunkMat.uniforms.uOpacity = { value: 0 };
const CHUNK_N = 18;
const chunkMesh = new THREE.InstancedMesh(chunkGeo, chunkMat, CHUNK_N);
chunkMesh.frustumCulled = false;
chunkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
view.layers.actors.add(chunkMesh);
const crustQ = new THREE.Quaternion();
const crustS = new THREE.Vector3();
const crustP = new THREE.Vector3();
const crustUp = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- seeded layouts
interface Cluster {
  tex: number;
  slot: number;
  x: number;
  z: number;
  h: number;
  w: number;
  flip: number;
  at: number;
  fadeAt: number;
  ring: boolean;
  /** r9 keeps only every third wake step (no side ones), so the wake reads as separate pops, not a line. */
  k9?: boolean;
}
const clusters: Cluster[] = [];
const slotCount = [0, 0, 0, 0];
function addCluster(tex: number, c: Omit<Cluster, "tex" | "slot">): void {
  const slot = slotCount[tex]!;
  if (slot >= clusterTex[tex]!.count) return;
  slotCount[tex] = slot + 1;
  clusters.push({ tex, slot, ...c });
}
const STEPS = 11;
for (let i = 0; i < STEPS; i += 1) {
  const u = i / (STEPS - 1);
  const x = LANE_START + u * (LANE_END - LANE_START);
  const fPath = clamp01((x - (HERO.x + 0.5)) / (TARGET.x - HERO.x - 0.5));
  const at = T.release + (T.impact - T.release) * Math.pow(fPath, 1 / 1.6) + 0.07; // a beat after the lance passes
  const h = 0.5 + 0.5 * u + rng() * 0.2;
  addCluster(1 + (i % 3), { x, z: (rng() - 0.5) * 0.35, h, w: h * 1.25, flip: rng() < 0.5 ? -1 : 1, at, fadeAt: at + 0.4, ring: false, k9: i % 3 === 1 }); // round 8: gone ~1.2 s after the lance passes
  if (i % 2 === 0) addCluster(1 + ((i + 1) % 3), { x: x + 0.25, z: (rng() < 0.5 ? -1 : 1) * (0.55 + rng() * 0.2), h: h * 0.6, w: h * 0.8, flip: rng() < 0.5 ? -1 : 1, at: at + 0.03, fadeAt: at + 0.45, ring: false });
}
for (let k = 0; k < 7; k += 1) {
  const a = (k / 7) * Math.PI * 2 + 0.3;
  const r = 2.0 + (k % 2) * 0.35;
  // Back half taller (reads as a crown behind the foe); front half lower so the foe stays visible.
  const back = Math.sin(a) < 0;
  addCluster(0, { x: TARGET.x + Math.cos(a) * r, z: TARGET.z + Math.sin(a) * r * 0.8, h: back ? 3.0 + rng() * 0.6 : 1.5 + rng() * 0.3, w: back ? 1.7 : 1.1, flip: Math.cos(a) < 0 ? -1 : 1, at: T.impact + STICK - 0.02 + k * 0.015, fadeAt: T.coolStart + 0.6 + k * 0.04, ring: true });
}
const suction = Array.from({ length: 36 }, () => ({ az: rng() * Math.PI * 2, el: (rng() - 0.3) * 1.5, r: 1.2 + rng() * 1.2, start: 0.1 + rng() * 0.85, life: 0.3 + rng() * 0.15, s: 0.12 + rng() * 0.14 }));
const risers = Array.from({ length: 28 }, () => ({ a: rng() * Math.PI * 2, r: 0.4 + rng() * 0.6, start: rng() * 1.0, life: 0.6 + rng() * 0.4, h: 1.4 + rng() * 1.4, s: 0.1 + rng() * 0.12 }));
const motes = Array.from({ length: 56 }, () => {
  const onLane = rng() < 0.55;
  const a = rng() * Math.PI * 2;
  const r = rng() * 2.6;
  return { x: onLane ? LANE_START + rng() * (LANE_END - LANE_START) : TARGET.x + Math.cos(a) * r, z: onLane ? (rng() - 0.5) * 1.6 : TARGET.z + Math.sin(a) * r * 0.8, start: T.impact + 0.1 + rng() * 1.3, life: 1.4 + rng() * 1.2, rise: 0.6 + rng() * 1.6, s: 0.1 + rng() * 0.16, ph: rng() * 10 };
});
const debris = Array.from({ length: 30 }, (_, k) => {
  const a = rng() * Math.PI * 2;
  const sp = 3.5 + rng() * 5;
  return { tex: k % 3, slot: Math.floor(k / 3), vx: Math.cos(a) * sp, vz: Math.sin(a) * sp * 0.8, vy: 2 + rng() * 6, s: 0.5 + rng() * 0.6, spin: (rng() - 0.5) * 16, delay: rng() * 0.07 };
});
const crust = Array.from({ length: 18 }, (_, k) => {
  const a = (k / 18) * Math.PI * 2 + rng() * 0.3;
  return { tex: k % 3, slot: 10 + Math.floor(k / 3), a, y: 0.3 + rng() * 1.8, r: 0.55 + rng() * 0.25, s: 0.55 + rng() * 0.4, at: T.impact + 0.02 + rng() * 0.1 };
});
const crustGeo = Array.from({ length: CRUST_N }, (_, k) => {
  const a = (k / CRUST_N) * Math.PI * 2 + rng() * 0.4;
  const y = 0.25 + rng() * 1.7;
  const out = new THREE.Vector3(Math.cos(a), 0.35 + rng() * 0.6, Math.sin(a)).normalize();
  return { a, y, r: 0.45 + rng() * 0.2 - (y > 1.6 ? 0.12 : 0), out, s: 0.45 + rng() * 0.45, at: rng() * 0.12 };
});
const chunks = Array.from({ length: CHUNK_N }, (_, k) => {
  const a = (k / CHUNK_N) * Math.PI * 2 + rng() * 0.3;
  return { a, y: 0.4 + rng() * 1.6, sp: 2.2 + rng() * 3, vy: 1.5 + rng() * 3.5, s: 0.22 + rng() * 0.3, spin: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(), rate: 6 + rng() * 10 };
});
const mists = Array.from({ length: 14 }, (_, k) => ({ a: (k / 14) * Math.PI * 2 + rng() * 0.4, d: 1.6 + rng() * 1.6, delay: rng() * 0.1, s: 1.6 + rng() * 1.4, rot: rng() * 6 }));
/** r9 v3 aftermath crystals (judges: "the same sprite repeated, upright, evenly sized"): three uneven clusters of the four
 * library cluster stills, varied scale and width, each leaning away from the contact, growing in staggered order (slots 8+). */
const r9Spikes = (() => {
  const groups = [
    { x: 0.5, z: -1.7, n: 5, h: [1.6, 3.1] }, // behind the foe: the tall crown
    { x: -1.7, z: 0.7, n: 3, h: [0.6, 1.3] }, // front-left, low (the foe stays clear)
    { x: 2.7, z: -1.0, n: 3, h: [0.9, 1.9] }, // back-right, beyond the landing spot
  ];
  const out: { tex: number; slot: number; x: number; z: number; h: number; w: number; flip: number; lean: number; delay: number; crack: number; ph: number }[] = [];
  const slots = [8, 8, 8, 8];
  for (const g of groups) {
    for (let k = 0; k < g.n; k += 1) {
      const tex = Math.floor(r9Rng() * 4) % 4;
      const slot = slots[tex]!;
      if (slot >= 14) continue;
      slots[tex] = slot + 1;
      const x = TARGET.x + g.x + (r9Rng() - 0.5) * 1.1;
      const z = TARGET.z + g.z + (r9Rng() - 0.5) * 0.7;
      const h = g.h[0]! + Math.pow(r9Rng(), 1.5) * (g.h[1]! - g.h[0]!);
      const dx = x - (TARGET.x - 0.4);
      const dist = Math.hypot(dx, z - TARGET.z);
      out.push({
        tex,
        slot,
        x,
        z,
        h,
        w: h * (0.5 + r9Rng() * 0.45),
        flip: r9Rng() < 0.5 ? -1 : 1,
        lean: -Math.sign(dx || 1) * (0.12 + r9Rng() * 0.38), // the top leans away from the contact
        delay: 0.02 + dist * 0.045 + r9Rng() * 0.07,
        crack: r9Rng() * 0.3,
        ph: r9Rng() * 10,
      });
    }
  }
  return out;
})();

// ---------------------------------------------------------------- actors
let hero: Walker | null = null;
/** The hero hangs under this pivot at the feet: procedural lean and step-in layered on the clip (round 3). */
const heroPivot = new THREE.Group();
heroPivot.position.copy(HERO);
view.layers.actors.add(heroPivot);
let upperArm: THREE.Object3D | null = null;
let handBone: THREE.Object3D | null = null;
let castClip = "";
let heroBones: THREE.Object3D[] = [];
let heroSword: THREE.Object3D | null = null;
let dummy: THREE.Object3D | null = null;
let dummyScale = 1;
let dummyBaseY = 0;
const dummyMats: { m: THREE.MeshStandardMaterial; color: THREE.Color }[] = [];
/**
 * Round 4 ice crust on the foe's own material: the library's cracked-surface texture projected in world space over
 * the foe's albedo (its texture stays visible underneath), crack lines and a Fresnel rim glowing cold. One shared
 * uniform set drives every cloned material.
 */
// demo2d v3: uIceTex scales the grey crack overlay (low = the foe's own colours stay), uIceRim adds a cold Fresnel rim alone.
const iceU = { uFrozen: { value: 0 }, uCrack: { value: crackedTex }, uIceTex: { value: 1 }, uIceRim: { value: 0 } };
function addIceCrust(m: THREE.MeshStandardMaterial, u: typeof iceU = iceU): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFrozen = u.uFrozen;
    sh.uniforms.uCrack = u.uCrack;
    sh.uniforms.uIceTex = u.uIceTex;
    sh.uniforms.uIceRim = u.uIceRim;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vIceW;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvIceW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vIceW; uniform float uFrozen; uniform sampler2D uCrack; uniform float uIceTex; uniform float uIceRim;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        vec3 iceTex = texture2D(uCrack, vIceW.xy * 0.9 + vIceW.zy * 0.45).rgb;
        float iceLum = dot(iceTex, vec3(0.3, 0.5, 0.2));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.7, 0.88) + iceTex * 0.5 * uIceTex, uFrozen * 0.85);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float iceFr = pow(max(0.0001, 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)))), 2.5);
        totalEmissiveRadiance += vec3(0.35, 0.75, 1.3) * (iceFr * 1.1 + smoothstep(0.6, 0.78, iceLum) * 0.45) * uFrozen + vec3(0.3, 0.72, 1.3) * iceFr * uIceRim;`,
      );
  };
  m.customProgramCacheKey = () => "ice-crust";
  m.needsUpdate = true;
}

// ---------------------------------------------------------------- r9 v9 AoE crowd (owner 28/11 on v8)
/** Ground contact centre of the blast (the lance meets the foe's front 0.95 m short of its chest; the flight runs along x). */
const r9AoeCx = (): number => TARGET.x - R9_CONTACT_BACK;
/** The shock ring's radius (m) `a` s after the contact: one fast sweep out to the full damage radius. */
function r9RingR(a: number): number {
  return 0.9 + easeOutExpo(clamp01(a / 0.5)) * (R9_AOE_R - 0.9);
}
/** Extra foes round the blast (offsets from the contact; ring metric z / 0.92): five inside the damage radius, two just
 * outside it that stay untouched, so the ring reads as the damage area. */
const R9_CROWD_AT: readonly [number, number][] = [
  [-2.3, -3.4], [2.5, -4.6], [3.8, 2.3], [6.6, -1.6], [-0.9, 5.1],
  [-3.0, -8.4], [10.3, -3.6],
];
const r9Crowd = R9_CROWD_AT.map(([dx, dz], k) => {
  const d = Math.hypot(dx, dz / 0.92);
  let hitAt = 0;
  while (hitAt < 0.6 && r9RingR(hitAt) < d) hitAt += 0.004;
  const burst = new Flipbook("ice/ice-impact", { mono: 0.75, tint: new THREE.Color("#b4dcff"), boost: 1.4, cap: 0.9 });
  burst.mat.depthTest = false;
  const burstQ = quad(burst.mat);
  burstQ.renderOrder = 5;
  burstQ.visible = false;
  return {
    dx,
    dz,
    d,
    inside: d <= R9_AOE_R,
    hitAt,
    ph: k * 1.37,
    pivot: new THREE.Group(),
    model: null as THREE.Object3D | null,
    mats: [] as THREE.MeshStandardMaterial[],
    u: { uFrozen: { value: 0 }, uCrack: { value: crackedTex }, uIceTex: { value: 0.35 }, uIceRim: { value: 0 } },
    burst,
    burstQ,
  };
});
/** Their ice crust: the same crystal geometry and ice shader as the main foe's, six crystals on each hit foe's edges. */
const R9_CROWD_CRUST = 6;
const r9CrowdCrustMat = crustMat.clone();
const r9CrowdCrust = new THREE.InstancedMesh(crystalGeometry(), r9CrowdCrustMat, R9_CROWD_AT.length * R9_CROWD_CRUST);
r9CrowdCrust.frustumCulled = false;
r9CrowdCrust.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
view.layers.actors.add(r9CrowdCrust);
/** r9 v9: the frost disc covering the whole damage area (the painted rime: library cracked-frost texture in the dust
 * still's soft alpha), swept out under the ring and thawing away slowly; two offset patches break its round edge. */
const R9_AOE_RIME = [
  { dx: 0, dz: 0, s: 2.45, rot: 0.4, d: 0.0 },
  { dx: 1.6, dz: -1.2, s: 1.6, rot: 2.1, d: 0.05 },
  { dx: -1.4, dz: 1.3, s: 1.4, rot: 3.6, d: 0.08 },
].map((r, k) => {
  const mat = r9RimeMat();
  const mesh = groundQuad(mat, 0.026 + k * 0.001);
  mesh.visible = false;
  return { ...r, mat, mesh };
});

function bonesOf(root: THREE.Object3D): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  root.traverse((n) => {
    if ((n as THREE.Bone).isBone) out.push(n);
  });
  return out;
}

async function loadActors(): Promise<void> {
  try {
    const w = await loadHeroA3(1.95);
    w.root.position.set(0, w.root.position.y, 0);
    w.root.rotation.y = Math.PI / 2; // +z front → faces the target (+x)
    w.root.scale.multiplyScalar(1.3); // showcase readability (owner: bigger hero in frame)
    heroPivot.add(w.root);
    hero = w;
    const names: string[] = [];
    w.root.traverse((n) => {
      if ((n as THREE.Bone).isBone) names.push(n.name);
    });
    const pick = names.find((n) => /hand_r|hand.?r|righthand/i.test(n)) ?? names.find((n) => /hand/i.test(n));
    handBone = pick === undefined ? null : w.root.getObjectByName(pick) ?? null;
    const armName = names.find((n) => /upperarm_r|upper_arm_r|arm_r$|upperarm\.r|rightarm$/i.test(n));
    upperArm = armName === undefined ? null : w.root.getObjectByName(armName) ?? null;
    console.info("aaa-vfx: arm", armName, "hand", pick);
    castClip = [params.get("clip") ?? "A3_P8", "A3_K2"].find((c) => w.clipNames.includes(c)) ?? "";
    heroBones = bonesOf(w.root);
    heroSword = w.root.getObjectByName("a3-sword-grip") ?? w.root.getObjectByName("sword_float") ?? null;
  } catch (error) {
    console.warn("aaa-vfx: hero failed", error);
  }
  try {
    const gltf = await loadBeastGltf(BEAST_MODEL_BASE + "troll.glb");
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const s = 2.5 / Math.max(0.01, box.max.y - box.min.y);
    root.scale.setScalar(s);
    dummyScale = s;
    dummyBaseY = -box.min.y * s;
    root.position.set(TARGET.x, -box.min.y * s, TARGET.z);
    root.rotation.y = Math.PI; // its front is +x: face the hero
    root.traverse((n) => {
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      const src = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const cloned = src.map((m) => {
        const c = m.clone() as THREE.MeshStandardMaterial;
        if (c.emissive !== undefined) {
          dummyMats.push({ m: c, color: c.color.clone() });
          addIceCrust(c);
        }
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0]!;
    });
    view.layers.actors.add(root);
    dummy = root;
    if (R9_LAYOUT) {
      // r9 v9 AoE crowd: the same troll cloned round the blast (own materials, own ice uniforms).
      for (const e of r9Crowd) {
        const c = cloneSkinned(root);
        c.position.set(0, -box.min.y * s, 0);
        c.rotation.y = Math.atan2(-(HERO.z - (TARGET.z + e.dz)), HERO.x - (r9AoeCx() + e.dx)); // face the caster (front is +x)
        c.traverse((n) => {
          const mesh = n as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          const src = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const cloned = src.map((m) => {
            const cm = m.clone() as THREE.MeshStandardMaterial;
            if (cm.emissive !== undefined) {
              e.mats.push(cm);
              addIceCrust(cm, e.u);
            }
            return cm;
          });
          mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0]!;
        });
        e.pivot.add(c);
        e.pivot.position.set(r9AoeCx() + e.dx, 0, TARGET.z + e.dz);
        e.pivot.visible = R9;
        view.layers.actors.add(e.pivot);
        e.model = c;
      }
    }
  } catch (error) {
    console.warn("aaa-vfx: dummy failed", error);
  }
}

// ---------------------------------------------------------------- state
let effT = 99;
let casting = false;
let hitstop = 0;
let impactDone = false;
let sinceImpact = -1;
let flashFrames = 0;
let trauma = 0;
let clock = 0;

function cast(): void {
  effT = 0;
  casting = true;
  hitstop = 0;
  impactDone = false;
  sinceImpact = -1;
  if (hero !== null && castClip !== "") hero.play(castClip, 0.15);
}

const handAnchor = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const vSide = new THREE.Vector3();
const vNorm = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const camRight = new THREE.Vector3();
const camUp = new THREE.Vector3();
const lanceTo = new THREE.Vector3();
const chestNow = new THREE.Vector3();
const lanceTip = new THREE.Vector3();
const lanceTail = new THREE.Vector3();
const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
const orbAt = new THREE.Vector3();
const ORB_OFFSET = new THREE.Vector3(0.45, -0.1, 0.1);

function updateHand(): void {
  if (D2 && palmAt()) return;
  if (handBone !== null) {
    handBone.getWorldPosition(handAnchor);
    handAnchor.x += 0.1;
  } else handAnchor.set(HERO.x + 0.45, 1.25, HERO.z);
}
/** demo2d v3: the anchor on the rendered palm (the skinned vertices weighted most to the hand bone, averaged); the bone
 * origin sat well ahead of the visible hand, so the flare and the lance base floated in the air. */
let palmMesh: THREE.SkinnedMesh | null = null;
let palmIdx: number[] = [];
const palmV = new THREE.Vector3();
function palmAt(): boolean {
  if (palmMesh === null && hero !== null && handBone !== null) {
    hero.root.traverse((n) => {
      const sm = n as THREE.SkinnedMesh;
      if (palmMesh !== null || !sm.isSkinnedMesh) return;
      const bi = sm.skeleton.bones.indexOf(handBone as THREE.Bone);
      if (bi < 0) return;
      const si = sm.geometry.getAttribute("skinIndex");
      const sw = sm.geometry.getAttribute("skinWeight");
      const hits: [number, number][] = [];
      for (let i = 0; i < si.count; i += 1) {
        for (let c = 0; c < 4; c += 1) if (si.getComponent(i, c) === bi && sw.getComponent(i, c) > 0.9) hits.push([i, sw.getComponent(i, c)]);
      }
      if (hits.length > 0) {
        palmMesh = sm;
        palmIdx = hits.filter((_, k) => k % Math.max(1, Math.floor(hits.length / 24)) === 0).map((h) => h[0]);
      }
    });
    if (palmMesh === null) palmIdx = [-1];
  }
  const sm = palmMesh as THREE.SkinnedMesh | null;
  if (sm === null || palmIdx.length === 0) return false;
  sm.updateMatrixWorld(true);
  sm.skeleton.update();
  handAnchor.set(0, 0, 0);
  for (const i of palmIdx) handAnchor.add(sm.getVertexPosition(i, palmV).applyMatrix4(sm.matrixWorld));
  handAnchor.multiplyScalar(1 / palmIdx.length);
  return true;
}

/** A quad whose long axis runs from `a` along `dir` (unit) for `len`, `width` across, facing the camera. */
function axial(mesh: THREE.Mesh, a: THREE.Vector3, dir: THREE.Vector3, len: number, width: number): void {
  v2.subVectors(view.camera.position, a).normalize();
  vSide.crossVectors(dir, v2);
  if (vSide.lengthSq() < 1e-8) vSide.set(0, 1, 0);
  vSide.normalize();
  vNorm.crossVectors(dir, vSide).normalize();
  v1.copy(a).addScaledVector(dir, len * 0.5);
  m4.makeBasis(v2.copy(dir).multiplyScalar(len), vSide.multiplyScalar(width), vNorm);
  m4.setPosition(v1);
  mesh.matrix.copy(m4);
  mesh.matrixWorldNeedsUpdate = true;
}
function billboard(mesh: THREE.Mesh, p: THREE.Vector3, size: number, rot = 0, aspect = 1): void {
  mesh.position.copy(p);
  mesh.quaternion.copy(view.camera.quaternion);
  if (rot !== 0) mesh.rotateZ(rot);
  mesh.scale.set(size * aspect, size, 1);
}

// ---------------------------------------------------------------- hero body motion (procedural, layered on the clip)
const pa = new THREE.Vector3();
const ph = new THREE.Vector3();
const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const qId = new THREE.Quaternion();
const dCur = new THREE.Vector3();
const dWant = new THREE.Vector3();
/**
 * Wind-up: lean back and sink a little while charging; strike: step in 0.45 m and pitch forward with eased arcs;
 * hold through the beam; settle back after (smooth, no snaps: easeOutCubic / smoothstep envelopes only).
 * The right upper arm is turned toward the foe's chest by a world-space delta blended by `armW` (axis-agnostic).
 */
function bodyMotion(t: number): void {
  if (hero === null) return;
  const active = t < T.end;
  const windup = active ? smoothstep(0.15, 1.0, t) * (1 - smoothstep(T.release - 0.12, T.release + 0.04, t)) : 0;
  const strike = active ? smoothstep(T.release - 0.12, T.release + 0.1, t) * (1 - smoothstep(T.beamEnd, T.beamEnd + 0.7, t)) : 0;
  const recoil = active && t >= T.impact ? Math.exp(-(t - T.impact) * 6) * (1 - Math.exp(-(t - T.impact) * 40)) : 0;
  // Round 6: hip shift (weight back on the wind-up, over the front foot on the strike), upper-body twist
  // (coil away, unwind toward the foe) and a follow-through lean that overshoots then settles. All smoothstep/eased.
  const follow = active && t >= T.release ? Math.sin(clamp01((t - T.release) / 0.5) * Math.PI) * Math.exp(-(t - T.release) * 2.5) : 0;
  heroPivot.position.x = (D2 ? D2_HERO_X : HERO.x) - windup * 0.18 + strike * 0.45 - recoil * 0.25;
  heroPivot.position.z = HERO.z + windup * 0.08 - strike * 0.05;
  heroPivot.position.y = -windup * 0.06;
  heroPivot.rotation.y = windup * 0.38 - strike * 0.22 - follow * 0.12;
  heroPivot.rotation.z = windup * 0.12 - strike * 0.16 - follow * 0.1 + recoil * 0.1; // +z leans back (toward −x), −z forward
  const armW = active ? smoothstep(T.release - 0.15, T.release + 0.06, t) * (1 - smoothstep(T.beamEnd, T.beamEnd + 0.5, t)) : 0;
  if (upperArm === null || handBone === null || armW <= 0.001) return;
  heroPivot.updateMatrixWorld(true);
  upperArm.getWorldPosition(pa);
  handBone.getWorldPosition(ph);
  dCur.subVectors(ph, pa).normalize();
  dWant.set(chestNow.x, 1.35, chestNow.z).sub(pa).normalize();
  qa.setFromUnitVectors(dCur, dWant);
  qb.copy(qId).slerp(qa, armW);
  upperArm.getWorldQuaternion(qa);
  qa.premultiply(qb);
  const parent = upperArm.parent;
  if (parent !== null) {
    parent.getWorldQuaternion(qb);
    upperArm.quaternion.copy(qb.invert().multiply(qa));
  }
  heroPivot.updateMatrixWorld(true);
}

// ---------------------------------------------------------------- per-frame evaluation (pure in effT except post/shake)
/** r9 v4: where the lance tip is at effect time `tt` (the r9 flight path), for the wake trail sampled backwards in time. */
const r9PathDir = new THREE.Vector3();
const r9PathEnd = new THREE.Vector3();
function r9LancePos(tt: number, pe: number, out: THREE.Vector3): THREE.Vector3 {
  const u = clamp01((tt - T.release) / (T.impact - T.release));
  r9PathDir.subVectors(CHEST, handAnchor).normalize();
  r9PathEnd.copy(CHEST).addScaledVector(r9PathDir, -R9_CONTACT_BACK);
  out.copy(handAnchor).lerp(r9PathEnd, Math.pow(u, pe));
  out.y += Math.sin(u * Math.PI) * R9_ARC;
  return out;
}
const R9_WAKE_S = 0.28; // r9 v6: the wake lingers ~0.25 s behind the head (was 0.42). seconds of path the wake covers (owner: tapers and fades within ~0.25–0.35 s)
const r9WakeP = new THREE.Vector3();
const r9Path = new THREE.Vector3();
const r9PathSide = new THREE.Vector3();
const r9Up = new THREE.Vector3(0, 1, 0);

function evaluate(t: number): void {
  iceU.uIceRim.value = 0;
  iceU.uIceTex.value = 1;
  const active = t < T.end;
  /** r9 on (round 8 + fixes); the Firefly and demo2d variants keep round 8 underneath, as before. */
  const r9 = R9 && !FF && !D2;
  const stick = r9 ? 0 : STICK; // r9: the lance shatters on contact (round 8 stuck it in the foe for 0.45 s)
  /** Flight easing exponent: r9 v3 flies more evenly (1.25), so the lance reads from the hand instead of jumping late. */
  const PE = r9 ? 1.25 : 1.6;
  /** r9 v3 charge build-up over the last 0.35 s before the release (kept dim: the lance stays the one accent). */
  const build = r9 && active ? smoothstep(T.release - 0.45, T.release - 0.05, t) * (1 - smoothstep(T.release, T.release + 0.1, t)) : 0;
  const time = clock;
  const cam = view.camera;
  camRight.setFromMatrixColumn(cam.matrixWorld, 0);
  camUp.setFromMatrixColumn(cam.matrixWorld, 1);
  const holdDip = active ? 1 - 0.6 * pulseEnvelope(t, T.holdStart, T.holdStart + 0.03, T.impact - 0.01, T.impact) : 1;
  const hx = heroPivot.position.x;
  // The lane and runes step back once the lance is released, so the projectile is the one accent in flight.
  const flightDim = active ? 1 - 0.75 * smoothstep(T.release, T.release + 0.06, t) : 1;
  const peakDim = active ? 1 - 0.4 * pulseEnvelope(t, T.impact - 0.05, T.impact, T.impact + stick + 0.3, T.impact + stick + 0.8) : 1;
  chestNow.set(dummy !== null ? dummy.position.x : TARGET.x, 1.35, TARGET.z);

  // 1. Anticipation (hand + body)
  const ant = active ? smoothstep(0.0, 0.5, t) * (1 - smoothstep(T.release, T.release + 0.12, t)) : 0;
  orbAt.copy(handAnchor).add(ORB_OFFSET);
  billboard(handOrb, orbAt, 0.28 + ant * 0.4 + build * 0.32);
  fbOrb.at(time, ant * holdDip * (r9 ? 0.9 + build * 0.6 : 1)); // r9 v5: the orb swells brighter before the shot
  billboard(handVortex, orbAt, 0.95 - ant * 0.4 + build * 0.35, time * (2.0 + build * 2.5));
  fbVortex.at(time, ant * (0.6 + build * 0.25));
  billboard(handSpiral, orbAt, 0.35 + easeOutBack(remap(t, 0.1, 0.6)) * 0.45, -time * 1.6);
  (spiralMat.uniforms.uI as THREE.IUniform).value = active ? pulseEnvelope(t, 0.1, 0.4, T.release - 0.1, T.release + 0.1) * 0.9 : 0;
  handLight.position.copy(handAnchor);
  handLight.intensity = ant * 7 + (active ? Math.exp(-Math.abs(t - T.release) * 14) * 10 : 0) + (r9 && active && t >= T.release ? 16 * Math.exp(-(t - T.release) * 12) : 0) + (r9 ? build * 9 : 0); // r9 v4: the muzzle burst lights the caster
  const aura = active ? smoothstep(0.0, 0.35, t) * (1 - smoothstep(T.impact + 0.5, T.beamEnd + 0.4, t)) : 0;
  const punch = active && t >= T.release ? Math.exp(-(t - T.release) * 6) : 0;
  footSeal.position.set(hx, 0.04, HERO.z);
  const sealS = r9 ? 2.0 + build * 0.25 : 2.8 * (1 + punch * 0.25); // r9: one small seal under the caster
  footSeal.scale.set(sealS, sealS * (288 / 512) * 1.7, 1);
  footSeal.rotation.z = time * 0.3;
  if (r9) fbSeal.at(time, active ? smoothstep(0.0, 0.35, t) * (1 - smoothstep(T.release, T.release + 0.3, t)) * (0.85 + build * 0.15) : 0); // charge only, gone 0.3 s after the release
  else fbSeal.at(time, aura * (0.9 + punch) * peakDim * (1 - 0.5 * smoothstep(T.release + 0.1, T.release + 0.4, t)));
  v1.set(hx, 0, HERO.z + 0.05);
  bodySheath.position.copy(v1).setY(1.25);
  bodySheath.quaternion.copy(cam.quaternion);
  bodySheath.scale.set(1.5, 2.7, 1);
  // r9 v7 (judges: "stray shards near the caster"): the release punch on the caster's aura is gone within ~0.2 s.
  fbSheath.at(time, (ant * 0.4 + (r9 ? 0.5 * Math.exp(-(t - T.release) * 16) * (t >= T.release && active ? 1 : 0) : punch * 0.5) + build * 0.3) * holdDip); // r9 v3: a rising frost aura in the last 0.35 s

  let g = 0;
  for (const s of suction) {
    const a = active ? (t - s.start) / s.life : -1;
    if (a < 0 || a > 1 || t > T.release) continue;
    const pull = easeInCubic(a);
    const r = s.r * (1 - pull);
    v1.set(Math.cos(s.az) * Math.cos(s.el), Math.sin(s.el), Math.sin(s.az) * Math.cos(s.el)).multiplyScalar(r).add(handAnchor);
    glints.set(g++, v1.x + ORB_OFFSET.x, v1.y + ORB_OFFSET.y, v1.z + ORB_OFFSET.z, s.s, s.s, time * 3, Math.sin(a * Math.PI) * 1.2, pull);
  }
  for (const r of risers) {
    const local = active ? (t < T.release ? t : t - T.release) : -1;
    const a = (local - r.start) / r.life;
    if (!active || a < 0 || a > 1 || t > T.release + 0.9) continue;
    glints.set(g++, hx + Math.cos(r.a) * r.r, 0.1 + r.h * easeOutCubic(a), HERO.z + Math.sin(r.a) * r.r * 0.8, r.s, r.s, 0, Math.sin(a * Math.PI) * 0.9, 0.3);
  }

  // 2. Telegraph
  const tel = active ? smoothstep(T.telStart, T.telStart + 0.15, t) * (1 - smoothstep(T.impact, T.impact + 0.45, t)) : 0;
  (laneMat.uniforms.uI as THREE.IUniform).value = r9 ? 0 : tel * holdDip * 0.9 * peakDim * flightDim; // r9: no rune lane
  (laneMat.uniforms.uReveal as THREE.IUniform).value = active ? easeOutCubic(remap(t, T.telStart, T.telEnd)) * 1.0001 : 2;
  const lanceU = clamp01((t - T.release) / (T.impact - T.release));
  const lanceX = HERO.x + 0.5 + Math.pow(lanceU, PE) * (TARGET.x - HERO.x - 0.5);
  for (const r of runes) {
    const pop = active ? easeOutBack(remap(t, r.at, r.at + 0.2)) : 0;
    const flare = active && t > T.release ? Math.exp(-Math.pow((lanceX - r.x) * 1.3, 2)) * 1.5 : 0;
    const out = active ? 1 - smoothstep(T.impact + 0.05, T.impact + 0.5, t) : 0;
    r.mesh.scale.setScalar(1.25 * pop + flare * 0.25);
    r.mesh.rotation.z = time * 0.4;
    (r.mat.uniforms.uI as THREE.IUniform).value = r9 ? 0 : (0.35 * pop + flare * 0.25) * out * holdDip * peakDim * flightDim; // r9: no runes // round 6: 35 %, popping in sequence
  }
  const big = active ? easeOutBack(remap(t, T.telStart + 0.12, T.telStart + 0.4)) : 0; // round 7: 120 ms after the lane
  const bigFlare = 0; // round 8: no extra additive layer on the hit frame
  bigHex.scale.setScalar(5.2 * big + bigFlare * 0.6);
  bigHex.rotation.z = -time * 0.25;
  (bigHexMat.uniforms.uI as THREE.IUniform).value = active && !r9 ? (0.38 * big + bigFlare) * (1 - smoothstep(T.beamEnd - 0.2, T.beamEnd + 0.5, t)) * holdDip * peakDim : 0;

  // 3. Release + travel: the lance flies hand → chest, clusters erupt behind it.
  const lanceOn = active && t >= T.release && t < T.impact + stick;
  /** r9 v7 (judges: "the lance spawns pointing backwards"): how far the tip is in front of the palm; every solid part of
   * the lance (spearhead, core line) fits inside it, so the crystal grows forward out of the hand and never behind her. */
  let r9Ahead = 99;
  lance.visible = lanceOn;
  lanceB.visible = lanceOn;
  muzzle.visible = active && t >= T.release && t < T.release + 1.2;
  if (muzzle.visible) {
    billboard(muzzle, handAnchor, r9 ? 0.75 : 1.1);
    fbMuzzle.at(t - T.release, (r9 ? 0.45 * (1 - smoothstep(0.15, 0.45, t - T.release)) : 1) * (1 - smoothstep(0.5, 1.2, t - T.release)), 2); // r9 v7: the palm flower clears by 0.45 s // r9: the directional flash leads
  }
  if (lanceOn) {
    // Round 5: the lance is the projectile (B1 flipbook): 220 ms ease-in flight, then it sticks in the foe.
    lanceTo.subVectors(CHEST, handAnchor).normalize();
    const len = r9 ? R9_LANCE_LEN : t < T.impact ? 8.0 : 4.6; // round 6: 2.5× the round-5 lance in flight; shorter once buried
    if (t < T.impact) {
      // r9: the crystal's own tip (u 0.92 of the cell) travels to the foe's front, so it meets the body at the contact.
      if (r9) v1.copy(handAnchor).lerp(r9Contact.copy(CHEST).addScaledVector(lanceTo, -R9_CONTACT_BACK), Math.pow(lanceU, PE));
      else v1.copy(handAnchor).lerp(CHEST, Math.pow(lanceU, 1.6)); // ease-in, still readable mid-flight
      v1.y += Math.sin(lanceU * Math.PI) * (r9 ? R9_ARC : 0.55); // a shallow arc lifts it off the rune lane
    }
    else v1.copy(chestNow).addScaledVector(lanceTo, 0.35); // tip buried in the body, riding the knockback
    lanceTip.copy(v1);
    r9Ahead = lanceTo.dot(lanceTip) - lanceTo.dot(handAnchor);
    // Whoosh: stretched 1.35× along the axis and thinned at launch, settling in 90 ms.
    const stretch = t < T.impact ? 1 + 0.35 * (1 - easeOutCubic(clamp01((t - T.release) / 0.09))) : 1;
    lanceTail.copy(v1).addScaledVector(lanceTo, -len * (r9 ? 0.92 : 0.62) * stretch);
    const lw = ((len / fbLance.meta.aspect) / Math.sqrt(stretch)) * (r9 ? 2.0 : 1); // r9 v8: v6's thick, dazzling body (v2: 1.6)
    axial(lance, lanceTail, lanceTo, len * stretch, lw); // (its own vector: axial() uses v1/v2 as scratch)
    // Crossed pair: rotate the camera-facing side ±45° about the axis (view-dependent, never edge-on).
    v2.subVectors(view.camera.position, lanceTail).normalize();
    vSide.crossVectors(lanceTo, v2).normalize();
    vNorm.crossVectors(lanceTo, vSide).normalize();
    const sA = new THREE.Vector3().copy(vSide).add(vNorm).normalize();
    const sB = new THREE.Vector3().copy(vSide).sub(vNorm).normalize();
    const nA = new THREE.Vector3().crossVectors(lanceTo, sA);
    // The lance band sits 5.5 % above the cell centre: shift each plane so the band lies on the axis (no double image).
    const bandOff = -0.055 * lw;
    m4.makeBasis(v2.copy(lanceTo).multiplyScalar(len * stretch), sA.clone().multiplyScalar(lw), nA);
    m4.setPosition(v1.copy(lanceTail).addScaledVector(lanceTo, len * stretch * 0.5).addScaledVector(sA, bandOff));
    lance.matrix.copy(m4);
    lance.matrixWorldNeedsUpdate = true;
    const nB = new THREE.Vector3().crossVectors(lanceTo, sB);
    m4.makeBasis(v2.copy(lanceTo).multiplyScalar(len * stretch), sB.clone().multiplyScalar(lw), nB);
    m4.setPosition(v1.copy(lanceTail).addScaledVector(lanceTo, len * stretch * 0.5).addScaledVector(sB, bandOff));
    lanceB.matrix.copy(m4);
    lanceB.matrixWorldNeedsUpdate = true;
    // Spawn plane: the hand's aim point (0.45 m in front of the palm) clips everything behind it.
    const clipD = lanceTo.dot(handAnchor) + (r9 ? 0.2 : 0.45);
    for (const fb of [fbLance, fbStreak, fbSheath2, fbTrail]) {
      (fb.mat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, clipD);
      (fb.mat.uniforms.uSoft as THREE.IUniform).value = 0.35;
    }
    if (r9) {
      // r9: the glow layers fade out over 1.6 m behind the tip (a taper), never reaching back toward the caster.
      const tailD = Math.max(clipD, lanceTo.dot(lanceTip) - 3.4);
      for (const fb of [fbStreak, fbSheath2]) {
        (fb.mat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, tailD);
        (fb.mat.uniforms.uSoft as THREE.IUniform).value = 1.6;
      }
    }
    const stuck = t >= T.impact ? 0.3 + 0.08 * Math.sin(time * 60) : 1;
    // r9 v3 (judges: "the lance blows out to a white blob"): the crystal body keeps its blue-cyan facets below the bloom
    // threshold; the hot white stays on the tip star only.
    // r9 v4 (owner: "không hề có đường bay sáng mạnh mẽ, sáng mạnh, loá"): an HDR white-cyan core again, blooming hard.
    // r9 v5 (judges: "a fuzzy white feather, no crystal spearhead"): the crystal body sits just under the bloom so its
    // faceted spearhead reads; the HDR heat lives in the core streak inside it and the hot star on its tip.
    // r9 v7 (judges: "a flat lavender card blown out to white"): the body card drops under the bloom threshold and loses
    // its lavender cast (cold cyan only); the spearhead's own shader carries the thickness and the tip the heat.
    (fbLance.mat.uniforms.uBoost as THREE.IUniform).value = r9 ? 1.7 : 2.6; // r9 v8: bright mass again (v7 1.05)
    (fbLance.mat.uniforms.uCap as THREE.IUniform).value = r9 ? 1.25 : 2.6;
    (fbLance.mat.uniforms.uMono as THREE.IUniform).value = r9 ? 0.92 : 0.8;
    (fbLance.mat.uniforms.uTint as THREE.IUniform).value.set(r9 ? "#86d4ff" : "#c8ecff");
    fbLance.at(time, Math.min(1, (t - T.release) / 0.04) * stuck * (r9 ? 0.95 : 1)); // r9 v8: as thick and bright as v6
    // Core streak: column clip with its v along the axis, from 3.2 m behind the tip to the tip.
    const sl = r9 ? Math.min(2.6, Math.max(0.2, r9Ahead)) : t < T.impact ? 3.6 : 1.4; // r9 v8: a longer hot core (v7 1.4 m), still never behind the palm
    v2.subVectors(view.camera.position, lanceTip).normalize();
    vSide.crossVectors(lanceTo, v2).normalize();
    vNorm.crossVectors(lanceTo, vSide).normalize();
    m4.makeBasis(vSide.multiplyScalar(r9 ? 0.38 : 0.55), v2.copy(lanceTo).multiplyScalar(sl), vNorm);
    m4.setPosition(v1.copy(lanceTip).addScaledVector(lanceTo, -sl * 0.5));
    streak.matrix.copy(m4);
    streak.matrixWorldNeedsUpdate = true;
    fbStreak.at(time, (t < T.impact ? (r9 ? 1.0 : 1) : 0) * Math.min(1, (t - T.release) / 0.04)); // r9 v4: the hot core glow is back // round 8: off on the hit frame (max 2 additive layers there)
  }
  streak.visible = lanceOn;
  // r9 v6 spearhead (owner: "a hard, readable crystal spearhead"): the library shard still along the axis, its tip on the
  // lance tip, drawn over the glow; a velocity stretch (launch whoosh + speed) and a cold pulse in its lift.
  r9Tip.visible = r9 && lanceOn && t < T.impact && r9Ahead > 0.15;
  if (r9Tip.visible) {
    const launch = 1 - easeOutCubic(clamp01((t - T.release) / 0.1));
    const speed = PE * Math.pow(Math.max(lanceU, 0.05), PE - 1) / PE; // 0..1 at the hit
    const st = 1 + 0.3 * launch + 0.16 * speed;
    // r9 v7: the crystal fills v 0.04–0.96 of the quad, so its base stays in front of the palm (it grows out of the hand).
    const S = Math.min(3.2 * st, (r9Ahead - 0.1) / 0.92);
    const sw = S / st; // width follows the grown length, without the speed stretch
    v2.subVectors(view.camera.position, lanceTip).normalize();
    vSide.crossVectors(lanceTo, v2).normalize();
    vNorm.crossVectors(vSide, lanceTo).normalize();
    // The still's crystal leans ~9° (tip at uv 0.61/0.96, base at 0.47/0.04): a small shear stands it on the axis.
    const wd = sw * 0.95;
    v2.copy(lanceTo).multiplyScalar(S).addScaledVector(vSide, -0.152 * wd);
    vSide.multiplyScalar(wd);
    m4.makeBasis(vSide, v2, vNorm);
    m4.setPosition(v1.copy(lanceTip).addScaledVector(vSide, -0.11).addScaledVector(v2, -0.46));
    r9Tip.matrix.copy(m4);
    r9Tip.matrixWorldNeedsUpdate = true;
    const pulse = 0.5 + 0.5 * Math.sin(time * 26);
    (r9CrystalMat.uniforms.uTint as THREE.IUniform).value.setRGB(1.0 + pulse * 0.12, 1.05 + pulse * 0.12, 1.1 + pulse * 0.08);
    (r9CrystalMat.uniforms.uTime as THREE.IUniform).value = time;
    (r9CrystalMat.uniforms.uHot as THREE.IUniform).value = 0.8 + 0.4 * pulse;
    (r9CrystalMat.uniforms.uI as THREE.IUniform).value = 0.97 * clamp01((t - T.release) / 0.03);
  }
  // Long mist tail: cards 0.8–5.6 m behind the tip while it flies, thinning with distance.
  for (let k = 0; k < tailMist.count; k += 1) {
    if (!lanceOn || t >= T.impact + 0.1) {
      tailMist.hide(k);
      continue;
    }
    const d = 0.8 + k * 0.6;
    const fadeIn = clamp01((t - T.release) / 0.05);
    const outT = t >= T.impact ? 1 - clamp01((t - T.impact) / 0.1) : 1;
    v1.copy(lanceTip).addScaledVector(lanceTo, -d);
    if (lanceTo.dot(v1) < lanceTo.dot(handAnchor) + 0.3) {
      tailMist.hide(k); // behind the spawn point: never over the hero
      continue;
    }
    if (r9) {
      // r9: a short curling mist tail (0.3–2.3 m behind the tip), each card swirling on its own phase, tapering and thinning.
      const d9 = 0.3 + k * 0.25;
      v1.copy(lanceTip).addScaledVector(lanceTo, -d9);
      if (lanceTo.dot(v1) < lanceTo.dot(handAnchor) + 0.2) {
        tailMist.hide(k);
        continue;
      }
      const curl = time * 13 + k * 0.9;
      const amp = 0.14 + k * 0.07; // r9 v5: wider spiralling wisps
      v1.addScaledVector(camUp, Math.sin(curl) * amp).addScaledVector(camRight, Math.cos(curl) * amp * 0.4);
      const taper = 1 - k / tailMist.count;
      tailMist.set(k, v1.x, v1.y, v1.z, 0.55 + taper * 0.7, 0.35 + taper * 0.4, curl * 0.5, 0.65 * taper * fadeIn * outT);
      continue;
    }
    tailMist.set(k, v1.x, v1.y - k * 0.03, v1.z, 1.1 + k * 0.18, 0.6 + k * 0.08, k * 1.3 + time, 0.5 * (1 - k / tailMist.count) * fadeIn * outT);
  }
  tailMist.commit();
  const flying = lanceOn && t < T.impact;
  lanceSheath.visible = flying;
  trailRibbon.visible = flying; // r9 v2: a short mist ribbon (≤ 2.6 m, fading out behind the tip), never hand-to-foe
  if (flying) {
    // Sheath: the column clip wrapped along the lance (v along the axis), 4.5 m, dimmer than the core.
    v2.subVectors(view.camera.position, lanceTip).normalize();
    vSide.crossVectors(lanceTo, v2).normalize();
    vNorm.crossVectors(lanceTo, vSide).normalize();
    m4.makeBasis(vSide.multiplyScalar(r9 ? 2.1 : 1.3), v2.copy(lanceTo).multiplyScalar(r9 ? 4.2 : 4.5), vNorm); // r9 v8: a fuller frost sheath // r9 v7: narrower // r9 v5: a wide glow sheath // r9 v2: a fuller frost sheath
    m4.setPosition(v1.copy(lanceTip).addScaledVector(lanceTo, r9 ? -1.0 : -2.0)); // r9: wraps the lance, fades 2.4 m back
    lanceSheath.matrix.copy(m4);
    lanceSheath.matrixWorldNeedsUpdate = true;
    (fbSheath2.mat.uniforms.uCap as THREE.IUniform).value = r9 ? 1.0 : 0.95;
    fbSheath2.at(time, (r9 ? 0.42 * (0.85 + 0.15 * Math.sin(time * 31)) : 0.75) * clamp01((t - T.release) / 0.05)); // r9 v4: a brighter frost sheath // r9 v3: dimmer, so the facets read
    // Ribbon trail from the hand side to the tip, tapering toward the tail.
    const trailLen = Math.min(r9 ? 3.2 : 6.0, lanceTip.distanceTo(handAnchor));
    lanceTail.copy(lanceTip).addScaledVector(lanceTo, -trailLen);
    axial(trailRibbon, lanceTail, lanceTo, trailLen, r9 ? 1.0 : 1.4);
    (fbTrail.mat.uniforms.uURep as THREE.IUniform).value = trailLen / 2.4;
    (fbTrail.mat.uniforms.uUOff as THREE.IUniform).value = -time * 3;
    if (r9) {
      // r9 v2: soft cut from 2.4 m behind the tip, so the ribbon tapers into the curling mist and never reaches the hand.
      (fbTrail.mat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, Math.max(lanceTo.dot(handAnchor) + 0.2, lanceTo.dot(lanceTip) - 3.0));
      (fbTrail.mat.uniforms.uSoft as THREE.IUniform).value = 2.4; // a fading frost wake, tapering to nothing ~3 m back
    }
    fbTrail.at(time, r9 ? 0.9 : 0.85);
  }
  // r9 v3: the lance-head clip laid flat under the lance (tapered like it, brightness tied to it).
  // r9 v6 (owner: "a ghost second streak below the lance"): off; a soft round pool right under the head replaces it.
  r9GroundLanceQ.visible = false;
  r9Pool.visible = flying && r9;
  if (r9Pool.visible) {
    // r9 v7 (judges: "the pool reads as a separate blob a lance-length below"): the glow sits on the floor spot that is
    // right behind the lance on screen (camera ray through the head), small, dim and stretched along the path, so it
    // reads as light the lance lays on the floor around itself, never as a second orb.
    v1.copy(lanceTip).addScaledVector(lanceTo, -0.9); // r9 v8: directly under the head, on the frost trail
    r9Pool.position.set(v1.x, 0.045, v1.z);
    r9Pool.rotation.z = Math.atan2(-lanceTo.z, lanceTo.x); // groundQuad: local x is world x, local y is world −z
    r9Pool.scale.set(3.4, 1.3, 1);
    (r9PoolMat.uniforms.uI as THREE.IUniform).value = 0.5 * smoothstep(0.0, 0.1, lanceU) * (1 - smoothstep(0.93, 1.0, lanceU)) * (0.9 + 0.1 * Math.sin(time * 31));
  }
  if (r9GroundLanceQ.visible) {
    const gl = 4.2;
    v2.set(lanceTo.x, 0, lanceTo.z).normalize();
    vSide.set(-v2.z, 0, v2.x);
    vNorm.set(0, 1, 0);
    m4.makeBasis(v3.copy(v2).multiplyScalar(gl), vSide.multiplyScalar(2.2), vNorm);
    m4.setPosition(lanceTip.x - v2.x * gl * 0.15, 0.04, lanceTip.z - v2.z * gl * 0.15); // r9 v5: right under the head
    r9GroundLanceQ.matrix.copy(m4);
    r9GroundLanceQ.matrixWorldNeedsUpdate = true;
    const hgt = clamp01(1.4 - (lanceTip.y - 0.4) * 0.35); // brighter as the lance runs lower
    (r9GroundLanceMat.uniforms.uI as THREE.IUniform).value = 0.8 * hgt * (fbLance.mat.uniforms.uI as THREE.IUniform).value * smoothstep(0.0, 0.12, lanceU) * (1 - smoothstep(0.92, 1.0, lanceU));
  }
  // Cold light pool on the ground under the lance.
  lightPool.visible = flying && !r9;
  r9GroundLight.visible = false; // r9 v2: replaced by the lance's own cast light below
  // r9 v5 (judges: "the ground light is a detached blob below and behind"): a low, tight light right under the lance head
  // (it travels with it), plus the floor streak below laid along the path.
  // r9 v7: the cast light sits low over the same screen-aligned floor spot (its lit patch lands behind the lance on
  // screen), tighter and dimmer, so no lit blob opens under the lance.
  r9LanceLight.distance = 4.2; // r9 v8: the lance's light washes the floor round its path
  r9LanceLight.decay = 1.6;
  r9LanceLight.intensity = flying && r9 ? 22 * smoothstep(0.0, 0.06, lanceU) * (1 - smoothstep(0.97, 1.0, lanceU)) : 0;
  if (r9LanceLight.intensity > 0) {
    // r9 v8: directly under the lance head (the frost trail on the floor ties it to the lance)
    v1.copy(lanceTip).addScaledVector(lanceTo, -0.6);
    r9LanceLight.position.set(v1.x, 0.75, v1.z);
  }
  if (r9GroundLight.visible) {
    // r9 v2: cast light directly under the lance head (no offset, near-round falloff), fading in and out along the path.
    r9GroundLight.position.set(lanceTip.x - 0.35, 0.05, lanceTip.z);
    r9GroundLight.scale.set(2.4, 1.5, 1);
    (r9GroundLightMat.uniforms.uI as THREE.IUniform).value = 0.42 * smoothstep(0.0, 0.2, lanceU) * (1 - smoothstep(0.85, 1.0, lanceU));
  }
  if (lightPool.visible) {
    lightPool.position.set(lanceTip.x - 0.8, 0.05, lanceTip.z);
    lightPool.scale.set(3.2, 2.0, 1);
    fbPool.at(time, 0.8);
  }
  // r9 v4 blazing wake: the kit ribbon trail through the last 0.3 s of the lance path (sampled backwards in effect time),
  // a thick frost-ribbon band with an HDR light-column core; after the contact it runs on into the hit and fades.
  const wakeOn = r9 && active && t >= T.release && t < T.impact + 0.2;
  r9Wake.mesh.visible = wakeOn;
  r9WakeCore.mesh.visible = wakeOn;
  if (wakeOn) {
    const N = 28;
    r9LancePos(Math.max(T.release, t - R9_WAKE_S), PE, r9WakeP);
    r9Wake.reset(r9WakeP);
    r9WakeCore.reset(r9WakeP);
    const fadeIn = clamp01((t - T.release) / 0.04);
    const after = t >= T.impact ? 1 - clamp01((t - T.impact) / 0.2) : 1;
    for (let i = N - 1; i >= 0; i -= 1) {
      const tt = Math.min(T.impact, Math.max(T.release, t - 0.05 - (i / (N - 1)) * R9_WAKE_S)); // starts behind the spearhead
      r9LancePos(tt, PE, r9WakeP);
      r9Wake.push(r9WakeP, view.camera.position, 3.0 * (0.6 + 0.4 * after)); // r9 v8: thicker // r9 v5: thicker, 0.42 s of path
      r9WakeCore.push(r9WakeP, view.camera.position, 0.95 * (0.6 + 0.4 * after));
    }
    // r9 v7: the wake starts behind the spearhead's front half (soft over 1 m), so the crystal's facets read on their
    // own instead of drowning in the wake's glow.
    const wakeD = lanceTo.dot(lanceTip) - 0.9; // r9 v8: the bright mass reaches further up the body (v7 1.3 m)
    for (const fb of [r9WakeFb, r9WakeCoreFb]) {
      (fb.mat.uniforms.uClip as THREE.IUniform).value.set(-lanceTo.x, -lanceTo.y, -lanceTo.z, -wakeD);
      (fb.mat.uniforms.uSoft as THREE.IUniform).value = 1.0;
    }
    (r9WakeFb.mat.uniforms.uUOff as THREE.IUniform).value = time * 2.6;
    r9WakeFb.at(time, 1.0 * fadeIn * after);
    r9WakeCoreFb.at(time, 1.0 * fadeIn * after * after); // r9 v8: the dazzling core back (v7 0.75)
  }
  // r9 v5 spiral ribbons: two frost ribbons corkscrewing round the path (left in the air, fading along the strip),
  // and the floor streak: the light column laid flat under the path, as if the lance drags its light along the floor.
  const spOn = r9 && active && t >= T.release && t < T.impact + 0.3;
  // r9 v7 (judges: "a faint parallel second streak below the body, loose filament loops near the caster"): the spiral
  // ribbons are off; the frost wake below carries motes and spun-off shards instead.
  for (const s9 of r9Spirals) s9.mesh.visible = false;
  r9Floor.mesh.visible = false; // r9 v6: the floor streak read as a second bolt under the lance (the rime scar patches stay)
  if (spOn) {
    const N = 32;
    const fadeIn = clamp01((t - T.release) / 0.04);
    const after = t >= T.impact ? 1 - clamp01((t - T.impact) / 0.3) : 1;
    v3.subVectors(CHEST, handAnchor).normalize();
    vSide.set(-v3.z, 0, v3.x).normalize();
    for (let q = 0; q < 2; q += 1) {
      const sp = r9Spirals[q]!;
      r9LancePos(Math.max(T.release, t - 0.5), PE, r9WakeP);
      sp.reset(r9WakeP);
      for (let i = N - 1; i >= 0; i -= 1) {
        const tt = Math.min(T.impact, Math.max(T.release, t - (i / (N - 1)) * 0.5));
        r9LancePos(tt, PE, r9WakeP);
        const ang = (tt - T.release) * 16 + q * Math.PI;
        const rad = 0.24 * smoothstep(0, 0.06, tt - T.release);
        r9WakeP.addScaledVector(vSide, Math.cos(ang) * rad).addScaledVector(camUp, Math.sin(ang) * rad);
        sp.push(r9WakeP, view.camera.position, 0.32);
      }
    }
    (r9SpiralFb.mat.uniforms.uUOff as THREE.IUniform).value = time * 3.4;
    r9SpiralFb.at(time, 0.55 * fadeIn * after);
    r9LancePos(Math.max(T.release, t - 0.5), PE, r9WakeP).setY(0.04);
    r9Floor.reset(r9WakeP);
    for (let i = N - 1; i >= 0; i -= 1) {
      const tt = Math.min(T.impact, Math.max(T.release, t - (i / (N - 1)) * 0.5));
      r9LancePos(tt, PE, r9WakeP);
      r9WakeP.y = 0.04;
      v2.copy(r9WakeP).setY(60); // faces up: the strip lies on the floor
      r9Floor.push(r9WakeP, v2, 2.2);
    }
    r9FloorFb.at(time, 1.0 * fadeIn * after);
  }
  // r9 v8 flight dress (owner on v7: "xung quanh thiếu đi vfx quá … thiếu đi sự hào nhoáng"): thick frost ribbons coiling
  // round the lance, crystals orbiting and shed from the shaft, a sparkle cloud and star twinkles along the path, a light
  // halo on the head, a frost-mist sheath and mist rolling off the wake, a frost trail on the floor; the spearhead stays
  // the one hot accent (everything here sits under it or below the bloom cap).
  let og = 0; // r9Orbit slots in use (round robin over the 3 stills)
  let tg = 0; // r9Twinkle slots
  let mg = 0; // r9Mist slots
  const orbit = (x: number, y: number, z: number, w: number, h: number, rot: number, alpha: number, heat: number): void => {
    const slot = Math.floor(og / 3);
    if (slot >= 14 || alpha <= 0.002) return;
    r9Orbit[og % 3]!.set(slot, x, y, z, w, h, rot, alpha, heat);
    og += 1;
  };
  const twinkle = (x: number, y: number, z: number, w: number, h: number, rot: number, alpha: number, heat: number): void => {
    if (tg >= r9Twinkle.count || alpha <= 0.002) return;
    r9Twinkle.set(tg++, x, y, z, w, h, rot, alpha, heat);
  };
  const mist9 = (x: number, y: number, z: number, w: number, h: number, rot: number, alpha: number): void => {
    if (mg >= r9Mist.count || alpha <= 0.002) return;
    r9Mist.set(mg++, x, y, z, w, h, rot, alpha);
  };
  for (const b of r9Orbit) {
    b.mesh.visible = r9;
    for (let i = 0; i < b.count; i += 1) b.hide(i);
  }
  r9Twinkle.mesh.visible = r9;
  r9Mist.mesh.visible = r9;
  const flT = T.impact - T.release; // flight seconds
  const dressA = active ? t - T.release : -1;
  const dressAfter = t >= T.impact ? 1 - clamp01((t - T.impact) / 0.16) : 1;
  const coilOn = r9 && dressA >= 0 && t < T.impact + 0.16;
  for (const c of r9Coils) c.mesh.visible = coilOn;
  r9Path.subVectors(CHEST, handAnchor).normalize();
  r9PathSide.set(-r9Path.z, 0, r9Path.x).normalize();
  if (coilOn) {
    // three thick ribbons wound round the last 0.26 s of path (one turn per ~2.5 m), born at the palm with zero radius
    const N = 30;
    const fadeIn = clamp01(dressA / 0.05);
    for (let q = 0; q < 3; q += 1) {
      const cl = r9Coils[q]!;
      for (let i = N - 1; i >= 0; i -= 1) {
        const tt = Math.min(T.impact, Math.max(T.release, t - 0.025 - (i / (N - 1)) * 0.26));
        r9LancePos(tt, PE, r9WakeP);
        const ang = (tt - T.release) * 34 + (q * Math.PI * 2) / 3;
        const rad = 0.7 * smoothstep(0, 0.08, tt - T.release) * (0.85 + 0.15 * Math.sin(tt * 40 + q));
        r9WakeP.addScaledVector(r9PathSide, Math.cos(ang) * rad).addScaledVector(r9Up, Math.sin(ang) * rad);
        if (i === N - 1) cl.reset(r9WakeP);
        cl.push(r9WakeP, view.camera.position, 0.75 * (0.75 + 0.25 * dressAfter));
      }
    }
    (r9CoilFb.mat.uniforms.uClip as THREE.IUniform).value.set(r9Path.x, r9Path.y, r9Path.z, r9Path.dot(handAnchor) + 0.35);
    (r9CoilFb.mat.uniforms.uSoft as THREE.IUniform).value = 0.7;
    (r9CoilFb.mat.uniforms.uUOff as THREE.IUniform).value = time * 3.2;
    r9CoilFb.at(time, 1.0 * fadeIn * dressAfter);
  }
  // the frost trail on the floor: 0.9 s of path under the lance, brightest under the head, fading behind and after the hit
  const ftOn = r9 && dressA >= 0 && t < T.impact + 0.9;
  r9FrostTrail.mesh.visible = ftOn;
  if (ftOn) {
    const N = 40;
    const tHead = Math.min(t, T.impact);
    const span = Math.max(0.02, Math.min(0.9, tHead - T.release) - Math.max(0, t - T.impact));
    for (let i = N - 1; i >= 0; i -= 1) {
      const tt = Math.max(T.release, tHead - 0.04 - (i / (N - 1)) * span);
      r9LancePos(tt, PE, r9WakeP);
      r9WakeP.y = 0.05;
      v2.copy(r9WakeP).setY(60); // faces up: the strip lies on the floor
      if (i === N - 1) r9FrostTrail.reset(r9WakeP);
      r9FrostTrail.push(r9WakeP, v2, 2.0); // a wide rime band on the floor (the ribbon's filled band spans it), not a line
    }
    (r9FrostTrailFb.mat.uniforms.uClip as THREE.IUniform).value.set(r9Path.x, 0, r9Path.z, r9Path.x * handAnchor.x + r9Path.z * handAnchor.z + 0.4);
    (r9FrostTrailFb.mat.uniforms.uSoft as THREE.IUniform).value = 1.2;
    (r9FrostTrailFb.mat.uniforms.uUOff as THREE.IUniform).value = time * 0.6;
    const after = t >= T.impact ? 1 - smoothstep(0.0, 0.9, t - T.impact) : 1;
    r9FrostTrailFb.at(time, 0.8 * clamp01(dressA / 0.08) * after);
  }
  // the sparkle cloud: twinkling star clusters left along the path as the lance passes, drifting and fading over ~0.7 s
  for (let k = 0; k < R9_SPARK_N; k += 1) {
    const q9 = r9SparkQs[k]!;
    const f = (k + 0.6) / (R9_SPARK_N + 0.4);
    const at = T.release + flT * Math.pow(f, 1 / PE);
    const a = r9 && active ? t - at : -1;
    q9.visible = a >= 0 && a < 0.75;
    if (!q9.visible) continue;
    r9LancePos(at, PE, r9WakeP);
    r9WakeP.addScaledVector(r9Up, Math.sin(k * 2.3) * 0.25 + a * 0.3).addScaledVector(r9PathSide, Math.cos(k * 1.7) * 0.3);
    billboard(q9, r9WakeP, 1.5 + a * 1.4, k * 1.1 + a * 0.6);
    r9SparkFbs[k]!.at(time + k * 0.37, 0.75 * smoothstep(0, 0.05, a) * Math.pow(1 - a / 0.75, 1.3));
  }
  const fly9 = r9 && active && t >= T.release && t < T.impact;
  const grownK = fly9 ? clamp01((r9Ahead - 0.3) / 1.6) : 0; // the head dress grows as the lance leaves the palm
  r9HaloRaysQ.visible = fly9 && grownK > 0;
  r9HeadGlow.visible = r9HaloRaysQ.visible;
  if (r9HaloRaysQ.visible) {
    const pulse = 0.85 + 0.15 * Math.sin(time * 23);
    billboard(r9HaloRaysQ, v1.copy(lanceTip).addScaledVector(lanceTo, -0.2), (2.6 + 0.6 * lanceU) * pulse * grownK, time * 1.3);
    r9HaloRays.at(0.95, 0.42 * grownK);
    billboard(r9HeadGlow, v1.copy(lanceTip).addScaledVector(lanceTo, -0.6), 3.4 * grownK, 0, 1.6);
    r9HeadGlow.scale.set(3.6 * grownK, 2.2 * grownK, 1);
    (r9HeadGlowMat.uniforms.uI as THREE.IUniform).value = 0.55 * pulse * grownK;
  }
  if (r9 && dressA >= 0 && dressA < flT + 0.9) {
    if (fly9) {
      // crystals orbiting the shaft (12, three rings at their own speeds), dimmer on the far side
      for (let k = 0; k < 12; k += 1) {
        const sb = 0.5 + (k % 6) * 0.42;
        if (sb > r9Ahead - 0.25) continue;
        const ang = time * (9 + (k % 3) * 2.5) + k * 2.1;
        const rr = 0.55 + (k % 3) * 0.14;
        v1.copy(lanceTip).addScaledVector(lanceTo, -sb).addScaledVector(r9PathSide, Math.cos(ang) * rr).addScaledVector(r9Up, Math.sin(ang) * rr);
        const near = 0.55 + 0.45 * Math.cos(ang); // toward the camera side
        const sz = 0.2 + (k % 4) * 0.05;
        orbit(v1.x, v1.y, v1.z, sz * 0.45, sz, ang * 1.7 + k, (0.55 + 0.45 * near) * clamp01(dressA / 0.06), 0.5 + 0.6 * near);
      }
      // frost-mist sheath round the shaft: soft cards swirling round the last 2.6 m behind the head
      for (let k = 0; k < 12; k += 1) {
        const ph = (time * 2.6 + k / 12) % 1;
        const sb = 0.3 + ph * 2.4;
        if (sb > r9Ahead - 0.2) continue;
        const ang = k * 2.4 + time * 7;
        const rr = 0.25 + ph * 0.35;
        v1.copy(lanceTip).addScaledVector(lanceTo, -sb).addScaledVector(r9PathSide, Math.cos(ang) * rr).addScaledVector(r9Up, Math.sin(ang) * rr * 0.7);
        mist9(v1.x, v1.y, v1.z, 0.7 + ph * 0.6, 0.45 + ph * 0.35, ang, 0.3 * Math.sin(ph * Math.PI) * clamp01(dressA / 0.06));
      }
      // twinkles streaming off the head
      for (let k = 0; k < 14; k += 1) {
        const ph = (time * 3.6 + k * 0.0714) % 1;
        const sb = 0.2 + ph * 1.8;
        if (sb > r9Ahead - 0.2) continue;
        const ang = k * 2.399;
        const rr = 0.3 + ph * 0.7;
        v1.copy(lanceTip).addScaledVector(lanceTo, -sb).addScaledVector(r9PathSide, Math.cos(ang) * rr).addScaledVector(r9Up, Math.sin(ang) * rr);
        const g9 = Math.max(0, Math.sin(time * 31 + k * 1.9));
        twinkle(v1.x, v1.y, v1.z, 0.22 + g9 * 0.35, 0.22 + g9 * 0.35, k, Math.sin(ph * Math.PI) * (0.4 + 0.8 * g9), 0.8);
      }
    }
    // left behind on the path as the lance passes (each born at its own passing time):
    for (let k = 0; k < 36; k += 1) {
      const f = (k + 0.5) / 36;
      const at = T.release + flT * Math.pow(f, 1 / PE);
      const a = t - at;
      if (a < 0 || a > 0.9) continue;
      r9LancePos(at, PE, r9WakeP);
      const sd = Math.sin(k * 2.39);
      const cd = Math.cos(k * 1.73);
      // star twinkles scattered round the path, twinkling as they drift and fade (~0.6–0.9 s)
      const life = 0.6 + (k % 4) * 0.1;
      if (a < life) {
        const out = 0.25 + (k % 5) * 0.14 + a * 0.6;
        const g9 = Math.pow(Math.max(0, Math.sin(time * (14 + (k % 5) * 3) + k * 2.1)), 2);
        twinkle(r9WakeP.x + cd * 0.15, r9WakeP.y + sd * out - a * a * 0.6, r9WakeP.z + cd * out, 0.16 + g9 * 0.42, 0.16 + g9 * 0.42, k, (1 - a / life) * (0.35 + 0.9 * g9), 0.7);
      }
      // cold mist rolling off the wake: puffs swelling, sinking and rolling outward (0.75 s)
      if (k % 2 === 0 && a < 0.75) {
        const g2 = easeOutCubic(a / 0.75);
        mist9(r9WakeP.x - a * 0.4, r9WakeP.y - g2 * 0.55 + sd * 0.15, r9WakeP.z + cd * g2 * 0.6, 0.8 + g2 * 1.4, 0.5 + g2 * 0.8, k + g2, 0.34 * smoothstep(0, 0.04, a) * Math.pow(1 - a / 0.75, 1.4));
      }
      // small crystals shed from the shaft, spun outward, tumbling and falling (0.45 s)
      if (k % 3 === 0 && a < 0.45) {
        const sp = 1.2 + (k % 4) * 0.4;
        const y9 = Math.max(0.06, r9WakeP.y + sd * sp * a - 5 * a * a);
        const sz = 0.16 + (k % 4) * 0.05;
        orbit(r9WakeP.x - a * 0.8, y9, r9WakeP.z + cd * sp * a, sz * 0.45, sz * (1 + 1.6 * (1 - clamp01(a / 0.08))), a * (10 + k) + k, Math.pow(1 - a / 0.45, 1.3), 0.7);
      }
    }
  }
  // r9 v4 muzzle burst at the hand: the light-impact rays (≤ 0.22 s), a flare star and an anamorphic streak (HDR).
  const laR = active ? t - T.release : -1;
  r9RelRaysQ.visible = r9 && laR >= 0 && laR < 0.24;
  if (r9RelRaysQ.visible) {
    billboard(r9RelRaysQ, v1.copy(handAnchor).addScaledVector(lanceTo, 0.35), 1.0 + easeOutExpo(clamp01(laR / 0.12)) * 0.9);
    r9RelRays.at(laR * 1.4, 0.6 * (1 - smoothstep(0.05, 0.2, laR)), 2.5); // r9 v5: smaller than the lance
  }
  // Launch burst ring at the hand: an arc ring opening forward over 0.28 s.
  const la = active ? t - T.release : -1;
  launchRing.visible = !r9 && la >= 0 && la < 0.3; // r9 v2: a thick ring band below replaces the thin arcs
  if (launchRing.visible) {
    billboard(launchRing, v1.copy(handAnchor).addScaledVector(lanceTo, 0.4), 0.6 + easeOutExpo(la / 0.28) * 1.8);
    launchRing.scale.x *= 0.55; // seen edge-on-ish: an ellipse facing the flight
    (launchRingMat.uniforms.uI as THREE.IUniform).value = 0.9 * (1 - smoothstep(0.08, 0.28, la));
  }
  // r9 v2 release (judges: "weak and cluttered, thin double rings, no muzzle burst toward the target"):
  // a thick crystal ring band opening toward the foe, a directional flash down the lane and a frost puff cone.
  lanceTo.subVectors(CHEST, handAnchor).normalize();
  r9RelRingQ.visible = r9 && la >= 0 && la < 0.26; // r9 v8: a bigger, brighter frost ring // r9 v7: no lingering ring ghost by the caster // r9 v4: a short muzzle ring again (owner: the release must burst)
  if (r9RelRingQ.visible) {
    billboard(r9RelRingQ, v1.copy(handAnchor).addScaledVector(lanceTo, 0.5), 0.8 + easeOutExpo(clamp01(la / 0.3)) * 2.5);
    r9RelRingQ.scale.x *= 0.5; // an ellipse facing the flight
    (r9RelRing.mat.uniforms.uCap as THREE.IUniform).value = 1.15;
    r9RelRing.at(0.35 + la * 2.2, 1.1 * smoothstep(0.0, 0.02, la) * (1 - smoothstep(0.1, 0.26, la)), 1);
  }
  // r9 v8 muzzle burst: a soft round flash at the palm and a forward fan of shards (library shard stills) thrown down the
  // lane in a cone, streaked along their flight and gone within 0.3 s.
  r9Bloom.visible = false;
  if (r9 && la >= 0 && la < 0.16) {
    r9Bloom.visible = true;
    billboard(r9Bloom, v1.copy(handAnchor).addScaledVector(lanceTo, 0.35), 2.0 + la * 8);
    (r9BloomMat.uniforms.uI as THREE.IUniform).value = 1.0 * Math.exp(-la * 22);
  }
  if (r9 && la >= 0 && la < 0.3) {
    const fanAng = Math.atan2(lanceTo.dot(camUp), lanceTo.dot(camRight));
    for (let k = 0; k < 12; k += 1) {
      const a = la - (k % 3) * 0.01;
      if (a < 0) continue;
      const spread = (((k * 7) % 12) / 11 - 0.5) * 1.3; // −0.65..0.65 rad round the flight axis
      const ang = fanAng + spread;
      const d = 0.3 + (1 - Math.exp(-a * 9)) * (1.6 + (k % 4) * 0.35);
      v1.copy(handAnchor).addScaledVector(camRight, Math.cos(ang) * d).addScaledVector(camUp, Math.sin(ang) * d);
      const sz = 0.22 + (k % 4) * 0.06;
      const st = 1 + 2.2 * (1 - clamp01(a / 0.1));
      orbit(v1.x, v1.y - a * a * 2, v1.z, sz * 0.42, sz * st, ang - Math.PI / 2 + (a > 0.1 ? (a - 0.1) * (10 + k) : 0), Math.pow(1 - a / 0.3, 1.3), 1.0 * Math.exp(-a * 6) + 0.3);
    }
  }
  r9MuzzleQ.visible = r9 && la >= 0 && la < 0.2;
  if (r9MuzzleQ.visible) {
    const ml = 0.7 + easeOutExpo(clamp01(la / 0.08)) * 1.5;
    v2.subVectors(view.camera.position, handAnchor).normalize();
    vSide.crossVectors(lanceTo, v2).normalize();
    vNorm.crossVectors(lanceTo, vSide).normalize();
    m4.makeBasis(vSide.multiplyScalar(1.5 * (1 - 0.3 * clamp01(la / 0.2))), v2.copy(lanceTo).multiplyScalar(ml), vNorm); // wide: a flare, not a line
    m4.setPosition(v1.copy(handAnchor).addScaledVector(lanceTo, 0.25 + ml * 0.5));
    r9MuzzleQ.matrix.copy(m4);
    r9MuzzleQ.matrixWorldNeedsUpdate = true;
    (r9Muzzle.mat.uniforms.uCap as THREE.IUniform).value = 1.05;
    (r9Muzzle.mat.uniforms.uBoost as THREE.IUniform).value = 1.5;
    r9Muzzle.at(time, Math.exp(-la * 12)); // r9 v4: an HDR muzzle flare
  }
  r9Puff.mesh.visible = r9;
  r9Glints.mesh.visible = r9;
  let pg = 0; // r9Puff slots in use
  let rg = 0; // r9Glints slots in use
  if (r9 && la >= 0 && la < 0.55) {
    for (let k = 0; k < 8; k += 1) {
      const a = la - (k % 3) * 0.012;
      if (a < 0) continue;
      const spread = ((k * 37) % 9) / 8 - 0.5; // −0.5..0.5 across the cone
      const d = (1 - Math.exp(-a * 6)) * (1.1 + (k % 4) * 0.35); // decelerating push down the lane
      v1.copy(handAnchor).addScaledVector(lanceTo, 0.35 + d).addScaledVector(camUp, spread * d * 0.55).addScaledVector(camRight, ((k % 2) * 2 - 1) * 0.05);
      const gs = 0.35 + a * 1.6;
      r9Puff.set(pg++, v1.x, v1.y, v1.z + spread * d * 0.4, gs * 1.4, gs, k * 1.3 + a * 1.5, 0.42 * smoothstep(0, 0.03, a) * Math.pow(1 - clamp01(a / 0.55), 1.5));
    }
  }
  if (r9 && build > 0) {
    // r9 v3 charge: motes gather from a rising frost column round the caster into the hand over the last 0.35 s (dim).
    for (let k = 0; k < 26; k += 1) {
      const ph = (k * 0.618) % 1;
      const a = clamp01((t - (T.release - 0.45) - ph * 0.22) / 0.3);
      if (a <= 0 || a >= 1) continue;
      const ang = k * 2.399 + time * 2.2;
      const rr = (0.9 + (k % 4) * 0.18) * (1 - easeInCubic(a));
      const y0 = 0.1 + (k % 5) * 0.12 + a * 1.6;
      v1.set(hx + Math.cos(ang) * rr, y0, HERO.z + Math.sin(ang) * rr * 0.8).lerp(orbAt, easeInCubic(a));
      const tw = 0.5 + 0.5 * Math.sin(time * 26 + k * 1.7);
      r9Glints.set(rg++, v1.x, v1.y, v1.z, 0.16 + tw * 0.12, 0.16 + tw * 0.12, 0, Math.sin(a * Math.PI) * (0.8 + tw * 0.5) * build, 0.6); // r9 v5: brighter gathering motes
    }
    for (let k = 0; k < 5; k += 1) {
      const a = (time * 0.9 + k / 5) % 1;
      r9Puff.set(pg++, hx + Math.sin(k * 2.1) * 0.35, 0.2 + a * 2.2, HERO.z + 0.1, 0.7 + a * 0.6, 0.9 + a * 0.8, k * 1.3 + a, 0.24 * Math.sin(a * Math.PI) * build);
    }
  }
  if (r9 && la >= 0 && la < 0.4) {
    // r9 v3 release: a recoil ring of frost puffs round the hand (uneven radii and beats, aligned to the cast) and a
    // forward cone of glitter down the lane, in place of the radial spike ring.
    for (let k = 0; k < 9; k += 1) {
      const a = la - ((k * 5) % 3) * 0.015;
      if (a < 0) continue;
      const ang = (k / 9) * Math.PI * 2 + Math.sin(k * 3.3) * 0.35;
      const rr = (0.35 + easeOutExpo(clamp01(a / 0.28)) * (1.0 + ((k * 7) % 4) * 0.18));
      v1.copy(handAnchor).addScaledVector(lanceTo, 0.15).addScaledVector(camUp, Math.sin(ang) * rr * 0.75).addScaledVector(camRight, Math.cos(ang) * rr * 0.35);
      const sz = 0.35 + a * 1.4;
      r9Puff.set(pg++, v1.x, v1.y, v1.z, sz * 1.2, sz, ang + a, 0.3 * smoothstep(0, 0.02, a) * Math.pow(1 - clamp01(a / 0.38), 1.6));
    }
    for (let k = 0; k < 18; k += 1) {
      const a = la - (k % 4) * 0.012;
      if (a < 0) continue;
      const spread = Math.sin(k * 4.1) * 0.5;
      const d = (1 - Math.exp(-a * 7)) * (1.4 + (k % 5) * 0.35);
      v1.copy(handAnchor).addScaledVector(lanceTo, 0.3 + d).addScaledVector(camUp, spread * d * 0.6).addScaledVector(camRight, Math.cos(k * 2.3) * 0.1);
      const tw = 0.5 + 0.5 * Math.sin(time * 30 + k * 2.3);
      r9Glints.set(rg++, v1.x, v1.y, v1.z, 0.13 + tw * 0.08, 0.13 + tw * 0.08, 0, (1 - clamp01(a / 0.4)) * (0.5 + tw * 0.5), 0.4);
    }
  }
  // Trail: mist cards, falling shards and glints dropped where the lance passed (path fraction f at time cbrt(f)).
  for (let k = 0; k < trailMist.count; k += 1) {
    const f = (k + 0.5) / trailMist.count;
    const at = T.release + (T.impact - T.release) * Math.pow(f, 1 / PE);
    const a = active ? t - at : -1;
    if (a < 0 || a > (r9 ? 0.35 : 1.0)) {
      trailMist.hide(k);
      continue;
    }
    v1.copy(handAnchor).lerp(CHEST, f);
    if (r9) {
      // r9: discrete puffs shed behind the lance, curling up and gone within 0.3 s (gaps between them, never a line).
      const g9 = easeOutCubic(clamp01(a / 0.35));
      v1.y += Math.sin(f * Math.PI) * R9_ARC;
      trailMist.set(k, v1.x, v1.y + g9 * 0.3, v1.z + ((k % 2) * 2 - 1) * g9 * 0.25, 0.55 + g9 * 0.7, 0.36 + g9 * 0.4, k * 1.7 + g9 * 2, 0.4 * smoothstep(0, 0.03, a) * Math.pow(1 - a / 0.35, 2));
      continue;
    }
    const g2 = easeOutCubic(clamp01(a / 0.6));
    trailMist.set(k, v1.x, v1.y - g2 * 0.25, v1.z, 0.9 + g2 * 0.9, 0.55 + g2 * 0.5, k * 1.7, 0.42 * smoothstep(0, 0.05, a) * (1 - smoothstep(0.35, 1.0, a)));
  }
  trailMist.commit();
  for (const c of clusters) {
    const b = clusterTex[c.tex]!;
    if (r9) {
      b.hide(c.slot); // r9 v3: the evenly spaced crown is replaced by the uneven clusters below (r9Spikes)
      continue;
    }
    if (r9) {
      // r9 v2: the crown erupts hard (3 frames to a 1.25 overshoot, settling by 0.13 s), staggered outward from the
      // contact, with a frost puff and glints at each base; at the thaw it crumbles staggered (sink, narrow, fade 0.4 s).
      const dC = Math.hypot(c.x - (CHEST.x - 0.4), c.z - CHEST.z);
      const cAt = T.impact + 0.02 + Math.max(0, dC - 1.4) * 0.09;
      const age = active ? t - cAt : -1;
      if (age < 0) {
        b.hide(c.slot);
        continue;
      }
      const grow = age < 0.05 ? (age / 0.05) * 1.25 : 1.25 - 0.25 * easeOutCubic(clamp01((age - 0.05) / 0.08));
      const crAt = T.impact + frozenSpan - 0.05 + c.slot * 0.045;
      const cr = active ? clamp01((t - crAt) / 0.4) : 1;
      if (cr >= 1) {
        b.hide(c.slot);
        continue;
      }
      const heat9 = (Math.exp(-age * 7) * 0.9 + 0.12) * holdDip;
      b.set(c.slot, c.x, -cr * 0.35 * c.h, c.z, c.w * c.flip * (0.5 + 0.5 * Math.min(1, grow)) * (1 - cr * 0.45), c.h * grow * (1 - cr * 0.35), 0, 1 - cr * cr, heat9 + cr * 0.4);
      if (age < 0.45 && pg < r9Puff.count) {
        const pa9 = age / 0.45;
        r9Puff.set(pg++, c.x + c.flip * pa9 * 0.3, 0.15 + pa9 * 0.35, c.z, 0.9 + pa9 * 1.3, 0.5 + pa9 * 0.6, c.slot * 1.9 + pa9, 0.45 * smoothstep(0, 0.03, age) * Math.pow(1 - pa9, 1.4));
      }
      if (cr > 0 && pg < r9Puff.count) r9Puff.set(pg++, c.x, 0.3 + cr * 0.6, c.z, 1.0 + cr * 1.2, 0.7 + cr * 0.6, c.slot * 2.3, 0.35 * Math.sin(cr * Math.PI));
      for (let q = 0; q < 3 && rg < r9Glints.count; q += 1) {
        const ga = age - q * 0.03;
        const gc = cr > 0 ? cr : -1;
        if (ga >= 0 && ga < 0.3) {
          r9Glints.set(rg++, c.x + (q - 1) * 0.35, 0.1 + ga * 2.2 + q * 0.2, c.z + (q - 1) * 0.15, 0.22, 0.22, time * 3, (1 - ga / 0.3) * 0.9, 0.5);
        } else if (gc >= 0) {
          r9Glints.set(rg++, c.x + (q - 1) * 0.4 * c.w, c.h * (0.25 + q * 0.25) * (1 - gc * 0.4), c.z, 0.2, 0.2, time * 2, Math.sin(gc * Math.PI) * (0.6 + 0.4 * Math.sin(time * 25 + q)), 0.5);
        }
      }
      continue;
    }
    const cAt = c.ring ? c.at - STICK + stick : c.at;
    const age = active ? t - cAt : -1;
    if (age < 0) {
      b.hide(c.slot);
      continue;
    }
    const grow = easeOutBack(clamp01(age / (c.ring ? 0.16 : 0.12)));
    // r9: the wake crystals along the path sink fast (gone ~0.5 s after the lance), so no line lingers between the two.
    const fade = r9 && !c.ring ? clamp01((age - 0.06) / 0.2) : clamp01((t - c.fadeAt) / 0.8);
    const heat = (Math.exp(-age * 5) * 0.8 + 0.12 + (t >= T.impact ? Math.exp(-(t - T.impact) * 4) * 0.3 : 0)) * holdDip;
    b.set(c.slot, c.x, -0.15 * (1 - grow) - fade * 0.4 * c.h, c.z, c.w * c.flip * (0.6 + 0.4 * grow), c.h * grow * (1 - fade * 0.3), 0, 1 - fade, heat);
  }

  // r9 v5 chips: library shard stills thrown by breaking crystals (eruption spikes, aftermath spikes).
  for (const b of r9Chips) {
    b.mesh.visible = r9;
    for (let i = 0; i < b.count; i += 1) b.hide(i);
  }
  let chipN = 0;
  const chip = (x: number, y: number, z: number, sz: number, rot: number, alpha: number, heat: number): void => {
    const slot = Math.floor(chipN / 3);
    if (slot >= 48 || alpha <= 0.002) return;
    r9Chips[chipN % 3]!.set(slot, x, y, z, sz * 0.5, sz, rot, alpha, heat);
    chipN += 1;
  };
  // r9 v3 aftermath crystals: uneven clusters, each leaning away from the contact, erupting in staggered order (3 frames
  // to a 1.2 overshoot), twinkling through the hold, crumbling one by one at the thaw (sink, narrow, fade) with mist.
  for (const sp of r9Spikes) {
    const b = clusterTex[sp.tex]!;
    const age = r9 && active ? t - T.impact - sp.delay - 0.16 : -1; // r9 v8: the crown rises after the radiating burst
    if (age < 0) {
      b.hide(sp.slot);
      continue;
    }
    const grow = (age < 0.05 ? (age / 0.05) * 1.42 : 1.42 - 0.42 * easeOutCubic(clamp01((age - 0.05) / 0.12))) * 1.25; // r9 v4: erupts hard (1.42 overshoot), 25 % taller
    const crT = active ? t - (T.impact + frozenSpan - 0.1 + sp.crack) : 1;
    const cr = clamp01(crT / 0.9); // r9 v7: the mist lingers through the melt
    // r9 v5 (judges: "static washed-out spikes that fade out"): a slow cold shimmer through the hold, then a crack flash
    // (0.1 s) and a shatter into flying chips and glints instead of a fade.
    if (crT >= 0 && crT < 0.9) {
      const sa = crT - 0.1;
      for (let q = 0; q < 4 && sa >= 0; q += 1) {
        const dir = (q % 2) * 2 - 1;
        const vx = dir * (1.4 + q * 0.5) + sp.lean * 2;
        const vy = 1.2 + ((q * 5 + sp.slot) % 4) * 0.6;
        let cy = sp.h * (0.25 + q * 0.18) + vy * sa - 9 * sa * sa;
        if (cy < 0.05) cy = 0.05;
        const life = 1 - smoothstep(0.45, 0.8, sa);
        chip(sp.x + vx * sa, cy, sp.z + (q - 1.5) * 0.25 * sa * 3, (0.18 + q * 0.06) * (0.6 + sp.h * 0.2), sa * (9 + q * 3) + sp.ph, life, 1.1 * Math.exp(-sa * 4) + 0.2);
      }
      if (crT < 0.35 && rg < r9Glints.count - 2) {
        const ga = crT / 0.35;
        r9Glints.set(rg++, sp.x, sp.h * 0.6, sp.z + 0.05, 0.5 + ga * 0.6, 0.5 + ga * 0.6, time * 3, (1 - ga) * 1.2, 0.8);
      }
    }
    // r9 v7 (judges: "the spikes pop"): after the crack the crystal melts over 0.6 s — it sinks, narrows and clears while
    // its chips fall and the mist lingers — instead of vanishing in 0.14 s.
    const shat = clamp01((crT - 0.1) / 0.6);
    if (shat >= 1) {
      b.hide(sp.slot);
      continue;
    }
    const shimmer = 0.16 * (0.5 + 0.5 * Math.sin(time * 2.6 + sp.ph));
    const crackFlash = crT >= 0 && crT < 0.12 ? 0.9 * Math.sin((crT / 0.12) * Math.PI) : 0;
    const heat9 = (Math.exp(-age * 7) * 0.8 + 0.22 + shimmer) * holdDip + crackFlash;
    b.set(sp.slot, sp.x, -shat * 0.45 * sp.h, sp.z, sp.w * sp.flip * (0.55 + 0.45 * Math.min(1, grow)) * (1 - shat * 0.4), sp.h * grow * (1 - shat * 0.25), sp.lean * (0.6 + 0.4 * Math.min(1, grow)), 1 - Math.pow(shat, 1.4), heat9);
    if (age < 0.4 && pg < r9Puff.count) {
      const pa9 = age / 0.4;
      r9Puff.set(pg++, sp.x - sp.lean * pa9, 0.12 + pa9 * 0.3, sp.z, (0.6 + pa9 * 1.1) * (0.6 + sp.h * 0.25), 0.4 + pa9 * 0.5, sp.ph + pa9, 0.38 * smoothstep(0, 0.03, age) * Math.pow(1 - pa9, 1.4));
    }
    if (cr > 0 && pg < r9Puff.count) r9Puff.set(pg++, sp.x, 0.25 + cr * 0.7, sp.z, 0.8 + cr * 1.3, 0.6 + cr * 0.7, sp.ph * 2, 0.32 * Math.sin(cr * Math.PI));
    for (let q = 0; q < 3 && rg < r9Glints.count; q += 1) {
      // rim sparkle: glints riding up the crystal's edges, twinkling at their own beats
      const tw = Math.max(0, Math.sin(time * (4 + q * 2.3) + sp.ph + q * 2.1));
      const gy = sp.h * (0.3 + q * 0.3) * grow;
      r9Glints.set(rg++, sp.x + Math.sin(sp.lean) * -gy + (q - 1) * 0.22 * sp.w, gy, sp.z + 0.05, 0.22 + tw * 0.26, 0.22 + tw * 0.26, time, Math.pow(tw, 3) * (1 - shat) * Math.min(1, age * 4) * 1.2, 0.8);
    }
  }

  // Impact layers (effect time: frozen through the hitstop)
  const ia = active ? t - T.impact : -1;
  // r9 v5 eruption (judges: "needs upward crystal eruption spikes"): library cluster stills thrown up round the blast in
  // staggered order (3 frames to a 1.35 overshoot), irregular, mostly behind and beside the foe; each breaks into chips.
  // r9 v8 (owner: the vertical cards read as blue fire licks / a curtain of billboards): the eruption cards are off; the
  // radiating frost spikes below replace them.
  for (const b of r9EruptTex) b.mesh.visible = false;
  for (const e of r9Erupt) {
    const b = r9EruptTex[e.tex]!;
    const ea = r9 && active ? ia - e.delay : -1;
    const ba = ia - e.brk;
    if (ea < 0 || ba > 0.9) {
      b.hide(e.slot);
      continue;
    }
    const ex = CHEST.x - R9_CONTACT_BACK + 0.4 + e.dx;
    const ez = TARGET.z + e.dz;
    const grow = ea < 0.05 ? (ea / 0.05) * 1.35 : 1.35 - 0.35 * easeOutCubic(clamp01((ea - 0.05) / 0.1));
    if (ba >= 0) {
      for (let q = 0; q < 4; q += 1) {
        const dir = (q % 2) * 2 - 1;
        const vx = dir * (1.6 + q * 0.6) + e.lean * 3;
        const vy = 1.0 + ((q * 3 + e.slot) % 4) * 0.8;
        let cy = e.h * (0.2 + q * 0.2) + vy * ba - 9 * ba * ba;
        if (cy < 0.05) cy = 0.05;
        chip(ex + vx * ba, cy, ez + (q - 1.5) * 0.6 * ba, (0.22 + q * 0.07) * (0.6 + e.h * 0.18), ba * (10 + q * 3) + e.ph, 1 - smoothstep(0.4, 0.85, ba), 1.2 * Math.exp(-ba * 4) + 0.2);
      }
    }
    const shat = clamp01(ba / 0.4); // r9 v7: breaks and melts (sinks, narrows, clears) instead of popping
    if (shat >= 1) {
      b.hide(e.slot);
      continue;
    }
    const heat = Math.exp(-ea * 6) * 1.3 + 0.25 + (ba >= 0 ? 0.8 * (1 - shat) : 0);
    b.set(e.slot, ex, -shat * 0.4 * e.h, ez, e.w * (0.5 + 0.5 * Math.min(1, grow)) * (1 - shat * 0.35), e.h * grow * (1 - shat * 0.2), e.lean * Math.min(1, grow), 1 - Math.pow(shat, 1.4), heat);
    if (ea < 0.25 && rg < r9Glints.count) {
      r9Glints.set(rg++, ex - Math.sin(e.lean) * e.h * grow, e.h * grow * 0.95, ez + 0.05, 0.6, 0.6, time * 4, (1 - ea / 0.25) * 1.2, 0.9); // tip glint as it arrives
    }
    if (ea < 0.4 && pg < r9Puff.count) {
      const pa = ea / 0.4;
      r9Puff.set(pg++, ex, 0.15 + pa * 0.4, ez, (0.8 + pa * 1.4) * (0.6 + e.h * 0.2), 0.5 + pa * 0.7, e.ph + pa, 0.45 * smoothstep(0, 0.03, ea) * Math.pow(1 - pa, 1.4));
    }
  }
  for (const b of r9EruptTex) b.commit();
  // r9 v6 spires (owner: "a vertical eruption of sharp crystal spikes, irregular, staggered, overshoot"): the single sharp
  // shard still stands up round the contact in two staggered waves (2 frames to a 1.45 overshoot), leaning outward, then
  // breaks into chips and glints.
  r9Spires.mesh.visible = false; // r9 v8: the standing spires go too (radiating spikes instead)
  for (let k = 0; k < r9SpireLayout.length; k += 1) {
    const e = r9SpireLayout[k]!;
    const ea = r9 && active ? ia - e.delay : -1;
    const ba = ia - e.brk;
    if (ea < 0 || ba > 0.9) {
      r9Spires.hide(k);
      continue;
    }
    const ex = r9Contact.x + 0.3 + e.dx;
    const ez = TARGET.z + e.dz;
    const grow = ea < 0.035 ? (ea / 0.035) * 1.45 : 1.45 - 0.45 * easeOutCubic(clamp01((ea - 0.035) / 0.12));
    if (ba >= 0) {
      for (let q = 0; q < 3; q += 1) {
        const dir = (q % 2) * 2 - 1;
        const vx = dir * (1.3 + q * 0.6) + e.lean * 4;
        let cy = e.h * (0.3 + q * 0.25) + (1.4 + q * 0.7) * ba - 9 * ba * ba;
        if (cy < 0.05) cy = 0.05;
        chip(ex + vx * ba, cy, ez + (q - 1) * 0.5 * ba, 0.2 + q * 0.07, ba * (11 + q * 3) + e.ph, 1 - smoothstep(0.4, 0.85, ba), 1.2 * Math.exp(-ba * 4) + 0.2);
      }
    }
    const shat = clamp01(ba / 0.35); // r9 v7: breaks and melts instead of popping
    if (shat >= 1) {
      r9Spires.hide(k);
      continue;
    }
    const heat = Math.exp(-ea * 7) * 1.5 + 0.3 + (ba >= 0 ? 0.9 * (1 - shat) : 0);
    r9Spires.set(k, ex, -0.12 * e.h - shat * 0.4 * e.h, ez, e.h * (0.85 + 0.15 * Math.min(1, grow)) * (1 - shat * 0.35), e.h * grow * (1 - shat * 0.2), e.lean * Math.min(1, grow), 1 - Math.pow(shat, 1.4), heat);
    if (ea < 0.2 && rg < r9Glints.count) {
      const gy = e.h * grow * 0.86;
      r9Glints.set(rg++, ex - Math.sin(e.lean) * gy, gy, ez + 0.05, 0.7, 0.7, time * 4, (1 - ea / 0.2) * 1.3, 1.0); // the tip glints as it shoots up
    }
  }
  r9Spires.commit();
  // r9 v6 spray (owner: "radial shards inside the peak flash; denser, brighter shards with glints and motion streaks"):
  // 48 library shards laid radially inside the flash through the hit-stop (the peak shows crystal shapes), then flung
  // out fast with a stretch along their flight that shortens as they slow; every fourth one carries a glint.
  for (const b of r9Spray) {
    b.mesh.visible = r9;
    for (let i = 0; i < b.count; i += 1) b.hide(i);
  }
  if (r9 && active && ia >= 0 && ia < 0.6) {
    for (let k = 0; k < 48; k += 1) {
      const ang = (k / 48) * Math.PI * 2 + Math.sin(k * 5.3) * 0.12;
      const r0 = (0.45 + ((k * 7) % 11) / 11 * 1.5) * R9_AOE_K;
      const sp = (6 + ((k * 13) % 9) * 1.3) * R9_AOE_K; // r9 v9: flung as far as the ring
      const d = r0 + (sp * (1 - Math.exp(-ia * 7))) / 7;
      const drop = 2.2 * ia * ia;
      v1.copy(r9Contact).addScaledVector(camRight, Math.cos(ang) * d).addScaledVector(camUp, Math.sin(ang) * d * 0.85 - drop);
      const sz = (0.32 + ((k * 5) % 7) * 0.07) * (1 + 0.6 * Math.exp(-ia * 10)) * 1.35; // r9 v7: big crystal spikes inside the peak (v9: 1.35x)
      const stretch = 1 + 2.4 * Math.exp(-ia * 9);
      const al = 1 - smoothstep(0.3, 0.6, ia);
      r9Spray[k % 3]!.set(Math.floor(k / 3), v1.x, v1.y, v1.z, sz * 0.5, sz * stretch, ang - Math.PI / 2, al, ia < 0.05 ? 0.06 : 0.3 * Math.exp(-ia * 5) + 0.2); // r9 v7: cold mid-blue facets in the peak, so the spikes read against the white core
      if (k % 4 === 0 && rg < r9Glints.count) {
        const tw = 0.5 + 0.5 * Math.sin(time * 37 + k);
        r9Glints.set(rg++, v1.x, v1.y, v1.z, 0.3 + tw * 0.25, 0.3 + tw * 0.25, time * 3 + k, al * (0.6 + 0.6 * tw), 0.9);
      }
    }
  }
  for (const b of r9Spray) b.commit();
  // r9 v8 radiating burst (replaces the vertical eruption cards): 26 sharp frost spikes shoot out of the contact in every
  // direction (staggered in three beats, tip outward, the still's own alpha edge so no card shows), hold through the
  // hit-stop, then fly on, break and fade by ~0.45 s; a glint rides each tip as it arrives. A soft round bloom and the hot
  // core flare sit in the middle.
  for (const b of r9Rad) {
    b.mesh.visible = r9;
    for (let i = 0; i < b.count; i += 1) b.hide(i);
  }
  if (r9 && active && ia >= 0 && ia < 0.5) {
    for (let k = 0; k < 26; k += 1) {
      const ang = (k / 26) * Math.PI * 2 + Math.sin(k * 4.3) * 0.13;
      const beat = (k * 5) % 3; // three staggered waves
      const a = ia - beat * 0.014;
      if (a < 0) continue;
      const L = (1.5 + ((k * 7) % 5) * 0.42 + (beat === 0 ? 0.6 : 0)) * R9_AOE_K; // r9 v9: the burst scales with the AoE
      const grow = easeOutExpo(clamp01(a / 0.07));
      const len = L * (0.25 + 0.75 * grow);
      const flyOut = a > 0.1 ? (a - 0.1) * (4 + (k % 3)) * R9_AOE_K : 0;
      const d = 0.3 + len * 0.5 + flyOut;
      const brk = clamp01((a - 0.16) / 0.3);
      v1.copy(r9Contact).addScaledVector(camRight, Math.cos(ang) * d).addScaledVector(camUp, Math.sin(ang) * d * 0.88 - (a > 0.1 ? 2.5 * (a - 0.1) * (a - 0.1) : 0));
      const w = len * 0.3 * (1 - brk * 0.5);
      r9Rad[k % 2]!.set(Math.floor(k / 2), v1.x, v1.y, v1.z, w, len * (1 - brk * 0.3), ang - Math.PI / 2, Math.pow(1 - brk, 1.3) * smoothstep(0, 0.012, a), sinceImpact < 0.05 ? 0.25 : 0.9 * Math.exp(-a * 6) + 0.25);
      if (a < 0.2) {
        v1.copy(r9Contact).addScaledVector(camRight, Math.cos(ang) * (0.3 + len + flyOut)).addScaledVector(camUp, Math.sin(ang) * (0.3 + len + flyOut) * 0.88);
        const g9 = 0.5 + 0.5 * Math.sin(time * 41 + k * 1.3);
        twinkle(v1.x, v1.y, v1.z, 0.35 + g9 * 0.35, 0.35 + g9 * 0.35, k, (1 - a / 0.2) * (0.6 + 0.6 * g9), 1.2);
      }
    }
  }
  for (const b of r9Rad) b.commit();
  if (r9 && active && ia >= 0 && ia < 0.3) {
    r9Bloom.visible = true;
    billboard(r9Bloom, r9Contact, 5.5 + easeOutCubic(clamp01(ia / 0.25)) * 4.0); // r9 v9: a little wider
    (r9BloomMat.uniforms.uI as THREE.IUniform).value = (sinceImpact < 0.05 ? 0.75 : 1.0) * Math.exp(-ia * 8) * smoothstep(0, 0.01, ia + 0.005);
  }
  if (r9 && active && ia >= FREEZE_AT && ia < frozenSpan + 0.3) {
    // r9 v5 after-power: cold mist rising off the frozen foe and glints lingering on the ice (judges: "dim, no glint").
    const hold = smoothstep(FREEZE_AT, FREEZE_AT + 0.3, ia) * (1 - smoothstep(frozenSpan - 0.1, frozenSpan + 0.3, ia));
    for (let k = 0; k < 7 && pg < r9Puff.count; k += 1) {
      const a = (time * 0.35 + k / 7) % 1;
      const ox = Math.sin(k * 2.3) * 0.7;
      r9Puff.set(pg++, chestNow.x + ox + Math.sin(a * 3 + k) * 0.15, 0.4 + a * 2.4, TARGET.z + Math.cos(k * 1.7) * 0.4, 0.8 + a * 0.9, 1.0 + a * 1.1, k + a, 0.22 * Math.sin(a * Math.PI) * hold);
    }
    for (let k = 0; k < 9 && rg < r9Glints.count; k += 1) {
      const tw = Math.max(0, Math.sin(time * (3 + (k % 4) * 1.3) + k * 2.2));
      r9Glints.set(rg++, chestNow.x + Math.sin(k * 3.1) * 0.75, 0.5 + ((k * 7) % 9) * 0.22, TARGET.z + 0.6, 0.28 + tw * 0.34, 0.28 + tw * 0.34, time, Math.pow(tw, 4) * hold * 1.2, 0.8);
    }
  }
  const on = (a: number, life: number): boolean => ia >= a && ia < a + life;
  backing.set(0, chestNow.x, CHEST.y, CHEST.z + 0.3, 4.2, 3.4, 0.4, ia >= stick && ia < stick + 0.9 ? 0.7 * (1 - smoothstep(stick + 0.4, stick + 0.9, ia)) : 0);
  // Round 8: dark ice backing behind the contact burst so it reads as a shape, not a white blob.
  v1.copy(CHEST).addScaledVector(lanceTo, -0.6);
  backing.set(1, v1.x, v1.y, v1.z + 0.3, 2.6, 2.2, 0.9, ia >= 0 && ia < 0.4 ? 0.65 * (1 - smoothstep(0.15, 0.4, ia)) : 0);
  backing.commit();
  bigBurst.visible = on(stick, 1.0);
  if (bigBurst.visible) {
    const ba = ia - stick;
    billboard(bigBurst, r9 ? r9Contact : chestNow, r9 ? 3.4 + easeOutExpo(clamp01(ba / 0.25)) * 3.0 : 2.6 + clamp01(ba / 0.3) * 0.7);
    // r9 v4: a big HDR ice burst behind the shatter (was a pale 0.4 support).
    (fbBig.mat.uniforms.uCap as THREE.IUniform).value = r9 ? 0.85 : 0.9; // r9 v5: less soft sphere, more shape
    (fbBig.mat.uniforms.uTint as THREE.IUniform).value.set(r9 ? "#5fb4ff" : "#9fdcff"); // r9 v7: the outer halo of the gradient is blue
    (fbBig.mat.uniforms.uMono as THREE.IUniform).value = r9 ? 0.6 : 0;
    (fbBig.mat.uniforms.uBoost as THREE.IUniform).value = r9 ? 1.5 : 0.85;
    const bI = r9 ? smoothstep(0.0, 0.03, ba) * 0.42 : smoothstep(0.0, 0.05, ba) * 0.85;
    fbBig.at(Math.max(0, ba), ba < 0 ? 0 : bI * (r9 ? 1 - smoothstep(0.015, 0.09, ba) : 1 - smoothstep(0.35, 0.8, ba)), r9 ? 3 : 2); // r9 v4: gone by 0.24 s so the foe reads again
  }
  // r9 accent: the lance breaks on contact (fl-shatter), its burst point placed on the contact, the clip's own shaft
  // dissolving from the tip back (a sweeping plane, as in the Firefly variant).
  r9ShatterQ.visible = r9 && ia >= 0 && ia < 1.2;
  if (r9ShatterQ.visible) {
    lanceTo.subVectors(CHEST, handAnchor).normalize();
    r9Contact.copy(CHEST).addScaledVector(lanceTo, -R9_CONTACT_BACK);
    const wImp = R9_SHATTER_SIZE * r9Shatter.meta.aspect;
    billboard(r9ShatterQ, r9At.copy(r9Contact).addScaledVector(camRight, -(FF_SHATTER_U - 0.5) * wImp), R9_SHATTER_SIZE, 0, r9Shatter.meta.aspect);
    const back = 1.8 - 1.4 * smoothstep(0.03, 0.25, ia); // only the broken head of the clip's shaft, no shaft back to the caster
    (r9Shatter.mat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, lanceTo.dot(r9Contact) - back);
    // r9 v7 (judges: "a flat white disc for 1–3 frames"): the blast body stays bright but under the bloom threshold and
    // cold (blue at its rim, cyan inside); the white heat lives only in the starburst core flares on the contact.
    (r9Shatter.mat.uniforms.uCap as THREE.IUniform).value = 1.0;
    (r9Shatter.mat.uniforms.uBoost as THREE.IUniform).value = 1.45;
    (r9Shatter.mat.uniforms.uMono as THREE.IUniform).value = 0.9;
    const pk = sinceImpact >= 0 && sinceImpact < 0.05; // the 3 peak frames: deeper blue, less stacking on the core
    (r9Shatter.mat.uniforms.uTint as THREE.IUniform).value.set(pk ? "#4aa2ff" : "#6fc0ff");
    r9Shatter.at(ia + 0.15, (pk ? 0.5 : 1) * Math.min(1, 0.8 + ia * 6) * (1 - 0.75 * smoothstep(0.02, 0.1, ia)) * (1 - smoothstep(0.55, 1.2, ia)), FF_IMPACT_RATE);
  }
  // r9 v2 hit frame (judges: "no hit frame"): one compact accent on the contact point — a white-blue glint starburst held
  // through the hit-stop (5 frames at ia = 0) and 2 frames after, a crystal shock ring (≤ 0.9) and a radial glint spray.
  // No full-screen flash: the core is ≈1.3 m and capped at 0.9 a channel, mostly blue.
  r9Contact.copy(CHEST).addScaledVector(lanceTo, -R9_CONTACT_BACK);
  r9CoreQ.visible = false; // r9 v3: the radial ice-impact disc is replaced by r9Burst (irregular ice-ground-impact clip)
  r9BurstQ.visible = r9 && ia >= 0 && ia < 0.4;
  if (r9BurstQ.visible) {
    // The flash: the clip's bright first frames held 3 real frames through the hit-stop (sinceImpact runs in real time),
    // then the irregular shard burst opens and fades by 0.36 s. Capped at 0.9 a channel, mostly blue: no white screen.
    const flash = sinceImpact >= 0 && sinceImpact < 0.05 ? 1 : 0;
    // r9 v4: 2.4× larger, HDR on the first frames (the blast peak), then the shard ring opening wide.
    billboard(r9BurstQ, r9Contact, (flash > 0 ? 3.0 : 6.0) + easeOutCubic(clamp01(ia / 0.22)) * 6.0, 0.6); // r9 v9: the shard ring opens with the AoE // r9 v5: a smaller soft core, a wider shard ring
    (r9Burst.mat.uniforms.uCap as THREE.IUniform).value = flash > 0 ? 0.95 : 1.0; // r9 v7: the starburst flares carry the white
    (r9Burst.mat.uniforms.uBoost as THREE.IUniform).value = 1.5;
    (r9Burst.mat.uniforms.uMono as THREE.IUniform).value = 0.75;
    (r9Burst.mat.uniforms.uTint as THREE.IUniform).value.set(flash > 0 ? "#a6dcff" : "#8fd0ff");
    r9Burst.at(flash > 0 ? 0.0 : 0.04 + ia * 0.9, (1 - smoothstep(0.015, 0.09, ia)), 2.4); // r9 v5: the foe reads again within ~10 frames
  }
  if (r9 && ia >= 0 && ia < 0.7) {
    // Ground shock: frost-dust puffs racing out along the floor from under the contact (uneven radii and beats), and a
    // radial frost-dust puff in the air round the contact.
    for (let k = 0; k < 30 && pg < r9Puff.count; k += 1) {
      const a = ia - ((k * 3) % 4) * 0.012;
      if (a < 0) continue;
      const ang = (k / 30) * Math.PI * 2 + Math.sin(k * 5.1) * 0.2;
      // r9 v9: frost dust rolling out with the ring front, to the edge of the damage area
      const rr = r9RingR(a) * (0.82 + ((k * 7) % 5) * 0.04);
      const sz = 1.1 + a * 4.0;
      r9Puff.set(pg++, r9Contact.x + Math.cos(ang) * rr, 0.14 + a * 0.35, TARGET.z + Math.sin(ang) * rr * 0.92, sz * 1.4, sz * 0.55, ang, 0.4 * smoothstep(0, 0.02, a) * Math.pow(1 - clamp01(a / 0.7), 1.5));
    }
    for (let k = 0; k < 8 && pg < r9Puff.count; k += 1) {
      const a = ia - (k % 3) * 0.01;
      if (a < 0 || a > 0.5) continue;
      const ang = k * 0.785 + 0.4 + Math.sin(k * 2.7) * 0.3;
      const rr = easeOutExpo(clamp01(a / 0.3)) * (0.9 + (k % 3) * 0.3);
      v1.copy(r9Contact).addScaledVector(camRight, Math.cos(ang) * rr).addScaledVector(camUp, Math.sin(ang) * rr * 0.8);
      const sz = 0.5 + a * 1.6;
      r9Puff.set(pg++, v1.x, v1.y, v1.z, sz, sz * 0.8, ang + a, 0.34 * smoothstep(0, 0.02, a) * Math.pow(1 - a / 0.5, 1.5));
    }
  }
  if (r9CoreQ.visible) {
    billboard(r9CoreQ, r9Contact, 1.5 + 0.5 * easeOutCubic(clamp01(ia / 0.06)), 0.35);
    r9Core.at(0.12 + ia * 1.5, 1.0 * (1 - smoothstep(0.04, 0.16, ia)), 1); // an early, compact frame: bright core, shards round it
  }
  r9ShockQ.visible = false; // r9 v3: no ice-ring-burst spike ring at the impact
  if (r9ShockQ.visible) {
    billboard(r9ShockQ, r9Contact, 0.9 + easeOutExpo(clamp01(ia / 0.26)) * 2.6, 0.2);
    r9Shock.at(0.5 + ia * 2.5, 0.9 * (1 - smoothstep(0.12, 0.32, ia)), 1);
  }
  if (r9 && ia >= 0 && ia < 0.3) {
    for (let k = 0; k < 16 && rg < r9Glints.count; k += 1) {
      const ang = (k / 16) * Math.PI * 2 + Math.sin(k * 4.7) * 0.3;
      const sp = 2.5 + ((k * 13) % 7) * 0.7;
      const d = sp * (1 - Math.exp(-ia * 9)) / 9 * 3;
      v1.copy(r9Contact).addScaledVector(camRight, Math.cos(ang) * d).addScaledVector(camUp, Math.sin(ang) * d * 0.85);
      const stretch = 0.14 + 0.5 * Math.exp(-ia * 12); // streaks along the spray, shortening as they slow
      r9Glints.set(rg++, v1.x, v1.y, v1.z, 0.14, stretch, ang - Math.PI / 2, (1 - smoothstep(0.12, 0.3, ia)) * 1.0, 0.6);
    }
  }
  r9Crack.visible = false; // r9 v3: the thin ice-crack sigil is replaced by painted rime
  // r9 v7 (judges: "streaky blue ground stamps"): the rime patches and the frost-path patches are off; one radial
  // frost-crack decal (library d2-cracks-radial + its glow) opens from the contact, holds, then dissolves with the thaw.
  // r9 v8 (owner: the cracks read as thin lightning): wide tapered frost veins (library impact-crack-b, pale cyan by
  // luminance) and their soft glow open from the contact, then thaw away gradually through noise.
  r9Cracks.visible = r9CrackGlow.visible = false;
  r9Veins.visible = r9VeinGlow.visible = r9 && ia >= 0 && t < T.end;
  if (r9Veins.visible) {
    const gr = (r9RingR(ia) / R9_AOE_R) * 1.25; // r9 v9: the veins open under the ring front
    const dis = smoothstep(frozenSpan - 0.2, frozenSpan + 2.0, ia) * 1.15;
    const vs = R9_AOE_R * 2.15; // r9 v9: across the whole damage disc (v8 5.6 m)
    for (const [m, mat, y, sc] of [[r9Veins, r9VeinsMat, 0.052, vs], [r9VeinGlow, r9VeinGlowMat, 0.047, vs * 1.08]] as const) {
      m.position.set(r9Contact.x, y, TARGET.z);
      m.rotation.z = 0.5;
      m.scale.set(sc, sc * 0.9, 1);
      (mat.uniforms.uR as THREE.IUniform).value = gr;
      (mat.uniforms.uD as THREE.IUniform).value = dis;
    }
    (r9VeinsMat.uniforms.uI as THREE.IUniform).value = 0.8 - 0.3 * smoothstep(0.3, 1.4, ia); // r9 v9: dimmer over the wide disc
    (r9VeinGlowMat.uniforms.uI as THREE.IUniform).value = 0.35 + 0.45 * Math.exp(-ia * 2.5);
  }
  // r9 v9: the frost disc over the whole damage area, swept out under the ring front, thawing away slowly.
  for (const r of R9_AOE_RIME) {
    const ra = ia - r.d;
    r.mesh.visible = r9 && active && ra >= 0 && ia < frozenSpan + 2.2;
    if (!r.mesh.visible) continue;
    r.mesh.position.set(r9Contact.x + r.dx, r.mesh.position.y, TARGET.z + r.dz);
    const rs = r.s * R9_AOE_R * (0.12 + 0.88 * (r9RingR(ra) / R9_AOE_R));
    r.mesh.scale.set(rs, rs * 0.92, 1);
    r.mesh.rotation.z = r.rot;
    (r.mat.uniforms.uI as THREE.IUniform).value = (r.d === 0 ? 0.85 : 0.5) * smoothstep(0, 0.05, ra) * (1 - smoothstep(frozenSpan - 0.2, frozenSpan + 2.2, ia));
    (r.mat.uniforms.uGlow as THREE.IUniform).value = Math.exp(-ra * 2.5) * 0.7 + 0.15;
  }
  r9Cracks.visible = r9CrackGlow.visible = false;
  if (r9Cracks.visible) {
    const gr = easeOutExpo(clamp01(ia / 0.22)) * 1.25;
    const dis = smoothstep(frozenSpan - 0.2, frozenSpan + 1.4, ia) * 1.1;
    const cw = 5.0;
    for (const [m, mat, y] of [[r9Cracks, r9CracksMat, 0.05], [r9CrackGlow, r9CrackGlowMat, 0.045]] as const) {
      m.position.set(r9Contact.x + 0.5, y, TARGET.z + 0.1);
      m.rotation.z = 0.35;
      m.scale.set(cw, cw * 0.9, 1);
      (mat.uniforms.uR as THREE.IUniform).value = gr;
      (mat.uniforms.uD as THREE.IUniform).value = dis;
    }
    (r9CracksMat.uniforms.uI as THREE.IUniform).value = 0.75 - 0.25 * smoothstep(0.3, 1.2, ia);
    (r9CrackGlowMat.uniforms.uI as THREE.IUniform).value = 0.3 + 0.7 * Math.exp(-ia * 2.5);
  }
  for (const r of R9_RIME) {
    const ra = ia - r.d;
    r.mesh.visible = false;
    if (!r.mesh.visible) continue;
    r.mesh.position.set(TARGET.x + r.dx, r.mesh.position.y, TARGET.z + r.dz);
    const rs = r.s * (0.35 + 0.65 * easeOutExpo(clamp01(ra / 0.18)));
    r.mesh.scale.set(rs, rs * 0.85, 1);
    r.mesh.rotation.z = r.rot;
    (r.mat.uniforms.uI as THREE.IUniform).value = 0.6 * smoothstep(0, 0.04, ra) * (1 - smoothstep(frozenSpan, frozenSpan + 1.0, ia));
    (r.mat.uniforms.uGlow as THREE.IUniform).value = Math.exp(-ra * 3) * 1.2 + 0.25;
    for (let q = 0; q < 4 && rg < r9Glints.count; q += 1) {
      const tw = Math.max(0, Math.sin(time * (4 + q * 1.7) + r.rot * 5 + q * 2.4));
      const fade = 1 - smoothstep(frozenSpan, frozenSpan + 1.0, ia);
      r9Glints.set(rg++, TARGET.x + r.dx + Math.cos(q * 2.1 + r.rot) * rs * 0.3, 0.07, TARGET.z + r.dz + Math.sin(q * 2.1 + r.rot) * rs * 0.22, 0.16 + tw * 0.16, 0.16 + tw * 0.16, 0, Math.pow(tw, 3) * fade * 0.85, 0.4);
    }
  }
  // Frost scar: rime patches where the lance passed, each spreading in 0.1 s, fading over 0.9 s, glinting.
  for (const sc of R9_SCAR) {
    const at = T.release + (T.impact - T.release) * Math.pow(sc.f, 1 / PE) + 0.02;
    const a = active ? t - at : -1;
    sc.mesh.visible = false; // r9 v7: no frost stamps along the path either (the wake's motes and shards carry it)
    if (!sc.mesh.visible) continue;
    const px = handAnchor.x + (CHEST.x - R9_CONTACT_BACK - handAnchor.x) * sc.f;
    sc.mesh.position.set(px, sc.mesh.position.y, HERO.z + (TARGET.z - HERO.z) * sc.f + sc.z);
    const ss = sc.s * (0.4 + 0.6 * easeOutCubic(clamp01(a / 0.1)));
    sc.mesh.scale.set(ss * 1.2, ss * 0.75, 1);
    sc.mesh.rotation.z = Math.PI + Math.sin(sc.rot) * 0.4; // the puff's own shape, turned a little per patch
    (sc.mat.uniforms.uI as THREE.IUniform).value = 0.3 * smoothstep(0, 0.03, a) * (1 - smoothstep(0.3, 0.9, a));
    (sc.mat.uniforms.uGlow as THREE.IUniform).value = Math.exp(-a * 5) * 1.3 + 0.2;
    if (rg < r9Glints.count - 1) {
      const tw = Math.max(0, Math.sin(time * 9 + sc.rot * 3));
      r9Glints.set(rg++, px + Math.sin(sc.rot) * 0.3, 0.08, sc.mesh.position.z, 0.16 + tw * 0.12, 0.16 + tw * 0.12, 0, Math.pow(tw, 2) * (1 - a), 0.4);
    }
  }
  if (r9Crack.visible) {
    // Ground anchor: the crack spreads in 0.12 s under the contact, pale, then fades out through the thaw.
    r9Crack.position.set(CHEST.x - 0.3, 0.045, TARGET.z);
    const cs = 1.2 + easeOutExpo(clamp01(ia / 0.12)) * 2.6;
    r9Crack.scale.set(cs, cs * 0.9, 1);
    r9Crack.rotation.z = 0.4;
    (r9CrackMat.uniforms.uI as THREE.IUniform).value = (0.55 * Math.exp(-ia * 4) + 0.3) * smoothstep(0, 0.03, ia + 0.01) * (1 - smoothstep(frozenSpan - 0.3, frozenSpan + 0.6, ia));
  }
  const thawA = ia - frozenSpan;
  impactBurst.visible = on(0, 1.2) || (thawA >= 0 && thawA < 0.8);
  if (impactBurst.visible && thawA >= 0) {
    billboard(impactBurst, v1.set(chestNow.x, 1.1, TARGET.z), 2.0, 1.1);
    fbImpact.at(thawA, smoothstep(0.0, 0.05, thawA) * (r9 ? 0.4 : 0.75) * (1 - smoothstep(0.35, 0.8, thawA)), 2.2); // r9 v2: a soft crumble, not a pop
  } else if (impactBurst.visible && r9) {
    impactBurst.visible = false; // r9: the shatter replaces the round-8 contact burst (one accent)
  } else if (impactBurst.visible) {
    billboard(impactBurst, v1.copy(CHEST).addScaledVector(lanceTo, -0.6), 1.3, 0.4); // round 7: at the contact point, not over the sliding foe
    fbImpact.at(Math.max(0, ia - 0.03), smoothstep(0.03, 0.08, ia) * 0.8 * (1 - smoothstep(0.25, 0.6, ia)), 2.2);
  }
  rays.visible = r9 ? on(0, 0.42) : on(STICK, 0.6); // r9 v4: the light-ray burst is back (kit sample's god-ray streaks)
  if (rays.visible && r9) {
    billboard(rays, r9Contact, 8.0 + easeOutExpo(clamp01(ia / 0.2)) * 7.0, 0.3); // r9 v5: rays reach well past the ring
    (fbRays.mat.uniforms.uCap as THREE.IUniform).value = 1.12;
    (fbRays.mat.uniforms.uBoost as THREE.IUniform).value = 1.7;
    (fbRays.mat.uniforms.uTint as THREE.IUniform).value.set("#bfe6ff");
    fbRays.at(ia * 1.6, (1 - smoothstep(0.0, 0.085, ia)) * (sinceImpact < 0.05 ? 0.65 : 1), 2.5); // r9 v5: big streaks through the peak, gone ~10 frames after it (no white veil)
  } else if (rays.visible) {
    billboard(rays, chestNow, 6.0);
    fbRays.at(Math.max(0, ia - STICK), ia < STICK ? 0 : smoothstep(STICK, STICK + 0.04, ia) * (1 - smoothstep(STICK + 0.12, STICK + 0.5, ia)), 2.5);
  }
  groundImpact.visible = !r9 && on(0.05, 1.55); // r9: no seal-like rings stacked under the foe
  if (groundImpact.visible) {
    groundImpact.position.set(TARGET.x, 0.05, TARGET.z);
    groundImpact.scale.setScalar(5.5);
    fbGround.at(ia - 0.05, smoothstep(0.05, 0.13, ia) * 0.8 * (1 - smoothstep(0.8, 1.6, ia)), 2);
  }
  groundRing.visible = !r9 && on(0.05, 0.55); // r9: the spiked ring-burst stays off; the v4 shockwave ring below replaces it
  r9ShockRing.visible = r9 && on(0, 0.8);
  // r9 v7 (judges: "the ring crops at the right edge and lingers"): a smaller front that stays inside the frame.
  const ringAt = (a: number): number => (r9 ? r9RingR(a) : 1.0 + easeOutExpo(clamp01(a / 0.45)) * 5.2); // r9 v9: the AoE sweep out to R9_AOE_R (8.5 m; v8 4.6 m)
  const ringR = ringAt(ia);
  /** r9 v7: full through the first expansion (≈0.12 s), then it dims fast. */
  const ringFade = r9 ? (ia < 0.24 ? 1 : Math.exp(-(ia - 0.24) * 4.6)) : ia < 0.14 ? 1 : Math.exp(-(ia - 0.14) * 6.5); // r9 v9: full through the wider sweep
  if (r9ShockRing.visible) {
    // r9 v4: a large frost-energy shockwave racing out along the floor from under the contact (to ~12 m across).
    // r9 v5 (judges: "uniform, even-width, turns grey"): uneven band, a cold cyan rim kept to the end (fading by light,
    // never by turning grey), breaking into mist puffs along its edge.
    r9ShockRing.position.set(r9Contact.x, 0.07, TARGET.z);
    r9ShockRing.scale.set(ringR, 1, ringR * 0.92);
    r9ShockRing.rotation.y = 0.6;
    (r9ShockRingFb.mat.uniforms.uUOff as THREE.IUniform).value = ia * 1.2;
    (r9ShockRingFb.mat.uniforms.uMono as THREE.IUniform).value = 0.7; // no lavender cast: cold cyan only
    (r9ShockRingFb.mat.uniforms.uTint as THREE.IUniform).value.set("#9fdcff");
    (r9ShockRingFb.mat.uniforms.uBoost as THREE.IUniform).value = 1.7; // r9 v9: the wide band stays cold cyan, not white
    (r9ShockRingFb.mat.uniforms.uCap as THREE.IUniform).value = 0.95;
    r9ShockRingFb.at(time, smoothstep(0.0, 0.02, ia) * ringFade); // the inner frost band
  }
  // r9 v8 leading edge: a thin bright band riding the ring's outer edge through the first expansion (~0.12 s).
  r9Edge.visible = r9 && ia >= 0 && ia < 0.42;
  if (r9Edge.visible) {
    r9Edge.position.set(r9Contact.x, 0.075, TARGET.z);
    r9Edge.scale.set(ringR * 1.01, 1, ringR * 0.92 * 1.01);
    r9Edge.rotation.y = 1.3;
    (r9EdgeFb.mat.uniforms.uUOff as THREE.IUniform).value = ia * 2.0;
    r9EdgeFb.at(time, smoothstep(0.0, 0.015, ia) * (ia < 0.2 ? 1 : Math.exp(-(ia - 0.2) * 12))); // r9 v9: the bright front rides the whole sweep
  }
  // r9 v7: a second, fainter ring follows 0.07 s later and fades as it opens (layered: band, glitter rim, echo ring).
  const ia2 = ia - (r9 ? 0.11 : 0.07); // r9 v9: a second outer frost wave a few frames behind the first
  r9Shock2.visible = r9 && ia2 >= 0 && ia2 < 0.65;
  if (r9 && r9Shock2.visible) {
    const rr6 = ringAt(ia2) * 1.1;
    r9Shock2.position.set(r9Contact.x, 0.072, TARGET.z);
    r9Shock2.scale.set(rr6, 1, rr6 * 0.92);
    r9Shock2.rotation.y = 2.1;
    (r9Shock2Fb.mat.uniforms.uUOff as THREE.IUniform).value = -ia * 0.8;
    (r9Shock2Fb.mat.uniforms.uMono as THREE.IUniform).value = 0.9;
    (r9Shock2Fb.mat.uniforms.uBoost as THREE.IUniform).value = 2.8;
    (r9Shock2Fb.mat.uniforms.uCap as THREE.IUniform).value = 1.0;
    r9Shock2Fb.at(time, 0.55 * smoothstep(0.0, 0.03, ia2) * Math.pow(1 - smoothstep(0.08, 0.6, ia2), 1.4));
  }
  // Inner energy: the ground-impact clip flat on the floor inside the ring (light and shards), gone by 0.4 s.
  r9Inner.visible = r9 && ia >= 0 && ia < 0.5;
  if (r9Inner.visible) {
    r9Inner.position.set(r9Contact.x + 0.2, 0.06, TARGET.z);
    const is = 3.2 + easeOutExpo(clamp01(ia / 0.4)) * (R9_AOE_R * 1.7 - 3.2); // r9 v9: fills the AoE disc
    r9Inner.scale.set(is, is * 0.92, 1);
    r9Inner.rotation.z = 0.4;
    r9InnerFb.at(0.05 + ia * 1.2, 0.26 * smoothstep(0, 0.02, ia) * (1 - smoothstep(0.08, 0.38, ia)), 1); // r9 v8: dimmer, so the bigger ring does not fill with white
  }
  if (r9 && ia >= 0 && ia < 0.6) {
    // r9 v7 glitter rim: glints riding the ring's leading edge, twinkling at their own beats, dimming with the band.
    for (let k = 0; k < 56 && rg < r9Glints.count; k += 1) {
      const ang = (k / 56) * Math.PI * 2 + Math.sin(k * 3.7) * 0.08 + 0.6;
      const tw = Math.max(0, Math.sin(time * (19 + (k % 5) * 4) + k * 2.3));
      r9Glints.set(rg++, r9Contact.x + Math.cos(ang) * ringR * 1.0, 0.12, TARGET.z + Math.sin(ang) * ringR * 0.92, 0.2 + tw * 0.26, 0.2 + tw * 0.26, k, ringFade * smoothstep(0, 0.03, ia) * (0.45 + 0.75 * Math.pow(tw, 2)), 0.8);
    }
  }
  if (r9 && ia >= 0.04 && ia < 0.75) {
    // Debris kicked up along the ring's edge, and the ring breaking into mist as it fades.
    for (let k = 0; k < 18 && pg < r9Puff.count; k += 1) {
      const ang = (k / 18) * Math.PI * 2 + Math.sin(k * 3.3) * 0.2;
      const rr = ringR * (0.92 + Math.sin(k * 5.7) * 0.06);
      const pa = clamp01((ia - 0.04) / 0.7);
      const sz = 0.7 + pa * 1.8;
      r9Puff.set(pg++, r9Contact.x + Math.cos(ang + 0.6) * rr, 0.15 + pa * 0.5, TARGET.z + Math.sin(ang + 0.6) * rr * 0.92, sz * 1.4, sz * 0.6, ang, 0.42 * smoothstep(0, 0.06, ia - 0.04) * Math.sin(pa * Math.PI) * (0.45 + 0.55 * ringFade));
    }
    for (let k = 0; k < 16; k += 1) {
      const ang = (k / 16) * Math.PI * 2 + Math.sin(k * 7.1) * 0.25;
      const born = 0.04 + (k % 5) * 0.035;
      const ca = ia - born;
      if (ca < 0 || ca > 0.5) continue;
      const rr = ringAt(born) + ca * 0.8;
      const cy = Math.max(0.05, 0.1 + (2.6 + (k % 3)) * ca - 9 * ca * ca);
      chip(r9Contact.x + Math.cos(ang) * rr, cy, TARGET.z + Math.sin(ang) * rr * 0.92, 0.22 + (k % 4) * 0.06, ca * 12 + k, 1 - smoothstep(0.3, 0.5, ca), 0.9);
      if (rg < r9Glints.count && k % 2 === 0) r9Glints.set(rg++, r9Contact.x + Math.cos(ang) * rr, cy + 0.1, TARGET.z + Math.sin(ang) * rr * 0.92, 0.3, 0.3, time * 3, (1 - ca / 0.5) * 0.9, 0.6);
    }
  }
  if (groundRing.visible) {
    groundRing.position.set(TARGET.x, 0.06, TARGET.z);
    groundRing.scale.setScalar(2.0 + easeOutExpo(clamp01(ia / 0.4)) * 1.4); // round 7: stays around the contact spot the foe slides out of
    fbRing.at(ia - 0.05, smoothstep(0.05, 0.1, ia) * 0.5 * (1 - smoothstep(0.25, 0.6, ia)), 2.2);
  }
  affliction.visible = on(FREEZE_AT, frozenSpan - FREEZE_AT);
  if (affliction.visible) {
    billboard(affliction, v1.set(chestNow.x, 0.9, TARGET.z), 3.2);
    fbAffliction.at(ia - FREEZE_AT, smoothstep(FREEZE_AT, FREEZE_AT + 0.15, ia) * (1 - smoothstep(frozenSpan - 0.5, frozenSpan, ia)) * (r9 ? 0.45 : 0.9)); // r9 v7: the foe reads through it
  }

  // Debris + crust (art shards)
  for (const b of shardTex) for (let i = 0; i < b.count; i += 1) b.hide(i);
  for (const b of r9Shed) {
    b.mesh.visible = r9;
    for (let i = 0; i < b.count; i += 1) b.hide(i);
  }
  for (const d of debris) {
    if (r9) break; // r9: faceted tumbling debris below
    const da = ia - STICK - d.delay;
    if (da < 0 || da > 1.2) continue;
    const y = Math.max(0.06, 0.8 + d.vy * da - 8 * da * da);
    const s = d.s * (1 - smoothstep(0.7, 1.2, da));
    shardTex[d.tex]!.set(d.slot, chestNow.x + d.vx * da * 0.7, y, TARGET.z + d.vz * da * 0.7, s * 0.45, s, d.spin * da, 1, 1.4 * Math.exp(-da * 2));
  }
  for (let k = 0; k < 18; k += 1) {
    const f = (k + 0.5) / 18;
    const at = T.release + (T.impact - T.release) * Math.pow(f, 1 / PE);
    const a = active ? t - at : -1;
    if (r9) {
      // r9 v3: 13 shards shed by the lance: varied size, born streaked along the flight, then tumbling and fading.
      if (a < 0 || a > 0.55) continue; // r9 v5: all 18 shed shards, larger, lingering 0.55 s
      const sz9 = 0.2 + ((k * 7) % 5) * 0.1;
      const streak9 = 1 + 2.2 * (1 - clamp01(a / 0.1));
      const ang9 = Math.atan2(lanceTo.dot(camUp), lanceTo.dot(camRight)) - Math.PI / 2;
      // r9 v6: born on the lance's own path behind the head (the v5 line ran to the chest, so shards popped up ahead of
      // the spearhead), then thrown sideways and back, slowing.
      r9LancePos(Math.max(T.release, at - 0.05), PE, r9WakeP);
      const px9 = r9WakeP.x - a * 0.9 + a * a * 0.8;
      const py9 = Math.max(0.05, r9WakeP.y + a * 0.6 - a * a * 8);
      const side9 = ((k * 37) % 7) / 7 - 0.5;
      r9Shed[k % 3]!.set(Math.floor(k / 3), px9, py9, CHEST.z + side9 * (0.3 + a * 1.4), sz9 * 0.45, sz9 * streak9, ang9 + (a > 0.1 ? (a - 0.1) * (8 + k) : 0), Math.pow(1 - a / 0.55, 1.4), 0.9);
      continue;
    }
    if (a < 0 || a > 0.7) continue;
    const sx0 = handAnchor.x + (CHEST.x - handAnchor.x) * f;
    const sy0 = handAnchor.y + (CHEST.y - handAnchor.y) * f;
    const side = ((k * 37) % 7) / 7 - 0.5;
    const sz = 0.22 + ((k * 13) % 5) * 0.04;
    shardTex[k % 3]!.set(16 + Math.floor(k / 3), sx0 + a * 0.6, Math.max(0.05, sy0 + a * 0.8 - a * a * 7), CHEST.z + side * 0.5 + side * a, sz * 0.45, sz, a * 10 + k, 1 - smoothstep(0.4, 0.7, a), 0.8);
  }
  // Launch shards bursting forward from the hand (crossed quads, slots 22–27).
  for (let k = 0; k < 18; k += 1) {
    const la2 = active ? t - T.release - (k % 3) * 0.01 : -1;
    if (la2 < 0 || la2 > 0.45 || (r9 && (k % 3 !== 0 || la2 > 0.3))) continue; // r9 v7: 6 short-lived shards (no strays by the caster)
    const ang = ((k * 47) % 360) * (Math.PI / 180);
    const spd = 3 + ((k * 13) % 5);
    const sx0 = handAnchor.x + la2 * spd * (0.8 + 0.3 * Math.cos(ang));
    const sy0 = handAnchor.y + la2 * spd * 0.35 * Math.sin(ang) - la2 * la2 * 6;
    const sz0 = handAnchor.z + la2 * spd * 0.4 * Math.sin(ang * 1.7);
    if (r9) {
      const sz9 = 0.12 + ((k * 11) % 4) * 0.07;
      const st9 = 1 + 2 * (1 - clamp01(la2 / 0.09));
      const ang9 = Math.atan2(lanceTo.dot(camUp), lanceTo.dot(camRight)) - Math.PI / 2;
      r9Shed[k % 3]!.set(6 + Math.floor(k / 3), sx0, Math.max(0.05, sy0), sz0, sz9 * 0.45, sz9 * st9, ang9 + (la2 > 0.09 ? (la2 - 0.09) * 12 : 0), Math.pow(1 - la2 / 0.45, 1.5), 0.7);
      continue;
    }
    shardTex[k % 3]!.set(22 + Math.floor(k / 3), sx0, Math.max(0.05, sy0), sz0, 0.1, 0.24, la2 * 14 + k, 1 - smoothstep(0.25, 0.45, la2), 0.9);
  }
  for (const c of crust) {
    const age = active ? t - c.at - tShift() - FREEZE_AT : -1;
    if (age < 0) continue;
    const grow = easeOutBack(clamp01(age / 0.1));
    // Round 4 thaw: at frozenSpan the crust shatters outward with gravity and fades.
    const sa = ia - frozenSpan;
    const fade = clamp01(sa / 0.15); // round 8: the flat crust cards give way to the chunky thaw pieces
    if (fade >= 1) continue;
    const fly = sa > 0 ? sa : 0;
    const dx = Math.cos(c.a) * (c.r + fly * 3.2);
    const dz = Math.sin(c.a) * (c.r + fly * 3.2) * 0.8;
    const sx = dx * camRight.x + dz * camRight.z; // screen side of the offset
    const kx = dummy !== null ? dummy.position.x - TARGET.x : 0;
    const cy = Math.max(0.06, c.y + fly * 2.5 - fly * fly * 9);
    shardTex[c.tex]!.set(c.slot, TARGET.x + kx + dx, cy, TARGET.z + dz, c.s * 0.45 * grow, c.s * grow, -Math.sign(sx) * (0.5 + Math.abs(Math.sin(c.a)) * 0.4) + fly * 9, 1 - fade, 0.5 + Math.exp(-age * 4) + (sa > 0 ? Math.exp(-sa * 6) : 0));
  }
  for (const b of shardTex) b.commit();
  for (const b of r9Shed) b.commit();
  // r9 debris: faceted shard stills burst from the contact, tumbling (spin + a flip narrowing the card), gravity, one bounce.
  for (const b of r9Debris) for (let i = 0; i < b.count; i += 1) b.hide(i);
  if (r9) {
    for (const d of r9Pieces) {
      const da = ia - d.delay;
      if (da < 0 || da > d.life) continue;
      // r9 v4: a 2× faster, 1.7× larger spray, each piece born as a motion streak along its flight.
      const vx = d.vx * 1.9;
      const vy = d.vy * 1.5;
      const vz = d.vz * 1.9;
      const fx0 = CHEST.x - R9_CONTACT_BACK + vx * da;
      let y = 1.25 + d.oy + vy * da - 9 * da * da;
      if (y < 0.06) y = 0.06 + Math.abs(y - 0.06) * 0.2;
      const flipW = 0.3 + 0.7 * Math.abs(Math.cos(d.ph + d.flip * da));
      const sc = Math.min(d.s * 2.2, 0.72) * (1 - smoothstep(d.life - 0.35, d.life, da)) * (da < 0.03 ? 0.5 + da / 0.06 : 1); // r9 v8: size capped (no slabs)
      const st = 1 - clamp01(da / 0.1);
      v2.set(vx, vy - 18 * da, vz);
      const vAng = Math.atan2(v2.dot(camUp), v2.dot(camRight)) - Math.PI / 2;
      r9Debris[d.tex]!.set(d.slot, fx0, y, CHEST.z + d.oz + vz * da, sc * (flipW * (1 - st) + 0.4 * st), sc * (1 + 2.6 * st), st > 0 ? vAng : d.rot0 + d.spin * (da - 0.1), 1, 1.5 * Math.exp(-da * 4) + 0.15);
      if (da < 0.4) {
        // r9 v8 tumble streak: a stretched glint trailing each piece along its flight, shortening as it slows
        const spd = Math.hypot(vx, vy - 18 * da, vz);
        const sl9 = Math.min(1.6, spd * 0.07) * (1 - da / 0.4);
        v1.set(vx, vy - 18 * da, vz).normalize();
        twinkle(fx0 - v1.x * sl9 * 0.5, y - v1.y * sl9 * 0.5, CHEST.z + d.oz + vz * da - v1.z * sl9 * 0.5, 0.12, 0.25 + sl9, vAng, 0.75 * (1 - da / 0.4), 0.6);
      }
      if (rg < r9Glints.count && d.slot % 2 === 0 && da < 0.6) {
        const tw = Math.max(0, Math.sin(time * 30 + d.ph * 3)); // a sparkle riding the tumbling piece
        r9Glints.set(rg++, fx0, y, CHEST.z + d.oz + vz * da + 0.05, 0.25 + tw * 0.3, 0.25 + tw * 0.3, time * 2, (0.4 + 0.8 * tw) * (1 - da / 0.6), 0.8);
      }
    }
  }
  for (const b of r9Debris) b.commit();

  stage.impactLight.position.set(TARGET.x, 2.0, TARGET.z + 1.2);
  stage.impactLight.color.set(0x8fdcff);
  stage.impactLight.intensity = active && ia >= 0 ? 3.5 * Math.exp(-ia * 5) + (r9 ? 70 * Math.exp(-ia * 7.5) : 0) + (t < T.beamEnd ? 2 : 0) : 0; // r9 v4: the blast lights floor and foe icy blue, decaying over ~0.4 s
  if (r9 && ia >= 0) stage.impactLight.position.set(r9Contact.x, 1.4, TARGET.z + 0.9);
  stage.impactLight.distance = 16;


  // Foe: knock back + flinch, white hit flash, frozen tint through the beam, thaw after.
  if (dummy !== null) {
    // Round 3: the push starts 2 frames after the 2-frame flash (effect time resumes after the hitstop), 1.5 m with
    // an overshoot and a stagger step, then the frozen pose holds until the thaw eases it back.
    const kt = active ? ia - KB_START : -1;
    const thaw = active && ia >= 0 ? 1 - smoothstep(frozenSpan, frozenSpan + 1.0, ia) : 0;
    // Round 8: 2.2 m — an arc hop over 0.3 s, a 0.25 m skid after landing, then a stagger step back.
    const fly = easeOutCubic(clamp01(kt / 0.3)) * 1.95;
    const skid = kt > 0.3 ? easeOutCubic(clamp01((kt - 0.3) / 0.22)) * 0.25 : 0;
    const push = kt >= 0 ? (fly + skid) / 1.5 : 0;
    const stagger = kt >= 0.52 ? Math.sin(clamp01((kt - 0.52) / 0.35) * Math.PI) * 0.15 : 0;
    dummy.position.x = TARGET.x + (push * 1.5 - stagger) * thaw;
    // Round 6: a short hop off the ground during the push (0.32 s), landing into the skid.
    const hop = kt >= 0 && kt < 0.3 ? Math.sin((kt / 0.3) * Math.PI) * 0.6 : 0;
    dummy.position.y = dummyBaseY + hop;
    const lean = kt >= 0 ? easeOutCubic(clamp01(kt / 0.16)) * (r9 ? 0.62 : 0.5) - (kt > 0.16 ? easeOutCubic(clamp01((kt - 0.16) / 0.3)) * 0.18 : 0) : 0;
    dummy.rotation.z = -lean * thaw;
    // Brief squash on the kick (0.14 s), eased back.
    const sq = kt >= 0 ? Math.sin(clamp01(kt / 0.14) * Math.PI) * (r9 ? 0.18 : 0.12) : 0; // r9 v3: a harder knock
    dummy.scale.set(dummyScale * (1 + sq * 0.6), dummyScale * (1 - sq), dummyScale * (1 + sq * 0.6));
    const white = sinceImpact >= 0 && sinceImpact < 0.05; // the same 2 frames as the post flash (r9: a cold blue tint, 3 frames)
    const frozen = active && ia >= 0 ? (1 - smoothstep(frozenSpan, frozenSpan + 0.6, ia)) : 0;
    for (const d of dummyMats) {
      if (white && r9) {
        d.m.emissive.setRGB(0.55, 0.8, 1.2);
        d.m.emissiveIntensity = 0.3;
      } else if (white && sinceImpact < 0.034) {
        d.m.emissive.setRGB(1.0, 1.1, 1.25);
        d.m.emissiveIntensity = 0.28;
      } else d.m.emissiveIntensity = 0;
    }
    iceU.uFrozen.value = frozen;
    // r9 v2: solid-ice read (judges: "a tinted shader with weak edges"): a cold rim highlight on the encased body.
    if (r9) iceU.uIceRim.value = frozen * (0.3 + 0.35 * Math.exp(-Math.max(0, ia - FREEZE_AT) * 5)); // r9 v7: a thinner rim
    if (r9) iceU.uIceTex.value = 0.35; // r9 v7: tinted, not greyed over, so the foe's own shape reads through the ice
    // Crystal crust: grows on the body at the contact (staggered 0–0.12 s), follows the foe, shatters at the thaw.
    crustMat.uniforms.uOpacity!.value = ia >= FREEZE_AT && active ? (r9 ? 0.82 * (1 - smoothstep(frozenSpan + 0.2, frozenSpan + 1.0, ia)) : 1 - smoothstep(frozenSpan + 0.25, frozenSpan + 0.6, ia)) : 0;
    for (let k = 0; k < CRUST_N; k += 1) {
      const c = crustGeo[k]!;
      const age = ia - FREEZE_AT - c.at;
      if (!active || age < 0) {
        crustMesh.setMatrixAt(k, zeroM);
        continue;
      }
      const grow = easeOutBack(clamp01(age / 0.12));
      // r9 v2: larger facets push past the silhouette; at the thaw each piece breaks on its own beat (staggered 0–0.25 s),
      // slumps and slides off rather than flying out, and shrinks away over 0.4 s.
      // r9 v7 (judges: "the foe's silhouette is lost in the ice"): the crystals sit on the silhouette's edges (sides and
      // back), none over the front of the body, smaller; at the thaw each melts on its own beat (sinks, shrinks, clears)
      // while shards drop off it and frost mist lingers (no outward pop).
      if (r9 && Math.sin(c.a) > 0.35) {
        crustMesh.setMatrixAt(k, zeroM);
        continue;
      }
      const fly = r9 ? 0 : Math.max(0, ia - frozenSpan);
      const melt = r9 ? clamp01((ia - frozenSpan - (k % 8) * 0.05) / 0.7) : 0;
      const out9 = r9 ? 0 : 3;
      const up9 = r9 ? 0 : 2.4;
      const edge9 = r9 ? 0.3 : 0;
      crustP.set(dummy.position.x + Math.cos(c.a) * (c.r + edge9 + fly * out9), c.y + (dummy.position.y - dummyBaseY) + fly * up9 - fly * fly * 9 - melt * 0.35, TARGET.z + Math.sin(c.a) * (c.r + edge9 + fly * out9) * 0.8);
      if (crustP.y < 0.05) crustP.y = 0.05;
      crustQ.setFromUnitVectors(crustUp, r9 ? v3.set(c.out.x * 1.6, c.out.y, c.out.z * 1.6).normalize() : c.out);
      if (fly > 0) crustQ.multiply(new THREE.Quaternion().setFromAxisAngle(crustUp, fly * 12));
      if (r9 && melt > 0 && melt < 0.95) {
        // shards dropping off the melting crystal, and a lingering frost mist round it
        for (let q = 0; q < 2; q += 1) {
          const fa = (melt * 0.7 + q * 0.23) % 0.7;
          const cy = crustP.y + 0.2 - 4.5 * fa * fa;
          if (cy > 0.05) chip(crustP.x + (q - 0.5) * 0.25 + Math.cos(c.a) * fa * 0.4, cy, crustP.z + 0.1, 0.16 + q * 0.06, fa * 9 + k, (1 - melt) * 0.9, 0.5);
        }
        if (pg < r9Puff.count) r9Puff.set(pg++, crustP.x, crustP.y + melt * 0.5, crustP.z, 0.7 + melt * 0.9, 0.5 + melt * 0.6, k + melt, 0.3 * Math.sin(melt * Math.PI));
      }
      const sz9 = r9 ? 0.62 * (1 - 0.75 * melt) : 1;
      crustS.set(c.s * grow * 0.9 * sz9, c.s * grow * 1.3 * sz9, c.s * grow * 0.9 * sz9);
      m4.compose(crustP, crustQ, crustS);
      crustMesh.setMatrixAt(k, m4);
    }
    crustMesh.instanceMatrix.needsUpdate = true;
    // Thaw: chunky ice pieces burst off the body, tumble, bounce once and shrink away.
    const ta = ia - frozenSpan;
    chunkMat.uniforms.uOpacity!.value = active && ta >= 0 && ta < 1.1 ? (r9 ? 1 - smoothstep(0.2, 0.55, ta) : 1) : 0; // r9 v2: chunks dissolve
    for (let k = 0; k < CHUNK_N; k += 1) {
      const c = chunks[k]!;
      if (!active || ta < 0 || ta > 1.1) {
        chunkMesh.setMatrixAt(k, zeroM);
        continue;
      }
      let y = c.y + c.vy * ta - 9 * ta * ta;
      if (y < 0.1) y = 0.1 + Math.abs(y - 0.1) * 0.25; // a small bounce
      const ck = r9 ? 0.5 : 1; // r9 v2: a crumble, not an outward pop
      crustP.set(dummy.position.x + Math.cos(c.a) * c.sp * ta * 0.8 * ck, y, TARGET.z + Math.sin(c.a) * c.sp * ta * 0.6 * ck);
      crustQ.setFromAxisAngle(c.spin, c.rate * ta);
      const sc = c.s * (r9 ? 1 - smoothstep(0.1, 0.5, ta) : 1 - smoothstep(0.6, 1.1, ta)) * (ta < 0.05 ? ta / 0.05 : 1);
      crustS.set(sc, sc, sc);
      m4.compose(crustP, crustQ, crustS);
      chunkMesh.setMatrixAt(k, m4);
    }
    chunkMesh.instanceMatrix.needsUpdate = true;
  }
  // r9 v9 AoE crowd: every foe inside the damage radius is hit as the ring front reaches it (knocked outward from the
  // centre with a hop and a skid, a frost burst on the body, a cold flash, then frozen with a crust until the thaw);
  // the foes outside the radius are untouched.
  let crowdCrustOn = false;
  for (let fi = 0; fi < r9Crowd.length; fi += 1) {
    const e = r9Crowd[fi]!;
    e.pivot.visible = r9 && e.model !== null;
    e.burstQ.visible = false;
    for (let k = 0; k < R9_CROWD_CRUST; k += 1) r9CrowdCrust.setMatrixAt(fi * R9_CROWD_CRUST + k, zeroM);
    if (!e.pivot.visible || e.model === null) continue;
    const cx0 = r9AoeCx() + e.dx;
    const cz0 = TARGET.z + e.dz;
    const ux = e.dx / e.d;
    const uz = e.dz / e.d;
    const ha = active && e.inside ? ia - e.hitAt : -1;
    const near = 1 - e.d / R9_AOE_R;
    const thawE = active && ia >= 0 ? 1 - smoothstep(frozenSpan + 0.1, frozenSpan + 1.1, ia) : 0;
    let off = 0;
    let hop = 0;
    let lean = 0;
    let sq = 0;
    let shud = 0;
    if (ha >= 0) {
      const kb = 0.9 + 1.4 * near;
      off = (easeOutCubic(clamp01(ha / 0.28)) + (ha > 0.28 ? easeOutCubic(clamp01((ha - 0.28) / 0.22)) * 0.22 : 0)) * kb * thawE;
      hop = ha < 0.28 ? Math.sin((ha / 0.28) * Math.PI) * (0.22 + 0.35 * near) : 0;
      lean = (easeOutCubic(clamp01(ha / 0.14)) * (0.38 + 0.2 * near) - (ha > 0.14 ? easeOutCubic(clamp01((ha - 0.14) / 0.3)) * 0.16 : 0)) * thawE;
      sq = Math.sin(clamp01(ha / 0.14) * Math.PI) * 0.15;
      shud = ha < 0.5 ? Math.exp(-ha * 7) : 0;
    }
    e.pivot.position.set(cx0 + ux * off + Math.sin(ia * 71 + e.ph) * 0.08 * shud, hop, cz0 + uz * off);
    e.pivot.quaternion.setFromAxisAngle(v3.set(uz, 0, -ux), lean); // the top tips away from the centre
    e.model.scale.set(dummyScale * (1 + sq * 0.6), dummyScale * (1 - sq), dummyScale * (1 + sq * 0.6));
    const frozenE = ha >= 0 ? smoothstep(0.04, 0.24, ha) * (1 - smoothstep(frozenSpan, frozenSpan + 0.6, ia)) : 0;
    e.u.uFrozen.value = frozenE;
    e.u.uIceRim.value = ha >= 0 ? frozenE * (0.3 + 0.4 * Math.exp(-ha * 5)) : 0;
    for (const m of e.mats) {
      if (ha >= 0 && ha < 0.06) {
        m.emissive.setRGB(0.55, 0.8, 1.2);
        m.emissiveIntensity = 0.32;
      } else m.emissiveIntensity = 0;
    }
    if (ha < 0) continue;
    const px = e.pivot.position.x;
    const pz = e.pivot.position.z;
    // a small frost burst on the body as the front hits it (library ice-impact clip), frost dust at its feet, glints
    if (ha < 0.4) {
      e.burstQ.visible = true;
      billboard(e.burstQ, v1.set(px - ux * 0.3, 1.3 + hop, pz - uz * 0.3 + 0.3), 2.0 + easeOutCubic(clamp01(ha / 0.2)) * 1.6, e.ph);
      e.burst.at(0.06 + ha * 1.3, smoothstep(0, 0.015, ha) * (1 - smoothstep(0.1, 0.38, ha)) * 0.9, 1);
      for (let q = 0; q < 4 && pg < r9Puff.count; q += 1) {
        const qa = ha / 0.4;
        const ang = q * 1.57 + e.ph;
        r9Puff.set(pg++, px + Math.cos(ang) * (0.4 + qa * 1.1), 0.18 + qa * 0.3, pz + Math.sin(ang) * (0.4 + qa * 0.9), 0.9 + qa * 1.4, 0.45 + qa * 0.5, ang, 0.38 * Math.pow(1 - qa, 1.4));
      }
      for (let q = 0; q < 6 && rg < r9Glints.count && ha < 0.25; q += 1) {
        const ang = q * 1.05 + e.ph;
        const dd = 0.3 + ha * 6;
        r9Glints.set(rg++, px + Math.cos(ang) * dd * 0.6, 1.2 + Math.sin(ang) * dd * 0.5, pz + 0.4, 0.14, 0.14 + 0.4 * Math.exp(-ha * 12), ang - Math.PI / 2, 1 - ha / 0.25, 0.6);
      }
    }
    // the crust: six crystals on the hit foe's sides and back, growing once it lands, melting at the thaw
    const age = ha - 0.16;
    if (age >= 0) {
      crowdCrustOn = true;
      const grow = easeOutBack(clamp01(age / 0.12));
      for (let k = 0; k < R9_CROWD_CRUST; k += 1) {
        const c = crustGeo[(k * 3 + fi * 5) % CRUST_N]!;
        if (Math.sin(c.a) > 0.35) continue;
        const melt = clamp01((ia - frozenSpan - (k % 4) * 0.06) / 0.7);
        crustP.set(px + Math.cos(c.a) * (c.r + 0.3), c.y + hop - melt * 0.35, pz + Math.sin(c.a) * (c.r + 0.3) * 0.8);
        if (crustP.y < 0.05) crustP.y = 0.05;
        crustQ.setFromUnitVectors(crustUp, v3.set(c.out.x * 1.6, c.out.y, c.out.z * 1.6).normalize());
        const sz = 0.55 * (1 - 0.75 * melt) * grow;
        crustS.set(c.s * sz * 0.9, c.s * sz * 1.3, c.s * sz * 0.9);
        m4.compose(crustP, crustQ, crustS);
        r9CrowdCrust.setMatrixAt(fi * R9_CROWD_CRUST + k, m4);
      }
    }
  }
  r9CrowdCrust.instanceMatrix.needsUpdate = true;
  r9CrowdCrust.visible = r9;
  r9CrowdCrustMat.uniforms.uOpacity!.value = crowdCrustOn && active ? 0.82 * (1 - smoothstep(frozenSpan + 0.2, frozenSpan + 1.0, ia)) : 0;
  for (const b of r9Chips) b.commit();
  if (r9 && active && ia >= frozenSpan && ia < frozenSpan + 1.8) {
    // r9 v7: frost mist lingering low round the thawed foe after the ice melts (slow, fading over ~1.8 s).
    const la9 = ia - frozenSpan;
    for (let k = 0; k < 8 && pg < r9Puff.count; k += 1) {
      const a = clamp01((la9 - k * 0.06) / 1.6);
      if (a <= 0 || a >= 1) continue;
      const ang = k * 0.785 + 0.3;
      r9Puff.set(pg++, chestNow.x + Math.cos(ang) * (0.6 + a * 0.9), 0.2 + a * 0.7 + (k % 3) * 0.2, TARGET.z + Math.sin(ang) * (0.5 + a * 0.6), 1.0 + a * 1.4, 0.6 + a * 0.7, ang + a, 0.26 * Math.sin(a * Math.PI));
    }
  }


  // Round 5: the floating sword is hidden through the cast (clutter behind the caster), back when it ends.
  if (heroSword !== null) heroSword.visible = !active;

  // 5. Aftermath
  const decalOn = active && t > T.release;
  (decalMat.uniforms.uLaneK as THREE.IUniform).value = r9 ? 0 : 1;
  (decalMat.uniforms.uReveal as THREE.IUniform).value = decalOn ? Math.max(lanceX + 0.6, t > T.impact ? TARGET.x + 4 : -99) : -99;
  (decalMat.uniforms.uT as THREE.IUniform).value = t;
  (decalMat.uniforms.uOpacity as THREE.IUniform).value = decalOn && !r9 ? smoothstep(T.release, T.release + 0.2, t) * (1 - smoothstep(T.end - 0.9, T.end, t)) : 0;
  (decalMat.uniforms.uGlow as THREE.IUniform).value = decalOn ? (t < T.impact ? 0.4 : 0.4 + 0.6 * Math.exp(-(t - T.impact) * 1.6)) * (1 - smoothstep(T.coolStart, T.end - 0.4, t)) : 0;

  for (let k = 0; k < mists.length; k += 1) {
    const m = mists[k]!;
    const ma = ia - m.delay;
    if (ma < 0 || ma > 2.2) {
      mist.hide(k);
      continue;
    }
    const gg = easeOutExpo(clamp01(ma / 0.9));
    const sz = m.s * (0.6 + gg);
    // Ground dust: rolls out low along the floor with the shockwave, then lifts and thins.
    mist.set(k, TARGET.x + Math.cos(m.a) * m.d * 0.9 * gg, 0.12 + gg * 0.35, TARGET.z + Math.sin(m.a) * m.d * 0.65 * gg, sz * 1.1, sz * 0.55, m.rot + ma * 0.3, 0.18 * smoothstep(0, 0.06, ma) * (1 - smoothstep(0.4, 1.4, ma)));
  }
  // Thaw puff: six small mist cards at the foe when the crust breaks.
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2;
    const ta = ia - frozenSpan;
    if (ta < 0 || ta > 1.2) {
      mist.hide(14 + k);
      continue;
    }
    const gg = easeOutCubic(clamp01(ta / 0.8));
    mist.set(14 + k, chestNow.x + Math.cos(a) * 1.1 * gg, 0.5 + gg * 0.6 + (k % 2) * 0.4, TARGET.z + Math.sin(a) * 0.8 * gg, 1.4 + gg, 1.0 + gg * 0.7, a, 0.45 * smoothstep(0, 0.08, ta) * (1 - smoothstep(0.4, 1.2, ta)));
  }
  // Round 6 skid dust: puffs kicked up at the foe's feet as it lands and slides (from the hop's landing).
  for (let k = 0; k < 6; k += 1) {
    const da = ia - KB_START - 0.28 - k * 0.035;
    if (da < 0 || da > 0.9) {
      mist.hide(20 + k);
      continue;
    }
    const gg = easeOutCubic(clamp01(da / 0.6));
    const fx = TARGET.x + 1.6 + k * 0.12; // along the slide path, from the landing point
    mist.set(20 + k, fx - gg * 0.4, 0.15 + gg * 0.3, TARGET.z + (k % 2 === 0 ? 0.45 : -0.45) * (0.5 + gg), 0.8 + gg * 0.9, 0.5 + gg * 0.5, k * 1.9, 0.5 * smoothstep(0, 0.05, da) * (1 - smoothstep(0.3, 0.9, da)));
  }
  mist.commit();
  for (const m of motes) {
    const a = active ? (t - m.start - tShift()) / m.life : -1;
    if (a < 0 || a > 1) continue;
    const tw = 0.5 + 0.5 * Math.sin(time * 9 + m.ph * 3);
    const s = m.s * (0.6 + 0.8 * tw);
    glints.set(g++, m.x + Math.sin(a * 4 + m.ph) * 0.25, 0.15 + m.rise * easeOutCubic(a), m.z + Math.cos(a * 3 + m.ph) * 0.2, s, s, 0, Math.sin(a * Math.PI) * (0.4 + tw * 0.8), tw * 0.5);
  }
  // Spiral frost wisps: three helices of small glints twisting around the path behind the lance.
  if (flying) {
    for (let w = 0; w < 3; w += 1) {
      for (let k = 0; k < (r9 ? 6 : 9) && g < glints.count; k += 1) {
        const sb = 0.4 + k * 0.42;
        const ph = w * 2.094 + sb * 3.2 - time * 14;
        v1.copy(lanceTip).addScaledVector(lanceTo, -sb);
        glints.set(g++, v1.x, v1.y + Math.sin(ph) * 0.45, v1.z + Math.cos(ph) * 0.45, 0.24 - k * 0.015, 0.24 - k * 0.015, 0, 1.0 * (1 - k / 9), 0.5);
      }
    }
  }
  for (let k = 0; k < 30 && g < glints.count; k += 1) {
    const f = (k + 0.5) / 30;
    const at = T.release + (T.impact - T.release) * Math.pow(f, 1 / PE);
    const a = active ? t - at : -1;
    if (a < 0 || a > (r9 ? 0.5 : 0.8)) continue; // r9 v5: path glitter lingers 0.5 s
    v1.copy(handAnchor).lerp(CHEST, f);
    v1.y += Math.sin(f * Math.PI) * (r9 ? R9_ARC : 0.55);
    glints.set(g++, v1.x + Math.sin(k * 3.7) * a * 0.5, v1.y + Math.sin(k * 2.1) * 0.3 - a * 0.4, v1.z + Math.cos(k * 1.3) * 0.3, 0.13, 0.13, 0, (1 - a / (r9 ? 0.5 : 0.8)) * 0.9, 0.4); // glitter shed along the path
  }
  if (lance.visible && t < T.impact) {
    if (r9) glints.set(g++, lanceTip.x, lanceTip.y, lanceTip.z, 0.55, 0.55, time * 4, 0.9, 0.6); // r9 v3: the hot white sits on the tip only
    else glints.set(g++, lanceTip.x, lanceTip.y, lanceTip.z, 0.8, 0.8, time * 4, 1.1, 0.8); // star on the lance head
  }
  for (let i = g; i < glints.count; i += 1) glints.hide(i);
  glints.commit();
  if (r9) {
    if (flying) {
      // r9 v2: glints running along the crystal body (twinkling at their own beats) and frost wisps peeling off it.
      for (let k = 0; k < 6 && rg < r9Glints.count; k += 1) {
        const sb = 0.25 + k * 0.55;
        if (sb > r9Ahead - 0.2) continue; // r9 v7: nothing behind the palm
        v1.copy(lanceTip).addScaledVector(lanceTo, -sb);
        const tw = 0.5 + 0.5 * Math.sin(time * 34 + k * 2.7);
        r9Glints.set(rg++, v1.x, v1.y + Math.sin(k * 2.1) * 0.08, v1.z, 0.2 + tw * 0.18, 0.2 + tw * 0.18, time * 2 + k, (0.45 + 0.55 * tw) * (1 - k / 7), 0.5);
      }
      // r9 v3: fine glitter in a soft halo round the shaft and trailing glints left behind (each fading in 0.25 s).
      for (let k = 0; k < 22 && rg < r9Glints.count; k += 1) {
        const ph = (time * 3.2 + k * 0.137) % 1;
        const sb = 0.1 + ph * 2.6 + (k % 3) * 0.15;
        if (sb > r9Ahead - 0.2) continue;
        const ang = k * 2.399 + time * 6;
        const rr = 0.18 + ph * 0.45;
        v1.copy(lanceTip).addScaledVector(lanceTo, -sb).addScaledVector(camUp, Math.sin(ang) * rr).addScaledVector(camRight, Math.cos(ang) * rr * 0.3);
        v1.y -= ph * ph * 0.35;
        const tw = 0.5 + 0.5 * Math.sin(time * 40 + k * 1.9);
        r9Glints.set(rg++, v1.x, v1.y, v1.z, 0.08 + tw * 0.08, 0.08 + tw * 0.08, 0, Math.sin(ph * Math.PI) * (0.35 + 0.55 * tw), 0.35);
      }
      // r9 v7 frost wake: motes left along the lance's own path (sampled back in effect time), drifting outward and down
      // as they fade, so the wake reads as one rich trail of frost and glitter, not a second line.
      for (let k = 0; k < 24 && rg < r9Glints.count; k += 1) {
        const back = 0.03 + (k / 24) * 0.3;
        const tt = t - back;
        if (tt < T.release + 0.02) continue;
        r9LancePos(tt, PE, r9WakeP);
        const sd = Math.sin(k * 2.39);
        const dr = back * (1.2 + (k % 3) * 0.5);
        r9WakeP.addScaledVector(camUp, sd * dr * 0.9).addScaledVector(camRight, Math.cos(k * 1.7) * dr * 0.3);
        r9WakeP.y -= back * back * 3;
        const tw = 0.5 + 0.5 * Math.sin(time * 36 + k * 2.1);
        r9Glints.set(rg++, r9WakeP.x, r9WakeP.y, r9WakeP.z, 0.1 + tw * 0.12, 0.1 + tw * 0.12, k, (1 - back / 0.33) * (0.45 + 0.55 * tw), 0.45);
      }
      for (let k = 0; k < 5 && pg < r9Puff.count; k += 1) {
        const ph = (time * 5 + k / 5) % 1; // each wisp peels off, drifts back and up, and fades in 0.2 s of its cycle
        if (0.4 + k * 0.45 + ph * 0.6 > r9Ahead) continue;
        v1.copy(lanceTip).addScaledVector(lanceTo, -0.4 - k * 0.45 - ph * 0.6).addScaledVector(camUp, (k % 2 ? 1 : -1) * (0.12 + ph * 0.35));
        r9Puff.set(pg++, v1.x, v1.y, v1.z, 0.4 + ph * 0.5, 0.22 + ph * 0.25, k * 1.7 + ph, 0.34 * Math.sin(ph * Math.PI) * (1 - k / 6) * clamp01((t - T.release) / 0.05));
      }
    }
    // Aftermath crumble: mist and glints over the foe as the ice breaks (staggered, 0.4–0.6 s).
    const thA = ia - frozenSpan;
    if (thA >= 0 && thA < 0.7) {
      for (let k = 0; k < 8 && pg < r9Puff.count; k += 1) {
        const a = thA - k * 0.035;
        if (a < 0) continue;
        const ang = (k / 8) * Math.PI * 2;
        const gg = easeOutCubic(clamp01(a / 0.5));
        r9Puff.set(pg++, chestNow.x + Math.cos(ang) * (0.5 + gg * 0.7), 0.4 + (k % 3) * 0.45 + gg * 0.4, TARGET.z + Math.sin(ang) * 0.5, 0.9 + gg, 0.6 + gg * 0.6, ang + a, 0.4 * smoothstep(0, 0.05, a) * (1 - smoothstep(0.25, 0.6, a)));
      }
      for (let k = 0; k < 18 && rg < r9Glints.count; k += 1) {
        const a = thA - (k % 6) * 0.04;
        if (a < 0 || a > 0.45) continue;
        const ang = k * 2.4;
        const tw = 0.5 + 0.5 * Math.sin(time * 28 + k);
        r9Glints.set(rg++, chestNow.x + Math.cos(ang) * (0.4 + a * 1.2), 0.3 + ((k * 7) % 9) * 0.2 - a * 0.6, TARGET.z + Math.sin(ang) * 0.4, 0.16 + tw * 0.1, 0.16 + tw * 0.1, 0, (1 - a / 0.45) * (0.4 + tw * 0.6), 0.5);
      }
    }
  }
  // r9 v4 HDR flares (library glint star, cap 3): tip star + anamorphic streak in flight, muzzle star, blast star + spray.
  let fg = 0;
  const flare = (p: THREE.Vector3, w: number, h: number, rot: number, alpha: number, heat: number): void => {
    if (fg >= r9Flare.count || alpha <= 0.002) return;
    // the star in glint.png sits at u ≈ 0.72, v ≈ 0.52: shift the card so the star lands on p
    const ox = -0.22 * w;
    const oy = -0.02 * h;
    const c = Math.cos(rot);
    const s2 = Math.sin(rot);
    v3.copy(p).addScaledVector(camRight, ox * c - oy * s2).addScaledVector(camUp, ox * s2 + oy * c);
    r9Flare.set(fg++, v3.x, v3.y, v3.z, w, h, rot, alpha, heat);
  };
  if (r9 && flying) {
    // r9 v5: a hot leading star that pulses, an anamorphic streak, and a lens streak along the flight axis.
    const tw = 0.76 + 0.24 * Math.sin(time * 47) + 0.16 * Math.sin(time * 13); // r9 v6: a stronger, readable pulse
    const grow = 0.8 + 0.4 * lanceU; // brightness carries into the shot and rises toward the hit
    const axAng = Math.atan2(lanceTo.dot(camUp), lanceTo.dot(camRight));
    // r9 v7: the lens streaks open as the lance leaves the hand (never across the caster), the core line fits the grown lance.
    const out = smoothstep(0.6, 2.4, r9Ahead);
    const cl = Math.min(1.8, Math.max(0.1, r9Ahead - 0.1)); // r9 v8: a longer hot core line
    flare(lanceTip, 2.3 * tw * grow, 2.3 * tw * grow, time * 3, 1, 1.5);
    flare(lanceTip, 8.0 * grow, 0.32, 0, 0.95 * tw * out, 1.3); // anamorphic lens streak
    flare(v1.copy(lanceTip).addScaledVector(lanceTo, 0.6 * out), 3.0 * grow, 0.36, axAng, 0.55 * out, 1.1); // along the axis, ahead of the tip
    // r9 v6: the white-hot core line down the spearhead's axis (r9 v7: only its last 1.1 m, the hot tip).
    flare(v1.copy(lanceTip).addScaledVector(lanceTo, -cl * 0.5), cl, 0.08, axAng, 1, 1.8);
    flare(v1.copy(lanceTip).addScaledVector(lanceTo, -0.15), 0.9 * tw, 0.9 * tw, -time * 5, 0.9, 1.6); // a second, cross star on the very tip
    flare(lanceTip, 0.18, 1.8, 0, 0.6 * out, 0.9);
    for (let k = 0; k < 7; k += 1) {
      const ph = (time * 4.5 + k * 0.143) % 1;
      if (0.4 + ph * 2.2 > r9Ahead) continue; // never behind the palm
      v1.copy(lanceTip).addScaledVector(lanceTo, -0.3 - ph * 2.2).addScaledVector(camUp, Math.sin(k * 2.7) * (0.12 + ph * 0.35));
      const g = 0.5 + 0.5 * Math.sin(time * 38 + k * 2.1);
      flare(v1, 0.32 + g * 0.3, 0.32 + g * 0.3, k, Math.sin(ph * Math.PI) * (0.5 + 0.5 * g), 0.8);
    }
  }
  const laF = active ? t - T.release : -1;
  if (r9 && laF >= 0 && laF < 0.18) {
    v1.copy(handAnchor).addScaledVector(lanceTo, 0.3);
    const e = Math.exp(-laF * 16);
    flare(v1, 2.2 * (0.7 + 0.3 * e), 2.2 * (0.7 + 0.3 * e), laF * 4, e, 1.4); // r9 v8: a bright muzzle flash
    flare(v1, 3.2 * (0.6 + 0.4 * e), 0.2, 0, e * 0.8, 1.0);
  }
  if (r9 && ia >= 0 && ia < 0.45) {
    const e = Math.exp(-ia * 14);
    // r9 v7: a sharp, hot starburst core (smaller and hotter) and a wider cyan star behind it: a gradient, not a disc.
    flare(r9Contact, 2.6 * (0.8 + 0.4 * (1 - e)), 2.6 * (0.8 + 0.4 * (1 - e)), ia * 2, e, 2.2);
    flare(r9Contact, 5.2 * (0.8 + 0.4 * (1 - e)), 5.2 * (0.8 + 0.4 * (1 - e)), -ia * 2 + 0.4, e * 0.55, 0.7);
    flare(r9Contact, 6.5 * (0.7 + 0.3 * e), 0.42, 0, e * 0.75, 1.3); // r9 v8: a short tapered streak (v7's crossed the whole frame)
    flare(r9Contact, 0.4, 7 * (0.7 + 0.3 * e), 0, e * 0.7, 1.2);
    // r9 v6 peak shape: a hard cross flare (vertical bar) and an X starburst, held through the hit-stop, gone by ~0.12 s.
    const cx = 1 - smoothstep(0.02, 0.12, ia);
    flare(r9Contact, 5.0, 0.4, Math.PI / 2, cx * 0.8, 1.8); // the star's ray turned upright (r9 v8: shorter)
    const xr = [Math.PI / 4, -Math.PI / 4, 0.42, -0.42];
    for (let q = 0; q < 4; q += 1) flare(r9Contact, q < 2 ? 4.6 : 3.4, q < 2 ? 0.24 : 0.18, xr[q]!, cx * (q < 2 ? 0.9 : 0.6), 1.7);
    for (let k = 0; k < 30; k += 1) {
      const ang = (k / 30) * Math.PI * 2 + Math.sin(k * 4.7) * 0.3;
      const sp = 5 + ((k * 13) % 7) * 1.4;
      const d = (sp * (1 - Math.exp(-ia * 8))) / 8 * 1.6;
      v1.copy(r9Contact).addScaledVector(camRight, Math.cos(ang) * d).addScaledVector(camUp, Math.sin(ang) * d * 0.85);
      flare(v1, 0.2, 0.25 + 1.4 * Math.exp(-ia * 10), ang - Math.PI / 2, (1 - smoothstep(0.15, 0.45, ia)), 1.0);
    }
  }
  for (const b of r9Orbit) b.commit();
  for (let i = tg; i < r9Twinkle.count; i += 1) r9Twinkle.hide(i);
  r9Twinkle.commit();
  for (let i = mg; i < r9Mist.count; i += 1) r9Mist.hide(i);
  r9Mist.commit();
  r9Flare.mesh.visible = r9;
  for (let i = fg; i < r9Flare.count; i += 1) r9Flare.hide(i);
  r9Flare.commit();
  for (let i = pg; i < r9Puff.count; i += 1) r9Puff.hide(i);
  r9Puff.commit();
  for (let i = rg; i < r9Glints.count; i += 1) r9Glints.hide(i);
  r9Glints.commit();
  // Two sparkle clouds: around the hand while charging, over the frozen foe.
  sparkles.set(0, orbAt.x, orbAt.y, orbAt.z, 1.1, 1.1, time * 0.5, ant * 0.7);
  sparkles.set(1, chestNow.x, 1.3, TARGET.z, 3.0, 3.0, -time * 0.3, ia >= FREEZE_AT ? (1 - smoothstep(frozenSpan - 0.4, frozenSpan + 0.4, ia)) * 0.8 : 0);
  sparkles.commit();
  for (const b of clusterTex) b.commit();
  if (D2) evaluateDemo2d(t);
  else if (FF) evaluateFirefly(t);
  for (const k of HIDE) {
    const m = hideMap()[k];
    if (m !== undefined) m.visible = false;
  }
}
/** Debug (?hide=a,b): hides named layers to see what each adds; never used by the owner's view. */
const HIDE = (params.get("hide") ?? "").split(",").filter((x) => x !== "");
const hideMap = (): Record<string, THREE.Object3D> => ({
  rays, bigBurst, shatter: r9ShatterQ, burst: r9BurstQ, flare: r9Flare.mesh, wake: r9Wake.mesh, wakecore: r9WakeCore.mesh, ring: r9ShockRing,
  debris0: r9Debris[0]!.mesh, puff: r9Puff.mesh, glints: r9Glints.mesh, backing: backing.mesh,
  spiral0: r9Spirals[0]!.mesh, spiral1: r9Spirals[1]!.mesh, floor: r9Floor.mesh, ring2: r9Shock2, inner: r9Inner, lance, lanceB, streak, sheath: lanceSheath,
  tip: r9Tip, pool: r9Pool, spray0: r9Spray[0]!.mesh, spires: r9Spires.mesh, cracks: r9Cracks, crackglow: r9CrackGlow,
  erupt0: r9EruptTex[0]!.mesh, erupt1: r9EruptTex[1]!.mesh, erupt2: r9EruptTex[2]!.mesh, erupt3: r9EruptTex[3]!.mesh, chips0: r9Chips[0]!.mesh, cl0: clusterTex[0]!.mesh, cl1: clusterTex[1]!.mesh, cl2: clusterTex[2]!.mesh, cl3: clusterTex[3]!.mesh,
  coil0: r9Coils[0]!.mesh, ftrail: r9FrostTrail.mesh, halo: r9HaloRaysQ, headglow: r9HeadGlow, bloom: r9Bloom, orbit0: r9Orbit[0]!.mesh, twinkle: r9Twinkle.mesh, mist9: r9Mist.mesh, rad0: r9Rad[0]!.mesh, edge: r9Edge, veins: r9Veins,
  bodysheath: bodySheath, footseal: footSeal, relring: r9RelRingQ, muzzle9: r9MuzzleQ, orb: handOrb, vortex: handVortex, hspiral: handSpiral, shed0: r9Shed[0]!.mesh, trail: trailRibbon, mistail: tailMist.mesh, trailmist: trailMist.mesh, sglints: glints.mesh,
});

// ---------------------------------------------------------------- Firefly variant (owner 28/11): every look from Firefly clips
/** Round-8 layers the Firefly variant replaces (hidden after the round-8 evaluate each frame; restored when toggled off). */
const r8Meshes = (): THREE.Object3D[] => [
  handOrb, handVortex, handSpiral, footSeal, bodySheath, lane, ...runes.map((r) => r.mesh), bigHex, streak, lanceSheath, trailRibbon,
  lightPool, launchRing, lance, lanceB, muzzle, bigBurst, impactBurst, rays, groundImpact, groundRing, affliction, decal, crustMesh,
  chunkMesh, ...clusterTex.map((b) => b.mesh), tailMist.mesh, trailMist.mesh, mist.mesh, ...shardTex.map((b) => b.mesh), sparkles.mesh,
  glints.mesh, backing.mesh, r9ShatterQ, r9GroundLight, ...r9Debris.map((b) => b.mesh), ...r9V2Meshes, ...r9V3Meshes, ...r9V4Meshes, ...r9V5Meshes, ...r9V6Meshes, ...r9V7Meshes, ...r9V8Meshes,
];
function setVariant(on: boolean, mode: "firefly" | "demo2d" | "r9" = "firefly"): void {
  if (mode === "r9") {
    R9 = on; // r9 ↔ round 8 (the Firefly and demo2d toggles are left as they are)
    applyTiming();
    return;
  }
  FF = on && mode === "firefly";
  D2 = on && mode === "demo2d";
  applyTiming();
  for (const m of d2Meshes) m.visible = false;
  if (!on) {
    for (const m of r8Meshes()) m.visible = true;
    for (const m of ffMeshes) m.visible = false;
  }
}
const ffTip = new THREE.Vector3();
const CHARGE_FWD = new THREE.Vector3(0.25, -0.05, 0.15); // in front of the palm, clear of the head
const ffTail = new THREE.Vector3();
const ffAt = new THREE.Vector3();
/** Quad length of the lance clip in flight (m): the crystal is the front half, its mist trail the back half. */
const FF_LANCE_LEN = 12.0;
const FF_IMPACT_SIZE = 4.6;
const FF_SHATTER_U = 0.59;
/** The impact clip is a slow 4 s bloom; played ~4× so the burst lands in ~0.25 s and settles by ~1 s. */
const FF_IMPACT_RATE = 3.5;
function evaluateFirefly(t: number): void {
  for (const m of r8Meshes()) m.visible = false;
  const active = t < T.end;
  const time = clock;
  const ia = active ? t - T.impact : -1;
  // 1. Charge: the Firefly frost-gathering clip at the hand, one shot over the wind-up.
  const ant = active ? smoothstep(0.0, 0.3, t) * (1 - smoothstep(T.release - 0.05, T.release + 0.12, t)) : 0;
  ffChargeQ.visible = ant > 0.001;
  if (ffChargeQ.visible) {
    billboard(ffChargeQ, ffAt.copy(handAnchor).add(ORB_OFFSET).add(CHARGE_FWD), 1.45, 0, ffCharge.meta.aspect);
    ffCharge.at(t, ant * 0.85, Math.max(0.5, (ffCharge.meta.frames / ffCharge.meta.fps) / T.release));
  }
  // 2. Release flower at the hand (the impact clip, small and quick), then the thaw burst on the foe later.
  const ra = active ? t - T.release : -1;
  const thawA = ia - frozenSpan;
  ffThawQ.visible = (ra >= 0 && ra < 0.4) || (thawA >= 0 && thawA < 0.9);
  if (ffThawQ.visible && thawA >= 0) {
    billboard(ffThawQ, ffAt.set(chestNow.x, 1.2, TARGET.z), 3.0, 0.6, ffThaw.meta.aspect);
    ffThaw.at(thawA, smoothstep(0, 0.05, thawA) * (1 - smoothstep(0.4, 0.9, thawA)) * 0.8, FF_IMPACT_RATE * 1.2);
  } else if (ffThawQ.visible) {
    billboard(ffThawQ, ffAt.copy(handAnchor).addScaledVector(lanceTo.subVectors(CHEST, handAnchor).normalize(), 0.5), 1.3, 0, ffThaw.meta.aspect);
    ffThaw.at(ra, smoothstep(0, 0.03, ra) * (1 - smoothstep(0.15, 0.4, ra)) * 0.7, FF_IMPACT_RATE * 1.5);
  }
  // 3. Travel: the Firefly lance clip (lance + frost sheath + streaming mist + shed crystals), camera-facing along the
  // flight; the spawn plane clips its trail at the hand. It shatters on contact (no stick).
  const flying = active && t >= T.release && t < T.impact;
  ffLanceQ.visible = flying;
  if (flying) {
    const u = clamp01((t - T.release) / (T.impact - T.release));
    lanceTo.subVectors(CHEST, handAnchor).normalize();
    ffTip.copy(handAnchor).lerp(CHEST, Math.pow(u, 1.6));
    ffTip.y += Math.sin(u * Math.PI) * 0.55;
    lanceTip.copy(ffTip);
    const stretch = 1 + 0.25 * (1 - easeOutCubic(clamp01((t - T.release) / 0.09)));
    const len = FF_LANCE_LEN * stretch;
    const w = len / Math.max(0.1, ffLance.meta.aspect) / Math.sqrt(stretch);
    ffTail.copy(ffTip).addScaledVector(lanceTo, -len * FF_TIP_U);
    axial(ffLanceQ, ffTail, lanceTo, len, w);
    if (FF_BAND_V !== 0) {
      ffLanceQ.matrix.elements[12] -= vSide.x * FF_BAND_V; // vSide holds the scaled width axis after axial()
      ffLanceQ.matrix.elements[13] -= vSide.y * FF_BAND_V;
      ffLanceQ.matrix.elements[14] -= vSide.z * FF_BAND_V;
    }
    (ffLance.mat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, lanceTo.dot(handAnchor) + 0.45);
    ffLance.at(time, Math.min(1, (t - T.release) / 0.04));
  }
  // 4. Impact: one strong accent, the Firefly ice burst at the contact point (no white flash, no seals).
  ffImpactQ.visible = ia >= 0 && ia < 1.5;
  if (ffImpactQ.visible) {
    // The clip's burst point sits at u = FF_SHATTER_U of the cell: shift the billboard so it lands on the contact.
    lanceTo.subVectors(CHEST, handAnchor).normalize();
    const contact = ffTail.copy(CHEST).addScaledVector(lanceTo, -0.5);
    const wImp = FF_IMPACT_SIZE * ffImpact.meta.aspect;
    billboard(ffImpactQ, ffAt.copy(contact).addScaledVector(camRight, -(FF_SHATTER_U - 0.5) * wImp), FF_IMPACT_SIZE, 0, ffImpact.meta.aspect);
    // The lance shaft left in the clip dissolves from the tip backwards (a plane sweeping to the contact point).
    const back = 4.5 - 2.9 * smoothstep(0.1, 0.45, ia);
    (ffImpact.mat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, lanceTo.dot(contact) - back);
    ffImpact.at(ia + 0.15, Math.min(1, 0.6 + ia * 12) * (1 - smoothstep(0.7, 1.5, ia)), FF_IMPACT_RATE);
  }
  // 5. Aftermath: frost mist lingering low around the foe, ice crust decal under it (code grows and fades the still).
  ffMistQ.visible = ia >= 0.2 && ia < 3.0;
  if (ffMistQ.visible) {
    billboard(ffMistQ, ffAt.set(chestNow.x - 0.6, 0.7, TARGET.z + 0.8), 3.0, 0, ffMist.meta.aspect);
    ffMist.at(ia - 0.2, smoothstep(0.2, 0.6, ia) * (1 - smoothstep(1.8, 3.0, ia)));
  }
  ffCrustQ.visible = ia >= 0.05 && t < T.end;
  if (ffCrustQ.visible) {
    const g = easeOutExpo(clamp01((ia - 0.05) / 0.35));
    ffCrustQ.position.set(TARGET.x + 0.6, 0.045, TARGET.z);
    ffCrustQ.scale.setScalar(1.5 + g * 3.5);
    (ffCrustMat.uniforms.uI as THREE.IUniform).value = 0.42 * g * (1 - smoothstep(T.end - 1.2, T.end, t));
  }
  // Foe: no white flash on the hit frame in this variant (the knockback stays); a lighter freeze tint after it lands.
  for (const d of dummyMats) d.m.emissiveIntensity = 0;
  iceU.uFrozen.value *= active ? 0.6 * smoothstep(FREEZE_AT - 0.1, FREEZE_AT + 0.2, ia) : 0;
}

// ---------------------------------------------------------------- demo2d variant: the approved 2D try-2 frames, phase by phase
/** Lance length in flight (m): frame 3 shows it over about half the hero-to-foe gap. */
/** Camera framing of the 2D demo frames (hero at the left, foe and its landing spot at the right). */
/** v3: closer to the demo's zoom. Charge/release at `dist`/`x`; during the flight it eases out to `wDist`/`wX`, which holds
 * the impact, the 2.2 m knockback and the ice block with the caster still in frame; it eases back after the cast. */
const D2_CAM = { dist: Number(params.get("d2dist") ?? 9.0), x: Number(params.get("d2x") ?? 3.35), wDist: Number(params.get("d2wdist") ?? 9.8), wX: Number(params.get("d2wx") ?? 3.85) };
const D2_LANCE_LEN = 2.0;
/** Lance grows out of the hand over this long, then the tip flies to the chest for the rest of the 300 ms. */
const D2_FORM = 0.07;
/** The block forms once the knockback skid has stopped (kt 0.52 in the round-8 push). */
const D2_BLOCK_AT = 0.55;
/** Where the burst's bright contact point sits in d2-burst.png (u from the left, v from the top). */
const D2_BURST_U = 0.92;
const D2_BURST_V = 0.55;
const D2_BURST_W = 4.4;
/** Lance tail position in d2-mist-tail.png (u from the left); the quad spans 3.75 m. */
const D2_TAIL_U = 0.33;
const D2_TAIL_W = 2.2;
const d2ImpactShards = Array.from({ length: 20 }, (_, k) => {
  const big = k < 6;
  // Fanned back toward the hero side (−x) and up/down, as in frame 4.
  const a = Math.PI + (rng() - 0.5) * 2.2;
  const sp = big ? 3.2 + rng() * 2.4 : 4 + rng() * 4;
  return { tex: k % 3, slot: Math.floor(k / 3), big, vx: Math.cos(a) * sp, vy: Math.sin(a) * 0.2 * sp + 1.5 + rng() * 3.5, vz: (rng() - 0.5) * 3, s: big ? 0.55 + rng() * 0.3 : 0.18 + rng() * 0.16, spin: (rng() - 0.5) * 10, delay: rng() * 0.04 };
});
const d2ThawShards = Array.from({ length: 18 }, (_, k) => {
  const a = (k / 18) * Math.PI * 2 + rng() * 0.3;
  return { tex: k % 3, slot: 7 + Math.floor(k / 3), a, y: 0.4 + rng() * 2.0, sp: 2 + rng() * 3, vy: 1 + rng() * 3.5, s: 0.3 + rng() * 0.35, spin: (rng() - 0.5) * 14 };
});
const d2Puffs = Array.from({ length: 16 }, (_, k) => ({ a: (k / 16) * Math.PI * 2 + rng() * 0.4, d: 0.6 + rng() * 1.4, delay: 0.05 + rng() * 0.08, s: 1.2 + rng() * 1.3, rot: rng() * 6, up: rng() }));
const d2Vapour = Array.from({ length: 8 }, (_, k) => ({ a: (k / 8) * Math.PI * 2 + rng() * 0.5, r: 0.5 + rng() * 0.5, ph: rng() * 6, s: 0.9 + rng() * 0.6 }));
const d2Up = new THREE.Vector3();
const d2Fwd = new THREE.Vector3();
const d2P = new THREE.Vector3();

/** Places the crossed pair of lance planes (B1 flipbook) from `tail` along `dir` (round-7 layout). */
function placeLancePair(tail: THREE.Vector3, dir: THREE.Vector3, len: number, lw: number): void {
  v2.subVectors(view.camera.position, tail).normalize();
  vSide.crossVectors(dir, v2).normalize();
  vNorm.crossVectors(dir, vSide).normalize();
  const sA = new THREE.Vector3().copy(vSide).add(vNorm).normalize();
  const sB = new THREE.Vector3().copy(vSide).sub(vNorm).normalize();
  const bandOff = -0.055 * lw;
  for (const [mesh, s] of [[lance, sA], [lanceB, sB]] as const) {
    const n = new THREE.Vector3().crossVectors(dir, s);
    m4.makeBasis(v2.copy(dir).multiplyScalar(len), s.clone().multiplyScalar(lw), n);
    m4.setPosition(v1.copy(tail).addScaledVector(dir, len * 0.5).addScaledVector(s, bandOff));
    mesh.matrix.copy(m4);
    mesh.matrixWorldNeedsUpdate = true;
  }
}
/** A camera-facing billboard whose image point (u, v from the top) lands on `p`. */
function billboardAt(mesh: THREE.Mesh, p: THREE.Vector3, w: number, h: number, u: number, v: number, rot = 0): void {
  mesh.quaternion.copy(view.camera.quaternion);
  if (rot !== 0) mesh.rotateZ(rot);
  mesh.scale.set(w, h, 1);
  d2Up.set(0, 1, 0).applyQuaternion(mesh.quaternion);
  d2Fwd.set(1, 0, 0).applyQuaternion(mesh.quaternion);
  mesh.position.copy(p).addScaledVector(d2Fwd, -(u - 0.5) * w).addScaledVector(d2Up, (v - 0.5) * h);
}

/** Lance tip distance from the palm at `ra` s after the release: grows out of the hand, then flies to the chest. */
function d2TipD(ra: number, dist: number): number {
  const len = D2_LANCE_LEN;
  if (ra < D2_FORM) return easeOutCubic(clamp01(ra / D2_FORM)) * len;
  return len + (dist + 0.3 - len) * Math.pow(clamp01((ra - D2_FORM) / (T.impact - T.release - D2_FORM)), 1.3);
}

function evaluateDemo2d(t: number): void {
  for (const m of r8Meshes()) m.visible = false;
  for (const m of ffMeshes) m.visible = false;
  const active = t < T.end;
  const time = clock;
  const ia = active ? t - T.impact : -1;
  const ra = active ? t - T.release : -1;
  const hx = heroPivot.position.x;
  lanceTo.subVectors(CHEST, handAnchor).normalize();
  const fx0 = dummy !== null ? dummy.position.x : TARGET.x;
  const dist = handAnchor.distanceTo(CHEST);
  const flightS = T.impact - T.release;
  let g = 0;
  let mi = 0;
  let wi = 0;
  for (const b of d2Shards) for (let i = 0; i < b.count; i += 1) b.hide(i);
  // Vertical side of the flight (screen-ish "up" across the lance), for edge mist and chips.
  vSide.set(0, 1, 0);

  // 1. Charge — accent: the crystal flower just in front of the palm; tight wind bands, one seal, vapour stay pale.
  const ant = active ? smoothstep(0.05, 0.45, t) * (1 - smoothstep(T.release - 0.02, T.release + 0.08, t)) : 0;
  // In front of the caster on the casting side (the palm is drawn back during the charge, so never over her body).
  const flowerAt = d2P.set(Math.max(handAnchor.x + 0.4, hx + 0.95), THREE.MathUtils.clamp(handAnchor.y, 1.2, 1.7), HERO.z + 0.2);
  d2Flower.visible = ant > 0.001;
  if (d2Flower.visible) {
    const bloom = easeOutBack(remap(t, 0.12, 0.7));
    const pulse = 1 + 0.04 * Math.sin(time * 7);
    // v2: forward of the palm and smaller (1.7 m quad, the flower ~1 m) so the caster's body stays readable.
    billboard(d2Flower, flowerAt, 1.9 * (0.3 + 0.7 * bloom) * pulse, time * 0.35);
    (d2FlowerMat.uniforms.uI as THREE.IUniform).value = ant * 1.0;
  }
  if (ant > 0.001) {
    d2Glints.set(g++, flowerAt.x, flowerAt.y, flowerAt.z, 0.45, 0.45, time * 2, ant * 0.75, 0.5); // flower core star
    // v3: glints orbiting the flower and motes drawn in toward the palm (as in demo frame 1).
    for (let k = 0; k < 10; k += 1) {
      const a = k * 0.628 + time * (0.9 + (k % 3) * 0.25);
      const r = 0.55 + (k % 4) * 0.12;
      const tw = 0.5 + 0.5 * Math.sin(time * 9 + k * 1.9);
      d2Glints.set(g++, flowerAt.x + Math.cos(a) * r, flowerAt.y + Math.sin(a) * r * 0.85, flowerAt.z + 0.1, 0.1 + 0.08 * tw, 0.1 + 0.08 * tw, 0, ant * (0.35 + 0.5 * tw), 0.35);
    }
    for (let k = 0; k < 8; k += 1) {
      const life = 0.7;
      const a0 = ((t + k * 0.0875) % life) / life;
      const ang = k * 0.785 + 0.3;
      const r = 1.2 * (1 - a0);
      d2Glints.set(g++, flowerAt.x + Math.cos(ang) * r, flowerAt.y + Math.sin(ang) * r * 0.7, flowerAt.z + 0.05, 0.08, 0.08, 0, ant * Math.sin(a0 * Math.PI) * 0.7, 0.3);
    }
  }
  // v2: thicker bands (d2-wind-thick), held close around the caster, gone by the release.
  const windI = active ? smoothstep(0.0, 0.5, t) * (1 - smoothstep(T.release - 0.3, T.release, t)) : 0;
  d2Wind.visible = d2WindB.visible = windI > 0.001;
  if (d2Wind.visible) {
    billboard(d2Wind, v1.set(hx + 0.35, 1.45, HERO.z + 0.15), 3.1 * (0.94 + 0.06 * windI), Math.sin(time * 1.4) * 0.07 + t * 0.3, 840 / 760);
    (d2WindMat.uniforms.uI as THREE.IUniform).value = windI * 0.95;
    billboard(d2WindB, v1.set(hx + 0.25, 1.25, HERO.z + 0.2), 2.7, 2.6 - t * 0.6, -840 / 760);
    (d2WindBMat.uniforms.uI as THREE.IUniform).value = windI * 0.5;
  }
  // One ground seal: full through the charge, fades slowly after the release, gone just after the impact.
  // v3: the seal reads stronger in the charge and clears within 0.2 s of the release (one clean circle at the release).
  const aura = active ? smoothstep(0.0, 0.35, t) * (1 - smoothstep(T.release - 0.08, T.release + 0.08, t)) : 0;
  footSeal.visible = aura > 0.001;
  if (footSeal.visible) {
    footSeal.position.set(hx, 0.04, HERO.z);
    footSeal.scale.set(2.7, 2.7 * (288 / 512) * 1.7, 1);
    footSeal.rotation.z = time * 0.3;
    fbSeal.at(time, aura * 1.15);
  }
  for (const vp of d2Vapour) {
    const a = vp.a + time * 0.4;
    d2Mist.set(mi++, hx + Math.cos(a) * vp.r * 1.2, 0.18 + 0.08 * Math.sin(time * 2 + vp.ph), HERO.z + Math.sin(a) * vp.r, vp.s * 1.3, vp.s * 0.6, vp.ph + time * 0.2, 0.22 * aura);
  }
  for (let k = 0; k < 14; k += 1) {
    const life = 0.9;
    const a0 = ((t + k * 0.137) % life) / life;
    if (!active || t > T.release + 0.2) break;
    const ang = k * 2.4;
    d2Glints.set(g++, hx + Math.cos(ang) * 0.6, 0.2 + a0 * 2.0, HERO.z + Math.sin(ang) * 0.45, 0.14, 0.14, 0, Math.sin(a0 * Math.PI) * ant * 0.8, 0.3);
  }

  // 2. Release — accent: the palm flare and the lance leaving the hand; a quick ring and the caster glow.
  d2Flare.visible = ra >= 0 && ra < 0.32;
  if (d2Flare.visible) {
    const fl = smoothstep(0, 0.025, ra) * (1 - smoothstep(0.06, 0.32, ra));
    const fs = 0.9 + 0.7 * easeOutExpo(clamp01(ra / 0.08));
    billboardAt(d2Flare, handAnchor, fs, fs, D2_GLINT_U, D2_GLINT_V); // the glint's star sits off-centre in glint.png
    (d2FlareMat.uniforms.uI as THREE.IUniform).value = 1.3 * fl;
  }
  muzzle.visible = ra >= 0 && ra < 0.18;
  if (muzzle.visible) {
    billboard(muzzle, handAnchor, 0.9);
    fbMuzzle.at(ra, 0.5 * (1 - smoothstep(0.05, 0.18, ra)), 2);
  }
  // v3: the rune ring behind the hand read as a second formation; replaced by the demo's own plain shockwave ring
  // (d2-ring.png, cut from frame 2): dim, 1.2 → 2.3 m in 0.14 s, gone by 0.2 s; the hand flare stays the accent.
  launchRing.visible = false;
  d2Ring.visible = ra >= 0 && ra < 0.2;
  if (d2Ring.visible) {
    billboard(d2Ring, v1.copy(handAnchor).addScaledVector(lanceTo, -0.2), 1.2 + easeOutExpo(clamp01(ra / 0.14)) * 1.1);
    d2Ring.scale.x *= 0.85;
    (d2RingMat.uniforms.uI as THREE.IUniform).value = 0.75 * smoothstep(0, 0.02, ra) * (1 - smoothstep(0.06, 0.2, ra));
  }
  // Caster glow at the hand: the flare, then a faint leftover frost light until after the impact.
  d2HandLight.position.copy(handAnchor).add(new THREE.Vector3(0.25, 0.1, 0.5));
  d2HandLight.intensity = ra >= 0 ? 14 * Math.exp(-ra * 10) + 1.4 * (1 - smoothstep(0.4, 1.6, ra)) : 3 * ant;
  // Leftover frost on the casting hand: a few twinkles and a wisp of cold vapour for ~1.5 s.
  if (ra >= 0.05 && ra < 1.6) {
    const left = 1 - smoothstep(0.6, 1.6, ra);
    for (let k = 0; k < 6; k += 1) {
      const tw = 0.5 + 0.5 * Math.sin(time * 11 + k * 2.3);
      d2Glints.set(g++, handAnchor.x + Math.cos(k * 1.7) * 0.16, handAnchor.y + Math.sin(k * 2.9) * 0.14 + ((ra * 0.25 + k * 0.05) % 0.3), handAnchor.z + 0.08, 0.1 + 0.06 * tw, 0.1 + 0.06 * tw, 0, 0.75 * tw * left, 0.4);
    }
    for (let k = 0; k < 2; k += 1) {
      const a = (ra * 0.6 + k * 0.5) % 1;
      d2Mist.set(mi++, handAnchor.x + 0.05, handAnchor.y + a * 0.5, handAnchor.z + 0.05, 0.35 + a * 0.5, 0.3 + a * 0.4, k + a, 0.25 * Math.sin(a * Math.PI) * left);
    }
  }

  // 3. Travel — accent: the lance (white-hot tip); sheath, mist tail, peeling edge mist, chips, floor streak + light.
  const flying = active && t >= T.release && t < T.impact;
  lance.visible = lanceB.visible = lanceSheath.visible = d2Tail.visible = d2Lance.visible = d2Tip.visible = d2Streak.visible = flying;
  d2Light.intensity = 0;
  if (flying) {
    const len = D2_LANCE_LEN;
    const tipD = d2TipD(ra, dist);
    lanceTip.copy(handAnchor).addScaledVector(lanceTo, tipD);
    lanceTail.copy(lanceTip).addScaledVector(lanceTo, -len);
    const lw = len / Math.max(0.5, fbLance.meta.aspect);
    placeLancePair(lanceTail, lanceTo, len, lw);
    // v2: the lance starts at the palm (clip plane at the hand, not a hand-length ahead).
    const clipD = lanceTo.dot(handAnchor) - 0.05;
    for (const fb of [fbLance, fbSheath2]) (fb.mat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, clipD);
    (d2TailMat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, clipD - 0.6);
    {
      const qw = len / 0.945;
      axial(d2Lance, d2P.copy(lanceTip).addScaledVector(lanceTo, -0.975 * qw), lanceTo, qw, qw * (280 / 940));
      (d2LanceMat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, clipD);
      (d2LanceMat.uniforms.uI as THREE.IUniform).value = Math.min(1, ra / 0.03) * (0.95 + 0.06 * Math.sin(time * 40));
    }
    fbLance.at(time, 0.14 * Math.min(1, ra / 0.03));
    // White-hot tip (uncapped glint: blooms; the one accent of the travel).
    const ts = 0.8 * (1 + 0.08 * Math.sin(time * 31));
    billboardAt(d2Tip, lanceTip, ts, ts, D2_GLINT_U, D2_GLINT_V);
    (d2TipMat.uniforms.uI as THREE.IUniform).value = 1.05 * Math.min(1, ra / 0.04);
    // Sheath around the body, dimmer than the crystal.
    v2.subVectors(view.camera.position, lanceTip).normalize();
    vSide.crossVectors(lanceTo, v2).normalize();
    vNorm.crossVectors(lanceTo, vSide).normalize();
    m4.makeBasis(vSide.clone().multiplyScalar(0.95), v2.copy(lanceTo).multiplyScalar(len * 0.95), vNorm);
    m4.setPosition(v1.copy(lanceTip).addScaledVector(lanceTo, -len * 0.5));
    lanceSheath.matrix.copy(m4);
    lanceSheath.matrixWorldNeedsUpdate = true;
    fbSheath2.at(time, 0.4 * clamp01(ra / 0.05));
    const tw = D2_TAIL_W;
    d2P.copy(lanceTail).addScaledVector(lanceTo, -D2_TAIL_U * tw);
    axial(d2Tail, d2P, lanceTo, tw, tw * (480 / 780));
    (d2TailMat.uniforms.uI as THREE.IUniform).value = 0.95 * smoothstep(0.02, 0.1, ra);
    // v3 floor glow: a tapered ellipse whose bright head sits under the lance tip, its tail fading back along the path;
    // the cold point light rides over the head.
    const gw = len / 0.61;
    const mid = v1.copy(lanceTip).addScaledVector(lanceTo, -(0.8 - 0.5) * gw);
    d2Streak.position.set(mid.x, 0.05, mid.z);
    d2Streak.rotation.z = Math.atan2(-lanceTo.z, Math.hypot(lanceTo.x, lanceTo.y));
    d2Streak.scale.set(gw, gw * (680 / 1540) * 1.15, 1);
    (d2StreakMat.uniforms.uI as THREE.IUniform).value = 0.85 * smoothstep(0.0, 0.05, ra);
    d2Light.position.set(lanceTip.x - 0.4, 0.8, lanceTip.z + 0.2);
    d2Light.intensity = 7 * smoothstep(0.0, 0.05, ra);
    // Puffs left behind the tail (fade within 0.25 s).
    for (let k = 0; k < 8; k += 1) {
      const f = (k + 0.5) / 8;
      const at = T.release + D2_FORM + f * (flightS - D2_FORM);
      const a = t - at;
      if (a < 0 || a > 0.25) continue;
      v1.copy(handAnchor).addScaledVector(lanceTo, len * 0.6 + f * (dist - len));
      // v3: cold additive wisps at lance height (was a grey normal-blend puff that smudged the floor).
      d2Wisp.set(wi++, v1.x, v1.y + a * 0.3, v1.z + Math.sin(k * 2.3) * 0.2, 0.6 + a * 2.2, 0.35 + a * 1.2, k * 1.7, 0.45 * (1 - a / 0.25));
    }
    // Frost mist peeling off the lance edges: spawned on the body, drifting out and back, gone in 0.35 s.
    for (let k = 0; k < 26; k += 1) {
      const at = T.release + 0.02 + k * 0.0105;
      const a = t - at;
      if (a < 0 || a > 0.35) continue;
      const f = 0.1 + ((k * 0.377) % 1) * 0.75; // along the body from the tip
      const side = k % 2 === 0 ? 1 : -1;
      v1.copy(handAnchor).addScaledVector(lanceTo, d2TipD(at - T.release, dist) - f * len);
      const out = 0.1 + a * 0.8;
      d2Wisp.set(wi++, v1.x - a * 0.5, v1.y + side * out, v1.z + side * out * 0.4, 0.35 + a * 1.6, 0.22 + a * 0.9, k * 1.3 + a * side * 2, 0.6 * smoothstep(0, 0.04, a) * (1 - a / 0.35));
    }
  }
  // v3: tiny faceted ice glints shed from the lance edges (cyan, spinning, twinkling, gone in 0.45 s); were flat chips
  // that read as paper. The few larger chips stay crystal shards, close to the lance and short-lived.
  for (let k = 0; k < 20; k += 1) {
    const at = T.release + 0.03 + k * 0.012;
    const a = active ? t - at : -1;
    if (a < 0 || a > 0.45) continue;
    const f = 0.15 + ((k * 0.613) % 1) * 0.7;
    v1.copy(handAnchor).addScaledVector(lanceTo, d2TipD(at - T.release, dist) - f * D2_LANCE_LEN);
    const side = k % 2 === 0 ? 1 : -1;
    const tw = 0.5 + 0.5 * Math.sin(time * 27 + k * 2.2);
    const sz = 0.09 + (k % 3) * 0.035 + tw * 0.05;
    d2Glints.set(g++, v1.x - a * 0.6, Math.max(0.05, v1.y + side * (0.15 + a * 0.5) - a * a * 3), v1.z + side * (0.1 + a * 0.3), sz, sz, a * 8 + k, (0.4 + 0.6 * tw) * (1 - smoothstep(0.25, 0.45, a)), 0.35);
  }
  for (let k = 0; k < 6; k += 1) {
    const at = T.release + 0.05 + k * 0.035;
    const a = active ? t - at : -1;
    if (a < 0 || a > 0.3) continue;
    const f = 0.3 + ((k * 0.437) % 1) * 0.5;
    v1.copy(handAnchor).addScaledVector(lanceTo, d2TipD(at - T.release, dist) - f * D2_LANCE_LEN);
    const side = k % 2 === 0 ? 1 : -1;
    const sz = 0.2 + (k % 3) * 0.05;
    d2Shards[k % 3]!.set(13 + Math.floor(k / 3), v1.x - a * 0.7, Math.max(0.05, v1.y + side * (0.18 + a * 0.6) - a * a * 4), v1.z + side * (0.12 + a * 0.3), sz * 0.45, sz, a * 9 + k, 1 - smoothstep(0.18, 0.3, a), 0.9);
  }
  if (flying) {
    for (let k = 0; k < 18; k += 1) {
      const sb = (k / 18) * D2_LANCE_LEN * 1.5;
      v1.copy(lanceTip).addScaledVector(lanceTo, -sb);
      const tw2 = 0.5 + 0.5 * Math.sin(time * 23 + k * 2.1);
      d2Glints.set(g++, v1.x, v1.y + Math.sin(k * 1.9) * 0.3, v1.z + Math.cos(k * 2.7) * 0.25, 0.1 + tw2 * 0.08, 0.1 + tw2 * 0.08, 0, (1 - k / 18) * 0.75 * tw2, 0.4);
    }
    d2Sparkles.set(0, lanceTip.x - D2_LANCE_LEN * 0.45, lanceTip.y, lanceTip.z, 1.6, 0.9, time * 0.4, 0.5);
  } else d2Sparkles.hide(0);

  // 4. Impact — accent: the crystal burst on the chest (bright edges bloom); foe flash + shudder, cloud, wide cracks.
  const contact = d2P.copy(chestNow).addScaledVector(lanceTo, -0.45);
  ffImpactQ.visible = ia >= 0 && ia < 0.6;
  if (ffImpactQ.visible) {
    const wImp = 3.0 * ffImpact.meta.aspect;
    billboard(ffImpactQ, v1.copy(contact).addScaledVector(camRight, -(FF_SHATTER_U - 0.5) * wImp), 3.0, 0, ffImpact.meta.aspect);
    (ffImpact.mat.uniforms.uClip as THREE.IUniform).value.set(lanceTo.x, lanceTo.y, lanceTo.z, lanceTo.dot(contact) - 1.2);
    ffImpact.at(ia + 0.35, (1 - smoothstep(0.2, 0.6, ia)) * 0.3, FF_IMPACT_RATE);
  }
  d2Burst.visible = ia >= 0 && ia < 0.9;
  if (d2Burst.visible) {
    const grow = 0.6 + 0.4 * easeOutExpo(clamp01(ia / 0.12));
    const w = D2_BURST_W * grow;
    billboardAt(d2Burst, contact, w, w * (960 / 1040), D2_BURST_U, D2_BURST_V);
    (d2BurstMat.uniforms.uI as THREE.IUniform).value = 1.15 * (1 - smoothstep(0.3, 0.9, ia));
  }
  backing.set(0, 0, -50, 0, 0, 0, 0, 0);
  v1.copy(contact).addScaledVector(lanceTo, -1.4);
  backing.set(1, v1.x, v1.y, v1.z + 0.3, 3.2, 2.4, 0.9, ia >= 0 && ia < 0.5 ? 0.6 * (1 - smoothstep(0.2, 0.5, ia)) : 0);
  backing.commit();
  backing.mesh.visible = ia >= 0 && ia < 0.5;
  for (const d of d2ImpactShards) {
    const da = ia - d.delay;
    if (da < 0 || da > 1.1) continue;
    const y = Math.max(0.06, CHEST.y + d.vy * da - 7 * da * da);
    const s = d.s * 1.25 * (1 - smoothstep(0.75, 1.1, da));
    d2Shards[d.tex]!.set(d.slot, contact.x + d.vx * da * 0.75, y, contact.z + d.vz * da * 0.6, s * 0.45, s, d.spin * da + d.vx, 1, (d.big ? 1.2 : 0.8) * Math.exp(-da * 2.5));
  }
  // Large frost cloud (+0.05 s): dust puffs to ~3.5 m around the foe and the Firefly mist; soft, not the accent.
  for (const p of d2Puffs) {
    const pa2 = ia - p.delay;
    if (pa2 < 0 || pa2 > 1.2) continue;
    const gg = easeOutExpo(clamp01(pa2 / 0.6));
    const sz = p.s * 1.0 * (0.5 + gg);
    d2Mist.set(mi++, contact.x - 0.3 + Math.cos(p.a) * p.d * 1.0 * gg, 0.4 + p.up * 1.5 + gg * 0.5, TARGET.z + Math.sin(p.a) * p.d * 0.8 * gg, sz * 1.1, sz * 0.8, p.rot + pa2 * 0.4, 0.12 * smoothstep(0, 0.06, pa2) * (1 - smoothstep(0.3, 1.0, pa2)));
  }
  // v3: the Firefly frost cloud kept near the foe's base, smaller, drifting up, gone by 1.5 s (was a 2 s flat band).
  ffMistQ.visible = ia >= 0.05 && ia < 1.5;
  if (ffMistQ.visible) {
    billboard(ffMistQ, v1.set(fx0 - 0.25, 0.75 + 0.6 * easeOutCubic(clamp01(ia / 1.5)), TARGET.z + 0.6), 3.0 * (1 + 0.15 * clamp01(ia / 1.5)), 0, ffMist.meta.aspect);
    ffMist.at(ia - 0.05, 0.7 * smoothstep(0.05, 0.3, ia) * (1 - smoothstep(0.7, 1.5, ia)));
  }
  // v3 radial frost cracks (d2-cracks-radial) grow out from the impact point in 0.22 s with bright tips, a soft glow
  // under them; they spread under the knockback path and the block, then dissolve through the aftermath.
  d2Cracks.visible = d2CrackGlow.visible = ia >= 0 && t < T.end;
  if (d2Cracks.visible) {
    const gr = easeOutExpo(clamp01(ia / 0.22)) * 1.25;
    const dis = smoothstep(0.9, T.end - T.impact, ia) * 1.1;
    const cw = 5.4;
    for (const [m, mat, y] of [[d2Cracks, d2CracksMat, 0.05], [d2CrackGlow, d2CrackGlowMat, 0.045]] as const) {
      m.position.set(TARGET.x + 1.0, y, TARGET.z + 0.1);
      m.rotation.z = 0.35;
      m.scale.set(cw, cw * 0.9, 1);
      (mat.uniforms.uR as THREE.IUniform).value = gr;
      (mat.uniforms.uD as THREE.IUniform).value = dis;
    }
    (d2CracksMat.uniforms.uI as THREE.IUniform).value = 0.75 - 0.25 * smoothstep(0.3, 1.2, ia);
    (d2CrackGlowMat.uniforms.uI as THREE.IUniform).value = 0.3 + 0.7 * Math.exp(-ia * 2.5);
  }

  // 5. Aftermath — accent: the foe inside a thick frosted ice block; floating and falling shards, frost patch.
  const thawA = ia - frozenSpan;
  const bt = ia - D2_BLOCK_AT;
  d2Block.visible = d2BlockFill.visible = d2BlockEdge.visible = bt >= 0 && thawA < 0.15;
  if (d2Block.visible && dummy !== null) {
    const out = thawA > 0 ? clamp01(thawA / 0.15) : 0;
    v1.set(fx0 - 0.3, 1.3 + (dummy.position.y - dummyBaseY), TARGET.z + 0.15);
    const bs = 3.3 * (1 + out * 0.08);
    billboard(d2Block, v1, bs);
    billboard(d2BlockEdge, v1, bs);
    blockAt.copy(v1);
    billboard(d2BlockFill, v1.addScaledVector(camFwdD2(), 0.02), bs);
    const wipe = bt < 0.3 ? easeOutCubic(bt / 0.3) * 1.06 : 2;
    (d2BlockMat.uniforms.uWipe as THREE.IUniform).value = wipe;
    (d2BlockFillMat.uniforms.uWipe as THREE.IUniform).value = wipe;
    (d2BlockEdgeMat.uniforms.uWipe as THREE.IUniform).value = wipe;
    // Specular band sweeping across the facets (one pass as it forms, then slow passes) and a held rim.
    (d2BlockEdgeMat.uniforms.uSweep as THREE.IUniform).value = -0.4 + ((bt * 0.9) % 2.4);
    (d2BlockEdgeMat.uniforms.uI as THREE.IUniform).value = (1 - out) * smoothstep(0.15, 0.45, bt) * 1.0;
    // Twinkling glints on the facet corners (image points of d2-block.png).
    for (let k = 0; k < D2_BLOCK_VERTS.length; k += 1) {
      const [u, vv] = D2_BLOCK_VERTS[k]!;
      const tw = Math.max(0, Math.sin(time * 3.1 + k * 2.3));
      d2P.copy(blockAt).addScaledVector(camRight, (u - 0.5) * bs).addScaledVector(camUpD2(), (0.5 - vv) * bs);
      const gs = 0.12 + 0.2 * tw * tw;
      d2Glints.set(g++, d2P.x, d2P.y, d2P.z, gs, gs, k, (1 - out) * smoothstep(0.3, 0.6, bt) * (0.25 + 0.75 * tw * tw), 0.5);
    }
    (d2BlockMat.uniforms.uI as THREE.IUniform).value = 1.15 * (1 - out) * (1 - 0.1 * smoothstep(0.3, 0.9, bt));
    (d2BlockFillMat.uniforms.uI as THREE.IUniform).value = (1 - out) * smoothstep(0.05, 0.3, bt);
  }
  for (let k = 0; k < 6; k += 1) {
    const at = D2_BLOCK_AT + 0.15 + k * 0.17;
    const a = ia - at;
    if (a < 0 || a > 0.9 || thawA > 0) continue;
    const sz = 0.18 + (k % 3) * 0.06;
    d2Shards[k % 3]!.set(23 + Math.floor(k / 3), fx0 - 1.4 + ((k * 37) % 7) * 0.14, Math.max(0.05, 3.4 - a * a * 4.5 - a * 0.6), TARGET.z + ((k * 13) % 5) * 0.1 - 0.2, sz * 0.45, sz, a * 4 + k, 1 - smoothstep(0.6, 0.9, a), 0.6);
  }
  // Shards floating around the block, slowly turning (frame 5).
  const floatI = bt >= 0.2 && thawA < 0 ? smoothstep(0.2, 0.5, bt) : 0;
  if (floatI > 0) {
    for (let k = 0; k < 9; k += 1) {
      const a = k * 0.698 + time * 0.35;
      const r = 1.65 + (k % 2) * 0.25;
      const sz = 0.2 + (k % 3) * 0.07;
      d2Shards[k % 3]!.set(26 + Math.floor(k / 3), fx0 - 0.3 + Math.cos(a) * r, 0.9 + (k % 3) * 0.8 + Math.sin(time * 1.3 + k) * 0.15, TARGET.z + Math.sin(a) * r * 0.6, sz * 0.45, sz, time * 0.8 + k, floatI * 0.9, 0.7);
      if (k % 2 === 0) d2Glints.set(g++, fx0 - 0.3 + Math.cos(a + 0.4) * r, 1.2 + (k % 3) * 0.7, TARGET.z + Math.sin(a + 0.4) * r * 0.6, 0.16, 0.16, 0, floatI * 0.7 * (0.5 + 0.5 * Math.sin(time * 9 + k)), 0.4);
    }
  }
  d2Crust.visible = ia >= 0.3 && t < T.end;
  if (d2Crust.visible) {
    const gr = easeOutCubic(clamp01((ia - 0.3) / 0.6));
    d2Crust.position.set(fx0 - 0.1, 0.04, TARGET.z + 0.1);
    d2Crust.scale.set(4.3, 3.3, 1);
    (d2CrustMat.uniforms.uR as THREE.IUniform).value = 0.4 + 0.6 * gr;
    (d2CrustMat.uniforms.uI as THREE.IUniform).value = 1.1 * gr * (1 - smoothstep(T.end - 1.0, T.end, t));
  }
  ffThawQ.visible = thawA >= 0 && thawA < 0.9;
  if (ffThawQ.visible) {
    billboard(ffThawQ, v1.set(fx0, 1.2, TARGET.z), 3.1, 0.6, ffThaw.meta.aspect);
    ffThaw.at(thawA, smoothstep(0, 0.05, thawA) * (1 - smoothstep(0.4, 0.9, thawA)) * 0.8, FF_IMPACT_RATE * 1.2);
  }
  for (const c of d2ThawShards) {
    if (thawA < 0 || thawA > 1.0) continue;
    const y = Math.max(0.06, c.y + c.vy * thawA - 8 * thawA * thawA);
    const s = c.s * (1 - smoothstep(0.6, 1.0, thawA));
    d2Shards[c.tex]!.set(c.slot, fx0 + Math.cos(c.a) * (0.6 + c.sp * thawA), y, TARGET.z + Math.sin(c.a) * (0.5 + c.sp * thawA * 0.7), s * 0.45, s, c.spin * thawA, 1, 1.0 * Math.exp(-thawA * 3));
  }

  for (let i = mi; i < d2Mist.count; i += 1) d2Mist.hide(i);
  for (let i = wi; i < d2Wisp.count; i += 1) d2Wisp.hide(i);
  d2Wisp.commit();
  for (let i = g; i < d2Glints.count; i += 1) d2Glints.hide(i);
  d2Mist.commit();
  d2Glints.commit();
  d2Sparkles.commit();
  for (const b of d2Shards) b.commit();
  for (const m of [d2Wisp.mesh, d2Mist.mesh, d2Glints.mesh, d2Sparkles.mesh, ...d2Shards.map((b) => b.mesh)]) m.visible = true;

  // Foe reaction: a short white-blue body flash and a shudder on the hit, the colour drains icy, then the block.
  // Cold rim light from the hero side at the impact; a soft inner light while frozen.
  // v3: no flat white body (it read as a plaster statue): a cyan tint capped at 40 % for 0.2 s plus a cold Fresnel rim,
  // the grey crack overlay kept low so the foe's green and brown stay; inside the block it goes darker and bluer.
  const frozen = iceU.uFrozen.value;
  for (const d of dummyMats) {
    if (ia >= 0 && ia < 0.22) {
      d.m.emissive.setRGB(0.3, 0.62, 1.0);
      d.m.emissiveIntensity = 0.3 * Math.exp(-ia * 12);
    } else d.m.emissiveIntensity = 0;
  }
  iceU.uFrozen.value = active && ia >= 0 ? frozen * (0.3 * smoothstep(0.02, 0.22, ia) + 0.5 * smoothstep(D2_BLOCK_AT, D2_BLOCK_AT + 0.3, ia)) : 0;
  iceU.uIceTex.value = 0.15;
  iceU.uIceRim.value = active && ia >= 0 ? frozen * (0.5 * Math.exp(-ia * 6) + 0.3 * smoothstep(D2_BLOCK_AT, D2_BLOCK_AT + 0.3, ia)) : 0;
  if (dummy !== null) {
    // Hit reaction on top of the round-8 knockback (hop, skid, lean): a hard shudder and a recoil snap back in the first
    // 0.25 s, then the lean is held as the freeze pose.
    const sh = ia >= 0 && ia < 0.6 ? Math.exp(-ia * 7) : 0;
    dummy.position.z = TARGET.z + Math.sin(ia * 75) * 0.1 * sh;
    dummy.rotation.x = Math.sin(ia * 61 + 1.1) * 0.07 * sh;
    if (ia >= 0 && ia < 0.25) dummy.rotation.z -= Math.sin((ia / 0.25) * Math.PI) * 0.14;
  }
  stage.impactLight.color.set(0xbfe6ff);
  stage.impactLight.position.set(fx0 - 1.6, 1.8, TARGET.z + 1.4);
  stage.impactLight.distance = 9;
  stage.impactLight.intensity = active && ia >= 0 ? 5 * Math.exp(-ia * 8) + (bt >= 0 && thawA < 0 ? 2.2 * smoothstep(0, 0.3, bt) : 0) : 0;
}
const d2CamFwd = new THREE.Vector3();
const d2CamUp = new THREE.Vector3();
const blockAt = new THREE.Vector3();
/** Facet corners of d2-block.png (u from the left, v from the top) for the twinkling glints. */
const D2_BLOCK_VERTS: readonly (readonly [number, number])[] = [
  [0.6, 0.05], [0.33, 0.14], [0.86, 0.22], [0.16, 0.42], [0.93, 0.52], [0.47, 0.33], [0.2, 0.78], [0.84, 0.84], [0.66, 0.6],
];
function camUpD2(): THREE.Vector3 {
  return d2CamUp.setFromMatrixColumn(view.camera.matrixWorld, 1);
}
/** Unit vector from the camera into the scene (puts the block fill a hair behind the facets). */
function camFwdD2(): THREE.Vector3 {
  return view.camera.getWorldDirection(d2CamFwd);
}

// ---------------------------------------------------------------- post + camera (real time: they live through the hitstop)
function updatePost(): void {
  uni("uTime").value = clock;
  const r9On = R9 && !FF && !D2;
  if (sinceImpact < 0) {
    resetImpactPostUniforms(impactPass);
    stage.bloom.strength = D2 ? 0.3 : BLOOM_BASE; // demo2d v3: low bloom so the palette stays blue/cyan
    if (r9On && casting && effT >= T.release && effT < T.impact) {
      // r9 v4: a strong bloom through the flight (the lance blazes), a muzzle flash + chroma pulse at the release.
      const la = effT - T.release;
      stage.bloom.strength = 0.55 + 0.45 * Math.exp(-la * 18) + 0.2 * clamp01(la / 0.5); // r9 v6: a quick bloom pulse at launch // r9 v5: the glow grows with the flight
      setImpactTargetWorldPos(impactPass, handAnchor, view.camera);
      uni("uFlash").value = 0.12 * Math.exp(-la * 35);
      uni("uChroma").value = 0.003 * Math.exp(-la * 18);
      if (la > 0.08) {
        setImpactTargetWorldPos(impactPass, v1.copy(lanceTip).addScaledVector(lanceTo, -1.5), view.camera);
        uni("uHeatHaze").value = 0.7;
      }
      return;
    }
    // Round 6: a light heat-haze shimmer behind the flying lance (the kit's localized haze, centred 1.5 m behind the tip).
    if (casting && effT >= T.release && effT < T.impact) {
      setImpactTargetWorldPos(impactPass, v1.copy(lanceTip).addScaledVector(lanceTo, -1.5), view.camera);
      uni("uHeatHaze").value = 0.55;
    }
    return;
  }
  const a = sinceImpact;
  if (r9On) {
    // r9 v4 (owner: "vụ nổ cần phải mạnh mẽ", like the kit sample): the kit's ImpactPostPass at full use on the blast:
    // radial flash (very bright for ~3–5 frames, then gone), chroma, zoom blur, a big optical shockwave with its fringe,
    // an icy colour wash and an HDR bloom spike; the frame reads again within ~10 frames.
    setImpactTargetWorldPos(impactPass, v1.copy(CHEST).addScaledVector(lanceTo, -R9_CONTACT_BACK), view.camera);
    uni("uImpactFrame").value = 0;
    uni("uFlash").value = 0.18 * Math.exp(-a * 45); // r9 v7: less white sheet, the icy wash carries the peak // r9 v5: the radial flash read as a white sphere; the spike is screen-wide below
    uni("uChroma").value = 0.016 * Math.exp(-a * 7);
    uni("uRadialBlur").value = 0.018 * Math.exp(-a * 14); // r9 v8: lighter, so the spikes keep their shape
    uni("uShockChroma").value = 0; // r9 v8: the fringe and the strong warp smeared the crystals into wavy "blue fire" cards
    const sp = clamp01(a / 0.55);
    uni("uShockwaveProgress").value = easeOutCubic(sp) * 0.85;
    uni("uShockwaveStrength").value = a < 0.55 ? 0.4 * (1 - sp) : 0; // r9 v8: a clean optical ripple (v7 1.25 warped the blast)
    uni("uColorWash").value = 0.55 * Math.exp(-a * 32) + 0.15 * Math.exp(-a * 6); // a brief screen-wide icy spike (r9 v7: a touch more, so the peak is cyan)
    uni("uHeatHaze").value = 0;
    stage.bloom.strength = BLOOM_BASE + 0.55 * Math.exp(-a * 12) + 0.3 * Math.exp(-a * 5); // r9 v7: a lower, longer spike (no white sheet)
    if (flashFrames > 0) flashFrames -= 1;
    return;
  }
  uni("uShockChroma").value = 0;
  setImpactTargetWorldPos(impactPass, v1.copy(CHEST), view.camera);
  uni("uImpactFrame").value = 0; // no full-screen frame (owner 28/11: the A3 rectangle "không đẹp"); climax is in-world
  uni("uFlash").value = flashFrames > 0 && !FF && !D2 && !R9 ? 0.35 : 0; // r9: no white flash frame // firefly variant: no white flash frame // 2 frames, capped (round 3)
  if (flashFrames > 0) flashFrames -= 1;
  uni("uChroma").value = 0;
  // Round 5: a short, small ring only (< 0.3 s, radius ≤ ~0.3 of the screen) so the floor never ripples.
  uni("uShockwaveProgress").value = clamp01(a / 0.26) * 0.28;
  uni("uShockwaveStrength").value = a < 0.26 ? 0.55 * (1 - a / 0.26) : 0;
  uni("uColorWash").value = (R9 && !FF && !D2 ? 0.07 : 0.15) * Math.exp(-a * 5);
  stage.bloom.strength = D2 ? 0.3 + 0.12 * Math.exp(-a * 4) : BLOOM_BASE; // demo2d: only the burst edges pass the threshold
}

function updateCamera(dt: number, t: number): void {
  // Showcase framing: close on the caster for the wind-up and the strike, pull out with the lance to the foe.
  // Round 5: eased push-in over 0.7 s, eased return over 0.75 s from just before the release; no snaps.
  const close = params.get("cam") === "close" || D2 ? 0 : t < T.end ? smoothstep(0.0, 0.7, t) * (1 - smoothstep(0.85, T.release + 0.05, t)) : 0;
  // Round 7: the push completes by the contact and holds still through the knockback (motion reads against a still frame).
  const push = D2 ? 0 : t < T.end ? smoothstep(T.release, T.impact, t) * (1 - smoothstep(T.impact + 1.2, T.end, t)) : 0;
  // r9 v3: a short camera kick toward the hit (0.35 m in 2 frames, eased back over ~0.3 s).
  const kick = R9 && !FF && !D2 && sinceImpact >= 0 && sinceImpact < 0.5 ? Math.min(1, sinceImpact / 0.03) * Math.exp(-sinceImpact * 9) * 0.6 : 0;
  // r9 v9: ease out at the contact so the caster, the foe group and the whole 8.5 m ring stay in frame.
  const aoe = R9 && !FF && !D2 && t < T.end ? smoothstep(T.impact - 0.08, T.impact + 0.22, t) * (1 - smoothstep(T.impact + 1.6, T.end, t)) : 0;
  const dist = CAM.dist - push * 0.6 - kick * 0.6 - close * 4.5 + aoe * R9_AOE_CAM.dist;
  const cx = CAM.x + push * 1.7 + close * (HERO.x + 1.4 - CAM.x) + aoe * R9_AOE_CAM.x; // frames the knockback landing spot too
  if (D2) {
    const wide = t < T.end ? smoothstep(T.release - 0.2, T.impact + 0.02, t) * (1 - smoothstep(T.end - 0.5, T.end, t)) : 0;
    placeCamera(view.camera, CAM.tilt, THREE.MathUtils.lerp(D2_CAM.dist, D2_CAM.wDist, wide), THREE.MathUtils.lerp(D2_CAM.x, D2_CAM.wX, wide), CAM.z, CAM.y);
  }
  else placeCamera(view.camera, CAM.tilt - close * 14, dist, cx, CAM.z + aoe * R9_AOE_CAM.z, CAM.y + close * 0.35);
  trauma = Math.max(0, trauma - (R9 && !FF && !D2 ? 2.3 : 1.5) * dt); // r9 v6: a touch longer // r9 v4: strong but short
  if (trauma > 0) {
    const s = trauma * trauma;
    const n1 = Math.sin(clock * 53.1) * 0.6 + Math.sin(clock * 97.3) * 0.4;
    const n2 = Math.sin(clock * 61.7 + 1.3) * 0.6 + Math.sin(clock * 89.9 + 2.1) * 0.4;
    camRight.setFromMatrixColumn(view.camera.matrixWorld, 0);
    camUp.setFromMatrixColumn(view.camera.matrixWorld, 1);
    const amp = R9 && !FF && !D2 ? 0.78 : 0.32; // r9 v6: stronger still // r9 v5: harder
    view.camera.position.addScaledVector(camRight, n1 * amp * s).addScaledVector(camUp, n2 * amp * s);
    view.camera.rotateZ(Math.sin(clock * 47.9 + 0.7) * (R9 && !FF && !D2 ? 0.035 : 0.025) * s);
  }
  view.camera.updateMatrixWorld();
}

// ---------------------------------------------------------------- loop
let frames = 0;
let fpsSince = performance.now();
let fpsNow = 0;

function step(dt: number): void {
  clock += dt;
  let edt = dt;
  if (hitstop > 0) {
    const used = Math.min(hitstop, dt);
    hitstop -= used;
    edt = dt - used;
  }
  if (casting) {
    const prev = effT;
    effT += edt;
    if (!impactDone && prev < T.impact && effT >= T.impact) {
      impactDone = true;
      effT = T.impact;
      const r9On = R9 && !FF && !D2;
      hitstop = r9On ? 0.067 : HITSTOP_S; // r9 v6: 4 frames of hit-stop
      sinceImpact = 0;
      flashFrames = 2;
      trauma = Math.min(1, trauma + (r9On ? 1.0 : 0.85));
      edt = 0;
    }
    if (effT > T.end) casting = false;
  }
  if (sinceImpact >= 0) sinceImpact += dt;
  if (hero !== null) hero.update(hitstop > 0 ? 0 : edt);
  updateCamera(dt, effT);
  chestNow.set(dummy !== null ? dummy.position.x : TARGET.x, 1.35, TARGET.z);
  bodyMotion(effT);
  updateHand();
  evaluate(effT);
  updatePost();
  view.render(dt);
  frames += 1;
  const now = performance.now();
  if (now - fpsSince > 500) {
    fpsNow = (frames * 1000) / (now - fpsSince);
    frames = 0;
    fpsSince = now;
  }
}

function resize(): void {
  view.resize();
  uni("uAspect").value = host!.clientWidth / Math.max(1, host!.clientHeight);
}
window.addEventListener("resize", resize);
resize();

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    cast();
  } else if (e.code === "KeyB") stage.bloom.enabled = !stage.bloom.enabled;
  else if (e.code === "KeyF") setVariant(!FF, "firefly");
  else if (e.code === "KeyD") setVariant(!D2, "demo2d");
  else if (e.code === "KeyR") setVariant(!R9, "r9");
  else if (e.code === "KeyN") {
    // 29/11: the Frost Rain variant is its own module (src/lab/frost-rain); reload into it.
    params.set("variant", "rain");
    location.search = params.toString();
  }
});

if (showUi) {
  const label = document.createElement("div");
  label.style.cssText = "position:absolute;left:16px;top:12px;font:600 14px system-ui;color:#e8f6ff;text-shadow:0 1px 3px #000;pointer-events:none";
  label.textContent = "Frost Lance · AAA VFX lab · Space cast · B bloom · R r9 / round 8 · F Firefly variant · D 2D-demo variant · N Frost Rain";
  host.append(label);
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  requestAnimationFrame(frame);
}

const ready = Promise.all([look.ready, loadActors(), Promise.all(fbJobs)]).then(() => {
  updateHand();
  if (!fixed)
    requestAnimationFrame((n) => {
      last = n;
      requestAnimationFrame(frame);
    });
  else step(0);
});

/** Records the canvas in real time (MediaRecorder) while casting at `castTimes` (s from the start). */
async function record(ms: number, castTimes: readonly number[]): Promise<{ b64: string; fps: number; frames: number }> {
  const stream = view.canvas.captureStream(60);
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 24_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  let count = 0;
  const t0 = performance.now();
  const counter = (): void => {
    count += 1;
    if (performance.now() - t0 < ms) requestAnimationFrame(counter);
  };
  requestAnimationFrame(counter);
  const timers = castTimes.map((s) => window.setTimeout(cast, s * 1000));
  rec.start(250);
  await new Promise((r) => window.setTimeout(r, ms));
  await new Promise<void>((r) => {
    rec.onstop = () => r();
    rec.stop();
  });
  for (const id of timers) window.clearTimeout(id);
  const buf = new Uint8Array(await new Blob(chunks, { type: mime }).arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { b64: btoa(bin), fps: (count * 1000) / ms, frames: count };
}

(window as unknown as { __lab: unknown }).__lab = {
  ready,
  cast,
  step: (dt: number, n = 1) => {
    for (let i = 0; i < n; i += 1) step(dt);
  },
  record,
  fps: () => fpsNow,
  state: () => ({ effT, hitstop, sinceImpact, casting, hand: handBone?.name ?? null, clip: castClip, variant: D2 ? "demo2d" : FF ? "firefly" : R9 ? "r9" : "round8" }),
  variant: (on: boolean, mode: "firefly" | "demo2d" | "r9" = "firefly") => setVariant(on, mode),
  bloom: (on: boolean) => {
    stage.bloom.enabled = on;
  },
};
