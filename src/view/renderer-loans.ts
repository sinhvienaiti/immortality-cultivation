import * as T from "three";
import type { Stage3D } from "../kit/three/stage";
import type { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { sharedResources, quadGeometry } from "./match-resources";

// r170 uses one self-removing callback per context and resource kind.
// Learn the exact functions on fresh objects used ONLY by this
// renderer. Never guess by name, listener position, or resource UUID.
type Target = NonNullable<Parameters<T.WebGLRenderer["setRenderTarget"]>[0]>;
type Loan = T.Material | T.Texture | T.BufferGeometry | T.InstancedMesh | Target;
type Listener = (event: { type: "dispose"; target: Loan }) => void;

function registration(sample: Loan, use: () => void): Listener | undefined {
  const found = new Set<Listener>();
  const add = sample.addEventListener;
  sample.addEventListener = function (type: string, listener: Listener) {
    if (type === "dispose") found.add(listener);
    Reflect.apply(add, sample, [type, listener]);
  } as typeof add;
  try { use(); }
  finally { sample.dispose(); }
  return found.size === 1 ? found.values().next().value : undefined;
}

// Overlay sheets and geometry live outside the stage tree too.
// Detached warm-up meshes share attributes with live meshes. They may be
// the only users, and a loss can occur between two warm-up draws.
const detached = new WeakMap<T.WebGLRenderer, Set<WeakRef<Loan>>>();
export function watchWarmResource(gl: T.WebGLRenderer, item: T.InstancedMesh | T.BufferGeometry | T.Texture): void {
  const items = detached.get(gl);
  if (items) track(items, item);
}

// Keep the cleanup callback independent of the renderer and its scene.
function track(items: Set<WeakRef<Loan>>, item: T.InstancedMesh | T.BufferGeometry | T.Texture | Target, seen?: WeakSet<Loan>): void {
  seen?.add(item);
  const ref = new WeakRef(item);
  items.add(ref);
  const events: T.EventDispatcher<{ dispose: {} }> = item;
  const done = () => {
    seen?.delete(item);
    items.delete(ref);
    events.removeEventListener("dispose", done);
  };
  events.addEventListener("dispose", done);
}

// initGLContext replaces these four closures, but leaves the old ones
// subscribed. onMaterialDispose instead reads the current properties.
function generation(gl: T.WebGLRenderer) {
  const mesh = new T.InstancedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ visible: false }), 0);
  mesh.frustumCulled = false;
  let instance: Listener | undefined;
  const geometry = registration(mesh.geometry, () => {
    instance = registration(mesh, () => {
      const clear = gl.autoClear;
      gl.autoClear = false;
      try { gl.render(mesh, new T.Camera()); }
      finally { gl.autoClear = clear; }
    });
  });
  const map = new T.DataTexture(new Uint8Array(4), 1, 1);
  map.needsUpdate = true;
  const texture = registration(map, () => gl.initTexture(map));
  const rt = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const target = registration(rt, () => gl.initRenderTarget(rt));
  return { instance, geometry, texture, target };
}

export function bloomTargets(bloom: Stage3D["bloom"]) {
  return [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical];
}

export function watchContextLoss(stage: Stage3D): () => void {
  const gl = stage.renderer;
  if (T.REVISION !== "170" || !(gl instanceof T.WebGLRenderer)) return () => {};
  const items = new Set<WeakRef<Loan>>();
  detached.set(gl, items);
  let current: ReturnType<typeof generation> | undefined;

  // A match can warm a texture without drawing it (DamageAtlas,
  // restorePictures), or draw a whole tree outside the composer (Palm26).
  // Index the inputs weakly across replays. No dispose listener on a
  // shared texture, and no second scene traversal on the draw path.
  type Input = T.Object3D | T.Texture;
  const inputs = new Set<WeakRef<Input>>();
  const known = new WeakSet<Input>();
  const expired = new FinalizationRegistry<WeakRef<Input>>(ref => inputs.delete(ref));
  function remember(input: Input) {
    if (!current || known.has(input)) return;
    known.add(input);
    const ref = new WeakRef(input);
    inputs.add(ref);
    expired.register(input, ref);
  }
  function ready() { if (!gl.getContext().isContextLost()) current = generation(gl); }
  function lost() {
    if (!current || !gl.getContext().isContextLost()) return;
    const { instance, geometry, texture, target } = current;
    current = undefined;
    // The driver invalidated these handles. Do not dispatch dispose on
    // shared CPU resources or ask any context to delete a lost handle.
    function forget(item: unknown) {
      if (item instanceof T.InstancedMesh && instance) item.removeEventListener("dispose", instance);
      if (item instanceof T.BufferGeometry && geometry) item.removeEventListener("dispose", geometry);
      if (item instanceof T.Texture && texture) item.removeEventListener("dispose", texture);
      if (item instanceof T.WebGLRenderTarget && target) item.removeEventListener("dispose", target);
    }
    function forgetUniforms(uniforms: Record<string, T.IUniform | undefined>) {
      for (const u of Object.values(uniforms)) {
        if (Array.isArray(u?.value)) u.value.forEach(forget);
        else forget(u?.value);
      }
    }
    const materials = new Set<T.Material>();
    function visit(node: T.Object3D) {
      forget(node);
      // Uploaded by Three outside the material's uniforms.
      if (node instanceof T.SkinnedMesh) forget(node.skeleton?.boneTexture);
      if (node instanceof T.InstancedMesh) forget(node.morphTexture);
      const mesh = node as T.Mesh;
      forget(mesh.geometry);
      if (!mesh.material) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (materials.has(m)) continue;
        materials.add(m);
        for (const value of Object.values(m)) forget(value);
        const declared = m instanceof T.ShaderMaterial ? m.uniforms : undefined;
        if (declared) forgetUniforms(declared);
        // onBeforeCompile can supply samplers absent from the material.
        if (gl.properties.has(m)) {
          const { uniforms } = gl.properties.get(m) as { uniforms?: Record<string, T.IUniform> };
          if (uniforms && uniforms !== declared) forgetUniforms(uniforms);
        }
      }
    }
    stage.scene.traverse(visit);
    for (const ref of inputs) {
      const input = ref.deref();
      if (!input) inputs.delete(ref);
      else if (input instanceof T.Texture) forget(input);
      else input.traverse(visit);
    }
    for (const pass of stage.composer.passes) {
      if ("target" in pass) forget(pass.target);
      if ("scene" in pass && pass.scene instanceof T.Scene && pass.scene !== stage.scene) pass.scene.traverse(visit);
    }
    for (const ref of items) {
      const item = ref.deref();
      if (!item) items.delete(ref);
      else if (item instanceof T.InstancedMesh) visit(item); // The owner may already be off scene.
      else forget(item);
    }
    for (const item of sharedResources()) forget(item);
    const { composer, bloom } = stage;
    forget(quadGeometry(composer.copyPass.fsQuad));
    forget(composer.renderTarget1);
    forget(composer.renderTarget2);
    bloomTargets(bloom).forEach(forget);
  }
  const render = gl.render, upload = gl.initTexture;
  gl.render = (root, camera) => {
    if (root !== stage.scene) remember(root);
    render.call(gl, root, camera);
  };
  gl.initTexture = texture => {
    remember(texture);
    upload.call(gl, texture);
  };
  // Private offscreen targets need not be in a scene or pass. Observe both
  // allocation paths once per target, including reallocation after resize.
  // Skip the registration probe itself while current is unset.
  const seen = new WeakSet<Loan>();
  const bind = gl.setRenderTarget, init = gl.initRenderTarget;
  function observe(target: Target | null) {
    if (current && target && !seen.has(target)) track(items, target, seen);
  }
  gl.setRenderTarget = (target, face, level) => {
    bind.call(gl, target, face, level);
    observe(target);
  };
  gl.initRenderTarget = target => {
    init.call(gl, target);
    observe(target);
  };
  ready();
  gl.domElement.addEventListener("webglcontextlost", lost);
  gl.domElement.addEventListener("webglcontextrestored", ready);
  return () => {
    gl.domElement.removeEventListener("webglcontextlost", lost);
    gl.domElement.removeEventListener("webglcontextrestored", ready);
    gl.render = render;
    gl.initTexture = upload;
    inputs.clear();
    gl.setRenderTarget = bind;
    gl.initRenderTarget = init;
    detached.delete(gl);
    items.clear();
  };
}

// Only on final renderer shutdown while a peer is still playing. A replay
// keeps the renderer. The private mesh is culled by material visibility
// after WebGLObjects.update, so it issues no draw and clears no pixels.
export function returnRendererLoans(gl: T.WebGLRenderer, quad: FullScreenQuad): void {
  if (T.REVISION !== "170" || gl.getContext().isContextLost()) return;
  const camera = new T.Camera(), material = new T.MeshBasicMaterial({ visible: false });
  const mesh = new T.Mesh(new T.BufferGeometry(), material);
  mesh.frustumCulled = false;
  const map = new T.DataTexture(new Uint8Array(4), 1, 1);
  map.needsUpdate = true;
  const texture = registration(map, () => gl.initTexture(map));
  const program = registration(material, () => gl.compile(mesh, camera));
  const geometry = registration(mesh.geometry, () => {
    const clear = gl.autoClear;
    gl.autoClear = false;
    try { gl.render(mesh, camera); }
    finally { gl.autoClear = clear; }
  });
  function giveBack(item: unknown) {
    if (!(item instanceof T.Material || item instanceof T.Texture || item instanceof T.BufferGeometry)) return;
    const listener = item instanceof T.Material ? program : item instanceof T.Texture ? texture : geometry;
    if (listener && item.hasEventListener("dispose", listener)) {
      // Same receiver and target as EventDispatcher. Only this renderer
      // releases its own GPU state and unsubscribes. No shared dispose.
      listener.call(item, { type: "dispose", target: item });
    }
  }
  for (const resource of sharedResources()) giveBack(resource);
  giveBack(quadGeometry(quad));
}
