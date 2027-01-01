import { setTextureTier } from "./texture-budget";
/**
 * The one renderer (canon §20, §21.1, PB-35): kit Stage3D with rules.ts
 * TT_TIERS and TT_MSAA (canon D57: MSAA on the
 * post chain's targets, set here because the kit's composer has none);
 * NeutralToneMapping set on
 * `stage.renderer` right after construction (the kit fixes ACES; OutputPass
 * reads the renderer's value); a fixed 3/4 camera (tilt 42°, FOV 28°)
 * framed at 52.8 m, looking at z −7.55 m; a
 * Projector with no allocation per call; `renderer.info` read after the whole
 * frame (draw calls include the post passes: the kit resets info once per
 * frame and never between passes); everything disposed on dispose().
 * Budgets other than the StageTier row (swords, LOD triangles, draw-call caps,
 * sub-budgets) live in rules.ts TT_BUDGETS; this file draws, it judges nothing.
 * Owner: Lane 1 (milestone 1a).
 */
import { disposePrivate, hasMatch, releaseQuad } from "./match-resources";
import { bloomTargets, returnRendererLoans, watchContextLoss } from "./renderer-loans";
import { releaseBladeMaterials } from "./blade-cache";
import { transferFile } from "./shared-files";
import * as THREE from "three";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { OPEN_ARENA } from "../content/open-arena";
import { primeBasis } from "./basis-pool";
import { enableKtx2 } from "../kit/three/model-loader";
import { Stage3D, type StageLights } from "../kit/three/stage";
import type { Projector, Quality, ScreenPoint } from "../app/contracts";
import { CAMERA, DYNAMIC_RES, FIELD, SURVIVAL, TT_DYNAMIC_RES, TT_MSAA, TT_TIERS } from "../content/rules";
import { skipDarkLights } from "./dark-lights";
import { type PanLimits, EdgePan, bindEdgePan, type PanStatus } from "./edge-pan";
import { DynamicResolution, UltraResolution, ultraMaxDpr } from "./dynamic-resolution";

export interface RenderInfo {
  readonly drawCalls: number;
  readonly triangles: number;
  /** WEBGL_debug_renderer_info string (SwiftShader / llvmpipe runs are invalid). */
  readonly gpu: string;
  /** The pixel ratio drawn this frame (canon D57: dynamic on High and Ultra). */
  readonly pixelRatio: number;
}

/** Scene groups in draw order: ground and decals, beasts and actors, effects. */
export interface RenderLayers {
  readonly ground: THREE.Group;
  readonly actors: THREE.Group;
  readonly fx: THREE.Group;
}

/** CSS pixels reserved for HUD and Bàn Quyết; Camera B itself stays fixed. */
export interface ViewInsets {
  readonly top: number;
  readonly bottom: number;
}

export interface Renderer3D {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly quality: Quality;
  readonly project: Projector;
  /** The kit stage: bloom pass, lights, impact flash, point scale for particles. */
  readonly stage: Stage3D;
  readonly canvas: HTMLCanvasElement;
  readonly layers: RenderLayers;
  /** The whole-field fit of the last resize or inset change (canon D57: zoom blends from it toward the hero). */
  readonly fit: CameraFit;
  /** The last frame's counts; the same object every call (read it, do not keep it). */
  info(): RenderInfo;
  /** Updates the follow target or view-only edge pan before projecting DOM or applying close zoom. */
  updateCamera(dt: number, status: FollowStatus): void;
  /** Camera before DOM projection (M0A_PLAN §6.9 frame order), then draw. */
  render(dt: number, castCost?: number, opening?: boolean, sampleUltra?: boolean): void;
  readonly ultraLowered: boolean;
  resetMatchResolution(): void;
  resize(): void;
  /** Another tier (draws differently, never changes the rules, D12). */
  setQuality(quality: Quality): void;
  /** Records DOM bands (CSS px); reapplies the fixed Camera B framing. */
  setViewInsets(insets: ViewInsets): void;
  /** The bands last recorded: the word bar at the bottom, the HUD's edge at the top. */
  readonly viewInsets?: ViewInsets;
  /** Pins the pixel ratio (captures, perf runs) or, with null, hands it back to the dynamic resolution (D57). */
  pinPixelRatio(dpr: number | null): void;
  /**
   * Something drawn over the finished frame in screen space (the damage
   * numbers, hitfx.ts), after the post passes; returns its removal. Its draw
   * calls count in info().
   */
  addOverlay(overlay: Overlay, beforeHud?: boolean): () => void;
  /** Final camera, CSS layout and actor positions, before the first scene pass. */
  beforeDraw?(prepare: (width: number, height: number) => void): () => void;
  /** Prepare separate screen-space scenes before the first combat number. */
  prewarmOverlays?(): Promise<void>;
  dispose(): void;
}

/** A screen-space pass over the frame: `width` × `height` CSS px. */
export interface Overlay {
  warm?(gl: THREE.WebGLRenderer): Promise<void>;
  draw(renderer: THREE.WebGLRenderer, width: number, height: number): void;
}

// ── The fixed camera (canon §21.1) ──────────────────────────────────────────

/** The field in metres (rules.ts FIELD, canon §8.1): heart at the origin, gates north (−z), the camera south (+z). */
export const FIELD_M = {
  minX: FIELD.minXMm / 1000,
  maxX: FIELD.maxXMm / 1000,
  minZ: FIELD.minZMm / 1000,
  maxZ: FIELD.maxZMm / 1000,
} as const;

/** D48: 42°, single-lane map, 15/11. Fixed framing, independent of field bounds. */
export const VIEW = { tiltDeg: CAMERA.defaultTiltDeg, fovDeg: 28, distanceM: 52.8, lookZM: -7.55, marginNdc: 0.03, headroomM: 2.5, near: 1, far: 400 } as const;

export interface CameraFit {
  readonly tiltDeg: number;
  readonly fovDeg: number;
  readonly distanceM: number;
  readonly targetZ: number;
}

export interface FollowPoint { readonly x: number; readonly z: number }
export interface FollowBounds { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }
export interface FollowStatus extends PanStatus {
  readonly arena?: "open";
  readonly follow?: FollowPoint | null;
  readonly followReset?: boolean;
  /** Field edges in metres. */
  readonly bounds?: FollowBounds;
}

const clampFollow = (v: number, min: number, max: number): number => min > max ? (min + max) / 2 : Math.max(min, Math.min(max, v));

/** The skill lab's angle and distance (owner, 27/12/2026): skills look in a match as they did when approved.
 *  OPEN_ARENA.camera stays as it is: it is part of the rules hash and the spawn frame derives from its field. */
function frontCameraFit(originZ: number): CameraFit {
  return { tiltDeg: VIEW.tiltDeg, fovDeg: VIEW.fovDeg, distanceM: VIEW.distanceM, targetZ: originZ + VIEW.lookZM };
}

/** The defended point is 71.5% down a top-origin viewport, including at the world origin. */
export function placeFrontCamera(camera: THREE.PerspectiveCamera, origin: FollowPoint = { x: 0, z: 0 }, offset: FollowPoint = { x: 0, z: 0 }): void {
  const fit = frontCameraFit(origin.z);
  camera.fov = fit.fovDeg;
  camera.updateProjectionMatrix();
  placeCamera(camera, fit.tiltDeg, fit.distanceM, origin.x + offset.x, fit.targetZ + offset.z);
}

/** The open arena translates the same front camera to its authored formation. */
export function placeOpenArenaCamera(camera: THREE.PerspectiveCamera, offset: FollowPoint = { x: 0, z: 0 }): void {
  placeFrontCamera(camera, { x: OPEN_ARENA.hero.xMm / 1000, z: OPEN_ARENA.hero.zMm / 1000 }, offset);
}

/** Ground footprint at the fixed open tilt/FOV; Z is asymmetric about the look point. */
export function openArenaPanLimits(aspect = 16 / 9): PanLimits {
  const v = OPEN_ARENA.play.vertices, hero = OPEN_ARENA.hero;
  const fit = frontCameraFit(hero.zMm / 1000);
  const homeZ = fit.targetZ;
  const limits = followCameraBounds(fit, aspect,
  { minX: v[0].xMm / 1000, maxX: v[1].xMm / 1000, minZ: v[0].zMm / 1000, maxZ: v[2].zMm / 1000 }, 0);
  return { homeX: hero.xMm / 1000, homeZ, ...limits, stopOnRelease: true };
}

// Open survival keeps the original look-ahead, even at a corner. Only the body is bounded.
const OPEN_DEAD_ZONE = { x: .2, z: .2 };
const UNBOUNDED = { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };

/** Pure dead-zone follow in metres; bounds are the allowed look-at range. */
export function followTarget(prev: FollowPoint | null, hero: FollowPoint, dt: number, deadZone: FollowPoint, bounds: FollowBounds): FollowPoint {
  if (prev === null) return { x: clampFollow(hero.x, bounds.minX, bounds.maxX), z: clampFollow(hero.z, bounds.minZ, bounds.maxZ) };
  const targetX = hero.x > prev.x + deadZone.x / 2 ? hero.x - deadZone.x / 2 : hero.x < prev.x - deadZone.x / 2 ? hero.x + deadZone.x / 2 : prev.x;
  const targetZ = hero.z > prev.z + deadZone.z / 2 ? hero.z - deadZone.z / 2 : hero.z < prev.z - deadZone.z / 2 ? hero.z + deadZone.z / 2 : prev.z;
  const seconds = Math.max(0, dt);
  const damp = 1 - Math.exp(-seconds / 0.06);
  const dx = (clampFollow(targetX, bounds.minX, bounds.maxX) - prev.x) * damp;
  const dz = (clampFollow(targetZ, bounds.minZ, bounds.maxZ) - prev.z) * damp;
  const length = Math.hypot(dx, dz);
  const scale = length > 0 ? Math.min(1, 60 * seconds / length) : 0;
  return { x: clampFollow(prev.x + dx * scale, bounds.minX, bounds.maxX), z: clampFollow(prev.z + dz * scale, bounds.minZ, bounds.maxZ) };
}

/** Ground-plane footprint relative to the target, including perspective at the far corners. */
export function followCameraBounds(fit: CameraFit, aspect: number, field: FollowBounds, marginM = 2): FollowBounds {
  const tilt = THREE.MathUtils.degToRad(fit.tiltDeg);
  const half = Math.tan(THREE.MathUtils.degToRad(fit.fovDeg) / 2);
  const height = Math.sin(tilt) * fit.distanceM;
  const offsetZ = Math.cos(tilt) * fit.distanceM;
  const farT = height / (Math.sin(tilt) - half * Math.cos(tilt));
  const nearT = height / (Math.sin(tilt) + half * Math.cos(tilt));
  const halfWidth = farT * half * aspect;
  const north = offsetZ - farT * (Math.cos(tilt) + half * Math.sin(tilt));
  const south = offsetZ + nearT * (-Math.cos(tilt) + half * Math.sin(tilt));
  return { minX: field.minX - marginM + halfWidth, maxX: field.maxX + marginM - halfWidth, minZ: field.minZ - marginM - north, maxZ: field.maxZ + marginM - south };
}

const fitScratch = { target: new THREE.Vector3() };

/** Puts a looking-north camera `distanceM` from (0, 0, targetZ), `tiltDeg` below the horizon. */
export function placeCamera(camera: THREE.PerspectiveCamera, tiltDeg: number, distanceM: number, targetX: number, targetZ: number, targetY = 0): void {
  const tilt = THREE.MathUtils.degToRad(tiltDeg);
  camera.position.set(targetX, targetY + Math.sin(tilt) * distanceM, targetZ + Math.cos(tilt) * distanceM);
  camera.up.set(0, 1, 0);
  camera.lookAt(fitScratch.target.set(targetX, targetY, targetZ));
  camera.updateMatrixWorld(true);
}

/** Camera B has the same vertical framing at every aspect; wider displays reveal more sides. */
export function fitCamera(
  camera: THREE.PerspectiveCamera,
  aspect: number,
  options: { tiltDeg?: number; fovDeg?: number; insetTop?: number; insetBottom?: number; marginNdc?: number; headroomM?: number } = {},
): CameraFit {
  const tiltDeg = options.tiltDeg ?? VIEW.tiltDeg;
  const fovDeg = options.fovDeg ?? VIEW.fovDeg;
  camera.fov = fovDeg;
  camera.aspect = Math.max(0.1, aspect);
  camera.near = VIEW.near;
  camera.far = VIEW.far;
  camera.updateProjectionMatrix();
  placeCamera(camera, tiltDeg, VIEW.distanceM, 0, VIEW.lookZM);
  return { tiltDeg, fovDeg, distanceM: VIEW.distanceM, targetZ: VIEW.lookZM };
}

/** Projects a world point (metres) to CSS px of a `width` × `height` view; writes `out`. */
export function projectPoint(camera: THREE.Camera, width: number, height: number, x: number, y: number, z: number, out: ScreenPoint, scratch: THREE.Vector3): ScreenPoint {
  scratch.set(x, y, z).project(camera);
  out.x = (scratch.x * 0.5 + 0.5) * width;
  out.y = (-scratch.y * 0.5 + 0.5) * height;
  out.visible = scratch.z < 1 && scratch.z > -1 && scratch.x >= -1 && scratch.x <= 1 && scratch.y >= -1 && scratch.y <= 1;
  return out;
}

/** CSS px by which a disc of `radius` metres facing the camera reaches past the screen's sides or under the DOM bands; 0: all of it shows. */
export function hiddenPx(camera: THREE.PerspectiveCamera, width: number, height: number, bands: ViewInsets, at: THREE.Vector3, radius: number, scratch: THREE.Vector3): number {
  const p = scratch.copy(at).applyMatrix4(camera.matrixWorldInverse), depth = -p.z;
  if (depth <= 0) return Infinity;
  const r = radius * height / (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  p.applyMatrix4(camera.projectionMatrix);
  const x = (p.x * 0.5 + 0.5) * width, y = (0.5 - p.y * 0.5) * height;
  return Math.max(0, r - x, x + r - width) + Math.max(0, bands.top + r - y, y + r - (height - bands.bottom));
}

// ── Look of the grey box (canon §21.1: ink, dó paper, indigo mist) ──────────

/** Paper-ivory sky fill, ink-indigo ground bounce, a warm key from the south-west, a cool rim from the north. */
export const IC_LIGHTS: StageLights = {
  hemisphere: { sky: "#ece8dc", ground: "#39414f", intensity: 1.55 },
  key: { color: "#fff4e2", intensity: 2.1, position: [-18, 34, 22] },
  rims: [{ color: "#b9c7dc", intensity: 0.7, position: [6, 14, -30] }],
};

/** Indigo mist behind the field; the fog fades the far edge a little (distance mist, canon §21.1). */
export const BACKGROUND = "#b9c0c4";
// r170 adds the upsampled bloom into the scene with SRC_ALPHA, ONE.
// When OutputPass reads it next, do that addition in linear HDR before
// the same tone mapping. Keep the separate blend for masks, MSAA and FX.
function fuseBloom(stage: Stage3D): OutputPass | undefined {
  const { bloom, composer } = stage;
  if (!bloom.fsQuad) return;
  const output = composer.passes.find(p => p instanceof OutputPass);
  if (!output) return;
  const combined = new OutputPass();
  const source = "gl_FragColor = texture2D( tDiffuse, vUv );";
  const mat = combined.material;
  const sampler = "uniform sampler2D tDiffuse;";
  if (!mat.fragmentShader.includes(source) || !mat.fragmentShader.includes(sampler)) {
    combined.dispose();
    return;
  }
  mat.uniforms.tBloom = { value: bloom.renderTargetsHorizontal[0]!.texture };
  mat.fragmentShader = mat.fragmentShader
    .replace(sampler, "uniform sampler2D tDiffuse, tBloom;")
    .replace(source, source + `
      vec4 glow = texture2D(tBloom, vUv);
      gl_FragColor += glow * glow.a;`);
  let fused = false;
  const quad = bloom.fsQuad, draw = quad.render.bind(quad), render = output.render.bind(output);
  quad.render = renderer => {
    if (quad.material !== bloom.blendMaterial) return draw(renderer);
    const target = renderer.getRenderTarget();
    if (!bloom.renderToScreen && target?.samples === 0 && !target.stencilBuffer) {
      const passes = composer.passes;
      let i = passes.indexOf(bloom) + 1;
      while (i < passes.length && !passes[i]!.enabled) i++;
      if (passes[i] === output) { fused = true; return; }
    }
    fused = false;
    draw(renderer);
  };
  output.render = (...args) => {
    if (!fused) return render(...args);
    fused = false;
    combined.renderToScreen = output.renderToScreen;
    combined.render(...args);
  };
  return combined;
}

/** Bloom only for HDR light (threshold 1): emissive, additive effects. scene-dim.ts grades it while a sword skill plays, from these values and back to them. */
const BLOOM = { strength: 0.55, radius: 0.4, threshold: 1 } as const;

function gpuString(renderer: THREE.WebGLRenderer): string {
  const gl = renderer.getContext();
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  return String(ext === null ? gl.getParameter(gl.RENDERER) : gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
}

function disposeMaterial(material: THREE.Material): void {
  for (const value of Object.values(material)) if (value instanceof THREE.Texture) disposePrivate(value);
  disposePrivate(material);
}

/** Release the scene’s private resources. The stage, arena and blade cache own their shared objects. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry !== undefined) disposePrivate(mesh.geometry);
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (material === undefined) return;
    for (const one of Array.isArray(material) ? material : [material]) disposeMaterial(one);
  });
}

export function msaaSamples(quality: Quality, highMsaa?: 2): number {
  return quality === "high" && highMsaa === 2 ? 2 : TT_MSAA[quality];
}

/**
 * The renderer on `host` (a canvas, or an element that gets a full-size
 * canvas). `quality` picks the TT_TIERS row.
 */
export function createRenderer(host: HTMLElement, quality: Quality, highMsaa?: 2): Renderer3D {
  THREE.DefaultLoadingManager.setURLModifier(transferFile);
  const ownCanvas = !(host instanceof HTMLCanvasElement);
  const canvas = ownCanvas ? document.createElement("canvas") : (host as HTMLCanvasElement);
  if (ownCanvas) {
    canvas.className = "ic-gl";
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.append(canvas);
  }
  const stage = new Stage3D(canvas, {
    quality,
    // Stage3D sizes the buffers during construction and every tier change.
    tiers: {
      ...TT_TIERS,
      low: { ...TT_TIERS.low, dpr: .75 },
      medium: { ...TT_TIERS.medium, dpr: .9 },
      ultra: {
        ...TT_TIERS.ultra,
        get dpr() {
          return ultraMaxDpr(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, TT_TIERS.ultra.dpr);
        },
      },
    },
    background: BACKGROUND,
    camera: { fov: VIEW.fovDeg, near: VIEW.near, far: VIEW.far },
    exposure: 1,
    // No studio reflections: ramp-shaded placeholders, and one texture fetch less per fragment.
    environment: 0,
    lights: IC_LIGHTS,
    bloom: BLOOM,
    // MSAA belongs to the post chain. Low draws straight to the canvas.
    antialias: false,
    fit: "canvas",
  });
  let disposed = false;
  // Three r170's compileAsync polls currentProgram even after properties.dispose().
  // Stop polling when the owner leaves or a model has already been detached.
  const gl = stage.renderer;
  const stopWatching = watchContextLoss(stage);
  gl.compileAsync = async (object, camera, target) => {
    if (disposed) return object;
    const pending = gl.compile(object, camera, target);
    while (!disposed && pending.size) {
      for (const material of pending) {
        const { currentProgram } = gl.properties.get(material) as { currentProgram?: { isReady(): boolean } };
        if (!currentProgram || currentProgram.isReady()) pending.delete(material);
      }
      if (pending.size) await new Promise(resolve => setTimeout(resolve, 10));
    }
    return object;
  };
  // PB-35: the kit fixes ACES; Neutral keeps the paper and ink tones. Set before the first compile.
  skipDarkLights();
  enableKtx2("/basis/", stage.renderer);
  if (typeof Worker !== "undefined") primeBasis();
  stage.renderer.toneMapping = THREE.NeutralToneMapping;
  // canon D57: MSAA on the composer's two targets (RenderPass draws into them; bloom and OutputPass read the
  // resolved texture). A change of sample count reallocates the targets on their next use.
  const applyMsaa = (q: Quality): void => {
    const samples = msaaSamples(q, highMsaa);
    for (const target of [stage.composer.renderTarget1, stage.composer.renderTarget2]) {
      if (target.samples === samples) continue;
      target.samples = samples;
      target.dispose();
    }
  };
  applyMsaa(quality);
  // Each bloom intermediate receives a full-screen quad and never tests scene
  // depth. Only the main scene targets and actor masks need their depth buffers.
  const bloom = stage.bloom;
  let fusedOutput: OutputPass | undefined;
  if (bloom) {
    fusedOutput = fuseBloom(stage);
    for (const target of bloomTargets(bloom)) target.depthBuffer = false;
  }
  const fog = new THREE.Fog(BACKGROUND, 60, 200);
  stage.scene.fog = fog;
  const layers: RenderLayers = { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() };
  layers.ground.name = "ground";
  layers.actors.name = "actors";
  layers.fx.name = "fx";
  stage.scene.add(layers.ground, layers.actors, layers.fx);

  const edgePan = new EdgePan(canvas);
  bindEdgePan(stage.camera, edgePan);
  const gpu = gpuString(stage.renderer);
  const counts = { drawCalls: 0, triangles: 0, gpu, pixelRatio: 1 };
  const scratch = new THREE.Vector3();
  const overlays: Overlay[] = [];
  const preparations = new Set<(width: number, height: number) => void>();
  let width = 1;
  let height = 1;
  let insets: ViewInsets = { top: 0, bottom: 0 };
  let lastFit: CameraFit = { tiltDeg: VIEW.tiltDeg, fovDeg: VIEW.fovDeg, distanceM: 1, targetZ: 0 };
  let follow: FollowPoint | null = null;
  let openView = false;
  const deadZone = { x: SURVIVAL.arena.cameraDeadZoneMm.x / 1000, z: SURVIVAL.arena.cameraDeadZoneMm.z / 1000 };

  const refitOpen = (): CameraFit => {
    if (follow) {
      placeFrontCamera(stage.camera, follow);
      return frontCameraFit(follow.z);
    }
    const limits = openArenaPanLimits(width / height);
    placeOpenArenaCamera(stage.camera, { x: edgePan.state.x - limits.homeX, z: edgePan.state.z - limits.homeZ });
    return frontCameraFit(OPEN_ARENA.hero.zMm / 1000);
  };

  const refit = (): void => {
    stage.camera.aspect = width / height;
    const fit = openView ? refitOpen() : fitCamera(stage.camera, width / height, { insetTop: insets.top / height, insetBottom: insets.bottom / height });
    // Mist from just past the target to well beyond the far edge.
    fog.near = fit.distanceM + 6;
    fog.far = fit.distanceM + 140;
    lastFit = fit;
    stage.emitPointScale();
  };
  // canon D57: the pixel ratio floats on the frame pacing between the tier's floor and its DPR (the display's
  // at most); Stage3D.resize sets the tier's DPR, then this overrides it. A pinned ratio wins over both.
  let governor: DynamicResolution | UltraResolution | null = null;
  const ultra = new UltraResolution(1);
  let pinned: number | null = null;
  const deviceMax = (q: Quality): number => Math.min(TT_TIERS[q].dpr, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
  const makeGovernor = (q: Quality): void => {
    if (q === "ultra") {
      governor = ultra;
      return;
    }
    if (governor === ultra && !ultra.lowered) ultra.reset();
    const rule = TT_DYNAMIC_RES[q];
    const max = deviceMax(q);
    governor = rule !== null && max > rule.minDpr ? new DynamicResolution({ ...DYNAMIC_RES, minDpr: rule.minDpr }, max) : null;
  };
  const applyPixelRatio = (): void => {
    const dpr = pinned ?? governor?.pixelRatio ?? null;
    counts.pixelRatio = dpr ?? stage.renderer.getPixelRatio();
    if (dpr === null || dpr === stage.renderer.getPixelRatio()) return;
    // Both setters resize at the current CSS size.
    stage.renderer.setPixelRatio(dpr);
    stage.composer.setPixelRatio(dpr);
    stage.emitPointScale();
  };
  setTextureTier(quality);
  makeGovernor(quality);
  const resize = (): void => {
    if (disposed) return;
    stage.resize();
    width = stage.size.width;
    height = stage.size.height;
    if (governor === ultra) ultra.setMax(ultraMaxDpr(width, height, deviceMax("ultra")));
    applyPixelRatio();
    refit();
  };
  resize();

  const project: Projector = (x, y, z, out) => projectPoint(stage.camera, width, height, x, y, z, out, scratch);
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => resize());
  observer?.observe(ownCanvas ? host : canvas);

  return {
    scene: stage.scene,
    camera: stage.camera,
    get quality() {
      return stage.quality;
    },
    project,
    stage,
    canvas,
    layers,
    get fit() {
      return lastFit;
    },
    updateCamera: (dt, status) => {
      if (status.arena === "open") {
        const reset = !openView || status.followReset;
        if (status.follow) {
          // The first pose is exact. Freeze through menus and cap the first step after a stall.
          const step = status.enabled ? Math.min(dt, 1 / 30) : 0;
          follow = followTarget(reset ? null : follow, status.follow, step, OPEN_DEAD_ZONE, UNBOUNDED);
          edgePan.follow(follow.x, follow.z + VIEW.lookZM);
        } else {
          const limits = openArenaPanLimits(width / height);
          if (reset || follow) edgePan.home(limits);
          follow = null;
          edgePan.update(dt, status, limits);
        }
        openView = true;
        lastFit = refitOpen();
        fog.near = lastFit.distanceM + 6;
        fog.far = lastFit.distanceM + 140;
        return;
      }
      if (openView) { edgePan.home(); follow = null; openView = false; refit(); }
      if (status.follow && status.bounds) {
        follow = followTarget(status.followReset ? null : follow, status.follow, dt, deadZone, followCameraBounds(lastFit, width / height, status.bounds));
        // CameraZoom shares this origin, including when returning from its close view.
        edgePan.follow(follow.x, follow.z);
      } else {
        if (follow !== null) edgePan.home();
        follow = null;
        edgePan.update(dt, status);
      }
      placeCamera(stage.camera, lastFit.tiltDeg, lastFit.distanceM, edgePan.state.x, edgePan.state.z);
    },
    info: () => {
      // The kit resets renderer.info once per frame, so these include the post passes.
      counts.drawCalls = stage.renderer.info.render.calls;
      counts.triangles = stage.renderer.info.render.triangles;
      return counts;
    },
    get ultraLowered() { return governor === ultra && ultra.lowered; },
    resetMatchResolution() {
      ultra.reset();
      if (governor === ultra) applyPixelRatio();
    },
    render: (dt, castCost = 0, opening = false, sampleUltra = true) => {
      if (disposed) return;
      // The governor reads the frame's dt (rAF timestamps, on the display's vsync), never a clock read here: that
      // carries each frame's varying CPU before the draw, and its jitter (and the short gap after a stall) read as
      // late frames and dropped the ratio while every vsync was met. dt 0 (a redraw, a capture) is not a frame.
      // Resizing tears down the composer, bloom and each warp target together.
      if (governor !== null && pinned === null && dt > 0 && (governor !== ultra || sampleUltra)) {
        if (governor.frame(dt * 1000, castCost, opening)) applyPixelRatio();
      }
      stage.update(dt);
      for (const prepare of preparations) prepare(width, height);
      stage.render(dt);
      // Plain loop: no iterator object per frame.
      for (let k = 0; k < overlays.length; k += 1) overlays[k]!.draw(stage.renderer, width, height);
    },
    beforeDraw: prepare => {
      preparations.add(prepare);
      return () => preparations.delete(prepare);
    },
    prewarmOverlays: async () => { for (const overlay of overlays) await overlay.warm?.(stage.renderer); },
    addOverlay: (overlay, beforeHud) => {
      if (beforeHud) overlays.unshift(overlay);
      else overlays.push(overlay);
      return () => {
        const at = overlays.indexOf(overlay);
        if (at >= 0) overlays.splice(at, 1);
      };
    },
    resize,
    setQuality: (next) => {
      setTextureTier(next);
      applyMsaa(next);
      makeGovernor(next);
      const postWasOn = stage.bloom?.enabled;
      stage.setQuality(next);
      resize();
      if (postWasOn && !stage.bloom.enabled) {
        // Equal DPRs need not trigger a resize. Free only the attachments,
        // leaving the passes intact for switching back during the match.
        stage.composer.renderTarget1.dispose();
        stage.composer.renderTarget2.dispose();
        for (const target of bloomTargets(stage.bloom)) target.dispose();
      }
    },
    pinPixelRatio: (dpr) => {
      pinned = dpr;
      resize();
    },
    get viewInsets() { return insets; },
    setViewInsets: (next) => {
      insets = { top: Math.max(0, next.top), bottom: Math.max(0, next.bottom) };
      refit();
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      stopWatching();
      // EffectComposer only owns its ping-pong pair. Release bloom's
      // attachments here without disposing the shared fullscreen triangle.
      if (bloom) for (const target of bloomTargets(bloom)) target.dispose();
      preparations.clear();
      observer?.disconnect();
      edgePan.dispose();
      disposeTree(stage.scene);
      releaseBladeMaterials();
      if (hasMatch() && stage.composer.copyPass) {
        // Both OutputPass and EffectComposer dispose the same fullscreen
        // triangle. Return their materials now, leave the triangle to B.
        const copy = stage.composer.copyPass.fsQuad, dispose = copy.dispose;
        copy.dispose = () => releaseQuad(copy);
        try {
          fusedOutput?.material.dispose();
          returnRendererLoans(gl, copy);
        } finally {
          try { stage.dispose(); }
          finally { copy.dispose = dispose; }
        }
      } else {
        fusedOutput?.dispose();
        stage.dispose();
      }
      if (ownCanvas) {
        gl.forceContextLoss();
        canvas.remove();
      }
    },
  };
}
