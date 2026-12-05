/** Swordfall Formation lab (owner 05/12: rebuild in the lab first, wire after two judges ≥ 8). Built on the mass-rain v18
 * parts with a platinum body, the approved sword sigils, a projected shockring and crack. Dev-only. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createRenderer, placeCamera } from "../view/renderer";
import type { Quality } from "../app/contracts";
import { applyLook, buildField } from "./look";
import { LabCaster } from "./caster";
import { SwordRainMassFx, MASS_RAIN } from "../view/skills/sword-rain-mass-fx";
import { createImpactPostPass, resetImpactPostUniforms, setImpactTargetWorldPos } from "../view/skills/aaa-vfx/ImpactPostPass";
import { smooth01 } from "../view/skills/fxkit";
import { SwordGroundArt } from "../view/skills/sword-ground-art";

const params = new URLSearchParams(location.search);
const camLow = params.get("cam") === "low";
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
/** View-only reaction: an eased knock from (sx, sz) to (ex, ez) offsets, a gold flash and, on big swords, a hop. */
interface Victim { x: number; z: number; hitAt: number; hits: number; next: number; force: number;
  sx: number; sz: number; ex: number; ez: number; knockAt: number; knockLen: number; flashAt: number; big: boolean }
const parts: Part[] = [], victims: Victim[] = [];
let count = 18, ready = false, paused = false, elapsed = 0, last = 0, phase = "Ready";
const impacts: { wave: number; at: number; x: number; z: number; strength: number }[] = [];
const matrix = new THREE.Matrix4(), world = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion();
const scale = new THREE.Vector3(1, 1, 1), euler = new THREE.Euler(), tint = new THREE.Color();
const impactPost = createImpactPostPass(16 / 9);
view.stage.composer.addPass(impactPost);
const impactAnchor = new THREE.Vector3();
const light = new THREE.PointLight("#ffd36c", 0, 22, 1.6); view.layers.fx.add(light);
const ground = new SwordGroundArt(1); view.layers.fx.add(ground.group);
const fx = new SwordRainMassFx({ layer: view.layers.fx, camera: view.camera,
  caster: out => { out.set(caster.x, .8, caster.z); },
  hand: out => caster.hand(out),
  release: () => caster.release("k7", MASS_RAIN.centreX, MASS_RAIN.centreZ),
  impact: (wave, x, z, strength) => { impacts.push({ wave, at: fx.time, x, z, strength }); light.position.set(x, 1.5, z);
    if (strength >= 1) { hitStop = .07; ground.ring(x, z, 4.4, 1.5, .8); ground.crack(x, z, 3.6, .95, 3); } },
  swordHit: (x, z) => knock(x, z, 2.2, 2.0, .3, false),
}, quality, { desaturate: .62, hot: .5, components: {
  seal: "/art-src/lab/vfx/metal-components/caster-seal.v1-try1.alpha.png",
  streak: "/art-src/lab/vfx/metal-components/sword-streak.v1-try3.alpha.png",
  core: "/art-src/lab/vfx/metal-components/core-burst.v1-try1.alpha.png" } });
for (let i = 0; i < 200; i++) victims.push({ x: 0, z: 0, hitAt: -100, hits: 0, next: 0, force: 0, sx: 0, sz: 0, ex: 0, ez: 0, knockAt: -100, knockLen: .25, flashAt: -100, big: false });
let hitStop = 0, impactsSeen = 0;
const knockNow = (v: Victim): number => smooth01((elapsed - v.knockAt) / v.knockLen);
/** Push every foe within `reach` of (x, z) away by `dist` m over `len` s, starting from where it is now. */
function knock(x: number, z: number, reach: number, dist: number, len: number, big: boolean): void {
  for (let i = 0; i < count; i++) {
    const v = victims[i]!, k = knockNow(v);
    const cx = v.x + v.sx + (v.ex - v.sx) * k, cz = v.z + v.sz + (v.ez - v.sz) * k;
    const dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz);
    if (d > reach) continue;
    // Only foes inside the skill's damage radius react (a reaction without damage would mislead).
    if (Math.hypot(v.x - MASS_RAIN.centreX, v.z - MASS_RAIN.centreZ) > MASS_RAIN.radius) continue;
    const ux = d > .05 ? dx / d : 1, uz = d > .05 ? dz / d : 0;
    v.sx = cx - v.x; v.sz = cz - v.z; v.ex = v.sx + ux * dist; v.ez = v.sz + uz * dist;
    v.knockAt = elapsed; v.knockLen = len; v.flashAt = elapsed; v.big = big; v.hits++;
  }
}
function fixture(n: number): void {
  count = Math.max(0, Math.min(200, Math.round(n)));
  for (let i = 0; i < 200; i++) {
    const v = victims[i]!;
    if (i === 0) { v.x = MASS_RAIN.centreX; v.z = MASS_RAIN.centreZ; }
    else if (count <= 18) {
      const a = i * 2.39996, r = i < 14 ? 2.2 + (i % 4) * 1.55 : 10.5;
      v.x = MASS_RAIN.centreX + Math.cos(a) * r; v.z = MASS_RAIN.centreZ + Math.sin(a) * r;
    } else { v.x = (i % 20 - 9.5) * 1.65; v.z = -16 + Math.floor(i / 20) * 1.65; }
    v.hitAt = -100; v.hits = v.next = 0; v.force = 0; v.sx = v.sz = v.ex = v.ez = 0; v.knockAt = v.flashAt = -100; v.big = false;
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
  impacts.length = 0; impactsSeen = 0; fixture(count); phase = "M1 · Charge";
  caster.faceTo(MASS_RAIN.centreX, MASS_RAIN.centreZ); caster.charge("k7", .1, MASS_RAIN.centreX, MASS_RAIN.centreZ);
  return fx.cast();
}
function update(dt: number): void {
  // Brief hit-stop on big swords: the skill and the foes run at 15 % speed for 70 ms.
  if (hitStop > 0) { hitStop -= dt; dt *= .15; }
  elapsed += dt;
  if (fx.time >= 0 && fx.time < 1.3) caster.charge("k7", Math.min(1, fx.time / 1.3), MASS_RAIN.centreX, MASS_RAIN.centreZ);
  caster.update(dt); fx.update(dt);
  // The formation wakes at the release (1.1 s), stays under the rain and cools with the forest's fade.
  if (fx.time >= 1.1) ground.formation(1, MASS_RAIN.centreX, MASS_RAIN.centreZ, 2.6, fx.time - 1.1, 1 - smooth01((fx.time - 6.2) / 1.2));
  ground.update(dt);
  phase = fx.time < 0 ? "Ready" : fx.time < 1.3 ? "M1 · Charge" : fx.time < 4.8 ? "M2 · Sword streams" : fx.time < 6.2 ? "M3 · Big swords" : "M4 · Fade";
  // Big swords: a bigger knock (3.2 m) with a hop for foes within 6 m of the hit (view-only, no sim).
  for (; impactsSeen < impacts.length; impactsSeen++) {
    const hit = impacts[impactsSeen]!;
    if (hit.strength >= 1) knock(hit.x, hit.z, 6, 3.2, .4, true);
  }
  for (const p of parts) {
    let n = 0;
    for (let i = p.species; i < count; i += 2) {
      const v = victims[i]!, k = knockNow(v), kAge = elapsed - v.knockAt, fAge = elapsed - v.flashAt;
      // v16: small ~1.6 m push + .8 m hop; big ~3.2 m push, 1.6 m hop and a tumble up to 35° that recovers over .7 s.
      const hl = v.big ? .6 : .45, hop = kAge >= 0 && kAge < hl ? Math.sin(kAge / hl * Math.PI) * (v.big ? 1.6 : .8) : 0;
      const tl = v.big ? .7 : .35, stagger = kAge >= 0 && kAge < tl ? Math.sin(Math.min(1, kAge / tl * 1.6) * Math.PI * .5) * (1 - smooth01((kAge - tl * .5) / (tl * .5))) * (v.big ? .61 : .25) : 0;
      pos.set(v.x + v.sx + (v.ex - v.sx) * k, hop, v.z + v.sz + (v.ez - v.sz) * k);
      euler.set(-stagger, Math.atan2(caster.x - v.x, caster.z - v.z), stagger * (i % 2 ? -.6 : .6)); quat.setFromEuler(euler);
      scale.setScalar(i === 0 ? 2.8 : 1); if (i === 0) pos.y *= .2;
      world.compose(pos, quat, scale); matrix.multiplyMatrices(world, p.transform); p.mesh.setMatrixAt(n, matrix);
      // Gold hit flash: hot for 0.1 s (white-gold on big swords), then a short warm fall-off.
      const f = fAge >= 0 && fAge < .1 ? (v.big ? 4.2 : 2.8) : fAge >= 0 && fAge < .35 ? 1 + (v.big ? 1.4 : .8) * (1 - (fAge - .1) / .25) : 1;
      tint.setRGB(f, f * .82, f * (v.big && fAge < .1 ? .7 : .38)); p.mesh.setColorAt(n++, tint);
    }
    p.mesh.count = n; p.mesh.instanceMatrix.needsUpdate = true; if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
  }
  const hit = impacts.at(-1), age = hit ? fx.time - hit.at : 100, power = hit?.strength ?? 0;
  // Ground light under the hit (point light), scaled by strength.
  light.intensity = (age >= 0 && age < .05 ? 180 : age >= 0 && age < .9 ? 80 * (1 - smooth01(age / .9)) : 0) * (power >= 1 ? 1 : .35);
  // Lab preset "low" (?cam=low): ~18° pitch from near the hero's eye height, to see what breaks at eye level.
  if (camLow) {
    // Just behind and above the hero (~4 m), looking at the formation centre: ~16–18° down.
    const dx = MASS_RAIN.centreX - caster.x, dz = MASS_RAIN.centreZ - caster.z, d = Math.hypot(dx, dz);
    view.camera.position.set(caster.x - dx / d * 3, 4.2, caster.z - dz / d * 3);
    view.camera.lookAt(MASS_RAIN.centreX, 0, MASS_RAIN.centreZ); view.camera.updateMatrixWorld(true);
  }
  else placeCamera(view.camera, 55, 51, -2, -4.5);
  // Camera shake: small per sword wave, strong on big swords (decaying, two axes).
  const shakeLen = power >= 1 ? .35 : .18;
  if (age >= 0 && age < shakeLen) {
    const k = (1 - age / shakeLen) ** 2 * (power >= 1 ? .32 : .06);
    view.camera.position.x += Math.sin(age * 97) * k; view.camera.position.y += Math.sin(age * 131 + 1) * k * .7;
  }
  resetImpactPostUniforms(impactPost);
  if (hit && power >= 1 && age >= 0 && age < .45) {
    setImpactTargetWorldPos(impactPost, impactAnchor.set(hit.x, .2, hit.z), view.camera);
    impactPost.uniforms.uFlash!.value = age < .05 ? .06 * (1 - age / .05) : 0; // white-out cap (judges 05/12)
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
  clear: () => { fx.clear(); ground.reset(); fixture(count); impacts.length = 0; impactsSeen = 0; light.intensity = 0; },
  dispose: () => { ready = false; fx.dispose(); view.dispose(); },
};
declare global { interface Window { __swordfall?: typeof api } }
window.__swordfall = api;
await Promise.all([look.ready, caster.load(), loadCrowd(), fx.ready]);
caster.start(); caster.place(-9, 3, 1, -1); fixture(Number(params.get("crowd") ?? 18));
ready = api.ready = true; update(0); requestAnimationFrame(loop);
window.addEventListener("keydown", e => { if (e.code === "Space") { e.preventDefault(); cast(); } });
if (params.get("ui") !== "0") {
  const panel = document.createElement("aside"); panel.textContent = "SWORDFALL FORMATION · v2 · Dev Lab";
  const button = document.createElement("button"); button.textContent = "Cast · Space"; button.onclick = () => { cast(); }; panel.append(button);
  const select = document.createElement("select");
  for (const n of [18, 200]) { const option = document.createElement("option"); option.value = String(n); option.textContent = `${n} beasts`; select.append(option); }
  select.onchange = () => { fx.clear(); fixture(Number(select.value)); }; panel.append(select); document.body.append(panel);
}
window.addEventListener("pagehide", () => api.dispose(), { once: true });
