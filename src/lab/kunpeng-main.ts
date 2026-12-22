/** astral-kunpeng-leviathan · dev-only. The stage, actors and profiling
 * protocol match xa151c. No player entry or simulation dependencies. */
import * as T from "three";
import { profile } from "./dragon-xa151-bench";
import { createWater } from "./kunpeng-water";
import { createFlights, HIT, END, RELEASE, RADIUS } from "./kunpeng-flight";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { placeCamera, createRenderer } from "../view/renderer";
import { createOpenGround } from "../view/open-ground";
import { THANH_THACH_AI } from "../content/data/stage-m0a";
import { HERO, CENTRE } from "./dragon-skills-v3";
import { applyLook, LAB_ASSETS } from "./look";
const q = new URLSearchParams(location.search);
const reduced = q.get("reduced") === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches;
const view = createRenderer(document.getElementById("ic-lab")!, q.get("q") === "medium" ? "medium" : "high");
view.pinPixelRatio(Number(q.get("dpr") ?? 1));
const look = applyLook(view, { exposure: 0.72, bloom: q.get("bloom") === "0" ? 0 : 0.5 });
const ground = createOpenGround(THANH_THACH_AI);
view.layers.ground.add(ground);
ground.traverse((o) => {
  if (o.name === "open-formation-disc") o.visible = false;
  const m = (o as T.Mesh).material;
  if (m instanceof T.MeshStandardMaterial && !q.has("day")) m.color.multiply(new T.Color(0.076, 0.092, 0.126));
  if (o instanceof T.InstancedMesh) o.visible = false;
});

document.title = "Astral Kunpeng · Motion Lab";
const gltf = new GLTFLoader();
let seed = q.has("kpSeed") ? Number(q.get("kpSeed")) | 0 : crypto.getRandomValues(new Uint32Array(1))[0]!;
const flights = createFlights(q.get("kpCount"), seed);
const solo = flights.length === 1;
const end = solo ? END : 8.95;
const [water, actor, wolf] = await Promise.all([
  createWater(view.layers.fx, view.camera, reduced, q.get("silk") !== "0", flights, seed),
  gltf.loadAsync(LAB_ASSETS + "models/hero-royal-r1-rig.glb"),
  gltf.loadAsync(LAB_ASSETS + "models/blight-wolf.glb"),
  look.ready,
]);
const V = T.Vector3,
  tmp = new V(),
  up = new V(0, 1, 0);
const hero = actor.scene;
const box = new T.Box3().setFromObject(hero),
  scale = 1.85 / (box.max.y - box.min.y);
hero.scale.setScalar(scale);
hero.position.set(HERO.x, -box.min.y * scale, HERO.z);
hero.rotation.y = Math.PI;
view.layers.actors.add(hero);
const mixer = new T.AnimationMixer(hero);
mixer.clipAction(T.AnimationClip.findByName(actor.animations, "R_C1")).play();

// First crossing under the moving shoulder, sampled once so seeking is repeatable.
function target(x: number, z: number) {
  const dx = x - CENTRE.x,
    dz = z - CENTRE.z;
  let at = Infinity;
  for (let t = 1.3; t < HIT - 0.48; t += 1 / 120) {
    for (const flight of flights) {
      const local = flight.localTime(t);
      if (local < 1.3) continue;
      const p = flight.pose(local);
      if (Math.hypot(dx - p[0]!, z + 3.4 + p[1]! / 0.82) < 2.8 * flight.size) {
        at = t;
        break;
      }
    }
    if (at === t) break;
  }
  return { x, z, dx, dz, at, dist: Math.hypot(dx, dz) };
}
const demo = [
  [-11, 5],
  [10, 6],
  [-10, -3],
  [9, -3],
  [6, 1],
  [-5, 3],
  [-2, -6],
  [3, -5],
  [2, 2],
  [-2, -2],
  [13, 5],
  [-14, -3],
].map(([x, z]) => target(CENTRE.x + x!, CENTRE.z + z!));
let foes = demo;
const wolfBox = new T.Box3().setFromObject(wolf.scene),
  size = wolfBox.getSize(new V());
const k = 1.86 / Math.max(size.x, size.z),
  basis = new T.Matrix4().makeScale(k, k, k);
basis.setPosition(-wolfBox.getCenter(tmp).x * k, -wolfBox.min.y * k, -tmp.z * k);
const wolves: { mesh: T.InstancedMesh; local: T.Matrix4 }[] = [];
wolf.scene.traverse((o) => {
  if (!(o instanceof T.Mesh)) return;
  const mesh = new T.InstancedMesh(o.geometry, o.material, 200);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  wolves.push({ mesh, local: new T.Matrix4().multiplyMatrices(basis, o.matrixWorld) });
  view.layers.actors.add(mesh);
});
const mat = new T.Matrix4(),
  model = new T.Matrix4(),
  quat = new T.Quaternion(),
  one = new V(1, 1, 1);

function crowd() {
  return Array.from({ length: 200 }, (_, i) =>
    target(CENTRE.x + ((i % 20) - 9.5) * 1.82, -14 + Math.floor(i / 20) * 2.13));
}
const colour = new T.Color();
const ease = T.MathUtils.smoothstep;
function react(t: number) {
  for (let i = 0; i < foes.length; i++) {
    const f = foes[i]!;
    const fly = t - f.at,
      hit = f.dist <= RADIUS ? t - HIT : -1;
    const skim = 0.46 * ease(fly, 0, 0.1) * (1 - ease(fly, 0.1, 0.41));
    const lift = T.MathUtils.clamp(hit / 0.69, 0, 1);
    const blast = solo ? 2.16 * ease(hit, 0, 0.34) : 3.85 * (1 - (1 - lift) ** 3);
    const recoil = (skim + blast) / Math.max(0.1, f.dist);
    let x = f.x + f.dx * recoil,
      z = f.z + f.dz * recoil;
    let y = 0.55 * skim + (solo ? 1.2 * Math.sin(Math.PI * T.MathUtils.clamp(hit / 0.56, 0, 1)) : 10.4 * lift * (1 - lift));
    for (const bird of flights) {
      if (!bird.lane || t < bird.hit) continue;
      const dx = f.dx - bird.landing.x, dz = f.dz - bird.landing.y;
      const dist = Math.hypot(dx, dz);
      if (dist > 4.2) continue;
      const u = Math.min(1, (t - bird.hit) / 0.45);
      const push = 1.55 * (1 - (1 - u) ** 3) / Math.max(0.1, dist);
      x += dx * push;
      z += dz * push;
      y += 4.5 * u * (1 - u);
    }
    const flash = (hit >= 0 ? 1 - ease(hit, 0.05, 0.2) : 0) + (fly >= 0 ? 1 - ease(fly, 0.04, 0.14) : 0);
    colour.setRGB(1 + 3 * flash, 1 + 12 * flash, 1 + 22 * flash);
    mat.compose(tmp.set(x, y, z), quat.setFromAxisAngle(up, Math.atan2(HERO.x - x, HERO.z - z)), one);
    for (const w of wolves) {
      w.mesh.setMatrixAt(i, model.multiplyMatrices(mat, w.local));
      w.mesh.setColorAt(i, colour);
    }
  }
  for (const w of wolves) {
    w.mesh.count = foes.length;
    w.mesh.instanceMatrix.needsUpdate = true;
    if (w.mesh.instanceColor) w.mesh.instanceColor.needsUpdate = true;
  }
}

const contacts = [...flights].sort((a, b) => a.hit - b.hit);
let time = 0,
  paused = q.has("fixed"),
  enabled = q.get("fx") !== "0";
function draw(t: number, on = enabled) {
  time = T.MathUtils.clamp(t, 0, end);
  // Hold the world at contact. Camera recoil and the flash use wall age.
  let world = time, shock = 0;
  if (!solo && on) {
    for (const bird of contacts) {
      const age = world - bird.hit;
      if (age < 0) continue;
      shock = Math.max(shock, (bird.lane ? 0.13 : 0.48) * Math.exp(-age * 8));
      world -= Math.min(age, bird.lane ? 0.02 : reduced ? 0.04 : 0.07) * 0.95;
    }
  }
  mixer.setTime(Math.min(world * 0.74, 1.64));
  const kick =
    on && !reduced
      ? Math.max(
          !solo ? shock : time >= HIT ? 0.22 * Math.exp(-(time - HIT) * 9) : 0,
          time >= RELEASE ? 0.08 * Math.exp(-(time - RELEASE) * 11) : 0,
        )
      : 0;
  placeCamera(view.camera, 55, 51, CENTRE.x + kick * Math.sin(time * 111), -3.4 + kick * Math.cos(time * 89));
  water.update(world, on, time);
  react(on ? world : 0);
  view.render(0);
}
const api = {
  ready: true,
  renderer: view.stage.renderer,
  pause(v: boolean) {
    paused = v;
  },
  seek: draw,
  enable(v: boolean) {
    enabled = v;
    draw(time);
  },
  state: () => ({
    time,
    paused,
    enabled,
    reduced,
    kpCount: flights.length,
    seed,
    end,
    contacts: contacts.map((f) => [f.hit, f.landing.x, f.landing.y]),
    ...view.info(),
    foes: foes.length,
    inside: foes.filter((f) => f.dist <= RADIUS).length,
  }),
  async bench(stress = true) {
    const saved = time,
      wasPaused = paused;
    paused = true;
    foes = stress ? crowd() : demo;
    try {
      // Align the two xa151 benchmark windows with this choreography.
      const sample = (s: number) => (s < 4 ? 1.55 + (s - 1.2) * 1.36 : HIT + (s - 4));
      const result = await profile(view.stage.renderer, (s, on) => draw(sample(s), on));
      for (const row of result.rows) row.t = sample(row.t);
      return { ...result, foes: foes.length };
    } finally {
      foes = demo;
      paused = wasPaused;
      draw(saved);
    }
  },
};
Object.assign(window, { __dragon: api });
let last = performance.now();
function restart() {
  if (!solo && !q.has("kpSeed")) {
    seed = (seed + 1) >>> 0;
    water.reset(seed);
    contacts.sort((a, b) => a.hit - b.hit);
    for (const f of demo) f.at = target(f.x, f.z).at;
  }
  last = performance.now();
  draw(0);
}
function loop(now: number) {
  if (!paused && time < end) draw(time + Math.max(0, Math.min(0.05, (now - last) / 1000)));
  last = now;
  requestAnimationFrame(loop);
}
// Warm the painted strips, instanced plume and splash before the first replay.
draw(1.75, true);
draw(HIT + 0.3, true);
last = performance.now();
draw(0);
requestAnimationFrame(loop);
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.key === "1") {
    if (e.repeat && !solo) return;
    e.preventDefault();
    restart();
  }
});
if (q.get("ui") !== "0") {
  const panel = document.createElement("aside"),
    replay = document.createElement("button");
  replay.textContent = "Astral Kunpeng · Space";
  replay.onclick = restart;
  panel.append(replay);
  document.body.append(panel);
}
window.addEventListener(
  "pagehide",
  () => {
    water.dispose();
    mixer.stopAllAction();
    for (const w of wolves) w.mesh.dispose();
    view.dispose();
  },
  { once: true },
);
