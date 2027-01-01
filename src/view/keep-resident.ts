import * as THREE from "three";
import { screenLike } from "./screen-like";

/** Camera layer used only by the offscreen keep-resident draw (no live object uses it). */
const LAYER = 31;

/**
 * Keep a preloaded but hidden model's GPU resources warm until it is shown.
 *
 * xa111: Xiangliu is drawn once during the loading prewarm, then waits hidden for minutes. Its
 * first live frame still cost 85–150 ms because the GPU had let the model's maps and buffers go
 * cold (the GPU process waited ~190 ms on that frame's command buffer, with no new shader or
 * pipeline). Every `stride` frames this draws ONE of the model's meshes, with the live scene's
 * lights and camera, into an offscreen full-size copy of the composer's input target (same
 * format, same pixel workload). Nothing reaches the screen and no material, uniform or pose
 * changes; it stops for good once the model is visible or disposed. Where the scene is drawn
 * straight to the canvas (`straight`: Low, no bloom) the copy is of the canvas instead: a
 * composer-like target there linked every one of the model's programs a second time, mid-fight.
 * It waits while `held` (the boss warm-up): a program still linking there would stall the frame that asks for it.
 */
export function keepResident(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  root: THREE.Object3D,
  like: THREE.WebGLRenderTarget,
  stride = 6,
  straight: () => boolean = () => false,
  held: () => boolean = () => false,
): () => void {
  const meshes: THREE.Mesh[] = [];
  root.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  let target: THREE.WebGLRenderTarget | null = null, direct = false, raf = 0, frame = 0, next = 0, stopped = meshes.length === 0;
  const stop = (): void => {
    if (stopped && !raf && !target) return;
    stopped = true; cancelAnimationFrame(raf); raf = 0;
    target?.dispose(); target = null;
  };
  const drawOne = (): void => {
    const mesh = meshes[next++ % meshes.length]!;
    if (!target || direct !== straight() || target.width !== like.width || target.height !== like.height) {
      target?.dispose(); direct = straight();
      target = direct ? screenLike(gl) : like.clone();
      if (direct) target.setSize(like.width, like.height);
    }
    const hidden: THREE.Object3D[] = [];
    for (let o: THREE.Object3D | null = mesh; o && o !== scene; o = o.parent) if (!o.visible) { hidden.push(o); o.visible = true; }
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const shown = materials.map(m => m.visible);
    const lights: THREE.Light[] = [];
    scene.traverse(o => { if ((o as THREE.Light).isLight && !o.layers.isEnabled(LAYER)) { lights.push(o as THREE.Light); o.layers.enable(LAYER); } });
    const mask = camera.layers.mask, culled = mesh.frustumCulled, background = scene.background;
    const before = scene.onBeforeRender, after = scene.onAfterRender, auto = gl.shadowMap.autoUpdate, previous = gl.getRenderTarget();
    try {
      for (const m of materials) m.visible = true;
      mesh.layers.enable(LAYER); mesh.frustumCulled = false;
      camera.layers.set(LAYER);
      // Only the mesh's own draw: no scene hooks (boss logic), no sky, no shadow-map refresh.
      scene.onBeforeRender = () => {}; scene.onAfterRender = () => {}; scene.background = null;
      gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(target);
      gl.render(scene, camera);
    } finally {
      gl.setRenderTarget(previous);
      gl.shadowMap.autoUpdate = auto;
      scene.onBeforeRender = before; scene.onAfterRender = after; scene.background = background;
      camera.layers.mask = mask;
      mesh.layers.disable(LAYER); mesh.frustumCulled = culled;
      materials.forEach((m, i) => { m.visible = shown[i]!; });
      for (const light of lights) light.layers.disable(LAYER);
      for (const o of hidden) o.visible = false;
    }
  };
  const tick = (): void => {
    raf = 0;
    if (stopped) return;
    if (root.visible) { stop(); return; }
    raf = requestAnimationFrame(tick);
    if (!root.parent || held() || (globalThis as { __keepResidentOff?: boolean }).__keepResidentOff) return;
    if (++frame % stride === 0) drawOne();
  };
  if (!stopped && typeof requestAnimationFrame !== "undefined") raf = requestAnimationFrame(tick);
  return stop;
}
