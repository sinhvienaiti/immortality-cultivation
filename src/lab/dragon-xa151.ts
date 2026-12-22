/** Dev-only Song Long lab. ?v=xa151, xa151b or xa151c, space/1 to replay. No sim or content changes. */
import * as T from "three";
import { profile } from "./dragon-xa151-bench";
import { createWings } from "./dragon-xa151c";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { placeCamera, createRenderer } from "../view/renderer";
import { createOpenGround } from "../view/open-ground";
import { createFormation } from "../view/fx/formation";
import { THANH_THACH_AI } from "../content/data/stage-m0a";
import { HERO } from "./dragon-skills-v3";
import { applyLook, LAB_ASSETS } from "./look";
import { createFlight, crested, distanceAt, IMPACT, pearl, RADIUS, RELEASE, smooth } from "./dragon-xa151-flight";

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
  if (m instanceof T.MeshStandardMaterial && !q.has("day")) m.color.multiplyScalar(0.135);
  if (o instanceof T.InstancedMesh) o.visible = false;
});
const root = view.layers.fx,
  pair = new T.Group();
root.add(pair);
const seal = createFormation({ element: "light", radiusM: 3, reduced: () => reduced });
seal.group.position.set(HERO.x, 0.08, HERO.z);
// All seal layers are planes. Drawing backs as a separate pass adds no coverage.
seal.group.traverse((o) => {
  if (o instanceof T.Mesh) o.material.forceSinglePass = true;
});
root.add(seal.group);
const sources = {
  ...(crested ? { face: "vfx/dragon-vfx/head/head-8dir.v1-try1.png" } : {}),
  flank: "vfx/dragon-vfx/long/straight-dragon.gm-try1.png",
  plume: "vfx/dragon-vfx/mane/tail-tuft.v2-try1-alpha-v3.png",
  fringe: "vfx/dragon-vfx/mane/mane-long.v2-try1-alpha-v3.png",
  strand: "vfx/dragon-vfx/mane/whisker-2.v2-try1-alpha-v3.png",
  tuft: "vfx/dragon-vfx/tail-tuft-v1/tail-tuft-b.v1.png",
  silk: "vfx/silk-wind/demo-2d-v3/G7.v1-try1-alpha.png",
  floor: "vfx/dragon-vfx/ground/ground-glow.s2.png",
  pearl: "vfx/dragon-vfx/pearl/strip-pearl-shatter.png",
  ring: "tex/circle_02.png",
  flare: "tex/trace_01.png",
  star: "tex/star_04.png",
  fissure: "tex/spark_05.png",
  scorch: "tex/scorch_01.png",
  shard: "vfx/dragon-vfx/pearl/shard-b.v1-try1-alpha.png",
  fracture: "tex/spark_01.png",
};
const loader = new T.TextureLoader(),
  gltf = new GLTFLoader();
const [images, actor, wolf] = await Promise.all([
  Promise.all(Object.values(sources).map((path) => loader.loadAsync(LAB_ASSETS + path))),
  gltf.loadAsync(LAB_ASSETS + "models/hero-royal-r1-rig.glb"),
  gltf.loadAsync(LAB_ASSETS + "models/blight-wolf.glb"),
  seal.ready,
  look.ready,
]);
const art = Object.fromEntries(Object.keys(sources).map((k, i) => [k, images[i]!])) as Record<keyof typeof sources, T.Texture>;
art.pearl.colorSpace = art.floor.colorSpace = T.SRGBColorSpace;
art.pearl.repeat.x = 0.2;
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
const hands = ["hand_l", "hand_r"].map((name) => hero.getObjectByName(name)!);
mixer.setTime(0.74);
const flights = hands.map((h, i) => createFlight(pair, h.getWorldPosition(new V()), i ? 1 : -1, art));
const wings = q.get("v") === "xa151c" ? flights.map(f => createWings(pair, f, art, reduced)) : null;
let showWings = q.get("wings") !== "0";

// Instanced targets. Precompute first capsule entry for each side against the actual
// smoothed centreline, so even a dropped frame or seek cannot skip a target.
const sweep = crested
  ? { nose: 1.18, throat: 1.56, shoulder: 1.88, throatAt: 0.10, shoulderAt: 0.27 }
  : { nose: 1.05, throat: 1.27, shoulder: 1.56, throatAt: 0.14, shoulderAt: 0.24 };
const target = (x: number, z: number) => {
  const hits = flights.map(({ path, length }) => {
    const p = new V();
    let first = Infinity,
      contact = 0;
    // Leading flame, throat and wider shoulder (including the wolf's footprint).
    // The taper behind the shoulder only covers ground already swept.
    for (let d = 0; d <= path.total && d < first; d += 0.05) {
      path.point(d, p);
      const r2 = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (r2 > sweep.shoulder ** 2) continue;
      const offset = r2 <= sweep.nose ** 2 ? 0 : r2 <= sweep.throat ** 2 ? sweep.throatAt : sweep.shoulderAt;
      const entry = d + offset * length;
      if (entry < first) {
        first = entry;
        contact = d;
      }
    }
    if (first > path.total) return null;
    let lo = RELEASE,
      hi = IMPACT;
    for (let j = 0; j < 16; j++) {
      const t = (lo + hi) / 2;
      if (distanceAt(path, t) < first) lo = t;
      else hi = t;
    }
    path.tangent(contact, p);
    return { at: hi, dx: p.x, dz: p.z };
  });
  return { x, z, hits, dist: Math.hypot(x - pearl.x, z - pearl.z) };
};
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
].map(([x, z]) => target(pearl.x + x!, pearl.z + z!));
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
const colour = new T.Color(),
  hitColour = new T.Color();
function react(t: number) {
  for (let i = 0; i < foes.length; i++) {
    const f = foes[i]!;
    let x = f.x,
      z = f.z,
      y = 0;
    colour.setRGB(1, 1, 1);
    for (let j = 0; j < 2; j++) {
      const h = f.hits[j];
      if (!h || t < h.at || t > h.at + 0.42) continue;
      const b = t - h.at,
        push = 0.62 * smooth(b, 0, 0.09) * (1 - smooth(b, 0.1, 0.42));
      x += push * h.dx;
      z += push * h.dz;
      y += 0.17 * Math.sin((Math.PI * b) / 0.42);
      colour.add(hitColour.copy(flights[j]!.mid).multiplyScalar(9 * (1 - smooth(b, 0.025, 0.09))));
    }
    if (t >= IMPACT && f.dist <= RADIUS) {
      const a = t - IMPACT,
        push = (1.85 * (1 - Math.exp(-a * 10))) / Math.max(0.1, f.dist);
      x += (f.x - pearl.x) * push;
      z += (f.z - pearl.z) * push;
      y += 0.83 * Math.sin(Math.min(1, a / 0.48) * Math.PI);
      colour.add(hitColour.copy(flights[0]!.hot).multiplyScalar(8 * (1 - smooth(a, 0.04, 0.14))));
    }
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

// One batch per painted mask. Carry intensity as instance colour, and leave
// the global exposure, tone mapping and bloom chain alone.
const plane = new T.PlaneGeometry();
const upright = new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -Math.PI / 2);
const rot = new T.Quaternion(),
  Z = new V(0, 0, 1),
  dims = new V(),
  pos = new V();
function batch(map: T.Texture, max: number, floor = false, order = 10, parent = root) {
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  if (map === art.ring)
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
      #include <map_fragment>
      float band=pow(max(.0001,diffuseColor.a),7.);
      diffuseColor.a *= .24+.76*band;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,.81,.54),band);
    `,
      );
    };
  const mesh = new T.InstancedMesh(plane, material, max);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  parent.add(mesh);
  return {
    reset() {
      mesh.count = 0;
    },
    add(x: number, y: number, z: number, width: number, height: number, angle: number, tint: T.Color, intensity: number) {
      if (intensity < 0.001 || mesh.count >= max) return;
      quat.copy(floor ? upright : view.camera.quaternion).multiply(rot.setFromAxisAngle(Z, angle));
      mat.compose(pos.set(x, y, z), quat, dims.set(width, height, 1));
      mesh.setMatrixAt(mesh.count, mat);
      mesh.setColorAt(mesh.count++, colour.copy(tint).multiplyScalar(intensity));
    },
    flush() {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
const motes = batch(art.star, 800, false, 9, pair),
  rays = batch(art.flare, 100),
  lights = batch(art.floor, 4, true, 2);
const reflected = batch(art.floor, 12, true, 2, pair);
const heads = batch(art.floor, 10, false, 4, pair),
  sparks = batch(art.star, 480),
  shock = batch(art.ring, 4, true, 3);
const cracks = batch(art.fissure, 54, true, 2),
  coal = batch(art.scorch, 1, true, 1);
const pieces = batch(art.shard, 32),
  fracture = batch(art.fracture, 24, true, 3);
const batches = [reflected, pieces, fracture, motes, rays, lights, heads, sparks, shock, cracks, coal];
const orb = new T.Mesh(
  plane,
  new T.MeshBasicMaterial({ map: art.pearl, blending: T.AdditiveBlending, transparent: true, depthWrite: false }),
);
orb.material.color.setRGB(1.8, 1.35, 0.76);
orb.renderOrder = 8;
root.add(orb);
const gold = new T.Color(1, 0.58, 0.1),
  ivory = new T.Color(1, 0.88, 0.52),
  white = new T.Color(1, 1, 1);
const tau = Math.PI * 2,
  rand = (i: number) => T.MathUtils.euclideanModulo(Math.sin(i * 43.12 + 35.2) * 48562.73, 1);
const socket = new V(),
  aim = new V();
const light = new T.PointLight(0xffc65a, 0, 16);
view.scene.add(light);
function pulse(p: T.Vector3, a: number, size: number) {
  if (a < 0 || a > 0.55) return;
  const strength = (reduced ? 0.6 : 1) * Math.exp(-a * 7);
  const w = size * (0.83 + 0.32 * smooth(a, 0, 0.16));
  sparks.add(p.x, p.y, p.z, w, w, 0.2, ivory, 5 * strength);
  sparks.add(p.x, p.y, p.z, w * 1.34, w * 0.8, 0, white, 5 * strength);
  for (let i = 0; i < 27; i++) {
    const angle = i * 2.4,
      span = w * (0.34 + rand(i) * 0.77);
    const r = span * (0.085 + a * 0.79);
    rays.add(
      p.x + Math.cos(angle) * r,
      p.y + Math.sin(angle) * r,
      p.z,
      span * 0.084,
      span * 0.94,
      angle - Math.PI / 2,
      ivory,
      strength * 2.8,
    );
  }
}
function charge(t: number) {
  const age = t - RELEASE,
    gather = smooth(t, 0, 0.42) * (1 - smooth(age, 0, 0.31));
  seal.sample(t, 0.44 + 0.25 * gather);
  if (age > 0.96) return;
  socket.copy(hands[0]!.getWorldPosition(tmp)).lerp(hands[1]!.getWorldPosition(tmp), 0.5);
  lights.add(HERO.x, 0.06, HERO.z, 9, 8, 0, ivory, 0.72 * gather);
  for (let i = 0; i < (reduced ? 42 : 80); i++) {
    const f = (t * 1.8 + rand(i)) % 1,
      a = i * 2.4 + f * 1.6,
      r = 3.8 * (1 - f);
    sparks.add(
      socket.x + r * Math.cos(a),
      socket.y * f + 0.3,
      socket.z + r * Math.sin(a),
      0.32,
      0.32,
      a,
      ivory,
      gather * Math.sin(f * Math.PI) * 2,
    );
  }
  sparks.add(socket.x, socket.y, socket.z, 4.5, 4.5, t, ivory, gather * 3.6);
  pulse(socket, age, 7);
  // Keep the outflow legible at the palms until the last tail clears them.
  if (age > 0)
    for (let i = 0; i < 50; i++) {
      const u = (age * 1.6 + rand(i)) % 1,
        side = i % 2 ? 1 : -1;
      const power = (1 - smooth(age, 0.46, 0.95)) * Math.sin(u * Math.PI);
      const theta = 0.47 + rand(i + 321) * 0.88;
      rays.add(
        socket.x + side * u * 5,
        socket.y + u * rand(i) * 2,
        socket.z - u * 3,
        0.24,
        2.4,
        -side * theta,
        ivory,
        power * 1.6,
      );
    }
  if (age >= 0) {
    const d = 2 + 8 * smooth(age, 0, 0.44);
    shock.add(HERO.x, 0.08, HERO.z, d, d, 0, gold, 0.8 * (1 - smooth(age, 0.04, 0.49)));
  }
}
let showHead = true, showSilk = q.get("wind") !== "0";
function travel(t: number) {
  for (let index = 0; index < flights.length; index++) {
    const flight = flights[index]!;
    flight.update(t, view.camera, showSilk, showHead);
    wings?.[index]!.update(t, view.camera, showWings);
    if (!flight.fade.value) continue;
    const { spine, mid, hot, side, reach, fade } = flight;
    // Remnants separate at the vanishing edge, then cool over the ground.
    if (t > IMPACT)
      for (let i = 0; i < 96; i++) {
        const u = rand(i),
          b = t - IMPACT - 0.06 - 0.35 * (1 - u);
        if (b < 0 || b > 0.43) continue;
        flight.path.point(flight.path.total - flight.length * u, tmp);
        const x = tmp.x + 2 * b * Math.sin(i * 3.8),
          z = tmp.z + 3 * b * Math.cos(i * 3.8);
        motes.add(x, tmp.y - b * (1 + rand(i) * 5), z, 0.39, 0.39, i, hot, 3 * (1 - b / 0.43));
      }
    const h = spine[0]!,
      power = fade.value * (1 - smooth(t, IMPACT - 0.06, IMPACT + 0.08));
    const angle = Math.atan2(h.z - spine[6]!.z, h.x - spine[6]!.x);
    reflected.add(h.x, 0.085, h.z, 10, 14, -angle, side < 0 ? ivory : mid, 0.6 * power);
    for (let j = 1; j <= 5; j++) {
      const tip = spine[j * 21]!,
        behind = spine[j * 21 + 4]!;
      const dir = Math.atan2(tip.z - behind.z, tip.x - behind.x);
      reflected.add(
        tip.x,
        0.085,
        tip.z,
        10,
        14,
        -dir,
        side < 0 ? ivory : mid,
        0.23 * power * smooth(reach.value, j * 0.1, j * 0.1 + 0.12),
      );
    }
    heads.add(h.x, h.y, h.z, 5.8, 7.5, 0, mid, 0.36 * power);
    const tip = spine[crested ? 1 : 4]!;
    motes.add(tip.x, tip.y, tip.z, 1.52, 1.52, t, hot, (crested ? 0.26 : 1.18) * power);
    for (let i = 0; i < (reduced ? 158 : 302); i++) {
      const u = (rand(i) + t * (0.21 + 0.16 * rand(i + 427))) % 1;
      const j = Math.floor(u * (spine.length - 1));
      const f = spine[j]!,
        a = i * 2.4 + side * t * 3,
        spread = (crested ? 1.12 : 0.65) + rand(i + 55) * 1.2;
      const alpha =
        fade.value * (1 - smooth(u, reach.value - 0.05, reach.value + 0.05)) * smooth(u, 0, 0.065) * (1 - smooth(u, 0.86, 1));
      const s = (i % 16 === 0 ? 0.64 : 0.19 + 0.19 * rand(i + 15)) * (0.72 + 0.28 * Math.cos(a * 3));
      motes.add(
        f.x + Math.cos(a) * spread,
        f.y + Math.sin(a) * spread,
        f.z + Math.sin(a * 0.7) * spread,
        s,
        s,
        t,
        i % 3 ? ivory : hot,
        alpha * (0.9 + rand(i) * 2.5),
      );
    }
  }
}
function impact(t: number) {
  const a = t - IMPACT,
    p = pearl;
  aim.copy(p);
  aim.y = aim.y * smooth(t, 0.03, 0.71) - 2.25 * smooth(a, -0.38, 0);
  orb.position.copy(aim);
  orb.quaternion.copy(view.camera.quaternion);
  orb.rotateZ(t * 0.44);
  orb.visible = t > 0.03 && a < 0.26;
  orb.scale.setScalar((3.35 + 0.13 * Math.sin(6 * t) + smooth(a, -0.39, 0) * 0.86 + Math.max(a, 0) * 26) * smooth(t, 0.03, 0.55));
  art.pearl.offset.x = 0.2 * Math.min(4, Math.max(0, Math.floor((a + 0.033) * 18)));
  orb.material.opacity = 1 - smooth(a, 0.1, 0.26);
  const after = 1 - smooth(a, 0.15, 1.14);
  lights.add(p.x, 0.075, p.z, 12, 15, 0, ivory, 0.84 * after * smooth(t, 0, 0.62));
  sparks.add(aim.x, aim.y, aim.z, 5.5, 5.5, t * 0.4, gold, 0.72 * after * smooth(t, 0, 0.62));
  const flash = a >= 0 ? Math.exp(-a * 6) : 0;
  light.position.copy(a < -0.8 ? socket : p);
  light.intensity = a < -0.8 ? 8 * smooth(t, 0, 0.5) * (1 - smooth(t, 0.5, 0.8)) : flash * (reduced ? 320 : 750);
  if (a < 0 || a > 1.45) return;
  pulse(aim, a, 18);
  const surge = Math.exp(-a * 6);
  sparks.add(aim.x, aim.y, aim.z, 17, 13, 0, gold, 3.9 * surge);
  lights.add(aim.x, 0.09, aim.z, 21, 27, 0, ivory, 0.83 * after);
  for (let i = 0; i < 24; i++) {
    const u = (a - 0.04) / (0.53 + rand(i) * 0.36);
    if (u <= 0 || u >= 1) continue;
    const r = (4 + rand(i + 7) * 4) * (1 - (1 - u) ** 3),
      th = i * 2.4;
    const s = (0.21 + rand(i) * 0.52) * (1 - u * u);
    pieces.add(
      p.x + r * Math.sin(th),
      1.25 * (1 - u) + Math.sin(Math.PI * u) * (1 + rand(i) * 2.8),
      p.z + r * Math.cos(th),
      s,
      s,
      th + u * 6,
      ivory,
      1.8 * (1 - u),
    );
  }
  for (let j = 0; j < 2; j++) {
    const b = a - 0.033 - j * 0.105;
    if (b < 0) continue;
    // circle_02 peaks at 0.284 of the painted square width.
    const d = (RADIUS / 0.284) * (1 - (1 - Math.min(1, b / 0.264)) ** 3);
    shock.add(p.x, 0.12, p.z, d, d, 0, ivory, 0.9 * (1 - smooth(b, 0.165, 0.48)));
  }
  coal.add(p.x, 0.09, p.z, 14, 14, 0, gold, 0.7 * after);
  for (let i = 0; i < 14; i++) {
    const r = 0.55 + rand(i) * 1.45,
      len = (3.6 + 4.35 * rand(i + 4)) * smooth(a, 0.03, 0.17),
      th = (tau * i) / 14 + rand(i) * 0.5;
    const dx = Math.sin(th) * len,
      dz = Math.cos(th) * len;
    cracks.add(p.x + dx * 0.54, 0.1, p.z + dz * 0.54, len * r, len, th, gold, after * 0.92);
    fracture.add(p.x + dx * 0.73, 0.11, p.z + dz * 0.73, len * 0.84, len * 0.91, th + i, ivory, after * 0.95);
  }
  for (let i = 0; i < (reduced ? 145 : 290); i++) {
    const u = (a - 0.04 * rand(i)) / (0.55 + 0.8 * rand(i + 4));
    if (u < 0 || u > 1) continue;
    const r = (3 + rand(i + 8) * 9) * (1 - (1 - u) ** 3),
      angle = i * 2.4;
    const s = i % 7 === 0 ? 0.8 : 0.39;
    sparks.add(
      p.x + Math.cos(angle) * r,
      0.13 + (1 - u) * 3.4 + 5 * rand(i + 9) * Math.sin(Math.PI * u),
      p.z + Math.sin(angle) * r,
      s,
      s,
      angle,
      ivory,
      3 * (1 - u),
    );
  }
}
let time = 0,
  paused = q.has("fixed"),
  enabled = true,
  cam = q.get("cam") ?? "play";
function draw(t: number) {
  time = t;
  mixer.setTime(Math.min(t * 1.48, 1.64));
  const shake = reduced || t < IMPACT ? 0 : 0.16 * Math.exp(-(t - IMPACT) * 10);
  if (cam === "top") placeCamera(view.camera, 89.99, 56, pearl.x, -3.4);
  else placeCamera(view.camera, 55, 51, pearl.x + shake * Math.sin(t * 113), -3.4 + shake * Math.cos(t * 91));
  for (const b of batches) b.reset();
  charge(t);
  travel(t);
  impact(t);
  react(t);
  for (const b of batches) b.flush();
  root.visible = enabled;
  if (!enabled) light.intensity = 0;
  view.render(0);
}
function restart() {
  seal.open(0, 0.48);
  seal.pulse(RELEASE);
  seal.close(IMPACT, 0.92);
  draw(0);
}
const api = {
  ready: true,
  renderer: view.stage.renderer,
  layers: view.layers,
  pause(v: boolean) {
    paused = v;
  },
  step(dt: number) {
    if (!paused) throw Error("pause before stepping");
    draw(time + dt);
  },
  seek: draw,
  mode: restart,
  cam(c: string) {
    cam = c;
  },
  crowd(n: number) {
    foes =
      n > 0
        ? Array.from({ length: Math.min(200, n) }, (_, i) =>
            target(pearl.x + ((i % 20) - 9.5) * 1.82, -14 + Math.floor(i / 20) * 2.13),
          )
        : demo;
  },
  enable(v: boolean) {
    enabled = v;
  },
  async bench() {
    const savedTime = time,
      savedFoes = foes,
      savedEnabled = enabled,
      savedPause = paused,
      savedWings = showWings,
      savedSilk = showSilk;
    paused = true;
    api.crowd(200);
    try {
      const renderer = view.stage.renderer;
      if (wings) {
        enabled = true;
        const wingsOnly = await profile(renderer, (t, on) => {
          showWings = on;
          draw(t);
        });
        return { wingsOnly };
      }
      const pairOnly = await profile(renderer, (t, on) => {
        enabled = true;
        pair.visible = on;
        draw(t);
      });
      pair.visible = true;
      const whole = await profile(renderer, (t, on) => {
        enabled = on;
        draw(t);
      });
      if (!crested) return { pairOnly, whole };
      enabled = true;
      const headsOnly = await profile(renderer, (t, on) => {
        showHead = on;
        draw(t);
      });
      showHead = true;
      const silkOnly = await profile(renderer, (t, on) => {
        showSilk = on;
        draw(t);
      });
      return { pairOnly, whole, headsOnly, silkOnly };
    } finally {
      pair.visible = true;
      showHead = true;
      showSilk = savedSilk;
      showWings = savedWings;
      foes = savedFoes;
      enabled = savedEnabled;
      paused = savedPause;
      draw(savedTime);
    }
  },
  state: () => ({
    time,
    cam,
    dragons: 2,
    ...view.info(),
    foes: foes.length,
    contacts: foes.map((f) => f.hits.map((h) => h?.at)),
    inside: foes.filter((f) => f.dist <= RADIUS).length,
    v3: flights.map((f) => ({
      hitAt: time >= IMPACT ? IMPACT : undefined,
      total: f.path.total,
      minR: f.path.minRadius(),
      head: f.spine[0]!.toArray(),
      tip: f.spine[5]!.clone().project(view.camera).toArray(),
    })),
  }),
};
Object.assign(window, { __dragon: api });
restart();
let last = performance.now();
function loop(now: number) {
  if (!paused && time < 5.6) draw(time + Math.min(0.05, (now - last) / 1000));
  last = now;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.key === "1") {
    e.preventDefault();
    restart();
  }
  if (e.key.toLowerCase() === "t") {
    cam = cam === "top" ? "play" : "top";
    draw(time);
  }
});
if (q.get("ui") !== "0") {
  const panel = document.createElement("aside"),
    replay = document.createElement("button");
  replay.textContent = "Twin Dragons · Space";
  replay.onclick = restart;
  panel.append(replay);
  document.body.append(panel);
}
window.addEventListener(
  "pagehide",
  () => {
    seal.dispose();
    mixer.stopAllAction();
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    for (const t of images) t.dispose();
    for (const w of wolves) w.mesh.dispose();
    light.dispose();
    view.dispose();
  },
  { once: true },
);
