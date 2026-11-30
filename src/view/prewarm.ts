import * as THREE from "three";
import type { Renderer3D } from "./renderer";

interface Loads { active: Map<string, number>; revision: number }
const watchers = new Set<Loads>();
let restoreLoads: (() => void) | null = null;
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
export function beginSceneWarmup(view: Renderer3D): (() => Promise<void>) | null {
  const gl = view.stage?.renderer;
  // Node presenter tests and non-WebGL hosts have no GPU work to prepare.
  if (!(gl instanceof THREE.WebGLRenderer) || typeof requestAnimationFrame === "undefined") return null;
  const watch = watchLoads();
  const frame = (): Promise<void> => new Promise(resolve => requestAnimationFrame(() => resolve()));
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
        const material = (object as THREE.Mesh).material;
        for (const m of Array.isArray(material) ? material : material ? [material] : []) {
          materials.add(m);
          for (const value of Object.values(m)) take(value);
          if (m instanceof THREE.ShaderMaterial) for (const uniform of Object.values(m.uniforms)) take(uniform.value);
        }
      });
      const passes = view.stage.composer.passes.flatMap(pass => {
        const material: unknown = (pass as { material?: unknown }).material;
        return material instanceof THREE.ShaderMaterial ? [material] : [];
      });
      for (const material of passes) for (const uniform of Object.values(material.uniforms)) take(uniform.value);
      take(view.scene.background); take(view.scene.environment);
      // Chrome can defer PNG/JPEG decode until texSubImage2D, blocking the first skill frame.
      await Promise.all([...textures].map(async texture => {
        const image: unknown = texture.image;
        if (image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0) {
          await image.decode().catch(() => undefined);
        }
      }));
      for (const texture of textures) { if (texture.image) gl.initTexture(texture); await frame(); }

      // A detached clone shares the actual geometry/materials while revealing hidden FX only offscreen.
      const scene = view.scene.clone(true);
      const lights: boolean[] = [];
      view.scene.traverse(object => {
        if (!(object instanceof THREE.Light)) return;
        let visible = true;
        for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) visible &&= parent.visible;
        lights.push(visible);
      });
      let light = 0;
      const geometries: THREE.BufferGeometry[] = [];
      scene.traverse(object => {
        object.visible = object instanceof THREE.Light ? lights[light++] ?? false : true;
        if (object instanceof THREE.Sprite || object instanceof THREE.Line || object instanceof THREE.Points) object.frustumCulled = false;
        if (object instanceof THREE.InstancedMesh) {
          object.count = Math.max(1, object.count);
        }
        if (object instanceof THREE.Mesh) {
          object.frustumCulled = false;
          const geometry = object.geometry as THREE.BufferGeometry;
          // Empty pools must issue a real draw to prepare the driver's render pipeline too.
          if (geometry.drawRange.count === 0 || (geometry instanceof THREE.InstancedBufferGeometry && geometry.instanceCount === 0)) {
            object.geometry = geometry.clone(); geometries.push(object.geometry);
            object.geometry.setDrawRange(0, Infinity);
            if (object.geometry instanceof THREE.InstancedBufferGeometry) object.geometry.instanceCount = Math.max(1, object.geometry.instanceCount);
          }
        }
      });
      // Metal specializes pipelines for attachment format/sample count. Match the real RenderPass target.
      const target = view.stage.composer.readBuffer.clone(), previous = gl.getRenderTarget();
      // Use the real pixel workload: a tiny target links shaders but does not touch the texture pages
      // and driver render paths that the first full-size boss draw needs.
      try {
        gl.setRenderTarget(target);
        const compiled = gl.compileAsync(scene, view.camera);
        gl.setRenderTarget(previous);
        await compiled;
        for (const material of materials) {
          const state = gl.properties.get(material) as { currentProgram?: { getUniforms(): unknown } };
          state.currentProgram?.getUniforms();
        }
        gl.setRenderTarget(target);
        gl.render(scene, view.camera);
        // Disabled ShaderPasses (boss haze, impact optics) do not belong to the main scene.
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const geometry = new THREE.PlaneGeometry(2, 2);
        try {
          for (const material of passes) {
            gl.setRenderTarget(target);
            const quad = new THREE.Mesh(geometry, material);
            const compiled = gl.compileAsync(quad, camera);
            gl.setRenderTarget(previous);
            await compiled;
            const state = gl.properties.get(material) as { currentProgram?: { getUniforms(): unknown } };
            state.currentProgram?.getUniforms();
            gl.setRenderTarget(target);
            gl.render(quad, camera);
          }
        } finally { geometry.dispose(); }
      } finally {
        gl.setRenderTarget(previous); target.dispose();
        for (const geometry of geometries) geometry.dispose();
        scene.traverse(object => {
          if (object instanceof THREE.InstancedMesh) object.dispose();
          if (object instanceof THREE.DirectionalLight || object instanceof THREE.SpotLight || object instanceof THREE.PointLight) object.shadow.dispose();
        });
      }
      await view.prewarmOverlays?.();
      // Finish the initial draws while the loading gate is still up. Metal may defer pipeline creation
      // beyond shader linking; this fence is never used by the live frame loop.
      gl.getContext().finish();
    } finally {
      watch.stop();
    }
  };
}
