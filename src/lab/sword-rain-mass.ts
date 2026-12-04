/** Vạn kiếm v2 skills lab (replaces xa75). Shares xa60/xa69's renderer, field, caster and blade pipeline. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createRenderer, placeCamera } from "../view/renderer";
import type { Quality } from "../app/contracts";
import { applyLook, buildField } from "./look";
import { LabCaster } from "./caster";
import { SwordRainMassFx, MASS_RAIN } from "../view/skills/sword-rain-mass-fx";
import { createImpactPostPass, resetImpactPostUniforms, setImpactTargetWorldPos } from "../view/skills/aaa-vfx/ImpactPostPass";
import { smooth01 } from "../view/skills/fxkit";

const params = new URLSearchParams(location.search);
const quality: Quality = params.get("q") === "medium" ? "medium" : "high";
const host = document.getElementById("ic-lab");
if (!host) throw new Error("Lab host missing");
const view = createRenderer(host, quality);
view.pinPixelRatio(Number(params.get("dpr") ?? 1));
const look = applyLook(view, { exposure: .72, bloom: .45 });
buildField(view, { tint: "#7c848b", repeat: 6 });
const caster = new LabCaster(); view.layers.actors.add(caster.root);
const crowd = new THREE.Group(); crowd.name = "mass-rain-victims"; view.layers.actors.add(crowd);
interface Part { mesh: THREE.InstancedMesh; transform: THREE.Matrix4; species: number }
interface Victim { x: number; z: number; hitAt: number; hits: number; next: number }
const parts: Part[] = [], victims: Victim[] = [];
let count = 18, ready = false, paused = false, elapsed = 0, last = 0, phase = "Ready";
const impacts: { wave: number; at: number; x: number; z: number }[] = [];
const matrix = new THREE.Matrix4(), world = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion();
const scale = new THREE.Vector3(1, 1, 1), euler = new THREE.Euler(), tint = new THREE.Color();
const impactPost = createImpactPostPass(16 / 9);
view.stage.composer.addPass(impactPost);
const impactAnchor = new THREE.Vector3();
const light = new THREE.PointLight("#ffd36c", 0, 22, 1.6); view.layers.fx.add(light);
const fx = new SwordRainMassFx({ layer: view.layers.fx, camera: view.camera,
  caster: out => { out.set(caster.x, .8, caster.z); },
  release: () => caster.release("k7", MASS_RAIN.centreX, MASS_RAIN.centreZ),
  impact: (wave, x, z) => { impacts.push({ wave, at: fx.time, x, z }); light.position.set(x, 1.5, z); },
}, quality);
for (let i = 0; i < 200; i++) victims.push({ x: 0, z: 0, hitAt: -100, hits: 0, next: 0 });
function fixture(n: number): void {
  count = Math.max(0, Math.min(200, Math.round(n)));
  for (let i = 0; i < 200; i++) {
    const v = victims[i]!;
    if (count <= 18) {
      const a = i * 2.39996, r = i < 14 ? 2.2 + (i % 4) * 1.55 : 10.5;
      v.x = MASS_RAIN.centreX + Math.cos(a) * r; v.z = MASS_RAIN.centreZ + Math.sin(a) * r;
    } else { v.x = (i % 20 - 9.5) * 1.65; v.z = -16 + Math.floor(i / 20) * 1.65; }
    v.hitAt = -100; v.hits = v.next = 0;
  }
}
async function loadCrowd(): Promise<void> {
  const loader = new GLTFLoader();
  for (const [species, name] of ["blight-wolf", "tusk-boar"].entries()) {
    const gltf = await loader.loadAsync(`/art-src/lab/models/${name}.glb`);
    const root = gltf.scene; root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
    const factor = 1.8 / Math.max(size.x, size.z);
    const normal = new THREE.Matrix4().makeScale(factor, factor, factor);
    normal.setPosition(-(box.min.x + box.max.x) * factor / 2, -box.min.y * factor, -(box.min.z + box.max.z) * factor / 2);
    root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const source = Array.isArray(o.material) ? o.material[0] : o.material;
      const mesh = new THREE.InstancedMesh(o.geometry, source.clone(), 100);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false;
      mesh.castShadow = true; mesh.receiveShadow = true;
      parts.push({ mesh, transform: new THREE.Matrix4().multiplyMatrices(normal, o.matrixWorld), species }); crowd.add(mesh);
    });
  }
}
function cast(): boolean {
  if (!ready || fx.time >= 0) return false;
  impacts.length = 0; fixture(count); phase = "M1 · Charge";
  caster.faceTo(MASS_RAIN.centreX, MASS_RAIN.centreZ); caster.charge("k7", .1, MASS_RAIN.centreX, MASS_RAIN.centreZ);
  return fx.cast();
}
function update(dt: number): void {
  elapsed += dt;
  if (fx.time >= 0 && fx.time < 1.3) caster.charge("k7", Math.min(1, fx.time / 1.3), MASS_RAIN.centreX, MASS_RAIN.centreZ);
  caster.update(dt); fx.update(dt);
  phase = fx.time < 0 ? "Ready" : fx.time < 1.3 ? "M1 · Charge" : fx.time < 4.3 ? "M2 · Sword waves" : fx.time < 5.4 ? "M3 · Pillar and lotus" : "M4 · Aftermath";
  for (let i = 0; i < count; i++) {
    const v = victims[i]!;
    // Same exact 8.5 m boundary as the art. This fixture never claims sim damage.
    for (let k = v.next; k < impacts.length; k++) {
      const hit = impacts[k]!, dx = v.x - MASS_RAIN.centreX, dz = v.z - MASS_RAIN.centreZ;
      if (dx * dx + dz * dz <= MASS_RAIN.radius * MASS_RAIN.radius) { v.hits++; v.hitAt = elapsed; }
      v.next = k + 1;
    }
  }
  for (const p of parts) {
    let n = 0;
    for (let i = p.species; i < count; i += 2) {
      const v = victims[i]!, age = elapsed - v.hitAt;
      const recoil = age >= 0 && age < 1.4 ? Math.sin(Math.min(1, age / 1.4) * Math.PI) : 0;
      const dx = v.x - MASS_RAIN.centreX, dz = v.z - MASS_RAIN.centreZ, len = Math.max(.2, Math.hypot(dx, dz));
      const push = recoil * 1.9;
      pos.set(v.x + dx / len * push, Math.sin(Math.min(1, age / .7) * Math.PI) * (age < .7 ? 1.1 : 0), v.z + dz / len * push);
      euler.set(recoil * .2, Math.atan2(caster.x - v.x, caster.z - v.z), recoil * (i % 2 ? -.3 : .3)); quat.setFromEuler(euler);
      world.compose(pos, quat, scale); matrix.multiplyMatrices(world, p.transform); p.mesh.setMatrixAt(n, matrix);
      tint.setRGB(1, 1 - recoil * .25, 1 - recoil * .5); p.mesh.setColorAt(n++, tint);
    }
    p.mesh.count = n; p.mesh.instanceMatrix.needsUpdate = true; if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
  }
  const hit = impacts.at(-1), age = hit ? fx.time - hit.at : 100;
  light.intensity = age >= 0 && age < .05 ? 180 : age >= 0 && age < .5 ? 65 * (1 - smooth01(age / .5)) : 0;
  placeCamera(view.camera, 55, 51, -2, -4.5);
  if (age >= 0 && age < .2) { const shake = (1 - age / .2) * .12; view.camera.position.x += Math.sin(age * 100) * shake; }
  resetImpactPostUniforms(impactPost);
  if (hit && age >= 0 && age < .45) {
    setImpactTargetWorldPos(impactPost, impactAnchor.set(hit.x, .2, hit.z), view.camera);
    impactPost.uniforms.uFlash!.value = age < .05 ? .2 * (1 - age / .05) : 0;
    impactPost.uniforms.uRadialBlur!.value = age < .07 ? .018 * (1 - age / .07) : 0;
    impactPost.uniforms.uShockwaveProgress!.value = age / .45;
    impactPost.uniforms.uShockwaveStrength!.value = .035 * (1 - age / .45);
  }
  view.render(dt);
}
function loop(now: number): void {
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
  if (ready && !paused) update(dt);
  requestAnimationFrame(loop);
}
const state = (): Record<string, unknown> => ({ ...fx.state(), ready, quality, crowd: count, phase,
  victimsHit: victims.slice(0, count).filter(v => v.hits > 0).length,
  outsideHit: victims.slice(0, count).filter(v => Math.hypot(v.x - MASS_RAIN.centreX, v.z - MASS_RAIN.centreZ) > MASS_RAIN.radius && v.hits > 0).length,
  impacts, renderer: view.info() });
const api = { ready: false, renderer: view.stage.renderer, cast,
  crowd: fixture, state, pause: (value: boolean) => { paused = value; },
  step: (dt: number) => { if (!paused) throw new Error("Pause before deterministic stepping"); update(dt); },
  clear: () => { fx.clear(); fixture(count); impacts.length = 0; light.intensity = 0; },
  dispose: () => { ready = false; fx.dispose(); view.dispose(); },
};
declare global { interface Window { __massRain?: typeof api } }
window.__massRain = api;
await Promise.all([look.ready, caster.load(), loadCrowd(), fx.ready]);
caster.start(); caster.place(-9, 3, 1, -1); fixture(Number(params.get("crowd") ?? 18));
ready = api.ready = true; update(0); requestAnimationFrame(loop);
window.addEventListener("keydown", e => { if (e.code === "Space") { e.preventDefault(); cast(); } });
if (params.get("ui") !== "0") {
  const panel = document.createElement("aside"); panel.textContent = "MASS SWORD RAIN · v2 · Dev Lab";
  const button = document.createElement("button"); button.textContent = "Cast · Space"; button.onclick = () => { cast(); }; panel.append(button);
  const select = document.createElement("select");
  for (const n of [18, 200]) { const option = document.createElement("option"); option.value = String(n); option.textContent = `${n} beasts`; select.append(option); }
  select.onchange = () => { fx.clear(); fixture(Number(select.value)); }; panel.append(select); document.body.append(panel);
}
window.addEventListener("pagehide", () => api.dispose(), { once: true });
