/*
 * MIT License
 *
 * Copyright (c) 2026 Majid Manzarpour
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
// Source: games/immortality-cultivation/src/lab/frost-rain/{main,parts}.ts (29/11/2026; adapted: authoritative world ticks, runtime assets, no lab host).
import * as THREE from "three";
import type { SimEvent } from "../../content/types";
import { FROST_LANCE } from "../../content/data/frost-lance";
import type { Renderer3D } from "../renderer";
import { createFormation } from "../fx/formation";
import { reducedVfx } from "../reduced-motion";
import { clamp01, createPolarRingGeometry, easeInCubic, easeOutBack, easeOutCubic, pulseEnvelope, smoothstep } from "./aaa-vfx";
import { V, Flipbook, SpriteBatch, FlakeBatch, ShellBatch, PathRibbon, backingMat, stillMat, cellRect, quad, groundQuad, loadTex, loadJobs, ribbonFb, setI, setHole, setScreenHole, DAIS_MASK_GLSL, retainRainTextures, releaseRainTextures, warmRainTextures } from "./frost-rain-parts";
type Meta = NonNullable<Extract<SimEvent,{type:"skill-fx"}>["frost"]>;
const effect = FROST_LANCE.effect;
if(effect.kind!=="frost-lance") throw new Error("frost-lance data missing");
const FX = effect;

export interface RainVictim { x: number; y: number; z: number; size: number; age: number; remaining: number; dead?: boolean; breakAge?: number }
export function rainHash(castId: number, block: number, channel: number): number {
  let h = Math.imul(castId ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(block + 1, 0xc2b2ae35) ^ Math.imul(channel + 1, 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}
export const rainVariant = (id: number, k: number): number => k === 0 ? 3 : rainHash(id, k, 0) % 4;
export const rainCrown = (id: number, k: number): number => k === 0 ? 0 : rainHash(id, k, 1) % 4;
export const rainStartTick = (impact: number): number => impact - FX.fallTicks - 30;
export function rainRingRadius(ageTicks: number, radiusMm = FX.radiusMm): number {
  const f = Math.max(0, Math.min(FX.ringMm.length - 1, ageTicks)), k = Math.floor(f);
  const mm = FX.ringMm[k]! + (FX.ringMm[Math.min(k + 1, FX.ringMm.length - 1)]! - FX.ringMm[k]!) * (f - k);
  return mm / FX.radiusMm * radiusMm / 1000;
}
export interface RainLights { group: THREE.Group; hand: THREE.PointLight; sky: THREE.PointLight; strikes: THREE.PointLight[] }
export function createRainLights(layer: THREE.Group): RainLights {
 const group = new THREE.Group(); group.name = "frost-lights"; group.visible = true;
 const hand = new THREE.PointLight(0x7fd4ff, 0, 12, 1.6), sky = new THREE.PointLight(0x8fd0ff, 0, 34, 1.2);
 const strikes = Array.from({length:4}, () => new THREE.PointLight(0x8fd8ff, 0, 18, 1.5));
 group.add(hand, sky, ...strikes); layer.add(group); return {group, hand, sky, strikes};
}
export function createFrostRain(view: Renderer3D, fx: THREE.Group, sharedLights?: RainLights, reduced: () => boolean = () => false) {
 const lights = sharedLights ?? createRainLights(view.layers.fx);
 retainRainTextures();
 const materialSet = new Set<THREE.Material>();
 const geometrySet = new Set<THREE.BufferGeometry>();
 const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), basisSide = new THREE.Vector3();
 const RAIN = { falls: FX.falls, fallTicks: FX.fallTicks, chargeTicks: FX.chargeTicks };
 const R = FX.radiusMm / 1000, TICK = 1 / 60;
 const HERO_P = new THREE.Vector3(), skyC = new THREE.Vector3();
 let formationR = 12, tick = 0, castTick = 0, lastImpact = 0, END_TICK = 0, castPhase = 0;
 let latestImpact = -1;
 const falls: { gx:number; gz:number; sx:number; sy:number; sz:number; dir:THREE.Vector3; len:number; rot:number; seeds:number[]; radiusMm:number; impactTick:number; crownM:number }[] = [];
 const impactTick = (k:number):number => (falls[k]?.impactTick ?? (castTick + lastImpact)) - castTick;
 const fallTick = (k:number):number => impactTick(k) - FX.fallTicks;
 const isLast = (k:number):boolean => k === falls.length - 1;
 const ownsStrike = (k:number):boolean => !falls.some((f,j)=>j>k && j%4===k%4 && tick>=rainStartTick(f.impactTick));
 const peakK = (k:number):number => isLast(k) ? 1.2 : k === 0 ? 1 : 0.88;
 const sizeK = (k:number):number => isLast(k) ? 1.22 : k === 0 ? 1 : 0.95;
 // xa12 r3: the old crown holds as a dim solid silhouette under the next strike; only the newest stays bright.
 const crownHold = (k:number):number => isLast(k) ? 0.7 : 0.55;
 // xa7 v4 (judges: 1-2 lances in the air, short falls): each lance flies longer from high in the seal, so 2-3 are in the
 // air at once; every impact tick stays the sim's. The first lance leaves once the seal has opened (cast +22 ticks).
 const FLY_MAX = 30, PRE_TICKS = 0;
 const flyTicks = (k:number):number => Math.max(FX.fallTicks, Math.min(FLY_MAX, impactTick(k) - 24));
 const startTick = (k:number):number => impactTick(k) - flyTicks(k);
 const preU = (k:number):number => PRE_TICKS / flyTicks(k);
 /** xa7 v4 (judges: the ice covered the hero's ring): ground frost fades out over the caster's dais (m). */
 const DAIS_R = 4.6;
 // The painted formation is 11 m across; keep the entire 5.5 m disc inside the screen mask's zero-alpha core.
 const DAIS_SCREEN_R = 6.2;
 const hitStop = (a:number):number => a < 0.05 ? a * 0.25 : a - 0.0375;
 const rainBox = { x0:0,x1:0,z0:0,z1:0 };
 let snow: {x:number;z:number;y0:number;vy:number;t0:number;size:number;cell:number;sway:number;w:number;ph:number;spin:number;flipW:number;blur:number;alpha:number;big:boolean;glint:boolean}[] = [];
 const crackedTex = loadTex(V + "ice-ult/cracked-surface.png");
 crackedTex.wrapS = crackedTex.wrapT = THREE.RepeatWrapping;
 const dustTex = loadTex(V + "ice-ult/dust.png");
const glints = new SpriteBatch(fx, V + "ice-ult/glint.png", 1600, 1, true, new THREE.Color(1.3, 1.6, 2.0), 2.2, 2.0);
const flares = new SpriteBatch(fx, V + "ice-ult/glint.png", 48, 1, true, new THREE.Color(1.15, 1.5, 2.1), 2.4, 3.0);
flares.mesh.renderOrder = 8;
const mist = new SpriteBatch(fx, V + "ice-ult/dust.png", 360, 1, false, new THREE.Color(0.4, 0.64, 1.05));
const clusters = [0, 1, 2, 3].map((k) => new SpriteBatch(fx, V + `ice-ult/cluster-${k}.png`, 30, 0, false, new THREE.Color(1, 1, 1), 1.4, 1.2));
const shards = [0, 1, 2].map((k) => new SpriteBatch(fx, V + `ice-ult/shard-${k}.png`, 220, 1, false, new THREE.Color(0.62, 0.86, 1.18), 1.8, 1.3));
const flakes = new FlakeBatch(fx, V + "ice-snow/snowflakes.v1-try1.png", 1000, 4, 4, 1.8);
const puffs = new FlakeBatch(fx, V + "ice-snow/snow-puff.v1-try2.png", 96, 2, 2, 1.0);
((puffs.mesh.material as THREE.ShaderMaterial).uniforms.uTint as THREE.IUniform).value = new THREE.Color(0.5, 0.74, 1.1);
const allBatches = [glints, flares, mist, ...clusters, ...shards];

// ---------------------------------------------------------------- 1. charge: hand + caster seal
const fbOrb = new Flipbook("ice/ice-orb-loop", { mono: 1, tint: new THREE.Color("#8fdcff"), boost: 1.7, cap: 1.4 });
const handOrb = quad(fx, fbOrb.mat); handOrb.name = "frost-hand-orb";
const fbVortex = new Flipbook("ice/ice-vortex-loop", { boost: 1.2 });
const handVortex = quad(fx, fbVortex.mat);
const fbSeal = new Flipbook("ice/ice-caster-seal", { boost: 1.5, ground: true });
const footSeal = groundQuad(fx, fbSeal.mat, 0.04);
const fbHandRel = new Flipbook("ice/ice-release", { boost: 1.5, cap: 1.3 });
const handRel = quad(fx, fbHandRel.mat);
const fbHandRays = new Flipbook("light/light-impact", { mono: 1, tint: new THREE.Color("#c8ecff"), boost: 1.6, cap: 1.5 });
const handRays = quad(fx, fbHandRays.mat);
const fbSheath = new Flipbook("ice/ice-sheath-loop", { boost: 1.0 });
const bodySheath = quad(fx, fbSheath.mat);
const handLight = lights.hand;
/** v5 frost sigil in the raised hand (concept frame 1): the owner-approved snowflake atlas, fern star + inner star. */
const handSigilMat = stillMat(V + "ice-snow/snowflakes.v1-try1.png", true, new THREE.Color(1.15, 1.45, 1.85), 2.4, cellRect(3, 4, 4));
handSigilMat.depthTest = false;
const handSigil = quad(fx, handSigilMat);
handSigil.renderOrder = 11;
const handSigil2Mat = stillMat(V + "ice-snow/snowflakes.v1-try1.png", true, new THREE.Color(0.7, 1.05, 1.6), 1.6, cellRect(7, 4, 4));
handSigil2Mat.depthTest = false;
const handSigil2 = quad(fx, handSigil2Mat);
handSigil2.renderOrder = 10;

// ---------------------------------------------------------------- 1b. shared array; preserve the owner-approved frost recipe.
const formation = createFormation({ element: "ice", onGround: true, radiusM: 12, layers: [
  {id:"arcs",image:V+"sigils/ice/ice-arcs.png",rotation:0.16,ratio:1,intensity:0.7,tint:new THREE.Color(0.6,1,1.7),cap:1.25,height:0,order:1},
  {id:"grid",image:V+"sigils/ice/ice-hex.png",rotation:-0.25,ratio:0.78,intensity:0.42,tint:new THREE.Color(0.5,0.9,1.6),cap:1.1,height:0.00625,order:1},
  {id:"spiral",image:V+"sigils/ice/ice-spiral.png",rotation:0.38,ratio:0.64,intensity:0},
  {id:"core",image:V+"sigils/ice/ice-crack.png",rotation:0.1,ratio:0.64,intensity:0.42,tint:new THREE.Color(0.9,1.25,1.7),cap:2,height:0.01375,order:2},
  {id:"flake",image:V+"ice-snow/snowflakes.v1-try1.png",rotation:-0.12,ratio:0.58,intensity:0.42,tint:new THREE.Color(1.1,1.3,1.55),cap:2,cell:cellRect(3,4,4),height:0.0175,order:2},
  {id:"flake-inner",image:V+"ice-snow/snowflakes.v1-try1.png",rotation:0.3,ratio:0.34,intensity:0},
  {id:"back",image:V+"ice-ult/dust.png",ratio:1.08,intensity:0.25,tint:new THREE.Color(0.05,0.09,0.17),additive:false,alpha:1,height:-0.015,order:0,unfoldSpin:0},
  {id:"ring",image:V+"ice/ice-ring-burst",flipbook:true,mono:0.6,rotation:0,unfoldSpin:0,hold:false,frameTime:"world",intensity:0.22*1.4,tint:new THREE.Color("#8fd4ff"),cap:1,height:0.02,order:2},
  {id:"mist",image:V+"ice-ult/dust.png",ratio:5,additive:false,tint:new THREE.Color(0.32,0.58,0.88),alpha:1},
  // The rain already owns its billboard glint batch; keep its exact rim choreography below.
  {id:"motes",image:V+"ice-ult/glint.png",intensity:0},
] });
const sky = formation.group; fx.add(sky);
const skyOuter = sky.getObjectByName("formation-arcs")!, skyHex = sky.getObjectByName("formation-grid")!;
const skyLight = lights.sky;
const skyShadowMat = stillMat(V + "ice-ult/dust.png", false, new THREE.Color(0.03, 0.06, 0.13));
const skyShadow = groundQuad(fx, skyShadowMat, 0.018);
const groundLightMat = stillMat(V + "ice-ult/dust.png", true, new THREE.Color(0.1, 0.32, 0.68), 0.45);
const groundLight = groundQuad(fx, groundLightMat, 0.03);
const rainC = new THREE.Vector3();
const fbSealFlash = new Flipbook("ice/ice-ring-burst", { mono: 0.4, tint: new THREE.Color("#bfe6ff"), boost: 1.8, cap: 1.3, ground: true });
const sealFlash = groundQuad(fx, fbSealFlash.mat, 0.07);

// ---------------------------------------------------------------- 2. lances (one set per fall)
const fbLSheath = new Flipbook("ice/ice-sheath-loop", { boost: 1.0, cap: 0.6 });
const fbWake = ribbonFb("ice/ice-ribbon-loop", { mono: 0.7, tint: new THREE.Color("#3fa6ff"), boost: 2.0, cap: 1.1, repeatU: true }, false);
(fbWake.mat.uniforms.uURep as THREE.IUniform).value = 1.6;
const fbWakeCore = ribbonFb("light/light-column-loop-w2", { mono: 1, tint: new THREE.Color("#e6f8ff"), boost: 1.6, cap: 1.2 }, true);
const fbPool = new Flipbook("ice/ice-ground-mark", { boost: 0.8, cap: 0.75, ground: true });
const fbLaunch = new Flipbook("ice/ice-release", { mono: 0.8, tint: new THREE.Color("#a8dcff"), boost: 1.5, cap: 1.2 });
const WAKE_N = 24;
interface LanceSet {
  core: THREE.Mesh;
  fbCore: Flipbook;
  halo: THREE.Mesh;
  haloMat: THREE.ShaderMaterial;
  sheath: THREE.Mesh;
  fbSh: Flipbook;
  wake: PathRibbon;
  fbW: Flipbook;
  wakeCore: PathRibbon;
  fbWC: Flipbook;
  pool: THREE.Mesh;
  fbP: Flipbook;
  poolGlowMat: THREE.ShaderMaterial;
  poolGlow: THREE.Mesh;
  launch: THREE.Mesh;
  fbLa: Flipbook;
  pts: THREE.Vector3[];
  tail: THREE.Mesh;
  tailMat: THREE.ShaderMaterial;
  rain: THREE.Mesh;
  rainMat: THREE.ShaderMaterial;
  rainBack: THREE.Mesh;
  rainBackMat: THREE.ShaderMaterial;
  shadow: THREE.Mesh;
  shadowMat: THREE.ShaderMaterial;
  variant: number;
  setVariant: (v: number) => void;
}
/**
 * v4 falling lance art (owner-approved 29/11): art-src/lab/vfx/ice-rain/rain-lance.v1-try{1..4}.png, 768×2048, black,
 * tip DOWN, additive. Per variant: the tip's v (from the bottom), the share of the quad the lance fills, and its target
 * visible length at 1080p: 300–350 px per fall, 380 px for the finale.
 */
const RAIN_LANCE = [1, 2, 3, 4].map((i) => V + "ice-rain/rain-lance.v1-try" + i + ".png");
const RAIN_LANCE_TEX = RAIN_LANCE.map((p) => loadTex(p));
// v5: about 1.7–2x the v4 size (try4 ~380 px, the others ~290–320 px long at 1080p in mid-fall)
const RAIN_LANCE_META = [
  { tipV: 0.258, frac: 0.55, px: 310 },
  { tipV: 0.262, frac: 0.55, px: 320 },
  { tipV: 0.32, frac: 0.43, px: 300 },
  { tipV: 0.23, frac: 0.6, px: 380 },
] as const;
function rainLanceMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTex: { value: RAIN_LANCE_TEX[3] }, uI: { value: 0 }, uHot: { value: 0 }, uTipV: { value: 0.23 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uI; uniform float uHot; uniform float uTipV; varying vec2 vUv;
      void main() {
        if (uI <= 0.001) discard;
        vec3 t = texture2D(uTex, clamp(vUv, vec2(0.004), vec2(0.996))).rgb;
        float lum = dot(t, vec3(0.3, 0.5, 0.2));
        // facets above ~0.7 lift into HDR (bloom picks them up), the tip region most of all
        float tip = exp(-pow((vUv.y - uTipV - 0.02) * 22.0, 2.0)) * (1.0 - smoothstep(0.0, 0.12, abs(vUv.x - 0.5)));
        vec3 c = t * vec3(0.92, 1.04, 1.22) * uI * (1.0 + uHot * (0.4 * smoothstep(0.82, 0.98, lum) + 1.6 * tip));
        gl_FragColor = vec4(min(c, vec3(2.4)), 1.0);
      }
    `,
  });
}
const lances: LanceSet[] = Array.from({ length: RAIN.falls }, (_, k) => {
  const fbCore = new Flipbook("light/light-column-loop-w2", {mono:1,tint:new THREE.Color("#e8faff"),boost:2.8,cap:2.6});
  const core=quad(fx,fbCore.mat);core.matrixAutoUpdate=false;core.renderOrder=10;
  const haloMat=stillMat(V+"ice-ult/dust.png",false,new THREE.Color(0.12,0.42,0.95),0.7);
  const halo=quad(fx,haloMat);halo.matrixAutoUpdate=false;halo.renderOrder=7;
  const fbSh = fbLSheath.clone();
  const fbW = fbWake.clone();
  const fbWC = fbWakeCore.clone();
  const fbP = fbPool.clone();
  const fbLa = fbLaunch.clone();
  const sheath = quad(fx, fbSh.mat);
  sheath.matrixAutoUpdate = false;
  const poolGlowMat = stillMat(V + "ice-ult/dust.png", true, new THREE.Color(0.08, 0.62, 1.25), 0.95); // v4: cyan pool
  // v3: a deep-navy backing under the painted lance (its own luminance as alpha) and the demo's mist tail behind it.
  const tailMat = stillMat(V + "demo2d/d2-mist-tail.png", true, new THREE.Color(0.55, 0.85, 1.35), 1.1);
  const tail = quad(fx, tailMat);
  tail.renderOrder = 6;
  for (const m of [tail]) m.matrixAutoUpdate = false;
  const rainMat = rainLanceMat();
  const rain = quad(fx, rainMat);
  rain.renderOrder = 9;
  const rainBackMat = backingMat(RAIN_LANCE[3]!, new THREE.Color(0.0, 0.035, 0.12), 1.8);
  const rainBack = quad(fx, rainBackMat);
  rainBack.renderOrder = 8;
  for (const m of [rain, rainBack]) m.matrixAutoUpdate = false;
  const set: Pick<LanceSet, "variant" | "setVariant"> = {
    variant: 3,
    setVariant(v: number) {
      set.variant = v;
      (rainMat.uniforms.uTex as THREE.IUniform).value = RAIN_LANCE_TEX[v];
      (rainMat.uniforms.uTipV as THREE.IUniform).value = RAIN_LANCE_META[v]!.tipV;
      (rainBackMat.uniforms.uTex as THREE.IUniform).value = RAIN_LANCE_TEX[v];
    },
  };
  // v5: a soft dark contact shadow under the landing spot that tightens as the lance comes down
  const shadowMat = stillMat(V + "ice-ult/dust.png", false, new THREE.Color(0.02, 0.05, 0.12));
  return {
    core,fbCore,halo,haloMat,
    shadowMat,
    shadow: groundQuad(fx, shadowMat, 0.04),
    rain,
    rainMat,
    rainBack,
    rainBackMat,
    get variant() {
      return set.variant;
    },
    setVariant: set.setVariant,
    tail,
    tailMat,
    sheath,
    fbSh,
    wake: new PathRibbon(fx, WAKE_N, fbW.mat),
    fbW,
    wakeCore: new PathRibbon(fx, WAKE_N, fbWC.mat),
    fbWC,
    pool: groundQuad(fx, fbP.mat, 0.05),
    fbP,
    poolGlowMat,
    poolGlow: groundQuad(fx, poolGlowMat, 0.045),
    launch: quad(fx, fbLa.mat),
    fbLa,
    pts: Array.from({ length: WAKE_N }, () => new THREE.Vector3()),
  };
});
/** Strike lights: each follows its lance down and becomes that blast's light (k % 4; lights never toggle). */
const strikeLights = lights.strikes;

// ---------------------------------------------------------------- 3–4. blasts (one set per fall)
function cleanRing(inner: number): THREE.BufferGeometry {
  const g = createPolarRingGeometry(inner, 1.0, 160, 4);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 0.3 + uv.getY(i) * 0.42);
  uv.needsUpdate = true;
  return g;
}
const ringGeo = cleanRing(0.82); // v5: a thick frost energy band (painted ribbon art), not a thin line
/** Painted rime: the library cracked-frost texture inside the dust still's soft alpha, revealed by the ring front. */
function rimeMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    uniforms: { uTex: { value: crackedTex }, uMask: { value: dustTex }, uI: { value: 0 }, uR: { value: 9 }, uHole: { value: new THREE.Vector3(0, 0, 0) } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform sampler2D uMask; uniform float uI; uniform float uR; uniform vec3 uHole;
      varying vec2 vUv; varying vec3 vW;
      void main() {
        if (uI <= 0.001) discard;
        float r = length(vUv - 0.5) * 2.0;
        float m = texture2D(uMask, vUv).a * (1.0 - smoothstep(0.6, 1.0, r)) * (1.0 - smoothstep(uR - 0.15, uR, r));
        if (uHole.z > 0.0) m *= smoothstep(uHole.z * 0.7, uHole.z, length(vW.xz - uHole.xy));
        if (m < 0.01) discard;
        vec3 t = texture2D(uTex, vW.xz * 0.42).rgb;
        float hi = smoothstep(0.45, 0.85, dot(t, vec3(0.3, 0.5, 0.2)));
        vec3 col = mix(vec3(0.2, 0.42, 0.72), vec3(0.55, 0.8, 1.0), hi);
        gl_FragColor = vec4(min(col, vec3(0.9)), m * clamp(uI, 0.0, 1.0) * (0.25 + 0.6 * hi));
      }
    `,
  });
}
const fbShatter = new Flipbook("frost-lance-ff/fl-shatter", { mono: 0.8, tint: new THREE.Color("#8fd0ff"), boost: 1.2, cap: 0.85 });
const fbGround = new Flipbook("ice/ice-ground-impact", { mono: 0.6, tint: new THREE.Color("#7cc8ff"), boost: 1.4, cap: 0.8, ground: true, hue: true });
const fbRing = new Flipbook("ice/ice-ring-burst", { mono: 1, tint: new THREE.Color("#b0eeff"), boost: 2.5, cap: 1.4, repeatU: true, ground: true, hue: true });
const fbWave = new Flipbook("ice/ice-ring-burst", { mono: 1, tint: new THREE.Color("#c2efff"), boost: 2.2, cap: 1.2, ground: true, hue: true });
interface BlastSet {
  shatter: THREE.Mesh;
  fbSt: Flipbook;
  ground: THREE.Mesh;
  fbG: Flipbook;
  ring: THREE.Mesh;
  fbRg: Flipbook;
  wave: THREE.Mesh;
  fbWv: Flipbook;
  rimeMat: THREE.ShaderMaterial;
  rime: THREE.Mesh;
  shadeMat: THREE.ShaderMaterial;
  shade: THREE.Mesh;
  glowMat: THREE.ShaderMaterial;
  glow: THREE.Mesh;
  flowerMat: THREE.ShaderMaterial;
  flower: THREE.Mesh;
  shock: THREE.Mesh;
  fbSk: Flipbook;
  shock2: THREE.Mesh;
  fbSk2: Flipbook;
  arcMats: THREE.ShaderMaterial[];
  arcs: THREE.Mesh[];
  markMat: THREE.ShaderMaterial;
  mark: THREE.Mesh;
  cracks: THREE.Mesh;
  cracksMat: THREE.ShaderMaterial;
  crown: THREE.Mesh;
  crownMat: THREE.ShaderMaterial;
  crownBack: THREE.Mesh;
  crownBackMat: THREE.ShaderMaterial;
  crownCell: number;
  setCrown: (c: number) => void;
}
/**
 * v4 crystal crown (owner-approved 29/11): art-src/lab/vfx/ice-rain/crystal-crown.v1-try1.png, a 2×2 atlas of ice
 * spikes erupting, drawn at the 55° play camera. One cell per blast on a camera-facing quad whose crown base sits on
 * the contact point. Per cell: base v inside the cell (from the bottom).
 */
const CROWN = V + "ice-rain/crystal-crown.v1-try1.png";
const CROWN_BASE_V = [0.3, 0.3, 0.4, 0.38] as const;
/**
 * v5 crisp crown: the same approved atlas, additive, with a contrast curve so the soft inner haze drops away and the
 * facet edges lift into HDR (sharp, opaque-reading ice over its navy backing, not a milky bloom).
 */
function crownCrispMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTex: { value: loadTex(CROWN) }, uI: { value: 0 }, uHot: { value: 0 }, uDais: { value: new THREE.Vector3() }, uHeroScr: { value: new THREE.Vector4() }, uCell: { value: new THREE.Vector4(...cellRect(0, 2, 2)) } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uI; uniform float uHot; uniform vec4 uCell; varying vec2 vUv; varying vec3 vW;
      ${DAIS_MASK_GLSL}
      void main() {
        if (uI <= 0.001) discard;
        vec3 t = texture2D(uTex, uCell.xy + clamp(vUv, vec2(0.004), vec2(0.996)) * uCell.zw).rgb;
        float lum = dot(t, vec3(0.3, 0.5, 0.2));
        float k = smoothstep(0.04, 0.32, lum);               // cut the soft haze
        vec3 c = t * k * vec3(0.85, 1.0, 1.2);
        c += vec3(0.9, 1.05, 1.25) * smoothstep(0.85, 0.98, lum) * (0.8 + uHot); // HDR facet edges and spec
        gl_FragColor = vec4(min(c * uI, vec3(2.6)) * daisMask(vW), 1.0);
      }
    `,
  });
}
/** v3 impact accents, all painted: the demo's crystal bloom, a flat cyan shock ring within the 5 m damage front, sweeping frost arcs, a feathered frost-burst ground mark. */
const fbShock = new Flipbook("ice/ice-ring-burst", { mono: 1, tint: new THREE.Color("#b8f0ff"), boost: 2.6, cap: 1.3, ground: true, hue: true });
const blastsFx: BlastSet[] = Array.from({ length: RAIN.falls }, () => {
  const fbSt = fbShatter.clone();
  const fbG = fbGround.clone();
  const fbRg = fbRing.clone();
  const fbWv = fbWave.clone();
  (fbRg.mat.uniforms.uURep as THREE.IUniform).value = 6;
  (fbRg.mat.uniforms.uBand as THREE.IUniform).value.set(0.3,0.72);
  const ring = new THREE.Mesh(ringGeo, fbRg.mat);
  for (const m of [ring]) {
    m.matrixAutoUpdate = true;
    m.frustumCulled = false;
    fx.add(m);
  }
  ring.renderOrder = 3;
  const rm = rimeMat();
  const shadeMat = stillMat(V + "ice-ult/dust.png", false, new THREE.Color(0.05, 0.1, 0.19));
  const glowMat = stillMat(V + "ice-ult/dust.png", true, new THREE.Color(0.22, 0.52, 0.95), 0.8);
  /** A cold dark card behind the burst, so the additive spike star reads cyan on the light stone, never a milky ball. */
  const flowerMat = stillMat(V + "demo2d/d2-flower.png", true, new THREE.Color(0.38, 0.78, 1.55), 1.4);
  const flower = quad(fx, flowerMat);
  flower.renderOrder = 8;
  const fbSk = fbShock.clone();
  const fbSk2 = fbShock.clone();
  const arcMats = [0, 1].map(() => stillMat(V + "demo2d/d2-wind-thick.png", true, new THREE.Color(0.45, 0.85, 1.5), 1.3));
  const arcs = arcMats.map((m) => groundQuad(fx, m, 0.5));
  const markMat = stillMat(V + "demo2d/d2-cracks-radial.png", true, new THREE.Color(0.55, 0.95, 1.5), 1.2);
  const cracksMat = stillMat(V + "sigils/ice/ice-crack.png", true, new THREE.Color(0.7, 1.1, 1.5), 1.2);
  const cracks = groundQuad(fx, cracksMat, 0.051); cracks.renderOrder = -1;
  const crownMat = crownCrispMat();
  const crown = quad(fx, crownMat);
  crown.renderOrder = 9;
  const crownBackMat = backingMat(CROWN, new THREE.Color(0.0, 0.03, 0.1), 1.5, cellRect(0, 2, 2));
  const crownBack = quad(fx, crownBackMat);
  crownBack.renderOrder = 8;
  const cs: Pick<BlastSet, "crownCell" | "setCrown"> = {
    crownCell: 0,
    setCrown(c: number) {
      cs.crownCell = c;
      (crownMat.uniforms.uCell as THREE.IUniform).value.set(...cellRect(c, 2, 2));
      (crownBackMat.uniforms.uCell as THREE.IUniform).value.set(...cellRect(c, 2, 2));
    },
  };
  return {
    cracks, cracksMat,
    crown,
    crownMat,
    crownBack,
    crownBackMat,
    get crownCell() {
      return cs.crownCell;
    },
    setCrown: cs.setCrown,
    flowerMat,
    flower,
    shock: groundQuad(fx, fbSk.mat, 0.08),
    fbSk,
    shock2: groundQuad(fx, fbSk2.mat, 0.075),
    fbSk2,
    arcMats,
    arcs,
    markMat,
    mark: groundQuad(fx, markMat, 0.052),
    shatter: (() => {
      const m = quad(fx, fbSt.mat);
      m.matrixAutoUpdate = false;
      return m;
    })(),
    fbSt,
    ground: groundQuad(fx, fbG.mat, 0.06),
    fbG,
    ring,
    fbRg,
    wave: groundQuad(fx, fbWv.mat, 0.065),
    fbWv,
    rimeMat: rm,
    rime: groundQuad(fx, rm, 0.028),
    shadeMat,
    shade: groundQuad(fx, shadeMat, 0.02),
    glowMat,
    glow: groundQuad(fx, glowMat, 0.055),
  };
});
/** v2 frozen foes: the ice block cut from the approved 2D demo frame 5 (ice-ult/ice-block, additive RGB on black). */
const blockEdges = new SpriteBatch(fx, V + "ice-ult/ice-block.png", 256, 0, true, new THREE.Color(0.8, 1.15, 1.6), 1.4, 1.6);
blockEdges.mesh.renderOrder = 10;
/** v3 readable freeze shell: the demo block over its fill mask, alpha-blended (clear blue ice round the foe). */
const shells = new ShellBatch(fx, V + "demo2d/d2-block.png", V + "demo2d/d2-block-fill.png", 256);
shells.mesh.renderOrder = 9;
/** The frost dusting the landed snow leaves over the whole rain area (the same painted rime, faint). */
const dustingMat = rimeMat();
const dusting = groundQuad(fx, dustingMat, 0.024);
const fieldShadeMat = stillMat(V + "ice-ult/dust.png", false, new THREE.Color(0.04, 0.1, 0.2));
const fieldShade = groundQuad(fx, fieldShadeMat, 0.019); fieldShade.name = "frost-rain-field-shade";
/** xa7 v4: the ground layers that keep off the caster's dais (uHole). */
const holed: THREE.ShaderMaterial[] = [skyShadowMat, groundLightMat, dustingMat, fieldShadeMat,
  ...lances.flatMap((L) => [L.fbP.mat, L.poolGlowMat, L.shadowMat]),
  ...blastsFx.flatMap((B) => [B.fbG.mat, B.fbRg.mat, B.fbWv.mat, B.fbSk.mat, B.fbSk2.mat, B.rimeMat, B.shadeMat, B.glowMat, B.markMat, B.cracksMat, ...B.arcMats])];
sky.name = "frost-rain-ground-array"; skyOuter.name = "frost-rain-sky-outer"; skyHex.name = "frost-rain-sky-hex";
flakes.mesh.name = "frost-rain-snow"; shells.mesh.name = "frost-rain-shells"; blockEdges.mesh.name = "frost-rain-shell-edges";


const vSide = new THREE.Vector3();
const vNorm = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const camRight = new THREE.Vector3();
const camUp = new THREE.Vector3();
const handAnchor = new THREE.Vector3();
const heroBounds = new THREE.Box2(), heroPoint = new THREE.Vector2(), heroCenter = new THREE.Vector2(), heroSize = new THREE.Vector2();

/** A quad whose long axis runs from `a` along `dir` for `len`, `width` across, facing the camera (rotated `twist` about the axis). */
function axial(mesh: THREE.Mesh, a: THREE.Vector3, dir: THREE.Vector3, len: number, width: number, twist = 0, bandOff = 0): void {
  v2.subVectors(view.camera.position, a).normalize();
  vSide.crossVectors(dir, v2);
  if (vSide.lengthSq() < 1e-8) vSide.set(0, 1, 0);
  vSide.normalize();
  vNorm.crossVectors(dir, vSide).normalize();
  if (twist !== 0) {
    const c = Math.cos(twist);
    const s = Math.sin(twist);
    const sx = vSide.x * c + vNorm.x * s;
    const sy = vSide.y * c + vNorm.y * s;
    const sz = vSide.z * c + vNorm.z * s;
    vNorm.crossVectors(dir, vSide.set(sx, sy, sz).normalize()).normalize();
  }
  v1.copy(a).addScaledVector(dir, len * 0.5).addScaledVector(vSide, bandOff * width);
  m4.makeBasis(v2.copy(dir).multiplyScalar(len), basisSide.copy(vSide).multiplyScalar(width), vNorm);
  m4.setPosition(v1);
  mesh.matrix.copy(m4);
  mesh.matrixWorldNeedsUpdate = true;
}
const v3 = new THREE.Vector3();
const lanceTip = new THREE.Vector3();
const lanceTail = new THREE.Vector3();
const pDir = new THREE.Vector3();
const pSide = new THREE.Vector3();
const pNorm = new THREE.Vector3();
const pMid = new THREE.Vector3();
const pM = new THREE.Matrix4();
/** A camera-facing quad whose local y runs from `a` to `b` (columns, beams, shafts), `width` across. Own scratch vectors. */
function pillarQuad(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, width: number): void {
  pDir.subVectors(b, a);
  const len = Math.max(1e-3, pDir.length());
  pDir.divideScalar(len);
  pNorm.subVectors(view.camera.position, a).normalize();
  pSide.crossVectors(pDir, pNorm);
  if (pSide.lengthSq() < 1e-8) pSide.set(1, 0, 0);
  pSide.normalize();
  pNorm.crossVectors(pSide, pDir).normalize();
  pM.makeBasis(pSide.multiplyScalar(width), pDir.multiplyScalar(len), pNorm);
  pM.setPosition(pMid.addVectors(a, b).multiplyScalar(0.5));
  mesh.matrix.copy(pM);
  mesh.matrixWorldNeedsUpdate = true;
}
/** A point in the sky array's local frame (tilted plane: x across, y along its normal, z in-plane) to world. */
function skyPt(lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(lx, ly, lz).applyMatrix4(sky.matrixWorld);
}
function setUniform(m: THREE.ShaderMaterial, name: string, v: number): void {
  (m.uniforms[name] as THREE.IUniform).value = v;
}
function billboard(mesh: THREE.Mesh, p: THREE.Vector3, size: number, rot = 0, aspect = 1): void {
  mesh.position.copy(p);
  mesh.quaternion.copy(view.camera.quaternion);
  if (rot !== 0) mesh.rotateZ(rot);
  mesh.scale.set(size * aspect, size, 1);
}

/** Lance k tip at local time t: out of the array, accelerating down to the ground point. */
function fallU(k: number): number {
  return (tick - castTick - startTick(k)) / flyTicks(k);
}
/**
 * Before the sim fall tick the lance slides slowly out of the seal (e 0 -> 0.04); then
 * it accelerates down with continuous velocity at the join, landing on the impact tick.
 */
// xa7 v4: still for the forming beat (u < 0), then an accelerating fall that already moves at the start.
const fallEase = (u: number): number => {
  const c = clamp01(u);
  return c * (0.3 + 0.7 * c);
};
/** Inverse of fallEase on [0, 1]: the fall time at which the tip reaches path fraction e. */
const fallAtE = (e: number): number => (-0.3 + Math.sqrt(0.09 + 2.8 * e)) / 1.4;
function fallAt(k: number, e: number, out: THREE.Vector3): THREE.Vector3 {
  const f = falls[k]!;
  // xa7 v4: the start rides with the hovering seal (descent and bob), the ground point stays fixed
  return out.set(f.sx, f.sy, f.sz).addScaledVector(f.dir, f.len * e);
}


const REL_T = 0.06, OPEN_T = 0.02; // xa7 v4: the column leaves the hand earlier and reaches the seal as it opens
const wakePt = new THREE.Vector3(), vFwd = new THREE.Vector3(), vScr = new THREE.Vector3(), shTail = new THREE.Vector3();
function evaluate(t: number, victims: readonly RainVictim[], writeLights: boolean): void {
  const soft = reduced(), motion = reducedVfx("frostLance", soft), speed = motion.speed;
  const snowSpeed = reducedVfx("snow", soft).speed;
  if(writeLights) for(const l of [handLight,skyLight,...strikeLights]) l.intensity=0;
  handAnchor.set(HERO_P.x + 0.4, 2.2, HERO_P.z);
  const on = falls.length > 0;
  const cam = view.camera;
  camRight.setFromMatrixColumn(cam.matrixWorld, 0);
  camUp.setFromMatrixColumn(cam.matrixWorld, 1);
  heroBounds.makeEmpty();
  for(let j=0;j<16;j++)for(const y of [0,2.6]) {
    const a=j*Math.PI/8;
    v1.set(HERO_P.x+Math.cos(a)*5.5,y,HERO_P.z+Math.sin(a)*5.5).project(cam);
    heroBounds.expandByPoint(heroPoint.set(v1.x,v1.y));
  }
  const hc=heroBounds.getCenter(heroCenter),hs=heroBounds.getSize(heroSize).multiplyScalar(0.5);
  for(const B of blastsFx)for(const m of [B.crownMat,B.crownBackMat]) (m.uniforms.uHeroScr!.value as THREE.Vector4).set(hc.x,hc.y,hs.x,hs.y);
  for (const b of allBatches) b.begin(!clusters.includes(b) && soft);
  flakes.begin(soft);
  puffs.begin(soft);
  const time = tick / 60 * speed;
  const lastFallT = fallTick(falls.length - 1) * TICK;
  const chargeEnd = RAIN.chargeTicks * TICK;

  // 1. Charge at the hand: orb + vortex, glints sucked in; v2: bigger at the survival camera.
  const ant = on ? smoothstep(0.0, 0.3, t) * (1 - smoothstep(lastFallT + 0.1, lastFallT + 0.6, t)) : 0;
  const build = on ? smoothstep(0.1, chargeEnd, t) : 0;
  v1.copy(handAnchor).addScaledVector(camUp, 0.2);
  // v5: a small tight orb (it was a 6–8 m white haze over the hero); the frost sigil carries the gesture
  billboard(handOrb, v1, (1.6 + ant * 0.8 + build * 0.6) * 0.6);
  fbOrb.at(time, ant * (0.7 + build * 0.3));
  if (ant > 0.01) flares.add(v1.x, v1.y, v1.z, 1.6 + build * 1.4, 1.6 + build * 1.4, time * 2, ant * (0.6 + 0.4 * build), 0.6);
  billboard(handVortex, v1, 3.2 - ant * 0.6 + build * 0.6, time * (2.0 + build * 2.5));
  fbVortex.at(time, on ? smoothstep(0.0, 0.25, t) * (1 - smoothstep(chargeEnd - 0.05, chargeEnd + 0.25, t)) * 0.4 : 0);
  // v2 release beat at 0.24 s: a flare on the palm, a light column shooting up to the array, a flash on the seal.
  const relA = t - REL_T;
  billboard(handRel, v1, 6.0);
  fbHandRel.at(relA, on && relA >= 0 ? 0.55 * (1 - smoothstep(0.15, 0.4, relA)) : 0, 2); // v5: less white haze on the hero
  billboard(handRays, v1, 9, 0.4);
  fbHandRays.at(relA, on && relA >= 0 ? 0.45 * (1 - smoothstep(0.08, 0.22, relA)) : 0, 1.6);
  if (on && relA >= 0 && relA < 0.12) flares.add(v1.x, v1.y, v1.z, 4.5, 4.5, 0.2, Math.exp(-relA * 14), 1.0);
  // v5 frost sigil at the raised hand: unfolds with a spin during the charge, flares at release, holds while the
  // array rains, then folds away. Crisp HDR star, the ice-specific gesture glow.
  const sigOpen = on ? easeOutBack(clamp01((t - 0.02) / 0.22)) : 0;
  const sigOff = on ? 1 - smoothstep((impactTick(0)-14)/60, (impactTick(0)-8)/60, t) : 0;
  const sigI = sigOpen * sigOff;
  v2.copy(handAnchor).addScaledVector(camUp, 0.9);
  billboard(handSigil, v2, (3.0 + 0.6 * build) * (0.2 + 0.8 * sigOpen) * (relA >= 0 ? 1 + 0.35 * Math.exp(-relA * 8) : 1), time * 0.8 + (1 - sigOpen) * 3);
  setI(handSigilMat, sigI * (1.1 + 0.5 * build + (relA >= 0 ? 1.4 * Math.exp(-relA * 7) : 0)));
  billboard(handSigil2, v2, (1.8 + 0.3 * build) * (0.2 + 0.8 * sigOpen), -time * 0.5);
  setI(handSigil2Mat, sigI * 0.6); // a small bright inner star over the fern star
  if (sigI > 0.01) flares.add(v2.x, v2.y, v2.z, 1.4, 1.4, time, sigI * 0.7, 1.0);
  if (on && t < chargeEnd + 0.12) {
    // v3 charge motes: frost rising from the caster seal in a spiral into the raised palm.
    for (let i = 0; i < 90; i += 1) {
      const st = (i / 90) * 0.4;
      const a = (t - st) / 0.34;
      if (a < 0 || a > 1) continue;
      const e = easeInCubic(a * speed);
      const az = i * 2.39996 + a * speed * 3.2;
      const r = (3.4 - 3.1 * e) * (0.75 + (i % 4) * 0.12);
      const y = 0.2 + (handAnchor.y - 0.2) * e;
      const tw = Math.pow(Math.max(0, Math.sin(t * 19 + i)), 6);
      glints.add(HERO_P.x + Math.cos(az) * r + (handAnchor.x - HERO_P.x) * e, y, HERO_P.z + Math.sin(az) * r * 0.8 + (handAnchor.z - HERO_P.z) * e, 0.45 + tw * 0.7, 0.45 + tw * 0.7, i, Math.sin(a * Math.PI) * (0.6 + 0.4 * tw), 0.4 + tw * 0.6);
    }
  }
  if(writeLights) handLight.position.copy(handAnchor);
  // v5: the hand light no longer washes the lotus formation white (the sigil and motes carry the charge)
  if(writeLights) handLight.intensity = on ? ant * 2.5 + build * 1.5 + (relA >= 0 ? 7 * Math.exp(-relA * 10) : 0) : 0;
  footSeal.position.set(HERO_P.x, 0.04, HERO_P.z);
  footSeal.scale.set(7.0, 7.0 * (288 / 512) * 1.7, 1);
  footSeal.rotation.z = time * 0.3;
  const sealKick = on && relA >= 0 ? 0.4 * Math.exp(-relA * 6) : 0;
  fbSeal.at(time, on ? smoothstep(0.0, 0.25, t) * (1 - smoothstep(lastFallT, lastFallT + 0.5, t)) * (0.3 + sealKick) : 0); // v5: no white haze
  sealFlash.position.set(HERO_P.x, 0.07, HERO_P.z);
  sealFlash.scale.setScalar(8.5);
  fbSealFlash.at(relA, on && relA >= 0 ? 0.45 * (1 - smoothstep(0.15, 0.4, relA)) : 0, 1.6);
  bodySheath.position.set(HERO_P.x, 1.4, HERO_P.z);
  bodySheath.quaternion.copy(cam.quaternion);
  bodySheath.scale.set(2.6, 4.2, 1);
  fbSheath.at(time, ant * 0.12);
  if (on && t < chargeEnd + 0.15) {
    // Suction: glints drawn into the palm from a wide shell.
    for (let i = 0; i < 48; i += 1) {
      const st = (i / 48) * 0.42;
      const a = (t - st) / 0.28;
      if (a < 0 || a > 1) continue;
      const az = i * 2.39996;
      const el = ((i * 0.618) % 1) * 1.6 - 0.4;
      const r = (2.0 + (i % 5) * 0.45) * (1 - easeInCubic(a * speed));
      glints.add(handAnchor.x + Math.cos(az) * Math.cos(el) * r, handAnchor.y + Math.sin(el) * r, handAnchor.z + Math.sin(az) * Math.cos(el) * r, 0.42, 0.42, time * 3, Math.sin(a * Math.PI), a);
    }
  }

  // Ground formation: opens in half a second under all five authoritative targets.
  const lastT = lastImpact * TICK;
  const lift = on ? smoothstep(lastT + 0.3, lastT + 1.2, t) : 0;
  const opened = on ? easeOutCubic(clamp01(t / 0.5)) : 0;
  const skyFade = on ? opened * (1 - lift) : 0;
  const rainDim = 1 - 0.55 * smoothstep(startTick(0)/60, impactTick(0)/60, t);
  sky.position.copy(skyC); sky.rotation.set(0, 0, 0); sky.scale.setScalar(1);
  sky.updateMatrixWorld(true);
  const diameter = formationR * 2 * (0.08 + 0.92 * opened);
  formation.setRadius(formationR);
  const beatTick = falls.reduce((last,_,k)=>impactTick(k)/60<=t?impactTick(k):last,-Infinity);
  formation.pulse(beatTick/60);
  formation.sample(t, rainDim, tick / 60, soft);
  skyShadow.position.copy(rainC); skyShadow.position.y=0.018;
  skyShadow.scale.setScalar(diameter * 1.08); setI(skyShadowMat, skyFade * 0.16);
  groundLight.position.copy(rainC);groundLight.position.y=0.03;
  groundLight.scale.setScalar(diameter);setI(groundLightMat, skyFade * 0.12);
  if(writeLights){skyLight.position.set(rainC.x,2,rainC.z);skyLight.intensity=skyFade*2;}
  if(skyFade>0.001 || lift>0 && lift<1) for(let i=0;i<60;i++) {
    const a=i*Math.PI/30 + castPhase, tw=Math.pow(Math.max(0,Math.sin(time*6+i*1.7)),6);
    const r=formationR*(opened+lift*0.06);
    const fade=lift>0?Math.sin(lift*Math.PI):skyFade*0.3;
    glints.add(skyC.x+Math.cos(a)*r,0.15+lift*(0.4+i%3*0.15),skyC.z+Math.sin(a)*r,0.5+tw*0.65,0.5+tw*0.65,a,fade*(0.35+tw*0.65),tw);
  }

  // 2. Falls: five faceted crystal lances out of the array onto their ground points, each its own silhouette.
  for (let k = 0; k < RAIN.falls; k += 1) {
    const L = lances[k]!;
    const f = falls[k];
    const u = on && f !== undefined ? fallU(k) : -9;
    const pre = preU(k), fly = flyTicks(k);
    const flying = u >= -pre && u < 1; // v5: visible from the forming beat in the seal to the impact tick
    L.core.visible = L.halo.visible = L.sheath.visible = L.tail.visible = L.rain.visible = L.rainBack.visible = flying;
    L.wake.mesh.visible = L.wakeCore.mesh.visible = f !== undefined && u >= 0 && u < 1.12;
    const light = strikeLights[k % 4]!;
    if (f === undefined || u < -pre - 0.05) {
      L.fbP.at(0, 0);
      setI(L.poolGlowMat, 0);
      setI(L.shadowMat, 0);
      L.fbLa.at(0, 0);
      L.fbW.at(0, 0);
      L.fbWC.at(0, 0);
      continue;
    }
    const e = fallEase(u);
    const tip = fallAt(k, e, lanceTip);
    const la = (u + pre) * fly * TICK; // s since the lance began to form
    fallAt(k, 0, v2);
    billboard(L.launch, v2, 3.4);
    L.fbLa.at(la, la >= 0 ? 0.6 * (1 - smoothstep(0.1, 0.35, la)) : 0, 2.2); // v4: a small spark, not a pale blob
    if (la >= 0 && la < 4/60) flares.add(v2.x, v2.y, v2.z, 1.6, 1.6, 0.3, 0.5*(1-la*15), 0.8);
    if (flying) {
      // v5: forms in the seal over the lead (fade and grow in), full from the sim fall tick
      const grow = smoothstep(-pre, 0.1, u); // xa7 v4: emerges through the seal's face as it starts to fall
      // v4 main shape: the owner-approved lance still on a camera-facing quad along its velocity, tip on the tip.
      // The last frames swell a little and stretch along the fall (speed read), never thinner.
      const M = RAIN_LANCE_META[L.variant]!;
      const late = smoothstep(0.72, 1.0, u);
      // Screen-true sizing: the quad lies in the camera plane along the screen-projected velocity, so its length in
      // pixels is what we set (the 3D fall runs partly along the view ray and would foreshorten a world-sized quad).
      cam.getWorldDirection(vFwd);
      // xa7: orient the quad along the true perspective screen direction of the fall (the camera-plane projection of
      // the 3D velocity read steeper than the path the tip actually travels on screen).
      v1.copy(tip).project(cam); v3.copy(tip).addScaledVector(f.dir, 0.5).project(cam);
      vScr.copy(camRight).multiplyScalar((v3.x - v1.x) * cam.aspect).addScaledVector(camUp, v3.y - v1.y).normalize();
      const depth = v3.subVectors(tip, cam.position).dot(vFwd);
      const mPerPx = (2 * depth * Math.tan((cam.fov * Math.PI) / 360)) / 1080;
      const visM = M.px * mPerPx * (0.85 + 0.15 * grow); // visible lance length (m at its depth)
      const lq = visM / M.frac;
      const lw = lq * (768 / 2048);
      wakePt.copy(tip).addScaledVector(vScr, M.tipV * lq); // quad bottom (v = 0), ahead of the tip
      shTail.copy(wakePt).addScaledVector(vScr, -lq); // quad top (v = 1)
      pillarQuad(L.rain, wakePt, shTail, lw);
      setI(L.rainMat, 1.55 * grow);
      setUniform(L.rainMat, "uHot", 0.9 + 0.8 * clamp01(e)); // v5: HDR-white core, the hero shape of the skill
      pillarQuad(L.rainBack, wakePt, shTail, lw);
      setI(L.rainBackMat, 1.2 * grow);
      const len = visM;
      // v5 bright streak: the demo mist tail streaming behind the lance, longer and brighter (soft, never a line)
      const tl = len * 0.65;
      pillarQuad(L.tail, lanceTail.copy(tip).addScaledVector(vScr, -len * 0.8), shTail.copy(tip).addScaledVector(vScr, -len * 0.8 - tl), tl * (480 / 780));
      setI(L.tailMat, 1.25 * grow * smoothstep(0, 0.12, u)); // xa7 v4: brighter streak
      // energy sheath round the lance
      pillarQuad(L.sheath, lanceTail.copy(tip).addScaledVector(vScr, len * 0.1), shTail.copy(tip).addScaledVector(vScr, -len * 1.05), len * 0.6);
      L.fbSh.at(time + k * 0.3, 0.7 * grow); // xa7 v4: brighter sheath
      pillarQuad(L.core, lanceTail.copy(tip), shTail.copy(tip).addScaledVector(vScr,-len*0.9), len*0.045);
      L.fbCore.at(time+k*0.27,1.1*grow);
      pillarQuad(L.halo,lanceTail.copy(tip).addScaledVector(vScr,len*0.1),shTail.copy(tip).addScaledVector(vScr,-len*1.05),len*0.5);
      setI(L.haloMat,0.28*grow);
      // HDR tip glint: the brightest point of the lance; twinkles running along the crystal.
      flares.add(tip.x, tip.y, tip.z, (3.0 + 1.6 * clamp01(e)) * (0.5 + 0.5 * grow), (3.0 + 1.6 * clamp01(e)) * (0.5 + 0.5 * grow), time * 2 + k, grow, 1.0);
      glints.add(tip.x, tip.y, tip.z, 5.0, 5.0, -time, 0.35 * grow, 0.3);
      for (let i = 0; i < 9; i += 1) {
        const tw = Math.pow(Math.max(0, Math.sin(time * 11 + i * 2.3 + k * 1.7)), 6);
        wakePt.copy(tip).addScaledVector(vScr, -len * (0.1 + 0.11 * i));
        glints.add(wakePt.x + Math.sin(i * 3.1 + k) * 0.4, wakePt.y, wakePt.z + Math.cos(i * 2.2) * 0.4, 0.45 + tw * 1.2, 0.45 + tw * 1.2, i, (0.25 + tw * 0.75) * grow, tw);
      }
      if(writeLights && ownsStrike(k)) light.position.copy(tip);
      if(writeLights && ownsStrike(k)) light.intensity = (2 + 7 * clamp01(e)) * grow; // xa7 v4: no white-out on light ground
    }
    // Wake: the path behind the head, thinner and dimmer than v1 (the crystal is the accent).
    if (L.wake.mesh.visible) {
      const head = Math.min(1, e);
      const span = 0.18; // xa7 v4: a longer bright streak behind each lance, still soft (no laser line)
      for (let i = 0; i < WAKE_N; i += 1) fallAt(k, Math.max(0, head - (i / (WAKE_N - 1)) * span * Math.min(1, head / span + 0.2)), L.pts[i]!);
      const fade = (u < 1 ? 1 : 1 - clamp01((u - 1) / 0.12)) * smoothstep(0, 0.08, u);
      L.wake.set(L.pts, cam.position, 3.2);
      L.wakeCore.set(L.pts, cam.position, 0.9);
      L.fbW.at(time * 1.5 + k, fade * 0.45);
      L.fbWC.at(time * 1.5 + k, fade * 0.18);
    }
    // Sparkle wake + mist tail, born along the path as the head passes.
    for (let i = 0; i < 26; i += 1) {
      const fi = f.seeds[i]!;
      const born = (startTick(k) + fallAtE(fi) * fly) * TICK;
      const age = t - born;
      const life = 0.45 + f.seeds[i + 26]! * 0.35;
      if (!on || age < 0 || age > life) continue;
      fallAt(k, fi, wakePt);
      const s1 = f.seeds[(i + 7) % 64]! - 0.5;
      const s2 = f.seeds[(i + 19) % 64]! - 0.5;
      const tw = Math.pow(Math.max(0, Math.sin(age * 22 + i)), 4);
      glints.add(wakePt.x + s1 * 1.8 + s1 * age * speed * 2.5, wakePt.y + s2 * 1.2 - age * speed * 1.2, wakePt.z + s2 * 1.8, 0.5 + tw * 0.7, 0.5 + tw * 0.7, i, (1 - age / life) * (0.6 + tw * 0.4), tw);
    }
    for (let i = 0; i < 9; i += 1) {
      const fi = 0.08 + (i / 9) * 0.88;
      const born = (startTick(k) + fallAtE(fi) * fly) * TICK;
      const age = t - born;
      if (!on || age < 0 || age > 0.6) continue;
      fallAt(k, fi, wakePt);
      const g = age / 0.6;
      mist.add(wakePt.x, wakePt.y - g * speed * 0.6, wakePt.z, 2.0 + g * 2.2, 1.6 + g * 1.8, i * 1.3 + g * speed, Math.sin(g * Math.PI) * 0.3);
    }
    // Light pool on the ground under the target, growing as the lance falls (no warning shape beyond this light).
    // Painted ground light appears only after impact; the falling silhouette grows during the final 40%.
    const pool = u >= 0 ? (u < 1 ? smoothstep(0, 0.9, u) : 1 - clamp01((u - 1) / 0.25)) : 0;
    const ce = clamp01(e);
    L.pool.position.set(f.gx, 0.05, f.gz);
    L.pool.scale.setScalar(1.6 + 4.6 * ce);
    L.pool.rotation.z = f.rot + time * 0.4;
    L.fbP.at(time, u>=1 ? pool * (0.35 + 0.65 * ce) : 0);
    L.poolGlow.position.set(f.gx, 0.045, f.gz);
    L.poolGlow.scale.setScalar(2.4 + 6.0 * ce);
    // xa7 v4 (judges: no light on the ground before a hit): a soft cold light spot grows under each falling lance
    // (light only, no warning shape), then the painted mark takes over at impact.
    setI(L.poolGlowMat, u < 1 ? 0.8 * smoothstep(0.3, 1, u) : pool * (0.4 + 1.0 * ce));
    L.shadow.position.set(f.gx, 0.04, f.gz);
    L.shadow.scale.setScalar(1 + 5*smoothstep(0.6,1,u));
    setI(L.shadowMat, u < 1 ? 0.5*smoothstep(0.6,1,u) : 0.5*(1-clamp01((u-1)/0.1)));
  }

  // 3–4. Blasts: v2 main shape = the crown of ice (faceted spikes erupting up and out); flat layers demoted to support.
  let latest = { a: -1, k: -1 };
  const endT0 = END_TICK * TICK;
  const endFadeB = on ? 1 - smoothstep(endT0 - 0.6, endT0, t) : 0;
  for (let k = 0; k < RAIN.falls; k += 1) {
    const B = blastsFx[k]!;
    const f = falls[k];
    const a = on && f !== undefined ? (tick - f.impactTick) / 60 : -1;
    const live = a >= 0;
    const pk = peakK(k);
    const sk = sizeK(k);
    if (!live || f === undefined) {
      for (const fb of [B.fbSt, B.fbG, B.fbRg, B.fbWv, B.fbSk, B.fbSk2]) fb.at(0, 0);
      for (const m of [B.rimeMat, B.shadeMat, B.glowMat, B.flowerMat, B.markMat, B.cracksMat, B.crownMat, B.crownBackMat, ...B.arcMats]) setI(m, 0);
      continue;
    }
    const R = f.radiusMm / 1000;
    if (latest.a < 0 || a < latest.a) latest = { a, k };
    // One accent at a time: a newer blast quickly dims this one's hot layers (faster and deeper than v1).
    // v5: an older blast steps down for good once a newer one lands (no recovery): only the current hit is at full.
    let dim = 1;
    for (let j = k + 1; j < RAIN.falls; j += 1) {
      const aj = falls[j] ? (tick - falls[j]!.impactTick) / 60 : -1;
      if (aj >= 0) dim = Math.min(dim, 1 - 0.7 * smoothstep(0, 0.06, aj));
    }
    const gx = f.gx;
    const gz = f.gz;
    const av = hitStop(a);
    const frostFade = 1 - smoothstep(2.5, 3.2, a); // v3: the impact frame holds ~3 frames (hit-stop), sim timing unchanged
    const light = strikeLights[k % 4]!;
    if(writeLights && ownsStrike(k)) light.position.set(gx, 3.2, gz);
    if(writeLights && ownsStrike(k)) light.intensity = 13 * pk * Math.exp(-a * 10) + 2 * Math.exp(-a * 1.5);
    // Low frost mist replaces the lab's transparent ball, beneath the real crown.
    if(a < 1.5) for(let j=0;j<8;j++) {
      const ang=f.rot+j*Math.PI/4, d=(1.0+a)*1.2;
      mist.add(gx+Math.cos(ang)*d,0.2,gz+Math.sin(ang)*d,4.5,0.65,ang,0.18*dim*smoothstep(0,0.06,a)*(1-smoothstep(0.7,1.5,a)));
    }
    // Core flash: one small HDR accent for ~3 frames, then cold cyan.
    // xa7 (judges: a soft glow ball under the tip): the core glint sits on the ground and only once the crown has
    // opened; the first three frames' power moves into the crown itself (crownMat x1.8 below).
    const hot = a < 0.05 ? 1 : Math.exp(-(a - 0.05) * 30);
    // xa7 v4 one accent: one white-hot core flash per impact for ~3 frames, then cold cyan (support layers stay pale).
    flares.add(gx, 0.5, gz, 3.2 * sk, 3.2 * sk, k * 0.7, Math.exp(-a * 14) * dim * pk, hot);
    const fk = isLast(k) ? 1.15 : k === 0 ? 1 : 0.6 - 0.04 * k; // v5: the finale's flash is the biggest
    // Radiant crystal bloom (the demo's ice flower) bursting open at the core: the strike's one accent.
    billboard(B.flower, v1.set(gx, 1.5, gz), 6.8 * sk * (0.3 + 0.7 * easeOutBack(clamp01(av / 0.09))), f.rot + av * 0.6);
    setI(B.flowerMat, 0.14 * pk * dim * (1 - smoothstep(0.08, 0.28, av))); // v4: support only (the crown is the shape)
    // Flat cyan shock ring within the damage front, and a second, dimmer wave behind it.
    B.shock.position.set(gx, 0.08, gz);
    // v4: the fast cyan shock ring reaches the 5 m damage radius in ~0.2 s
    B.shock.scale.setScalar(Math.max(0.5, 2 * rainRingRadius(a * 60, f.radiusMm)));
    B.fbSk.at(av, 0.35 * pk * (1 - smoothstep(0.14, 0.32, av)), 1.8); // xa7: no soft white disc under the hit
    const a2 = av - 0.08;
    B.shock2.position.set(gx, 0.075, gz);
    B.shock2.scale.setScalar(Math.max(0.5, 2 * rainRingRadius(Math.max(0, a2) * 60, f.radiusMm) * 0.8));
    B.fbSk2.at(a2, a2 > 0 ? 0.22 * pk * dim * (1 - smoothstep(0.14, 0.34, a2)) : 0, 1.8);
    // Wide sweeping frost arcs (demo wind arcs) whirling round the blast and flinging out.
    for (let j = 0; j < 2; j += 1) {
      const arc = B.arcs[j]!;
      arc.position.set(gx, 0.45 + j * 0.15, gz);
      arc.scale.setScalar(2 * (f.radiusMm / 1000) * (0.8 + j * 0.1) * (0.55 + 0.45 * easeOutCubic(clamp01(av / 0.25))));
      arc.rotation.z = f.rot + j * Math.PI + (1 - Math.exp(-av * 5)) * 2.4 * (j === 0 ? 1 : -1);
      setI(B.arcMats[j]!, 0.45 * pk * dim * smoothstep(0.0, 0.04, av) * (1 - smoothstep(0.25, 0.5, av))); // xa7: support, fades with the expansion
    }
    const sLen = 8.0;
    axial(B.shatter, shTail.set(gx, 0.4, gz).addScaledVector(f.dir, -0.59 * sLen), f.dir, sLen, sLen / 1.78);
    B.fbSt.at(a, 0.5 * dim * (1 - smoothstep(0.3, 0.65, a)), 2.6);
    B.ground.position.set(gx, 0.06, gz);
    B.ground.scale.setScalar(6 * sk);
    B.ground.rotation.z = f.rot;
    B.fbG.at(a, 0.15 * dim * (1 - smoothstep(0.25, 0.6, a)), 1.6);
    const rr = rainRingRadius(a * 60, f.radiusMm);
    B.ring.position.set(gx, 0.07, gz);
    B.ring.userData.radiusMm = f.radiusMm;
    // v5 crisp expanding frost band on the sim ring (thick painted ribbon, spinning), with glints running on its rim
    const ringOut = rr;
    B.ring.scale.set(ringOut, 1, ringOut);
    // xa7 (judges: tilted standing hoops): the band is a ground frost sweep, bright while it expands to 5 m, then it
    // sinks into the frost field instead of standing as a crystal donut round the hit.
    // xa7 v4 (judges: the ring hardly read): each impact's band is the bright crisp front while it expands to 5 m.
    B.fbRg.at(av, 2.0 * pk * dim * (1 - 0.75 * smoothstep(0.22, 0.42, av)) * (1 - smoothstep(0.55, 0.9, a)), 1.6);
    (B.fbRg.mat.uniforms.uUOff as THREE.IUniform).value = -a * 1.4 + k * 0.17;
    if (av < 0.45) {
      const ri = 1.1 * pk * dim * smoothstep(0, 0.03, av) * (1 - smoothstep(0.25, 0.45, av));
      for (let i = 0; i < 16; i += 1) {
        const ang = (i / 16) * Math.PI * 2 + f.rot + a * 2.2;
        const tw = Math.pow(Math.max(0, Math.sin(time * 13 + i * 1.9 + k)), 4);
        flares.add(gx + Math.cos(ang) * ringOut, 0.25, gz + Math.sin(ang) * ringOut, 1.2 + tw * 1.4, 1.2 + tw * 1.4, ang, ri * (0.45 + 0.55 * tw), 0.8);
      }
    }
    // The frost ring that reaches the victims (sim ring, 5 m): painted ring burst on the ring radius.
    B.wave.position.set(gx, 0.065, gz);
    B.wave.scale.setScalar(Math.max(0.1, 2 * rr));
    B.fbWv.at(av, 1.2 * pk * dim * (1 - smoothstep(0.25, 0.5, av)), 1.6);
    // Painted frost-burst ground mark (feathered radial frost from the demo), revealed by the ring, then lingering dim.
    B.mark.position.set(gx, 0.052, gz);
    B.mark.scale.setScalar(2 * f.radiusMm / 1000);
    B.mark.rotation.z = f.rot * 1.3;
    (B.markMat.uniforms.uR as THREE.IUniform).value = Math.min(9, (rr / R) * 0.95 + Math.max(0, a - 0.5) * 9);
    setI(B.markMat, (0.18 + 0.6 * Math.exp(-a * 2.2)) * (0.6 + 0.4 * dim) * smoothstep(0, 0.04, a) * endFadeB * frostFade); // v5: crisp crackle frost that stays
    B.cracks.position.copy(B.mark.position); B.cracks.position.y=0.051;
    B.cracks.scale.setScalar(2*R); B.cracks.rotation.z=B.mark.rotation.z;
    setUniform(B.cracksMat,"uR",rr/R);
    setI(B.cracksMat,(0.18+0.35*Math.exp(-a*6))*endFadeB*frostFade); // xa7 v4: less blue-lightning crackle, more frost glaze
    // Frost glaze: painted rime + fine radial cracks over a darkened cold ground, lingering to the end.
    B.rime.position.set(gx, 0.028, gz);
    B.rime.scale.setScalar(2 * f.radiusMm / 1000); // v5: a frost sheet ~8 m round each blast
    B.rime.rotation.z = -f.rot;
    (B.rimeMat.uniforms.uR as THREE.IUniform).value = (rr / R) * 0.82;
    setI(B.rimeMat, 0.35 * endFadeB * frostFade);
    B.shade.position.set(gx, 0.02, gz);
    B.shade.scale.setScalar(2 * R * 1.6);
    setI(B.shadeMat, 0.6 * endFadeB * frostFade); // v5: deeper cyan-indigo ground for contrast
    B.glow.position.set(gx, 0.055, gz);
    B.glow.scale.setScalar(8 * sk);
    setI(B.glowMat, 0.06 * dim * Math.exp(-a * 5));
    // v4 main shape: the painted crystal crown erupts (0.2 -> 1 with overshoot in 0.12 s), stands ~0.8 s, then
    // shatters: it swells a touch and fades while the shard art flies out. Its base sits on the contact point.
    const CROWN_HOLD = crownHold(k);
    const cA = av - CROWN_HOLD;
    const cg = 0.2 + 0.8 * easeOutBack(clamp01(av / 0.12));
    const cBreak = cA > 0 ? clamp01(cA / 0.14) : 0;
    // xa7 v4 (judges: neighbouring crowns merged, ice over the hero): sized by the gap to the nearest other hit and to
    // the hero, so five separate crowns read; the finale stays the biggest.
    const cSize = f.crownM * sk * cg * (1 + 0.12 * cBreak);
    const baseV = CROWN_BASE_V[B.crownCell]!;
    v1.set(gx, 0.02, gz).addScaledVector(camUp, cSize * (0.5 - baseV));
    billboard(B.crown, v1, cSize,0,0.7);
    const crownI = smoothstep(0, 0.02, av) * (1 - cBreak) * dim * endFadeB;
    setI(B.crownMat, crownI * (1.15 + 0.4 * Math.exp(-av * 9)) * (a < 0.05 ? 1 + 0.4 * fk : 1));
    setUniform(B.crownMat, "uHot", (0.75 * Math.exp(-av * 9) + 0.12) * dim); // xa7: crisp facets, less white bloom
    billboard(B.crownBack, v1, cSize * 1.04,0,0.7);
    setI(B.crownBackMat, crownI * 0.85);
    if (av > 0.12 && cA < 0) {
      // star twinkles over the crown's facets while it stands
      // v5: specular stars on the spike tips (brighter, more of them, dimmer on older crowns)
      for (let i = 0; i < 10; i += 1) {
        const s = f.seeds[(i + 33) % 64]!;
        const tw = Math.pow(Math.max(0, Math.sin(time * 7 + i * 2.7 + k)), 8);
        const px = (s - 0.5) * cSize * 0.6;
        const py = (0.15 + ((i * 0.618) % 1) * 0.4) * cSize;
        flares.add(gx + camRight.x * px + camUp.x * py, camUp.y * py, gz + camRight.z * px + camUp.z * py, 0.5 + tw * 1.6, 0.5 + tw * 1.6, i, (0.25 + tw * 0.75) * dim, tw);
      }
    }
    if (cA >= 0 && cA < 0.6) {
      // shatter: the crown breaks into the library shard art, flung up and out
      for (let i = 0; i < 26; i += 1) {
        const s = f.seeds[(i + 5) % 64]!;
        const sa = i * 0.2417 * 6.28 + s;
        const sp = (2.5 + s * 4.5) * sk;
        const h0 = (0.6 + ((i * 0.618) % 1) * 3.2) * sk;
        const drift = cA * speed, y = Math.max(0.1, h0 + 2.2 * drift - 9 * drift * drift);
        shards[i % 3]!.add(gx + Math.cos(sa) * (0.6 + sp * drift), y, gz + Math.sin(sa) * (0.6 + sp * drift) * 0.9, 0.6 + s * 0.5, 0.95 + s * 0.6, sa + drift * 9, 0.5 * dim * (1 - cA / 0.6), 0.35);
      }
    }
    // Painted crystal clusters ring the base of the crown (support), breaking with it.
    for (let i = 0; i < 7; i += 1) {
      const s = f.seeds[i + 40]!;
      // xa7 (judges: a standing ring of crystals): the clusters hug the crown's foot on its back arc (far side).
      const ang = Math.PI * (1.05 + 0.9 * i / 6) + (s - 0.5) * 0.2;
      const d = 1.0 + s * 1.2;
      const st = 0.03 + i * 0.012;
      const g = easeOutBack(clamp01((a - st) / 0.14));
      if (g <= 0) continue;
      const thaw = smoothstep(CROWN_HOLD, CROWN_HOLD + 0.2, a); // v4: breaks with the crown
      const hgt = (1.3 + s * 1.3) * sk * 1.4;
      clusters[i % 4]!.add(gx + Math.cos(ang) * d, -thaw * hgt * 0.5, gz + Math.sin(ang) * d * 0.9, hgt * 0.8 * g, hgt * g, 0, 0.5 * dim * (1 - thaw), Math.exp(-a * 6) * 0.6);
    }
    // Small crystal shards cool and melt before the snow tail ends.
    for (let i = 0; i < 8; i += 1) {
      const s = f.seeds[(i + 50) % 64]!;
      // xa7 v4 (judges: no frost left where each lance hit): a ring of crystal shards stays on the frosted patch.
      const g = easeOutCubic(clamp01((a - CROWN_HOLD - i * 0.02) / 0.15));
      if (g <= 0) continue;
      const melt = smoothstep(2.4, 3.2, a + s * 0.3);
      if (melt >= 1) continue;
      const ang = i * 0.785 + f.rot * 1.7;
      const d = 1.0 + s * 3.0;
      const hgt = (0.6 + s * 0.6) * sk * (1 - melt * 0.7);
      clusters[(i + 2) % 4]!.add(gx + Math.cos(ang) * d, -melt * 0.2, gz + Math.sin(ang) * d * 0.9, hgt * 0.9 * g, hgt * g, 0, 0.6 * (1 - melt) * endFadeB, 0.1);
    }
    // Shard spray flying out radially at the contact, falling under gravity.
    for (let i = 0; i < 56; i += 1) {
      const s = f.seeds[i % 64]!;
      const s2 = f.seeds[(i * 7 + 3) % 64]!;
      const life = 0.55 + s * 0.4;
      if (av > life) continue;
      const ang = i * 0.157 + s * 0.5;
      const sp = (8 + s2 * 11) * sk * 1.3;
      const up = (3 + f.seeds[(i + 24) % 64]! * 6) * 1.3;
      const drift = av * speed;
      const x = gx + Math.cos(ang) * sp * drift;
      const z = gz + Math.sin(ang) * sp * drift * 0.9;
      const y = Math.max(0.1, 0.8 + up * drift - 7 * drift * drift);
      const sz = (0.6 + s * 0.8) * sk;
      const tw = Math.pow(Math.max(0, Math.sin(time * 17 + i * 1.3)), 6);
      shards[i % 3]!.add(x, y, z, sz, sz * 1.7, ang + drift * (8 + s * 10), 0.5 * dim * (1 - smoothstep(life * 0.6, life, av)), Math.exp(-av * 5) * 0.7 + tw * 0.5);
    }
    // Frost dust rolling out on the ring front.
    if (a < 1.0) {
      for (let i = 0; i < 14; i += 1) {
        const ang = (i / 14) * Math.PI * 2 + f.rot;
        const r = rr * 0.95;
        mist.add(gx + Math.cos(ang) * r, 0.55, gz + Math.sin(ang) * r, 3.4 * sk, 1.4 * sk, ang, 0.26 * dim * smoothstep(0.02, 0.1, a) * (1 - smoothstep(0.3, 0.7, a)));
      }
    }
    // Snow puffs at the blast (owner-approved snow-puff.v1-try2 2×2).
    for (let i = 0; i < 5; i += 1) {
      const s = f.seeds[i + 40]!;
      const st = 0.06 + i * 0.05;
      const pa2 = a - st;
      if (pa2 < 0 || pa2 > 1.7) continue;
      const g = pa2 / 1.7;
      const ang = i * 1.257 + f.rot;
      const d = s * 2.4 + g * speed * 1.2;
      puffs.add(gx + Math.cos(ang) * d, 0.25 + g * speed * 0.3, gz + Math.sin(ang) * d * 0.9, (2.2 + 2.4 * easeOutCubic(g)) * sk, ang + g * speed * 0.6, 1, (i + k) % 4, 0.16 * smoothstep(0, 0.12, g) * (1 - smoothstep(0.35, 0.8, g)), 0, 0); // v5: no lingering haze
    }
    // Glints sparkling over the frozen ground while it holds.
    if (a > 0.1) {
      for (let i = 0; i < 22; i += 1) {
        const s = f.seeds[(i + 11) % 64]!;
        const ang = i * 2.39996 + f.rot;
        const d = 0.6 + s * (R - 0.8);
        const tw = Math.pow(Math.max(0, Math.sin(time * 5 + i * 2.1)), 8);
        glints.add(gx + Math.cos(ang) * d, 0.15, gz + Math.sin(ang) * d, 0.35 + tw * 0.6, 0.35 + tw * 0.6, 0, (0.15 + tw * 0.85) * endFadeB, tw);
      }
    }
  }
  latestImpact = latest.k;
  for (let i = 0; i < 4; i += 1) {
    // A strike light not used this frame by a lance or blast goes dark.
    const busy = [0, 1, 2, 3, 4].some((k) => k % 4 === i && on && falls[k] !== undefined && t >= startTick(k) * TICK && t < impactTick(k) * TICK + 3.2);
    if (writeLights && !busy) strikeLights[i]!.intensity = 0;
  }


  blockEdges.begin(); shells.begin();
  for (const v of victims) {
    const a = v.age, rem = v.remaining, h = v.size;
    if (a < 0) continue;
    if (a < 0.18) flares.add(v.x,v.y,v.z,h*1.5,h*1.5,0,0.4*(1-a/0.18),1);
    if (rem > 0) {
      const pop = easeOutBack(clamp01(a/0.12)), fade = v.dead ? 1 : Math.min(1,rem/0.15);
      const y = Math.max(0,v.y-h*0.5);
      shells.add(v.x,y,v.z,h*1.6*pop,h*1.6*pop,0.95*fade,Math.exp(-a*8)*0.6);
      blockEdges.add(v.x,y,v.z,h*1.6*pop,h*1.6*pop,0,0.75*fade,0.2);
      for(let j=0;j<4;j++){const tw=Math.pow(Math.max(0,Math.sin(time*9+j*2.1)),8);flares.add(v.x+camRight.x*(j%2?1:-1)*h*0.3,y+h*(0.25+j*0.2),v.z+camRight.z*(j%2?1:-1)*h*0.3,0.3+tw*0.5,0.3+tw*0.5,j,fade*tw*0.6,tw);}
    }
    const ba=v.breakAge??-1;
    if(ba>=0 && ba<0.55) for(let j=0;j<10;j++) {
      const ang=j*Math.PI/5, speed=2.5+(j%3);
      const drift=ba*motion.speed;
      shards[j%3]!.add(v.x+Math.cos(ang)*speed*drift,Math.max(0.1,v.y+2*drift-7*drift*drift),v.z+Math.sin(ang)*speed*drift,0.45,0.8,ang+drift*7,0.5*(1-ba/0.55),0.3);
    }
  }
  blockEdges.commit(); shells.commit();
  // 5. Aftermath snow: flakes at height over the whole rain area, falling with sway and tumble, twinkling, fading on landing.
  let landed = 0;
  const endT = END_TICK * TICK;
  const endFade = on ? 1 - smoothstep(endT - 0.9, endT, t) : 0;
  const snowFade = on ? 1 - smoothstep(endT - 1.0, endT, t) : 0; // xa7 v4: the snow clears sooner
  if (on) {
    for (let i = 0; i < snow.length; i += 1) {
      const s = snow[i]!;
      const a = t - s.t0;
      if (a < 0) continue;
      const drift = a * snowSpeed;
      let y = s.y0 - s.vy * drift;
      // Keep the source lifetime while slowing its path, so reduced snow cannot accumulate extra flakes.
      const sourceY = s.y0 - s.vy * a;
      const landA = sourceY <= 0.04 ? (0.04 - sourceY) / s.vy : -1;
      if (landA >= 0) landed += 1;
      y = Math.max(0.04, y);
      if (landA > 0.6) continue;
      const swx = Math.sin(drift * s.w + s.ph) * s.sway;
      const swz = Math.cos(drift * s.w * 0.8 + s.ph) * s.sway * 0.6;
      const tw = s.big ? 0 : Math.pow(Math.max(0, Math.sin(time * 6.5 + i * 1.7)), 10) * (s.glint ? 1.6 : 0.5);
      const fadeIn = smoothstep(0, 0.35, a);
      const land = landA < 0 ? 1 : 1 - landA / 0.6;
      const flip = 0.3 + 0.7 * Math.abs(Math.cos(drift * s.flipW + s.ph));
      flakes.add(s.x + swx, y, s.z + swz, s.size * (landA < 0 ? 1 : 0.7 + 0.3 * land), s.ph + drift * s.spin, s.big ? 1 : flip, s.cell, s.alpha * fadeIn * land * snowFade, tw, s.blur);
      if (landA >= 0 && s.glint) glints.add(s.x + swx, 0.06, s.z + swz, 0.42, 0.42, i, 0.7 * land * endFade, 0.6);
      else if (s.glint && tw > 0.6) glints.add(s.x + swx, y, s.z + swz, s.size * 1.6, s.size * 1.6, i, (tw - 0.6) * 1.5 * fadeIn * endFade, 0.8);
    }
  }
  if (on) {
    // v3 frost-mist shimmer low over the frozen ground through the aftermath, fading out cleanly.
    // v5: the flat blue haze is replaced by the crackle-frost ground (marks, glaze cracks, rime held to the end) with
    // small rime glints twinkling on it; no mist sprites over the field.
    const ma = t - (impactTick(0) * TICK + 0.4);
    const mI = smoothstep(0, 0.6, ma) * endFade;
    if (mI > 0.001) {
      for (let i = 0; i < 60; i += 1) {
        const fx0 = (i * 0.618) % 1;
        const fz0 = (i * 0.382 + 0.21) % 1;
        const x = rainBox.x0 + fx0 * (rainBox.x1 - rainBox.x0);
        const z = rainBox.z0 + fz0 * (rainBox.z1 - rainBox.z0);
        const tw = Math.pow(Math.max(0, Math.sin(time * 3.7 + i * 2.3)), 10);
        glints.add(x, 0.08, z, 0.3 + tw * 0.9, 0.3 + tw * 0.9, i, mI * tw * 0.8, tw);
      }
    }
  }
  const area = (rainBox.x1 - rainBox.x0 + rainBox.z1 - rainBox.z0) * 0.5;
  dusting.position.set((rainBox.x0 + rainBox.x1) / 2, 0.024, (rainBox.z0 + rainBox.z1) / 2);
  dusting.scale.set(area * 1.25, area * 1.25, 1);
  (dustingMat.uniforms.uR as THREE.IUniform).value = 9;
  setI(dustingMat, on ? Math.min(0.32, landed / 220 + 0.12 * smoothstep(impactTick(0) * TICK + 0.6, lastImpact * TICK + 1.2, t)) * endFade : 0);

  fieldShade.position.set((rainBox.x0+rainBox.x1)/2,0.019,(rainBox.z0+rainBox.z1)/2);
  fieldShade.scale.set((rainBox.x1-rainBox.x0)*1.4,(rainBox.z1-rainBox.z0)*1.4,1);
  setI(fieldShadeMat,on && t>=impactTick(0)*TICK ? 0.22*endFade : 0);
  for (const b of allBatches) b.commit();
  flakes.commit();
  puffs.commit();

}

 // All ordinary cards share one plane; ring and instanced geometry stay shared by their respective batches.
 const managed = new Set<THREE.Object3D>(); sky.traverse(o=>managed.add(o));
 const plane = new THREE.PlaneGeometry(1,1), replaced = new Set<THREE.BufferGeometry>();
 fx.traverse(o => {
   if(managed.has(o))return;
   const m=o as THREE.Mesh;
   if(m.geometry){
     const g=m.geometry;
     if(g.type==="PlaneGeometry"&&!g.getAttribute("iPos")&&!g.getAttribute("iA")){replaced.add(g);m.geometry=plane;}
     geometrySet.add(m.geometry);
   }
   if(m.material)for(const mat of Array.isArray(m.material)?m.material:[m.material])materialSet.add(mat);
 });
 for(const g of replaced)g.dispose();
 for(const fb of [fbOrb,fbVortex,fbSeal,fbHandRel,fbHandRays,fbSheath,fbSealFlash,fbLSheath,fbWake,fbWakeCore,fbPool,fbLaunch,fbShatter,fbGround,fbRing,fbWave,fbShock]) materialSet.add(fb.mat);

 const ready = Promise.all([...loadJobs, formation.ready]);
 function configure(meta: Meta, x: number, z: number): void {
   castTick = meta.castTick; HERO_P.set(x,0,z); castPhase=rainHash(meta.castId,0,99)/4294967296*6.28;
   falls.length=0;
   view.camera.updateMatrixWorld(true);
   const cam=view.camera, fwd=new THREE.Vector3(); cam.getWorldDirection(fwd);
   const blocks=meta.blocks ?? [];
   rainC.set(blocks.reduce((sum,b)=>sum+b.x,0)/Math.max(1,blocks.length),0,blocks.reduce((sum,b)=>sum+b.z,0)/Math.max(1,blocks.length));
   skyC.copy(rainC);skyC.y=0.04;
   formationR = Math.max(2,...blocks.map(b=>Math.hypot(b.x-rainC.x,b.z-rainC.z)+2));
   sky.position.copy(skyC);sky.rotation.set(0,0,0);sky.scale.setScalar(1);sky.updateMatrixWorld(true);
   camRight.setFromMatrixColumn(cam.matrixWorld,0);camUp.setFromMatrixColumn(cam.matrixWorld,1);
   const heroBox = new THREE.Box2();
   for(let j=0;j<32;j++)for(const y of [0,2.6]) {
     const a=j*Math.PI/16;
     const p=new THREE.Vector3(x+Math.cos(a)*5.5,y,z+Math.sin(a)*5.5).project(cam);
     heroBox.expandByPoint(new THREE.Vector2(p.x,p.y));
   }
   for(let k=0;k<blocks.length;k++) {
     const b=blocks[k]!, rnd=(ch:number)=>rainHash(meta.castId,k,ch)/4294967296;
     const target=new THREE.Vector3(b.x,0,b.z), targetScr=target.clone().project(cam);
     const angle=(20+rnd(3)*10)*Math.PI/180, side=targetScr.x>0?-1:1;
     const sy=18+rnd(2)*4;
     // A screen-space ray at fixed world altitude guarantees the requested steep screen diagonal.
     let screenY=1.05;
     const start=new THREE.Vector3();
     for(let fit=0;fit<32;fit++) {
       const sx=targetScr.x-side*Math.tan(angle)*(screenY-targetScr.y)/cam.aspect;
       const ray=new THREE.Vector3(sx,screenY,0.5).unproject(cam).sub(cam.position).normalize();
       start.copy(cam.position).addScaledVector(ray,(sy-cam.position.y)/ray.y);
       if(start.y>=18 && new THREE.Vector3(start.x,start.y,start.z).project(cam).y>=1.045)break;
       screenY+=0.025;
     }
     const dir=target.clone().sub(start),len=dir.length();dir.normalize();
     const near=Math.min(99,...blocks.filter((_,j)=>j!==k).map(o=>Math.hypot(o.x-b.x,o.z-b.z)));
     let crownM=THREE.MathUtils.clamp(3.0*near,14,18);
     const cell=rainCrown(meta.castId,k),baseV=CROWN_BASE_V[cell]!;
     for(let fit=0;fit<20;fit++) {
       const box=new THREE.Box2(),height=crownM*(k===blocks.length-1?1.22:k===0?1:0.95)*1.1;
       for(const cx of [-0.35,0.35])for(const cy of [-baseV,1-baseV]) {
         const p=target.clone().addScaledVector(camRight,cx*height).addScaledVector(camUp,cy*height).project(cam);
         box.expandByPoint(new THREE.Vector2(p.x,p.y));
       }
       if(!box.intersectsBox(heroBox)||crownM<=10)break;
       crownM=Math.max(10,crownM*0.92);
     }
     falls.push({gx:b.x,gz:b.z,sx:start.x,sy:start.y,sz:start.z,dir,len,rot:rnd(4)*Math.PI*2,seeds:Array.from({length:64},(_,i)=>rnd(i+10)),radiusMm:b.radiusMm,impactTick:b.impactTick,crownM});
     lances[k]!.setVariant(rainVariant(meta.castId,k)); blastsFx[k]!.setCrown(rainCrown(meta.castId,k));
     lances[k]!.rain.name=`frost-rain-lance-${k}`; blastsFx[k]!.ring.name=`frost-rain-ring-${k}`; blastsFx[k]!.crown.name=`frost-rain-crown-${k}`; blastsFx[k]!.cracks.name=`frost-rain-cracks-${k}`;
     lances[k]!.rain.userData.start=start.clone(); lances[k]!.rain.userData.dir=dir.clone();
   }
   lastImpact=Math.max(...blocks.map(b=>b.impactTick))-castTick; END_TICK=lastImpact+200;
   formation.open(0); formation.close(lastImpact/60+0.3); formation.setHole(x,z,DAIS_R);
   rainBox.x0=Math.min(...blocks.map(b=>b.x))-5;rainBox.x1=Math.max(...blocks.map(b=>b.x))+5;
   rainBox.z0=Math.min(...blocks.map(b=>b.z))-5;rainBox.z1=Math.max(...blocks.map(b=>b.z))+5;
   rainC.set(blocks.reduce((a,b)=>a+b.x,0)/Math.max(1,blocks.length),0,blocks.reduce((a,b)=>a+b.z,0)/Math.max(1,blocks.length));
   // xa7 v4: every ground frost layer fades out over the caster's dais.
   for(const m of holed)setHole(m,x,z,DAIS_R);
   for (const m of blastsFx.flatMap(B=>[B.crownMat,B.crownBackMat])) setScreenHole(m,x,z,DAIS_SCREEN_R);
   snow=[];
   for(let i=0;i<900;i++) {
     const k=i%Math.max(1,blocks.length), b=blocks[k]!, rnd=(ch:number)=>rainHash(meta.castId,k,200+i*17+ch)/4294967296;
     const tier=rnd(0)<0.4?0:rnd(0)<0.75?1:rnd(0)<0.94?2:3;
     const size=[0.14,0.23,0.34,0.55][tier]!*1.6*(0.8+rnd(1)*0.4);
     snow.push({x:b.x+(rnd(2)-0.5)*10,z:b.z+(rnd(3)-0.5)*10,y0:3+rnd(4)*9,vy:2.2+tier*0.6+rnd(5),t0:(b.impactTick-castTick)/60+rnd(6)*0.5,size,cell:Math.floor(rnd(7)*16),sway:0.2+rnd(8)*0.4,w:1+rnd(9),ph:rnd(10)*6.28,spin:rnd(11)*3-1.5,flipW:1.5+rnd(12)*2,blur:tier===3?0.6:0,alpha:0.65+rnd(13)*0.3,big:false,glint:rnd(14)<0.22});
   }
   // Camera-ground footprint, independent of the five impact clusters.
   const corners:THREE.Vector3[]=[], planeGround=new THREE.Plane(new THREE.Vector3(0,1,0),0), ray=new THREE.Raycaster();
   for(const cx of [-1,1])for(const cy of [-1,1]) {
     ray.setFromCamera(new THREE.Vector2(cx,cy),cam);const p=new THREE.Vector3();
     if(ray.ray.intersectPlane(planeGround,p)) corners.push(p);
   }
   const groundBox=new THREE.Box3().setFromPoints(corners.length?corners:[HERO_P]);
   const firstImpact=Math.min(...blocks.map(b=>b.impactTick))-castTick;
   // xa7 v4 (judges: screen-wide sticker flakes): fewer, varied sizes with soft near-depth blur on the biggest.
   for(let i=0;i<110;i++) {
     const rnd=(ch:number)=>rainHash(meta.castId,i,12000+ch)/4294967296, size=(0.3+rnd(5)*0.6)*1.6;
     snow.push({x:THREE.MathUtils.lerp(groundBox.min.x,groundBox.max.x,rnd(0)),z:THREE.MathUtils.lerp(groundBox.min.z,groundBox.max.z,rnd(1)),y0:6+rnd(2)*8,vy:1.2+rnd(3)*0.8,t0:firstImpact/60+rnd(4)*((lastImpact-firstImpact)/60+1),size,cell:Math.floor(rnd(6)*16),sway:0.2,w:1+rnd(7),ph:rnd(8)*6.28,spin:rnd(9)-0.5,flipW:1,blur:size>0.7?0.5:0,alpha:0.3+rnd(10)*0.15,big:true,glint:false});
   }
 }
 // These shaders discard every fragment at zero intensity. Do not submit those empty layers
 // (or bind their large atlases) while another phase owns the effect.
 const gatedMaterials = [...materialSet].filter((m):m is THREE.ShaderMaterial=>m instanceof THREE.ShaderMaterial && /if\s*\(\s*uI\s*<=\s*0\.001\s*\)\s*discard/.test(m.fragmentShader));
 return {ready,configure,
   evaluate(worldTick:number, victims:readonly RainVictim[]=[], writeLights=true):void {
     tick=worldTick;evaluate((tick-castTick)/60,victims,writeLights);
     for(const m of gatedMaterials)m.visible=m.uniforms.uI!.value>0.001;
   },
   async warm():Promise<void> {
     const gl=view.stage.renderer; if(!gl) return;
     await warmRainTextures(gl); await formation.warm(gl);
     // The battle gate warms these meshes with the real HDR target, lights and instance buffers.
   },
   get latestImpact():number {return latestImpact;},
   get tip():THREE.Vector3 {return lanceTip;},
   dispose():void {formation.dispose();for(const g of geometrySet)g.dispose();for(const m of materialSet)m.dispose();releaseRainTextures();fx.clear();if(!sharedLights)lights.group.removeFromParent();}
 };
}
