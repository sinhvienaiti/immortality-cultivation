import { BossArt } from "./boss-art";
import { prepareModelMaps, usePackedMetalness } from "./model-maps";
import { debugVisibleCounts } from "./skills/fxkit";
// Source: games/immortality-cultivation/src/lab/xiangliu.ts (round 10, owner passed 28/11: "Đạt, đưa vào game"; adapted: one
// closure per boss, lab-only capture/debug/ground-shaft removed, coordinates local to a pit group scaled to the game field).
/**
 * Xiangliu, Nine-Headed Serpent King — presentation of a stationary summoned boss (BOSS_ROSTER #8).
 *
 * Nine rigid Tripo heads on spline-deformed sculpted necks (head-N.head.glb / head-N.neck.glb), rising from the
 * lava-pit decal, with per-head rest silhouettes, idle behaviours and three strike styles (snap, rise, hook).
 * The sim's telegraphs (`bossAttackFor`) start a strike timed to its strike tick: Cửu Đầu Kích is a bite that reaches
 * the hero; Độc Cầu (owner 28/11) is a short lunge whose head spits an elemental orb (library comet, orb, release and
 * impact flipbooks per head) that lands on the sim's locked circle at the strike tick. The nearest hero is the aim,
 * hits make the heads flinch, and the dissolve sinks the heads back into the pit.
 * View only — nothing here feeds the simulation.
 */
import * as THREE from "three";
import { loadPool } from "../app/load-pool";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { BOSS_ASSETS } from "../content/boss-assets";
import { BOSSES } from "../content/data/boss";
import type { World } from "../content/types";
import { TELEGRAPHS } from "../content/data/telegraphs";
import { TELEGRAPH_TINTS } from "./telegraph-tint";
import { BossAnimator, type BossModel } from "./boss-model";
import type { CrowdInstance } from "./crowd";
import type { Renderer3D } from "./renderer";
import { levelAim } from "../lab/xiangliu-cobra";
import { createXiangliuSkillFx, RAIN_SLOTS, type Residue, type XiangliuElement, type XiangliuSkillFx } from "./xiangliu-fx/skill-fx";
import { createXiangliuEmergeFx, type XiangliuEmergeFx } from "./xiangliu-fx/emerge-fx";
import { HEAD_ELEMENT } from "./xiangliu-fx/blast-table";
import { emitViewSound, bossSoundElement } from "../audio/skill-cues";
import { fitSize, uploadSpread, type SlowUpload } from "./xiangliu-fx/preload";
import { queueGpuWarmup } from "./warm-textures";
import { createGpuNeck, type GpuNeck } from "./gpu-neck";
import { keepResident } from "./keep-resident";
import { retainCurveScratch } from "./curve-scratch";
import { reducedParticleCount, reducedVfx } from "./reduced-motion";

/** Runtime copies (scripts/copy-xiangliu-assets.mjs): heads, sculpted necks and the owner-picked lava pit. */
const ASSET = "/assets/immortality-cultivation/beasts/kings/xiangliu/";
/** Library flipbooks used by the pit and the strikes (copied from art-src/lab/vfx, same sub-folders). */
const VFX = "/assets/immortality-cultivation/fx/xiangliu/";
/** The lab was authored at 1 unit = 1 m with a 6.3 m pit radius. Owner 28/11 ("cho nó to hơn ra, để nó cắn tới nhân vật"):
 * 0.9 on the game field (pit ≈ 5.7 m radius, heads ≈ 9.7 m). Owner 29/11 ("đẩy boss ra xa"): it now stands 24 m off and the
 * biter's long neck reserve pays out the whole lunge to the hero. */
export const XIANGLIU_WORLD_SCALE = 0.9;
/** The spit's flight (s): the sim strikes its circle this long after the jaw lets the orb go. */
const SPIT_TRAVEL_S = (BOSSES["tuong-lieu"].bossAct?.spit?.travelMs ?? 1200) / 1000;
/** v11 (judges on v10: "the volley crosses in 1–2 frames"): the view lets the orbs go 0.4 s earlier than the sim's flight,
 * so they fly longer and slower at first; the strike tick is unchanged (view only, no sim number). */
const VIEW_TRAVEL_S = SPIT_TRAVEL_S + .4;
const SPIT_DEF = BOSSES["tuong-lieu"].bossAct?.spit?.telegraph ?? "";
const CALL_DEF = BOSSES["tuong-lieu"].bossAct?.summonCall ?? "";
/** The spit's hit circle (m): the explosion fills exactly this radius. */
const SPIT_RADIUS_M = (TELEGRAPHS[SPIT_DEF]?.sizeMm.reach ?? 4000) / 1000;
const WORLD_SCALE = XIANGLIU_WORLD_SCALE;
/** Seconds the heads take to rise out of the pit, and to sink back on death. */
const RISE_S = 2.6, SINK_S = 2.4;

/** Release decoded images after rendering, one per idle task (also drains in background tabs). */
const pendingImages = new Set<{ close?: () => void }>();
const scheduledImages = new WeakSet<object>();
let imageDrainPending = false;
export function closeXiangliuImages(images: Iterable<{ close?: () => void }>): void {
  for (const image of images) if (image.close && !scheduledImages.has(image)) {
    scheduledImages.add(image); pendingImages.add(image);
  }
  if (imageDrainPending || !pendingImages.size) return;
  imageDrainPending = true;
  const drain = (): void => {
    const image = pendingImages.values().next().value;
    if (image) pendingImages.delete(image);
    try { image?.close?.(); }
    finally {
      imageDrainPending = false;
      closeXiangliuImages([]);
    }
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(drain, { timeout: 100 });
  else setTimeout(drain, 16);
}

export interface XiangliuModel extends BossModel {
  debugPoolCounts(): { live: number; capacity: number; kind: "visible" };
  clearFx(): void;

  observe(world: World): void;
  /** Seconds the actors keep the model after death: the heads sink back into the pit. */
  readonly deathS: number;
  /** World position (m) of the hero the heads watch and strike at. */
  target(x: number, z: number): void;
}

export async function loadXiangliuModel(renderer: Renderer3D | null, reduced: () => boolean = () => false): Promise<XiangliuModel> {
  const bitmapLoader = typeof createImageBitmap === "function" ? new THREE.ImageBitmapLoader()
    .setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }) : null;
  const art = new BossArt(bitmapLoader ? async url => {
    const t = new THREE.Texture(await bitmapLoader.loadAsync(url));
    t.flipY = false;
    return t;
  } : undefined, image => closeXiangliuImages([image]));
  try { return await buildXiangliuModel(art, renderer, reduced); }
  catch (error) { art.dispose(); throw error; }
}

async function buildXiangliuModel(art: BossArt, renderer: Renderer3D | null, reduced: () => boolean): Promise<XiangliuModel> {
  const group = new THREE.Group();
  group.name = "xiangliu-pit";
  group.scale.setScalar(WORLD_SCALE);
  const root = new THREE.Group();
  root.name = "boss-model-xiangliu";
  root.visible = false;
  root.add(group);
  const camera = renderer?.camera ?? new THREE.PerspectiveCamera(28, 16 / 9, .1, 500);
  const SCALE = 3.2, NECK_LENGTH = 1.3, STEP = 1 / 60;
  const PIT_SCALE = 1.6, RADIUS0 = .8 * 1.18818 * SCALE * NECK_LENGTH;
  const RADIUS = RADIUS0 * PIT_SCALE, DEPTH = RADIUS * 3.5;
  /** Local (pit-space) hero and camera; refreshed every pose from the world. */
  const hero = new THREE.Vector3(0, .3, RADIUS0 * 2.5);
  const cameraHome = new THREE.Vector3(0, 30, 40);
  const camQ = new THREE.Quaternion();
  const pitCenterU = { value: new THREE.Vector2() };
  let punchNow = 0, shakeNow = 0, shakeAge = 0, liftNow = 0;
  /** Rise/sink offset (m, pit space) and a hit flinch shared by every head. */
  let sinkY = 0, hitFlinch = 0;
  let decalMaterial: THREE.MeshStandardMaterial | null = null;
  const decalOpacity = (o: number): void => { if (decalMaterial) decalMaterial.opacity = o; };
  const textures = new Set<THREE.Texture>();
  const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
  const uploaded = new Set<THREE.Texture>();
  const preload = { uploadMs: 0, count: 0, maxSliceMs: 0, maxUploadMs: 0, slow: [] as SlowUpload[] };
  let uploads = Promise.resolve();
  function preloadTextures(items: Iterable<THREE.Texture>): Promise<void> {
    if (!renderer) return uploads;
    const gl = renderer.stage.renderer;
    const batch = [...items].filter((t) => { if (uploaded.has(t)) return false; uploaded.add(t); return true; });
    if (batch.length === 0) return uploads;
    uploads = uploads.then(async () => {
      await nextFrame();
      const start = performance.now();
      const result = await queueGpuWarmup(gl, () => uploadSpread(batch, async (t) => {
        const img = t.image as HTMLImageElement | undefined;
        if (img && typeof img.decode === "function") await img.decode().catch(() => {});
        gl.initTexture(t);
      }, nextFrame, 6, () => performance.now(), 40,
      (t) => ({ name: t.name || t.image?.src?.split("/").pop() || t.uuid, w: t.image?.width ?? 0, h: t.image?.height ?? 0 })));
      preload.uploadMs += performance.now() - start;
      preload.count += result.count;
      preload.maxSliceMs = Math.max(preload.maxSliceMs, result.maxSliceMs);
      preload.maxUploadMs = Math.max(preload.maxUploadMs, result.maxUploadMs);
      preload.slow = [...preload.slow, ...result.slow].sort((a, b) => b.ms - a.ms).slice(0, 10);
    });
    return uploads;
  }
  async function texture(url: string): Promise<THREE.Texture> {
    const t = await art.acquire(url);
    textures.add(t);
    return t;
  }
  type Standard = THREE.MeshStandardMaterial;
  function worldPosition(material: Standard, key: string, fragment: string): void {
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      shader.vertexShader = "varying vec3 vShaftWorld; varying vec3 vRigRest;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>",
        "vShaftWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vRigRest = position;\n#include <project_vertex>");
      shader.fragmentShader = "varying vec3 vShaftWorld; varying vec3 vRigRest; uniform vec2 pitCenter;\n" + shader.fragmentShader;
      shader.uniforms.pitCenter = pitCenterU;
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", fragment + "\n#include <opaque_fragment>");
    };
    material.customProgramCacheKey = () => key;
  }

  interface Neck {
    gpu: GpuNeck | null;
    head: THREE.Object3D; jaw: THREE.Object3D; jawRest: THREE.Quaternion; cut: number; scale: number;
    tube: THREE.Mesh; rest: Float32Array; restN: Float32Array; tubeLength: number; visibleLength: number; slide: number;
    lip: THREE.Vector3; deep: THREE.Vector3; height: number; lean: number; spread: number;
    phase: number; index: number; biteLocal: THREE.Vector3; contact: THREE.Vector3; strikeReach: number;
    tip: THREE.Vector3; aim: THREE.Vector3; king: boolean; lungeNow: number; fan: number; minBend: number; diameter: number; hinge: THREE.Vector3; flare: Standard[];
    file: string; roll: number; persona: Persona; depthPrev: number; tubeCuts: number;
  }
  const necks: Neck[] = [];
  const rotation = new THREE.Quaternion();
  /** Shared clock for the lava pulse (seconds). */
  const lavaTime = { value: 0 };
  /** Dark volcanic look: near-black scales, emissive driven by the base colour's own lava cracks. */
  interface JointBlend { map: THREE.Texture; tileH: number; height: number; vPhase: number }
  /** Per-neck variation so nine necks do not read as one stamp. moss: head-8's approved toxic-moss half keeps its green. */
  interface NeckLook { moss: boolean; lavaGain: number; lavaPhase: number; seed: number; vPhase: number; headGain: number; headSat: number; seam: number }
  /** blend: on a head, fade its stub into the tube's own skin over the last \`height\` above the joint
   * (cylindrical projection with the tube's UV layout), so the colour is identical across the joint. */
  function darkMaterial(source: Standard, key: string, look: NeckLook, blend?: JointBlend, tube = false): Standard {
    const material = source.clone();
    for (const t of [material.map, material.normalMap, material.roughnessMap]) if (t && t.anisotropy !== 16) { t.anisotropy = 16; t.needsUpdate = true; }
    material.metalness = .12; material.roughness = 1; material.envMapIntensity = .35;
    material.emissive.set(0x000000); material.emissiveMap = null; material.emissiveIntensity = 1;
    material.aoMap = null;
    worldPosition(material, `xl-dark-${key}-${look.moss}-${tube}`, `
      float depth = max(0.0, -vShaftWorld.y);
      outgoingLight *= exp(-depth * (0.46 + depth * 0.32));
    `);
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      shader.uniforms.lavaTime = lavaTime;
      Object.assign(shader.uniforms, { lavaGain: { value: look.lavaGain }, lavaPhase: { value: look.lavaPhase }, tubeSeed: { value: look.seed }, tubePhase: { value: look.vPhase }, seamPattern: { value: look.seam }, albedoGain: { value: blend ? look.headGain : 1 }, satGain: { value: blend ? look.headSat : 1 } });
      if (blend) {
        Object.assign(shader.uniforms, { neckMap: { value: blend.map }, neckTile: { value: blend.tileH }, neckBlend: { value: blend.height }, neckPhase: { value: blend.vPhase } });
        // Radial (tube-like) normal in view space, so the stub shades like the tube right at the joint.
        shader.vertexShader = "varying vec3 vRadialView; varying vec3 vLocalN;\n" + shader.vertexShader.replace("#include <project_vertex>",
          "vRadialView = normalize(normalMatrix * normalize(vec3(position.x, 0.0, position.z) + vec3(1e-5))); vLocalN = normal;\n#include <project_vertex>");
      }
      shader.fragmentShader = (blend ? "#define JOINT_BLEND\nuniform sampler2D neckMap; uniform float neckTile; uniform float neckBlend; uniform float neckPhase;\n" : "")
        + (look.moss ? "#define KEEP_MOSS\n" : "") + "uniform float lavaGain; uniform float lavaPhase;\n"
        + (blend ? "varying vec3 vRadialView; varying vec3 vLocalN;\n" : "")
        + (tube ? "#define TUBE_VAR\n" : "")
        + "uniform float tubeSeed; uniform float tubePhase; uniform float seamPattern; uniform float albedoGain; uniform float satGain; float lavaVar = 1.0;\n"
        + "float xlHash(float n) { return fract(sin(n * 12.9898 + tubeSeed * 78.233) * 43758.5453); }\n"
        + "float xlH3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n"
        + "float xlN3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);\n"
        + "  return mix(mix(mix(xlH3(i), xlH3(i + vec3(1,0,0)), f.x), mix(xlH3(i + vec3(0,1,0)), xlH3(i + vec3(1,1,0)), f.x), f.y),\n"
        + "             mix(mix(xlH3(i + vec3(0,0,1)), xlH3(i + vec3(1,0,1)), f.x), mix(xlH3(i + vec3(0,1,1)), xlH3(i + vec3(1,1,1)), f.x), f.y), f.z); }\n"
        + "float xlFbm(vec3 p) { return .5 * xlN3(p) + .3 * xlN3(p * 2.03) + .2 * xlN3(p * 4.11); }\n"
        + "uniform float lavaTime; float lavaMask; float lavaCore;\n" + shader.fragmentShader
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        #ifdef JOINT_BLEND
          normal = normalize(mix(normal, normalize(vRadialView) * (gl_FrontFacing ? 1.0 : -1.0), .85 * (1.0 - smoothstep(0.0, neckBlend, vRigRest.y))));
        #endif`)
        .replace("#include <map_fragment>", `#include <map_fragment>
        #ifdef JOINT_BLEND
        {
          float wj = (1.0 - smoothstep(0.0, neckBlend, vRigRest.y)) * smoothstep(.25, .6, length(normalize(cross(dFdx(vRigRest), dFdy(vRigRest))).xz)) * smoothstep(.1, .55, length(normalize(vLocalN).xz));
          if (wj > 0.0) {
            // Tube layout (Blender export): u = (atan2(-z, x) + PI) / 2PI, V grows downward from the joint.
            float u = (atan(-vRigRest.z, vRigRest.x) + 3.14159265) / 6.2831853;
            vec2 tuv = vec2(u, -vRigRest.y / neckTile + neckPhase);
            vec2 g0 = vec2(dFdx(u), dFdy(u)), g1 = vec2(dFdx(fract(u + .5)), dFdy(fract(u + .5)));
            vec2 gu = dot(g0, g0) < dot(g1, g1) ? g0 : g1;
            vec4 neck = textureGrad(neckMap, tuv, vec2(gu.x, dFdx(tuv.y)), vec2(gu.y, dFdy(tuv.y)));
            diffuseColor.rgb = mix(diffuseColor.rgb, neck.rgb, wj);
          }
        }
        #endif
        { float l0 = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = mix(vec3(l0), diffuseColor.rgb, satGain); }
        float veinShift = 0.0, tint = 1.0;
        #ifdef TUBE_VAR
        {
          // Per-segment random V offset (cross-faded over the first 18 % of each tile, so it still tiles seamlessly),
          // plus slow noise on tint, lava strength and vein width. Off on the top tile so the joint stays matched.
          float vv = vMapUv.y - tubePhase, seg = floor(vv), f = vv - seg;
          float o1 = seg >= 1.0 ? xlHash(seg) : 0.0, o0 = seg >= 2.0 ? xlHash(seg - 1.0) : 0.0;
          vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv);
          vec4 a = textureGrad(map, vMapUv + vec2(0.0, o1), gx, gy), b = textureGrad(map, vMapUv + vec2(0.0, o0), gx, gy);
          diffuseColor.rgb = mix(b.rgb, a.rgb, smoothstep(0.0, .18, f));
          float fade = smoothstep(1.0, 2.0, vv);
          float n1 = .5 + .3 * sin(vv * .9 + tubeSeed * 6.1) + .2 * sin(vv * 2.3 + tubeSeed * 2.7);
          float n2 = .5 + .3 * sin(vv * 1.3 + tubeSeed * 3.3 + 1.1) + .2 * sin(vv * 3.1 + tubeSeed);
          float n3 = .5 + .35 * sin(vv * .7 + tubeSeed * 4.9 + 2.0) + .15 * sin(vv * 2.9 + tubeSeed * 1.9);
          tint = mix(1.0, mix(.5, 1.4, n1), fade);
          veinShift = (n2 - .5) * .26 * fade;
          lavaVar = mix(1.0, mix(.22, 1.75, n3), fade);
          // Per-head identity (round 8): each neck's own lava is concentrated along one seam pattern —
          // 1 dorsal keel line, 2 spiral, 3 paired flank seams, 4 broken rings, 5 belly line.
          float ang = vMapUv.x * 6.2831853 - 3.14159265, sm = 1.0;
          if (seamPattern > .5 && seamPattern < 1.5) sm = exp(-pow((abs(ang) - 3.14159) / .45, 2.0));
          else if (seamPattern < 2.5 && seamPattern > 1.5) sm = smoothstep(.55, 1.0, sin(vv * 2.1 + ang));
          else if (seamPattern < 3.5 && seamPattern > 2.5) sm = exp(-pow((abs(ang) - 1.5708) / .4, 2.0));
          else if (seamPattern < 4.5 && seamPattern > 3.5) sm = smoothstep(.6, 1.0, sin(vv * 3.14159)) * (.6 + .4 * sin(ang * 3.0 + vv));
          else if (seamPattern > 4.5) sm = exp(-pow(ang / .5, 2.0));
          if (seamPattern > .5) lavaVar *= mix(1.0, mix(.18, 2.1, sm), fade);
        }
        #endif
        {
          vec3 s = sqrt(max(diffuseColor.rgb, 0.0)); // ~sRGB for thresholds
          float hot = smoothstep(.16 + veinShift, .36 + veinShift, s.r - max(s.g * .8, s.b * 1.1)) * smoothstep(.5, .72, s.r);
          lavaMask = hot;
          lavaCore = smoothstep(.2, .4, s.r - s.b) * smoothstep(.45, .7, s.g) * smoothstep(.86, .98, s.r);
          // Scales toward obsidian black; lava (and head-8's approved toxic moss) keep their own colour.
          float keep = hot;
          #ifdef KEEP_MOSS
          {
            // Head-8 toxic moss on the creature's left half (+angle side), with an fbm-noised organic edge.
            #ifdef JOINT_BLEND
              float ma = atan(-vRigRest.z, vRigRest.x), mv = -vRigRest.y / neckTile + neckPhase;
            #else
              float ma = vMapUv.x * 6.2831853 - 3.14159265, mv = vMapUv.y;
            #endif
            vec3 P = vec3(cos(ma) * 2.6, sin(ma) * 2.6, mv * 1.6);
            float f = xlFbm(P) + .5 * xlFbm(P * 2.3 + 7.1);
            float m = smoothstep(-.06, .06, sin(ma) + (f / 1.5 - .5) * 2.4);
            float gsrc = smoothstep(.04, .14, s.g - s.b) * smoothstep(-.1, .02, s.g - s.r);
            float lm = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
            vec3 mossC = mix(vec3(.5, .95, .14) * lm * 2.1, diffuseColor.rgb, gsrc);
            vec3 darkC = mix(diffuseColor.rgb, vec3(lm * .55, lm * .5, lm * .5), gsrc);
            diffuseColor.rgb = mix(darkC, mossC, m * (1.0 - hot));
            keep = max(keep, m * (1.0 - hot));
          }
          #endif
          float lum = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
          diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, mix(.12, 1.0, keep)) * mix(.36 * tint * albedoGain, .75, keep); // scales black, not brown
        }`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor * 1.15, .64, 1.0);`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance *= .015 + 2.4 * lavaMask; // strike tell / flinch flare lights the cracks and eyes, not the scales
        {
          // Lava light card: warm glow from deep in the shaft on downward-facing skin near the pit (no real light).
          vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          float nearPit = 1.0 - smoothstep(${(RADIUS * .9 * WORLD_SCALE).toFixed(3)}, ${(RADIUS * 1.25 * WORLD_SCALE).toFixed(3)}, length(vShaftWorld.xz - pitCenter));
          float low = 1.0 - smoothstep(-.5, ${(2.6 * WORLD_SCALE).toFixed(3)}, vShaftWorld.y);
          totalEmissiveRadiance += vec3(.55, .13, .02) * nearPit * low * max(0.0, -nW.y) * diffuseColor.rgb * 2.6;
        }
        {
          float pulse = lavaVar * lavaGain * (.78 + .22 * sin(lavaTime * 1.7 + lavaPhase + vShaftWorld.y * 1.3) * sin(lavaTime * .63 + lavaPhase * .7 + vShaftWorld.x * .7));
          // Slow, large-scale breakup so the cracks are not one even stamp along every neck.
          vec3 q = vShaftWorld * .55;
          float breakup = .5 + .25 * sin(q.x * 1.7 + q.y * 2.3 + lavaTime * .21 + lavaPhase) + .25 * sin(q.z * 2.1 - q.y * 1.3 + 1.7 + lavaPhase * 1.3);
          pulse *= mix(.35, 1.35, smoothstep(.15, .85, breakup));
          totalEmissiveRadiance += vec3(1.0, .26, .04) * lavaMask * .16 * pulse + vec3(1.0, .5, .14) * lavaCore * 1.5 * pulse;
        }`);
    };
    usePackedMetalness(material);
    return material;
  }
  async function buildPitDecal(): Promise<void> {
    // Owner pick 28/11: lava-pit-b v1 try1 (Codex xm7) over the real shaft at the 1.6× pit size; its dark core
    // hides the neck roots below the lip while the cut floor and shaft keep the depth.
    const map = await texture(ASSET + "lava-pit.png");
    map.anisotropy = 16;
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(RADIUS * 3.1, RADIUS * 3.1),
      new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .95 }));
    // Lava cracks glow from the art's own orange: threshold the painted orange/red, cores brighter, slow pulse.
    decalMaterial = decal.material as Standard;
    const decalMat = decalMaterial;
    decalMat.onBeforeCompile = shader => {
      shader.uniforms.lavaTime = lavaTime;
      shader.fragmentShader = "uniform float lavaTime; float pitLava; float pitCore;\n" + shader.fragmentShader
        .replace("#include <map_fragment>", `#include <map_fragment>
          {
            vec3 c = sqrt(max(diffuseColor.rgb, 0.0));
            pitLava = smoothstep(.12, .32, c.r - max(c.g * .85, c.b * 1.2)) * smoothstep(.4, .65, c.r);
            pitCore = pitLava * smoothstep(.45, .7, c.g) * smoothstep(.85, .97, c.r);
            // The cut-out's light matte fringe: tighten the alpha and darken the soft edge.
            float ea = diffuseColor.a;
            float white = smoothstep(.68, .86, min(c.r, min(c.g, c.b)));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .15, .15), white); // matte halo → rock grey
            // Round 8: erode the cut-out edge and feather it dark, so the pit sinks into the floor instead of a sticker rim.
            diffuseColor.rgb *= mix(.4, 1.0, smoothstep(.5, .95, ea));
          }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          {
            vec2 q = vMapUv - .5;
            float pulse = .72 + .28 * sin(lavaTime * .8 + atan(q.y, q.x) * 3.0) * sin(lavaTime * .33 + length(q) * 11.0);
            totalEmissiveRadiance += (vec3(1.0, .3, .05) * pitLava * .9 + vec3(1.0, .55, .18) * pitCore * 1.8) * pulse;
          }`);
    };
    decalMat.customProgramCacheKey = () => "xl-lava-pit-b";
    decal.name = "lava-pit-b-v1-try1-decal"; decal.rotation.x = -Math.PI / 2; decal.position.y = .018; decal.renderOrder = 2;
    group.add(decal);
  }
  /** Owner 27/11 "Đầu to, cổ thon": heads 1.6× the rig scale. */
  const HEAD_BIG = 1.6;
  /** King height factor: tallest, crown ≥ 40 px inside the 55° frame (crownPx). */
  const KING_H = .78;
  /** Model units above the joint over which a head's stub fades into its tube's skin. */
  const JOINT_BLEND = .2, SLEEVE = .06;
  const DARK = ASSET;
  /** Measured in Blender 28/11 (farthest jaw-height vertex, eyes forward, side renders): every split head has its snout on local +X. */
  const SNOUT_SIGN = 1;
  /** Closed mouths: the Tripo heads have no modelled jaw cavity. */
  const JAW_SIGN = -1, JAW_RANGE = 0;
  /** head-7 (design C, Tripo 28/11) split and baked like the others. Set back to "head-1" to use the placeholder. */
  const HEAD_7 = "head-7";
  /** Scale albedo trim per head: head-7's face/crest texture is paler bone than the others. */
  // Sampled 28/11 from the Tripo base colour (non-lava texels): head-7 luminance .161 vs head-1 .163 (gain 1.01),
  // median saturation .569 vs .458 (×.80). Its bone face reads paler in play, so the gain keeps a small extra trim.
  const HEAD_GAIN: Record<string, number> = { "head-7": .82 };
  const HEAD_SAT: Record<string, number> = { "head-7": .8 };
  /** Round 8 per-head neck identity: lava seam pattern (bands on 4 and 6 are sculpted plates; head-8 keeps its moss). */
  const SEAM: Record<string, number> = { "head-1": 1, "head-2": 2, "head-3": 3, "head-5": 5, "head-7": 4, "head-9": 2, "head-4": 0, "head-6": 3, "head-8": 0 };
  /** Ring slot → head file. Slot 0 is the king (head-5, centre back); 1 and 2 are the strikers. */
  const SLOT_HEADS = ["head-5", "head-1", "head-2", "head-3", "head-4", "head-6", "head-8", "head-9", HEAD_7];
  // Snapshotting a large bitmap for resize also blocks the caller. Transfer it to a worker first.
  const resizeWorker = typeof Worker === "function" && typeof ImageBitmap === "function" ? (() => {
    const url = URL.createObjectURL(new Blob([`
      onmessage = async ({ data: { id, image, w, h } }) => {
        try {
          const bitmap = await createImageBitmap(image, { resizeWidth: w, resizeHeight: h, resizeQuality: "high" });
          postMessage({ id, bitmap }, [bitmap]);
        } catch (error) { postMessage({ id, error: String(error) }); }
        finally { image.close(); }
      };
    `], { type: "text/javascript" }));
    const worker = new Worker(url); URL.revokeObjectURL(url); return worker;
  })() : null;
  let resizeId = 0;
  const resizing = new Map<number, { resolve: (image: ImageBitmap) => void; reject: (error: Error) => void }>();
  if (resizeWorker) {
    resizeWorker.onmessage = ({ data }) => {
      const job = resizing.get(data.id); resizing.delete(data.id);
      if (data.error) job?.reject(new Error(data.error)); else job?.resolve(data.bitmap);
    };
    resizeWorker.onerror = (event) => {
      resizing.forEach((job) => job.reject(new Error(event.message))); resizing.clear();
    };
  }
  function resizeMap(image: ImageBitmap | HTMLImageElement, w: number, h: number): Promise<ImageBitmap> {
    if (!resizeWorker || !(image instanceof ImageBitmap)) return createImageBitmap(image, { resizeWidth: w, resizeHeight: h, resizeQuality: "high" });
    return new Promise((resolve, reject) => {
      const id = ++resizeId; resizing.set(id, { resolve, reject });
      resizeWorker.postMessage({ id, image, w, h }, [image]);
    });
  }
  async function fitModelMaps(scene: THREE.Object3D, url: string): Promise<void> {
    if (typeof createImageBitmap !== "function") return;
    const surfaces = new Set<Standard>();
    scene.traverse((o) => {
      const material = (o as THREE.Mesh).material;
      for (const m of Array.isArray(material) ? material : material ? [material] : []) {
        surfaces.add(m as Standard);
      }
    });
    const collect = () => new Set([...surfaces].flatMap(m =>
      [m.map, m.normalMap, m.roughnessMap].filter((v): v is THREE.Texture => !!v)));
    const images = new Map<ImageBitmap | HTMLImageElement, THREE.Texture[]>();
    for (const t of collect()) {
      const img = t.image as ImageBitmap | HTMLImageElement;
      if (!img || Math.max(img.width, img.height) <= 2048) continue;
      const shared = images.get(img) ?? []; shared.push(t); images.set(img, shared);
    }
    for (const [img, shared] of images) {
      const { w, h } = fitSize(img.width, img.height);
      const bitmap = await resizeMap(img, w, h);
      for (const t of shared) { t.image = bitmap; t.needsUpdate = true; }
      if (typeof (img as ImageBitmap).close === "function") (img as ImageBitmap).close();
    }
    await prepareModelMaps(scene, url, "xiangliu");
    const maps = collect();
    // Configure the final sampler before uploading, so darkMaterial does not invalidate it later.
    for (const t of maps) if (t.anisotropy !== 16) { t.anisotropy = 16; t.needsUpdate = true; }
    void preloadTextures(maps);
  }
  async function buildNecks(): Promise<void> {
    const loader = new GLTFLoader();
    const files = [...new Set(SLOT_HEADS)];
    const loaded = new Map<string, { head: THREE.Object3D; tube: THREE.Mesh }>();
    const loadFile = async (file: string) => {
      const [h, t] = await Promise.all([loader.loadAsync(`${DARK}${file}.head.glb`), loader.loadAsync(`${DARK}${file}.neck.glb`)]);
      await fitModelMaps(h.scene, `${DARK}${file}.head.glb`);
      await fitModelMaps(t.scene, `${DARK}${file}.neck.glb`);
      let tube: THREE.Mesh | undefined; t.scene.traverse(o => { if (!tube && o instanceof THREE.Mesh) tube = o; });
      tube!.updateWorldMatrix(true, false);
      loaded.set(file, { head: h.scene, tube: tube! });
    };
    // Four bounded jobs overlap network, GLB decode and worker resize; each yields before the next model.
    await loadPool(files, 4, async file => {
      await loadFile(file);
      if (renderer) await nextFrame();
    });
    // Bases: the king tallest in the middle-back; eight necks around the lip, back ones taller.
    // Coordinator 28/11: bases spread evenly round the whole lip (more negative space), heights varied more;
    // the king stays tallest, centre-back, low enough that its crown clears the 55° frame.
    const ring = [
      { a: Math.PI, r: .05, h: KING_H, lean: .1 },
      { a: -.3, r: .62, h: .55, lean: .12, fan: 1.2 }, { a: .4, r: .62, h: .78, lean: .1, fan: 1.2 },
      // Slot 3 (head-3, antlers; owner 28/11 "nên được đưa ra phía trước"): on the front-left rim, leaning toward the
      // hero, low enough that the left-back heads (5, 7, raised) show above it; nothing overlaps it at the 55° camera.
      { a: -.95, r: .7, h: .66, lean: .3, fan: 1.3 }, { a: 1.2, r: .66, h: .62, lean: .14, fan: 2.0 },
      { a: -1.8, r: .66, h: .92, lean: .14, fan: 1.9 }, { a: 1.85, r: .66, h: .92, lean: .16, fan: 1.9 },
      { a: -2.4, r: .66, h: .6, lean: .12, fan: 2.3 }, { a: 2.3, r: .66, h: .56, lean: .14, fan: 2.3 },
    ];
    if (renderer) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    for (let i = 0; i < 9; i++) {
      const buildStart = performance.now();
      const king = i === 0, spot = ring[i]!, file = SLOT_HEADS[i]!, source = loaded.get(file)!;
      const head = clone(source.head);
      const scale = SCALE * NECK_LENGTH * (king ? 1.5 : 1 + .04 * Math.sin(i * 2.7));
      const cut = king ? 1 : 1.13; // neck length unit (kept from the approved layout)
      const striker = STRIKERS.includes(i), spitter = !king && !striker;
      // Seamless tube: whole tiles of the baked stub skin stacked end to end at true scale (V continues).
      // Round 8 (owner "Làm lại cổ"): the segment is the Blender-sculpted neck (head-N.neck.glb): the baked tube
      // as basis plus a "sculpt" shape key (flattened section, dorsal keel, flat belly scutes, armored bands on 4/6).
      const piece = source.tube.geometry.clone().applyMatrix4(source.tube.matrixWorld);
      piece.deleteAttribute("normal");
      piece.computeBoundingBox();
      // Per-neck variation: scale size ±10 % (tile height), pattern phase (V offset), lava gain and pulse phase.
      const vScale = 1 + .1 * Math.sin(i * 2.17 + .4), vPhase = (i * .618) % 1;
      const look: NeckLook = { moss: file === "head-8", lavaGain: .7 + .55 * ((i * .37 + .21) % 1), lavaPhase: i * 1.93, seed: (i * .7548 + .13) % 1, vPhase, headGain: HEAD_GAIN[file] ?? 1, headSat: HEAD_SAT[file] ?? 1, seam: SEAM[file] ?? 0 };
      piece.translate(0, -piece.boundingBox!.min.y, 0).scale(1, vScale, 1);
      const pieceH = piece.boundingBox!.max.y - piece.boundingBox!.min.y; // translate/scale already refreshed the box
      // Game: the hero stands ~13.5 m from the pit (15 m in pit space), so biters keep a long reserve in the shaft;
      // spitters keep a short one for their lunge.
      const total = (king ? 3 : striker ? STRIKER_CUTS : spitter ? 3.2 : 2) * cut;
      const n = Math.ceil(total / pieceH);
      // Built top-down from the joint so the top tile's edge always meets the head at the same texel row.
      // c = -1 is a short sleeve above the joint that dives inside the head's stub (hidden), so the stub's
      // jagged scale edge overlaps real tube skin instead of ending on a flat cut line.
      // Scales grow toward the pit (coordinator 28/11): tile c is up to 1.4× taller; the top tile stays 1× for the joint.
      const tiles: { c: number; top: number; h: number }[] = [{ c: -1, top: total + pieceH, h: pieceH }];
      for (let c = 0, top = total; top > -pieceH && c < 4 * n; c++) { const h = pieceH * (1 + .4 * THREE.MathUtils.smoothstep(c, 0, 5)); tiles.push({ c, top, h }); top -= h; }
      void n;
      const geometry = mergeVertices(mergeGeometries(tiles.map(({ c, top, h }) => {
        const g = piece.clone().scale(1, h / pieceH, 1).translate(0, top - h, 0), uv = g.getAttribute("uv") as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) + c + vPhase); // glTF V is flipped: continue downward
        if (c < 0) { const p = g.getAttribute("position") as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) p.setY(k, Math.min(p.getY(k), total + SLEEVE)); }
        return g;
      }))!, 1e-5);
      const position = geometry.getAttribute("position") as THREE.BufferAttribute;
      const rest = new Float32Array(position.array.length);
      const visibleFrom = striker || spitter ? total - 2 * cut : king ? 2 * cut : 0; // strikers keep a reserve inside the pit
      const k = scale * HEAD_BIG;
      let radius = 0;
      const sculpt = geometry.morphAttributes.position?.[0] as THREE.BufferAttribute | undefined;
      for (let v = 0; v < position.count; v++) {
        const y = position.getY(v);
        // Below the joint ≥ the stub: exactly the stub's section at the head, thickening smoothly to +40 % at the pit.
        const u = THREE.MathUtils.clamp((y - visibleFrom) / (total - visibleFrom), 0, 1);
        const taper = (1 + .4 * (1 - THREE.MathUtils.smoothstep(u, 0, .9))) * (1 - .3 * THREE.MathUtils.smoothstep(y, total, total + SLEEVE));
        // The sculpted form fades in below the collar so the joint ring still equals the head stub.
        const w = 1 - THREE.MathUtils.smoothstep(y, total - .24, total - .02);
        const x = position.getX(v) + (sculpt ? sculpt.getX(v) * w : 0), z = position.getZ(v) + (sculpt ? sculpt.getZ(v) * w : 0);
        rest[v * 3] = x * k * taper; rest[v * 3 + 1] = Math.max(0, y) * k; rest[v * 3 + 2] = z * k * taper;
        if (y > total - .01 && y <= total) radius = Math.max(radius, Math.hypot(position.getX(v), position.getZ(v)));
      }
      geometry.morphAttributes = {};
      // Normals from the sculpted rest shape (keel and scute steps shade as form).
      (position.array as Float32Array).set(rest); position.needsUpdate = true; geometry.computeVertexNormals();
      // Head and tube share the dark material settings; each keeps its own maps.
      head.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        o.material = darkMaterial(o.material as Standard, `head-${king}`, look,
          { map: (source.tube.material as Standard).map!, tileH: pieceH, height: JOINT_BLEND, vPhase }); o.frustumCulled = false;
      });
      const tubeMaterial = darkMaterial(source.tube.material as Standard, "tube", look, undefined, true);
      const gl = renderer?.stage.renderer.getContext();
      const gpu = gl && gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) >= 512 ? createGpuNeck(tubeMaterial, SAMPLES) : null;
      position.setUsage(gpu ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage);
      const mesh = new THREE.Mesh(geometry, tubeMaterial); mesh.frustumCulled = false;
      mesh.name = `${file}-slot${i}-tube`;
      head.name = `${file}-slot${i}-head`;
      head.matrixAutoUpdate = false;
      // Bite point: the snout tip measured from the mesh (farthest +X vertex).
      const tipLocal = new THREE.Vector3(-Infinity, 0, 0);
      head.updateMatrixWorld(true);
      head.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const a = o.geometry.getAttribute("position") as THREE.BufferAttribute, p = new THREE.Vector3();
        for (let j = 0; j < a.count; j++) { p.fromBufferAttribute(a, j).applyMatrix4(o.matrix); if (p.x > tipLocal.x) tipLocal.copy(p); }
      });
      const jaw = new THREE.Group(); jaw.name = "mouth-anchor"; head.add(jaw);
      const flare: Standard[] = [];
      head.traverse(o => { if (o instanceof THREE.Mesh && !Array.isArray(o.material)) flare.push(o.material as Standard); });
      flare.push(tubeMaterial); // round 3 (29/11 judges: "no light on the neck"): the charge heat lights the neck's lava seams too
      // Lip base on the pit edge, angle 0 = toward the hero (+Z).
      const dir = new THREE.Vector3(Math.sin(spot.a), 0, Math.cos(spot.a));
      const lip = dir.clone().multiplyScalar(spot.r * RADIUS * .9).setY(.2);
      const deep = dir.clone().multiplyScalar(spot.r * RADIUS * .75).setY(-1.6);
      const tubeLength = total * k, visibleLength = (total - visibleFrom) * k;
      necks.push({ head, jaw, jawRest: jaw.quaternion.clone(), cut, scale, tube: mesh, gpu, rest, restN: Float32Array.from((geometry.getAttribute("normal") as THREE.BufferAttribute).array), tubeLength, visibleLength, slide: 0,
        lip, deep, height: spot.h, lean: spot.lean, spread: spot.a, phase: i * 2.39996, index: i,
        biteLocal: tipLocal, contact: new THREE.Vector3(), strikeReach: 0, tip: new THREE.Vector3(), aim: new THREE.Vector3(), king, lungeNow: 0, fan: (spot as { fan?: number }).fan ?? 1, minBend: 0, diameter: 2 * radius * k * 1.05, hinge: new THREE.Vector3(0, 0, 1), flare, file, roll: 0, persona: PERSONAS[i]!, depthPrev: 0, tubeCuts: total });
      group.add(head, mesh);
      // Keep the nine geometry builds out of one long main-thread frame.
      if (renderer) {
        const costly = performance.now() - buildStart > 40;
        await nextFrame();
        if (costly) { await nextFrame(); await nextFrame(); }
      }
    }
  }

  interface AtlasSpec { file: string; cols: number; rows: number; frames: number; fps: number }
  interface Smoke { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; spec: AtlasSpec; phase: number; ring: boolean; angle: number }
  type ImpactKind = "dust" | "crack" | "ring" | "spark";
  interface Dust { mesh: Smoke["mesh"]; neckIndex: number; upright: boolean; crack?: boolean; kind: ImpactKind; rot: number; frames: number }
  interface Ember { mesh: Smoke["mesh"]; angle: number; phase: number }
  const embers: Ember[] = [];
  const smoke: Smoke[] = [];
  const dust: Dust[] = [];
  const smokeVertex = `varying vec2 vUv; varying vec3 vWorld;
    void main() { vUv = uv; vec4 world = modelMatrix * vec4(position, 1.0); vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world; }`;
  const smokeFragment = `uniform sampler2D atlas; uniform vec2 grid; uniform float frame;
    uniform float frames; uniform float alpha; uniform vec3 tint; uniform float ring; uniform float round;
    varying vec2 vUv; varying vec3 vWorld;
    vec4 cell(float index) {
      vec2 c = vec2(mod(index, grid.x), grid.y - 1.0 - floor(index/grid.x));
      vec2 inset = mix(vec2(0.005), vec2(0.995), vUv);
      return texture2D(atlas, (c + inset) / grid);
    }
    void main() {
      vec4 ink = mix(cell(floor(frame)), cell(mod(floor(frame)+1.0, frames)), fract(frame));
      float edge = smoothstep(0.0, 0.10, min(min(vUv.x,vUv.y),min(1.0-vUv.x,1.0-vUv.y)));
      float hole = mix(1.0, smoothstep(${(RADIUS * .93).toFixed(3)}, ${(RADIUS * 1.03).toFixed(3)}, length(vWorld.xz)), ring);
      float disc = mix(1.0, 1.0 - smoothstep(0.3, 0.5, length(vUv - 0.5)), round); // 29/11: no square cell edge on a cut burst
      gl_FragColor = vec4(ink.rgb * tint, ink.a * alpha * edge * hole * disc);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  async function buildSmoke(): Promise<void> {
    const specs: AtlasSpec[] = [
      // Owner 28/11: slow dark volcanic smoke columns curling up from the rim (library soft smoke loops, tinted ash).
      { file: "beast/beast-death-ink-smoke", cols: 8, rows: 4, frames: 31, fps: 0 },
      { file: "meta/meditation-heart-demon-smoke-loop", cols: 8, rows: 8, frames: 48, fps: 7 },
      { file: "boss/boss-death-ink-smoke-ring", cols: 8, rows: 4, frames: 31, fps: 6 },
    ];
    const maps = await Promise.all(specs.map(spec => texture(VFX + spec.file + ".atlas.png")));
    for (let i = 0; i < 10; i++) {
      const ring = false, specIndex = ring ? 2 : i % 2, spec = specs[specIndex]!;
      const material = new THREE.ShaderMaterial({
        vertexShader: smokeVertex, fragmentShader: smokeFragment, transparent: true,
        depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        uniforms: { atlas: { value: maps[specIndex]! }, grid: { value: new THREE.Vector2(spec.cols, spec.rows) },
          frames: { value: spec.frames }, frame: { value: 0 }, alpha: { value: 0 },
          tint: { value: new THREE.Color(ring ? "#2a1d1a" : "#4a3a34") }, ring: { value: ring ? 1 : 0 } },
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      mesh.name = ring ? "ink-smoke-mouth-ring" : `rising-${spec.file}`;
      if (ring) { mesh.rotation.x = -Math.PI / 2; mesh.position.y = .025 + (i - 10) * .015; mesh.scale.setScalar(RADIUS * 2.9); }
      group.add(mesh);
      smoke.push({ mesh, spec, phase: i * .618, ring, angle: i * Math.PI * 2 / 10 });
    }
    // Strike impact (coordinator 28/11): layered library art, all tinted dark ember and additive —
    // rock-ring ground dust, three ember spark sprays, a cracked-ground decal that lingers, and a short shockwave ring.
    const [dustMap, sparkMap, crackMap, ringMap, emberMap] = await Promise.all([
      texture(VFX + "earth/earth-ground-impact.atlas.png"), texture(VFX + "fire/fire-spark-spray.atlas.png"),
      texture(VFX + "thunder/thunder-scorch-crack-top.atlas.png"), texture(VFX + "fire/fire-ring-burst.atlas.png"),
      texture(VFX + "cutin-mat/cutin-ember-drift.atlas.png"),
    ]);
    const layer = (map: THREE.Texture, cols: number, rows: number, frames: number, tint: string) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: smokeVertex, fragmentShader: smokeFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, uniforms: { atlas: { value: map }, grid: { value: new THREE.Vector2(cols, rows) },
        frames: { value: frames }, frame: { value: 0 }, alpha: { value: 0 }, tint: { value: new THREE.Color(tint) }, ring: { value: 0 } } }));
    for (const neckIndex of STRIKERS) {
      const add = (kind: ImpactKind, mesh: Smoke["mesh"], frames: number, rot = 0, upright = false) => {
        mesh.name = `strike-${kind}-${neckIndex}`; mesh.visible = false;
        if (!upright) mesh.rotation.x = -Math.PI / 2;
        group.add(mesh); dust.push({ mesh, neckIndex, upright, kind, rot, frames, crack: kind === "crack" });
      };
      add("crack", layer(crackMap, 8, 4, 31, "#c8501c"), 31);
      add("dust", layer(dustMap, 8, 4, 32, "#e06a24"), 32);
      add("ring", layer(ringMap, 8, 4, 32, "#ff7a2e"), 32);
      for (const rot of [-.5, 1.4, 3.3]) add("spark", layer(sparkMap, 4, 6, 24, "#ffb060"), 24, rot, true);
    }
    // Owner 28/11: ember sparks floating up out of the pit (library fire-embers-rising loop), subdued.
    for (let i = 0; i < 14; i++) {
      const mesh = layer(emberMap, 8, 8, 48, "#ff8a3a"); (mesh.material.uniforms.tint!.value as THREE.Color).setRGB(2.6, 1.15, .4);
      mesh.name = `pit-embers-${i}`;
      group.add(mesh); embers.push({ mesh, angle: i * Math.PI * 2 / 14 + .3, phase: i * .37 });
    }
  }

  const GROUND_CLEAR = .6;
  /** Strike pose: collar height; the snout dip is per style (STYLES.dip), tuned so probe().mouthY ≈ 1.3 m at contact (round 10). */
  const STRIKE_COLLAR_Y = .55;
  const smooth = (t: number) => { const x = THREE.MathUtils.clamp(t, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
  /** Round 9 (owner: "8 cái cứ lắc lư lắc lư nhìn y hệt nhau"): every head has its own rest silhouette, idle
   * behaviour and strike style. Offsets are in units of the neck's height H (forward = toward the hero). */
  type PoseKind = "king" | "upright" | "hook" | "side" | "rear" | "J" | "droop" | "noble";
  type IdleKind = "regal" | "breathe" | "dart" | "weave" | "tilt" | "hiss" | "watch";
  type StrikeStyle = "snap" | "rise" | "hook";
  interface Persona { pose: PoseKind; idle: IdleKind; lenK: number; seed: number; side: number; strike?: StrikeStyle }
  const PERSONAS: Persona[] = [
    { pose: "king", idle: "regal", lenK: 1, seed: .11, side: 1 },
    { pose: "hook", idle: "dart", lenK: .9, seed: .37, side: -1, strike: "snap" },
    { pose: "rear", idle: "hiss", lenK: 1.1, seed: .73, side: 1 },
    { pose: "noble", idle: "tilt", lenK: .9, seed: .19, side: -1, strike: "snap" }, // head-3: personality in the tilt; a forward strike (no sideways hook)
    { pose: "upright", idle: "breathe", lenK: 1.12, seed: .58, side: 1, strike: "rise" },
    { pose: "J", idle: "weave", lenK: 1.05, seed: .91, side: -1 },
    { pose: "droop", idle: "watch", lenK: .86, seed: .44, side: 1 },
    { pose: "rear", idle: "breathe", lenK: .95, seed: .27, side: -1 },
    { pose: "hook", idle: "weave", lenK: .9, seed: .66, side: 1 },
  ];
  const STRIKERS = [1, 4, 3]; // round 10: snap (front-left) and rise (right side) strike from opposite sides
  const STRIKER_CUTS = 9.5;
  /** Owner 28/11: every head can spit; the order opens on the three sphere-core orbs (shadow, ash, ember), then the rest. */
  const SPITTERS = [3, 8, 7, 6, 0, 5, 2, 4, 1];
  /** A spit lunges this share of the way a bite does. */
  const SPIT_LUNGE = .2; // 29/11: was .45 — the jaw let the orb go ~3 m from the hero, too short a flight to read
  const IDLE_GAIN = 3.6, IDLE_ANGLE_GAIN = 2.3; // round 10 "Cường điệu thêm": idle reads at play distance
  /** Rest silhouettes: p2 (mid) and p3 (collar) offsets [forward, up, side] and a pitch bias (rad, + = snout up). */
  const POSES: Record<PoseKind, { p2: [number, number, number]; p3: [number, number, number]; pitch: number }> = {
    king: { p2: [-.05, 0, 0], p3: [0, 0, 0], pitch: .05 },
    upright: { p2: [-.22, .15, 0], p3: [.08, .22, 0], pitch: .08 },      // tall upright S
    hook: { p2: [-.12, -.12, 0], p3: [.42, -.3, 0], pitch: -.12 },       // low coiled hook leaning forward
    side: { p2: [0, .14, .14], p3: [.04, .2, .26], pitch: 0 },         // leaning out to one side
    rear: { p2: [-.32, .08, 0], p3: [-.3, .12, 0], pitch: .22 },          // arched back, rearing cobra
    J: { p2: [-.18, .32, 0], p3: [.36, -.12, 0], pitch: -.2 },            // deep J: up high, then hooks down
    droop: { p2: [.1, -.3, 0], p3: [.5, -.48, 0], pitch: -.28 },          // drooping, predatory, near the ground
    noble: { p2: [-.1, .12, 0], p3: [.22, .1, 0], pitch: .08 },           // compact rise leaning toward the hero (head-3)
  };
  /** Hash in [0, 1). */
  const h01 = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  /** Smooth 1D value noise in [-1, 1] (eased between hashed knots). */
  function vnoise(t: number, seed: number): number {
    const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
    return (h01(i + seed * 97) * (1 - u) + h01(i + 1 + seed * 97) * u) * 2 - 1;
  }
  /** Piecewise-constant random target in [-1, 1] that changes every `period` s (jittered) with an eased `ease` s snap. */
  function snapTarget(t: number, period: number, ease: number, seed: number): number {
    const k = Math.floor(t / period), local = t - k * period;
    const start = .15 * period * h01(k + seed * 31);  // when inside the slot the change happens
    const prev = h01(k - 1 + seed * 53) * 2 - 1, next = h01(k + seed * 53) * 2 - 1;
    const x = THREE.MathUtils.clamp((local - start) / ease, 0, 1);
    return prev + (next - prev) * x * x * (3 - 2 * x);
  }
  /** Occasional event envelope (0..1): in each `period` slot fires with probability `p`, rises/holds/falls over `dur`. */
  function eventEnv(t: number, period: number, dur: number, p: number, seed: number): number {
    const k = Math.floor(t / period); if (h01(k + seed * 17) > p) return 0;
    const at = (period - dur) * h01(k + seed * 41), x = (t - k * period - at) / dur;
    if (x <= 0 || x >= 1) return 0;
    return Math.sin(Math.PI * x) ** 2;
  }
  interface Idle { fwd: number; up: number; side: number; yaw: number; pitch: number; roll: number }
  const idleNow: Idle = { fwd: 0, up: 0, side: 0, yaw: 0, pitch: 0, roll: 0 };
  /** Per-head idle behaviour (units of H for offsets, radians for angles). No shared sine, no shared phase. */
  function idleMotion(neck: Neck, t: number, out: Idle): Idle {
    const P = neck.persona, s = P.seed * 10;
    out.fwd = out.up = out.side = out.yaw = out.pitch = out.roll = 0;
    // Everyone breathes a little, on its own slow period (2.3–5.3 s) plus noise.
    const breathP = 2.3 + 3 * P.seed;
    out.up += .025 * Math.sin(t * 2 * Math.PI / breathP + s) + .012 * vnoise(t * .6, s);
    switch (P.idle) {
      case "regal": // the king: slow, heavy, calm
        out.up += .04 * Math.sin(t * 2 * Math.PI / 5.1 + s); out.yaw = .06 * vnoise(t * .25, s); out.pitch = .03 * vnoise(t * .2, s + 3);
        break;
      case "breathe": // slow heavy breathing: the chest swells up and back, the head barely moves
        out.up += .07 * Math.sin(t * 2 * Math.PI / 3.7 + s) ** 3; out.fwd = -.04 * Math.sin(t * 2 * Math.PI / 3.7 + s);
        out.pitch = .05 * Math.sin(t * 2 * Math.PI / 3.7 + s + .6); out.yaw = .05 * vnoise(t * .3, s);
        break;
      case "dart": // twitchy look-around: quick eased snaps between gaze targets, small jitter
        out.yaw = .3 * snapTarget(t, 1.3 + .4 * P.seed, .16, s); out.pitch = .14 * snapTarget(t + .37, 1.9, .12, s + 5);
        out.fwd = .04 * snapTarget(t + .8, 2.1, .2, s + 9); out.side = .03 * vnoise(t * 2.2, s);
        break;
      case "weave": // low weave side to side: a slow figure-eight
        { const w = t * 2 * Math.PI / (3.1 + 1.6 * P.seed) + s;
          out.side = .13 * Math.sin(w); out.fwd = .05 * Math.sin(2 * w); out.yaw = -.25 * Math.cos(w); out.roll = .1 * Math.sin(w); }
        break;
      case "tilt": // head tilt and a tongue-flick pause: a cocked hold, then a tiny triple flick of the snout
        { const tilt = snapTarget(t, 3.3, .35, s), flick = eventEnv(t, 2.9, .45, .7, s + 2);
          out.roll = .32 * tilt; out.yaw = .12 * tilt; out.pitch = .08 * flick * Math.sin(t * 40); out.fwd = .05 * flick; }
        break;
      case "hiss": // hiss: rear back with a wide head, hold, then settle (repeats on its own clock)
        { const h = eventEnv(t, 4.3, 1.4, .85, s + 1);
          // ≈ 0.8 m rear-back at the 3.6 idle gain
          out.fwd = -.055 * h; out.up = out.up + .035 * h; out.pitch = .14 * h; out.yaw = .05 * vnoise(t * .5, s); }
        break;
      case "watch": // stares at the hero almost still, then snaps to a new angle and holds
        out.yaw = .3 * snapTarget(t, 4.7, .16, s); out.pitch = .08 * snapTarget(t + 2, 4.7, .16, s + 7);
        out.up += .008 * vnoise(t * 3, s);
        break;
    }
    // Judges (round 9): the idle read as near-static at play distance — scale every behaviour up so it reads at 55°.
    out.fwd *= IDLE_GAIN; out.up *= IDLE_GAIN; out.side *= IDLE_GAIN; out.yaw *= IDLE_ANGLE_GAIN; out.pitch *= IDLE_ANGLE_GAIN; out.roll *= IDLE_ANGLE_GAIN;
    // Occasional events: a glance at a neighbour, a short recoil.
    const glance = eventEnv(t, 6.1 + 2 * P.seed, 1.1, .5, s + 11);
    out.yaw += glance * (P.side > 0 ? .55 : -.55);
    const recoil = eventEnv(t, 7.3 + 3 * P.seed, .5, .35, s + 13);
    out.fwd -= .3 * recoil; out.up += .14 * recoil;
    return out;
  }
  /** Strike timing per style: anticipation (pull back), lunge, hold, recovery with follow-through. */
  const STYLES: Record<StrikeStyle, { windup: number; lunge: number; hold: number; recover: number; rise: number; hookSide: number; dip: number }> = {
    // v4 (owner 29/11 "đẩy boss ra xa"): the lunge crosses ~22 m now, so each whip lasts a little longer (snap .11 → .17 s,
    // rise .26 → .32 s, hook .22 → .28 s) and the recovery reels the long neck back in .15 s more.
    snap: { windup: .34, lunge: .17, hold: .1, recover: .7, rise: -.45, hookSide: 0, dip: 22 },  // coils back low, then whips out
    rise: { windup: 1.25, lunge: .32, hold: .16, recover: .85, rise: .95, hookSide: 0, dip: 35 },  // rears to ~1.5× rest height, holds .3 s, lunges
    hook: { windup: .45, lunge: .28, hold: .1, recover: .7, rise: .1, hookSide: 1, dip: 26 },   // sideways hook bite
  };
  let strikeStyle: StrikeStyle = "snap", strikerIndex = 1, strikeCount = 0;
  const styleOf = () => STYLES[strikeStyle];
  const contactAt = () => styleOf().windup + styleOf().lunge;
  const strikeDuration = () => { const st = styleOf(); return st.windup + st.lunge + st.hold + st.recover; };
  function pickStriker(): void { strikerIndex = STRIKERS[strikeCount++ % STRIKERS.length]!; strikeStyle = PERSONAS[strikerIndex]!.strike ?? "snap"; }
  let spitCount = 0, calling = false;
  // A spit never hooks: the sideways hook swing reads as a flailing neck once the orb leaves from the side.
  function pickSpitter(): void { strikerIndex = SPITTERS[spitCount++ % SPITTERS.length]!; const st = PERSONAS[strikerIndex]!.strike; strikeStyle = st === "rise" ? "rise" : "snap"; }
  let strikeRise = 0, strikeHook = 0, strikeArc = 0, flinchYaw = 0;
  const WINDUP = .4, LUNGE = .22, JAW_OPEN = 0;
  // Rear 400 ms → lunge 220 ms → hold 100 ms → recover 500 ms (ease-out, overshoot, settle).
  const CONTACT = WINDUP + LUNGE, RECOVER_AT = CONTACT + .1, RECOVERY = .5;
  const STRIKE_DURATION = RECOVER_AT + RECOVERY, DUST_DURATION = .72;
  let time = 0, strikeStart = -Infinity;
  /** Owner 28/11 ("k cần thêm cảnh báo … boss cũng tích chiêu"): the 2 s wind-up is the warning. Charge runs from the
   * attack call to the contact (bite) or the orb's release (spit); chargeQ is its 0–1 progress, chargeKind its move. */
  let chargeStart = -Infinity, chargeEnd = -Infinity, chargeQ = 0, chargeKind: "bite" | "spit" | null = null, hitstopT = 0;
  function strikeAmount(seconds: number): number {
    const st = styleOf();
    if (seconds < 0 || seconds >= strikeDuration()) return 0;
    if (seconds < st.windup) return 0;
    // Snap: an accelerating whip (ease-in-heavy); others ease in and out.
    if (seconds < st.windup + st.lunge) { const x = (seconds - st.windup) / st.lunge; return strikeStyle === "snap" ? 1 - (1 - x) ** 3 * (1 - x * .5) : smooth(x); }
    const recAt = st.windup + st.lunge + st.hold;
    if (seconds < recAt) return 1;
    const x = THREE.MathUtils.clamp((seconds - recAt) / st.recover, 0, 1);
    // Eased return that swings ~12 % past rest (follow-through) before settling.
    return 1 - smooth(x) - .12 * Math.sin(Math.PI * x) * x;
  }
  function windupAmount(seconds: number): number {
    const st = styleOf();
    if (seconds < 0 || seconds >= st.windup + st.lunge) return 0;
    return seconds < st.windup ? smooth(seconds / st.windup) ** 2 : 1 - smooth((seconds - st.windup) / st.lunge);
  }
  const UP = new THREE.Vector3(0, 1, 0), MAX_PITCH = THREE.MathUtils.degToRad(25), KING_PITCH = THREE.MathUtils.degToRad(22), SAMPLES = 48;
  const pts = [0, 1, 2, 3, 4].map(() => new THREE.Vector3());
  // Neck path = straight shaft segment (deep → lip, vertical) + one cubic Bézier (lip → collar).
  // A Bézier can't kink: its tangents at both ends are fixed (up at the lip, crown axis at the collar).
  const curve = retainCurveScratch(new THREE.CurvePath<THREE.Vector3>());
  const shaftLine = new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3());
  const neckBez = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
  /** Second segment (coordinator 28/11): the lip→collar cubic is split at t = .5 (identical curve at idle); on the
   * strike the two halves bow to opposite sides so the neck is a true S from above and from the side. */
  const neckBez2 = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
  const cA = new THREE.Vector3(), cB = new THREE.Vector3(), cC = new THREE.Vector3(), cD = new THREE.Vector3(), sOff = new THREE.Vector3();
  curve.add(shaftLine); curve.add(neckBez); curve.add(neckBez2);
  let bendRelax = 0;
  const SAMPLES_DUMMY = 0; void SAMPLES_DUMMY;
  const samplesP = Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3());
  const samplesD = Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3());
  const samplesZ = Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3());
  const samplesT = Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3());
  const frontLip = new THREE.Vector3(), look = new THREE.Vector3(), radial = new THREE.Vector3(), toHeroFlat = new THREE.Vector3(), sideVec = new THREE.Vector3(), tmp = new THREE.Vector3(), tangentV = new THREE.Vector3();
  const basis = new THREE.Matrix4(), headMatrix = new THREE.Matrix4(), xAxis = new THREE.Vector3(), zAxis = new THREE.Vector3();
  /** Bend the straight tube along the curve with parallel-transported frames (dorsal +X faces back, then up). */
  function deformTube(neck: Neck): void {
    for (let k = 0; k <= SAMPLES; k++) curve.getPointAt(k / SAMPLES, samplesP[k]!);
    curve.getTangentAt(0, tangentV);
    // Tube +X (pearl belly side of the Tripo neck) faces the hero and camera; jade back-scales behind.
    samplesD[0]!.copy(toHeroFlat).addScaledVector(tangentV, -toHeroFlat.dot(tangentV)).normalize();
    for (let k = 0; k <= SAMPLES; k++) {
      curve.getTangentAt(k / SAMPLES, tangentV);
      if (k > 0) {
        const prev = samplesD[k - 1]!;
        samplesD[k]!.copy(prev).addScaledVector(tangentV, -prev.dot(tangentV)).normalize();
      }
      samplesZ[k]!.crossVectors(samplesD[k]!, tangentV).normalize(); samplesT[k]!.copy(tangentV);
    }
    // Spread the residual twist along the neck so the top ring's +X (belly) matches the head's snout.
    const endT = samplesT[SAMPLES]!, endD = samplesD[SAMPLES]!;
    tmp.copy(neck.aim).addScaledVector(endT, -neck.aim.dot(endT)).normalize();
    const twist = Math.atan2(tmp2.crossVectors(endD, tmp).dot(endT), endD.dot(tmp));
    for (let k = 1; k <= SAMPLES; k++) {
      rotation.setFromAxisAngle(samplesT[k]!, twist * k / SAMPLES);
      samplesD[k]!.applyQuaternion(rotation); samplesZ[k]!.crossVectors(samplesD[k]!, samplesT[k]!).normalize();
    }
    if (neck.gpu) { neck.gpu.update(samplesP, samplesD, samplesZ, samplesT, curve.getLength(), neck.slide); return; }
    const position = neck.tube.geometry.getAttribute("position") as THREE.BufferAttribute;
    const out = position.array as Float32Array, rest = neck.rest, curveLen = curve.getLength(), restN = neck.restN;
    const normalAttr = neck.tube.geometry.getAttribute("normal") as THREE.BufferAttribute, outN = normalAttr.array as Float32Array;
    for (let v = 0; v < position.count; v++) {
      const x = rest[v * 3]!, y = rest[v * 3 + 1]!, z = rest[v * 3 + 2]!;
      const f = THREE.MathUtils.clamp((y - neck.slide) / curveLen, 0, 1) * SAMPLES, k = Math.min(SAMPLES - 1, Math.floor(f)), t = f - k;
      const excess = Math.max(0, y - neck.slide - curveLen), TE = samplesT[SAMPLES]!;
      const P0 = samplesP[k]!, P1 = samplesP[k + 1]!, D0 = samplesD[k]!, D1 = samplesD[k + 1]!, Z0 = samplesZ[k]!, Z1 = samplesZ[k + 1]!;
      out[v * 3] = TE.x * excess + P0.x + (P1.x - P0.x) * t + (D0.x + (D1.x - D0.x) * t) * x + (Z0.x + (Z1.x - Z0.x) * t) * z;
      out[v * 3 + 1] = TE.y * excess + P0.y + (P1.y - P0.y) * t + (D0.y + (D1.y - D0.y) * t) * x + (Z0.y + (Z1.y - Z0.y) * t) * z;
      out[v * 3 + 2] = TE.z * excess + P0.z + (P1.z - P0.z) * t + (D0.z + (D1.z - D0.z) * t) * x + (Z0.z + (Z1.z - Z0.z) * t) * z;
      // Rotate the authored normal with the same frame (was left in rest space → wrong, grey shading).
      const nx = restN[v * 3]!, ny = restN[v * 3 + 1]!, nz = restN[v * 3 + 2]!;
      const T = samplesT[k]!;
      outN[v * 3] = D0.x * nx + T.x * ny + Z0.x * nz; outN[v * 3 + 1] = D0.y * nx + T.y * ny + Z0.y * nz; outN[v * 3 + 2] = D0.z * nx + T.z * ny + Z0.z * nz;
    }
    position.needsUpdate = true; normalAttr.needsUpdate = true;
  }
  /** Head base sits on the curve end; head +Y (snout, measured) along the aim, +X (skull top) up. */
  function placeHead(neck: Neck): void {
    // The head's joint ring (its local origin) sits exactly on the tube's top ring, coaxial and untwisted.
    const end = tmp.copy(samplesP[SAMPLES]!), aim = neck.aim;
    zAxis.copy(UP).addScaledVector(aim, -UP.dot(aim)).normalize();   // level "up" for the skull
    if (neck.roll) zAxis.applyAxisAngle(aim, neck.roll);               // strike: cocked head (matches the neck's end tangent)
    // Owner 27/11 "đầu boss … bị ngược": the old map sent head +Y (the crown) at the hero, so the crest
    // led. Both heads are upright portraits: face +X, crown +Y. Map +X→aim, +Y→up.
    tmp3.copy(aim).multiplyScalar(SNOUT_SIGN);
    xAxis.crossVectors(tmp3, zAxis);                                    // world for local +Z = X × Y
    basis.makeBasis(tmp3, zAxis, xAxis);
    headMatrix.makeTranslation(end.x, end.y, end.z).multiply(basis)
      .multiply(tmp4.makeScale(neck.scale * HEAD_BIG * 1, neck.scale * HEAD_BIG * 1, neck.scale * HEAD_BIG * 1));
    neck.head.matrix.copy(headMatrix); neck.head.matrixWorldNeedsUpdate = true; neck.head.updateMatrixWorld(true);
  }
  const tmp4 = new THREE.Matrix4(), tmp3 = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  /** Idle cobra hold + strike: rear back, lunge along the aim at head height, hold, recover. */
  /** Shape the five control points for a given lunge amount and hidden depth below the lip. */
  let bobNow = 0;
  function shapeNeck(neck: Neck, H: number, sway: number, rear: number, lunge: number, depth: number): void {
    // On the lunge the neck slides to the hero-side lip, so the reach comes from the pit, not stretch.
    const p1 = pts[1]!.copy(neck.lip).lerp(frontLip, lunge * .8);
    pts[0]!.copy(p1).setY(p1.y - depth); // straight below the lip: no fold-back
    const PZ = POSES[neck.persona.pose], sd = neck.persona.side, rise = strikeRise, hookS = strikeHook;
    const p2 = pts[2]!.copy(neck.lip).addScaledVector(UP, H * .55).addScaledVector(toHeroFlat, -H * .06 - rear * 1.1).addScaledVector(UP, rear * .5)
      .addScaledVector(toHeroFlat, H * PZ.p2[0]).addScaledVector(UP, H * PZ.p2[1]).addScaledVector(sideVec, H * PZ.p2[2] * sd)
      .addScaledVector(sideVec, H * idleNow.side * .5).addScaledVector(UP, H * rise * .35)
      .addScaledVector(sideVec, Math.tan(sway) * H * .5)
      // Share the outward fan with the head so the neck flows in one smooth arc (no plumbing elbow).
      .addScaledVector(radial.set(neck.lip.x, 0, neck.lip.z).normalize(), neck.king ? 0 : H * .2 * neck.fan);
    const p3 = pts[3]!.copy(neck.lip).addScaledVector(UP, H * .9 + rear * .6).addScaledVector(toHeroFlat, H * neck.lean * .7 * neck.fan - rear * 1.0)
      .addScaledVector(UP, bobNow)
      .addScaledVector(sideVec, Math.tan(sway) * H * .95)
      .addScaledVector(toHeroFlat, H * (PZ.p3[0] + idleNow.fwd)).addScaledVector(UP, H * (PZ.p3[1] + idleNow.up + rise * .55))
      .addScaledVector(sideVec, H * (PZ.p3[2] * sd + idleNow.side) + H * hookS * .9 * sd + H * strikeArc * .35 * sd)
      .addScaledVector(UP, H * strikeArc * .3).addScaledVector(radial.set(neck.lip.x, 0, neck.lip.z).normalize(), neck.king ? 0 : H * .3 * neck.fan);
    if (lunge !== 0) {
      // Lunge 60 % of the way to the hero, staying at head height (never down to the ground).
      // Target: 80 % of the lip-to-hero distance (reads ≥60 % from the 55° camera), at head height (≥ 2.5 m off the ground).
      const span = Math.hypot(hero.x - neck.lip.x, hero.z - neck.lip.z);
      const reach = tmp.copy(neck.lip).setY(0).addScaledVector(tmp3.subVectors(hero, neck.lip).setY(0).normalize(), Math.max(0, span - .5));
      reach.y = STRIKE_COLLAR_Y; // round 8: cobra strike at the hero's chest — the snout tip lands ≈ 0.9 m above the ground
      p3.lerp(reach, lunge);
      p2.lerp(tmp.lerpVectors(p1, p3, .45).addScaledVector(UP, H * .25), lunge * .8);
      // One continuous arc: along the ground direction lip → p2 → head must only move forward.
      const g = tmp3.subVectors(p3, p1).setY(0); const len = g.length();
      if (len > 1e-3) {
        g.divideScalar(len);
        const along = (v: THREE.Vector3) => (v.x - p1.x) * g.x + (v.z - p1.z) * g.z;
        const a2 = THREE.MathUtils.clamp(along(p2), len * .25, len * .6);
        const lift = p2.y;
        p2.copy(p1).addScaledVector(g, a2).setY(lift);
      }
    }
    // Face the camera-side of the hero: look target 60 % hero, 40 % camera.
    look.copy(hero).multiplyScalar(.6).addScaledVector(cameraHome, .4);
    levelAim(p3, look, neck.king ? KING_PITCH : MAX_PITCH, neck.aim);
    {
      // Persona: rest pitch bias and idle look offsets (yaw about up, pitch about the head's side axis), faded out on a lunge.
      const keep = 1 - smooth(Math.min(1, Math.max(0, lunge) * 1.5));
      neck.aim.applyAxisAngle(UP, idleNow.yaw * keep);
      neck.aim.applyAxisAngle(tmp3.crossVectors(neck.aim, UP).normalize(), (PZ.pitch + idleNow.pitch) * keep).normalize();
    }
    if (lunge > 0) {
      // Lunge: the head follows the neck line straight at the hero's head (pitch down up to 40°).
      const strikeAim = levelAim(p3, tmp3.copy(hero).setY(p3.y), THREE.MathUtils.degToRad(40), new THREE.Vector3());
      // Open jaws to the 55° camera: tip the head up at the peak (45° reads into the jaws from above).
      strikeAim.applyAxisAngle(tmp3.crossVectors(strikeAim, UP).normalize(), THREE.MathUtils.degToRad(-styleOf().dip)); // snout dips into the bite: the crown leans forward so the neck enters the head from behind and above
      neck.aim.lerp(strikeAim, smooth(Math.min(1, lunge * 1.25))).normalize(); // eases back on recover (no end curl)
    }
    // The neck's last span follows the head's crown axis, so the collar sits on the tube end (no fold).
    // Coaxial with the head stub: the last stretch (≈ one head length) is straight along the crown axis,
    // then the S-curve begins. p3 is lowered so the head height stays where it was.
    const crown = tmp3.copy(UP).addScaledVector(neck.aim, -UP.dot(neck.aim)).normalize();
    // Strike: the head cocks (rolls about the snout) away from the lip-side swing, so the neck enters it from the
    // other side and the whole neck reads as one S.
    const strikeSide = neck.index % 2 ? 1 : -1, strikeL = lunge > 0 ? smooth(Math.min(1, lunge * 1.2)) : 0;
    // Idle head tilt (roll about the snout); the crown — and so the neck's end tangent — tilts with it, staying coaxial.
    neck.roll = idleNow.roll * (1 - strikeL);
    if (neck.roll) crown.applyAxisAngle(neck.aim, neck.roll);
    // Smooth hook: the end point sits one generous step along the crown axis above p3, so the last
    // span is near-straight and coaxial without a tight elbow (no mid point crowding the curve).
    pts[4]!.copy(p3).addScaledVector(crown, H * .1);
    // Rising from / sinking into the pit: the whole spine moves down, the ground hides what is below the lip.
    if (sinkY > 0) for (const p of pts) p.y -= sinkY;
    const span = pts[4]!.distanceTo(pts[1]!);
    shaftLine.v1.copy(pts[0]!); shaftLine.v2.copy(pts[1]!);
    // One cubic lip → collar: c1 leaves the lip straight up, biased toward the S mid point; c2 enters along the crown.
    cA.copy(pts[1]!); cD.copy(pts[4]!);
    cB.copy(pts[1]!).addScaledVector(UP, span * (.35 + bendRelax * .2)).lerp(pts[2]!, .25 * (1 - bendRelax));
    cC.copy(pts[4]!).addScaledVector(crown, -span * (.4 + bendRelax * .25 + .14 * strikeL));
    // de Casteljau split at t = .5 → two cubics that trace exactly the same curve.
    neckBez.v0.copy(cA); neckBez.v1.lerpVectors(cA, cB, .5);
    neckBez2.v3.copy(cD); neckBez2.v2.lerpVectors(cC, cD, .5);
    const bc = tmp2.lerpVectors(cB, cC, .5);
    neckBez.v2.lerpVectors(neckBez.v1, bc, .5); neckBez2.v1.lerpVectors(bc, neckBez2.v2, .5);
    neckBez.v3.lerpVectors(neckBez.v2, neckBez2.v1, .5); neckBez2.v0.copy(neckBez.v3);
    if (strikeL > 0) {
      // Strike S: the lower half bows to one side and up, the upper half to the other side and down. The mid point's
      // handles move by opposite vectors (it stays their midpoint), so the tangent stays continuous and the collar coaxial.
      const d = (hookS > 0 ? neck.persona.side * 1.6 : strikeSide) * span * strikeL;
      neckBez.v1.addScaledVector(sideVec, d * .34).addScaledVector(UP, span * strikeL * .22);
      sOff.copy(sideVec).multiplyScalar(d * .2).addScaledVector(UP, span * strikeL * .1);
      neckBez.v2.add(sOff); neckBez2.v1.sub(sOff);
    }
    // Coordinator 28/11: the visible neck stays above the ground (hull ≥ 0.6 m; only the lip root is in the pit).
    for (const v of [neckBez.v1, neckBez.v2, neckBez.v3, neckBez2.v0, neckBez2.v1, neckBez2.v2, neckBez2.v3]) v.y = Math.max(v.y, GROUND_CLEAR - sinkY);
    if (strikeL > 0) {
      // Coordinator 28/11: the striking neck stays raised — it climbs steeply out of the pit (no fold at the rim), the
      // S mid points stay ≥ 1.2 m (more at the peak), then it curves down into the head.
      neckBez.v1.y = Math.max(neckBez.v1.y, cA.y + span * .55 * strikeL);
      const midY = 1.2 + 1.6 * strikeL;
      // Lift the mid point and both its handles by one shared delta, so the S stays tangent-continuous there.
      const lift = Math.max(0, midY - Math.min(neckBez.v2.y, neckBez.v3.y, neckBez2.v1.y));
      neckBez.v2.y += lift; neckBez.v3.y += lift; neckBez2.v1.y += lift;
      neckBez2.v0.copy(neckBez.v3); // keep the joint shared
    }
    curve.updateArcLengths();
    (curve as unknown as { cacheLengths: null }).cacheLengths = null;
  }
  const bendA = new THREE.Vector3(), bendB = new THREE.Vector3(), bendT0 = new THREE.Vector3(), bendT1 = new THREE.Vector3();
  /** Smallest radius of curvature along the current curve (visible part above the lip only). */
  function minBendRadius(): number {
    const n = 64, len = curve.getLength(); let best = Infinity;
    for (let k = 1; k < n; k++) {
      curve.getPointAt(k / n, bendA); if (bendA.y < 0) continue;
      curve.getTangentAt((k - 1) / n, bendT0); curve.getTangentAt((k + 1) / n, bendT1);
      const ang = bendT0.angleTo(bendT1); if (ang < 1e-4) continue;
      best = Math.min(best, (2 * len / n) / ang);
    }
    void bendB; return best;
  }
  function poseNeck(neck: Neck, seconds: number, rear: number, lunge: number, jawOpen: number): void {
    neck.lungeNow = lunge;
    let H = neck.visibleLength * .44 * neck.height * neck.persona.lenK;
    frontLip.set(0, .2, RADIUS * .85).addScaledVector(sideVec.crossVectors(UP, tmp.set(0, 0, 1)), neck.lip.x * .25);
    toHeroFlat.subVectors(hero, neck.lip).setY(0).normalize();
    sideVec.crossVectors(UP, toHeroFlat).normalize();
    // Round 9: no shared sine sway — each head's own idle behaviour (idleMotion) drives the collar and the gaze.
    idleMotion(neck, seconds, idleNow);
    idleNow.yaw += flinchYaw;
    const sway = 0; bobNow = 0;
    // The unseen part of the neck lives in the shaft: pick the depth so the curve length equals the
    // tube (no stretch). On a long lunge the neck pays out of the pit; past the reserve, cap at 1.15×.
    // Depth for the idle pose: the curve carries exactly the visible tube (stretch 1.0).
    // Warm start from last frame's depth: 7 halvings of a ±1.6 m bracket instead of 16 over the whole shaft.
    let lo = .2, hi = DEPTH * .9;
    if (neck.depthPrev > 0) { lo = Math.max(.2, neck.depthPrev - 1.6); hi = Math.min(DEPTH * .9, neck.depthPrev + 1.6); }
    for (let i = 0; i < (neck.depthPrev > 0 ? 7 : 16); i++) {
      const m = (lo + hi) / 2; shapeNeck(neck, H, sway, rear, 0, m);
      if (curve.getLength() < neck.visibleLength) lo = m; else hi = m;
    }
    const depth = Math.max(1.6, lo); // tube bottom always well inside the shaft (no visible end)
    neck.depthPrev = lo;
    shapeNeck(neck, H, sway, rear, lunge, depth);
    // Owner 28/11 ("vừa dài, dáng vừa xấu"): out of a strike, the neck above the lip never shows more than its own
    // visible length; a biter's long reserve stays inside the pit and only pays out on the lunge.
    if (lunge < .05 && curve.getLength() - depth > neck.visibleLength * 1.02) {
      let a = .4, b = 1;
      for (let i = 0; i < 8; i++) { const m = (a + b) / 2; shapeNeck(neck, H * m, sway, rear, lunge, depth); if (curve.getLength() - depth > neck.visibleLength) b = m; else a = m; }
      H *= a; shapeNeck(neck, H, sway, rear, lunge, depth);
    }
    // Lunge: the extra curve length is fed out of the pit from the hidden reserve (no stretch).
    // Past the reserve the lunge is shortened, never stretched.
    // A spit is a short lunge: a biter's long reserve is capped to a spitter's (no long neck flailing sideways).
    const reserve = Math.min(neck.tubeLength - neck.visibleLength, spit.on && neck.index === strikerIndex ? neck.cut * 1.2 * neck.tubeLength / neck.tubeCuts : Infinity);
    if (curve.getLength() - neck.visibleLength > reserve) {
      let a = 0, b = lunge;
      for (let i = 0; i < 14; i++) { const m = (a + b) / 2; shapeNeck(neck, H, sway, rear, m, depth); if (curve.getLength() - neck.visibleLength > reserve) b = m; else a = m; }
      shapeNeck(neck, H, sway, rear, a, depth);
    }
    // Minimum bend radius ≥ 1.5 × neck diameter: relax this neck's fan until the curve is gentle.
    neck.minBend = minBendRadius();
    bendRelax = 0;
    while (neck.minBend < 1.5 * neck.diameter && bendRelax < 1) {
      bendRelax += .25; shapeNeck(neck, H, sway, rear, lunge, depth); neck.minBend = minBendRadius();
    }
    bendRelax = 0;
    neck.slide = Math.max(0, neck.tubeLength - curve.getLength());
    deformTube(neck); placeHead(neck);
    neck.tip.copy(neck.jaw.localToWorld(tmp.copy(neck.biteLocal)));
    // Jaw: up to 43° open on the strike.
    // Open about the lateral hinge: up to 45°.
    neck.jaw.quaternion.copy(neck.jawRest).multiply(rotation.setFromAxisAngle(neck.hinge, JAW_SIGN * JAW_RANGE * jawOpen));
    neck.head.updateMatrixWorld(true);
  }
  function prepareStrike(neck: Neck): void { neck.contact.set(0, 0, 0); }
  const BAND_N = 24, bandPts = Array.from({ length: BAND_N }, () => new THREE.Vector3());
  let bandN = 0;
  /** s 0 at the striking head → 1 at the pit lip, along the sampled neck spine. */
  const bandAt = (s: number, out: THREE.Vector3): THREE.Vector3 => {
    if (bandN < 2) return out.copy(bandPts[0]!);
    const f = Math.min(1, Math.max(0, s)) * (bandN - 1), i = Math.min(bandN - 2, Math.floor(f));
    return out.lerpVectors(bandPts[i]!, bandPts[i + 1]!, f - i);
  };
  function pose(seconds: number): void {
    lavaTime.value = seconds; updateHaze(seconds);
    const strikeTime = seconds - strikeStart, attack = strikeAmount(strikeTime), coil = windupAmount(strikeTime);
    const impactAge = strikeTime - contactAt(); void attack; void coil;
    // Bite readability (round 10): a small FOV punch with a short shake, applied around the scene render only.
    liftNow = 0;
    punchNow = !spit.on && !calling && impactAge >= 0 && impactAge < .4 ? Math.sin(Math.PI * Math.min(1, impactAge / .4)) * (1 - impactAge / .4) : 0;
    shakeNow = !spit.on && !calling && impactAge >= 0 && impactAge < .5 ? 1.8 * (1 - impactAge / .5) ** 2 : 0; shakeAge = impactAge; // round 3: was .75 / .4 s; v7 1.0 → 1.8
    chargeQ = time >= chargeStart && time < chargeEnd ? (time - chargeStart) / Math.max(.05, chargeEnd - chargeStart) : 0;
    for (const neck of necks) {
      // One striker per strike (cycling the three strike personalities), so the lunge reads as a single neck.
      const local = strikeTime;
      const active = neck.index === strikerIndex && local >= 0 && local < strikeDuration();
      if (active && local < STEP * 1.5) prepareStrike(neck);
      const charging = chargeKind !== null && neck.index === strikerIndex && chargeQ > 0 && chargeQ < 1;
      const nAttack = active ? strikeAmount(local) * (spit.on ? SPIT_LUNGE : calling ? 0 : 1) : 0;
      // The striking head rears back slowly through the charge, then the style's own wind-up takes over.
      // Round 3 (judges: "the head should rear back"): a spitting head rears well back through the charge and pulls back
      // harder in its last half second, then recoils after the orb leaves.
      const chargeRear = !charging ? 0 : chargeKind === "spit" ? 1.1 * smooth(chargeQ) + .55 * smooth((chargeQ - .72) / .28) : .7 * smooth(chargeQ);
      const nRear = Math.max(active ? windupAmount(local) : 0, chargeRear);
      const recoil = active && spit.on ? 1.2 * Math.sin(Math.PI * THREE.MathUtils.clamp((local - contactAt()) / .45, 0, 1)) : 0;
      const jaw = 0;
      // Style flavours: the rise style lifts high during its slow anticipation; the hook swings the collar sideways.
      const st = styleOf(), wind = active ? windupAmount(local) : 0;
      strikeRise = active ? st.rise * (local < st.windup ? smooth(local / Math.max(.2, st.windup - .3)) : 1 - smooth((local - st.windup) / st.lunge)) : 0;
      // Recovery follows a curved arc (up and out to the side) instead of retracing the lunge line.
      { const recAt = st.windup + st.lunge + st.hold, x = THREE.MathUtils.clamp((local - recAt) / st.recover, 0, 1); strikeArc = active && local > recAt ? Math.sin(Math.PI * x) : 0; }
      strikeHook = active ? st.hookSide * Math.sin(Math.PI * THREE.MathUtils.clamp(local / (st.windup + st.lunge * .8), 0, 1)) : 0;
      void wind;
      // Tell: eyes/face flare warm in the 300 ms before the lunge.
      const tell = active ? Math.max(0, Math.sin(Math.PI * THREE.MathUtils.clamp((local + .05) / (styleOf().windup + .1), 0, 1))) : 0;
      // Charge: the mouth and the neck's lava seams burn hotter and hotter (emissive drives the lava mask).
      // Round 3: the charging or lunging head burns in its own element colour (judges: "the bite neck is a dark tube").
      const lunging = active && !spit.on && !calling && local > styleOf().windup - .12 && local < contactAt() + .35;
      // v7 (judges: "the bite strand reads as a dark tube"): the lunging neck's seams burn bright in its element (veins).
      const heat = Math.max(tell * .35, charging ? 2.4 * chargeQ ** .9 : 0, lunging ? 3.2 : 0, recoil > 0 ? 1.2 * recoil : 0);
      const ec = (charging || lunging || recoil > 0) ? SKILL_COLOUR[neck.file]?.[0] : undefined;
      if (ec) for (const m of neck.flare) m.emissive.setRGB(ec[0] * heat, ec[1] * heat, ec[2] * heat);
      else for (const m of neck.flare) m.emissive.setRGB(.9 * heat, .35 * heat, .05 * heat);
      // Others flinch back a little when a strike lands.
      // Neighbours flinch when a strike lands — the nearer the striker, the sooner and harder.
      const near = Math.abs(neck.index - strikerIndex) <= 2 ? 1 : .5;
      const react = active ? 0 : near * Math.max(0, Math.sin(Math.PI * THREE.MathUtils.clamp((strikeTime - contactAt() + .1 - neck.index * .04) / .55, 0, 1)));
      // Others flinch; the crowned head rears high and its eyes flare.
      const flinch = react * (neck.king ? .3 : .45); // neighbours recoil ~0.4 m (rear is in metres); the king barely
      flinchYaw = react * (neck.index < strikerIndex ? -.45 : .45); // and turn their heads away from the striker
      if (neck.king) for (const m of neck.flare) m.emissive.setRGB(.3 * react, .12 * react, .02 * react);
      // v7 (judges: "no growing light on the boss during the charge"): the charge's light spills onto the other heads'
      // seams in the striking head's element colour, growing with the charge.
      // v11 (judges on v10: "the charge reads as a colour tint over the whole hydra"): only the volley's casting heads glow.
      const casting = chargeKind === "spit" && volleyHeads.includes(neck.index);
      const spillC = casting && chargeQ > 0 && neck.index !== strikerIndex ? SKILL_COLOUR[necks[strikerIndex]!.file]?.[0] : undefined;
      if (spillC) { const sp = .8 * smooth((chargeQ - .3) / .6) ** 1.4; for (const m of neck.flare) m.emissive.setRGB(Math.max(m.emissive.r, spillC[0] * sp), Math.max(m.emissive.g, spillC[1] * sp), Math.max(m.emissive.b, spillC[2] * sp)); }
      // 649i hook: open-mouth head visible at the lunge peak ±150 ms.
      poseNeck(neck, seconds, Math.max(nRear + recoil, flinch, hitFlinch * (neck.king ? .3 : 1)), nAttack, jaw);
      // v6: the biting neck's visible spine (head → pit lip, world metres) for the skill's thick energy band.
      if (neck.index === strikerIndex && chargeKind === "bite" && !spit.on && !calling && impactAge > -.45 && impactAge < .5) {
        bandN = 0; bandPts[bandN++]!.copy(neck.tip);
        for (let k = 0; k < BAND_N - 1; k++) {
          curve.getPointAt(1 - k / (BAND_N - 2), tmp);
          if (tmp.y < .05 && k > 1) break;
          group.localToWorld(bandPts[bandN++]!.copy(tmp));
        }
      }
      strikeRise = strikeHook = strikeArc = flinchYaw = 0;
    }
    const soft = reduced(), particleSeconds = seconds * reducedVfx("xiangliu", soft).speed;
    for (const [index, layer] of smoke.entries()) {
      layer.mesh.visible = !soft || index % 2 === 0 && index < 2 * reducedParticleCount(smoke.length, soft);
      const u = layer.mesh.material.uniforms;
      if (layer.ring) {
        // A death ring is not a loop: reset only while this copy is invisible.
        const life = ((particleSeconds / 5 + layer.phase) % 1 + 1) % 1;
        u.frame!.value = 2 + life * 24;
        u.alpha!.value = .36 * smooth(life / .22) * smooth((1 - life) / .28);
      } else {
        // Slow dark column: rises from the rim over 9 s, drifts and curls, swells, fades in and out.
        const life = ((particleSeconds / 9 + layer.phase) % 1 + 1) % 1;
        const r = RADIUS * (.92 + life * .12), curl = Math.sin(life * 4 + layer.phase * 5) * .35;
        layer.mesh.position.set(Math.sin(layer.angle + curl * .1) * r, -.3 + life * 4.2, Math.cos(layer.angle + curl * .1) * r);
        layer.mesh.quaternion.copy(camQ);
        layer.mesh.rotateZ(curl * .5);
        layer.mesh.scale.setScalar(3.4 + life * 4.6);
        u.frame!.value = layer.spec.fps === 0 ? Math.min(layer.spec.frames - 1.01, 2 + life * 26) : (particleSeconds * layer.spec.fps + layer.phase * layer.spec.frames) % layer.spec.frames;
        u.alpha!.value = .6 * smooth(life / .2) * smooth((1 - life) / .45);
      }
    }
    for (const [index, e] of embers.entries()) {
      e.mesh.visible = !soft || index % 2 === 0 && index < 2 * reducedParticleCount(embers.length, soft);
      // Each mote band drifts upward out of the pit (band rotated to stream vertically), varied size, fading at the top.
      const u = e.mesh.material.uniforms, r = RADIUS * (.35 + .45 * ((e.phase * 7.3) % 1));
      const rise = ((particleSeconds / (5 + 3 * ((e.phase * 3.1) % 1)) + e.phase) % 1);
      e.mesh.position.set(Math.sin(e.angle) * r, .4 + rise * 6, Math.cos(e.angle) * r);
      e.mesh.quaternion.copy(camQ); e.mesh.rotateZ(Math.PI / 2 + .25 * Math.sin(e.phase * 9));
      e.mesh.scale.setScalar(3 + 3.5 * ((e.phase * 5.7) % 1));
      u.frame!.value = (particleSeconds * 18 + e.phase * 48) % 48;
      u.alpha!.value = .55 * smooth(rise / .15) * smooth((1 - rise) / .4);
    }
    const IMPACT: Record<ImpactKind, { dur: number; y: number; s0: number; s1: number; a: number }> = {
      // Round 3: under the skill kit's bite (claw, slash, shock band, eruption) these round-10 layers are support only:
      // dimmer, and tinted by the striking head's element in setBiteLook (their fixed orange summed into a cream disc).
      crack: { dur: 1.8, y: .03, s0: 7, s1: 7.5, a: .5 }, dust: { dur: .95, y: .06, s0: 4.5, s1: 10, a: .45 },
      ring: { dur: .38, y: .08, s0: 2.5, s1: 12, a: .4 }, spark: { dur: .55, y: .5, s0: 3.6, s1: 4.2, a: .6 },
    };
    const strikerNow = strikerIndex;
    for (const layer of dust) {
      const k = IMPACT[layer.kind], life = impactAge / k.dur, u = layer.mesh.material.uniforms;
      layer.mesh.visible = !spit.on && !calling && life >= 0 && life < 1 && layer.neckIndex === strikerNow;
      if (!layer.mesh.visible) continue;
      const n = necks[layer.neckIndex]!;
      if (impactAge < STEP * 1.5 || n.contact.lengthSq() === 0) n.contact.copy(n.tip);
      group.worldToLocal(layer.mesh.position.copy(n.contact)).setY(k.y / WORLD_SCALE); // tip is in world space, the layers live in the pit group // anchored where the bite landed: no sideways drift
      if (layer.upright) { layer.mesh.quaternion.copy(camQ); layer.mesh.rotateZ(layer.rot); }
      const grow = layer.kind === "ring" ? 1 - (1 - life) ** 3 : life;
      layer.mesh.scale.setScalar(k.s0 + (k.s1 - k.s0) * grow);
      u.frame!.value = Math.min(layer.frames - 1.01, (layer.kind === "crack" ? Math.min(1, life * 2.5) : life) * (layer.frames - 1));
      const fadeIn = smooth(life / (layer.kind === "crack" ? .04 : .06));
      u.alpha!.value = k.a * fadeIn * smooth((1 - life) / (layer.kind === "crack" ? .5 : .45));
    }
    updateSpit(strikeTime);
    updateSpitHit();
    updateRain();
    updateBite(impactAge);
  }
  const heatHaze = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, center: { value: new THREE.Vector2(.5, .5) }, radius: { value: new THREE.Vector2(.2, .15) }, time: { value: 0 }, strength: { value: .0013 },
      // v7 (judges: "add a brief expanding heat-distortion ring"): the skill hit's shock ring refracts the screen along it.
      wC: { value: new THREE.Vector2(.5, .5) }, wR: { value: new THREE.Vector2(.1, .1) }, wK: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 center; uniform vec2 radius; uniform float time; uniform float strength;
      uniform vec2 wC; uniform vec2 wR; uniform float wK; varying vec2 vUv;
      void main() {
        vec2 uv = vUv;
        if (wK > .001) {
          vec2 q = (vUv - wC) / wR; float rr = length(q), band = exp(-pow((rr - 1.0) / .13, 2.0)) - .45 * exp(-pow((rr - .86) / .1, 2.0));
          // v11 (judges on v10: "a flat grey UI circle that sits there opaque"): the strong radial pull smeared the cobbles into a
          // smooth grey band; a light ripple (a third of the pull) keeps the heat shimmer without drawing a ring.
          uv -= (q / max(rr, 1e-4)) * wR * band * wK * .022;
        }
        vec2 d = (uv - center) / radius; float r = dot(d, d);
        if (r > 1.0) { gl_FragColor = texture2D(tDiffuse, uv); return; }
        float m = (1.0 - r) * (1.0 - r) * smoothstep(-1.0, -.2, d.y);
        vec2 o = vec2(sin(uv.y * 140.0 - time * 3.1) + .5 * sin(uv.y * 310.0 - time * 5.3), cos(uv.x * 90.0 + uv.y * 60.0 - time * 2.4)) * strength * m;
        gl_FragColor = texture2D(tDiffuse, uv + o);
      }`,
  });
  const hazeA = new THREE.Vector3(), hazeB = new THREE.Vector3();
  function updateHaze(seconds: number): void {
    // Ellipse over the pit mouth, from the ground up to ~4 m, in screen uv.
    group.localToWorld(hazeA.set(0, 2.2, 0)).project(camera); group.localToWorld(hazeB.set(RADIUS * .9, 2.2, 0)).project(camera);
    heatHaze.uniforms.center!.value.set(hazeA.x * .5 + .5, hazeA.y * .5 + .5);
    const rx = Math.abs(hazeB.x - hazeA.x) * .5; heatHaze.uniforms.radius!.value.set(rx, rx * camera.aspect * .55);
    heatHaze.uniforms.time!.value = seconds;
  }

  // ── Độc Cầu: spit orbs (owner 28/11 "nhả thêm ra 1 quả cầu theo từng loại đầu") ──
  // Five phases from library flipbooks only (VFX_LIBRARY: <element>-orb-loop, -comet, -release, -impact), tinted per head:
  // charge (orb loop growing in the mouth), release (burst at the jaw), travel (comet sheath and trail + orb core accent,
  // pale ember motes, pale ground light), impact (element impact + pale ground ring), aftermath (pale ink smoke).
  type OrbKitId = "fire" | "poison" | "earth" | "dark" | "ash";
  interface Sheet { file: string; cols: number; rows: number; frames: number }
  interface OrbKit { comet: Sheet; pivot: readonly [number, number]; additive: boolean; core: Sheet; release: Sheet; impact: Sheet; impactAdditive: boolean }
  const ORB = "orb/";
  const sheet = (file: string, cols: number, rows: number, frames: number): Sheet => ({ file, cols, rows, frames });
  const comet = (f: string) => sheet(ORB + f, 4, 8, 32), loop = (f: string) => sheet(ORB + f, 8, 8, 48), burst = (f: string, n = 32) => sheet(ORB + f, 8, 4, n);
  const KITS: Record<OrbKitId, OrbKit> = {
    fire: { comet: comet("fire-comet"), pivot: [.7208, .6889], additive: true, core: loop("fire-orb-loop"), release: sheet("fire/fire-ring-burst", 8, 4, 32), impact: burst("fire-impact-v2"), impactAdditive: true },
    poison: { comet: comet("poison-comet-v2"), pivot: [.7462, .7262], additive: true, core: loop("poison-orb-loop"), release: burst("poison-release"), impact: burst("poison-impact"), impactAdditive: true },
    earth: { comet: comet("earth-comet-v2"), pivot: [.7691, .7575], additive: true, core: loop("earth-orb-loop"), release: burst("earth-release"), impact: burst("earth-impact"), impactAdditive: true },
    dark: { comet: comet("dark-comet-v2"), pivot: [.7641, .7668], additive: true, core: loop("dark-orb-loop"), release: burst("dark-release"), impact: burst("dark-impact"), impactAdditive: true },
    // The white comet's metadata pivot is the cell centre; its head sits at (0.72, 0.69) like the others.
    ash: { comet: comet("dark-comet-white"), pivot: [.72, .69], additive: false, core: loop("dark-orb-loop"), release: burst("dark-release"), impact: burst("dark-impact-white", 31), impactAdditive: false },
  };
  /** Head design → element (tint multiplies the art; above 1 heats an additive layer). */
  /** core: an owner-approved sphere still (Codex image_gen, ticket xm9c) drawn as the orb instead of the tinted kit loop. */
  const HEAD_ORB: Record<string, { kit: OrbKitId; tint: readonly [number, number, number]; size: number; smoke: string; core?: string }> = {
    "head-5": { kit: "fire", tint: [1.35, 1.05, .55], size: 1.35, smoke: "#3a2414" },   // crowned king: molten lava, gold-hot
    "head-1": { kit: "fire", tint: [1, 1, 1], size: 1, smoke: "#3a2418" },               // swept horn: fire
    "head-2": { kit: "fire", tint: [1.3, .55, .42], size: 1, smoke: "#3a1a16" },         // red fan crest: crimson blaze
    "head-3": { kit: "ash", tint: [.62, .42, 1.15], size: 1, smoke: "#24182e", core: "orb-shadow" }, // antlers: shadow (violet smoke)
    "head-4": { kit: "poison", tint: [1, 1, 1], size: 1, smoke: "#1e2a16" },             // cobra hood: venom
    "head-6": { kit: "earth", tint: [1, 1, 1], size: 1.1, smoke: "#2e2418" },            // spiked mane: magma rock
    "head-7": { kit: "ash", tint: [.8, .76, .72], size: 1.05, smoke: "#2a2826", core: "orb-ash" }, // armoured split jaw: ash and smoke
    "head-8": { kit: "poison", tint: [.75, 1.3, .55], size: 1, smoke: "#1a2a14" },       // toxic moss: spore venom
    "head-9": { kit: "dark", tint: [1.3, .62, .3], size: 1, smoke: "#2e1a14", core: "orb-ember" }, // plain blade crest: cinder
  };
  /** Lock-ring colour per element kit (the grey ring art is tinted by the telegraph view). */
  const RING_TINT: Record<OrbKitId, readonly [number, number, number]> = {
    fire: [1, .42, .14], poison: [.45, 1, .22], earth: [1, .58, .2], dark: [.75, .3, 1], ash: [.7, .66, .62],
  };
  const maps = new Map<string, THREE.Texture>();
  type FxMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  const fx = new THREE.Group(); fx.name = "xiangliu-spit-fx"; root.add(fx);
  const fxLayer = (name: string, flat = false): FxMesh => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: smokeVertex, fragmentShader: smokeFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, uniforms: { atlas: { value: null }, grid: { value: new THREE.Vector2(1, 1) }, frames: { value: 1 },
        frame: { value: 0 }, alpha: { value: 0 }, tint: { value: new THREE.Color() }, ring: { value: 0 } } }));
    mesh.name = "spit-" + name; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 3;
    if (flat) mesh.rotation.x = -Math.PI / 2;
    return mesh;
  };
  const cometPivot = new THREE.Group();
  const L = {
    charge: fxLayer("charge"), release: fxLayer("release"), comet: fxLayer("comet"), core: fxLayer("core"), mote: fxLayer("motes"),
    ground: fxLayer("ground-light", true), impact: fxLayer("impact"), ring: fxLayer("impact-ring", true), smoke: fxLayer("aftermath-smoke"),
  };
  cometPivot.add(L.comet);
  L.impact.material.uniforms.round = { value: 1 };
  fx.add(cometPivot, L.charge, L.release, L.core, L.mote, L.ground, L.impact, L.ring, L.smoke);
  // Sphere stills (xm9c): a disc mask keeps the dark rock and smoke of the ash orb readable (normal blend, not additive).
  const stillLayer = (name: string): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { map: { value: null }, alpha: { value: 0 }, gain: { value: 1 }, soft: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform sampler2D map; uniform float alpha; uniform float gain; uniform float soft; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(map, vUv).rgb;
          float r = length(vUv - .5), lum = max(c.r, max(c.g, c.b));
          // The sphere fills 0.39 of the side; its soft outer glow fades by 0.47.
          // v10 (judges: "a flat sticker disc with a hard ring"): in flight the disc edge melts into the element sheath.
          float disc = 1. - smoothstep(.36 - .2 * soft, .41, r), glow = (1. - smoothstep(.39 - .12 * soft, .47, r)) * smoothstep(.02, .35, lum);
          float a = max(disc, glow) * alpha;
          gl_FragColor = vec4(c * gain, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    mesh.name = "spit-" + name; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 4;
    fx.add(mesh);
    return mesh;
  };
  const stillCharge = stillLayer("core-still-charge"), stillCore = stillLayer("core-still");
  // v11: the charge orb's disc edge melts into its glow too (judges: "no flat sticker disc with a hard ring").
  stillCharge.material.uniforms.soft!.value = 1;
  /** v8 rain (owner 29/11 "đổi thành mưa rơi 4 5 viên"): orb layers for the other falling orbs (slot 0 is the main set). */
  const RAIN_SIZE = .58; // v11: was .44 (judges: "the orbs are barely seen")
  const rainOrbs = Array.from({ length: RAIN_SLOTS - 1 }, (_, k) => {
    const pivot = new THREE.Group(), comet = fxLayer("rain-comet-" + k), core = fxLayer("rain-core-" + k), still = stillLayer("rain-still-" + k);
    pivot.add(comet); fx.add(pivot, core); return { pivot, comet, core, still };
  });
  /** Spit charge swirl and the wide explosion layers (library art, tinted per head in startSpit). */
  const X = { gather: fxLayer("spit-gather"), motes: fxLayer("spit-charge-motes"), burst: fxLayer("spit-burst"), rays: fxLayer("spit-rays"),
    wave: fxLayer("spit-wave", true), wave2: fxLayer("spit-wave-2", true), scorch: fxLayer("spit-scorch", true) };
  fx.add(...Object.values(X));
  /** Camera-facing sphere still with a slow spin and a gentle pulse. */
  function placeStill(mesh: typeof stillCore, at: THREE.Vector3, scale: number, alpha: number, t: number): void {
    mesh.visible = alpha > .003;
    mesh.position.copy(at);
    mesh.quaternion.copy(camera.quaternion);
    mesh.rotateZ(t * .7);
    mesh.scale.setScalar(scale * (1 + .06 * Math.sin(t * 5.5)));
    mesh.material.uniforms.alpha!.value = Math.min(1, alpha);
    mesh.material.uniforms.gain!.value = 1.1 + .15 * Math.sin(t * 5.5);
  }
  let attackSerial = 0, biteStopped = -1;
  const soundKeys = new Set<string>();
  function attackSound(phase: "charge" | "launch" | "impact" | "bite-release" | "bite-impact", key: string, final = false): void {
    if (soundKeys.has(key)) return; soundKeys.add(key);
    if (soundKeys.size > 128) soundKeys.delete(soundKeys.values().next().value!);
    emitViewSound({ kind: "boss", phase, element: bossSoundElement(skillLook.element), final });
  }
  const spit = { serial: -1, on: false, kit: KITS.fire, look: HEAD_ORB["head-1"]!, launch: new THREE.Vector3(), target: new THREE.Vector3(), launched: false };
  /** Skill VFX power pass (owner 29/11 "sao kỹ năng của boss nhìn xấu vậy"): ./xiangliu-fx/skill-fx.ts. */
  let skill: XiangliuSkillFx | null = null;
  let emerge: XiangliuEmergeFx | null = null;
  /** Skill VFX colour per head (element, sparks): the derived lock-ring tints read pink on the ember and lava heads. */
  const EMBER = [1, .52, .2] as const;
  /** Round 2 (29/11 judges: "only fire and violet are distinct"): one clearly separate hue per head, plus how smoky it is. */
  const SKILL_COLOUR: Record<string, readonly [readonly [number, number, number], readonly [number, number, number], number]> = {
    "head-5": [[1, .5, .06], [1, .66, .2], .3],     // crowned king: molten lava (judges: red-orange, not gold on the gold formation)
    "head-1": [[1, .36, .06], EMBER, .35],           // swept horn: fire
    "head-2": [[1, .1, .05], [1, .3, .12], .45],     // red fan crest: crimson blaze
    "head-3": [[.38, .14, 1], [.62, .42, 1], .8],     // antlers: shadow, a bluer violet (round 3: the magenta read clashed with the lava)
    "head-4": [[.32, 1, .1], [.6, 1, .3], .5],       // cobra hood: venom
    "head-6": [[1, .5, .06], [1, .62, .22], .6],     // spiked mane: magma rock (debris-heavy)
    "head-7": [[1, .2, .1], EMBER, 1],              // armoured split jaw: smouldering ember under black ash smoke (round 3: was pale, bloomed white)
    "head-8": [[.1, 1, .62], [.5, 1, .82], .55],     // toxic moss: spore venom, teal (round 3: lime sat beside the venom green)
    "head-9": [[1, .24, .03], [1, .4, .1], .5],      // plain blade crest: deep cinder
  };
  /** Round 3 (judges: "every element leaves the same disc"): what each head's hit leaves behind. */
  const RESIDUE: Record<string, Residue> = { "head-3": "void", "head-4": "venom", "head-8": "venom", "head-7": "ash" };
  const skillLook: { colour: THREE.Color; spark: THREE.Color; smoke: THREE.Color; dark: number; residue: Residue; element: XiangliuElement } = { colour: new THREE.Color(1, .5, .2), spark: new THREE.Color(1, .52, .2), smoke: new THREE.Color("#3a2414"), dark: .35, residue: "fire", element: "fire" };
  const BITE_LOOK = { colour: new THREE.Color(1, .46, .16), spark: new THREE.Color(1, .55, .22), smoke: new THREE.Color("#3a2414") };
  const releaseDir = new THREE.Vector3();
  /** Round 2 (judges: "the bite has no element identity"): the bite burns in the striking head's element colour. */
  function setBiteLook(neck: Neck): void {
    const sc = SKILL_COLOUR[neck.file], look = HEAD_ORB[neck.file];
    if (!sc || !look) { skill?.setLook(BITE_LOOK); return; }
    skillLook.colour.setRGB(sc[0][0], sc[0][1], sc[0][2]); skillLook.spark.setRGB(sc[1][0], sc[1][1], sc[1][2]);
    skillLook.smoke.set(look.smoke); skillLook.dark = sc[2]; skillLook.residue = RESIDUE[neck.file] ?? "fire"; skillLook.element = HEAD_ELEMENT[neck.file] ?? "fire";
    skill?.setLook(skillLook);
    const [r, g, b] = sc[0];
    bind(B.gather, sheet("orb/fire-charge-gather-w2", 8, 8, 48), true, r * 1.3, g * 1.3, b * 1.3);
    bind(B.orb, sheet("orb/fire-orb-loop", 8, 8, 48), true, r * 1.5, g * 1.5, b * 1.5);
    bind(B.burst, sheet("orb/fire-big-burst-v2", 8, 4, 32), true, r * 1.5, g * 1.5, b * 1.5);
    bind(B.rays, sheet("orb/light-impact", 8, 4, 32), true, r * 1.4, g * 1.4, b * 1.4);
    biteBlast.setRGB(r, g, b);
    for (const l of dust) if (l.neckIndex === neck.index) {
      const c = l.kind === "spark" ? sc[1] : sc[0], k = l.kind === "spark" ? 1.2 : .8;
      (l.mesh.material.uniforms.tint!.value as THREE.Color).setRGB(c[0] * k, c[1] * k, c[2] * k);
    }
  }
  async function buildSpit(): Promise<void> {
    const files = new Set<string>();
    for (const k of Object.values(KITS)) for (const sh of [k.comet, k.core, k.release, k.impact]) files.add(sh.file);
    files.add("cutin-mat/cutin-ember-drift"); files.add("fire/fire-ring-burst"); files.add("beast/beast-death-ink-smoke");
    for (const f of ["orb/fire-charge-gather-w2", "orb/fire-big-burst-v2", "orb/light-impact", "thunder/thunder-scorch-crack-top", "orb/fire-orb-loop"]) files.add(f);
    const stills = new Set<string>();
    for (const look of Object.values(HEAD_ORB)) if (look.core) { files.add(ORB + look.core); stills.add(ORB + look.core); }
    await Promise.all([...files].map(async (f) => { maps.set(f, await texture(VFX + f + (stills.has(f) ? ".png" : ".atlas.png"))); }));
    bind(B.orb, sheet("orb/fire-orb-loop", 8, 8, 48), true, 1.5, .8, .35);
    bind(B.gather, sheet("orb/fire-charge-gather-w2", 8, 8, 48), true, 1.4, .75, .3);
    bind(B.embers, sheet("cutin-mat/cutin-ember-drift", 8, 8, 48), true, 2.2, 1, .35);
    bind(B.burst, sheet("orb/fire-big-burst-v2", 8, 4, 32), true, 1.6, 1, .6);
    bind(B.rays, sheet("orb/light-impact", 8, 4, 32), true, 1.4, .9, .55);
  }
  function bind(mesh: FxMesh, sh: Sheet, additive: boolean, r: number, g: number, b: number): void {
    const u = mesh.material.uniforms;
    u.atlas!.value = maps.get(sh.file) ?? null; (u.grid!.value as THREE.Vector2).set(sh.cols, sh.rows); u.frames!.value = sh.frames;
    (u.tint!.value as THREE.Color).setRGB(r, g, b);
    mesh.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
  }
  function startSpit(neck: Neck, x: number, z: number): void {
    const look = HEAD_ORB[neck.file] ?? HEAD_ORB["head-1"]!, kit = KITS[look.kit], [r, g, b] = look.tint;
    spit.kit = kit; spit.look = look; spit.launched = false; spit.target.set(x, 0, z);
    bind(L.charge, kit.core, true, r, g, b); bind(L.core, kit.core, true, r * 1.1, g * 1.1, b * 1.1);
    if (look.core) stillCharge.material.uniforms.map!.value = stillCore.material.uniforms.map!.value = maps.get(ORB + look.core) ?? null;
    const rt = RING_TINT[look.kit], top = Math.max(rt[0] * r, rt[1] * g, rt[2] * b, 1e-3);
    const er = rt[0] * r / top, eg = rt[1] * g / top, eb = rt[2] * b / top;
    bind(X.gather, sheet("orb/fire-charge-gather-w2", 8, 8, 48), true, er * 1.3, eg * 1.3, eb * 1.3);
    bind(X.motes, sheet("cutin-mat/cutin-ember-drift", 8, 8, 48), true, er * 1.4, eg * 1.4, eb * 1.4);
    bind(X.burst, sheet("orb/fire-big-burst-v2", 8, 4, 32), true, er * 1.6, eg * 1.6, eb * 1.6);
    bind(X.rays, sheet("orb/light-impact", 8, 4, 32), true, er * 1.5, eg * 1.5, eb * 1.5); // round 2: no added white
    bind(X.wave, sheet("fire/fire-ring-burst", 8, 4, 32), true, er * 1.6, eg * 1.6, eb * 1.6);
    bind(X.wave2, sheet("fire/fire-ring-burst", 8, 4, 32), true, er * .8, eg * .8, eb * .8);
    bind(X.scorch, sheet("thunder/thunder-scorch-crack-top", 8, 4, 31), true, er * .9, eg * .5 + .1, eb * .5 + .05);
    spitBlast.setRGB(er, eg, eb); // round 2: replaced below by the skill colour (the derived tint is near-white for ash)
    // Skill VFX power pass (29/11): trail, coils, sparks, shock bands and crack decal take the head's element colour;
    // grey heads (ash) burn with ember sparks and an ember trail.
    const sc = SKILL_COLOUR[neck.file] ?? SKILL_COLOUR["head-1"]!;
    skillLook.colour.setRGB(sc[0][0], sc[0][1], sc[0][2]);
    skillLook.spark.setRGB(sc[1][0], sc[1][1], sc[1][2]);
    skillLook.smoke.set(look.smoke); skillLook.dark = sc[2]; skillLook.residue = RESIDUE[neck.file] ?? "fire"; skillLook.element = HEAD_ELEMENT[neck.file] ?? "fire";
    skill?.setLook(skillLook);
    { const c = sc[2] >= .9 ? sc[1] : sc[0]; spitBlast.setRGB(c[0], c[1], c[2]); }
    bind(L.ground, kit.core, true, r * .8, g * .8, b * .8);
    // Round 3: the release burst takes the skill colour (the ash kit's near-white tint bloomed into a peach blob at the jaw);
    // the shadow head's comet is drawn additive so its tail reads as violet energy, not a dark smoke ribbon.
    { const c = sc[0]; bind(L.release, kit.release, true, c[0] * 1.1, c[1] * 1.1, c[2] * 1.1); }
    bind(L.comet, kit.comet, kit.additive || neck.file === "head-3", r, g, b);
    // The impact is the strike's one strong accent: additive kits are pushed hotter so it reads over the hero's formation glow.
    const hot = kit.impactAdditive ? 1.15 : 1; // 29/11: was 1.7 — with the kit's starburst the peak white held ~15 frames
    // Round 3: the kit burst in the skill colour (the ash kit's grey-white burst washed the hit to cream).
    { const c = sc[0]; bind(L.impact, kit.impact, kit.impactAdditive, c[0] * hot, c[1] * hot, c[2] * hot); }
    bind(L.mote, sheet("cutin-mat/cutin-ember-drift", 8, 8, 48), true, r * 1.6, g * 1.2, b * 1.2);
    bind(L.ring, sheet("fire/fire-ring-burst", 8, 4, 32), true, r * .7, g * .7, b * .7);
    const smokeC = new THREE.Color(look.smoke);
    bind(L.smoke, sheet("beast/beast-death-ink-smoke", 8, 4, 31), false, smokeC.r * 2.2, smokeC.g * 2.2, smokeC.b * 2.2);
    // The comet's head is the pivot: the quad sits so that texel lands on the group origin (length 9 m × size: the art fills a fraction of its cell).
    const len = ORB_SCALE * 7.2 * look.size; // round 2: was 3.6; v4: 5.8
    L.comet.scale.set(len, len * 360 / 640, 1);
    L.comet.position.set(-(kit.pivot[0] - .5) * len, (kit.pivot[1] - .5) * len * 360 / 640, 0);
    // v8 rain: the other falling orbs share the head's kit (comet, core loop or sphere still), a little smaller.
    for (const o of rainOrbs) {
      bind(o.comet, kit.comet, kit.additive || neck.file === "head-3", r, g, b); bind(o.core, kit.core, true, r * 1.1, g * 1.1, b * 1.1);
      if (look.core) o.still.material.uniforms.map!.value = maps.get(ORB + look.core) ?? null;
      const l2 = len * RAIN_SIZE; o.comet.scale.set(l2, l2 * 360 / 640, 1); o.comet.position.set(-(kit.pivot[0] - .5) * l2, (kit.pivot[1] - .5) * l2 * 360 / 640, 0);
    }
    // v10 (judges on v9: "shadow, venom and ash fire only four"): every element fires five orbs, from five heads.
    rain.n = RAIN_SLOTS;
    pickVolleyHeads(neck);
    // v9 (judges on v8: "thin dark smoke streaks trail from the volley"): only additive comets fly in the rain.
    rain.comet = kit.additive || neck.file === "head-3";
  }
  /** Art direction of the comets: tail top-left → head bottom-right, about 27° below the horizontal. */
  const COMET_ART_ANGLE = -0.47;
  const orbPos = new THREE.Vector3(), orbNext = new THREE.Vector3(), ndcA = new THREE.Vector3(), ndcB = new THREE.Vector3();
  function place(mesh: FxMesh, at: THREE.Vector3, scale: number, frame: number, alpha: number, billboard = true): void {
    mesh.visible = alpha > .003;
    mesh.position.copy(at);
    if (billboard) mesh.quaternion.copy(camera.quaternion);
    mesh.scale.setScalar(scale);
    const u = mesh.material.uniforms; u.frame!.value = Math.min((u.frames!.value as number) - 1.01, Math.max(0, frame)); u.alpha!.value = alpha;
  }
  const mouthV = new THREE.Vector3();
  /** A point just in front of the striking head's jaws, toward the locked circle (world space). */
  function mouthAt(neck: Neck, size: number): THREE.Vector3 {
    mouthV.copy(spit.target).sub(neck.tip).setY(0);
    if (mouthV.lengthSq() < 1e-6) mouthV.set(0, 0, 1);
    return mouthV.normalize().multiplyScalar(.9 * size).add(neck.tip).setY(neck.tip.y + .2);
  }
  function orbAt(u: number, out: THREE.Vector3): THREE.Vector3 {
    // A slight lob from the jaw to the hero's chest: v6 (boss 36 m off, 1.0 s) peaks 4 m; v5 (24 m, 0.7 s) 3 m over the straight line
    // (v4 2.6 m; round 3: 3.4 m over a 10 m flight).
    out.lerpVectors(spit.launch, tmpTarget.copy(spit.target).setY(.9 * spit.look.size), u);
    out.y += 4 * 4 * u * (1 - u); // v6: 4 m over the 36 m flight
    return out;
  }
  const tmpTarget = new THREE.Vector3();
  /** The library sprites fill about 40 % of their cells; at the 55° play camera a 1 m sprite is a few pixels. */
  const ORB_SCALE = 2.5;
  /** A sphere still's quad (m): the ball fills 78 % of it, about 2 m across so it reads at the 55° play camera. */
  const STILL_ORB = 5.6; // round 2 (29/11 judges): was 2.6, "too small for a nine-headed boss"; v4 (owner "nổ to"): 4.6 → 5.6
  function updateSpit(local: number): void {
    cometPivot.visible = false;
    for (const m of Object.values(L)) m.visible = false;
    stillCharge.visible = stillCore.visible = false;
    for (const o of rainOrbs) { o.pivot.visible = false; o.core.visible = false; o.still.visible = false; }
    const still = spit.look.core !== undefined;
    for (const m of Object.values(X)) m.visible = false;
    if (!spit.on) return;
    const c = contactAt(), neck = necks[strikerIndex]!, size = spit.look.size, kit = spit.kit;
    if (local < c) {
      // Charge (the warning): the element orb grows and brightens in the jaws over the whole 2 s wind-up, with
      // the element's motes swirling in (library charge-gather, tinted); the swirl stays pale under the orb accent.
      const u = smooth(Math.min(1, chargeQ * 1.3)); // v5: readable from early in the charge
      if (u <= 0) return;
      // Round 3 (judges: "the charge reads at the body, not at a head's mouth"): the orb forms just in front of the
      // striking head's jaws, small at first so the rearing head reads, and swells over the last half second.
      const at = mouthAt(neck, size), swell = smooth((chargeQ - .72) / .28);
      // v7 (judges: "the charge orb is fist-sized"): it starts bigger and swells further before the release.
      if (still) placeStill(stillCharge, at, STILL_ORB * (.28 + .5 * u + .55 * swell) * size, .6 + .4 * u, time);
      else place(L.charge, at, ORB_SCALE * (.7 + 1.1 * u + 1.1 * swell) * size, (time * 24) % kit.core.frames, .55 + .4 * u);
      place(X.gather, at, ORB_SCALE * 3.6 * size * (1.25 - .45 * u), (time * 24) % 48, .75 * u);
      place(X.motes, at, ORB_SCALE * 2.6 * size, (time * 24) % 48, .4 * u);
      skill?.charge(at, chargeQ, time, size * (1 + .25 * swell), false);
      // v9 (judges: "show the 4–5 orbs forming or orbiting above the boss before the rain"): the satellites condense out of
      // the swirl and orbit the charge orb, growing, over the second half of the wind-up.
      // v10 (judges on v9: "all orbs leave one cluster at the chest"): each volley orb condenses at its own head's jaws.
      const sat = smooth((chargeQ - .3) / .45);
      if (sat > 0) for (let k = 1; k < rain.n; k += 1) {
        volleyMouth(k, size, orbPos);
        drawOrb(rainOrbs[k - 1]!, orbPos, orbPos, RAIN_SIZE * RAIN_SCALE[k]! * (.35 + .5 * sat), sat * .85, time, time, still, false);
        skill?.minorCharge(orbPos, sat, time + k, size * .55 * RAIN_SCALE[k]!);
      }
      return;
    }
    const age = local - c;
    if (!spit.launched) { spit.launch.copy(mouthAt(neck, size)); spit.launched = true; }
    if (age < .45) {
      // Release: one burst at the jaw (fire uses the library ring burst).
      const x = age / .45;
      place(L.release, spit.launch, ORB_SCALE * (1.8 + 2.4 * x) * size, x * (kit.release.frames - 1), .35 * (1 - smooth(x))); // round 3: was .8 (peach bloom)
      if (still) placeStill(stillCharge, spit.launch, STILL_ORB * size * (1 - x), .95 * (1 - x), local);
      else place(L.charge, spit.launch, ORB_SCALE * 2.2 * size * (1 - x), (local * 24) % kit.core.frames, .9 * (1 - x));
      // Round 3: a short kick of the camera as the jaw spits (judges: "the orb just starts moving").
      shakeNow = Math.max(shakeNow, .32 * (1 - x) ** 2); shakeAge = age;
    }
    // v8 rain (owner 29/11 "đổi thành mưa rơi 4 5 viên"); v9 (judges on v8: "no split moment, the rain is one clump"):
    // the jaws flash and the charge orb and its orbiting satellites burst out as a volley, each on its own high arc onto its
    // own spot (updateRain); the rain lands in turn and the centre orb last, on the sim's strike.
    if (rain.serial !== spit.serial) startRain(age, neck);
    if (age < .5) { releaseDir.set(0, 1, 0).add(tmpSky.subVectors(spit.target, spit.launch).setY(0).normalize().multiplyScalar(.6)).normalize(); skill?.release(spit.launch, releaseDir, age, size * 1.15, "release-" + spit.serial); }
    const hit = age - VIEW_TRAVEL_S;
    if (hit >= 0 && spitHit.serial !== spit.serial) { spitHit.serial = spit.serial; spitHit.t0 = time - hit; spitHit.at.copy(spit.target); spitHit.local0 = local - hit; spitHit.stopped = false; }
    if (hit >= 2.4) spit.on = false;
  }
  /** v9 volley: orb 0 is the charge orb (the centre, lands on the strike), 1–4 the satellites. */
  const mainOrb = { pivot: cometPivot, comet: L.comet, core: L.core, still: stillCore };
  type OrbSet = typeof mainOrb;
  /** Size per orb (±20 %, judges: "identical copies at the same size"). */
  const RAIN_SCALE = [1, .84, 1.18, .9, 1.12];
  /** Launch offsets after the release (s): v10, the other heads fire in turn 80–90 ms apart (a fan of muzzle flashes). */
  const RAIN_LAUNCH = [0, .08, .17, .26, .35];
  /** Landing before the centre orb's strike (s): v10, in launch order 100–110 ms apart, thud-thud-thud-thud-BOOM. */
  const RAIN_EARLY = [.43, .33, .22, .11];
  /** v10: the head each volley orb leaves from (index into necks; slot 0 is the striker). */
  const volleyHeads = new Array<number>(RAIN_SLOTS).fill(0);
  const vScreen = new THREE.Vector3();
  function pickVolleyHeads(striker: Neck): void {
    volleyHeads[0] = striker.index;
    // The four other heads standing highest (clear of the body), fired in screen order so the flashes sweep across.
    const others = necks.filter((n) => n !== striker).sort((a, b) => b.tip.y - a.tip.y).slice(0, RAIN_SLOTS - 1);
    others.sort((a, b) => vScreen.copy(a.tip).project(camera).x - vScreen.copy(b.tip).project(camera).x);
    for (let k = 1; k < RAIN_SLOTS; k += 1) volleyHeads[k] = (others[k - 1] ?? striker).index;
  }
  const vDir = new THREE.Vector3();
  /** Just in front of volley head k's jaws, toward the locked circle (world space). */
  function volleyMouth(k: number, size: number, out: THREE.Vector3): THREE.Vector3 {
    const n = necks[volleyHeads[k]!] ?? necks[strikerIndex]!;
    vDir.copy(spit.target).sub(n.tip).setY(0);
    if (vDir.lengthSq() < 1e-6) vDir.set(0, 0, 1);
    return out.copy(vDir.normalize().multiplyScalar(.7 * size).add(n.tip)).setY(n.tip.y + .15);
  }
  const tmpSky = new THREE.Vector3();
  const rain = {
    serial: -1, n: 5, t0: -Infinity, size: 1, still: false, comet: true,
    from: Array.from({ length: RAIN_SLOTS }, () => new THREE.Vector3()), ctrl: Array.from({ length: RAIN_SLOTS }, () => new THREE.Vector3()),
    spots: Array.from({ length: RAIN_SLOTS }, () => new THREE.Vector3()),
    launch: new Array<number>(RAIN_SLOTS).fill(0), arrive: new Array<number>(RAIN_SLOTS).fill(0),
  };
  function startRain(late: number, neck: Neck): void {
    rain.serial = spit.serial; rain.t0 = time - late; rain.size = spit.look.size; rain.still = spit.look.core !== undefined;
    const size = rain.size, a0 = Math.random() * 6.283;
    void neck;
    for (let k = 0; k < rain.n; k += 1) {
      const P = rain.spots[k]!, F = rain.from[k]!, C = rain.ctrl[k]!;
      if (k === 0) { P.copy(spit.target).setY(.9 * size); F.copy(spit.launch); rain.launch[0] = 0; rain.arrive[0] = VIEW_TRAVEL_S; }
      else {
        // v10 (judges on v9: "one merged dome"): each orb lands on its own spot, spread evenly round the 7 m circle
        // (3.9–4.9 m out, its 1.9 m blast inside the sim radius), so the hits read one by one.
        const a = a0 + (k - 1) / (rain.n - 1) * 6.283 + (Math.random() - .5) * .5, r = SPIT_RADIUS_M * (.55 + .15 * Math.random());
        P.set(spit.target.x + Math.cos(a) * r, .4, spit.target.z + Math.sin(a) * r);
        volleyMouth(k, size, F);
        rain.launch[k] = RAIN_LAUNCH[k]!; rain.arrive[k] = VIEW_TRAVEL_S - RAIN_EARLY[k - 1]!;
      }
      // v10 (judges on v9: "arcs hook back toward the caster"): the control point stands 55 % of the way to the spot,
      // 7–10 m above the higher end and pushed a little sideways (alternate sides), so each arc curves out and drops
      // onto its own spot; it never climbs back over the boss.
      tmpSky.subVectors(P, F).setY(0);
      const sideX = -tmpSky.z, sideZ = tmpSky.x, sl = Math.hypot(sideX, sideZ) || 1, bend = k === 0 ? 0 : (k % 2 ? 1 : -1) * (1.6 + 1.4 * Math.random());
      C.lerpVectors(F, P, .55).setY(Math.max(F.y, P.y) + (k === 0 ? 9 : 7 + 3 * Math.random()));
      C.x += sideX / sl * bend; C.z += sideZ / sl * bend;
    }
  }
  /** Orb k at flight share u (quadratic Bézier, uniform time: rises decelerating, falls accelerating). */
  const fallAt = Array.from({ length: RAIN_SLOTS }, (_, k) => (u: number, out: THREE.Vector3): THREE.Vector3 => {
    const t = Math.min(1, Math.max(0, u)), a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
    const S = rain.from[k]!, C = rain.ctrl[k]!, P = rain.spots[k]!;
    return out.set(a * S.x + b * C.x + c * P.x, a * S.y + b * C.y + c * P.y, a * S.z + b * C.z + c * P.z);
  });
  /** One orb's comet (rotated to its on-screen heading) and core (sphere still or kit loop). */
  const easeFlight = (x: number) => { const t = Math.min(1, Math.max(0, x)); return .3 * t + .7 * t * t; };
  function drawOrb(o: OrbSet, pos: THREE.Vector3, next: THREE.Vector3, scale: number, alpha: number, age: number, local: number, still: boolean, comet = true): void {
    const size = spit.look.size, kit = spit.kit;
    if (comet && rain.comet) {
      ndcA.copy(pos).project(camera); ndcB.copy(next).project(camera);
      const theta = Math.atan2(ndcB.y - ndcA.y, (ndcB.x - ndcA.x) * camera.aspect);
      o.pivot.visible = true; o.pivot.position.copy(pos); o.pivot.quaternion.copy(camera.quaternion); o.pivot.rotateZ(theta - COMET_ART_ANGLE);
      o.comet.visible = alpha > .003; o.comet.material.uniforms.frame!.value = (age * 24) % (kit.comet.frames - 1); o.comet.material.uniforms.alpha!.value = .5 * alpha;
    }
    // v10: in flight the orb art sits smaller and softer inside the skill's white-hot core and flickering sheath.
    const k = comet ? .86 : 1; // v11: was .72 (the orb read too small in flight)
    o.still.material.uniforms.soft!.value = 1;
    if (still) placeStill(o.still, pos, STILL_ORB * size * scale * k, alpha * (comet ? .8 : 1), local);
    else place(o.core, pos, ORB_SCALE * 1.9 * size * scale * k, (age * 24) % kit.core.frames, .95 * alpha * (comet ? .8 : 1));
  }
  function updateRain(): void {
    const tt = time - rain.t0, last = Math.max(...rain.arrive.slice(0, rain.n));
    if (!(tt >= 0 && tt < last + 2.6)) return;
    const size = rain.size;
    for (let k = 0; k < rain.n; k += 1) {
      const t = tt - rain.launch[k]!, fl = rain.arrive[k]! - rain.launch[k]!, o = k === 0 ? mainOrb : rainOrbs[k - 1]!, sc = (k === 0 ? .8 : RAIN_SIZE) * RAIN_SCALE[k]!;
      if (t >= 0) attackSound("launch", "launch:" + rain.serial + ":" + k);
      if (t >= fl && k > 0) attackSound("impact", "impact:" + rain.serial + ":" + k);
      // Waiting at its own head's jaws until that head fires (it follows the head).
      if (t < 0) { if (k > 0) volleyMouth(k, size, rain.from[k]!); drawOrb(o, rain.from[k]!, rain.from[k]!, sc, .9, tt, tt, rain.still, false); continue; }
      const trailSize = size * (k === 0 ? .7 : .52) * RAIN_SCALE[k]!, trailM = k === 0 ? 13 : 10;
      if (k > 0 && t < .3) { fallAt[k]!(.06, orbNext); releaseDir.subVectors(orbNext, rain.from[k]!).normalize(); skill?.muzzle(rain.from[k]!, releaseDir, t, size * .8 * RAIN_SCALE[k]!, "muzzle-" + rain.serial + "-" + k); }
      if (t < fl) {
        // v11 (judges on v10: "slow the first part of the flight"): ease-in, so each orb hangs near its head, then dives.
        const u = easeFlight(t / fl);
        fallAt[k]!(u, orbPos); fallAt[k]!(Math.min(1, u + .03), orbNext);
        drawOrb(o, orbPos, orbNext, sc, 1, t, tt, rain.still);
        skill?.travel(fallAt[k]!, u, t + .12, trailSize, k, trailM);
      } else {
        const h = t - fl;
        // The tail runs into the hit and is gone ~150 ms after landing.
        if (h < .16) skill?.travel(fallAt[k]!, 1, t + .12, trailSize, k, trailM, Math.max(1e-3, h));
        if (k > 0) {
          skill?.rainHit(rain.spots[k]!, h, SPIT_RADIUS_M * .27 * (.9 + .1 * RAIN_SCALE[k]!), "rain-" + rain.serial + "-" + k, k);
          if (h < .2) { shakeNow = Math.max(shakeNow, 1.1 * (1 - h / .2) ** 2); shakeAge = h; liftNow = Math.max(liftNow, .5 * Math.sin(Math.PI * Math.min(1, h / .2))); }
          if (h < STEP * 1.5) shove(rain.spots[k]!, SPIT_RADIUS_M * .45, .9, "rain-" + rain.serial + "-" + k);
        }
      }
    }
  }
  /** 29/11: the orb's hit and aftermath run on their own clock, so the next attack's call never cuts the explosion short. */
  const spitHit = { serial: -1, t0: -Infinity, at: new THREE.Vector3(), local0: 0, stopped: true };
  function updateSpitHit(): void {
    const hit = time - spitHit.t0;
    if (!(hit >= 0 && hit < 2.4)) return;
    attackSound("impact", "impact:" + spitHit.serial + ":0", true);
    const size = spit.look.size, kit = spit.kit, still = spit.look.core !== undefined, local = spitHit.local0 + hit, target = spitHit.at;
    if (hit >= 0 && hit < 1) {
      const x = hit / 1;
      if (kit.impactAdditive) place(L.impact, tmpTarget.copy(target).setY(1.2 * size), ORB_SCALE * 2.6 * size, x * (kit.impact.frames - 1), .35 * smooth(x / .05) * (1 - smooth((x - .2) / .35))); // round 2: smaller, shorter (judges: covered the hero)
    }
    if (hit >= 0 && hit < .1) {
      // The orb itself bursts open on contact, quickly, so the explosion is the one accent. Round 2: it no longer swells
      // to an opaque 11 m disc over the hero (the cream/pink blob the judges saw); it pops and fades in 6 frames.
      const x = hit / .1;
      if (still) placeStill(stillCore, tmpTarget.copy(target).setY(1.1 * size), STILL_ORB * (1 + .3 * x) * size, 1 - smooth(x), local);
      else place(L.core, tmpTarget.copy(target).setY(1.1 * size), ORB_SCALE * (1.9 + 1 * x) * size, (hit * 24) % kit.core.frames, .95 * (1 - smooth(x)));
    }
    if (hit >= .12 && hit < 1.9) {
      // Aftermath: a pale ink-smoke puff rising off the hit point.
      const x = (hit - .12) / 1.78;
      // v9 (judges: "a flat pasted smoke card"): dimmer and gone by ~1 s; the skill billow carries the rising smoke.
      place(L.smoke, tmpTarget.copy(target).setY(1.4 + 2 * x), ORB_SCALE * (1.6 + 1.6 * x) * size, 2 + x * 26, .16 * smooth(x / .15) * (1 - smooth(x / .5)));
    }
    if (hit >= 0 && hit < 1.1) {
      // Wide AoE (sim radius SPIT_RADIUS_M): the element burst under the starburst (29/11: smaller and softer so the
      // core and the shock bands read instead of one milky blob), short light rays, the blast light.
      const ground = tmpTarget.copy(target);
      // Round 2: the wide big-burst and ray quads are gone (an 8.8 m additive disc that read as a cream blob over the hero);
      // the skill kit's core, shock bands, debris, cracks and scorch carry the blast.
      blast(ground.setY(2), hit, spitBlast);
    }
    // 29/11 power pass: the flat ring-burst waves and the thunder scorch are replaced by the skill kit's two thick shock
    // bands, ground burst, lava crack decal over the disc, HDR starburst, debris sparks, embers and smoke.
    skill?.impact(target, hit, SPIT_RADIUS_M, "spit-" + spitHit.serial, heroWorld);
    // v7 (judges: "no visible camera shake or screen punch"): a harder, longer shake and a deeper FOV kick, longer hit-stop.
    // v11 (judges on v10: "no height, add a short lift of the camera"): the camera rises and settles with the blast.
    if (hit < .7) liftNow = Math.max(liftNow, 2.2 * Math.sin(Math.PI * Math.min(1, hit / .7)) * (1 - hit / .7) ** .5);
    if (hit < STEP * 1.5) shove(target, SPIT_RADIUS_M * 1.15, 1.8, "spit-" + spitHit.serial);
    if (hit < .6) { shakeNow = Math.max(shakeNow, 3.0 * (1 - hit / .6) ** 2); shakeAge = hit; punchNow = Math.max(punchNow, 1.5 * Math.sin(Math.PI * Math.min(1, hit / .35)) * Math.max(0, 1 - hit / .35)); } // round 2: was .34 / .3 s, no punch
    if (!spitHit.stopped) { spitHit.stopped = true; hitstopT = .16; }
  }

  // ── Bite: charge-up and explosive impact (owner 28/11) ──
  const B = { orb: fxLayer("bite-mouth-orb"), gather: fxLayer("bite-gather"), embers: fxLayer("bite-embers"), burst: fxLayer("bite-burst"), rays: fxLayer("bite-rays") };
  fx.add(B.orb, B.gather, B.embers, B.burst, B.rays);
  const biteAt = new THREE.Vector3();
  function updateBite(impactAge: number): void {
    for (const m of Object.values(B)) m.visible = false;
    if (chargeKind !== "bite") return;
    if (impactAge >= -.45 && impactAge < 0) attackSound("bite-release", "bite-release:" + attackSerial);
    if (impactAge >= 0 && impactAge < 2.4) attackSound("bite-impact", "bite-impact:" + attackSerial, true);
    const neck = necks[strikerIndex]!;
    if (chargeQ > 0 && impactAge < 0) {
      // Charge (the warning): embers and heat gather at the jaw, the mouth fire swells; the neck seams glow (pose loop).
      const u = smooth(Math.min(1, chargeQ * 1.3));
      place(B.orb, neck.tip, 1.2 + 3.4 * u, (time * 24) % 48, .45 + .4 * u); // round 3: was 1.6 + 5.5 u (bloomed to a peach blob)
      place(B.gather, neck.tip, ORB_SCALE * 2.6 * (1.25 - .45 * u), (time * 24) % 48, .6 * u);
      place(B.embers, neck.tip, ORB_SCALE * 1.8, (time * 24) % 48, .35 * u);
      skill?.charge(neck.tip, chargeQ, time, 1.2, true);
    }
    // Round 2: a motion smear and fang glint on the striking head through the lunge (judges: "the neck reads as a dark rope").
    // v5: the band follows through for half a second after contact (judges: "no follow-through").
    // v9: the band glows on through the recoil and dissolves into motes (to 0.75 s) instead of leaving a dark neck.
    if (impactAge > -.45 && impactAge < .75) {
      if (impactAge < .5) skill?.smear(neck.tip, impactAge, "bite-" + attackSerial);
      skill?.neckBand(bandAt, neck.diameter * WORLD_SCALE, impactAge, heroWorld);
    }
    // v7: the bite's hit runs 2.4 s (was 1 s) so its element residue (burns, mist, sprouts) is seen fading out.
    if (impactAge >= 0 && impactAge < 2.4) {
      // Explosive bite: the fire burst is the accent at the bite point, rays and a blast light for a moment.
      if (impactAge < STEP * 1.5) biteAt.copy(neck.tip);
      const x = impactAge;
      // Round 2: the 8 m bite burst quad (a white-orange blob over the hero) is replaced by the kit's claw rend and shock.
      blast(biteAt, x, biteBlast);
      skill?.bite(biteAt, x, "bite-" + attackSerial, SPIT_RADIUS_M);
      if (biteStopped !== attackSerial) { biteStopped = attackSerial; hitstopT = .12; shove(tmpTarget.copy(biteAt).setY(0), 5, 1.3, "bite-" + attackSerial); }
    }
  }
  /** One shared blast light: a short bright flash on the ground and nearby bodies. */
  const blastLight = new THREE.PointLight(0xffffff, 0, 16, 2);
  // Detached flash state: borrow the stage's existing light while rendering, without changing shader light counts.
  const biteBlast = new THREE.Color(1, .5, .18), spitBlast = new THREE.Color(1, .5, .2);
  function blast(at: THREE.Vector3, age: number, colour: THREE.Color): void {
    if (age < 0 || age > .4) return;
    blastLight.position.copy(at); blastLight.color.copy(colour); blastLight.distance = 16;
    blastLight.intensity = Math.max(blastLight.intensity, 3 * (1 - smooth(age / .35))); // round 3: was 6 (round 2: 60), lit the formation disc cream
  }
  // v11 (judges on v10: "the player and foes barely react, no foes thrown"): every hit shoves the hero and the foes inside
  // its radius outward for a moment (a quick throw and a settle, with a small hop), drawn only around this scene's render
  // like the camera shake, so the sim and the crowd's own state stay untouched; each shoved body flashes white.
  interface Shove { x: number; z: number; R: number; A: number; t0: number }
  const shoves: Shove[] = [];
  const shoveKeys = new Set<string>();
  function shove(at: THREE.Vector3, R: number, A: number, key: string): void {
    if (shoveKeys.has(key)) return;
    if (shoveKeys.size > 32) shoveKeys.clear();
    shoveKeys.add(key);
    shoves.push({ x: at.x, z: at.z, R, A, t0: realT });
  }
  /** Throw profile (m): out in 0.12 s, back by 0.7 s; hop height over the first 0.35 s. */
  const throwAt = (t: number) => t < .12 ? smooth(t / .12) : 1 - smooth((t - .12) / .58);
  const hopAt = (t: number) => t < .35 ? Math.sin(Math.PI * t / .35) : 0;
  const shoveOut = { x: 0, y: 0, z: 0 };
  /** Summed shove offset at a world point (false when none reaches it). */
  function shoveAt(x: number, z: number): boolean {
    shoveOut.x = shoveOut.y = shoveOut.z = 0;
    let any = false;
    for (const s of shoves) {
      const t = realT - s.t0; if (t < 0 || t > .7) continue;
      const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); if (d > s.R) continue;
      const fall = 1 - .55 * d / s.R, k = s.A * fall * throwAt(t), ux = d > .05 ? dx / d : 1, uz = d > .05 ? dz / d : 0;
      shoveOut.x += ux * k; shoveOut.z += uz * k; shoveOut.y += .45 * s.A * fall * hopAt(t); any = true;
    }
    return any;
  }
  const crowdHits: { attr: THREE.InstancedBufferAttribute; i: number; dx: number; dy: number; dz: number }[] = [];
  const savedMatrix: number[] = [];
  const heroOff = new THREE.Vector3(); let heroNode: THREE.Object3D | null = null, heroShoved = false, crowdNode: THREE.Object3D | null = null;
  const hidTele: THREE.Object3D[] = [];
  let teleMeshes: THREE.Mesh[] = [], teleScan = -1;
  const flashAt = new THREE.Vector3();
  /** Called in pose (before the skill flushes): which bodies the live shoves move, and their white hit flash. */
  function updateShoves(): void {
    for (let i = shoves.length - 1; i >= 0; i -= 1) if (realT - shoves[i]!.t0 > .75) shoves.splice(i, 1);
    crowdHits.length = 0; heroOff.set(0, 0, 0);
    const scn = renderer?.scene;
    if (!scn || shoves.length === 0) return;
    heroNode ??= scn.getObjectByName("hero-a3") ?? null;
    crowdNode ??= scn.getObjectByName("crowd") ?? null;
    if (heroNode && Number.isFinite(heroWorld.x) && shoveAt(heroWorld.x, heroWorld.z)) {
      heroOff.set(shoveOut.x, shoveOut.y, shoveOut.z);
      const t = realT - shoves[shoves.length - 1]!.t0;
      skill?.bodyFlash(flashAt.set(heroWorld.x + heroOff.x, 1.2 + heroOff.y, heroWorld.z + heroOff.z), t, 2.6);
    }
    if (!crowdNode) return;
    const seen = new Set<THREE.BufferAttribute>();
    let flashes = 0;
    crowdNode.updateMatrixWorld();
    const gx = crowdNode.matrixWorld.elements[12]!, gz = crowdNode.matrixWorld.elements[14]!;
    for (const o of crowdNode.children) {
      const m = o as THREE.InstancedMesh; if (!m.isInstancedMesh || seen.has(m.instanceMatrix) || m.count === 0) continue;
      seen.add(m.instanceMatrix);
      const e = m.instanceMatrix.array as Float32Array, flash = !m.name.includes("shadow");
      for (let i = 0; i < m.count; i += 1) {
        const x = e[i * 16 + 12]! + gx, z = e[i * 16 + 14]! + gz;
        if (!shoveAt(x, z)) continue;
        crowdHits.push({ attr: m.instanceMatrix, i, dx: shoveOut.x, dy: m.name.includes("shadow") ? 0 : shoveOut.y, dz: shoveOut.z });
        if (flash && flashes++ < 30) skill?.bodyFlash(flashAt.set(x + shoveOut.x, 1 + shoveOut.y, z + shoveOut.z), realT - shoves[shoves.length - 1]!.t0, 1.6);
      }
    }
  }
  /** The sim's lock ring flashes a bright flat ring at the strike (owner 28/11: no ground warning decals for this boss;
   * judges on v10: "a flat UI circle in the wrong colour"): its decal is hidden over the orb's circle while it lands. */
  function hideTelegraph(): void {
    const scn = renderer?.scene; if (!scn) return;
    const live = spit.on || time - spitHit.t0 < 1.2;
    if (!live) return;
    if (realT - teleScan > 1 || teleScan < 0) {
      teleScan = realT; teleMeshes = [];
      scn.traverse((o) => { const m = o as THREE.Mesh, u = (m.material as THREE.ShaderMaterial | undefined)?.uniforms; if (m.isMesh && u && "uSpin" in u && "uMap" in u && "uTint" in u) teleMeshes.push(m); });
    }
    const cx = spit.on ? spit.target.x : spitHit.at.x, cz = spit.on ? spit.target.z : spitHit.at.z;
    for (const m of teleMeshes) if (m.visible && Math.hypot(m.position.x - cx, m.position.z - cz) < 2.5) { m.visible = false; hidTele.push(m); }
  }
  let bodiesOn = false;
  function applyBodies(): void {
    if (bodiesOn) return;
    bodiesOn = true;
    hideTelegraph();
    if (heroNode && heroOff.lengthSq() > 1e-6) { heroNode.position.add(heroOff); heroNode.updateMatrixWorld(true); heroShoved = true; }
    savedMatrix.length = 0;
    for (const h of crowdHits) {
      const e = h.attr.array as Float32Array, b = h.i * 16;
      savedMatrix.push(e[b + 12]!, e[b + 13]!, e[b + 14]!);
      e[b + 12] = savedMatrix[savedMatrix.length - 3]! + h.dx; e[b + 13] = savedMatrix[savedMatrix.length - 2]! + h.dy; e[b + 14] = savedMatrix[savedMatrix.length - 1]! + h.dz; h.attr.needsUpdate = true;
    }
  }
  function restoreBodies(): void {
    if (!bodiesOn) return;
    bodiesOn = false;
    for (const m of hidTele) m.visible = true;
    hidTele.length = 0;
    if (heroShoved && heroNode) { heroNode.position.sub(heroOff); heroNode.updateMatrixWorld(true); heroShoved = false; }
    crowdHits.forEach((h, k) => {
      const e = h.attr.array as Float32Array, b = h.i * 16;
      e[b + 12] = savedMatrix[k * 3]!; e[b + 13] = savedMatrix[k * 3 + 1]!; e[b + 14] = savedMatrix[k * 3 + 2]!; h.attr.needsUpdate = true;
    });
    savedMatrix.length = 0;
  }
  // ── Build ──
  let emergeFx!: XiangliuEmergeFx;
  try {
    const [, loadedSkill] = await Promise.all([buildNecks(), (async () => {
      const [, , , loaded, loadedEmerge] = await Promise.all([buildSmoke(), buildSpit(), buildPitDecal(),
        createXiangliuSkillFx(VFX, (url) => texture(url), camera, reduced),
        // Owner 06/12: the break-out of the ground (dust column with lightning hidden inside), on the rise clock.
        createXiangliuEmergeFx(VFX, (url) => texture(url))]);
      emergeFx = loadedEmerge;
      // Upload library art while the worker resizes model maps, before the first charge can start.
      await preloadTextures(textures);
      return loaded;
    })()]);
    skill = loadedSkill; emerge = emergeFx;
  } finally { resizeWorker?.terminate(); }
  await uploads;
  fx.add(skill.group); // fx children are placed in world coordinates
  fx.add(emergeFx.group);
  if (renderer) {
    // Warm boss and skill shaders during preload, before their first visible pose or spit.
    const hidden: THREE.Object3D[] = [];
    // Include the post pass too; it lives outside the boss hierarchy during play.
    const hazeWarm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), heatHaze.material);
    root.add(hazeWarm);
    root.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    const gl = renderer.stage.renderer, compileStart = performance.now();
    try {
      if (typeof gl.compileAsync === "function") await gl.compileAsync(root, camera, renderer.scene);
      else gl.compile(root, camera, renderer.scene);
      // compileAsync waits for linking; the first uniform lookup still initializes each linked program.
      const materials = new Set<THREE.Material>();
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        for (const material of Array.isArray(m) ? m : m ? [m] : []) materials.add(material);
      });
      await uploadSpread(materials, (m) => {
        const state = gl.properties.get(m) as { currentProgram?: { getUniforms(): unknown } };
        state.currentProgram?.getUniforms();
      },
        () => new Promise<void>((r) => requestAnimationFrame(() => r())));
    } finally {
      hazeWarm.removeFromParent(); hazeWarm.geometry.dispose();
      for (const o of hidden) o.visible = false;
    }
    const compileMs = performance.now() - compileStart;
    // Upload the flipbooks too (the strike and orb atlases are first drawn mid-fight otherwise).
    const list: THREE.Texture[] = [];
    const collect = (t: unknown) => { if (t instanceof THREE.Texture) list.push(t); };
    root.traverse((o) => {
      const material = (o as THREE.Mesh).material;
      for (const m of Array.isArray(material) ? material : material ? [material] : []) {
        if (m instanceof THREE.ShaderMaterial) for (const u of Object.values(m.uniforms)) collect(u.value);
        else for (const value of Object.values(m)) collect(value);
      }
    });
    maps.forEach(collect);
    for (const t of skill.textures()) collect(t);
    await preloadTextures(list);
    (globalThis as { __xlPreload?: unknown }).__xlPreload = { compileMs, ...preload };
  }
  // The haze runs only while the boss is posed (the model may be preloaded during the last wave, unseen).
  heatHaze.enabled = false;
  if (renderer) renderer.stage.composer.insertPass(heatHaze, 1);

  // Bite shake and FOV punch only around this scene's render, so the game camera stays untouched.
  const scene = renderer?.scene;
  const before = scene?.onBeforeRender, after = scene?.onAfterRender;
  const savedPos = new THREE.Vector3(); let savedFov = 0, shaken = false;
  const sharedLight = renderer?.stage.impactLight;
  const savedLightPos = new THREE.Vector3(), savedLightColour = new THREE.Color();
  let savedLightIntensity = 0, savedLightDistance = 0, savedLightDecay = 0, borrowedLight = false;
  if (scene) {
    scene.onBeforeRender = (r, s, c, t, m, g) => {
      before?.call(scene, r, s, c, t, m, g);
      if (root.visible) applyBodies();
      if (root.visible && sharedLight && blastLight.intensity > sharedLight.intensity) {
        borrowedLight = true; savedLightPos.copy(sharedLight.position); savedLightColour.copy(sharedLight.color);
        savedLightIntensity = sharedLight.intensity; savedLightDistance = sharedLight.distance; savedLightDecay = sharedLight.decay;
        sharedLight.position.copy(blastLight.position); sharedLight.color.copy(blastLight.color);
        sharedLight.intensity = blastLight.intensity; sharedLight.distance = blastLight.distance; sharedLight.decay = blastLight.decay;
        sharedLight.updateMatrixWorld(true);
      }
      if (!reducedVfx("xiangliu", reduced()).screenShake || !root.visible || (shakeNow <= 0 && punchNow <= 0 && liftNow <= 0)) return;
      shaken = true; savedPos.copy(camera.position); savedFov = camera.fov;
      // v11: the blast lifts the camera a little (straight up and back along its view), then it settles.
      camera.position.y += liftNow; camera.position.addScaledVector(tmp.set(0, 0, 1).applyQuaternion(camera.quaternion), liftNow * .8);
      const right = tmp.set(1, 0, 0).applyQuaternion(camera.quaternion), up = tmp2.set(0, 1, 0).applyQuaternion(camera.quaternion);
      // Round 3: the shake's phase runs on real time (hit-stop slows the boss clock, which held the camera still).
      // v5: a lower shake frequency (~9 Hz, was ~18 Hz) so it reads at 30 fps instead of aliasing to a shimmer.
      camera.position.addScaledVector(right, Math.sin(realT * 58) * shakeNow).addScaledVector(up, Math.sin(realT * 47 + 1.3) * shakeNow * .7);
      camera.fov = savedFov - 2.6 * punchNow; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    };
    scene.onAfterRender = (r, s, c, t, m, g) => {
      after?.call(scene, r, s, c, t, m, g);
      restoreBodies();
      if (borrowedLight && sharedLight) {
        borrowedLight = false; sharedLight.position.copy(savedLightPos); sharedLight.color.copy(savedLightColour);
        sharedLight.intensity = savedLightIntensity; sharedLight.distance = savedLightDistance; sharedLight.decay = savedLightDecay;
        sharedLight.updateMatrixWorld(true);
      }
      if (!shaken) return;
      shaken = false; camera.position.copy(savedPos); camera.fov = savedFov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    };
  }

  const animator = new BossAnimator(new THREE.Object3D(), [], BOSS_ASSETS.taotie);
  const heroWorld = new THREE.Vector3(Number.NaN, 0, Number.NaN), worldQ = new THREE.Quaternion(), worldInv = new THREE.Quaternion();
  let anchored = false, riseT = 0, sinkT = 0, dying = false, flinchT = -1, realT = 0;
  /** Emergences so far (first rise and each burrow re-emergence): varies the dust and bolt layout. */
  let emergeSeed = 0, lastRiseT = 0;
  const pitCentre = new THREE.Vector3();
  let pendingAttack: { at: number; def?: string; toX?: number; toZ?: number; id?: number } | null = null;
  const sinkPos = new THREE.Vector3();
  let burrow: World["boss"]["burrow"], burrowX = 0, burrowZ = 0, burrowTick = 0, burrowStart = -1, burrowMoved = false;
  let stopResident = (): void => {};
  const model: XiangliuModel = {
    debugPoolCounts() {
      const counts = [debugVisibleCounts(fx), ...(skill ? [skill.debugPoolCounts()] : [])];
      return { live: counts.reduce((n, c) => n + c.live, 0), capacity: counts.reduce((n, c) => n + c.capacity, 0), kind: "visible" };
    },
    clearFx() { this.clear?.(); },
    root, animator, heightM: 7 * WORLD_SCALE / .65, reachM: RADIUS * WORLD_SCALE, deathS: SINK_S,
    target(x, z): void { heroWorld.set(x, 0, z); },
    observe(world): void {
      burrow = world.boss.burrow; burrowTick = world.tick;
      const beast = world.boss.beast && world.beasts.list[world.boss.beast.slot];
      if (beast && beast.serial === burrow?.serial) { burrowX = beast.x / 60000; burrowZ = beast.z / 60000; }
    },
    attack(strikeInS, def, toX, toZ, id): void {
      if (dying) return;
      if (riseT < RISE_S) { pendingAttack = { at: time + strikeInS, def, toX, toZ, id }; return; }
      // Độc Cầu: the jaw lets the orb go SPIT_TRAVEL_S before the strike tick, aimed at the sim's locked circle.
      spit.on = def === SPIT_DEF && toX !== undefined && toZ !== undefined;
      // Gọi Đàn hurts no one: the crowned head rears and calls instead of biting.
      calling = def === CALL_DEF;
      if (spit.on) {
        pickSpitter(); startSpit(necks[strikerIndex]!, toX!, toZ!);
        // The lock ring on the ground takes the spitting head's element colour.
        if (id !== undefined) {
          const base = RING_TINT[spit.look.kit], t = spit.look.tint;
          const r = base[0] * t[0], g = base[1] * t[1], b = base[2] * t[2], top = Math.max(r, g, b, 1e-3);
          TELEGRAPH_TINTS.set(id, [r / top, g / top, b / top]);
        }
      } else if (calling) { strikerIndex = 0; strikeStyle = "rise"; } else pickStriker();
      strikeStart = time + Math.max(0, strikeInS - (spit.on ? VIEW_TRAVEL_S : 0) - contactAt());
      chargeKind = calling ? null : spit.on ? "spit" : "bite";
      attackSerial += 1; spit.serial = attackSerial;
      if (chargeKind === "bite") setBiteLook(necks[strikerIndex]!);
      if (chargeKind) attackSound("charge", "charge:" + attackSerial);
      chargeStart = time; chargeEnd = strikeStart + contactAt();
    },
    cancel(): void { pendingAttack = null; if (time < strikeStart + contactAt()) strikeStart = -Infinity; spit.on = false; chargeKind = null; chargeEnd = -Infinity; },
    pose(instance: CrowdInstance, dt: number): void {
      root.visible = true;
      if (!anchored) {
        // Stationary summoned boss: the pit opens where the body first stands and stays there.
        anchored = true;
        root.position.set(instance.x, 0, instance.z);
        if (!Number.isFinite(heroWorld.x)) heroWorld.set(instance.x, 0, instance.z + 10);
      }
      if (burrow && !dying) {
        if (burrowStart !== burrow.startTick) {
          burrowStart = burrow.startTick; burrowMoved = false; model.cancel();
        }
        if (burrow.moved && !burrowMoved) {
          // Relocate only after the heads have sunk; replay the existing entrance unchanged.
          root.position.set(burrowX, 0, burrowZ); riseT = 0; burrowMoved = true;
        }
      }
      pitCenterU.value.set(root.position.x, root.position.z);
      // Face the hero: local +Z toward the hero (eased so the pit does not snap when the hero moves).
      const want = Math.atan2(heroWorld.x - root.position.x, heroWorld.z - root.position.z);
      let d = want - group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      group.rotation.y += d * Math.min(1, dt * 1.5);
      root.updateMatrixWorld(true);
      hero.copy(spit.on ? spit.target : heroWorld).setY(.3 / WORLD_SCALE * .5); group.worldToLocal(hero); hero.y = .3;
      fx.position.copy(root.position).negate(); // fx children are placed in world coordinates
      cameraHome.copy(camera.position); group.worldToLocal(cameraHome);
      group.getWorldQuaternion(worldQ); camQ.copy(worldInv.copy(worldQ).invert()).multiply(camera.quaternion);
      // Hit-stop: the heads all but freeze for a few frames when a bite or an orb lands.
      const step = hitstopT > 0 ? dt * .08 : dt;
      time += step; hitstopT = Math.max(0, hitstopT - dt); realT += dt;
      skill?.begin(step);
      blastLight.intensity *= Math.max(0, 1 - dt * 9);
      riseT += dt;
      // A hit makes every head flinch a little (the actor's knock-back is the cue).
      const knock = Math.hypot(instance.knockX ?? 0, instance.knockZ ?? 0);
      if (knock > .02 && flinchT < 0) flinchT = 0;
      if (flinchT >= 0) { flinchT += dt; if (flinchT > .5) flinchT = -1; }
      if ((instance.dissolve ?? 0) > 0) dying = true;
      if (riseT >= RISE_S && pendingAttack) {
        const pending = pendingAttack; pendingAttack = null;
        const remainingS = pending.at - time;
        if (remainingS > .35) model.attack(remainingS, pending.def, pending.toX, pending.toZ, pending.id);
      }
      // The sim holds a stationary boss still (BossActDef.stationary), so the pit stays where it opened.
      if (dying) sinkT += dt;
      // The actors' death window is short (DEATH_S): the heads sink with its dissolve, at least SINK_S long if it lasts.
      const burrowSink = burrow && !burrow.moved ? smooth((burrowTick - burrow.startTick) / Math.max(1, burrow.moveTick - burrow.startTick)) : 0;
      const rise = smooth(riseT / RISE_S), sink = Math.max(smooth(instance.dissolve ?? 0), smooth(sinkT / SINK_S), burrowSink) ** 1.5;
      sinkY = (1 - rise) * 14 + sink * 16;
      hitFlinch = flinchT >= 0 ? Math.sin(Math.PI * flinchT / .5) * .5 : 0;
      pose(time);
      updateShoves();
      if (emerge) {
        if (debugEmerge.__xlEmerge !== emergeProbe) debugEmerge.__xlEmerge = emergeProbe; // the boss being posed owns the probe
        if (riseT < lastRiseT) emergeSeed += 1;
        lastRiseT = riseT;
        // __xlEmergeOff: capture A/B switch (scripts/capture/xiangliu-emerge.mjs measures the rise with and without it).
        emerge.update(dying || (globalThis as { __xlEmergeOff?: boolean }).__xlEmergeOff ? -1 : riseT, pitCentre.copy(root.position), RADIUS * WORLD_SCALE, camera, emergeSeed * 1.37 + .5, reduced());
        if (emerge.shake > shakeNow && reducedVfx("xiangliu", reduced()).screenShake) shakeNow = emerge.shake;
        const l = emerge.light;
        if (l.intensity > blastLight.intensity) { blastLight.position.copy(l.pos); blastLight.color.copy(l.colour); blastLight.intensity = l.intensity; blastLight.distance = l.distance; }
      }
      if (skill) {
        skill.end();
        // The skill's light (mouth glow, travelling orb light, blast) drives the one shared point light: no new lights,
        // so no shader recompiles when the boss attacks.
        const l = skill.light;
        if (l.intensity > blastLight.intensity) { blastLight.position.copy(l.pos); blastLight.color.copy(l.colour); blastLight.intensity = l.intensity; blastLight.distance = l.distance; }
        // v7: the hit's heat-distortion ring, as a screen-space ellipse (the ground circle projected).
        const w = skill.shockwave, hu = heatHaze.uniforms;
        hu.wK!.value = w.k;
        if (w.k > 0) {
          hazeA.copy(w.pos).setY(.2).project(camera); hazeB.copy(w.pos).setY(.2).add(tmp.set(w.radius, 0, 0)).project(camera);
          hu.wC!.value.set(hazeA.x * .5 + .5, hazeA.y * .5 + .5);
          const rx = Math.abs(hazeB.x - hazeA.x) * .5;
          hazeB.copy(w.pos).setY(.2).add(tmp.set(0, 0, w.radius)).project(camera);
          hu.wR!.value.set(Math.max(.005, rx), Math.max(.005, Math.abs(hazeB.y - hazeA.y) * .5));
        }
      }
      sinkPos.set(0, 0, 0);
      const fade = 1 - sink;
      group.visible = fade > .01;
      heatHaze.enabled = group.visible && reducedVfx("xiangliu", reduced()).motionBlur;
      for (const e of embers) e.mesh.material.uniforms.alpha!.value *= rise * fade;
      for (const l of smoke) l.mesh.material.uniforms.alpha!.value *= rise * fade;
      decalOpacity(rise * fade);
    },
    clear(): void {
      model.cancel(); skill?.clear(); fx.visible = false;
      heatHaze.enabled = false; shakeNow = punchNow = liftNow = 0;
      hideTelegraph();
    },
    dispose(): void {
      stopResident();
      if (debugEmerge.__xlEmerge === emergeProbe) delete debugEmerge.__xlEmerge;
      if (renderer) renderer.stage.composer.removePass(heatHaze);
      if (scene) { scene.onBeforeRender = before ?? (() => {}); scene.onAfterRender = after ?? (() => {}); }
      animator.dispose();
      root.removeFromParent();
      const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
      root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; geometries.add(m.geometry); for (const x of Array.isArray(m.material) ? m.material : [m.material]) materials.add(x); });
      const modelMaps = new Set<THREE.Texture>();
      materials.forEach((m) => { for (const v of Object.values(m)) if (v instanceof THREE.Texture && !textures.has(v)) modelMaps.add(v); m.dispose(); });
      geometries.forEach((g) => g.dispose());
      const images = new Set<{ close?: () => void }>();
      art.dispose();
      modelMaps.forEach((t) => { if (t.image) images.add(t.image); t.dispose(); });
      closeXiangliuImages(images);
      heatHaze.dispose();
    },
  };
  // Capture probe (read-only getters; the posed boss claims it): the emergence clock and the pit on screen.
  const debugEmerge = globalThis as { __xlEmerge?: unknown }, probeV = new THREE.Vector3();
  const emergeProbe = {
    get age() { return root.visible && !dying ? riseT : -1; },
    get seed() { return emergeSeed; },
    screen() { probeV.copy(root.position).project(camera); return { x: probeV.x * .5 + .5, y: .5 - probeV.y * .5 }; },
  };
  if (renderer) {
    // Seed the hidden render with a real, risen pose. Keep the birth clock, anchor and solver state
    // pristine: the first live pose still starts the same rise and follows the same neck trajectory.
    const heroStart = heroWorld.clone(), rootStart = root.position.clone();
    const scalars = necks.map(neck => Object.fromEntries(Object.entries(neck).filter(([, value]) => typeof value === "number")));
    const vectors: [THREE.Vector3, THREE.Vector3][] = [];
    for (const neck of necks) for (const value of Object.values(neck)) if (value instanceof THREE.Vector3) vectors.push([value, value.clone()]);
    const birth = riseT, sinkStart = sinkY, hazeEnabled = heatHaze.enabled;
    try {
      riseT = RISE_S;
      model.pose({ x: 0, y: 0, z: 0, heading: 0, clip: 0, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: 0, size: 1 }, 0, 0);
    } finally {
      riseT = birth; sinkY = sinkStart; anchored = false; heroWorld.copy(heroStart); root.position.copy(rootStart);
      root.visible = false; heatHaze.enabled = hazeEnabled;
      for (let i = 0; i < necks.length; i++) Object.assign(necks[i]!, scalars[i]);
      for (const [value, saved] of vectors) value.copy(saved);
    }
    // xa111: the preloaded boss waits hidden for minutes; keep its maps and buffers GPU-resident
    // (offscreen, one mesh every few frames) so its first live frame does not stall.
    stopResident = keepResident(renderer.stage.renderer, renderer.scene, camera, root, renderer.stage.composer.readBuffer);
  }
  return model;
}
