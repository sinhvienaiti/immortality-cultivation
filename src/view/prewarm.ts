import { watchWarmResource } from "./renderer-loans";
import { beginModelReads } from "./game-assets";
import * as THREE from "three";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { Renderer3D } from "./renderer";
import { uploadSpread } from "./xiangliu-fx/preload";
import { screenLike } from "./screen-like";
import { RefractPass } from "./skills/light-sword/refract";
import { warmTextures } from "./warm-textures";
import { backstage } from "./backstage";
import { uploadAllBehind } from "./upload-behind";

interface Loads {
  active: Map<string, number>;
  revision: number;
  completed: number;
  progress?: (stage: string) => void;
}
const watchers = new Set<Loads>();
let warmingBosses = 0;
/** True while a boss warm-up links and draws behind the live game. */
export const bossWarming = (): boolean => warmingBosses > 0;
let restoreLoads: (() => void) | null = null;
// WebGLObjects registers its instance-buffer cleanup on the first mesh it
// draws. For a hidden pool that may only ever be the warm-up mesh. Keep that
// listener until the owner leaves, without retaining the snapshot hierarchy.
function retireInstance(copy: THREE.InstancedMesh, owner: THREE.InstancedMesh, signal?: AbortSignal): void {
  const geometry = copy.geometry;
  // Break the back-reference without splicing the completed snapshot.
  copy.parent = null;
  copy.clear();
  copy.morphTexture = null; // The live mesh owns the texture.
  function release() {
    owner.removeEventListener("dispose", release);
    geometry.removeEventListener("dispose", release);
    signal?.removeEventListener("abort", release);
    copy.dispose();
  }
  if (signal?.aborted) return release();
  owner.addEventListener("dispose", release);
  geometry.addEventListener("dispose", release);
  signal?.addEventListener("abort", release, { once: true });
}
/** A detached copy, a few objects a step. `originals` lists the sources in the copy's own traversal order. */
function* warmSnapshot(source: THREE.Object3D, originals: THREE.Object3D[], kept: ReadonlySet<THREE.Object3D> | null): Generator<void, THREE.Object3D, undefined> {
  let copy: THREE.Object3D;
  if (source instanceof THREE.InstancedMesh) {
    // InstancedMesh.clone copies capacity-sized arrays, only to replace them below.
    copy = new THREE.InstancedMesh(source.geometry, source.material, 0);
    THREE.Object3D.prototype.copy.call(copy, source, false);
  } else copy = source.clone(false);
  // Sprite.copy in Three r170 leaves the clone on the module-wide quad.
  if (copy instanceof THREE.Sprite && source instanceof THREE.Sprite) copy.geometry = source.geometry;
  originals.push(source);
  if (originals.length % 16 === 0) yield;
  for (const child of source.children) if (!kept || kept.has(child)) copy.add(yield* warmSnapshot(child, originals, kept));
  return copy;
}
const BOSS_ROOT = /^boss-|^xiangliu-pit$|^taotie-/;
/** The bosses' own objects with what they hang from, and every light: all a boss draw reads of the scene. */
function bossParts(scene: THREE.Scene): Set<THREE.Object3D> {
  const kept = new Set<THREE.Object3D>([scene]);
  const visit = (object: THREE.Object3D, inside: boolean): boolean => {
    const boss = inside || BOSS_ROOT.test(object.name);
    let keep = boss || object instanceof THREE.Light;
    for (const child of object.children) keep = visit(child, boss) || keep;
    if (keep) kept.add(object);
    return keep;
  };
  for (const child of scene.children) visit(child, false);
  return kept;
}

interface Linked { getUniforms(): unknown; isReady?(): boolean; readonly program?: unknown }
interface MaterialState { currentProgram?: Linked; programs?: Map<string, Linked> }
const materialsOf = (object: THREE.Object3D): THREE.Material[] => {
  const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
  return Array.isArray(material) ? material : material ? [material] : [];
};
/** Submits one object's programs for the current target, with `lighting`'s lights; its children wait their turn. */
function submit(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null, object: THREE.Object3D, camera: THREE.Camera, lighting: THREE.Scene): void {
  const previous = gl.getRenderTarget(), children = object.children;
  try { gl.setRenderTarget(target); object.children = []; gl.compile(object, camera, lighting); }
  finally { object.children = children; gl.setRenderTarget(previous); }
}
/** submit() for a list behind the live game, a few new programs a frame. */
function* submitSteps<T>(gl: THREE.WebGLRenderer, items: Iterable<T>, job: (item: T) => void, signal?: AbortSignal): Generator<"frame" | void, void, undefined> {
  const count = (): number => gl.info?.programs?.length ?? 0;
  for (const item of items) {
    while (!backstage.canSend && !signal?.aborted) yield "frame";
    if (signal?.aborted) return;
    const before = count();
    job(item); backstage.charge(Math.max(0, count() - before));
    yield;
  }
}
/** Reads every program's uniforms once its link is over. Asked earlier, or on first use, the page waits for the GPU process. */
async function settlePrograms(gl: THREE.WebGLRenderer, materials: Iterable<THREE.Material>, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return;
  const programs = new Set<Linked>();
  for (const material of materials) {
    const { programs: linked, currentProgram } = gl.properties.get(material) as MaterialState;
    if (linked?.size) for (const program of linked.values()) programs.add(program); else if (currentProgram) programs.add(currentProgram);
  }
  // A match left meanwhile frees its programs; three then clears `program`, and the link never reports an end.
  const gone = (program: Linked): boolean => program.isReady !== undefined && program.program === undefined;
  const frame = (): Promise<void> => new Promise(resolve => requestAnimationFrame(() => resolve()));
  for (const program of programs) while (!signal?.aborted && !gone(program) && program.isReady && !program.isReady()) await frame();
  // The first question waits for everything sent before it (13 to 27 ms after a burst of uploads and links):
  // let the GPU finish that, then ask at the head of a slice, several programs together.
  if (signal?.aborted) return;
  await fence(gl.getContext() as WebGL2RenderingContext, frame, signal);
  await backstage.steps((function* () { for (const program of programs) { if (!signal?.aborted && !gone(program)) program.getUniforms(); yield; } })(), true);
}
/** Links a hidden group's programs behind the live game, as the game will draw it. Nothing is shown meanwhile. */
export async function linkBehind(view: Renderer3D, group: THREE.Object3D, signal?: AbortSignal): Promise<void> {
  const { renderer: gl, composer, bloom } = view.stage;
  // Node presenter tests and non-WebGL hosts have no programs to link.
  if (signal?.aborted || !(gl instanceof THREE.WebGLRenderer)) return;
  const first = new Map<THREE.Material, THREE.Object3D>();
  group.traverse(object => { for (const material of materialsOf(object)) if (!first.has(material)) first.set(material, object); });
  const target = composer && bloom?.enabled !== false ? composer.readBuffer : null;
  await backstage.steps(submitSteps(gl, new Set(first.values()), object => submit(gl, target, object, view.camera, view.scene), signal));
  await settlePrograms(gl, first.keys(), signal);
}
function watchLoads(progress?: Loads["progress"]): { loads: Loads; stop(): void } {
  const loads: Loads = { active: new Map(), revision: 0, completed: 0, progress };
  if (watchers.size === 0) {
    const manager = THREE.DefaultLoadingManager, start = manager.itemStart, end = manager.itemEnd;
    manager.itemStart = url => {
      for (const w of watchers) { w.active.set(url, (w.active.get(url) ?? 0) + 1); w.revision++; }
      start.call(manager, url);
    };
    manager.itemEnd = url => {
      for (const w of watchers) {
        const n = w.active.get(url) ?? 0;
        if (n > 1) w.active.set(url, n - 1); else w.active.delete(url);
        if (n) w.progress?.("Loading assets · " + ++w.completed + " complete");
        w.revision++;
      }
      end.call(manager, url);
    };
    restoreLoads = () => { manager.itemStart = start; manager.itemEnd = end; };
  }
  watchers.add(loads);
  return { loads, stop: () => { watchers.delete(loads); if (!watchers.size) { restoreLoads?.(); restoreLoads = null; } } };
}

// The forge kits are lazy modules with their own RefractPass classes, separate from RefractShare.
type Refraction = Pick<RefractPass, "target" | "scene" | "camera" | "material">;
function isRefraction(pass: Pass): pass is Pass & Refraction {
  return "target" in pass && pass.target instanceof THREE.WebGLRenderTarget &&
    "scene" in pass && pass.scene instanceof THREE.Scene && "camera" in pass && pass.camera instanceof THREE.PerspectiveCamera &&
    "material" in pass && pass.material instanceof THREE.ShaderMaterial;
}

/** Three chooses the output program synchronously. Never hold a framebuffer across the link wait. */
function compileAt(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null, object: THREE.Object3D, camera: THREE.Camera, scene?: THREE.Scene) {
  const previous = gl.getRenderTarget();
  try {
    gl.setRenderTarget(target);
    return gl.compileAsync(object, camera, scene);
  } finally { gl.setRenderTarget(previous); }
}

/** Also used for a late rig, which can miss the match's scene snapshot. Three shares equal program keys across materials. */
export async function warmSkill(view: Renderer3D, group: THREE.Object3D, passes: readonly Pass[] = [], signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return;
  const { renderer: gl, composer, bloom } = view.stage;
  // A presenter host without a post chain has no render targets to switch.
  if (!composer) { await gl.compileAsync(group, view.camera, view.scene); return; }
  const post = bloom.enabled;
  const jobs: Promise<unknown>[] = [compileAt(gl, post ? composer.readBuffer : null, group, view.camera, view.scene)];
  if (post) for (const pass of new Set(passes)) {
    if (!composer.passes.includes(pass) || !isRefraction(pass)) continue;
    jobs.push(warmRefraction(gl, pass, signal));
    // Like FullScreenQuad, this mesh has no lights and writes to the buffer before bloom.
    jobs.push(compileAt(gl, composer.writeBuffer, new THREE.Mesh(undefined, pass.material), new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)));
  }
  await Promise.all(jobs);
}

/** warmSkill for a boss's attack group, in the shared slice. */
export async function warmSkillBehind(view: Renderer3D, group: THREE.Object3D, passes: readonly Pass[] = [], signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return;
  const { renderer: gl, composer, bloom } = view.stage;
  await linkBehind(view, group, signal);
  if (signal?.aborted || !composer || !bloom.enabled) return;
  for (const pass of new Set(passes)) {
    if (!composer.passes.includes(pass) || !isRefraction(pass)) continue;
    const warps: THREE.Object3D[] = [], quad = new THREE.Mesh(undefined, pass.material);
    pass.scene.traverse(object => { if (materialsOf(object).length) warps.push(object); });
    await backstage.steps(submitSteps(gl, warps, object => submit(gl, pass.target, object, pass.camera, pass.scene), signal));
    await backstage.run(() => !signal?.aborted && submit(gl, composer.writeBuffer, quad, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), new THREE.Scene()));
    await settlePrograms(gl, [...warps.flatMap(materialsOf), pass.material], signal);
    await backstage.run(() => !signal?.aborted && drawWarps(gl, pass));
  }
}

/** Links and draws the refraction pass's warp meshes, hidden and empty ones too, into its own target. */
async function warmRefraction(gl: THREE.WebGLRenderer, pass: Refraction, signal?: AbortSignal): Promise<void> {
  if (typeof gl.compileAsync === "function") await compileAt(gl, pass.target, pass.scene, pass.camera);
  if (!signal?.aborted && !gl.getContext?.()?.isContextLost?.()) drawWarps(gl, pass);
}
function drawWarps(gl: THREE.WebGLRenderer, pass: Refraction): void {
  const previous = gl.getRenderTarget();
  try { gl.setRenderTarget(pass.target); revealWarps(pass, () => gl.render(pass.scene, pass.camera)); }
  finally { gl.setRenderTarget(previous); }
}

/** Three picks a program by the scene's lights only for these (WebGLRenderer's materialNeedsLights). */
function needsLights(m: THREE.Material): boolean {
  return m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshToonMaterial || m instanceof THREE.MeshPhongMaterial ||
    m instanceof THREE.MeshStandardMaterial || m instanceof THREE.ShadowMaterial || (m instanceof THREE.ShaderMaterial && m.lights);
}
/** Death fades reach only the bodies, not the attack groups. */
function isBoss(object: THREE.Object3D): boolean {
  for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) if (parent.name.startsWith("boss-model-")) return true;
  return false;
}
/** finish() without the wait: the page looks again each frame until the GPU has done all it was given. */
async function fence(gl: WebGL2RenderingContext, frame: () => Promise<void>, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return;
  const sync = typeof gl.fenceSync === "function" ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
  if (!sync) { gl.finish?.(); return; }
  gl.flush();
  try { do await frame(); while (!signal?.aborted && !gl.isContextLost() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED); }
  finally { gl.deleteSync(sync); }
}

function revealWarps(pass: Refraction, draw: () => void): void {
  const undo: (() => void)[] = [];
  pass.scene.traverse(object => {
    const { visible, frustumCulled } = object;
    undo.push(() => { object.visible = visible; object.frustumCulled = frustumCulled; });
    object.visible = true; object.frustumCulled = false;
    if (object instanceof THREE.InstancedMesh) { const { count } = object; undo.push(() => { object.count = count; }); object.count = Math.max(1, count); }
    const geometry = (object as THREE.Mesh).geometry;
    if (geometry instanceof THREE.InstancedBufferGeometry) { const { instanceCount } = geometry; undo.push(() => { geometry.instanceCount = instanceCount; }); geometry.instanceCount = Math.max(1, instanceCount); }
  });
  try { draw(); }
  finally { for (const back of undo.reverse()) back(); }
}

// A loadout changes no lights. Keep only the new drawables and their parents,
// plus all light paths. Weak keys cannot hold a retired view or pass alive.
const prepared = new WeakMap<THREE.Scene, WeakSet<object>>();
function changedParts(scene: THREE.Scene, previous: WeakSet<object>): Set<THREE.Object3D> {
  const kept = new Set<THREE.Object3D>([scene]);
  scene.traverse(object => {
    if (!(object instanceof THREE.Light)) {
      const mesh = object as THREE.Mesh;
      if (!mesh.material || (previous.has(object) && previous.has(mesh.geometry) &&
          materialsOf(object).every(m => previous.has(m)))) return;
    }
    for (let parent: THREE.Object3D | null = object; parent && !kept.has(parent); parent = parent.parent) kept.add(parent);
  });
  return kept;
}

/** Track the match's chained model/image requests before constructing its presenters. */
export function beginSceneWarmup(view: Renderer3D, bossOnly = false, progress?: Loads["progress"], signal?: AbortSignal, mode?: "loadout"): (() => Promise<void>) | null {
  const gl = view.stage?.renderer;
  // Node presenter tests and non-WebGL hosts have no GPU work to prepare.
  if (!(gl instanceof THREE.WebGLRenderer) || typeof requestAnimationFrame === "undefined") return null;
  const sliced = bossOnly || mode === "loadout";
  const prior = mode === "loadout" ? prepared.get(view.scene) : undefined;
  const watch = watchLoads(progress);
  const release = bossOnly ? undefined : beginModelReads(view);
  if (release) signal?.addEventListener("abort", release, { once: true });
  // Leaving the pace card can dispose the scene before its warm function runs.
  signal?.addEventListener("abort", watch.stop, { once: true });
  const needed = (object: THREE.Object3D): boolean => {
    if (!bossOnly) return true;
    for (let p: THREE.Object3D | null = object; p; p = p.parent) if (BOSS_ROOT.test(p.name)) return true;
    return false;
  };
  const frame = (): Promise<void> => new Promise(resolve => requestAnimationFrame(() => resolve()));
  // Behind the live game every part takes turns in the shared slice; under the loading screen it runs on.
  const turn = async (): Promise<void> => {
    if (sliced) await backstage.turn();
    signal?.throwIfAborted();
  };
  // A spent loading slice must wait for rAF. scheduler.yield() can resume
  // repeatedly in the same frame, even during the extra rest after a slow upload.
  // `draws`: what an item costs the GPU, in full-size draws.
  const spread = <T>(items: Iterable<T>, job: (item: T) => void, draws: (item: T) => number): Promise<unknown> => sliced
    ? backstage.steps((function* () { for (const item of items) { while (!backstage.canSend) { signal?.throwIfAborted(); yield "frame"; } signal?.throwIfAborted(); job(item); backstage.charge(draws(item)); yield; } })())
    : uploadSpread(items, job, frame);
  const parts = <T>(list: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
  return async () => {
    if (bossOnly) warmingBosses++;
    try {
      if (signal?.aborted) return;
      // GLTF completion may start image loads and presenter completion may start presence art.
      let settled = 0, last = -1;
      while (settled < 3) {
        await frame();
        if (signal?.aborted) return;
        settled = watch.loads.active.size === 0 && watch.loads.revision === last && !gl.getContext().isContextLost?.() ? settled + 1 : 0;
        last = watch.loads.revision;
      }
      await turn();
      progress?.("Uploading textures");
      const textures = new Set<THREE.Texture>();
      const materials = new Set<THREE.Material>();
      const slicedTextures = new Set<THREE.Texture>();
      const take = (value: unknown, into = textures): void => { if (value instanceof THREE.Texture) into.add(value); };
      const read = (object: THREE.Object3D): void => {
        const material = (object as THREE.Mesh).material;
        const into = !sliced && object.parent?.userData.warmInSlices ? slicedTextures : textures;
        for (const m of Array.isArray(material) ? material : material ? [material] : []) {
          materials.add(m);
          for (const value of Object.values(m)) take(value, into);
          if (m instanceof THREE.ShaderMaterial) for (const uniform of Object.values(m.uniforms)) take(uniform.value, into);
        }
      };
      const kept = bossOnly ? bossParts(view.scene) : prior ? changedParts(view.scene, prior) : null;
      // Low draws directly. Do not allocate offscreen attachments for
      // passes it never runs, or mark them warm for a later higher tier.
      const pendingPasses = view.stage.bloom?.enabled === false ? [] : view.stage.composer.passes.filter(pass => !prior?.has(pass));
      if (kept) { for (const object of kept) if (needed(object)) read(object); } else view.scene.traverse(read);
      // The sword skills' refraction draws its own scene (skills/light-sword/refract.ts).
      // A background boss load can overlap a pick. A retired skill owns its warp target;
      // reusing that pass here would allocate its texture again after disposal.
      const refractions = bossOnly ? [] : pendingPasses.filter(pass => pass instanceof RefractPass);
      for (const pass of refractions) pass.scene.traverse(read);
      const passes = pendingPasses.flatMap(pass => {
        if (bossOnly && isRefraction(pass)) return [];
        const material: unknown = (pass as { material?: unknown }).material;
        return material instanceof THREE.ShaderMaterial ? [{ pass, material }] : [];
      });
      for (const { material } of passes) for (const uniform of Object.values(material.uniforms)) take(uniform.value);
      if (!prior) { take(view.scene.background); take(view.scene.environment); }
      // Chrome can defer PNG/JPEG decode until texSubImage2D, blocking the first skill frame.
      // Shader compilation only reads material and texture descriptors. Start uploads
      // on the same turn and join both before the first real offscreen draw.
      const parallel = typeof gl.compileAsync === "function" && gl.extensions.has("KHR_parallel_shader_compile");
      let uploads: Promise<void> | undefined;
      const uploadScene = async () => {
        // Both inputs are unique. Only a rest after the last texture also
        // separates edge batches. A mid-batch rest cannot pay for that gap.
        let restedAt = -1, size = textures.size;
        const rest = (completed: number) => { restedAt = completed; return frame(); };
        await warmTextures(gl, textures, rest, signal);
        for (const batch of parts([...slicedTextures].filter(t => !textures.has(t)), 8)) {
          if (restedAt !== size) await frame();
          if (signal?.aborted) return;
          restedAt = -1;
          size = batch.length;
          await warmTextures(gl, batch, rest, signal);
        }
      };
      if (parallel && !sliced) uploads = uploadScene();
      else if (sliced) await uploadAllBehind(gl, textures, backstage, signal);
      else await uploadScene();

      if (signal?.aborted) return;
      // A detached clone shares the actual geometry/materials while revealing hidden FX only offscreen.
      progress?.("Preparing the scene");
      const originals: THREE.Object3D[] = [], copying = warmSnapshot(view.scene, originals, kept);
      let scene: THREE.Scene;
      if (sliced) scene = await backstage.steps(copying) as THREE.Scene;
      else { let step = copying.next(); while (!step.done) step = copying.next(); scene = step.value as THREE.Scene; }
      await turn();
      const lights: boolean[] = [];
      originals.forEach(object => {
        if (!(object instanceof THREE.Light)) return;
        let visible = true;
        for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) visible &&= parent.visible;
        lights.push(visible);
      });
      let light = 0, index = 0;
      const draws: THREE.Object3D[] = [];
      const masks = new Map<THREE.Object3D, number>();
      const instances = new Map<THREE.InstancedMesh, THREE.InstancedMesh>();
      const empty = new Map<THREE.BufferGeometry, { start: number; count: number; instances?: number }>();
      scene.traverse(object => {
        const source = originals[index++];
        object.visible = object instanceof THREE.Light ? lights[light++] ?? false : true;
        if ((object as THREE.Mesh).material) {
          if (!needed(object)) {
            // Three r170 compileAsync traverses even layer-masked meshes. Keep the
            // detached hierarchy and lights, but never poll a disposed skill program.
            object.layers.mask = 0;
            (object as THREE.Mesh).material = [];
            return;
          }
          draws.push(object); masks.set(object, object.layers.mask); object.layers.mask = 0;
        }
        if (object instanceof THREE.Sprite || object instanceof THREE.Line || object instanceof THREE.Points) object.frustumCulled = false;
        if (object instanceof THREE.InstancedMesh && source instanceof THREE.InstancedMesh) {
          instances.set(object, source);
          watchWarmResource(gl, object);
          object.instanceMatrix = source.instanceMatrix; object.instanceColor = source.instanceColor; object.morphTexture = source.morphTexture;
          object.count = Math.max(1, object.count);
        }
        if (object instanceof THREE.Mesh) {
          object.frustumCulled = false;
          const geometry = object.geometry as THREE.BufferGeometry;
          // Empty pools must issue a real draw to prepare the driver's render pipeline too.
          if (geometry.drawRange.count === 0 || (geometry instanceof THREE.InstancedBufferGeometry && geometry.instanceCount === 0)) {
            empty.set(geometry, { ...geometry.drawRange, ...(geometry instanceof THREE.InstancedBufferGeometry ? { instances: geometry.instanceCount } : {}) });
          }
        }
      });
      // Metal specializes pipelines for attachment format/sample count. Match the real RenderPass target.
      const target = view.stage.bloom?.enabled === false ? screenLike(gl) : view.stage.composer.readBuffer.clone(), previous = gl.getRenderTarget();
      // Use the real pixel workload: a tiny target links shaders but does not touch the texture pages
      // and driver render paths that the first full-size boss draw needs.
      try {
        const compilePass = (quad: THREE.Mesh, camera: THREE.Camera): Promise<THREE.Object3D> => {
          if (parallel) return gl.compileAsync(quad, camera);
          gl.compile(quad, camera);
          return frame().then(() => quad);
        };
        // Submit the hidden parts of each forge cast together. In particular, the selves and
        // their ghosts need their bone textures resident together at release. Keep every mesh
        // and both light states, without traversing and clearing the full scene per part.
        const casts = new Map<THREE.Object3D, THREE.Object3D[]>();
        const edgeDraws: THREE.Object3D[] = [];
        const singles = draws.filter(object => {
          if (!sliced && object.parent?.userData.warmInSlices) { edgeDraws.push(object); return false; }
          for (let root = object.parent; root; root = root.parent) {
            if (!root.name.startsWith("forge-") && root.name !== "mirror-selves" && root.name !== "taotie-films") continue;
            const batch = casts.get(root);
            if (batch) batch.push(object); else casts.set(root, [object]);
            return false;
          }
          return true;
        });
        // Traversing the full scene and clearing an HDR target for each tiny
        // pool dominates startup. Batch ordinary meshes, preserving boss fades.
        const individual: THREE.Object3D[] = [];
        // Behind the live game a whole attack group in one draw would hold the GPU past the frame.
        const batches = sliced ? [...casts.values()].flatMap(list => parts(list, 12)) : [...casts.values()];
        let batch: THREE.Object3D[] = [];
        for (const object of singles) {
          let root = object.parent;
          while (root && !root.name.startsWith("boss-model-")) root = root.parent;
          if (root || bossOnly || singles.length < 16) { individual.push(object); continue; }
          if (batch.length === 0) batches.push(batch);
          batch.push(object);
          if (batch.length === 16) batch = [];
        }
        const drawTogether = (batch: readonly THREE.Object3D[]): void => {
          signal?.throwIfAborted();
          const visibility = new Map<THREE.Material, boolean>();
          gl.setRenderTarget(target);
          try {
            for (const object of batch) {
              object.layers.mask = masks.get(object)!;
              const material = (object as THREE.Mesh).material;
              for (const m of Array.isArray(material) ? material : [material]) {
                if (!visibility.has(m)) visibility.set(m, m.visible);
                m.visible = true;
              }
              const geometry = (object as THREE.Mesh).geometry;
              if (empty.has(geometry)) {
                geometry.setDrawRange(0, Infinity);
                if (geometry instanceof THREE.InstancedBufferGeometry) geometry.instanceCount = Math.max(1, geometry.instanceCount);
              }
            }
            gl.render(scene, view.camera);
          } finally {
            for (const [material, visible] of visibility) material.visible = visible;
            for (const object of batch) {
              object.layers.mask = 0;
              const geometry = (object as THREE.Mesh).geometry, state = empty.get(geometry);
              if (state) {
                geometry.setDrawRange(state.start, state.count);
                if (geometry instanceof THREE.InstancedBufferGeometry) geometry.instanceCount = state.instances!;
              }
            }
            gl.setRenderTarget(previous);
          }
        };
        // `lit`: a second state of the scene's lights. The bosses' unlit layers keep the program of the first one, so only
        // what reads the lights is prepared again, and the solid parts the death fade makes three look up anew.
        const warmScene = async (lit = false): Promise<void> => {
          const again = (object: THREE.Object3D): boolean => !lit || !sliced || materialsOf(object).some(m => needsLights(m) || (isBoss(object) && !m.transparent));
          progress?.("Compiling shaders");
          if (sliced) {
            await backstage.steps(submitSteps(gl, draws.filter(again), object => {
              signal?.throwIfAborted();
              submit(gl, target, object, view.camera, scene);
              // The death fade makes the opaque surfaces transparent: link that program beside the first, not at its draw.
              const solid = isBoss(object) ? materialsOf(object).filter(m => !m.transparent) : [];
              if (!solid.length) return;
              for (const m of solid) { m.transparent = true; m.needsUpdate = true; }
              try { submit(gl, target, object, view.camera, scene); }
              finally { for (const m of solid) { m.transparent = false; m.needsUpdate = true; } }
            }));
          } else if (parallel) {
            gl.setRenderTarget(target);
            let compiled: Promise<THREE.Object3D>;
            try { compiled = gl.compileAsync(scene, view.camera); }
            finally { gl.setRenderTarget(previous); }
            await Promise.all([compiled, uploads]);
            signal?.throwIfAborted();
            uploads = undefined;
          } else {
            // Keep each drawable's material group and the scene's lights together.
            await uploadSpread(draws, object => {
              signal?.throwIfAborted();
              const children = object.children;
              const material = (object as THREE.Mesh).material;
              const list = Array.isArray(material) ? material : [material];
              const shown = list.map(m => m.visible);
              gl.setRenderTarget(target);
              try { for (const m of list) m.visible = true; object.children = []; gl.compile(object, view.camera, scene); }
              finally { list.forEach((m, i) => { m.visible = shown[i]!; }); object.children = children; gl.setRenderTarget(previous); }
            }, frame);
          }
          if (sliced) await settlePrograms(gl, materials, signal);
          else await uploadSpread(materials, material => {
            signal?.throwIfAborted();
            const state = gl.properties.get(material) as MaterialState;
            // A material can own several linked programs (lighting, fade, output target).
            // Resolve every cached variant while loading, not just the last selected one.
            if (state.programs?.size) for (const program of state.programs.values()) program.getUniforms();
            else state.currentProgram?.getUniforms();
          }, frame);
          // Only the synchronous loading draw reveals empty pools; no live rAF can observe changed ranges.
          progress?.("Preparing effects");
          // First draw creates the real vertex/index buffers and Metal pipelines.
          // Later light variants reuse the buffers and only need the lit meshes.
          for (const batch of parts(edgeDraws.filter(o => !lit || materialsOf(o).some(needsLights)), 6)) {
            await frame();
            drawTogether(batch);
          }
          await spread(batches.map(list => list.filter(again)).filter(list => list.length), drawTogether, list => Math.ceil(list.length / 4));
          await spread(individual.filter(again), object => {
            signal?.throwIfAborted();
            const geometry = (object as THREE.Mesh).geometry;
            const material = (object as THREE.Mesh).material;
            const list = Array.isArray(material) ? material : [material];
            const shown = list.map(m => m.visible);
            const transparent = list.map(m => m.transparent), boss = isBoss(object);
            const state = empty.get(geometry);
            gl.setRenderTarget(target);
            try {
              object.layers.mask = masks.get(object)!;
              for (const m of list) m.visible = true;
              if (state) {
                geometry.setDrawRange(0, Infinity);
                if (geometry instanceof THREE.InstancedBufferGeometry) geometry.instanceCount = Math.max(1, geometry.instanceCount);
              }
              gl.render(scene, view.camera);
              // Boss death fades switch opaque surfaces (including outlines) to
              // transparent. Prepare that existing program while the scene is offscreen.
              if (boss && transparent.some(value => !value)) {
                for (const m of list) if (!m.transparent) { m.transparent = true; m.needsUpdate = true; }
                gl.render(scene, view.camera);
              }
            } finally {
              list.forEach((m, i) => {
                m.visible = shown[i]!;
                if (m.transparent !== transparent[i]) { m.transparent = transparent[i]!; m.needsUpdate = true; }
              });
              object.layers.mask = 0;
              if (state) {
                geometry.setDrawRange(state.start, state.count);
                if (geometry instanceof THREE.InstancedBufferGeometry) geometry.instanceCount = state.instances!;
              }
              gl.setRenderTarget(previous);
            }
          }, object => isBoss(object) && materialsOf(object).some(m => !m.transparent) ? 2 : 1);
        };
        if (sliced) {
          // Nothing in the copy moves: one matrix pass serves every draw.
          await turn();
          scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false;
        }
        await warmScene();
        signal?.throwIfAborted();
        // Combat hides the ward and hero presence lights; cleanup restores them. Prepare
        // both light counts offscreen; otherwise the first cast or result frame
        // relinks scene materials. Only the detached snapshot is changed.
        const idleLights = ["open-ward-warm", "open-ward-teal"]
          .map(name => scene.getObjectByName(name))
          .filter((object): object is THREE.Light => object instanceof THREE.Light);
        scene.getObjectByName("player")?.getObjectByName("fx-presence-kit")?.traverse(object => {
          if (object instanceof THREE.Light) idleLights.push(object);
        });
        if (idleLights.length) {
          // Preparation can precede the first presenter update, so the initial
          // snapshot can be mixed while models settle. Prepare both stable states.
          const initial = idleLights.map(light => light.visible);
          for (const visible of [false, true]) {
            if (initial.every(value => value === visible)) continue;
            for (const light of idleLights) light.visible = visible;
            await warmScene(true);
            signal?.throwIfAborted();
          }
        }
        // Individual draws link programs, but never make the whole boss working set resident
        // together. Submit its complete first-use workload offscreen before the loading fence.
        progress?.("Finishing the scene");
        const bossDraws = draws.filter(object => {
          for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) {
            if (parent.name === "boss-model-xiangliu") return true;
          }
          return false;
        });
        if (sliced) await spread(parts(bossDraws, 32), drawTogether, () => 12);
        else if (bossDraws.length) drawTogether(bossDraws);
        // The pass programs below are asked for their uniforms: not while the GPU still has all of this to draw.
        if (sliced) await fence(gl.getContext() as WebGL2RenderingContext, frame, signal);
        for (const [object, mask] of masks) object.layers.mask = mask;
        // Disabled ShaderPasses (boss haze, impact optics) do not belong to the main scene.
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const geometry = new THREE.PlaneGeometry(2, 2), write = target.clone();
        watchWarmResource(gl, geometry);
        try {
          for (const { pass, material } of passes) {
            await turn();
            // Forge always precedes bloom. warmSkill has already linked its HDR program.
            const forge = isRefraction(pass) && !(pass instanceof RefractPass) && view.stage.bloom?.enabled;
            const quad = new THREE.Mesh(geometry, material);
            if (!forge && sliced) {
              // Both variants below, submitted together and read once they are linked.
              for (const output of [target, null]) {
                try { gl.setRenderTarget(output); gl.compile(quad, camera); } finally { gl.setRenderTarget(previous); }
              }
              await settlePrograms(gl, [material], signal);
              await turn();
            } else if (!forge) {
              gl.setRenderTarget(target);
              let compiled: Promise<THREE.Object3D>;
              try { compiled = compilePass(quad, camera); }
              finally { gl.setRenderTarget(previous); }
              await compiled;
              signal?.throwIfAborted();
              const state = gl.properties.get(material) as {
                currentProgram?: { getUniforms(): unknown };
                programs?: Map<string, { getUniforms(): unknown }>;
              };
              // A material can own several linked programs (lighting, fade, output target).
              // Resolve every cached variant while loading, not just the last selected one.
              if (state.programs?.size) for (const program of state.programs.values()) program.getUniforms();
              else state.currentProgram?.getUniforms();
              // A disabled trailing pass can become the composer's final screen pass.
              // Three keys that program by output color space: warming only the HDR
              // target leaves the first real impact to link its sRGB variant in battle.
              gl.setRenderTarget(null);
              let screenCompiled: Promise<THREE.Object3D>;
              try { screenCompiled = compilePass(quad, camera); }
              finally { gl.setRenderTarget(previous); }
              await screenCompiled;
              signal?.throwIfAborted();
              state.currentProgram?.getUniforms();
            }
            gl.setRenderTarget(target);
            // Use the pass's actual fullscreen geometry, HDR input and render state. A replacement
            // plane with a null sampler only links GLSL; it can miss Metal's first-use pipeline.
            if (typeof pass.render === "function") {
              const screen = pass.renderToScreen;
              const uniforms = Object.values(material.uniforms).map(uniform => ({ uniform, value: uniform.value as unknown }));
              try {
                pass.renderToScreen = false;
                const draw = () => pass.render(gl, write, target, 0, false);
                // Exercise the transition from writing the warp buffer to sampling it in the same frame.
                if (forge) revealWarps(pass, draw); else draw();
              }
              finally {
                gl.setRenderTarget(previous);
                pass.renderToScreen = screen;
                for (const { uniform, value } of uniforms) uniform.value = value;
              }
            } else gl.render(new THREE.Mesh(geometry, material), camera);
          }
        } finally { geometry.dispose(); write.dispose(); }
        for (const pass of refractions) {
          if (signal?.aborted) return;
          await warmRefraction(gl, pass, signal);
        }
      } finally {
        if (!signal?.aborted) gl.setRenderTarget(previous);
        target.dispose();
        scene.traverse(object => {
          if (object instanceof THREE.InstancedMesh && !instances.has(object)) object.dispose();
          if (object instanceof THREE.DirectionalLight || object instanceof THREE.SpotLight || object instanceof THREE.PointLight) object.shadow.dispose();
        });
        for (const [copy, owner] of instances) retireInstance(copy, owner, signal);
      }
      if (signal?.aborted) return;
      if (!bossOnly) await view.prewarmOverlays?.();
      if (signal?.aborted) return;
      // Finish the initial draws while the loading gate is still up. Metal may defer pipeline creation
      // beyond shader linking; this fence is never used by the live frame loop.
      if (sliced) await fence(gl.getContext() as WebGL2RenderingContext, frame, signal);
      else gl.getContext().finish();
      if (!bossOnly && !signal?.aborted) {
        const seen = prior ?? new WeakSet<object>();
        for (const object of originals) {
          const mesh = object as THREE.Mesh;
          if (!mesh.geometry) continue;
          seen.add(object); seen.add(mesh.geometry);
          for (const material of materialsOf(object)) seen.add(material);
        }
        for (const pass of pendingPasses) seen.add(pass);
        prepared.set(view.scene, seen);
      }
    } finally {
      if (bossOnly) warmingBosses--;
      if (release) { release(); signal?.removeEventListener("abort", release); }
      signal?.removeEventListener("abort", watch.stop);
      watch.stop();
    }
  };
}
