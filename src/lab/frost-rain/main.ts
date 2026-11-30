/**
 * Frost Rain lab: `aaa-vfx-test.html?variant=rain` (dev-only, never built; key N in the r9 lab opens it, key R here
 * goes back to r9). Owner 29/11/2026 changed Frost Lance into an ICE RAIN and approved the 2D demo try 1
 * (art-src/concept/frost-rain-2d/fr2d-{1..5}.v1-try1.png). Built at the in-game survival-like camera (55°, wide, the
 * hero on the formation at the bottom centre, 12 foes within ~14 m) on the AAA VFX kit (src/lab/aaa-vfx, MIT).
 *
 * Gameplay contract (docs/codex-queue/xa2-tt-frost-rain-sim.md), driven here from a fixed 60 Hz tick clock so the port
 * to the sim events is direct: 5 falls; charge 30 ticks; each lance falls 24 ticks; impacts 11 ticks apart; fall 0 on
 * the densest cluster, the others on other foes >= 4 m apart (seeded, jitter ±1.5 m); each blast 5 m with the ring
 * (r9 ringMm × 5000/8500) reaching victims by distance; freeze 1.5 s, push 1.5 m from the blast centre; a foe takes at
 * most 2 blasts. Visual time between ticks is interpolated (realtime) or exact (?fixed=1, __lab.step).
 *
 * Look (SKILL_VFX_RECIPE.md §6, game-vfx-layered): 1 charge (hand orb + vortex, an ancient frost formation opens in
 * the sky over the foe area with cold clouds swirling), 2 fall (5 crystal lances out of the formation: r9 lance head,
 * sheath, HDR core, tip star, wake, sparkles, mist tail, a cyan light pool growing under each), 3–4 impacts (r9 impact
 * language at 5 m: short HDR core, spike star, thick frost ring + second wave, crack decal, foes knocked and frozen),
 * 5 aftermath (owner-approved snow puffs and falling flakes, frost dusting, thaw shatter, cracks fade).
 * Every shape is library art; code places, times, tints and fades it.
 */
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createRenderer, placeCamera } from "../../view/renderer";
import { loadHeroA3 } from "../../view/hero-a3";
import { BEAST_MODEL_BASE, loadBeastGltf } from "../../view/beast-models";
import type { Walker } from "../../view/walker-rig";
import { applyLook } from "../look";
import { FROST_LANCE } from "../../content/data/frost-lance";
import {
  clamp01,
  createImpactPostPass,
  createPolarRingGeometry,
  createSeededRng,
  easeInCubic,
  easeOutBack,
  easeOutCubic,
  pulseEnvelope,
  resetImpactPostUniforms,
  setImpactTargetWorldPos,
  smoothstep,
} from "../aaa-vfx";
import {
  cellRect,
  chunkGeometry,
  crystalGeometry,
  crystalMat,
  FlakeBatch,
  Flipbook,
  groundQuad,
  iceSolidMat,
  lanceGeometry,
  loadJobs,
  loadTex,
  PathRibbon,
  quad,
  ribbonFb,
  setI,
  spikeGeometry,
  SpriteBatch,
  ShellBatch,
  backingMat,
  stillMat,
  stormMat,
  V,
} from "./parts";

const params = new URLSearchParams(location.search);
const fixed = params.get("fixed") === "1";
const showUi = params.get("ui") !== "0";

// ---------------------------------------------------------------- gameplay contract: read from the sim's own data (v4)
// v4: timing comes straight from src/content/data/frost-lance.ts (Codex's sim): charge 30, fall 24, stagger 11 ticks,
// 5 m blasts, the ring table as shipped. Victims are snapshot at each impact tick like src/sim/frost-lance.ts.
const TICK = 1 / 60;
const FX = FROST_LANCE.effect;
if (FX.kind !== "frost-lance") throw new Error("frost-lance data missing");
export const RAIN = {
  falls: FX.falls,
  chargeTicks: FX.chargeTicks,
  fallTicks: FX.fallTicks,
  staggerTicks: Number(params.get("stagger") ?? FX.staggerTicks),
  radiusMm: FX.radiusMm,
  minGapMm: FX.spacingMm,
  jitterMm: FX.jitterMm,
  rangeMm: FX.rangeMm,
  heroGapMm: 9500,
  frontGapMm: 7500, // lab framing rule only: blasts in front of the caster, clear of his formation
  maxBlastsPerFoe: 2,
  freezeTicks: Math.round((FX.freezeMs * 60) / 1000),
  slowTicks: Math.round((FX.slowMs * 60) / 1000),
  pushMm: FX.pushMm,
} as const;
/** Each blast's ring (mm) per tick of age, exactly the sim table. */
const RING_MM: readonly number[] = FX.ringMm;
const impactTick = (k: number): number => RAIN.chargeTicks + RAIN.fallTicks + k * RAIN.staggerTicks;
const fallTick = (k: number): number => impactTick(k) - RAIN.fallTicks;
const LAST_IMPACT = impactTick(RAIN.falls - 1);
/**
 * v5 view-only lead: each lance forms inside the sky seal and starts to slide out LEAD_TICKS before its sim fall tick,
 * then falls the sim's 24 ticks and lands exactly on the sim impact tick (impacts and hits unchanged). Visible flight
 * ~0.57 s, about three lances in the air at once.
 */
const LEAD_TICKS = Number(params.get("lead") ?? 10);
const U_LEAD = LEAD_TICKS / FX.fallTicks;
/** v5 lab framing only: blasts at least 6 m apart (sim spacing 4 m) so the five crowns and rings read one by one. */
const LAB_GAP_M = Number(params.get("gap") ?? 5.2);
const END_TICK = LAST_IMPACT + 240; // v3: aftermath shortened (~4 s after the last strike)
const R = RAIN.radiusMm / 1000;
/** Ring radius (m) `a` s after a blast, interpolated between ticks. */
function ringR(a: number): number {
  if (a <= 0) return RING_MM[0]! / 1000;
  const f = Math.min(RING_MM.length - 1, a * 60);
  const k = Math.floor(f);
  const n = Math.min(k + 1, RING_MM.length - 1);
  return (RING_MM[k]! + (RING_MM[n]! - RING_MM[k]!) * (f - k)) / 1000;
}

// ---------------------------------------------------------------- layout (m)
const HERO_P = new THREE.Vector3(0, 0, 4.5);
type Species = "troll" | "tusk-boar" | "blight-wolf";
const FOES: readonly { x: number; z: number; sp: Species }[] = [
  { x: -1.5, z: -3.5, sp: "troll" },
  { x: 0.7, z: -2.4, sp: "tusk-boar" },
  { x: -0.4, z: -5.2, sp: "blight-wolf" },
  { x: 1.9, z: -4.6, sp: "troll" },
  { x: -7.2, z: -1.0, sp: "tusk-boar" },
  { x: -8.4, z: -6.4, sp: "troll" },
  { x: 6.9, z: -0.6, sp: "blight-wolf" },
  { x: 8.1, z: -6.2, sp: "tusk-boar" },
  { x: 3.4, z: -8.8, sp: "blight-wolf" },
  { x: -3.9, z: -9.0, sp: "tusk-boar" },
  { x: 11.0, z: 2.4, sp: "troll" },
  { x: -11.4, z: 2.8, sp: "blight-wolf" },
];
const SPECIES_H: Record<Species, number> = { troll: 2.6, "tusk-boar": 1.6, "blight-wolf": 1.5 };
const SKY_H = Number(params.get("skyh") ?? 13); // v4: the whole seal in frame with margin (probe: outer ring y 0.03–0.36)
/** v2: the array hangs over the foes, set back and tilted away from the camera so it reads as a sky plane in perspective. */
// v5: set back and smaller so the whole seal sits above the pack (probe: outer ring y ~0.02–0.29 of the frame); its
// altitude reads from the ground shadow below it, the lower front cloud band and the lances leaving it.
const SKY_Z = Number(params.get("skyz") ?? -1.6);
const SKY_TILT = (Number(params.get("skytilt") ?? -22) * Math.PI) / 180;
const CAM = { tilt: 55, dist: Number(params.get("camd") ?? 44), x: Number(params.get("camx") ?? 0), z: Number(params.get("camz") ?? -4.0) };

// ---------------------------------------------------------------- renderer + kit post
const host = document.getElementById("ic-lab");
if (host === null) throw new Error("lab host missing");
const view = createRenderer(host, "high");
const pinDpr = Number(params.get("dpr") ?? "");
if (pinDpr > 0) view.pinPixelRatio(pinDpr);
const look = applyLook(view, { exposure: 0.6, bloom: 0.45, sun: 1.0, env: 0.35 });
const stage = view.stage;
stage.bloom.threshold = 1.05;
stage.bloom.radius = 0.3;
const BLOOM_BASE = 0.45;
stage.bloom.strength = BLOOM_BASE;
const impactPass = createImpactPostPass(16 / 9);
stage.composer.addPass(impactPass);
const uni = (name: string): THREE.IUniform => {
  const u = (impactPass.uniforms as Record<string, THREE.IUniform>)[name];
  if (u === undefined) throw new Error("impact uniform " + name);
  return u;
};
(uni("uWashColorA").value as THREE.Color).set("#3f9dff");
(uni("uWashColorB").value as THREE.Color).set("#ffffff");
uni("uShockChroma").value = 0;
const fx = view.layers.fx;
const crackedTex = loadTex(V + "ice-ult/cracked-surface.png");
crackedTex.wrapS = crackedTex.wrapT = THREE.RepeatWrapping;
const dustTex = loadTex(V + "ice-ult/dust.png");

// ---------------------------------------------------------------- ground: the survival floor and the hero's formation
let discMat: THREE.MeshStandardMaterial | null = null;
{
  const GROUND = "/assets/immortality-cultivation/ground/open-v1/";
  const tile = (path: string, srgb: boolean): THREE.Texture => {
    const t = loadTex(path, srgb);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(140 / 8, 140 / 8);
    t.anisotropy = 8;
    return t;
  };
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    new THREE.MeshStandardMaterial({ map: tile(GROUND + "floor-slab.v2.webp", true), normalMap: tile(GROUND + "floor-slab.v2-normal.png", false), roughnessMap: tile(GROUND + "floor-slab.v2-roughness.png", false), roughness: 1, color: new THREE.Color(0.86, 0.88, 0.9) }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -6);
  floor.receiveShadow = true;
  view.layers.ground.add(floor);
  const DISC_M = (11 * 2048) / 1900;
  discMat = new THREE.MeshStandardMaterial({ map: loadTex(GROUND + "formation-disc.webp"), emissiveMap: loadTex(GROUND + "formation-disc-emissive.webp"), emissive: 0xffffff, emissiveIntensity: 0.55, transparent: true, depthWrite: false, roughness: 0.78, metalness: 0.15 });
  discMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      #ifdef USE_EMISSIVEMAP
        totalEmissiveRadiance *= mix(0.44, 1.0, smoothstep(0.27, 0.42, length(vEmissiveMapUv - vec2(0.5))));
      #endif`,
    );
  };
  discMat.customProgramCacheKey = () => "rain-disc";
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(DISC_M, DISC_M), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(HERO_P.x, 0.012, HERO_P.z);
  disc.renderOrder = 1;
  view.layers.ground.add(disc);
}

// ---------------------------------------------------------------- shared batches (one draw each)
const glints = new SpriteBatch(fx, V + "ice-ult/glint.png", 1600, 1, true, new THREE.Color(1.3, 1.6, 2.0), 2.2, 2.0);
const flares = new SpriteBatch(fx, V + "ice-ult/glint.png", 48, 1, true, new THREE.Color(1.15, 1.5, 2.1), 2.4, 3.0);
flares.mesh.renderOrder = 8;
const mist = new SpriteBatch(fx, V + "ice-ult/dust.png", 360, 1, false, new THREE.Color(0.4, 0.64, 1.05));
const clusters = [0, 1, 2, 3].map((k) => new SpriteBatch(fx, V + `ice-ult/cluster-${k}.png`, 30, 0, false, new THREE.Color(1, 1, 1), 1.4, 1.2));
const shards = [0, 1, 2].map((k) => new SpriteBatch(fx, V + `ice-ult/shard-${k}.png`, 220, 1, false, new THREE.Color(0.62, 0.86, 1.18), 1.8, 1.3));
const flakes = new FlakeBatch(fx, V + "ice-snow/snowflakes.v1-try1.png", 720, 4, 4, 1.8);
const puffs = new FlakeBatch(fx, V + "ice-snow/snow-puff.v1-try2.png", 96, 2, 2, 1.0);
((puffs.mesh.material as THREE.ShaderMaterial).uniforms.uTint as THREE.IUniform).value = new THREE.Color(0.5, 0.74, 1.1);
const allBatches = [glints, flares, mist, ...clusters, ...shards];

// ---------------------------------------------------------------- 1. charge: hand + caster seal
const fbOrb = new Flipbook("ice/ice-orb-loop", { boost: 1.7, cap: 1.4 });
const handOrb = quad(fx, fbOrb.mat);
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
const handLight = new THREE.PointLight(0x7fd4ff, 0, 12, 1.6);
fx.add(handLight);
/** v5 frost sigil in the raised hand (concept frame 1): the owner-approved snowflake atlas, fern star + inner star. */
const handSigilMat = stillMat(V + "ice-snow/snowflakes.v1-try1.png", true, new THREE.Color(1.15, 1.45, 1.85), 2.4, cellRect(3, 4, 4));
handSigilMat.depthTest = false;
const handSigil = quad(fx, handSigilMat);
handSigil.renderOrder = 11;
const handSigil2Mat = stillMat(V + "ice-snow/snowflakes.v1-try1.png", true, new THREE.Color(0.7, 1.05, 1.6), 1.6, cellRect(7, 4, 4));
handSigil2Mat.depthTest = false;
const handSigil2 = quad(fx, handSigil2Mat);
handSigil2.renderOrder = 10;

// ---------------------------------------------------------------- 1b. the sky formation (ancient frost array: library sigils + snowflake art)
const sky = new THREE.Group();
fx.add(sky);
/** Parallax layers of the array, offset along its normal (the group's local y). */
function skyLayer(mat: THREE.ShaderMaterial, y: number, order: number): THREE.Mesh {
  const m = quad(sky, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = order;
  return m;
}
/** Dark cold backing under the array: the dust still's soft alpha, navy, so the additive sigils read over light stone. */
const skyBackMat = stillMat(V + "ice-ult/dust.png", false, new THREE.Color(0.05, 0.09, 0.17));
const skyBack = skyLayer(skyBackMat, -0.6, 0);
/** v3 filled heart: the library ice-crack snowflake star (dense, branching glyph) under the fern flake. */
const skyGlyphMat = stillMat(V + "sigils/ice/ice-crack.png", true, new THREE.Color(0.9, 1.25, 1.7), 2.0);
const skyGlyph = skyLayer(skyGlyphMat, 0.55, 2);
/** v2 stormcloud: two library storm-sky rings, spiral-twisted and counter-rotating, one above and one below the array. */
const STORM = V + "world/night-sky/night-sky-storm.v1-try4.png";
const stormLoMat = stormMat(STORM);
const stormLo = skyLayer(stormLoMat, -1.4, 0);
(stormLoMat.uniforms.uInner as THREE.IUniform).value = -0.3; // v3: a filled dark storm disc behind the seal
(stormLoMat.uniforms.uNear as THREE.IUniform).value = 0.5;
const stormHiMat = stormMat(STORM);
(stormHiMat.uniforms.uInner as THREE.IUniform).value = 0.5;
(stormHiMat.uniforms.uNear as THREE.IUniform).value = 0.4;
(stormHiMat.uniforms.uTwist as THREE.IUniform).value = -2.1;
const stormHi = skyLayer(stormHiMat, 1.6, 3);
const skyOuterMat = stillMat(V + "sigils/ice/ice-arcs.png", true, new THREE.Color(0.6, 1.0, 1.7), 1.25);
const skyOuter = skyLayer(skyOuterMat, 0, 1);
const skyHexMat = stillMat(V + "sigils/ice/ice-hex.png", true, new THREE.Color(0.5, 0.9, 1.6), 1.1);
const skyHex = skyLayer(skyHexMat, 0.25, 1);
const skySpiralMat = stillMat(V + "sigils/ice/ice-spiral.png", true, new THREE.Color(0.35, 0.7, 1.4), 0.8);
const skySpiral = skyLayer(skySpiralMat, 0.45, 1);
/** The array's heart: one ornate flake of the owner-approved snowflake atlas (cell 3, the fern star). */
const skyFlakeMat = stillMat(V + "ice-snow/snowflakes.v1-try1.png", true, new THREE.Color(1.1, 1.3, 1.55), 2.0, cellRect(3, 4, 4));
const skyFlake = skyLayer(skyFlakeMat, 0.7, 2);
const skyFlake2Mat = stillMat(V + "ice-snow/snowflakes.v1-try1.png", true, new THREE.Color(0.9, 1.1, 1.4), 1.0, cellRect(7, 4, 4));
const skyFlake2 = skyLayer(skyFlake2Mat, 0.6, 2);
const fbSkyRing = new Flipbook("ice/ice-ring-burst", { mono: 0.6, tint: new THREE.Color("#8fd4ff"), boost: 1.4, cap: 1.0 });
const skyRing = skyLayer(fbSkyRing.mat, 0.8, 2);
const skyLight = new THREE.PointLight(0x8fd0ff, 0, 34, 1.2);
fx.add(skyLight);
/** v2 billowing stormclouds round the array's rim and back (library Firefly cloud-sea loop, cold mono tint). */
const fbCloud = new Flipbook("world/world-cloud-sea-loop", { mono: 0.75, tint: new THREE.Color("#a9c8ec"), boost: 1.0, cap: 0.75 });
(fbCloud.mat.uniforms.uVig as THREE.IUniform).value = 1; // soft oval mask: no cell edges
const CLOUD_N = 15; // v5: 9 round the rim and back + 6 in a lower front band (parallax under the seal)
const skyClouds = Array.from({ length: CLOUD_N }, () => {
  const fb = fbCloud.clone();
  const m = quad(fx, fb.mat);
  m.renderOrder = 1;
  return { m, fb };
});
/** v5 altitude cue: the seal's soft cold shadow on the ground straight below it (the gap between sky and field). */
const skyShadowMat = stillMat(V + "ice-ult/dust.png", false, new THREE.Color(0.03, 0.06, 0.13));
const skyShadow = groundQuad(fx, skyShadowMat, 0.018);
/** Glow rays down from the array (library light column, dim): depth between the sky and the field. */
const fbShaft = new Flipbook("light/light-column-loop-w2", { mono: 1, tint: new THREE.Color("#9fd8ff"), boost: 1.0, cap: 0.6 });
const shafts = [0, 1, 2, 3, 4].map(() => {
  const fb = fbShaft.clone();
  const m = quad(fx, fb.mat);
  m.matrixAutoUpdate = false;
  m.renderOrder = -1;
  return { m, fb };
});
/** v2 release beat: a light column from the raised hand up to the array, and a seal flash at the feet. */
const fbBeam = new Flipbook("light/light-column-loop-w2", { mono: 1, tint: new THREE.Color("#d6f2ff"), boost: 2.2, cap: 1.8 });
const beam = quad(fx, fbBeam.mat);
beam.matrixAutoUpdate = false;
beam.renderOrder = 6;
const fbBeamSheath = new Flipbook("ice/ice-sheath-loop", { boost: 1.0, cap: 0.8 });
const beamSheath = quad(fx, fbBeamSheath.mat);
beamSheath.matrixAutoUpdate = false;
const fbSealFlash = new Flipbook("ice/ice-ring-burst", { mono: 0.4, tint: new THREE.Color("#bfe6ff"), boost: 1.8, cap: 1.3, ground: true });
const sealFlash = groundQuad(fx, fbSealFlash.mat, 0.07);

// ---------------------------------------------------------------- 2. lances (one set per fall)
const fbLance = new Flipbook("ice/frost-lance-head", { mono: 0.88, tint: new THREE.Color("#8fd8ff"), boost: 1.3, cap: 1.0, hue: true });
const fbLSheath = new Flipbook("ice/ice-sheath-loop", { boost: 1.0, cap: 0.6 });
const fbWake = ribbonFb("ice/ice-ribbon-loop", { mono: 0.7, tint: new THREE.Color("#3fa6ff"), boost: 2.0, cap: 1.1, repeatU: true }, false);
(fbWake.mat.uniforms.uURep as THREE.IUniform).value = 1.6;
const fbWakeCore = ribbonFb("light/light-column-loop-w2", { mono: 1, tint: new THREE.Color("#e6f8ff"), boost: 1.6, cap: 1.2 }, true);
const fbPool = new Flipbook("ice/ice-ground-mark", { boost: 0.8, cap: 0.75, ground: true });
const fbLaunch = new Flipbook("ice/ice-release", { mono: 0.8, tint: new THREE.Color("#a8dcff"), boost: 1.5, cap: 1.2 });
/** v2 lance body: the faceted crystal lance cut from the owner-approved 2D demo (d2-lance, additive RGB on black). */
const lancePaintTex = loadTex("/art-src/vfx/frost-lance-demo2d/d2-lance.png");
const lanceGeo = lanceGeometry(0.4, 6);
const WAKE_N = 24;
interface LanceSet {
  a: THREE.Mesh;
  b: THREE.Mesh;
  fbL: Flipbook;
  body: THREE.Mesh;
  bodyMat: THREE.ShaderMaterial;
  paint: THREE.Mesh;
  paintMat: THREE.ShaderMaterial;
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
  back: THREE.Mesh;
  backMat: THREE.ShaderMaterial;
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
 * visible length (m) so it reads ~150–220 px long at 1080p in mid-fall (try4 the biggest).
 */
const RAIN_LANCE = [1, 2, 3, 4].map((i) => "/art-src/lab/vfx/ice-rain/rain-lance.v1-try" + i + ".png");
const RAIN_LANCE_TEX = RAIN_LANCE.map((p) => loadTex(p));
// v5: about 1.7–2x the v4 size (try4 ~380 px, the others ~290–320 px long at 1080p in mid-fall)
const RAIN_LANCE_META = [
  { tipV: 0.258, frac: 0.55, px: 310 },
  { tipV: 0.262, frac: 0.55, px: 320 },
  { tipV: 0.32, frac: 0.43, px: 290 },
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
        vec3 c = t * vec3(0.92, 1.04, 1.22) * uI * (1.0 + uHot * (0.9 * smoothstep(0.55, 0.95, lum) + 1.6 * tip));
        gl_FragColor = vec4(min(c, vec3(2.4)), 1.0);
      }
    `,
  });
}
const lances: LanceSet[] = Array.from({ length: RAIN.falls }, (_, k) => {
  const fbL = fbLance.clone();
  const fbSh = fbLSheath.clone();
  const fbW = fbWake.clone();
  const fbWC = fbWakeCore.clone();
  const fbP = fbPool.clone();
  const fbLa = fbLaunch.clone();
  const a = quad(fx, fbL.mat);
  const b = quad(fx, fbL.mat);
  const sheath = quad(fx, fbSh.mat);
  const bodyMat = crystalMat(crackedTex, false);
  (bodyMat.uniforms.uSeed as THREE.IUniform).value = k * 0.37;
  const body = new THREE.Mesh(lanceGeo, bodyMat);
  body.frustumCulled = false;
  body.renderOrder = 7;
  fx.add(body);
  const paintMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTex: { value: lancePaintTex }, uI: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uTex; uniform float uI; varying vec2 vUv;
      void main(){ if (uI <= 0.001) discard; vec3 t = texture2D(uTex, clamp(vUv, vec2(0.01), vec2(0.99))).rgb;
        float tip = smoothstep(0.86, 0.99, vUv.x) * (1.0 - smoothstep(0.0, 0.18, abs(vUv.y - 0.5)));
        vec3 c = t * vec3(0.95, 1.05, 1.2) * uI + vec3(1.2, 1.35, 1.5) * tip * uI * 0.6;
        gl_FragColor = vec4(min(c, vec3(1.6)), 1.0); }`,
  });
  const paint = quad(fx, paintMat);
  paint.renderOrder = 8;
  for (const m of [a, b, sheath, paint]) m.matrixAutoUpdate = false;
  const poolGlowMat = stillMat(V + "ice-ult/dust.png", true, new THREE.Color(0.08, 0.62, 1.25), 0.95); // v4: cyan pool
  // v3: a deep-navy backing under the painted lance (its own luminance as alpha) and the demo's mist tail behind it.
  const backMat = backingMat("/art-src/vfx/frost-lance-demo2d/d2-lance.png", new THREE.Color(0.01, 0.05, 0.16), 1.6);
  const back = quad(fx, backMat);
  back.renderOrder = 7;
  const tailMat = stillMat("/art-src/vfx/frost-lance-demo2d/d2-mist-tail.png", true, new THREE.Color(0.55, 0.85, 1.35), 1.1);
  const tail = quad(fx, tailMat);
  tail.renderOrder = 6;
  for (const m of [back, tail]) m.matrixAutoUpdate = false;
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
    back,
    backMat,
    tail,
    tailMat,
    a,
    b,
    fbL,
    body,
    bodyMat,
    paint,
    paintMat,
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
const strikeLights = [0, 1, 2, 3].map(() => {
  const l = new THREE.PointLight(0x8fd8ff, 0, 18, 1.5);
  fx.add(l);
  return l;
});

// ---------------------------------------------------------------- 3–4. blasts (one set per fall)
function cleanRing(inner: number): THREE.BufferGeometry {
  const g = createPolarRingGeometry(inner, 1.0, 160, 4);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 0.3 + uv.getY(i) * 0.42);
  uv.needsUpdate = true;
  return g;
}
const ringGeo = cleanRing(0.84); // v5: a thick frost energy band (painted ribbon art), not a thin line
const edgeGeo = cleanRing(0.975);
/** Painted rime: the library cracked-frost texture inside the dust still's soft alpha, revealed by the ring front. */
function rimeMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    uniforms: { uTex: { value: crackedTex }, uMask: { value: dustTex }, uI: { value: 0 }, uR: { value: 9 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform sampler2D uMask; uniform float uI; uniform float uR;
      varying vec2 vUv; varying vec3 vW;
      void main() {
        if (uI <= 0.001) discard;
        float r = length(vUv - 0.5) * 2.0;
        float m = texture2D(uMask, vUv).a * (1.0 - smoothstep(0.6, 1.0, r)) * (1.0 - smoothstep(uR - 0.15, uR, r));
        if (m < 0.01) discard;
        vec3 t = texture2D(uTex, vW.xz * 0.42).rgb;
        float hi = smoothstep(0.45, 0.85, dot(t, vec3(0.3, 0.5, 0.2)));
        vec3 col = mix(vec3(0.2, 0.42, 0.72), vec3(0.55, 0.8, 1.0), hi);
        gl_FragColor = vec4(min(col, vec3(0.9)), m * clamp(uI, 0.0, 1.0) * (0.25 + 0.6 * hi));
      }
    `,
  });
}
const fbRays = new Flipbook("light/light-impact", { mono: 1, tint: new THREE.Color("#bfe8ff"), boost: 1.4, cap: 1.25 });
const fbBig = new Flipbook("ice/ice-big-burst", { mono: 0.6, tint: new THREE.Color("#6cc4ff"), boost: 1.3, cap: 1.0, hue: true });
const fbImp = new Flipbook("ice/ice-impact", { mono: 0.7, tint: new THREE.Color("#8fd0ff"), boost: 1.2, cap: 0.8, hue: true });
const fbShatter = new Flipbook("frost-lance-ff/fl-shatter", { mono: 0.8, tint: new THREE.Color("#8fd0ff"), boost: 1.2, cap: 0.85 });
const fbGround = new Flipbook("ice/ice-ground-impact", { mono: 0.6, tint: new THREE.Color("#7cc8ff"), boost: 1.4, cap: 0.8, ground: true, hue: true });
const fbRing = new Flipbook("ice/ice-ribbon-loop", { mono: 0.85, tint: new THREE.Color("#6cc4ff"), boost: 1.9, cap: 1.0, repeatU: true, ground: true, hue: true });
const fbEdge = new Flipbook("ice/ice-ribbon-loop", { mono: 0.9, tint: new THREE.Color("#a8e0ff"), boost: 2.8, cap: 1.5, repeatU: true, ground: true, hue: true });
const fbWave = new Flipbook("ice/ice-ring-burst", { mono: 0.6, tint: new THREE.Color("#7cc8ff"), boost: 1.3, cap: 0.8, ground: true, hue: true });
interface BlastSet {
  rays: THREE.Mesh;
  fbR: Flipbook;
  big: THREE.Mesh;
  fbB: Flipbook;
  imp: THREE.Mesh;
  fbI: Flipbook;
  shatter: THREE.Mesh;
  fbSt: Flipbook;
  ground: THREE.Mesh;
  fbG: Flipbook;
  ring: THREE.Mesh;
  fbRg: Flipbook;
  edge: THREE.Mesh;
  fbE: Flipbook;
  wave: THREE.Mesh;
  fbWv: Flipbook;
  crackMat: THREE.ShaderMaterial;
  crack: THREE.Mesh;
  coreShadeMat: THREE.ShaderMaterial;
  coreShade: THREE.Mesh;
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
const CROWN = "/art-src/lab/vfx/ice-rain/crystal-crown.v1-try1.png";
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
    uniforms: { uTex: { value: loadTex(CROWN) }, uI: { value: 0 }, uHot: { value: 0 }, uCell: { value: new THREE.Vector4(...cellRect(0, 2, 2)) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uI; uniform float uHot; uniform vec4 uCell; varying vec2 vUv;
      void main() {
        if (uI <= 0.001) discard;
        vec3 t = texture2D(uTex, uCell.xy + clamp(vUv, vec2(0.004), vec2(0.996)) * uCell.zw).rgb;
        float lum = dot(t, vec3(0.3, 0.5, 0.2));
        float k = smoothstep(0.04, 0.32, lum);               // cut the soft haze
        vec3 c = t * k * vec3(0.85, 1.0, 1.2);
        c += vec3(0.9, 1.05, 1.25) * smoothstep(0.62, 0.95, lum) * (0.8 + uHot); // HDR facet edges and spec
        gl_FragColor = vec4(min(c * uI, vec3(2.6)), 1.0);
      }
    `,
  });
}
/** v3 impact accents, all painted: the demo's crystal bloom, a fast cyan shock ring (~8.5 m), sweeping frost arcs, a feathered frost-burst ground mark. */
const fbShock = new Flipbook("ice/ice-ring-burst", { mono: 1, tint: new THREE.Color("#1f86ff"), boost: 2.6, cap: 1.3, ground: true, hue: true });
const blastsFx: BlastSet[] = Array.from({ length: RAIN.falls }, () => {
  const fbR = fbRays.clone();
  const fbB = fbBig.clone();
  const fbI = fbImp.clone();
  const fbSt = fbShatter.clone();
  const fbG = fbGround.clone();
  const fbRg = fbRing.clone();
  const fbE = fbEdge.clone();
  const fbWv = fbWave.clone();
  (fbRg.mat.uniforms.uURep as THREE.IUniform).value = 6;
  (fbE.mat.uniforms.uURep as THREE.IUniform).value = 8;
  const ring = new THREE.Mesh(ringGeo, fbRg.mat);
  const edge = new THREE.Mesh(edgeGeo, fbE.mat);
  for (const m of [ring, edge]) {
    m.matrixAutoUpdate = true;
    m.frustumCulled = false;
    fx.add(m);
  }
  ring.renderOrder = 3;
  edge.renderOrder = 4;
  const crackMat = stillMat(V + "sigils/ice/ice-crack.png", true, new THREE.Color(0.55, 0.82, 1.08), 0.78);
  const rm = rimeMat();
  const shadeMat = stillMat(V + "ice-ult/dust.png", false, new THREE.Color(0.05, 0.1, 0.19));
  const glowMat = stillMat(V + "ice-ult/dust.png", true, new THREE.Color(0.22, 0.52, 0.95), 0.8);
  const rays = quad(fx, fbR.mat);
  rays.renderOrder = 7;
  /** A cold dark card behind the burst, so the additive spike star reads cyan on the light stone, never a milky ball. */
  const coreShadeMat = stillMat(V + "ice-ult/dust.png", false, new THREE.Color(0.04, 0.09, 0.18));
  const coreShade = quad(fx, coreShadeMat);
  coreShade.renderOrder = 2;
  const flowerMat = stillMat("/art-src/vfx/frost-lance-demo2d/d2-flower.png", true, new THREE.Color(0.38, 0.78, 1.55), 1.4);
  const flower = quad(fx, flowerMat);
  flower.renderOrder = 8;
  const fbSk = fbShock.clone();
  const fbSk2 = fbShock.clone();
  const arcMats = [0, 1].map(() => stillMat("/art-src/vfx/frost-lance-demo2d/d2-wind-thick.png", true, new THREE.Color(0.45, 0.85, 1.5), 1.3));
  const arcs = arcMats.map((m) => groundQuad(fx, m, 0.5));
  const markMat = stillMat("/art-src/vfx/frost-lance-demo2d/d2-cracks-radial-glow.png", true, new THREE.Color(0.55, 0.95, 1.5), 1.2);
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
    coreShadeMat,
    coreShade,
    rays,
    fbR,
    big: (() => { const m = quad(fx, fbB.mat); m.renderOrder = 5; return m; })(),
    fbB,
    imp: (() => { const m = quad(fx, fbI.mat); m.renderOrder = 5; return m; })(),
    fbI,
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
    edge,
    fbE,
    wave: groundQuad(fx, fbWv.mat, 0.065),
    fbWv,
    crackMat,
    crack: groundQuad(fx, crackMat, 0.05),
    rimeMat: rm,
    rime: groundQuad(fx, rm, 0.028),
    shadeMat,
    shade: groundQuad(fx, shadeMat, 0.02),
    glowMat,
    glow: groundQuad(fx, glowMat, 0.055),
  };
});
/** v2 crown of ice: faceted spikes erupting up and out of each contact (the main impact shape), then shattering. */
const SPIKES_PER = 9;
const spikeMat = crystalMat(crackedTex, true);
(spikeMat.uniforms.uTipHdr as THREE.IUniform).value = 1.1;
const spikeMesh = new THREE.InstancedMesh(spikeGeometry(6), spikeMat, RAIN.falls * SPIKES_PER);
spikeMesh.frustumCulled = false;
spikeMesh.renderOrder = 6;
spikeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
for (let i = 0; i < spikeMesh.count; i += 1) {
  spikeMesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
  spikeMesh.setColorAt(i, new THREE.Color(0, 0, 0));
}
fx.add(spikeMesh);
/** v2 frozen battlefield: fine radial frost cracks (cut from the approved 2D demo) that linger dim to the end. */
const glazeCrackMats = Array.from({ length: RAIN.falls }, () => stillMat("/art-src/vfx/frost-lance-demo2d/d2-cracks-radial.png", true, new THREE.Color(0.55, 0.8, 1.05), 0.7));
const glazeCracks = glazeCrackMats.map((m) => groundQuad(fx, m, 0.046));
/** v2 frozen foes: the ice block cut from the approved 2D demo frame 5 (ice-ult/ice-block, additive RGB on black). */
const blockEdges = new SpriteBatch(fx, V + "ice-ult/ice-block.png", 16, 0, true, new THREE.Color(0.8, 1.15, 1.6), 1.4, 1.6);
blockEdges.mesh.renderOrder = 10;
/** v3 readable freeze shell: the demo block over its fill mask, alpha-blended (clear blue ice round the foe). */
const shells = new ShellBatch(fx, "/art-src/vfx/frost-lance-demo2d/d2-block.png", "/art-src/vfx/frost-lance-demo2d/d2-block-fill.png", 16);
shells.mesh.renderOrder = 9;
/** The frost dusting the landed snow leaves over the whole rain area (the same painted rime, faint). */
const dustingMat = rimeMat();
const dusting = groundQuad(fx, dustingMat, 0.024);

// ---------------------------------------------------------------- foes
const iceCrystalMat = iceSolidMat(crackedTex);
const CRYSTALS_PER = 9;
const CHUNKS_PER = 5;
const crystalMesh = new THREE.InstancedMesh(crystalGeometry(), iceCrystalMat, FOES.length * CRYSTALS_PER);
const chunkMesh = new THREE.InstancedMesh(chunkGeometry(), iceCrystalMat, FOES.length * CHUNKS_PER);
for (const m of [crystalMesh, chunkMesh]) {
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < m.count; i += 1) {
    m.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    m.setColorAt(i, new THREE.Color(0, 0, 0));
  }
  view.layers.actors.add(m);
}
const fbFoeHit = new Flipbook("ice/ice-impact", { mono: 0.75, tint: new THREE.Color("#b4dcff"), boost: 1.4, cap: 0.95 });
interface FoeHit {
  k: number;
  tick: number;
  dx: number;
  dz: number;
}
interface Foe {
  bx: number;
  bz: number;
  sp: Species;
  h: number;
  pivot: THREE.Group;
  u: { uFrozen: { value: number }; uCrack: { value: THREE.Texture }; uIceTex: { value: number }; uIceRim: { value: number } };
  hits: FoeHit[];
  burst: THREE.Mesh;
  fbH: Flipbook;
  seed: number;
}
const foes: Foe[] = FOES.map((f, i) => {
  const fbH = fbFoeHit.clone();
  fbH.mat.depthTest = false;
  const burst = quad(fx, fbH.mat);
  burst.renderOrder = 5;
  const pivot = new THREE.Group();
  pivot.position.set(f.x, 0, f.z);
  view.layers.actors.add(pivot);
  return { bx: f.x, bz: f.z, sp: f.sp, h: SPECIES_H[f.sp], pivot, u: { uFrozen: { value: 0 }, uCrack: { value: crackedTex }, uIceTex: { value: 0.6 }, uIceRim: { value: 0 } }, hits: [], burst, fbH, seed: i * 1.37 };
});
/** r9 ice crust on the foe's own material: cracked-surface over its albedo, a cold Fresnel rim (one uniform set per foe). */
function addIceCrust(m: THREE.MeshStandardMaterial, u: Foe["u"]): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFrozen = u.uFrozen;
    sh.uniforms.uCrack = u.uCrack;
    sh.uniforms.uIceTex = u.uIceTex;
    sh.uniforms.uIceRim = u.uIceRim;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vIceW;").replace("#include <project_vertex>", "#include <project_vertex>\nvIceW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vIceW; uniform float uFrozen; uniform sampler2D uCrack; uniform float uIceTex; uniform float uIceRim;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        vec3 iceTex = texture2D(uCrack, vIceW.xy * 0.9 + vIceW.zy * 0.45).rgb;
        float iceLum = dot(iceTex, vec3(0.3, 0.5, 0.2));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.28, 0.45, 0.85) + iceTex * vec3(0.5, 0.75, 1.0) * uIceTex, uFrozen);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float iceFr = pow(max(0.0001, 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)))), 2.5);
        totalEmissiveRadiance += vec3(0.35, 0.75, 1.3) * (iceFr * 1.6 + smoothstep(0.6, 0.78, iceLum) * 0.55) * uFrozen + vec3(0.3, 0.72, 1.3) * iceFr * uIceRim;`,
      );
  };
  m.customProgramCacheKey = () => "ice-crust";
  m.needsUpdate = true;
}

// ---------------------------------------------------------------- hero
let hero: Walker | null = null;
const heroPivot = new THREE.Group();
heroPivot.position.copy(HERO_P);
view.layers.actors.add(heroPivot);
let upperArm: THREE.Object3D | null = null;
let handBone: THREE.Object3D | null = null;
let castClip = "";

async function loadActors(): Promise<void> {
  try {
    const w = await loadHeroA3(1.95);
    w.root.position.set(0, w.root.position.y, 0);
    w.root.scale.multiplyScalar(1.3);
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
    castClip = [params.get("clip") ?? "A3_P6", "A3_P8"].find((c) => w.clipNames.includes(c)) ?? "";
  } catch (error) {
    console.warn("frost-rain: hero failed", error);
  }
  const files: Record<Species, string> = { troll: "troll.glb", "tusk-boar": "tusk-boar.glb", "blight-wolf": "blight-wolf.glb" };
  const loaded = new Map<Species, { root: THREE.Object3D; s: number; y: number }>();
  for (const sp of Object.keys(files) as Species[]) {
    try {
      const gltf = await loadBeastGltf(BEAST_MODEL_BASE + files[sp]);
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const s = SPECIES_H[sp] / Math.max(0.01, box.max.y - box.min.y);
      loaded.set(sp, { root, s, y: -box.min.y * s });
    } catch (error) {
      console.warn("frost-rain: foe failed", sp, error);
    }
  }
  for (const f of foes) {
    const src = loaded.get(f.sp);
    if (src === undefined) continue;
    const c = cloneSkinned(src.root);
    c.scale.setScalar(src.s);
    c.position.set(0, src.y, 0);
    // Models face +x (troll) / turned to the hero by the yaw below.
    c.rotation.y = Math.atan2(-(HERO_P.z - f.bz), HERO_P.x - f.bx);
    c.traverse((n) => {
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const cloned = mats.map((m) => {
        const cm = m.clone() as THREE.MeshStandardMaterial;
        if (cm.emissive !== undefined) addIceCrust(cm, f.u);
        return cm;
      });
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0]!;
    });
    f.pivot.add(c);
  }
}

// ---------------------------------------------------------------- cast state (fixed-step sim mirror)
interface Fall {
  gx: number;
  gz: number;
  sx: number;
  sy: number;
  sz: number;
  dir: THREE.Vector3;
  len: number;
  rot: number;
  seeds: number[];
  variant: number;
  crown: number;
}
let tick = 0;
let castTick = -1e9;
let castCount = 0;
let acc = 0;
let frac = 0;
let clock = 0;
let trauma = 0;
const falls: Fall[] = [];
const skyC = new THREE.Vector3(0, SKY_H, -4);
interface Flake {
  x: number;
  z: number;
  y0: number;
  vy: number;
  t0: number;
  size: number;
  cell: number;
  sway: number;
  w: number;
  ph: number;
  spin: number;
  flipW: number;
  blur: number;
  alpha: number;
  big: boolean;
  glint: boolean;
}
let snow: Flake[] = [];
const rainBox = { x0: -10, x1: 10, z0: -12, z1: 2 };

const localTick = (): number => tick - castTick;
const effT = (): number => (localTick() + frac) * TICK;
const casting = (): boolean => localTick() >= 0 && localTick() <= END_TICK;

/** Where a foe stands at local time t (s): its base plus every push so far (1.5 m over 0.3 s, from each blast centre). */
function foePos(f: Foe, t: number, out: THREE.Vector3): THREE.Vector3 {
  out.set(f.bx, 0, f.bz);
  for (const h of f.hits) {
    const a = t - h.tick * TICK;
    if (a <= 0) continue;
    out.x += h.dx * (RAIN.pushMm / 1000) * easeOutCubic(clamp01(a / 0.3));
    out.z += h.dz * (RAIN.pushMm / 1000) * easeOutCubic(clamp01(a / 0.3));
  }
  return out;
}

/** Fall points at the cast (frost-charge): fall 0 on the densest cluster, then seeded picks >= 4 m apart. */
function pickFalls(): void {
  falls.length = 0;
  const rng = createSeededRng(20261129 + castCount * 7919);
  // v3: only foes clear of the caster (heroGapMm) are targets; picks spread across the pack (farthest from earlier picks).
  const heroGap = RAIN.heroGapMm / 1000;
  const dHero = (x: number, z: number): number => Math.hypot(x - HERO_P.x, z - HERO_P.z);
  const zFront = HERO_P.z - RAIN.frontGapMm / 1000;
  const keepClear = (p: [number, number]): [number, number] => {
    const q: [number, number] = [p[0], Math.min(p[1], zFront)];
    const d = dHero(q[0], q[1]);
    if (d >= heroGap) return q;
    const k = heroGap / Math.max(0.01, d);
    return [HERO_P.x + (q[0] - HERO_P.x) * k, HERO_P.z + (q[1] - HERO_P.z) * k];
  };
  const reach = foes.filter((f) => dHero(f.bx, f.bz) <= RAIN.rangeMm / 1000);
  const inRange = reach.filter((f) => dHero(f.bx, f.bz) >= heroGap - 0.6 && f.bz <= zFront + 0.5);
  let best = reach[0]!;
  let bestN = -1;
  for (const f of reach) {
    const n = reach.filter((o) => Math.hypot(o.bx - f.bx, o.bz - f.bz) <= R).length;
    if (n > bestN) {
      bestN = n;
      best = f;
    }
  }
  const near = reach.filter((o) => Math.hypot(o.bx - best.bx, o.bz - best.bz) <= R);
  const pts: [number, number][] = [keepClear([near.reduce((s, o) => s + o.bx, 0) / near.length, near.reduce((s, o) => s + o.bz, 0) / near.length])];
  const gap = Math.max(RAIN.minGapMm / 1000, LAB_GAP_M);
  const jit = RAIN.jitterMm / 1000;
  for (let k = 1; k < RAIN.falls; k += 1) {
    const order = inRange
      .map((f) => {
        const md = Math.min(...pts.map(([x, z]) => Math.hypot(f.bx - x, f.bz - z)));
        const last = pts[pts.length - 1]!;
        // v5: the next hit lands far from the last one (alternating across the pack) so the order reads
        return { f, covered: md <= R ? 1 : 0, score: md + 1.0 * Math.hypot(f.bx - last[0], f.bz - last[1]) + rng() * 1.5 };
      })
      .sort((a, b) => a.covered - b.covered || b.score - a.score);
    let chosen: [number, number] | null = null;
    for (const c of order) {
      const cand = keepClear([c.f.bx + (rng() * 2 - 1) * jit, c.f.bz + (rng() * 2 - 1) * jit]);
      if (pts.every(([x, z]) => Math.hypot(cand[0] - x, cand[1] - z) >= gap)) {
        chosen = cand;
        break;
      }
    }
    for (let tries = 0; chosen === null && tries < 60; tries += 1) {
      // no foe left that fits: an open spot in front of the caster, still >= the gap from every fall
      const a = Math.PI * (0.15 + 0.7 * rng());
      const d = heroGap + rng() * (RAIN.rangeMm / 1000 - heroGap);
      const cand = keepClear([HERO_P.x + Math.cos(a) * d, HERO_P.z - Math.sin(a) * d]);
      if (pts.every(([x, z]) => Math.hypot(cand[0] - x, cand[1] - z) >= gap)) chosen = cand;
    }
    if (chosen === null) chosen = keepClear([HERO_P.x + (k % 2 === 0 ? 1 : -1) * 12, HERO_P.z - 9]);
    pts.push(chosen);
  }
  // The array opens over the middle of the rain.
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const mz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  // v2: the array hangs over the foes (set back, tilted) so the whole circle shows at the top of the frame.
  skyC.set(mx * 0.5, SKY_H, SKY_Z);
  const pickCam = view.camera.clone();
  placeCamera(pickCam, CAM.tilt, CAM.dist, CAM.x, CAM.z, 0);
  pickCam.updateMatrixWorld(true);
  for (let k = 0; k < pts.length; k += 1) {
    const [gx, gz] = pts[k]!;
    // v4: each lance leaves from inside the sky seal on screen and falls along a steep diagonal (~26–32° from
    // vertical in screen space, down-left): pick the start on screen above-right of the target, then cast that screen
    // ray onto the plane just under the seal (y = SKY_H - 1.2).
    const tgt = v1.set(gx, 0, gz).project(pickCam);
    const tyN = (1 - tgt.y) / 2;
    const txN = (tgt.x + 1) / 2;
    const syN = 0.1 + rng() * 0.1;
    const ang = ((32 + rng() * 6) * Math.PI) / 180; // v5: a clear 32–38° diagonal on screen
    const sxN = Math.min(0.8, txN + ((tyN - syN) * 1080 * Math.tan(ang)) / 1920);
    const ray = v2.set(sxN * 2 - 1, 1 - syN * 2, 0.5).unproject(pickCam).sub(pickCam.position).normalize();
    const hy = SKY_H - 1.2 + (rng() - 0.5) * 0.8;
    const tr = (hy - pickCam.position.y) / ray.y;
    const sx = pickCam.position.x + ray.x * tr;
    const sy = hy;
    const sz = pickCam.position.z + ray.z * tr;
    const dir = new THREE.Vector3(gx - sx, -sy, gz - sz);
    const len = dir.length();
    dir.normalize();
    // v4 art pick per fall: fall 0 is always try4 (the biggest lance); the others draw from all four; one crown cell each.
    const variant = k === 0 ? 3 : Math.floor(rng() * 4);
    const crown = k === 0 ? 0 : (k + Math.floor(rng() * 3)) % 4;
    falls.push({ gx, gz, sx, sy, sz, dir, len, rot: rng() * Math.PI * 2, seeds: Array.from({ length: 64 }, () => rng()), variant, crown });
    lances[k]!.setVariant(variant);
    blastsFx[k]!.setCrown(crown);
  }
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  rainBox.x0 = Math.min(...xs) - 5.5;
  rainBox.x1 = Math.max(...xs) + 5.5;
  rainBox.z0 = Math.min(...zs) - 5.5;
  rainBox.z1 = Math.max(...zs) + 4.5;
  // Aftermath snow: flakes spawned at height over the whole rain area (owner-approved snowflakes.v1-try1 4×4).
  snow = [];
  const t0 = impactTick(0) * TICK;
  // v5: smaller, varied, depth-scaled flakes that visibly stream down the screen (far ones tiny and slow, near ones
  // larger, faster and a little defocused), spawned over a taller column so they fall through the air.
  const N = 620;
  for (let i = 0; i < N; i += 1) {
    const r = rng();
    const big = i < 14;
    const tier = big ? 4 : r < 0.38 ? 0 : r < 0.7 ? 1 : r < 0.9 ? 2 : 3;
    const size = [0.13 + rng() * 0.05, 0.2 + rng() * 0.07, 0.3 + rng() * 0.08, 0.46 + rng() * 0.12, 0.9 + rng() * 0.5][tier]!;
    const y0 = big ? 13 + rng() * 7 : [3.5, 5.0, 6.5, 8.0][tier]! + rng() * 6.5;
    let x = rainBox.x0 + rng() * (rainBox.x1 - rainBox.x0);
    let z = rainBox.z0 + rng() * (rainBox.z1 - rainBox.z0);
    // big soft flakes keep clear of the hero (they would crowd the caster at this camera)
    if (big && Math.hypot(x - HERO_P.x, z - HERO_P.z) < 7) {
      x = HERO_P.x + (x < HERO_P.x ? -1 : 1) * (7 + rng() * 4);
      z = Math.min(z, HERO_P.z - 6);
    }
    const vy = big ? 5.2 + rng() * 1.4 : [2.0, 2.5, 3.0, 3.6][tier]! + rng() * 0.6;
    snow.push({
      x,
      z,
      y0,
      vy,
      t0: t0 + 0.05 + Math.pow(rng(), 0.9) * 2.6,
      size,
      cell: Math.floor(rng() * 16),
      sway: (0.2 + rng() * 0.5) * (tier === 0 ? 0.6 : 1),
      w: 1.2 + rng() * 1.6,
      ph: rng() * 6.28,
      spin: (rng() - 0.5) * (tier >= 3 ? 1.6 : 3.6),
      flipW: 1.5 + rng() * 2.5,
      blur: big ? 2.6 + rng() * 1.2 : tier === 3 ? 0.6 : 0,
      alpha: big ? 0.22 + rng() * 0.1 : [0.95, 0.9, 0.8, 0.65][tier]! * (0.75 + rng() * 0.25),
      big,
      glint: !big && rng() < 0.22,
    });
  }
}

function cast(): void {
  castCount += 1;
  castTick = tick;
  acc = 0;
  frac = 0;
  for (const f of foes) f.hits = [];
  pending.length = 0;
  pickFalls();
  if (hero !== null && castClip !== "") hero.play(castClip, 0.15);
}

/**
 * One sim tick, as src/sim/frost-lance.ts: on its impact tick each blast snapshots the foes inside 5 m (those with fewer
 * than 2 landed hits) and schedules each at impactTick + the first ring index that reaches it; on that tick the hit
 * lands (still max 2 per foe) and pushes the foe 1.5 m away from the blast centre.
 */
const tmpP = new THREE.Vector3();
const pending: { k: number; fi: number; at: number }[] = [];
function simTick(): void {
  tick += 1;
  const lt = localTick();
  if (lt < 0 || lt > END_TICK || falls.length === 0) return;
  for (let k = 0; k < RAIN.falls; k += 1) {
    if (lt !== impactTick(k)) continue;
    // v4: a small kick per blast; v5: the last strike shakes the screen
    trauma = isLast(k) ? Math.min(0.9, trauma + 0.7) : Math.min(0.5, trauma + 0.3 * peakK(k));
    const fall = falls[k]!;
    foes.forEach((f, fi) => {
      if (f.hits.length >= RAIN.maxBlastsPerFoe) return;
      foePos(f, lt * TICK, tmpP);
      const d = Math.hypot(tmpP.x - fall.gx, tmpP.z - fall.gz) * 1000;
      if (d > RAIN.radiusMm) return;
      let i = 0;
      while (i < RING_MM.length - 1 && RING_MM[i]! < d) i += 1;
      pending.push({ k, fi, at: lt + i });
    });
  }
  for (let i = pending.length - 1; i >= 0; i -= 1) {
    const p = pending[i]!;
    if (lt < p.at) continue;
    pending.splice(i, 1);
    const f = foes[p.fi]!;
    if (f.hits.length >= RAIN.maxBlastsPerFoe) continue;
    const fall = falls[p.k]!;
    foePos(f, lt * TICK, tmpP);
    const d = Math.hypot(tmpP.x - fall.gx, tmpP.z - fall.gz);
    const inv = d > 0.01 ? 1 / d : 0;
    f.hits.push({ k: p.k, tick: lt, dx: d > 0.01 ? (tmpP.x - fall.gx) * inv : 1, dz: d > 0.01 ? (tmpP.z - fall.gz) * inv : 0 });
  }
}
/** v3 hit-stop on the view side: the first 0.05 s of an impact plays at quarter speed, then continues (sim ticks unchanged). */
const hitStop = (a: number): number => (a < 0.05 ? a * 0.25 : a - 0.0375);
/** Later blasts peak a little lower (one accent at a time when they overlap). */
// v5: the last strike is the biggest (finale); the middle ones a step down.
const peakK = (k: number): number => [1, 0.9, 0.88, 0.88, 1.05][k] ?? 0.88;
const sizeK = (k: number): number => [1, 0.92, 0.92, 0.95, 1.22][k] ?? 0.92;
const isLast = (k: number): boolean => k === RAIN.falls - 1;
/** v5 crown hold (s): the current crown stands until the next strike lands + 0.3 s, then shatters; the last 0.8 s. */
const crownHold = (k: number): number => (isLast(k) ? 0.8 : Math.max(0.45, (impactTick(k + 1) - impactTick(k)) * TICK + 0.3));

// ---------------------------------------------------------------- helpers
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const vSide = new THREE.Vector3();
const vNorm = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const camRight = new THREE.Vector3();
const camUp = new THREE.Vector3();
const handAnchor = new THREE.Vector3();
const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);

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
  m4.makeBasis(v2.copy(dir).multiplyScalar(len), vSide.clone().multiplyScalar(width), vNorm);
  m4.setPosition(v1);
  mesh.matrix.copy(m4);
  mesh.matrixWorldNeedsUpdate = true;
}
const v3 = new THREE.Vector3();
const yAxis = new THREE.Vector3(0, 1, 0);
const qSpin = new THREE.Quaternion();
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
function updateHand(): void {
  if (handBone !== null) handBone.getWorldPosition(handAnchor);
  else handAnchor.set(HERO_P.x + 0.4, 2.2, HERO_P.z);
}
/** Lance k tip at local time t: out of the array, accelerating down to the ground point. */
function fallU(k: number, t: number): number {
  return (t - fallTick(k) * TICK) / (RAIN.fallTicks * TICK);
}
/**
 * v5 fall curve: before the sim fall tick (u < 0, the lead) the lance slides slowly out of the seal (e -0.07 -> 0); then
 * it accelerates down (0.25 u + 0.75 u^2), velocity continuous at the join, landing on the impact tick.
 */
const fallEase = (u: number): number => {
  if (u < 0) {
    const x = clamp01((u + U_LEAD) / U_LEAD);
    return -0.07 * (1 - x * x);
  }
  const c = clamp01(u);
  return 0.25 * c + 0.75 * c * c;
};
function fallAt(k: number, e: number, out: THREE.Vector3): THREE.Vector3 {
  const f = falls[k]!;
  return out.set(f.sx, f.sy, f.sz).addScaledVector(f.dir, f.len * e);
}

// ---------------------------------------------------------------- hero motion: the casting arm rises to the sky array
const pa = new THREE.Vector3();
const ph = new THREE.Vector3();
const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const qId = new THREE.Quaternion();
const dCur = new THREE.Vector3();
const dWant = new THREE.Vector3();
function bodyMotion(t: number): void {
  if (hero === null) return;
  const on = casting();
  heroPivot.rotation.y = Math.atan2(skyC.x - HERO_P.x, skyC.z - HERO_P.z);
  const lastFall = fallTick(RAIN.falls - 1) * TICK;
  const armW = on ? smoothstep(0.02, 0.32, t) * (1 - smoothstep(lastFall + 0.25, lastFall + 0.95, t)) : 0;
  const lean = on ? smoothstep(0.0, 0.4, t) * (1 - smoothstep(lastFall + 0.3, lastFall + 1.0, t)) : 0;
  heroPivot.rotation.x = -lean * 0.08; // a slight lean back while holding the array
  if (upperArm === null || handBone === null || armW <= 0.001) return;
  heroPivot.updateMatrixWorld(true);
  upperArm.getWorldPosition(pa);
  handBone.getWorldPosition(ph);
  dCur.subVectors(ph, pa).normalize();
  dWant.set(skyC.x - pa.x, skyC.y - pa.y, skyC.z - pa.z).normalize();
  // Aim up and a little forward (not straight at the far array), with a slow breath while it holds.
  dWant.lerp(v1.set(0, 1, 0), 0.45).normalize();
  qa.setFromUnitVectors(dCur, dWant);
  qb.copy(qId).slerp(qa, armW * (0.92 + 0.04 * Math.sin(clock * 2.2)));
  upperArm.getWorldQuaternion(qa);
  qa.premultiply(qb);
  const parent = upperArm.parent;
  if (parent !== null) {
    parent.getWorldQuaternion(qb);
    upperArm.quaternion.copy(qb.invert().multiply(qa));
  }
  heroPivot.updateMatrixWorld(true);
}

// ---------------------------------------------------------------- per-frame evaluation (pure in local time t)
/** v5 release beat (s): the hand flare and the light column up to the seal, which unfolds as the column reaches it. */
const REL_T = 0.14;
const OPEN_T = 0.2;
let lastPost = { a: -1, k: -1 };
const wakePt = new THREE.Vector3();
const vFwd = new THREE.Vector3();
const vScr = new THREE.Vector3();
const shTail = new THREE.Vector3();
function evaluate(t: number): void {
  const on = casting() && falls.length > 0;
  const cam = view.camera;
  camRight.setFromMatrixColumn(cam.matrixWorld, 0);
  camUp.setFromMatrixColumn(cam.matrixWorld, 1);
  for (const b of allBatches) b.begin();
  flakes.begin();
  puffs.begin();
  const time = clock;
  const lastFallT = fallTick(RAIN.falls - 1) * TICK;
  const chargeEnd = RAIN.chargeTicks * TICK;

  // 1. Charge at the hand: orb + vortex, glints sucked in; v2: bigger at the survival camera.
  const ant = on ? smoothstep(0.0, 0.3, t) * (1 - smoothstep(lastFallT + 0.1, lastFallT + 0.6, t)) : 0;
  const build = on ? smoothstep(0.1, chargeEnd, t) : 0;
  v1.copy(handAnchor).addScaledVector(camUp, 0.2);
  // v5: a small tight orb (it was a 6–8 m white haze over the hero); the frost sigil carries the gesture
  billboard(handOrb, v1, 1.6 + ant * 0.8 + build * 0.6);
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
  const sigOff = on ? 1 - smoothstep(lastFallT + 0.1, lastFallT + 0.5, t) : 0;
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
      const e = easeInCubic(a);
      const az = i * 2.39996 + a * 3.2;
      const r = (3.4 - 3.1 * e) * (0.75 + (i % 4) * 0.12);
      const y = 0.2 + (handAnchor.y - 0.2) * e;
      const tw = Math.pow(Math.max(0, Math.sin(t * 19 + i)), 6);
      glints.add(HERO_P.x + Math.cos(az) * r + (handAnchor.x - HERO_P.x) * e, y, HERO_P.z + Math.sin(az) * r * 0.8 + (handAnchor.z - HERO_P.z) * e, 0.45 + tw * 0.7, 0.45 + tw * 0.7, i, Math.sin(a * Math.PI) * (0.6 + 0.4 * tw), 0.4 + tw * 0.6);
    }
  }
  handLight.position.copy(handAnchor);
  // v5: the hand light no longer washes the lotus formation white (the sigil and motes carry the charge)
  handLight.intensity = on ? ant * 2.5 + build * 1.5 + (relA >= 0 ? 7 * Math.exp(-relA * 10) : 0) : 0;
  if (discMat !== null) {
    // The gold formation cools while the ice is cast (restored after; nothing persistent).
    discMat.emissiveIntensity = 0.55 - 0.45 * ant;
    discMat.color.setRGB(1 - 0.4 * ant, 1 - 0.32 * ant, 1 - 0.22 * ant);
  }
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
      const r = (2.0 + (i % 5) * 0.45) * (1 - easeInCubic(a));
      glints.add(handAnchor.x + Math.cos(az) * Math.cos(el) * r, handAnchor.y + Math.sin(el) * r, handAnchor.z + Math.sin(az) * Math.cos(el) * r, 0.42, 0.42, time * 3, Math.sin(a * Math.PI), a);
    }
  }

  // 1b. v3 sky array: a big bright snowflake seal over the foe area, tilted toward the camera, framed by a dark storm.
  // Opening: the rings spin out from the heart one after another with a flash, then charge up through the falls.
  // v5: nothing shows before the column reaches the seal (no dark blob); then it unfolds from the centre with a spin.
  const skyFade = on ? smoothstep(OPEN_T - 0.02, OPEN_T + 0.08, t) * (1 - smoothstep(lastFallT + 0.35, lastFallT + 1.1, t)) : 0;
  const lift = on ? smoothstep(lastFallT + 0.35, lastFallT + 1.1, t) : 0;
  const openK = (st: number): number => (on ? easeOutBack(clamp01((t - OPEN_T - st) / 0.3)) : 0);
  const spinK = (st: number): number => Math.pow(1 - clamp01((t - OPEN_T - st) / 0.5), 2) * 6.0;
  let pulse = 0;
  // v5: the seal pulses as each lance leaves it (at the start of its slide out)
  for (let k = 0; k < RAIN.falls; k += 1) {
    const r0 = (fallTick(k) - LEAD_TICKS) * TICK;
    pulse += pulseEnvelope(t, r0 - 0.04, r0 + 0.02, r0 + 0.05, r0 + 0.26);
  }
  const openFlash = on ? Math.exp(-Math.max(0, t - OPEN_T - 0.08) * 7) * smoothstep(OPEN_T, OPEN_T + 0.08, t) : 0;
  const charge = on ? smoothstep(0.1, chargeEnd + 0.1, t) : 0;
  sky.position.set(skyC.x, skyC.y + lift * 1.2, skyC.z);
  sky.rotation.set(SKY_TILT, 0, 0);
  sky.updateMatrixWorld(true);
  const SZ = Number(params.get("skys") ?? 0.44);
  const sS = SZ * (1 + lift * 0.12);
  const o0 = openK(0.0);
  const oc = clamp01(o0); // backing and storm grow with the opening (no dark disc before it)
  skyBack.scale.setScalar(30 * sS * (0.05 + 0.95 * oc));
  setI(skyBackMat, skyFade * oc * 0.95); // v5: denser backing, the foes below do not show through the seal
  stormLo.scale.setScalar(31 * sS * (0.3 + 0.7 * oc)); // v4: a cloud mass round the seal only, never full width
  (stormLoMat.uniforms.uRot as THREE.IUniform).value = time * 0.22 + (1 - oc) * 2; // v5: a turning cloud vortex
  setI(stormLoMat, skyFade * oc * 0.9);
  stormHi.scale.setScalar(35 * sS * (0.3 + 0.7 * oc));
  (stormHiMat.uniforms.uRot as THREE.IUniform).value = -time * 0.14;
  setI(stormHiMat, skyFade * oc * 0.75);
  // v5 soft cold shadow straight below the seal on the ground (altitude cue)
  skyShadow.position.set(sky.position.x, 0.018, sky.position.z - 1.0);
  skyShadow.scale.set(27 * sS * (0.3 + 0.7 * oc), 20 * sS * (0.3 + 0.7 * oc), 1);
  setI(skyShadowMat, skyFade * oc * 0.55);
  const glow = 0.75 + 0.3 * charge + pulse * 0.3 + openFlash * 0.7;
  const oOut = openK(0.16);
  skyOuter.scale.setScalar(25 * sS * (0.02 + 0.98 * oOut));
  skyOuter.rotation.z = time * 0.22 + spinK(0.16);
  setI(skyOuterMat, skyFade * oOut * 1.05 * glow);
  const oHex = openK(0.11);
  skyHex.scale.setScalar(18.5 * sS * (0.02 + 0.98 * oHex));
  skyHex.rotation.z = -time * 0.38 - spinK(0.11);
  setI(skyHexMat, skyFade * oHex * 0.95 * glow);
  skySpiral.scale.setScalar(14 * sS * (0.05 + 0.95 * o0));
  skySpiral.rotation.z = -time * 0.9 - spinK(0.06) * 0.5;
  setI(skySpiralMat, skyFade * 0.55 * glow);
  skyGlyph.scale.setScalar(15.5 * sS * (0.1 + 0.9 * o0) * (1 + 0.03 * Math.sin(time * 3) + 0.05 * pulse));
  skyGlyph.rotation.z = time * 0.1 + spinK(0.06) * 0.3;
  setI(skyGlyphMat, skyFade * (1.1 + 0.35 * charge + pulse * 0.6 + openFlash * 0.9)); // v4: brighter dense heart
  skyFlake.scale.setScalar(12 * sS * (0.1 + 0.9 * o0) * (1 + 0.04 * Math.sin(time * 3) + 0.06 * pulse));
  skyFlake.rotation.z = -time * 0.12;
  setI(skyFlakeMat, skyFade * (1.25 + pulse * 0.6 + openFlash * 0.8));
  skyFlake2.scale.setScalar(7.5 * sS * (0.1 + 0.9 * o0));
  skyFlake2.rotation.z = -time * 0.3;
  setI(skyFlake2Mat, skyFade * (0.95 + 0.4 * pulse));
  skyRing.scale.setScalar((10 + oOut * 12) * (sS / 0.85)); // v4: the open flash stays inside the frame with the seal
  const rT = OPEN_T + 0.06;
  fbSkyRing.at(t - rT, on && t > rT ? 0.9 * (1 - smoothstep(0.1, 0.32, t - rT)) : 0, 1.5);
  skyPt(0, -1.5, 0, v2);
  skyLight.position.copy(v2);
  skyLight.intensity = skyFade * (20 + pulse * 12 + openFlash * 30);
  if (on && t > OPEN_T && t < OPEN_T + 0.26) {
    // the opening flash at the heart
    skyPt(0, 0.8, 0, v2);
    flares.add(v2.x, v2.y, v2.z, 8.0, 8.0, 0.3, Math.exp(-(t - OPEN_T) * 10) * 0.9, 0.85);
  }
  if (skyFade > 0.01) {
    // v4: a steady soft glow in the snowflake heart (pulses with each fall)
    skyPt(0, 0.9, 0, v2);
    flares.add(v2.x, v2.y, v2.z, (4.5 + 2.5 * pulse) * sS / 0.56, (4.5 + 2.5 * pulse) * sS / 0.56, time * 0.3, skyFade * oc * (0.45 + 0.5 * pulse), 0.6 + 0.4 * pulse);
  }
  for (const S of shafts) S.fb.at(0, 0); // v3: the pale glow rays read as thin streaks; removed
  for (let i = 0; i < CLOUD_N; i += 1) {
    const C = skyClouds[i]!;
    if (i < 9) {
      // Billowing storm clouds on the rim: sides and back, turning slowly with the vortex.
      const ang = Math.PI * (0.95 + (i / 8) * 1.1) + Math.sin(time * 0.15 + i) * 0.06 + time * 0.08;
      // v4: hug the seal's rim (soft, irregular sizes), no wide band
      const rr = (12.5 + (i % 3) * 1.6) * sS * (0.4 + 0.6 * oc);
      skyPt(Math.cos(ang) * rr * 1.02, 0.8 + (i % 2) * 0.8, Math.sin(ang) * rr * 0.62, v2);
      billboard(C.m, v2, (5.5 + ((i * 5) % 3) * 1.6) * sS, 0, 1.45);
      C.fb.at(time + i * 0.7, skyFade * oc * (0.42 + 0.1 * Math.sin(time * 0.7 + i)));
    } else {
      // v5 lower front band: soft cloud wisps hanging under the seal's front rim, a little below and nearer the
      // camera (parallax depth: the seal sits above and behind them, the lances pierce through).
      const j = i - 9;
      const ang = Math.PI * (0.08 + (j / 5) * 0.84) + time * 0.05;
      const rr = (13.5 + (j % 2) * 1.5) * sS * (0.4 + 0.6 * oc);
      skyPt(Math.cos(ang) * rr, -2.2 - (j % 3) * 0.5, Math.sin(ang) * rr * 0.7, v2);
      billboard(C.m, v2, (4.6 + (j % 3) * 1.2) * sS, 0, 1.7);
      C.fb.at(time * 0.8 + i * 0.9, skyFade * oc * 0.4);
    }
  }
  if (skyFade > 0.001) {
    // Frost veils swirling inside the storm ring (deep-blue mist and snow-puff wisps).
    for (let i = 0; i < 10; i += 1) {
      const ang = i * 0.628 - time * (0.5 + (i % 4) * 0.06);
      const rr = (11 + (i % 3) * 1.4) * sS;
      skyPt(Math.cos(ang) * rr, 0.5, Math.sin(ang) * rr, v2);
      mist.add(v2.x, v2.y, v2.z, 5.2 + (i % 3), 3.0, ang * 1.3, skyFade * 0.14);
    }
    // Star twinkles on the array's runes.
    for (let i = 0; i < 72; i += 1) {
      const ang = i * 2.39996 + time * 0.22;
      const rr = (1.6 + ((i * 0.618) % 1) * 10.5) * sS;
      const tw = Math.pow(Math.max(0, Math.sin(time * 4.3 + i * 1.9)), 6);
      skyPt(Math.cos(ang) * rr, 0.3, Math.sin(ang) * rr, v2);
      glints.add(v2.x, v2.y, v2.z, 0.7 + tw * 1.0, 0.7 + tw * 1.0, 0, skyFade * o0 * (0.3 + tw * 0.7), tw);
    }
  }
  // Release beam: hand -> array heart, grows up in 0.1 s, holds, fades by 0.66 s.
  const bA = t - REL_T;
  const beamI = on && bA >= 0 ? smoothstep(0, 0.05, bA) * (1 - smoothstep(0.2, 0.42, bA)) : 0;
  if (beamI > 0.001) {
    skyPt(0, 0, 0, v2);
    v3.copy(handAnchor).lerp(v2, easeOutCubic(clamp01(bA / 0.1)));
    pillarQuad(beam, handAnchor, v3, 2.4);
    fbBeam.at(time * 1.4, beamI);
    pillarQuad(beamSheath, handAnchor, v3, 3.0);
    fbBeamSheath.at(time, beamI * 0.22); // v5: less haze over the hero
    if (bA > 0.08 && bA < 0.3) flares.add(v2.x, v2.y, v2.z, 6.0, 6.0, 0.5, Math.exp(-(bA - 0.08) * 9) * 0.9, 0.9);
    for (let i = 0; i < 18; i += 1) {
      const q = (((bA * 2.4 + i / 18) % 1) + 1) % 1;
      wakePt.copy(handAnchor).lerp(v3, q);
      glints.add(wakePt.x + Math.sin(i * 2.1) * 0.5, wakePt.y, wakePt.z + Math.cos(i * 1.7) * 0.5, 0.5, 0.5, i, beamI * 0.8, 0.5);
    }
  } else {
    fbBeam.at(0, 0);
    fbBeamSheath.at(0, 0);
  }

  // 2. Falls: five faceted crystal lances out of the array onto their ground points, each its own silhouette.
  for (let k = 0; k < RAIN.falls; k += 1) {
    const L = lances[k]!;
    const f = falls[k];
    const u = on && f !== undefined ? fallU(k, t) : -9;
    const flying = u >= -U_LEAD && u < 1; // v5: visible from the lead (forming in the seal) to the impact tick
    L.sheath.visible = L.tail.visible = L.rain.visible = L.rainBack.visible = flying;
    L.a.visible = L.b.visible = L.body.visible = L.paint.visible = L.back.visible = false; // v4: replaced by the lance art
    L.wake.mesh.visible = L.wakeCore.mesh.visible = f !== undefined && u >= -U_LEAD * 0.5 && u < 1.12;
    const light = strikeLights[k % 4]!;
    if (f === undefined || u < -U_LEAD - 0.05) {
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
    const la = (u + U_LEAD) * RAIN.fallTicks * TICK; // s since the lance began to form
    fallAt(k, -0.07, v2);
    billboard(L.launch, v2, 3.4);
    L.fbLa.at(la, la >= 0 ? 0.6 * (1 - smoothstep(0.1, 0.35, la)) : 0, 2.2); // v4: a small spark, not a pale blob
    if (la >= 0 && la < 0.3) flares.add(v2.x, v2.y, v2.z, 3.6, 3.6, 0.3, Math.exp(-la * 8) * 0.9, 0.8);
    if (flying) {
      // v5: forms in the seal over the lead (fade and grow in), full from the sim fall tick
      const grow = smoothstep(-U_LEAD, -U_LEAD * 0.2, u);
      // v4 main shape: the owner-approved lance still on a camera-facing quad along its velocity, tip on the tip.
      // The last frames swell a little and stretch along the fall (speed read), never thinner.
      const M = RAIN_LANCE_META[L.variant]!;
      const late = smoothstep(0.72, 1.0, u);
      // Screen-true sizing: the quad lies in the camera plane along the screen-projected velocity, so its length in
      // pixels is what we set (the 3D fall runs partly along the view ray and would foreshorten a world-sized quad).
      cam.getWorldDirection(vFwd);
      vScr.copy(f.dir).addScaledVector(vFwd, -f.dir.dot(vFwd)).normalize();
      const depth = v3.subVectors(tip, cam.position).dot(vFwd);
      const mPerPx = (2 * depth * Math.tan((cam.fov * Math.PI) / 360)) / 1080;
      const visM = M.px * mPerPx * (0.7 + 0.3 * grow) * (1 + 0.22 * late); // visible lance length (m at its depth)
      const lq = (visM / M.frac) * (1 + 0.1 * late);
      const lw = (lq * (768 / 2048) * (1 + 0.12 * late)) / (1 + 0.2 * late);
      wakePt.copy(tip).addScaledVector(vScr, M.tipV * lq); // quad bottom (v = 0), ahead of the tip
      shTail.copy(wakePt).addScaledVector(vScr, -lq); // quad top (v = 1)
      pillarQuad(L.rain, wakePt, shTail, lw);
      setI(L.rainMat, 1.35 * grow);
      setUniform(L.rainMat, "uHot", 0.9 + 0.8 * clamp01(e)); // v5: HDR-white core, the hero shape of the skill
      pillarQuad(L.rainBack, wakePt, shTail, lw * 1.3);
      setI(L.rainBackMat, 0.95 * grow);
      const len = visM;
      // v5 bright streak: the demo mist tail streaming behind the lance, longer and brighter (soft, never a line)
      const tl = len * 1.15;
      axial(L.tail, lanceTail.copy(tip).addScaledVector(vScr, -len * 0.8 - tl), vScr, tl, tl * (480 / 780) * 0.7);
      setI(L.tailMat, 0.95 * grow * smoothstep(-U_LEAD * 0.5, 0.1, u));
      // energy sheath round the lance
      axial(L.sheath, lanceTail.copy(tip).addScaledVector(vScr, -len * 1.05), vScr, len * 1.1, len * 0.46);
      L.fbSh.at(time + k * 0.3, 0.45 * grow);
      L.fbL.at(0, 0);
      // HDR tip glint: the brightest point of the lance; twinkles running along the crystal.
      flares.add(tip.x, tip.y, tip.z, (3.0 + 1.6 * clamp01(e)) * (0.5 + 0.5 * grow), (3.0 + 1.6 * clamp01(e)) * (0.5 + 0.5 * grow), time * 2 + k, grow, 1.0);
      glints.add(tip.x, tip.y, tip.z, 5.0, 5.0, -time, 0.35 * grow, 0.3);
      for (let i = 0; i < 9; i += 1) {
        const tw = Math.pow(Math.max(0, Math.sin(time * 11 + i * 2.3 + k * 1.7)), 6);
        wakePt.copy(tip).addScaledVector(vScr, -len * (0.1 + 0.11 * i));
        glints.add(wakePt.x + Math.sin(i * 3.1 + k) * 0.4, wakePt.y, wakePt.z + Math.cos(i * 2.2) * 0.4, 0.45 + tw * 1.2, 0.45 + tw * 1.2, i, (0.25 + tw * 0.75) * grow, tw);
      }
      light.position.copy(tip);
      light.intensity = (3 + 12 * clamp01(e)) * grow;
    }
    // Wake: the path behind the head, thinner and dimmer than v1 (the crystal is the accent).
    if (L.wake.mesh.visible) {
      const head = Math.min(1, e);
      const span = 0.24; // v5: a bright streak behind each lance, still short and soft (no laser line)
      for (let i = 0; i < WAKE_N; i += 1) fallAt(k, Math.max(-0.07, head - (i / (WAKE_N - 1)) * span * Math.min(1, (head + 0.07) / span + 0.2)), L.pts[i]!);
      const fade = (u < 1 ? 1 : 1 - clamp01((u - 1) / 0.12)) * smoothstep(-U_LEAD * 0.5, 0.05, u);
      L.wake.set(L.pts, cam.position, 3.2);
      L.wakeCore.set(L.pts, cam.position, 0.9);
      L.fbW.at(time * 1.5 + k, fade * 0.6);
      L.fbWC.at(time * 1.5 + k, fade * 0.3);
    }
    // Sparkle wake + mist tail, born along the path as the head passes.
    for (let i = 0; i < 26; i += 1) {
      const fi = f.seeds[i]!;
      const born = fallTick(k) * TICK + Math.pow(fi, 1 / 1.3) * RAIN.fallTicks * TICK;
      const age = t - born;
      const life = 0.45 + f.seeds[i + 26]! * 0.35;
      if (!on || age < 0 || age > life) continue;
      fallAt(k, fi, wakePt);
      const s1 = f.seeds[(i + 7) % 64]! - 0.5;
      const s2 = f.seeds[(i + 19) % 64]! - 0.5;
      const tw = Math.pow(Math.max(0, Math.sin(age * 22 + i)), 4);
      glints.add(wakePt.x + s1 * 1.8 + s1 * age * 2.5, wakePt.y + s2 * 1.2 - age * 1.2, wakePt.z + s2 * 1.8, 0.5 + tw * 0.7, 0.5 + tw * 0.7, i, (1 - age / life) * (0.6 + tw * 0.4), tw);
    }
    for (let i = 0; i < 9; i += 1) {
      const fi = 0.08 + (i / 9) * 0.88;
      const born = fallTick(k) * TICK + Math.pow(fi, 1 / 1.3) * RAIN.fallTicks * TICK;
      const age = t - born;
      if (!on || age < 0 || age > 0.6) continue;
      fallAt(k, fi, wakePt);
      const g = age / 0.6;
      mist.add(wakePt.x, wakePt.y - g * 0.6, wakePt.z, 2.0 + g * 2.2, 1.6 + g * 1.8, i * 1.3 + g, Math.sin(g * Math.PI) * 0.3);
    }
    // Light pool on the ground under the target, growing as the lance falls (no warning shape beyond this light).
    // v5: it starts with the lead and grows brighter and tighter as the lance comes down, with a dark contact shadow.
    const pool = u >= -U_LEAD ? (u < 1 ? smoothstep(-U_LEAD, 0.9, u) : 1 - clamp01((u - 1) / 0.25)) : 0;
    const ce = clamp01(e);
    L.pool.position.set(f.gx, 0.05, f.gz);
    L.pool.scale.setScalar(1.6 + 4.6 * ce);
    L.pool.rotation.z = f.rot + time * 0.4;
    L.fbP.at(time, pool * (0.35 + 0.65 * ce));
    L.poolGlow.position.set(f.gx, 0.045, f.gz);
    L.poolGlow.scale.setScalar(3.0 + 6.0 * ce);
    setI(L.poolGlowMat, pool * (0.4 + 1.0 * ce));
    L.shadow.position.set(f.gx, 0.04, f.gz);
    L.shadow.scale.setScalar(5.5 - 2.5 * ce);
    setI(L.shadowMat, (u < 1 ? smoothstep(-U_LEAD, 0.6, u) : 1 - clamp01((u - 1) / 0.1)) * (0.35 + 0.4 * ce));
  }

  // 3–4. Blasts: v2 main shape = the crown of ice (faceted spikes erupting up and out); flat layers demoted to support.
  let latest = { a: -1, k: -1 };
  const endT0 = END_TICK * TICK;
  const endFadeB = on ? 1 - smoothstep(endT0 - 0.6, endT0, t) : 0;
  for (let k = 0; k < RAIN.falls; k += 1) {
    const B = blastsFx[k]!;
    const f = falls[k];
    const a = on && f !== undefined ? t - impactTick(k) * TICK : -1;
    const live = a >= 0;
    const pk = peakK(k);
    const sk = sizeK(k);
    if (!live || f === undefined) {
      for (const fb of [B.fbR, B.fbB, B.fbI, B.fbSt, B.fbG, B.fbRg, B.fbE, B.fbWv, B.fbSk, B.fbSk2]) fb.at(0, 0);
      for (const m of [B.crackMat, B.rimeMat, B.shadeMat, B.glowMat, B.coreShadeMat, glazeCrackMats[k]!, B.flowerMat, B.markMat, B.crownMat, B.crownBackMat, ...B.arcMats]) setI(m, 0);
      for (let i = 0; i < SPIKES_PER; i += 1) {
        spikeMesh.setMatrixAt(k * SPIKES_PER + i, zeroM);
        spikeMesh.setColorAt(k * SPIKES_PER + i, colTmp.setRGB(0, 0, 0));
      }
      continue;
    }
    if (latest.a < 0 || a < latest.a) latest = { a, k };
    // One accent at a time: a newer blast quickly dims this one's hot layers (faster and deeper than v1).
    // v5: an older blast steps down for good once a newer one lands (no recovery): only the current hit is at full.
    let dim = 1;
    for (let j = k + 1; j < RAIN.falls; j += 1) {
      const aj = t - impactTick(j) * TICK;
      if (aj >= 0) dim = Math.min(dim, 1 - 0.62 * smoothstep(0, 0.06, aj));
    }
    const gx = f.gx;
    const gz = f.gz;
    const av = hitStop(a); // v3: the impact frame holds ~3 frames (hit-stop), sim timing unchanged
    const light = strikeLights[k % 4]!;
    light.position.set(gx, 3.2, gz);
    light.intensity = 20 * pk * Math.exp(-a * 10) + 2 * Math.exp(-a * 1.5);
    // Core flash: one small HDR accent for ~3 frames, then cold cyan.
    const hot = a < 0.05 ? 1 : Math.exp(-(a - 0.05) * 30);
    flares.add(gx, 1.4, gz, 5.5 * sk, 5.5 * sk, k * 0.7, Math.exp(-a * 12) * dim * pk, hot);
    // v4 HDR core flash: 2–3 frames only; later blasts' flashes smaller (one accent when they overlap)
    const fk = isLast(k) ? 1.15 : k === 0 ? 1 : 0.6 - 0.04 * k; // v5: the finale's flash is the biggest
    if (a < 0.05) flares.add(gx, 1.4, gz, 8.0 * sk * fk, 8.0 * sk * fk, k * 1.3 + 0.4, pk * (1 - smoothstep(0.025, 0.05, a)), 1.0);
    billboard(B.rays, v1.set(gx, 1.4, gz), 7 * sk, f.rot);
    // Radiant crystal bloom (the demo's ice flower) bursting open at the core: the strike's one accent.
    billboard(B.flower, v1.set(gx, 1.5, gz), 6.8 * sk * (0.3 + 0.7 * easeOutBack(clamp01(av / 0.09))), f.rot + av * 0.6);
    setI(B.flowerMat, 0.22 * pk * dim * (1 - smoothstep(0.08, 0.28, av))); // v4: support only (the crown is the shape)
    // Fast cyan shock ring out to ~8.5 m (visual), and a second, dimmer wave behind it.
    B.shock.position.set(gx, 0.08, gz);
    // v4: the fast cyan shock ring reaches the 5 m damage radius in ~0.2 s
    B.shock.scale.setScalar(Math.max(0.5, 2 * R * 1.15 * easeOutCubic(clamp01(av / 0.2))));
    B.fbSk.at(av, 1.15 * pk * (1 - smoothstep(0.14, 0.32, av)), 1.8);
    const a2 = av - 0.08;
    B.shock2.position.set(gx, 0.075, gz);
    B.shock2.scale.setScalar(Math.max(0.5, 2 * R * 0.8 * 1.15 * easeOutCubic(clamp01(a2 / 0.25))));
    B.fbSk2.at(a2, a2 > 0 ? 0.55 * pk * dim * (1 - smoothstep(0.14, 0.34, a2)) : 0, 1.8);
    // Wide sweeping frost arcs (demo wind arcs) whirling round the blast and flinging out.
    for (let j = 0; j < 2; j += 1) {
      const arc = B.arcs[j]!;
      arc.position.set(gx, 0.45 + j * 0.15, gz);
      arc.scale.setScalar(2 * (6.0 + j * 1.2) * sk * (0.55 + 0.45 * easeOutCubic(clamp01(av / 0.25))));
      arc.rotation.z = f.rot + j * Math.PI + (1 - Math.exp(-av * 5)) * 2.4 * (j === 0 ? 1 : -1);
      setI(B.arcMats[j]!, 1.35 * pk * dim * smoothstep(0.0, 0.04, av) * (1 - smoothstep(0.3, 0.7, av))); // v5: the crescent frost-wind ring reads
    }
    B.fbR.at(a, 0.3 * pk * dim * (k === 0 ? 1 : 0.7) * (1 - smoothstep(0.04, 0.16, a)), 1.6); // v4: was the milky ball
    billboard(B.coreShade, v1.set(gx, 1.2, gz), 9 * sk);
    setI(B.coreShadeMat, 0.8 * smoothstep(0, 0.04, a) * (1 - smoothstep(0.45, 0.9, a)));
    billboard(B.big, v1.set(gx, 1.5, gz), 4.2 * sk * (0.55 + 0.45 * easeOutCubic(clamp01(a / 0.1))), f.rot * 0.5);
    B.fbB.at(a, 0.08 * dim * (1 - smoothstep(0.1, 0.25, a)), 2.2);
    billboard(B.imp, v1.set(gx, 0.9, gz), 4.0 * sk);
    B.fbI.at(a, 0.1 * dim * (1 - smoothstep(0.15, 0.4, a)), 2.4);
    const sLen = 8.0;
    axial(B.shatter, shTail.set(gx, 0.4, gz).addScaledVector(f.dir, -0.59 * sLen), f.dir, sLen, sLen / 1.78);
    B.fbSt.at(a, 0.8 * (1 - smoothstep(0.3, 0.65, a)), 2.6);
    B.ground.position.set(gx, 0.06, gz);
    B.ground.scale.setScalar(6 * sk);
    B.ground.rotation.z = f.rot;
    B.fbG.at(a, 0.22 * dim * (1 - smoothstep(0.25, 0.6, a)), 1.6);
    const rr = ringR(a);
    B.ring.position.set(gx, 0.07, gz);
    // v5 crisp expanding frost band on the sim ring (thick painted ribbon, spinning), with glints running on its rim
    const ringOut = Math.max(0.5, rr * 1.04);
    B.ring.scale.set(ringOut, 1, ringOut);
    B.fbRg.at(av, 1.4 * pk * dim * smoothstep(0, 0.03, av) * (1 - smoothstep(0.18, 0.4, av)), 1.6);
    (B.fbRg.mat.uniforms.uUOff as THREE.IUniform).value = -a * 1.4 + k * 0.17;
    if (av < 0.45) {
      const ri = pk * dim * smoothstep(0, 0.03, av) * (1 - smoothstep(0.25, 0.45, av));
      for (let i = 0; i < 10; i += 1) {
        const ang = (i / 10) * Math.PI * 2 + f.rot + a * 2.2;
        const tw = Math.pow(Math.max(0, Math.sin(time * 13 + i * 1.9 + k)), 4);
        flares.add(gx + Math.cos(ang) * ringOut, 0.25, gz + Math.sin(ang) * ringOut, 1.2 + tw * 1.4, 1.2 + tw * 1.4, ang, ri * (0.45 + 0.55 * tw), 0.8);
      }
    }
    B.edge.position.set(gx, 0.075, gz);
    B.edge.scale.set(rr * 1.01, 1, rr * 1.01);
    B.fbE.at(0, 0);
    (B.fbE.mat.uniforms.uUOff as THREE.IUniform).value = a * 0.9 + k * 0.31;
    // The frost ring that reaches the victims (sim ring, 5 m): painted ring burst on the ring radius.
    B.wave.position.set(gx, 0.065, gz);
    B.wave.scale.setScalar(Math.max(0.1, 2.25 * rr * 1.05));
    B.fbWv.at(av, 0.2 * pk * dim * (1 - smoothstep(0.2, 0.4, av)), 1.6); // v5: less overlapping fill
    // Painted frost-burst ground mark (feathered radial frost from the demo), revealed by the ring, then lingering dim.
    B.mark.position.set(gx, 0.052, gz);
    B.mark.scale.setScalar(2 * R * (isLast(k) ? 1.6 : 1.3));
    B.mark.rotation.z = f.rot * 1.3;
    (B.markMat.uniforms.uR as THREE.IUniform).value = Math.min(9, (rr / R) * 0.95 + Math.max(0, a - 0.5) * 9);
    setI(B.markMat, (0.42 + 0.6 * Math.exp(-a * 2.2)) * (0.6 + 0.4 * dim) * smoothstep(0, 0.04, a) * endFadeB); // v5: crisp crackle frost that stays
    // Frost crack star: bright while fresh, then a dim residue that stays with the frozen ground.
    B.crack.position.set(gx, 0.05, gz);
    B.crack.scale.setScalar(2 * R * 1.18);
    B.crack.rotation.z = f.rot;
    (B.crackMat.uniforms.uR as THREE.IUniform).value = (rr / R) * 0.92;
    setI(B.crackMat, (0.1 + (0.25 + 0.3 * Math.exp(-a * 3)) * (1 - smoothstep(1.6, 2.2, a))) * endFadeB);
    // Frost glaze: painted rime + fine radial cracks over a darkened cold ground, lingering to the end.
    B.rime.position.set(gx, 0.028, gz);
    B.rime.scale.setScalar(2 * R * (isLast(k) ? 1.75 : 1.5)); // v5: a frost sheet ~8 m round each blast
    B.rime.rotation.z = -f.rot;
    (B.rimeMat.uniforms.uR as THREE.IUniform).value = (rr / R) * 0.82;
    setI(B.rimeMat, 0.62 * endFadeB);
    const gc = glazeCracks[k]!;
    gc.position.set(gx, 0.046, gz);
    gc.scale.setScalar(2 * R * 1.3);
    gc.rotation.z = f.rot + 1.1;
    (glazeCrackMats[k]!.uniforms.uR as THREE.IUniform).value = Math.min(9, (rr / R) * 1.05 + Math.max(0, a - 0.5) * 9);
    setI(glazeCrackMats[k]!, (0.5 + 0.45 * Math.exp(-a * 1.5)) * smoothstep(0, 0.05, a) * endFadeB);
    B.shade.position.set(gx, 0.02, gz);
    B.shade.scale.setScalar(2 * R * 1.4);
    setI(B.shadeMat, 0.72 * smoothstep(0.0, 0.1, a) * endFadeB); // v5: deeper cyan-indigo ground for contrast
    B.glow.position.set(gx, 0.055, gz);
    B.glow.scale.setScalar(8 * sk);
    setI(B.glowMat, 0.06 * dim * Math.exp(-a * 5));
    // v4 main shape: the painted crystal crown erupts (0.2 -> 1 with overshoot in 0.12 s), stands ~0.8 s, then
    // shatters: it swells a touch and fades while the shard art flies out. Its base sits on the contact point.
    const CROWN_HOLD = crownHold(k);
    const cA = av - CROWN_HOLD;
    const cg = 0.2 + 0.8 * easeOutBack(clamp01(av / 0.12));
    const cBreak = cA > 0 ? clamp01(cA / 0.2) : 0;
    const cSize = 7.8 * sk * cg * (1 + 0.12 * cBreak);
    const baseV = CROWN_BASE_V[B.crownCell]!;
    v1.set(gx, 0.02, gz).addScaledVector(camUp, cSize * (0.5 - baseV));
    billboard(B.crown, v1, cSize);
    const crownI = smoothstep(0, 0.02, av) * (1 - cBreak) * (0.45 + 0.55 * dim) * endFadeB;
    setI(B.crownMat, crownI * (1.35 + 0.6 * Math.exp(-av * 9)));
    setUniform(B.crownMat, "uHot", (1.2 * Math.exp(-av * 7) + 0.25) * dim);
    billboard(B.crownBack, v1, cSize * 1.04);
    setI(B.crownBackMat, crownI * 0.7);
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
        const y = Math.max(0.1, h0 + 2.2 * cA - 9 * cA * cA);
        shards[i % 3]!.add(gx + Math.cos(sa) * (0.6 + sp * cA), y, gz + Math.sin(sa) * (0.6 + sp * cA) * 0.9, 0.6 + s * 0.5, 0.95 + s * 0.6, sa + cA * 9, 1 - cA / 0.6, 0.35);
      }
    }
    // v3 spike instances: replaced by the crown art (kept hidden; the shatter shards above take their role)
    for (let i = 0; i < SPIKES_PER; i += 1) {
      const idx = k * SPIKES_PER + i;
      const s = f.seeds[i + 30]!;
      const st = i * 0.008;
      const g = easeOutBack(clamp01((av - st) / 0.08));
      const shA = a - (1.0 + s * 0.15);
      if (g <= 0 || shA > 0.16 || av > -1) {
        spikeMesh.setMatrixAt(idx, zeroM);
        spikeMesh.setColorAt(idx, colTmp.setRGB(0, 0, 0));
        continue;
      }
      const ang = i * 2.39996 + f.rot;
      const d = i === 0 ? 0 : 0.35 + s * 1.2;
      const tilt = i === 0 ? 0.04 : 0.14 + s * 0.3;
      const hgt = (i === 0 ? 6.2 : 2.8 + s * 2.6) * sk;
      const wid = i === 0 ? 2.3 : 1.2 + s * 0.8;
      const brk = shA > 0 ? 1 - shA / 0.16 : 1;
      v2.set(Math.cos(ang) * Math.sin(tilt), Math.cos(tilt), Math.sin(ang) * Math.sin(tilt)).normalize();
      qTmp.setFromUnitVectors(yAxis, v2);
      qSpin.setFromAxisAngle(yAxis, s * 6.28);
      qTmp.multiply(qSpin);
      m4.compose(v3.set(gx + Math.cos(ang) * d, -0.15, gz + Math.sin(ang) * d * 0.9), qTmp, sTmp.set(wid * g * brk, hgt * g, wid * g * brk));
      spikeMesh.setMatrixAt(idx, m4);
      spikeMesh.setColorAt(idx, colTmp.setRGB(brk, 0.8 * Math.exp(-a * 6) * dim + 0.06, s));
      // Star twinkles on the spike facets while the crown stands.
      if (shA < 0 && a > 0.1) {
        const tw = Math.pow(Math.max(0, Math.sin(time * 7 + i * 2.7 + k)), 8);
        v3.addScaledVector(v2, hgt * (0.45 + 0.4 * ((i * 0.618) % 1)));
        glints.add(v3.x, v3.y, v3.z, 0.35 + tw * 1.0, 0.35 + tw * 1.0, i, 0.3 + tw * 0.7, tw);
      }
      // Shatter: each spike breaks into a spray of shards.
      if (shA >= 0 && shA < 0.5) {
        for (let q = 0; q < 3; q += 1) {
          const sa = ang + q * 2.1 + s;
          const sp = 3 + q * 1.5;
          const y = Math.max(0.1, hgt * 0.5 + 2.5 * shA - 8 * shA * shA);
          shards[q % 3]!.add(gx + Math.cos(ang) * d + Math.cos(sa) * sp * shA, y, gz + Math.sin(ang) * d + Math.sin(sa) * sp * shA, 0.55, 0.85, sa + shA * 9, 1 - shA / 0.5, 0.3);
        }
      }
    }
    // Painted crystal clusters ring the base of the crown (support), breaking with it.
    for (let i = 0; i < 7; i += 1) {
      const s = f.seeds[i + 40]!;
      const ang = i * 0.8976 + f.rot + 0.4;
      const d = 1.4 + s * 1.6;
      const st = 0.03 + i * 0.012;
      const g = easeOutBack(clamp01((a - st) / 0.14));
      if (g <= 0) continue;
      const thaw = smoothstep(0.8, 1.05, a); // v4: breaks with the crown
      const hgt = (1.3 + s * 1.3) * sk;
      clusters[i % 4]!.add(gx + Math.cos(ang) * d, -thaw * hgt * 0.5, gz + Math.sin(ang) * d * 0.9, hgt * 0.8 * g, hgt * g, 0, 1 - thaw, Math.exp(-a * 6) * 0.6);
    }
    // Leftover small crystal shards on the frozen ground: they linger and melt (sink, shrink, fade) by ~3.8 s.
    for (let i = 0; i < 8; i += 1) {
      const s = f.seeds[(i + 50) % 64]!;
      const g = easeOutCubic(clamp01((a - 0.85 - i * 0.02) / 0.15));
      if (g <= 0) continue;
      const melt = smoothstep(2.0, 3.8, a + s * 0.4);
      if (melt >= 1) continue;
      const ang = i * 0.785 + f.rot * 1.7;
      const d = 0.5 + s * 3.4;
      const hgt = (0.45 + s * 0.45) * (1 - melt * 0.7);
      clusters[(i + 2) % 4]!.add(gx + Math.cos(ang) * d, -melt * 0.2, gz + Math.sin(ang) * d * 0.9, hgt * 0.9 * g, hgt * g, 0, (1 - melt) * endFadeB, 0.1);
    }
    // Shard spray flying out radially at the contact, falling under gravity.
    for (let i = 0; i < 40; i += 1) {
      const s = f.seeds[i % 64]!;
      const s2 = f.seeds[(i * 7 + 3) % 64]!;
      const life = 0.55 + s * 0.4;
      if (av > life) continue;
      const ang = i * 0.157 + s * 0.5;
      const sp = (8 + s2 * 11) * sk;
      const up = 3 + f.seeds[(i + 24) % 64]! * 6;
      const x = gx + Math.cos(ang) * sp * av;
      const z = gz + Math.sin(ang) * sp * av * 0.9;
      const y = Math.max(0.1, 0.8 + up * av - 7 * av * av);
      const sz = (0.6 + s * 0.8) * sk;
      const tw = Math.pow(Math.max(0, Math.sin(time * 17 + i * 1.3)), 6);
      shards[i % 3]!.add(x, y, z, sz, sz * 1.7, ang + av * (8 + s * 10), 1 - smoothstep(life * 0.6, life, av), Math.exp(-av * 5) * 0.7 + tw * 0.5);
    }
    // Frost dust rolling out on the ring front.
    if (a < 1.0) {
      for (let i = 0; i < 14; i += 1) {
        const ang = (i / 14) * Math.PI * 2 + f.rot;
        const r = rr * 0.95;
        mist.add(gx + Math.cos(ang) * r, 0.55, gz + Math.sin(ang) * r, 2.2 * sk, 1.4 * sk, ang, 0.26 * dim * smoothstep(0.02, 0.1, a) * (1 - smoothstep(0.3, 0.7, a)));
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
      const d = s * 2.4 + g * 1.2;
      puffs.add(gx + Math.cos(ang) * d, 0.9 + g * 1.0, gz + Math.sin(ang) * d * 0.9, (2.2 + 2.4 * easeOutCubic(g)) * sk, ang + g * 0.6, 1, (i + k) % 4, 0.16 * smoothstep(0, 0.12, g) * (1 - smoothstep(0.35, 0.8, g)), 0, 0); // v5: no lingering haze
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
  spikeMesh.instanceMatrix.needsUpdate = true;
  if (spikeMesh.instanceColor !== null) spikeMesh.instanceColor.needsUpdate = true;
  setUniform(spikeMat, "uTime", time);
  lastPost = latest;
  for (let i = 0; i < 4; i += 1) {
    // A strike light not used this frame by a lance or blast goes dark.
    const busy = [0, 1, 2, 3, 4].some((k) => k % 4 === i && on && falls[k] !== undefined && t >= fallTick(k) * TICK && t < impactTick(k) * TICK + 3.2);
    if (!busy) strikeLights[i]!.intensity = 0;
  }

  // Foes: hit flash, knocked up and out on an airborne arc, encased in an ice block (+ r9 crystals), thaw shatter.
  blockEdges.begin();
  shells.begin();
  let ci = 0;
  let hi = 0;
  for (let fi = 0; fi < foes.length; fi += 1) {
    const f = foes[fi]!;
    foePos(f, on ? t : 0, v1);
    let hop = 0;
    let leanX = 0;
    let leanZ = 0;
    let frozenK = 0;
    let firstHit = -1;
    let lastHit = -1;
    let n = 0;
    let spin = 0;
    for (const h of on ? f.hits : []) {
      const a = hitStop(t - h.tick * TICK);
      if (a < 0) continue;
      if (firstHit < 0) firstHit = a;
      lastHit = a;
      // v5: launched by the shockwave (small foes fly higher), a quick yaw tumble, then frozen in the landing pose
      const light = f.sp === "troll" ? 0.6 : 1;
      const airT = n === 0 ? 0.5 : 0.34;
      const airH = n === 0 ? (1.4 + f.h * 0.6) * light + 0.6 : 0.7;
      if (a < airT) hop += Math.sin((a / airT) * Math.PI) * airH;
      spin += (h.dx > 0 ? 1 : -1) * easeOutCubic(clamp01(a / airT)) * (n === 0 ? 1.1 : 0.5) * light;
      const lean = Math.sin(clamp01(a / airT) * Math.PI) * 1.0 + 0.16 * smoothstep(airT * 0.6, airT, a);
      leanX += h.dz * lean;
      leanZ -= h.dx * lean;
      n += 1;
    }
    const frozenFor = lastHit >= 0 ? lastHit : -1;
    const freezeS = RAIN.freezeTicks * TICK;
    if (frozenFor >= 0) {
      frozenK = smoothstep(0.08, 0.4, firstHit) * (1 - smoothstep(freezeS, freezeS + 0.35, frozenFor));
      frozenK = Math.max(frozenK, 0.18 * (1 - smoothstep(freezeS, freezeS + RAIN.slowTicks * TICK, frozenFor)) * (frozenFor > freezeS ? 1 : 0));
    }
    f.pivot.position.set(v1.x, hop, v1.z);
    const idle = frozenK > 0.3 || firstHit >= 0 ? 0 : 1;
    f.pivot.rotation.set(leanX + idle * Math.sin(time * 1.9 + f.seed) * 0.025, spin, leanZ + idle * Math.sin(time * 1.3 + f.seed) * 0.02);
    f.u.uFrozen.value = frozenK;
    // hit flash: a strong cold-white rim for 0.2 s on every hit
    f.u.uIceRim.value = lastHit >= 0 && lastHit < 0.25 ? 4.0 * (1 - lastHit / 0.25) : 0; // v5: a stronger cold hit flash
    const hb = lastHit >= 0 && lastHit < 0.7 ? lastHit : -1;
    billboard(f.burst, v2.set(v1.x, f.h * 0.55 + hop, v1.z), 2.2 + f.h * 0.35);
    f.fbH.at(hb, hb >= 0 ? 0.42 * (1 - smoothstep(0.15, 0.4, hb)) : 0, 1.7);
    // Ice block encasing the foe once it lands (demo frame 5), cracking off at the thaw.
    const blockOn = frozenFor >= 0 ? easeOutBack(clamp01((firstHit - 0.4) / 0.2)) * (1 - smoothstep(freezeS, freezeS + 0.1, frozenFor)) : 0;
    if (blockOn > 0.001) {
      v2.subVectors(view.camera.position, v1).setY(0).normalize();
      const bw = (f.h * 0.95 + 1.1) * blockOn;
      const bh = (f.h * 1.05 + 0.5) * blockOn;
      const bx = v1.x + v2.x * f.h * 0.45;
      const bz = v1.z + v2.z * f.h * 0.45;
      const form = Math.exp(-Math.max(0, firstHit - 0.4) * 5);
      shells.add(bx, -0.1, bz, bw * 1.05, bh * 1.05, blockOn * 0.95, form * 0.9);
      blockEdges.add(bx, -0.1, bz, bw, bh, 0, 0.7, 0.25 + form * 0.8);
      const tw = Math.pow(Math.max(0, Math.sin(time * 6 + fi * 2.3)), 8);
      glints.add(bx + bw * 0.25, bh * 0.75, bz, 0.4 + tw * 1.1, 0.4 + tw * 1.1, fi, 0.3 + tw * 0.7, tw);
    }
    // Freeze crystals (r9) round the body edges; shrink into thaw chunks at the end.
    const crystalOn = frozenFor >= 0 ? easeOutBack(clamp01((firstHit - 0.36) / 0.2)) * (1 - smoothstep(freezeS, freezeS + 0.2, frozenFor)) : 0;
    for (let j = 0; j < CRYSTALS_PER; j += 1) {
      const idx = fi * CRYSTALS_PER + j;
      if (crystalOn <= 0.001) {
        crystalMesh.setMatrixAt(idx, zeroM);
        crystalMesh.setColorAt(idx, colTmp.setRGB(0, 0, 0));
        continue;
      }
      const ang = j * 0.698 + f.seed;
      const rad = f.h * 0.36;
      const s = f.h * (0.32 + (j % 3) * 0.1) * crystalOn;
      qTmp.setFromEuler(eTmp.set(Math.cos(ang) * 0.55, 0, Math.sin(ang) * 0.55));
      m4.compose(v2.set(v1.x + Math.cos(ang) * rad, hop + (j % 3) * f.h * 0.18, v1.z + Math.sin(ang) * rad), qTmp, sTmp.set(s, s * 1.35, s));
      crystalMesh.setMatrixAt(idx, m4);
      crystalMesh.setColorAt(idx, colTmp.setRGB(0.9, 0, 0));
      ci += 1;
    }
    const ta = frozenFor >= 0 ? frozenFor - freezeS : -1;
    for (let j = 0; j < CHUNKS_PER; j += 1) {
      const idx = fi * CHUNKS_PER + j;
      if (ta < 0 || ta > 0.8) {
        chunkMesh.setMatrixAt(idx, zeroM);
        chunkMesh.setColorAt(idx, colTmp.setRGB(0, 0, 0));
        continue;
      }
      const ang = j * 1.2566 + f.seed * 2;
      const sp = 2.2 + (j % 3) * 0.8;
      const y = Math.max(0.15, f.h * 0.5 + 3.2 * ta - 9 * ta * ta);
      const s = f.h * 0.26 * (1 - smoothstep(0.45, 0.8, ta));
      qTmp.setFromEuler(eTmp.set(ta * 7 + j, ta * 5, 0));
      m4.compose(v2.set(v1.x + Math.cos(ang) * sp * ta, y, v1.z + Math.sin(ang) * sp * ta), qTmp, sTmp.set(s, s, s));
      chunkMesh.setMatrixAt(idx, m4);
      chunkMesh.setColorAt(idx, colTmp.setRGB(1 - smoothstep(0.5, 0.8, ta), 0, 0));
      hi += 1;
      if (j === 0 && ta < 0.5) {
        puffs.add(v1.x, f.h * 0.5, v1.z, 2.6 + ta * 3, ta, 1, fi % 4, 0.5 * (1 - ta / 0.5), 0, 0);
        for (let q = 0; q < 6; q += 1) glints.add(v1.x + Math.cos(q + ang) * ta * 3, f.h * 0.5 + ta * 1.5, v1.z + Math.sin(q + ang) * ta * 3, 0.4, 0.4, q, 1 - ta / 0.5, 0.6);
      }
    }
  }
  blockEdges.commit();
  shells.commit();
  crystalMesh.instanceMatrix.needsUpdate = true;
  chunkMesh.instanceMatrix.needsUpdate = true;
  if (crystalMesh.instanceColor !== null) crystalMesh.instanceColor.needsUpdate = true;
  if (chunkMesh.instanceColor !== null) chunkMesh.instanceColor.needsUpdate = true;
  void ci;
  void hi;

  // 5. Aftermath snow: flakes at height over the whole rain area, falling with sway and tumble, twinkling, fading on landing.
  let landed = 0;
  const endT = END_TICK * TICK;
  const endFade = on ? 1 - smoothstep(endT - 0.9, endT, t) : 0;
  if (on) {
    for (let i = 0; i < snow.length; i += 1) {
      const s = snow[i]!;
      const a = t - s.t0;
      if (a < 0) continue;
      let y = s.y0 - s.vy * a;
      let landA = -1;
      if (y <= 0.04) {
        landA = (0.04 - y) / s.vy;
        y = 0.04;
        landed += 1;
      }
      if (landA > 0.6) continue;
      const swx = Math.sin(a * s.w + s.ph) * s.sway;
      const swz = Math.cos(a * s.w * 0.8 + s.ph) * s.sway * 0.6;
      const tw = s.big ? 0 : Math.pow(Math.max(0, Math.sin(time * 6.5 + i * 1.7)), 10) * (s.glint ? 1.6 : 0.5);
      const fadeIn = smoothstep(0, 0.35, a);
      const land = landA < 0 ? 1 : 1 - landA / 0.6;
      const flip = 0.3 + 0.7 * Math.abs(Math.cos(a * s.flipW + s.ph));
      flakes.add(s.x + swx, y, s.z + swz, s.size * (landA < 0 ? 1 : 0.7 + 0.3 * land), s.ph + a * s.spin, s.big ? 1 : flip, s.cell, s.alpha * fadeIn * land * endFade, tw, s.blur);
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
  setI(dustingMat, on ? Math.min(0.25, landed / 220) * endFade + 0.12 * smoothstep(impactTick(0) * TICK + 0.6, LAST_IMPACT * TICK + 1.2, t) * endFade : 0);

  for (const b of allBatches) b.commit();
  flakes.commit();
  puffs.commit();
  if (HIDE.length > 0) {
    const map: Record<string, THREE.Object3D[]> = {
      rays: blastsFx.map((b) => b.rays), big: blastsFx.map((b) => b.big), imp: blastsFx.map((b) => b.imp), shatter: blastsFx.map((b) => b.shatter),
      ground: blastsFx.map((b) => b.ground), ring: blastsFx.map((b) => b.ring), edge: blastsFx.map((b) => b.edge), wave: blastsFx.map((b) => b.wave),
      crack: blastsFx.map((b) => b.crack), rime: blastsFx.map((b) => b.rime), shade: blastsFx.map((b) => b.shade), glow: blastsFx.map((b) => b.glow),
      flares: [flares.mesh], glints: [glints.mesh], mist: [mist.mesh], clusters: clusters.map((b) => b.mesh), shards: shards.map((b) => b.mesh), puffs: [puffs.mesh], flakes: [flakes.mesh],
      seal: [footSeal, sealFlash], orb: [handOrb, handVortex, handRel, handRays], sigil: [handSigil, handSigil2], sheath: [bodySheath], skyshadow: [skyShadow],
      sky: [sky], lances: lances.flatMap((l) => [l.a, l.b, l.body, l.paint, l.back, l.rain, l.rainBack, l.tail, l.sheath, l.wake.mesh, l.wakeCore.mesh]), spikes: [spikeMesh], blocks: [blockEdges.mesh], storm: [stormLo, stormHi], shafts: shafts.map((x) => x.m), glaze: glazeCracks, pool: lances.flatMap((l) => [l.pool, l.poolGlow]),
    };
    for (const h of HIDE) for (const m of map[h] ?? []) m.visible = false;
    if (HIDE.includes("lights")) for (const l of [...strikeLights, skyLight, handLight]) l.intensity = 0;
  }
}
const HIDE = (params.get("hide") ?? "").split(",").filter((x) => x !== "");

// ---------------------------------------------------------------- post + camera
const colTmp = new THREE.Color();
const qTmp = new THREE.Quaternion();
const eTmp = new THREE.Euler();
const sTmp = new THREE.Vector3();
function updatePost(t: number): void {
  resetImpactPostUniforms(impactPass);
  const on = casting() && falls.length > 0;
  stage.bloom.strength = BLOOM_BASE;
  if (!on) return;
  // Falls: a strong bloom so the lances blaze; v2 caps the stacking so overlapping blasts never wash the frame.
  const fallOn = t >= fallTick(0) * TICK && t < LAST_IMPACT * TICK + 0.05;
  if (fallOn || (t > 0.2 && t < fallTick(0) * TICK)) stage.bloom.strength = 0.5;
  let bloom = 0;
  for (let k = 0; k < RAIN.falls; k += 1) {
    const a = t - impactTick(k) * TICK;
    if (a < 0) continue;
    bloom = Math.max(bloom, peakK(k) * (0.18 * Math.exp(-a * 14) + 0.05 * Math.exp(-a * 5)));
  }
  stage.bloom.strength = Math.min(0.72, stage.bloom.strength + bloom);
  const { a, k } = lastPost;
  if (k < 0 || a < 0) return;
  const f = falls[k]!;
  const pk = peakK(k);
  setImpactTargetWorldPos(impactPass, v1.set(f.gx, 0.8, f.gz), view.camera);
  // the flash only on the first strike at full strength; later ones a short small pop (no stacking)
  uni("uFlash").value = (k === 0 || isLast(k) ? 0.22 : 0.14) * pk * Math.exp(-a * 30);
  uni("uChroma").value = 0.01 * pk * Math.exp(-a * 7);
  uni("uRadialBlur").value = 0.01 * pk * Math.exp(-a * 14);
  const sp = clamp01(a / 0.5);
  uni("uShockwaveProgress").value = easeOutCubic(sp) * 0.55;
  uni("uShockwaveStrength").value = a < 0.5 ? 0.55 * pk * (1 - sp) : 0;
  uni("uColorWash").value = 0.1 * pk * Math.exp(-a * 32) + 0.02 * Math.exp(-a * 6);
}
function updateCamera(dt: number): void {
  placeCamera(view.camera, CAM.tilt, CAM.dist, CAM.x, CAM.z, 0);
  trauma = Math.max(0, trauma - 2.3 * dt);
  if (trauma > 0) {
    const s = trauma * trauma;
    const n1 = Math.sin(clock * 53.1) * 0.6 + Math.sin(clock * 97.3) * 0.4;
    const n2 = Math.sin(clock * 61.7 + 1.3) * 0.6 + Math.sin(clock * 89.9 + 2.1) * 0.4;
    camRight.setFromMatrixColumn(view.camera.matrixWorld, 0);
    camUp.setFromMatrixColumn(view.camera.matrixWorld, 1);
    view.camera.position.addScaledVector(camRight, n1 * 0.85 * s).addScaledVector(camUp, n2 * 0.85 * s);
    view.camera.rotateZ(Math.sin(clock * 47.9 + 0.7) * 0.012 * s);
  }
  // v3 camera kick: a short punch-in toward the latest strike (eased out over ~0.25 s).
  const { a: pa2, k: pk2 } = lastPost;
  if (casting() && pk2 >= 0 && pa2 >= 0 && pa2 < 0.4) {
    view.camera.getWorldDirection(v3);
    view.camera.position.addScaledVector(v3, (isLast(pk2) ? 3.0 : 1.8) * peakK(pk2) * Math.exp(-pa2 * 12) * smoothstep(0, 0.02, pa2));
  }
  view.camera.updateMatrixWorld();
}

// ---------------------------------------------------------------- loop (fixed 60 Hz ticks, interpolated render)
let frames = 0;
let fpsSince = performance.now();
let fpsNow = 0;
const perf = { dts: [] as number[], calls: 0, tris: 0 };
let lastStepWall = performance.now();
function step(dt: number): void {
  const nowW = performance.now();
  if (casting()) perf.dts.push(nowW - lastStepWall);
  lastStepWall = nowW;
  clock += dt;
  if (fixed) {
    simTick();
    frac = 0;
  } else {
    acc += dt;
    let n = 0;
    while (acc >= TICK && n < 8) {
      simTick();
      acc -= TICK;
      n += 1;
    }
    if (n >= 8) acc = 0;
    frac = clamp01(acc / TICK);
  }
  const t = effT();
  if (hero !== null) hero.update(dt);
  updateCamera(dt);
  bodyMotion(t);
  updateHand();
  evaluate(t);
  updatePost(t);
  view.render(dt);
  const info = stage.renderer.info.render;
  perf.calls = Math.max(perf.calls, info.calls);
  perf.tris = Math.max(perf.tris, info.triangles);
  frames += 1;
  if (nowW - fpsSince > 500) {
    fpsNow = (frames * 1000) / (nowW - fpsSince);
    frames = 0;
    fpsSince = nowW;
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
  else if (e.code === "KeyR") {
    params.set("variant", "r9");
    location.search = params.toString();
  }
});
if (showUi) {
  const label = document.createElement("div");
  label.style.cssText = "position:absolute;left:16px;top:12px;font:600 14px system-ui;color:#e8f6ff;text-shadow:0 1px 3px #000;pointer-events:none";
  label.textContent = "Frost Rain · AAA VFX lab · Space cast · B bloom · R back to r9";
  host.append(label);
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  requestAnimationFrame(frame);
}
const ready = Promise.all([look.ready, loadActors()]).then(() => Promise.all(loadJobs)).then(() => {
  updateHand();
  // Warm every program once (hidden lance meshes included) so the first cast does not hitch on shader compiles.
  for (const L of lances) L.body.visible = L.paint.visible = L.back.visible = L.tail.visible = L.rain.visible = L.rainBack.visible = true;
  stage.renderer.compile(stage.scene, view.camera);
  stage.scene.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    for (const m of mats === undefined ? [] : Array.isArray(mats) ? mats : [mats]) {
      const us = (m as THREE.ShaderMaterial).uniforms ?? {};
      for (const u of Object.values(us)) if ((u as THREE.IUniform).value instanceof THREE.Texture) stage.renderer.initTexture((u as THREE.IUniform).value as THREE.Texture);
      const map = (m as THREE.MeshStandardMaterial).map;
      if (map) stage.renderer.initTexture(map);
    }
  });
  for (const L of lances) L.body.visible = L.paint.visible = L.back.visible = L.tail.visible = L.rain.visible = L.rainBack.visible = false;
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
  state: () => ({ effT: effT(), tick: localTick(), casting: casting(), variant: "rain", clip: castClip, hand: handBone?.name ?? null }),
  /** frost-charge payload as the sim will send it (m): the five falls and their impact ticks. */
  falls: () => falls.map((f, k) => ({ x: +f.gx.toFixed(2), z: +f.gz.toFixed(2), fallTick: fallTick(k), impactTick: impactTick(k), radiusM: R })),
  hits: () => foes.map((f, i) => ({ foe: i, hits: f.hits.map((h) => ({ k: h.k, tick: h.tick })) })),
  timing: () => ({ ...RAIN, ringMm: RING_MM, impactTicks: [0, 1, 2, 3, 4].map(impactTick), endTick: END_TICK }),
  perfReset: () => {
    perf.dts = [];
    perf.calls = 0;
    perf.tris = 0;
  },
  perf: () => {
    const d = [...perf.dts].sort((a, b) => a - b);
    const q = (p: number): number => d[Math.min(d.length - 1, Math.floor(p * d.length))] ?? 0;
    return { frames: d.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: d[d.length - 1] ?? 0, over20: d.filter((x) => x > 20).length, calls: perf.calls, tris: perf.tris };
  },
  bloom: (on: boolean) => {
    stage.bloom.enabled = on;
  },
  /** v4 framing probe: screen bounds (0..1, y down) of the sky seal's outer ring and of its storm cloud mass. */
  skyBounds: () => {
    const out: Record<string, { x0: number; x1: number; y0: number; y1: number }> = {};
    for (const [name, m] of [["outer", skyOuter], ["stormLo", stormLo], ["stormHi", stormHi], ["back", skyBack]] as const) {
      m.updateMatrixWorld(true);
      const b = { x0: 9, x1: -9, y0: 9, y1: -9 };
      for (let i = 0; i < 64; i += 1) {
        const ang = (i / 64) * Math.PI * 2;
        const p = new THREE.Vector3(Math.cos(ang) * 0.5, Math.sin(ang) * 0.5, 0).applyMatrix4(m.matrixWorld).project(view.camera);
        const x = (p.x + 1) / 2;
        const y = (1 - p.y) / 2;
        b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      }
      out[name] = { x0: +b.x0.toFixed(3), x1: +b.x1.toFixed(3), y0: +b.y0.toFixed(3), y1: +b.y1.toFixed(3) };
    }
    return out;
  },
  /** Screen position (0..1, y down) of a world point at the current camera (framing probe). */
  project: (x: number, y: number, z: number) => {
    const p = new THREE.Vector3(x, y, z).project(view.camera);
    return { x: +((p.x + 1) / 2).toFixed(3), y: +((1 - p.y) / 2).toFixed(3) };
  },
};
