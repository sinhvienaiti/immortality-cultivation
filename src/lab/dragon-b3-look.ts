/** Energy dragon b3 look lab (06/12, dev-only, never built). The Blender b3 rig (legs already right) dressed as a
 * translucent golden qi dragon: Fresnel rim, inner core brightest at the chest (one accent), scale lines flowing to the
 * tail, subordinate belly plates, crest as soft emissive, tail dissolving into qi wisps, light motes. Only the thin
 * chest-rim core goes HDR; every halo term is clamped to 0.9 a channel; bloom 0.45.
 * Sprites reused from the VFX library: presence-kit/wisps-qi-rise.atlas.png, ice-ult/glint.png.
 * URL: ?view=side|top|belly|head|play&t=<seconds> ; window.__lab.view(name), .accent(). */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createRenderer, placeCamera } from "../view/renderer";
import { applyLook, LAB_ASSETS } from "./look";

const params = new URLSearchParams(location.search);
const host = document.getElementById("ic-lab");
if (!host) throw new Error("Lab host missing");
const view = createRenderer(host, "high");
view.pinPixelRatio(Number(params.get("dpr") ?? 1));
applyLook(view, { exposure: 0.8, bloom: 0.45, shadows: false, env: 0.15, sun: 0.4 });
view.scene.fog = null;
view.scene.background = new THREE.Color("#07090c");

const STEP = 1 / 60, LENGTH = 12, HOVER = 3;
const ACCENT_S = 0.17, ACCENT_GAIN = 0.62, ACCENT_W = 0.09; // peak core 1.62x the mid-body core
const GOLD = new THREE.Color(1.0, 0.72, 0.3);

// Dark ground.
const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ color: "#0c0f13", roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2;
view.layers.ground.add(ground);

const uniforms = {
  uTime: { value: 0 }, uGold: { value: GOLD }, uAccS: { value: ACCENT_S }, uAccG: { value: ACCENT_GAIN }, uAccW: { value: ACCENT_W },
  uInner: { value: 0 },
};
const vertex = /* glsl */`
  #include <common>
  #include <skinning_pars_vertex>
  attribute float aS; attribute float aApp; attribute float aAng;
  varying float vS; varying float vApp; varying float vAng; varying vec3 vN; varying vec3 vW;
  void main() {
    #include <skinbase_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 w = modelMatrix * vec4(transformed, 1.0);
    vW = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal);
    vS = aS; vApp = aApp; vAng = aAng;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const fragment = /* glsl */`
  uniform float uTime; uniform vec3 uGold; uniform float uAccS; uniform float uAccG; uniform float uAccW; uniform float uInner;
  varying float vS; varying float vApp; varying float vAng; varying vec3 vN; varying vec3 vW;
  vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
  // Distance to the nearest cell edge (scale lines).
  float cellEdge(vec2 p) {
    vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)); vec2 o = g + 0.5 + 0.38 * sin(6.2831 * h2(i + g)) - f;
      float d = dot(o, o); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return sqrt(d2) - sqrt(d1);
  }
  float n1(float x) { return fract(sin(x * 91.7) * 43758.5); }
  void main() {
    float s = vS;
    vec3 V = normalize(cameraPosition - vW);
    float ndv = abs(dot(normalize(vN), V));
    float fres = pow(1.0 - ndv, 2.6);
    float accent = 1.0 + uAccG * exp(-pow((s - uAccS) / uAccW, 2.0));
    float fade = 1.0 - 0.65 * smoothstep(0.55, 1.0, s);
    float belly = smoothstep(2.0, 2.7, abs(vAng)) * step(abs(vApp), 0.5);
    // Scale lines drift slowly toward the tail; narrower toward the tail.
    vec2 sp = vec2(s * 70.0 - uTime * 0.35, vAng / 6.2831853 * 12.0);
    float line = 1.0 - smoothstep(0.03, 0.11, cellEdge(sp));
    // Belly plates: soft transverse bands, kept dim.
    float plate = smoothstep(0.75, 0.95, fract(s * 55.0 - uTime * 0.35));
    vec3 col;
    if (uInner > 0.5) {
      // Back faces: deep inner glow seen through the shell.
      col = uGold * vec3(1.0, 0.82, 0.6) * 0.16 * accent * fade * (1.0 - 0.5 * belly);
    } else {
      float core = (1.0 - fres) * 0.14 * accent;
      float scales = line * 0.20 * accent * (1.0 - 0.6 * belly);
      float rim = fres * 0.5 * mix(1.0, 0.6, belly);
      col = uGold * (core + scales + rim + plate * belly * 0.07) * fade;
      if (vApp > 0.5) { // crest and mane: soft emissive flame, tallest at shoulder and hip
        float flick = 0.8 + 0.2 * sin(uTime * 3.0 + s * 40.0);
        col = vec3(1.0, 0.78, 0.38) * (0.26 + 0.24 * fres) * flick * accent * fade;
      } else if (vApp < -0.5) { // legs and claws: a step below the body
        col *= 0.8;
      }
      col = min(col, vec3(0.9));
      // The one HDR term: a thin silhouette core at the chest (blooms), nowhere else.
      col += vec3(1.0, 0.85, 0.55) * pow(fres, 7.0) * (accent - 1.0) * 2.4;
    }
    // Tail dissolve: erosion beyond s 0.86 into the wisps.
    float er = smoothstep(0.86, 1.0, s);
    if (er > 0.0 && n1(floor(vW.x * 14.0) + floor(vW.y * 14.0) * 7.0 + floor(vW.z * 14.0) * 13.0) < er * 0.9) discard;
    col *= 1.0 - er * 0.6;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const makeMat = (inner: boolean): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { ...uniforms, uInner: { value: inner ? 1 : 0 } }, vertexShader: vertex, fragmentShader: fragment,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: inner ? THREE.BackSide : THREE.FrontSide,
});

const tex = (path: string): THREE.Texture => { const t = new THREE.TextureLoader().load(LAB_ASSETS + path); t.colorSpace = THREE.SRGBColorSpace; return t; };

interface Lab { ready: boolean; view(name: string): void; accent(): { peak: number; mid: number; ratio: number }; step(n: number): void }
const api: Lab = {
  ready: false, view: () => undefined, step: () => undefined,
  accent: () => {
    const f = (s: number): number => 1 + ACCENT_GAIN * Math.exp(-(((s - ACCENT_S) / ACCENT_W) ** 2));
    return { peak: f(ACCENT_S), mid: f(0.5), ratio: f(ACCENT_S) / f(0.5) };
  },
};
(window as unknown as { __lab: Lab }).__lab = api;

let time = Number(params.get("t") ?? 2);
const bones: { bone: THREE.Bone; rest: THREE.Quaternion; i: number }[] = [];
const wisps: THREE.Mesh[] = [];
let motes: THREE.Points | null = null;
let currentView = params.get("view") ?? "play";
const tmpQ = new THREE.Quaternion(), axisY = new THREE.Vector3(0, 1, 0), axisZ = new THREE.Vector3(0, 0, 1);

new GLTFLoader().load(LAB_ASSETS + "models/energy-dragon-v2/energy-dragon.b3.rig.glb", (gltf) => {
  const root = gltf.scene;
  let skinned: THREE.SkinnedMesh | null = null;
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = o as THREE.SkinnedMesh; });
  if (!skinned) throw new Error("No skinned mesh");
  const mesh: THREE.SkinnedMesh = skinned;
  const geo = mesh.geometry;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!, size = bb.getSize(new THREE.Vector3());
  const ax = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
  const headIdx = mesh.skeleton.bones.findIndex((b) => b.name === "head");
  const headBind = new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[headIdx]!.clone().invert());
  const lo = bb.min.getComponent(ax), hi = bb.max.getComponent(ax);
  const headAtLo = Math.abs(headBind.getComponent(ax) - lo) < Math.abs(headBind.getComponent(ax) - hi);
  const pos = geo.getAttribute("position"), n = pos.count;
  const sArr = new Float32Array(n), app = new Float32Array(n), ang = new Float32Array(n);
  const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3; // a1/a2: the cross axes; "up" is the one with the larger crest extent
  const BINS = 80, cy = new Float64Array(BINS * 2), cnt = new Float64Array(BINS), dists: number[][] = Array.from({ length: BINS }, () => []);
  const v = new THREE.Vector3();
  const sOf = (i: number): number => { v.fromBufferAttribute(pos, i); const t = (v.getComponent(ax) - lo) / (hi - lo); return headAtLo ? t : 1 - t; };
  for (let i = 0; i < n; i++) { const s = sOf(i); sArr[i] = s; const b = Math.min(BINS - 1, Math.floor(s * BINS)); cy[b * 2]! += v.getComponent(a1); cy[b * 2 + 1]! += v.getComponent(a2); cnt[b]! += 1; }
  for (let b = 0; b < BINS; b++) { cy[b * 2]! /= Math.max(1, cnt[b]!); cy[b * 2 + 1]! /= Math.max(1, cnt[b]!); }
  // World up in geometry space (glTF is Y-up; the rig root may rotate).
  root.updateMatrixWorld(true);
  const upG = new THREE.Vector3(0, 1, 0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert()).normalize();
  const u1 = upG.getComponent(a1), u2 = upG.getComponent(a2);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i); const b = Math.min(BINS - 1, Math.floor(sArr[i]! * BINS));
    const d1 = v.getComponent(a1) - cy[b * 2]!, d2 = v.getComponent(a2) - cy[b * 2 + 1]!;
    dists[b]!.push(Math.hypot(d1, d2));
  }
  const radius = dists.map((d) => { const s = d.slice().sort((x, y) => x - y); return s[Math.floor(s.length * 0.45)] ?? 0; });
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i); const b = Math.min(BINS - 1, Math.floor(sArr[i]! * BINS));
    const d1 = v.getComponent(a1) - cy[b * 2]!, d2 = v.getComponent(a2) - cy[b * 2 + 1]!;
    const up = d1 * u1 + d2 * u2, side = d1 * u2 - d2 * u1, r = Math.hypot(d1, d2);
    ang[i] = Math.atan2(side, up); // 0 = back, ±π = belly
    app[i] = r > radius[b]! * 1.45 ? (up > 0 ? 1 : -1) : 0;
  }
  geo.setAttribute("aS", new THREE.BufferAttribute(sArr, 1));
  geo.setAttribute("aApp", new THREE.BufferAttribute(app, 1));
  geo.setAttribute("aAng", new THREE.BufferAttribute(ang, 1));
  mesh.material = makeMat(false);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  const inner = new THREE.SkinnedMesh(geo, makeMat(true));
  inner.renderOrder = 1; inner.frustumCulled = false;
  mesh.parent!.add(inner); inner.position.copy(mesh.position); inner.quaternion.copy(mesh.quaternion); inner.scale.copy(mesh.scale);
  inner.bind(mesh.skeleton, mesh.bindMatrix);

  // Normalise: length 12 m along world X, head at -X, hovering 3 m.
  const holder = new THREE.Group(); holder.add(root); view.layers.actors.add(holder);
  root.updateMatrixWorld(true);
  const wb = new THREE.Box3().setFromObject(root), ws = wb.getSize(new THREE.Vector3());
  const scale = LENGTH / Math.max(ws.x, ws.z);
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);
  const headW = mesh.skeleton.bones[headIdx]!.getWorldPosition(new THREE.Vector3());
  const c = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
  const dir = headW.clone().sub(c).setY(0).normalize();
  holder.rotation.y = Math.atan2(dir.z, -dir.x) * -1;
  holder.updateMatrixWorld(true);
  const c2 = new THREE.Box3().setFromObject(holder).getCenter(new THREE.Vector3());
  holder.position.set(-c2.x, HOVER - c2.y, -c2.z);
  const hw = mesh.skeleton.bones[headIdx]!.getWorldPosition(new THREE.Vector3());
  if (hw.x > holder.position.x + c2.x) holder.rotation.y += Math.PI; // ensure head at -X

  // Spine bones for the flying idle (spine_01 nearest the head).
  for (const b of mesh.skeleton.bones) { const m = /^spine_(\d+)$/.exec(b.name); if (m) bones.push({ bone: b, rest: b.quaternion.clone(), i: Number(m[1]) }); }

  // Tail wisps: 4 uneven crossed cards on the last spine bone, flame "up" along the tail direction.
  const tailBone = bones.slice().sort((a, b) => b.i - a.i)[0]?.bone;
  const wispTex = tex("vfx/presence-kit/wisps-qi-rise.atlas.png");
  if (tailBone) {
    const tailPos = tailBone.getWorldPosition(new THREE.Vector3()), prev = bones.slice().sort((a, b) => b.i - a.i)[3]!.bone.getWorldPosition(new THREE.Vector3());
    const tailDir = tailPos.clone().sub(prev).normalize();
    const specs = [[3.2, 0.34, 0.0, 0.7], [2.4, 0.26, 0.9, 0.55], [3.8, 0.3, -0.6, 0.5], [1.8, 0.22, 2.1, 0.6]] as const;
    specs.forEach(([len, wid, roll, gain], k) => {
      const m = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: wispTex }, uTime: uniforms.uTime, uCell: { value: (k * 5) % 16 }, uGain: { value: gain }, uGold: uniforms.uGold },
        vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: `uniform sampler2D uMap; uniform float uTime; uniform float uCell; uniform float uGain; uniform vec3 uGold; varying vec2 vUv;
          void main(){ float c = mod(uCell + floor(uTime * 10.0), 16.0); vec2 o = vec2(mod(c, 4.0), 3.0 - floor(c / 4.0)) * 0.25;
            float a = texture2D(uMap, o + vUv * 0.25).r; a *= smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y)) * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
            gl_FragColor = vec4(min(uGold * a * uGain, vec3(0.9)), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      const card = new THREE.Mesh(new THREE.PlaneGeometry(wid * 2, len).translate(0, len / 2 - 0.15, 0), m);
      card.renderOrder = 3;
      view.layers.fx.add(card);
      card.position.copy(tailPos).addScaledVector(tailDir, -0.3);
      card.quaternion.setFromUnitVectors(axisY, tailDir);
      card.rotateY(roll); card.rotateX((k % 2 ? 1 : -1) * 0.25 * (k + 1) * 0.4);
      wisps.push(card);
    });
  }

  // Light motes: 160 glints drifting along the body toward the tail.
  const spineW = bones.slice().sort((a, b) => a.i - b.i).map((b) => b.bone.getWorldPosition(new THREE.Vector3()));
  const N = 160, mp = new Float32Array(N * 3), seed = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { seed[i * 2] = Math.random(); seed[i * 2 + 1] = Math.random(); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute("position", new THREE.BufferAttribute(mp, 3)); mg.setAttribute("aSeed", new THREE.BufferAttribute(seed, 2));
  motes = new THREE.Points(mg, new THREE.ShaderMaterial({
    uniforms: { uMap: { value: tex("vfx/ice-ult/glint.png") }, uTime: uniforms.uTime, uGold: uniforms.uGold, uScale: { value: 360 } },
    vertexShader: `attribute vec2 aSeed; uniform float uTime; uniform float uScale; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.5 + aSeed.y * 2.0) + aSeed.x * 40.0), 3.0);
        gl_PointSize = uScale * (0.05 + 0.07 * aSeed.y) / -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uGold; varying float vA;
      void main(){ vec3 t = texture2D(uMap, gl_PointCoord).rgb; float l = max(t.r, max(t.g, t.b));
        gl_FragColor = vec4(min(uGold * l * vA * 0.9, vec3(0.9)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  motes.userData = { spineW, seed };
  motes.frustumCulled = false; view.layers.fx.add(motes);

  api.view(currentView);
  tick(0);
  api.ready = true;
});

function updateMotes(): void {
  if (!motes) return;
  const { spineW, seed } = motes.userData as { spineW: THREE.Vector3[]; seed: Float32Array };
  const p = motes.geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const s = (seed[i * 2]! + time * 0.025) % 1, f = s * (spineW.length - 1), k = Math.floor(f), t = f - k;
    const a = spineW[k]!, b = spineW[Math.min(k + 1, spineW.length - 1)]!;
    const r = 0.45 + 0.9 * seed[i * 2 + 1]! * (1 - 0.5 * s), th = seed[i * 2 + 1]! * 97 + time * 0.3;
    p.setXYZ(i, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + Math.sin(th) * r, a.z + (b.z - a.z) * t + Math.cos(th) * r);
  }
  p.needsUpdate = true;
}

function tick(dt: number): void {
  time += dt;
  uniforms.uTime.value = time;
  // Flying idle: a slow travelling wave down the spine, bigger toward the tail.
  for (const { bone, rest, i } of bones) {
    const k = i / 40, ph = time * 1.1 - k * 4.0;
    tmpQ.setFromAxisAngle(axisZ, Math.sin(ph) * 0.012 * (0.3 + k));
    bone.quaternion.copy(rest).multiply(tmpQ);
    tmpQ.setFromAxisAngle(axisY, Math.cos(ph) * 0.006 * (0.3 + k));
    bone.quaternion.multiply(tmpQ);
  }
  updateMotes();
}

api.view = (name: string) => {
  currentView = name;
  const cam = view.camera;
  ground.visible = name !== "belly";
  cam.fov = name === "play" ? 28 : 10; cam.up.set(0, 1, 0);
  const t = Math.tan(THREE.MathUtils.degToRad(5));
  if (name === "side") cam.position.set(0, HOVER, 7.6 / (t * cam.aspect));
  else if (name === "top") { cam.position.set(0, HOVER + 7.6 / (t * cam.aspect), 0.001); cam.up.set(0, 0, -1); }
  else if (name === "belly") { cam.position.set(0, HOVER - 7.6 / (t * cam.aspect), 0.001); cam.up.set(0, 0, -1); }
  else if (name === "head") cam.position.set(-2.4 / t - 6, HOVER, 0);
  if (name === "play") { cam.updateProjectionMatrix(); placeCamera(cam, 55, 34, 0, 0, HOVER); return; }
  cam.lookAt(name === "head" ? -6 : 0, HOVER, 0);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
};
api.step = (n: number) => { for (let i = 0; i < n; i++) tick(STEP); view.render(STEP); };

let acc = 0, last = performance.now();
const loop = (now: number): void => {
  acc += Math.min(0.25, (now - last) / 1000); last = now;
  if (api.ready && !params.has("freeze")) while (acc >= STEP) { tick(STEP); acc -= STEP; }
  if (api.ready) { api.view(currentView); view.render(STEP); }
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
