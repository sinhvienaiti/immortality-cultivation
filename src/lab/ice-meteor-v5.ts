/** M · xa156. One overhead formation, five scattered volleys and a single
 * finishing fall. All clocks below are world seconds, including the debris. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { uploadLivePrefix } from "../view/buffer-upload";
import { warmTextures } from "../view/warm-textures";
import { createFormation } from "../view/fx/formation";
import { clamp01, easeOutCubic, lerp, Rand, smooth01 } from "../view/skills/fxkit";
import { ICE_METEOR, type IceMeteorHost } from "../view/skills/ice-meteor-rain-fx";
import { loadIceArt, type Tint } from "./ice-meteor-art";

const blue: Tint = [0.13, 0.54, 0.9],
  pale: Tint = [0.56, 0.81, 0.9],
  white: Tint = [1, 1, 1];
const hot: Tint = [3.6, 5, 6],
  spark: Tint = [1.45, 2.7, 3.8];
const fade = (age: number, start: number, end: number) => 1 - smooth01((age - start) / (end - start));
const out = (t: number) => easeOutCubic(clamp01(t));
const launch = [ICE_METEOR.charge, 1.78, 2.31, 2.98, 3.49, 4.53];
export const FINISH = launch.length - 1;
const duration = 7.78;
const drop = (wave: number, x: number, z: number, size: number, radius: number, port: number, delay = 0) => ({
  wave,
  x,
  z,
  size,
  radius,
  port,
  side: delay > 0,
  start: launch[wave]! + delay,
  flight: wave === FINISH ? 0.87 : delay ? 0.72 : ICE_METEOR.flight,
});
// The first six indices retain the lab sound graph's priorities. The outriders
// arrive just after their leader, before the next part of the field lights up.
const drops = [
  drop(0, -6, -6, 3.8, 7, -2),
  drop(1, 9, -11, 3.5, 6, 2.5),
  drop(2, -11, -14, 3.4, 6.2, -3),
  drop(3, 7, -2, 4, 7.5, 1.6),
  drop(4, -3, -12, 3.9, 7, 0),
  drop(FINISH, 1, -7.5, 6.6, 11, -3.3),
  drop(0, 3, -15, 2, 4, 1, 0.27),
  drop(1, -13, -3, 2.2, 4.4, -2.5, 0.23),
  drop(1, 14, -6, 1.85, 3.8, 4, 0.4),
  drop(2, 5, -16, 2.5, 4.8, 1.5, 0.28),
  drop(3, -9, -9, 2.1, 4, -4, 0.21),
  drop(4, 12, -14, 2.5, 4.2, 3.6, 0.19),
  drop(4, -4, -0.5, 2.4, 4.5, -1.6, 0.36),
];
const skyZ = -9;
const skyY = (t: number) => 14.4 + 7.8 * smooth01((t - 0.93) / 1.1);
const artRoot = "/art-src/lab/vfx/ice/";

const forward = new THREE.Vector3(0, 0, 1);
const up = new THREE.Vector3(0, 1, 0);
const filament: Tint = [0.19, 1, 0];
const mantle: Tint = [0.42, 0.42, 0];
const outer: Tint = [0.55, 0.24, 0];
const shadow: Tint = [.004, .019, .054];
const frostTint: Tint = [0.31, 0.72, 0.9];

export class IceMeteorV5 {
  private readonly flat = new URLSearchParams(location.search).get("meteorFlat") === "1";
  readonly revision = this.flat ? "xa156-v5" : "xa156b-v5";
  private readonly axis = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly rocks: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  private readonly lights: THREE.PointLight[] = [];
  readonly centres = drops.map((d) => new THREE.Vector3(d.x, 0, d.z));
  readonly radii = drops.map((d) => d.radius);
  readonly ready: Promise<void>;
  time = -1;
  private readonly group = new THREE.Group();
  private readonly gate = createFormation({ element: "ice", radiusM: 8.4 });
  // Keep four of the sixteen perimeter haze cards. The ice gate already
  // carries a luminous rim and the caster supplies the airborne snow.
  private readonly spareMist = this.gate.group.children.filter(
    (o) => o.name.startsWith("formation-mist-") && Number(o.name.split("-").pop()) % 4 !== 0,
  );
  private readonly art;
  private readonly models: THREE.Group[] = [];
  private readonly pool = new THREE.Object3D();
  private spikes!: THREE.InstancedMesh;
  private used = 0;
  private readonly hand = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly dir = new THREE.Vector3();
  private readonly light = new THREE.PointLight(0x86ddff, 0, 18, 1.8);
  private readonly rng = new Rand(156);
  private readonly chips = Array.from({ length: 90 }, () => ({
    angle: this.rng.range(0, Math.PI * 2),
    reach: this.rng.range(0.27, 1.12),
    speed: this.rng.range(4, 12),
    spin: this.rng.range(-9, 9),
    size: this.rng.range(0.18, 0.87),
    lag: this.rng.range(0.025, 0.112),
  }));
  private turn = 0;
  private mirror = 1;
  private castNo = 0;

  constructor(
    private host: IceMeteorHost,
    private reduced: boolean,
    renderer: THREE.WebGLRenderer,
  ) {
    this.group.name = "ice-meteor-v5";
    this.group.visible = false;
    host.layer.add(this.group, this.light);
    this.art = loadIceArt(this.group, host.camera, !this.flat);
    this.lights.push(this.light);
    // A pair covers closely spaced contacts without moving a lit source.
    if (!this.flat) {
      const second = this.light.clone();
      host.layer.add(second);
      this.lights.push(second);
    }
    this.gate.group.rotation.x = -0.48;
    this.group.add(this.gate.group);
    this.ready = Promise.all([this.art.ready, this.gate.ready, this.loadModels(), this.flat ? undefined : this.loadRocks()]).then(() =>
      warmTextures(renderer, [...this.art.textures, ...this.gate.textures(), ...this.maps]),
    );
  }

  private readonly maps = new Set<THREE.Texture>();
  private readonly bitmaps = new Set<ImageBitmap>();

  private async loadModels(): Promise<void> {
    const loader = new GLTFLoader();
    const [fan, ...bodies] = await Promise.all([
      loader.loadAsync(artRoot + "spikes-3d-xm35/cluster-3m-fan.glb"),
      ...["A", "B"].map((id) => loader.loadAsync(artRoot + "meteor-3d/r5/lab-8k/ice-meteor-" + id + ".glb")),
    ]);
    const part = fan.scene.getObjectByProperty("isMesh", true) as THREE.Mesh;
    const frost = part.material as THREE.MeshStandardMaterial;
    frost.color.setRGB(0.33, 0.69, 0.97);
    frost.emissiveIntensity = this.flat ? .67 : 1.21;
    if (!this.flat) {
      frost.color.setRGB(.48, .81, 1);
      frost.roughness = .56;
    }
    this.spikes = new THREE.InstancedMesh(part.geometry, frost, 58);
    for (const t of Object.values(frost)) if (t instanceof THREE.Texture) this.maps.add(t);
    this.spikes.frustumCulled = false;
    this.spikes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.spikes);
    for (const body of bodies) {
      // Tripo's detached fragments extend along -X. Pivot on the shell,
      // not the bounds of the entire export (which include the wake).
      const model = body.scene;
      model.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const mat = o.material as THREE.MeshStandardMaterial;
        if (mat instanceof THREE.MeshPhysicalMaterial) mat.transmission = 0;
        for (const t of Object.values(mat)) if (t instanceof THREE.Texture) this.maps.add(t);
        if (mat.map) {
          mat.emissive.setRGB(0.72, 1.02, 1.15);
          mat.emissiveIntensity = 1.3;
        }
      });
    }
    // The 4K maps caused 40–65 ms stalls at first visibility even on
    // a second cast. Keep all PBR channels at 4x the largest projected body.
    const sources = new Set([...this.maps].map((t) => t.source));
    for (const source of sources) {
      const image = source.data as ImageBitmap;
      if (image.width <= 1024) continue;
      const scaled = await createImageBitmap(image, {
        resizeWidth: 1024,
        resizeHeight: 1024,
        resizeQuality: "high",
        colorSpaceConversion: "none",
      });
      source.data = scaled;
      this.bitmaps.add(scaled);
    }
    for (let i = 0; i < drops.length; i++) {
      const model = bodies[i % 2]!.scene.clone();
      this.group.add(model);
      this.models.push(model);
    }
  }

  private async loadRocks(): Promise<void> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const names = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"];
    await Promise.all(names.map(async (name, i) => {
      const { scene } = await loader.loadAsync("/art-src/lab/models/stress-props/" + name + ".glb");
      const part = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      const geo = part.geometry, pos = geo.getAttribute("position");
      if (pos.normalized) {
        const xyz = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3);
        for (let j = 0; j < pos.count; j++) xyz.setXYZ(j, pos.getX(j), pos.getY(j), pos.getZ(j));
        geo.setAttribute("position", xyz);
      }
      geo.center();
      const extent = geo.boundingBox!.getSize(new THREE.Vector3());
      geo.scale(1 / extent.x, 1 / extent.y, 1 / extent.z);
      const mat = part.material;
      for (const t of Object.values(mat)) if (t instanceof THREE.Texture) this.maps.add(t);
      mat.transparent = true;
      mat.opacity = .86;
      mat.roughness = .23;
      mat.emissive.setRGB(.008, .043, .124);
      mat.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
          #include <map_fragment>
          float rock=dot(diffuseColor.rgb,vec3(.3,.59,.11));
          diffuseColor.rgb=vec3(.16,.48,.88)*(.18+rock*1.64);
        `).replace("#include <emissivemap_fragment>", `
          #include <emissivemap_fragment>
          float rim=1.-clamp(dot(normal,normalize(vViewPosition+vec3(.00001))),0.,1.);
          totalEmissiveRadiance+=vec3(.42,.68,.84)*rim*rim*rim;
        `);
      };
      const mesh = new THREE.InstancedMesh(geo, mat, 128);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.name = "xa156b/" + name;
      this.rocks[i] = mesh;
      this.group.add(mesh);
    }));
  }

  private fragment(id: number, x: number, y: number, z: number, w: number, yaw: number, roll: number): void {
    if (w < .008) return;
    const mesh = this.rocks[id % 2 === 0 ? 0 : 1 + (id % 4 >> 1)]!, p = this.pool;
    if (mesh.count >= mesh.instanceMatrix.count) return;
    p.rotation.set(roll, yaw, .73 * roll, "YXZ");
    p.scale.set(w * (.6 + .2 * (id % 5)), w * (.21 + .1 * (id % 4)), w * (.19 + .11 * (id % 4)));
    p.updateMatrix();
    const m = p.matrix.elements;
    const base = .49 * Math.hypot(m[1]!, m[5]!, m[9]!);
    p.matrix.setPosition(x, y + base, z);
    mesh.setMatrixAt(mesh.count++, p.matrix);
    if (y < .65) this.art.relief!.shade.put(true, x, .075, z, w * 2.9, w * 2.4, yaw, shadow, .86 * fade(y, 0, .65));
  }

  cast(): boolean {
    this.clear();
    this.time = 0;
    this.mirror = this.castNo++ % 2 ? -1 : 1;
    this.turn = this.rng.range(0, Math.PI * 2);
    for (const [i, d] of drops.entries()) this.centres[i]!.x = d.x * this.mirror;
    this.gate.open(0.26, 0.76);
    this.gate.close(1.23, 0.42);
    this.group.visible = true;
    return true;
  }
  clear(): void {
    this.group.visible = false;
    for (const lamp of this.lights) lamp.intensity = 0;
    this.time = -1;
  }

  /** Re-time only the existing six launch cues. Impacts follow contact directly. */
  audioTime(): number {
    const t = this.time;
    if (t < launch[0]!) return t;
    let i = 0;
    while (i < FINISH && t >= launch[i + 1]!) i++;
    const elapsed = t - launch[i]!;
    const local = i === FINISH ? elapsed : (elapsed * ICE_METEOR.stagger) / (launch[i + 1]! - launch[i]!);
    return ICE_METEOR.charge + i * ICE_METEOR.stagger + local;
  }
  waveRadius(i: number): number {
    const d = drops[i]!,
      a = this.time - d.start - d.flight;
    if (a < 0 || a > 0.7) return 0;
    return d.radius * out((a + 0.01) / (i === FINISH ? 0.47 : 0.34));
  }

  update(dt: number): void {
    if (this.time < 0) return;
    const prev = this.time,
      t = (this.time += dt);
    if (t >= duration) {
      this.clear();
      return;
    }
    this.art.begin();
    for (const mesh of this.rocks) mesh.count = 0;
    this.used = 0;
    for (const lamp of this.lights) lamp.intensity = 0;
    this.charge(t);
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i]!,
        hit = d.start + d.flight;
      if (i === 0 && prev < d.start && t >= d.start) {
        this.gate.pulse(d.start);
        this.host.release();
      }
      if (prev < hit && t >= hit) this.host.impact(i, this.centres[i]!.x, d.z);
      this.models[i]!.visible = false;
      if (t >= d.start - 0.19 && t < hit + 0.18) this.fall(i, t - d.start);
      if (t >= hit) {
        if (this.flat) this.contact(i, t - hit);
        else this.shatter(i, t - hit);
      }
    }
    if (t <= 1.65 || this.gate.group.visible) {
      this.gate.sample(t, 0.54 + 0.55 * fade(t, 1.17, 1.82), t, this.reduced);
      for (const mist of this.spareMist) mist.visible = false;
    }
    this.spikes.count = this.used;
    this.spikes.visible = this.used > 0;
    if (this.used) this.spikes.instanceMatrix.needsUpdate = true;
    for (const mesh of this.rocks) {
      mesh.visible = mesh.count > 0;
      uploadLivePrefix(mesh.instanceMatrix, mesh.count);
    }
    this.art.end();
  }

  private charge(t: number): void {
    const art = this.art;
    const y = skyY(t);
    this.gate.group.position.set(0, y, skyZ);
    const strength = smooth01(t / 0.36) * fade(t, 1.15, 1.49);
    if (strength > 0) {
      this.host.hand(this.hand);
      const { x, y: h, z } = this.hand;
      this.light.position.copy(this.hand);
      this.light.intensity = 12 * strength;
      art.light.put(false, x, h, z, 4, 4, 0, blue, strength);
      art.flash.put(false, x, h, z, 7, 5, t, pale, strength);
      art.star.put(false, x, h, z, 1.7, 1.7, t, spark, strength);
      const burst = t - launch[0]!;
      if (burst >= 0) art.rays.put(false, x, h, z, 8, 8, 0, hot, fade(burst, 0, 0.18) * (this.reduced ? 0.6 : 1));
      // A stream of ice grains climbs out of shot before the first fall.
      for (let n = 0; n < (this.reduced ? 60 : 121); n++) {
        const p = clamp01((t - n * 0.0054) / 0.68),
          r = Math.sin(p * Math.PI);
        const a = 2.4 * n + p * 2.1,
          w = 0.19 + (0.48 * (n % 7)) / 7;
        art.star.put(false, x + r * Math.sin(a) * 1.95, h + p * p * 24, z - 10 * p, w, w * (1 + 2 * p), 0, spark, strength * r);
        if (n % 5 === 0)
          art.chips[n % 3]!.put(
            false,
            x + r * Math.sin(a) * 1.75,
            h + p * p * 22,
            z - 10 * p,
            w,
            w * 1.46,
            a,
            white,
            strength * r,
          );
      }
    }
    const sky = smooth01((t - 0.23) / 0.55) * fade(t, 1.38, 1.92);
    art.light.put(false, 0, y, skyZ, 17, 6, 0, blue, 0.48 * sky);
    if (strength > 0) {
      const { x, y: h, z } = this.hand;
      art.light.put(true, x, 0.06, z, 8, 8, 0, blue, strength * 0.78);
      art.spray.put(true, x, 0.09, z, 8, 5.4, -t, pale, strength * 0.74);
      art.vapour.put(true, x, 0.12, z, 8, 7, 0.36, white, 0.41 * strength, Math.min(47, t * 26));
      for (let j = 0; j < 5; j++) {
        const p = clamp01((t - j * 0.13) / 0.67),
          a = j * 2.4;
        const width = 2.1 + p * 1.3;
        art.spray.put(
          false,
          x + Math.sin(a) * Math.sin(p * Math.PI),
          h + 22 * p * p,
          z - 10 * p,
          width * 1.24,
          width,
          1.25,
          pale,
          strength * Math.sin(p * Math.PI) * 0.6,
        );
      }
    }
    for (let j = 0; j < (this.reduced ? 40 : 92); j++) {
      const p = (j * 0.618 + t * 0.32) % 1,
        a = j * 2.4,
        r = 4 + (j % 13) * 0.86;
      const w = 0.13 + 0.28 * Math.sin(a + t * 3) ** 4;
      art.star.put(
        false,
        r * Math.cos(a) + p * 1.4,
        (1 - p) * 16,
        skyZ + r * Math.sin(a),
        w,
        w,
        a,
        pale,
        Math.sin(p * Math.PI) * smooth01(t / 0.54) * fade(t, 5.7, 7.6),
      );
    }
  }

  private fall(i: number, age: number): void {
    const d = drops[i]!,
      c = this.centres[i]!,
      model = this.models[i]!,
      art = this.art;
    const entry = smooth01((age + 0.19) / 0.21),
      u = clamp01(age / d.flight);
    const v = 0.16 * u + 0.84 * u * u;
    const sx = this.mirror * d.port,
      sy = skyY(Math.min(this.time, d.start)),
      endY = 0.29 * d.size;
    const pos = this.pos.set(lerp(sx, c.x, v), lerp(sy, endY, v), lerp(skyZ, c.z, v));
    const dir = this.dir.set(c.x - sx, endY - sy, c.z - skyZ).normalize();
    const size = d.size * entry * (0.79 + 0.21 * v);
    model.visible = age < d.flight;
    model.position.copy(pos);
    model.scale.setScalar(size / 2.65);
    // B has an unfinished, flat -Y underside. Bank about the flight
    // axis with local +Y lifted toward the eye, never tumbling past it.
    this.normal.subVectors(this.host.camera.position, pos).normalize();
    this.side.crossVectors(dir, this.normal).normalize();
    this.normal.crossVectors(this.side, dir);
    model.quaternion.setFromRotationMatrix(this.basis.makeBasis(dir, this.normal, this.side));
    model.rotateX(0.45 * Math.sin(this.turn + i * 1.9 + age * 3.2));
    model.rotateZ(0.22 + 0.12 * Math.cos(i + age * 4));
    const glow = entry * fade(age - d.flight, 0, 0.16);
    const { x, y, z } = pos;
    art.spray.put(false, x, y, z, size * 2.3, size * 2.3, age + i, pale, 0.44 * glow);
    art.star.put(
      false,
      x + size * 0.27,
      y + size * 0.27,
      z + size * 0.38,
      size * 0.56,
      size * 0.56,
      age,
      hot,
      glow * (0.51 + 0.28 * Math.sin(11 * age)),
    );
    art.light.put(false, x, y, z, size * 2.6, size * 2.6, 0, blue, 0.72 * glow);
    art.light.put(true, x, 0.06, z, size * 3, size * 3, 0, blue, v * glow * 0.78);
    art.flash.put(false, sx, sy, skyZ, 13, 8, 0, spark, entry * fade(age, 0.01, 0.17));
    if (!this.flat) {
      this.trail(i, age, size, sy, sx, endY, glow);
      return;
    }
    // Project the actual direction so a foreshortened fall has a short wake.
    dir.transformDirection(this.host.camera.matrixWorldInverse);
    const angle = Math.atan2(dir.y, dir.x),
      len = (size * 2.7 + 2) * Math.hypot(dir.x, dir.y) * out(u * 3);
    const trail = glow * smooth01(u * 4),
      frame = (this.time * 24 + i * 7) % 36;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const tx = x - 0.47 * dx * len,
      ty = y - 0.47 * dy * len * 0.574,
      tz = z + 0.47 * dy * len * 0.819;
    art.wake.put(false, tx, ty, tz, len, size * 3.6, angle, white, trail, frame);
    art.wake.put(false, tx + 0.12 * size, ty, tz, len, size * 4.3, angle + 0.09, pale, trail * 0.68, (frame + 12) % 36);
    art.spray.put(false, tx, ty, tz, len * 1.35, size * 1.15, angle - 0.32, spark, 0.41 * trail);
    art.flakes.put(false, tx, ty, tz, size * 1.38, len, angle - Math.PI / 2, white, trail * 0.66, frame);
    for (let j = 0; j < (this.reduced ? 9 : 19); j++) {
      const p = (j * 0.618 + this.time * 1.85) % 1,
        a = j * 2.4 + age * 3;
      const r = size * (0.35 + p * 0.37),
        lx = Math.cos(a) * r,
        ly = Math.sin(a) * r;
      const w = size * (j % 5 ? 0.08 : 0.25);
      art.star.put(
        false,
        x + lx - dx * len * p,
        y + (ly - dy * len * p) * 0.574,
        z - (ly - dy * len * p) * 0.819,
        w,
        w * 1.65,
        angle - Math.PI / 2,
        spark,
        glow * Math.sin(p * Math.PI),
      );
    }
  }

  private trail(i: number, age: number, size: number, sy: number, sx: number, endY: number, glow: number): void {
    if (age <= 0) return;
    const d = drops[i]!, c = this.centres[i]!, art = this.art, layers = art.relief!;
    const { x, y, z } = this.pos;
    const seed = this.turn + i * 2.4;
    const gain = glow * smooth01(age / .24);
    // The centreline is straight but acceleration is quadratic. Re-evaluate
    // earlier centres rather than extending along a screen projection.
    const span = Math.min(age, .39);
    const past = clamp01((age - span) / d.flight);
    const v = past * (.16 + .84 * past);
    const length = this.axis.set(lerp(sx, c.x, v), lerp(sy, endY, v), lerp(skyZ, c.z, v)).distanceTo(this.pos);
    this.axis.copy(this.dir).negate();
    this.rotation.setFromUnitVectors(forward, this.axis);
    const count = this.reduced ? 6 : 8;
    for (let j = 0; j < count; j++) {
      const inner = j < 3;
      const phase = seed + (inner ? j * 2.094 : 1.05 + (j - 3) * 1.257) + age * (inner ? 6 : 4.8);
      layers.ribbons.put(false, x, y, z, size, size, 0, inner ? filament : j % 2 ? mantle : outer,
        gain * (inner ? .95 : .87), (age * 24 + j * 7 + i) % 36, phase, length * (1 - .06 * (j % 4)), this.rotation);
    }
    for (let j = 0; j < (this.reduced ? 14 : 25); j++) {
      const delay = ((j * .618 + age / .55) % 1) * .55;
      if (delay >= age) continue;
      const u = clamp01((age - delay) / d.flight);
      const f = u * (.16 + .84 * u), a = seed + j * 2.4 + delay * 2;
      const ch = this.chips[(i * 11 + j) % 90]!;
      const rad = size * (.21 + (.52 + ch.reach) * delay);
      const px = lerp(sx, c.x, f) + Math.cos(a) * rad;
      const pz = lerp(skyZ, c.z, f) + Math.sin(a) * rad;
      const py = lerp(sy, endY, f) - 5 * delay * delay;
      const alpha = gain * Math.sin(delay / .55 * Math.PI) * smooth01(u * 4.8);
      const w = size * ch.size * .092;
      this.fragment(j, px, py, pz, w * alpha, a, ch.spin * delay);
      art.star.put(false, px, py, pz, w * 2.6, w * 3.2, a, spark, alpha * (.61 + .39 * Math.sin(21 * age + j)));
      if (j % 2 === 0) {
        const width = size * (.97 + delay);
        layers.plume.put(false, px, py, pz, width, width * 1.63, 0, pale, .43 * alpha * fade(delay, .19, .47),
          4 + delay * 47, 0, width, this.rotation.setFromAxisAngle(up, a));
      }
    }
  }

  private shatter(i: number, age: number): void {
    const d = drops[i]!, big = i === FINISH, r = d.radius;
    const { x, z } = this.centres[i]!, art = this.art, layers = art.relief!;
    const tail = fade(age, big ? 1.32 : 1.08, big ? 2.36 : 2.34);
    if (tail <= .001) return;
    const rot = i * 2.4 + this.turn, soft = this.reduced ? .6 : 1;
    const flash = fade(age, .026, .12) * soft;
    const w = this.reduced ? .8 * r : r;
    const intensity = (big ? 112 : d.side ? 28 : 59) * fade(age, .024, .235) * soft;
    const lamp = this.lights[0]!.intensity <= this.lights[1]!.intensity ? this.lights[0]! : this.lights[1]!;
    if (intensity > lamp.intensity) {
      lamp.position.set(x, 1.8, z);
      lamp.intensity = intensity;
    }
    const diameter = w * (.25 + .09 * out(age / .095));
    layers.core.put(false, x, diameter * .36, z, diameter, diameter, 0, hot, flash, 0, 0, diameter,
      this.rotation.setFromAxisAngle(up, rot + age * 3));
    art.rays.put(false, x, .95, z, w * 1.75, w * 1.58, rot, hot, flash * .49);
    art.light.put(false, x, .8, z, r * 1.65, r * 1.32, 0, blue, fade(age, .02, .39) * soft);
    if (age < .27) {
      for (let j = 0; j < (big ? 18 : d.side ? 5 : 10) * soft; j++) {
        const ch = this.chips[(j + 7 * i) % 90]!, a = rot + ch.angle;
        const len = w * (.32 + ch.reach) * (.5 + .5 * out(age / .15));
        this.axis.set(Math.cos(a), ch.speed * .093, Math.sin(a)).normalize();
        this.rotation.setFromUnitVectors(forward, this.axis);
        layers.jets.put(false, x, .44, z, w * (.07 + .15 * ch.size), 1, 0, spark,
          soft * (.32 + .6 * ch.reach) * fade(age, .024, .125 + .081 * ch.size), 0, 0, len, this.rotation);
      }
    }
    const front = this.waveRadius(i);
    const lift = r * (.05 + .046 * Math.sin(Math.min(1, age / .46) * Math.PI));
    layers.crest.put(true, x, .085, z, front * 2.6, front * 2.6, rot, pale, fade(age, .07, .49) * .83, 0, 0, lift);
    if (big && age > .09) {
      const w2 = 24 * out((age - .09) / .48);
      layers.crest.put(true, x, .09, z, w2, w2, rot + .84, blue, fade(age, .16, .65) * .64, 0, 0, lift * .57);
    }
    const cold = fade(age, .14, 1.44);
    const reveal = .57 * out(age / .44) * (.45 + .55 * tail);
    const span = r * (big ? 3.53 : 3.02);
    layers.freeze.put(true, x, .048, z, span, span * (.83 + .11 * Math.sin(rot)), rot, pale, tail, reveal, cold);
    layers.freeze.put(true, x, .057, z, span * .59, span * .54, rot + 1.17, frostTint, tail * .85, reveal, cold);
    art.drift.put(true, x + age * .45, .13, z, r * 2.6, r * 2.24, rot, white,
      .33 * tail * soft * smooth01(age / .38), (age * 22 + i) % 36);
    layers.underIce.put(true, x, .037, z, span * .86, span * .78, rot, blue,
      tail * .34, reveal, cold * .16);
    const spikes = big ? 9 : d.side ? 2 : 4 + i % 2;
    for (let j = 0; j < spikes; j++) {
      const ch = this.chips[(i * 7 + j) % 90]!;
      const a = rot + j * 2.4 + ch.spin * .034;
      const dx = Math.cos(a), dz = Math.sin(a);
      const rad = j === 0 ? .075 : .21 + .49 * ch.reach;
      const px = x + dx * r * rad, pz = z + dz * r * rad;
      const born = .045 + rad * .24 + ch.lag * .42;
      const rise = smooth01((age - born) / (.135 + ch.size * .09));
      const melt = tail * fade(age, .98 + ch.reach * .41, 1.79 + ch.reach * .42);
      if (rise * melt > .002) {
        const h = (big ? 1.42 : d.side ? .64 : .98) * (j === 0 ? 1.22 : .5 + ch.size * .92);
        const s = h * (.38 + ch.reach * .19);
        this.pool.position.set(px, -2.27 * h * (1 - rise) - h * (1 - melt), pz);
        this.pool.rotation.set(.12 * Math.sin(a), -a + .34 * Math.cos(ch.angle), -.13 - .64 * rad, "YXZ");
        this.pool.scale.set(s * (.71 + .29 * melt), h * melt, s);
        this.pool.updateMatrix();
        this.spikes.setMatrixAt(this.used++, this.pool.matrix);
        layers.shade.put(true, px, .076, pz, s * 8, s * 5, a, shadow, .89 * rise * melt);
        art.star.put(false, px, 1.65 * h * rise * melt, pz, s, s, a, spark, rise * melt * (.5 + .38 * Math.sin(age * 9 + a)));
      }
      // Stagger the vertical burst behind the shock, lifting then settling.
      const b = age - .048 - .052 * ch.reach;
      if (b <= 0 || b >= 1.45) continue;
      const edge = r * (.11 + .57 * rad) * out(b / .6);
      const liftY = (big ? 4 : d.side ? 1.6 : 2.76) * (.67 + .44 * ch.reach)
        * out(b / .46) * fade(b, .38, 1.28);
      const width = r * (.78 + .32 * ch.size);
      const high = width * (1.04 + .47 * ch.reach);
      layers.plume.put(false, x + dx * edge, .18 + liftY, z + dz * edge, width, high, 0, white,
        .49 * soft * smooth01(b / .115) * fade(b, .46, 1.32), Math.min(47, b * 31 + ch.lag * 40), 0, width,
        this.rotation.setFromAxisAngle(up, a + .39 * b));
      const reach = front * .91;
      art.flakes.put(false, x + dx * reach, liftY * .6, z + dz * reach, width * .65, high * .63, a, pale,
        .46 * soft * smooth01(b / .1) * fade(b, .23, .78), (b * 24 + 7 * j) % 36);
      art.spray.put(false, x + dx * reach, .36 + lift * out(b / .25), z + dz * reach,
        r * .83, r * .47, a, pale, .55 * soft * fade(b, .12, .51));
    }
    const count = (big ? 49 : d.side ? 9 : 21) * soft;
    for (let n = 0; n < count; n++) {
      const ch = this.chips[(n + 13 * i) % 90]!;
      const b = age - ch.lag;
      if (b < 0) continue;
      // Closed-form gravity, two lossy rebounds, then friction to rest.
      let left = b, travel = 0, speed = 1, height = 0;
      let vy = ch.speed * (big ? 1.16 : d.side ? .69 : .93);
      for (let hit = 0; hit < 3; hit++) {
        const dt = Math.min(left, vy / 12);
        height = dt * (vy - 12 * dt);
        travel += speed * dt;
        left -= dt;
        if (left <= 0) break;
        vy *= .32;
        speed *= .55;
      }
      const roll = clamp01(left / .31);
      travel += speed * .31 * roll * (1 - .5 * roll);
      const a = ch.angle + rot, reach = ch.reach * r * (.11 + travel * .96);
      const px = x + Math.cos(a) * reach, pz = z + Math.sin(a) * reach;
      const alpha = smooth01(b / .052) * tail;
      const s = ch.size * (big ? 1.16 : d.side ? .57 : .82);
      this.fragment(i + n, px, height, pz, s * alpha, a, ch.spin * travel);
      art.star.put(false, px, height + s * .33, pz, s * 1.15, s, a, spark,
        alpha * (.53 + .46 * Math.sin(n + age * 15)) * fade(b, .64, 1.49));
    }
  }

  private contact(i: number, a: number): void {
    const d = drops[i]!,
      big = i === FINISH,
      c = this.centres[i]!,
      art = this.art;
    const { x, z } = c,
      r = d.radius,
      rot = i * 2.4 + this.turn;
    const tail = fade(a, big ? 1.32 : 1.08, big ? 2.36 : 2.34);
    if (tail <= 0.001) return;
    const soft = this.reduced ? 0.6 : 1;
    const flash = fade(a, 0.02, 0.147) * soft;
    const flashSize = this.reduced ? 0.8 * r : r;
    const light = (big ? 110 : d.side ? 22 : 56) * fade(a, 0.025, 0.32);
    if (light > this.light.intensity) {
      this.light.intensity = light;
      this.light.position.set(x, 2, z);
    }
    art.rays.put(false, x, 1, z, flashSize * 2.13, flashSize * 1.95, rot, hot, flash);
    art.flash.put(false, x, 0.8, z, flashSize * 4.1, flashSize * 1.9, 0, hot, flash);
    art.light.put(false, x, 0.7, z, r * 1.68, r * 1.32, 0, blue, fade(a, 0.05, 0.42));
    const front = this.waveRadius(i);
    art.wave.put(true, x, 0.115, z, front * 2.6, front * 2.6, 0, pale, fade(a, 0.08, 0.52) * 0.85);
    if (big && a > 0.09) {
      const w = 24 * out((a - 0.09) / 0.48);
      art.wave.put(true, x, 0.12, z, w, w, 0, blue, fade(a, 0.19, 0.67) * 0.66);
    }
    const cool = fade(a, 0.18, 1.46),
      spread = out((a + 0.01) / 0.34);
    const size = r * (big ? 3.85 : 3.1) * spread;
    // A second, smaller patch keeps fine fresh fractures at the centre
    // while the leading edge spreads into the neighbouring impacts.
    art.ice.put(true, x, 0.064, z, size * 0.38, size * 0.44, rot + 0.6, pale, 0.95 * tail, 0, cool);
    art.rays.put(false, x, 0.42, z, r * 0.84, r * 0.74, rot, pale, fade(a, 0.17, 0.69) * 0.86);
    art.glaze.put(true, x, 0.038, z, size, size * 0.92, rot, blue, 0.62 * tail, 0, cool * 0.43);
    art.ice.put(true, x, 0.055, z, size * 1.18, size, rot, pale, tail, 0, cool);
    if (big) {
      art.ice.put(true, x, 0.07, z, size * 0.76, size * 0.81, rot + 1.27, pale, 0.89 * tail, 0, cool);
    }
    art.vapour.put(
      true,
      x,
      0.15,
      z,
      r * 2.7,
      r * 2.95,
      rot,
      white,
      smooth01((a - 0.055) / 0.16) * fade(a, 0.36, 1.43) * 0.49 * soft,
      Math.min(47, a * 29),
    );
    for (let j = 0; j < (big ? 8 : 3); j++) {
      const ang = rot + j * 2.4 + 0.22 * Math.sin(j * 3.78 + i),
        rad = r * (0.32 + 0.12 * (j % 4)) * out(a / 0.46);
      const px = x + Math.cos(ang) * rad,
        pz = z + Math.sin(ang) * rad;
      art.spray.put(true, px, 0.16, pz, r * 1.16, r * 0.68, -ang + 0.72, pale, fade(a, 0.12, 0.53) * 0.42);
      art.vapour.put(
        true,
        px,
        0.17,
        pz,
        r * 1.36,
        r * 1.58,
        ang,
        white,
        smooth01((a - 0.075) / 0.19) * fade(a, 0.42, 1.38) * 0.39 * soft,
        Math.min(47, a * 31),
      );
      const rim = front * 0.91;
      art.spray.put(
        true,
        x + Math.cos(ang) * rim,
        0.18,
        z + Math.sin(ang) * rim,
        r * (0.78 + 0.16 * Math.sin(ang)),
        r * 0.59,
        1.23 - ang,
        spark,
        fade(a, 0.14, 0.48) * (big ? 0.46 : 0.34),
      );
      art.drift.put(
        true,
        px + a * 0.65,
        0.19,
        pz,
        r * 1.18,
        r * 0.83,
        -ang,
        white,
        tail * soft * smooth01((a - 0.14) / 0.3) * 0.32,
        (a * 24 + j * 5) % 36,
      );
      const growth = smooth01((a - 0.08 - j * 0.019) / 0.2) * tail;
      if (growth > 0.003 && (!d.side || j === 0)) {
        const s = (big ? 0.76 : d.side ? 0.36 : 0.56) * (0.78 + Math.sin(ang) * 0.21);
        this.pool.position.set(x + Math.cos(ang) * rad * 0.69, -2 * s * (1 - growth), z + Math.sin(ang) * rad * 0.69);
        this.pool.rotation.set(0.08, -ang, -0.21);
        this.pool.scale.set(s * 0.79, s * (0.55 + 0.55 * growth), s * 0.77);
        this.pool.updateMatrix();
        this.spikes.setMatrixAt(this.used++, this.pool.matrix);
      }
    }
    // Two scales of ejecta, evaluated from launch coordinates through landing.
    const count = (big ? 88 : d.side ? 17 : 39) * soft;
    for (let n = 0; n < count; n++) {
      const ch = this.chips[n]!,
        b = a - ch.lag;
      if (b < 0 || b > 1.18) continue;
      const landing = (ch.speed + Math.sqrt(ch.speed * ch.speed + 19.6)) / 28;
      const angle = ch.angle + rot,
        reach = ch.reach * r * out(Math.min(b, landing) / 0.8);
      const px = x + Math.cos(angle) * reach,
        pz = z + Math.sin(angle) * reach;
      const py = 0.45 + ch.speed * b - 14 * b * b;
      const alpha = smooth01(b / 0.04) * fade(b, 0.64, 1.18);
      const w = ch.size * (big ? 1.4 : d.side ? 0.67 : 0.89);
      art.chips[n % 3]!.put(false, px, Math.max(0.1, py), pz, w, w * 1.43, angle + Math.min(b, landing) * ch.spin, white, alpha);
      art.star.put(false, px, Math.max(0.2, py) + w * 0.3, pz, w, w, angle, hot, alpha * (0.52 + 0.48 * Math.cos(n + a * 19)));
      if (b < 0.36) {
        const theta = Math.atan2(py - Math.sin(angle) * reach * 1.43, Math.cos(angle) * reach * 1.74);
        art.star.put(false, px, Math.max(0.15, py), pz, w * (4.6 - 7 * b), w * 0.47, theta, spark, alpha * fade(b, 0.12, 0.36));
      }
    }
  }

  dispose(): void {
    this.clear();
    for (const lamp of this.lights) lamp.removeFromParent();
    for (const mesh of this.rocks) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.gate.dispose();
    this.art.dispose();
    this.spikes?.dispose();
    const owned = new Set<THREE.Material>();

    for (const model of [...this.models.slice(0, 2), this.spikes])
      model?.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        owned.add(o.material);
      });
    for (const m of owned) m.dispose();
    for (const t of this.maps) t.dispose();
    for (const image of this.bitmaps) image.close();
    this.group.removeFromParent();
  }
}
