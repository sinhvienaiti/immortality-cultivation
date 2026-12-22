import * as THREE from "three";
import type { Renderer3D } from "./renderer";
import { uploadSpread } from "./xiangliu-fx/preload";
import { warmTextures } from "./warm-textures";

interface Loads { active: Map<string, number>; revision: number }
const watchers = new Set<Loads>();
let restoreLoads: (() => void) | null = null;
function warmSnapshot(source: THREE.Object3D): THREE.Object3D {
  let copy: THREE.Object3D;
  if (source instanceof THREE.InstancedMesh) {
    // InstancedMesh.clone copies capacity-sized arrays, only to replace them below.
    copy = new THREE.InstancedMesh(source.geometry, source.material, 0);
    THREE.Object3D.prototype.copy.call(copy, source, false);
  } else copy = source.clone(false);
  for (const child of source.children) copy.add(warmSnapshot(child));
  return copy;
}
function watchLoads(): { loads: Loads; stop(): void } {
  const loads: Loads = { active: new Map(), revision: 0 };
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
        w.revision++;
      }
      end.call(manager, url);
    };
    restoreLoads = () => { manager.itemStart = start; manager.itemEnd = end; };
  }
  watchers.add(loads);
  return { loads, stop: () => { watchers.delete(loads); if (!watchers.size) { restoreLoads?.(); restoreLoads = null; } } };
}

/** Track the match's chained model/image requests before constructing its presenters. */
export function beginSceneWarmup(view: Renderer3D, bossOnly = false): (() => Promise<void>) | null {
  const gl = view.stage?.renderer;
  // Node presenter tests and non-WebGL hosts have no GPU work to prepare.
  if (!(gl instanceof THREE.WebGLRenderer) || typeof requestAnimationFrame === "undefined") return null;
  const watch = watchLoads();
  const needed = (object: THREE.Object3D): boolean => {
    if (!bossOnly) return true;
    for (let p: THREE.Object3D | null = object; p; p = p.parent) {
      if (p.name.startsWith("boss-") || p.name === "xiangliu-pit") return true;
    }
    return false;
  };
  const frame = (): Promise<void> => new Promise(resolve => requestAnimationFrame(() => resolve()));
  // Continue offscreen batches as soon as the browser has serviced higher priority work.
  const resume = (): Promise<void> => {
    const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    return scheduler?.yield?.() ?? frame();
  };
  return async () => {
    try {
      // GLTF completion may start image loads and presenter completion may start presence art.
      let settled = 0, last = -1;
      while (settled < 3) {
        await frame();
        settled = watch.loads.active.size === 0 && watch.loads.revision === last ? settled + 1 : 0;
        last = watch.loads.revision;
      }
      const textures = new Set<THREE.Texture>();
      const materials = new Set<THREE.Material>();
      const take = (value: unknown): void => { if (value instanceof THREE.Texture) textures.add(value); };
      view.scene.traverse(object => {
        if (!needed(object)) return;
        const material = (object as THREE.Mesh).material;
        for (const m of Array.isArray(material) ? material : material ? [material] : []) {
          materials.add(m);
          for (const value of Object.values(m)) take(value);
          if (m instanceof THREE.ShaderMaterial) for (const uniform of Object.values(m.uniforms)) take(uniform.value);
        }
      });
      const passes = view.stage.composer.passes.flatMap(pass => {
        const material: unknown = (pass as { material?: unknown }).material;
        return material instanceof THREE.ShaderMaterial ? [{ pass, material }] : [];
      });
      for (const { material } of passes) for (const uniform of Object.values(material.uniforms)) take(uniform.value);
      take(view.scene.background); take(view.scene.environment);
      // Chrome can defer PNG/JPEG decode until texSubImage2D, blocking the first skill frame.
      await warmTextures(gl, textures);

      // A detached clone shares the actual geometry/materials while revealing hidden FX only offscreen.
      const scene = warmSnapshot(view.scene) as THREE.Scene;
      const originals: THREE.Object3D[] = [];
      view.scene.traverse(object => originals.push(object));
      const lights: boolean[] = [];
      view.scene.traverse(object => {
        if (!(object instanceof THREE.Light)) return;
        let visible = true;
        for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) visible &&= parent.visible;
        lights.push(visible);
      });
      let light = 0, index = 0;
      const draws: THREE.Object3D[] = [];
      const masks = new Map<THREE.Object3D, number>();
      const instances: { mesh: THREE.InstancedMesh; matrix: THREE.InstancedBufferAttribute; color: THREE.InstancedBufferAttribute | null; morph: THREE.DataTexture | null }[] = [];
      const empty = new Map<THREE.BufferGeometry, { start: number; count: number; instances?: number }>();
      scene.traverse(object => {
        const source = originals[index++];
        object.visible = object instanceof THREE.Light ? lights[light++] ?? false : true;
        if ((object as THREE.Mesh).material) {
          if (!needed(object)) { object.layers.mask = 0; return; }
          draws.push(object); masks.set(object, object.layers.mask); object.layers.mask = 0;
        }
        if (object instanceof THREE.Sprite || object instanceof THREE.Line || object instanceof THREE.Points) object.frustumCulled = false;
        if (object instanceof THREE.InstancedMesh && source instanceof THREE.InstancedMesh) {
          // InstancedMesh.clone copies these attributes. Upload the live buffers, then detach them
          // before disposing the clone so its dispose listener cannot delete the prepared buffers.
          instances.push({ mesh: object, matrix: object.instanceMatrix, color: object.instanceColor, morph: object.morphTexture });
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
      const target = view.stage.composer.readBuffer.clone(), previous = gl.getRenderTarget();
      // Use the real pixel workload: a tiny target links shaders but does not touch the texture pages
      // and driver render paths that the first full-size boss draw needs.
      try {
        const parallel = typeof gl.compileAsync === "function" && gl.extensions.has("KHR_parallel_shader_compile");
        const compilePass = (quad: THREE.Mesh, camera: THREE.Camera): Promise<THREE.Object3D> => {
          if (parallel) return gl.compileAsync(quad, camera);
          gl.compile(quad, camera);
          return frame().then(() => quad);
        };
        const warmScene = async (): Promise<void> => {
          if (parallel) {
            gl.setRenderTarget(target);
            let compiled: Promise<THREE.Object3D>;
            try { compiled = gl.compileAsync(scene, view.camera); }
            finally { gl.setRenderTarget(previous); }
            await compiled;
          } else {
            // Keep each drawable's material group and the scene's lights together.
            await uploadSpread(draws, object => {
              const children = object.children;
              const material = (object as THREE.Mesh).material;
              const list = Array.isArray(material) ? material : [material];
              const shown = list.map(m => m.visible);
              gl.setRenderTarget(target);
              try { for (const m of list) m.visible = true; object.children = []; gl.compile(object, view.camera, scene); }
              finally { list.forEach((m, i) => { m.visible = shown[i]!; }); object.children = children; gl.setRenderTarget(previous); }
            }, resume);
          }
          await uploadSpread(materials, material => {
            const state = gl.properties.get(material) as {
              currentProgram?: { getUniforms(): unknown };
              programs?: Map<string, { getUniforms(): unknown }>;
            };
            // A material can own several linked programs (lighting, fade, output target).
            // Resolve every cached variant while loading, not just the last selected one.
            if (state.programs?.size) for (const program of state.programs.values()) program.getUniforms();
            else state.currentProgram?.getUniforms();
          }, resume);
          // Only the synchronous loading draw reveals empty pools; no live rAF can observe changed ranges.
          await uploadSpread(draws, object => {
            const geometry = (object as THREE.Mesh).geometry;
            const material = (object as THREE.Mesh).material;
            const list = Array.isArray(material) ? material : [material];
            const shown = list.map(m => m.visible);
            const transparent = list.map(m => m.transparent);
            let boss = false;
            for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) {
              if (parent.name.startsWith("boss-model-")) { boss = true; break; }
            }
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
          }, resume);
        };
        await warmScene();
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
            await warmScene();
          }
        }
        // Individual draws link programs, but never make the whole boss working set resident
        // together. Submit its complete first-use workload offscreen before the loading fence.
        const bossDraws = draws.filter(object => {
          for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) {
            if (parent.name === "boss-model-xiangliu") return true;
          }
          return false;
        });
        if (bossDraws.length) {
          const visibility = new Map<THREE.Material, boolean>();
          gl.setRenderTarget(target);
          try {
            for (const object of bossDraws) {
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
            for (const object of bossDraws) {
              object.layers.mask = 0;
              const geometry = (object as THREE.Mesh).geometry, state = empty.get(geometry);
              if (state) {
                geometry.setDrawRange(state.start, state.count);
                if (geometry instanceof THREE.InstancedBufferGeometry) geometry.instanceCount = state.instances!;
              }
            }
            gl.setRenderTarget(previous);
          }
        }
        for (const [object, mask] of masks) object.layers.mask = mask;
        // Disabled ShaderPasses (boss haze, impact optics) do not belong to the main scene.
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const geometry = new THREE.PlaneGeometry(2, 2), write = target.clone();
        try {
          for (const { pass, material } of passes) {
            gl.setRenderTarget(target);
            const quad = new THREE.Mesh(geometry, material);
            let compiled: Promise<THREE.Object3D>;
            try { compiled = compilePass(quad, camera); }
            finally { gl.setRenderTarget(previous); }
            await compiled;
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
            state.currentProgram?.getUniforms();
            gl.setRenderTarget(target);
            // Use the pass's actual fullscreen geometry, HDR input and render state. A replacement
            // plane with a null sampler only links GLSL; it can miss Metal's first-use pipeline.
            if (typeof pass.render === "function") {
              const screen = pass.renderToScreen;
              const uniforms = Object.values(material.uniforms).map(uniform => ({ uniform, value: uniform.value as unknown }));
              try { pass.renderToScreen = false; pass.render(gl, write, target, 0, false); }
              finally {
                pass.renderToScreen = screen;
                for (const { uniform, value } of uniforms) uniform.value = value;
              }
            } else gl.render(quad, camera);
          }
        } finally { geometry.dispose(); write.dispose(); }
      } finally {
        gl.setRenderTarget(previous); target.dispose();
        for (const { mesh, matrix, color, morph } of instances) { mesh.instanceMatrix = matrix; mesh.instanceColor = color; mesh.morphTexture = morph; }
        scene.traverse(object => {
          if (object instanceof THREE.InstancedMesh) object.dispose();
          if (object instanceof THREE.DirectionalLight || object instanceof THREE.SpotLight || object instanceof THREE.PointLight) object.shadow.dispose();
        });
      }
      if (!bossOnly) await view.prewarmOverlays?.();
      // Finish the initial draws while the loading gate is still up. Metal may defer pipeline creation
      // beyond shader linking; this fence is never used by the live frame loop.
      gl.getContext().finish();
    } finally {
      watch.stop();
    }
  };
}
