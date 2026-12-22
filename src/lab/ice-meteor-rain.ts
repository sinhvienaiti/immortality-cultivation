/** Dev-only xa74 controller: approved ice components, real beast art, radius-matched victims. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Renderer3D } from "../view/renderer";
import { ICE_METEOR, IceMeteorRainFx, type IceMeteorHost } from "../view/skills/ice-meteor-rain-fx";
import { IceMeteorRainAudio } from "../view/skills/ice-meteor-rain-audio";
import { smooth01 } from "../view/skills/fxkit";
import { IceMeteorV13 } from "./ice-meteor-v13";
import { IceMeteorV12 } from "./ice-meteor-v12";
import { IceMeteorV11 } from "./ice-meteor-v11";
import { IceMeteorV10 } from "./ice-meteor-v10";
import { IceMeteorV9, type Direction } from "./ice-meteor-v9";
import { IceMeteorV8 } from "./ice-meteor-v8";
import { IceMeteorV7 } from "./ice-meteor-v7";
import { IceMeteorV6, FINISH } from "./ice-meteor-v6";
import { IceMeteorV5 } from "./ice-meteor-v5";
import type { LabCaster } from "./caster";

interface CrowdPart { mesh: THREE.InstancedMesh; transform: THREE.Matrix4; species: number }
interface Victim { x: number; z: number; dx: number; dz: number; since: number; hits: number; lastK: number }

export class IceMeteorRainLab {
  readonly audio = new IceMeteorRainAudio();
  private readonly unlockAudio = (): void => { if (this.enabled) void this.audio.unlock().catch(() => undefined); };
  private readonly hideAudio = (): void => { if (document.hidden) this.audio.clear(); };
  private readonly leaveAudio = (): void => this.audio.dispose();
  onImpact: (index: number, x: number, z: number) => void = () => undefined;
  readonly fx: IceMeteorRainFx | IceMeteorV5 | IceMeteorV6 | IceMeteorV7 | IceMeteorV8 | IceMeteorV9 | IceMeteorV10 | IceMeteorV11 | IceMeteorV12 | IceMeteorV13;
  readonly ready: Promise<void>;
  private readonly crowdRoot = new THREE.Group();
  private readonly parts: CrowdPart[] = [];
  private readonly victims: Victim[] = [];
  private readonly recoil = new Float32Array(200 * 3);
  private readonly reached: Uint8Array;
  private readonly matrix = new THREE.Matrix4();
  private readonly world = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3(1, 1, 1);
  private readonly euler = new THREE.Euler();
  private readonly tint = new THREE.Color();
  private enabled = false;
  private count = 18;
  private clock = 0;
  private lastImpact = -1;
  private readonly impacts: { index: number; at: number; x: number; z: number }[] = [];

  constructor(private readonly view: Renderer3D, private readonly caster: LabCaster, private readonly originalHerd: THREE.Group, v5 = false, reduced = false, v6 = false, onLaunch?: () => void, v7 = false, v8 = false, v9?: Direction, v10 = false, v11 = false, v12 = false, v13 = false) {
    view.layers.actors.add(this.crowdRoot); this.crowdRoot.visible = false;
    const host: IceMeteorHost = { layer: view.layers.fx, camera: view.camera,
      hand: out => caster.hand(out), release: () => caster.release("k5", 0, -9),
      impact: (index, x, z) => { this.lastImpact = index; this.impacts.push({ index, at: this.clock, x, z }); this.audio.impact(index, x); this.onImpact(index, x, z); },
    };
    this.fx = v13 ? new IceMeteorV13(host, reduced, view.stage.renderer, onLaunch) : v12 ? new IceMeteorV12(host, reduced, view.stage.renderer, onLaunch) : v11 ? new IceMeteorV11(host, reduced, view.stage.renderer, onLaunch) : v10 ? new IceMeteorV10(host, reduced, view.stage.renderer, onLaunch) : v9 ? new IceMeteorV9(host, reduced, view.stage.renderer, v9, onLaunch) : v8 ? new IceMeteorV8(host, reduced, view.stage.renderer, caster, onLaunch) : v7 ? new IceMeteorV7(host, reduced, view.stage.renderer, caster, onLaunch) : v6 ? new IceMeteorV6(host, reduced, view.stage.renderer, caster, onLaunch) : v5 ? new IceMeteorV5(host, reduced, view.stage.renderer) : new IceMeteorRainFx(host, view.quality);
    // One byte per centre and victim. A single bitmask aliases centres 0 and 32.
    this.reached = new Uint8Array(this.fx.centres.length * 200);
    for (let i = 0; i < 200; i++) {
      // Readable groups for review; the same fixture expands to exactly 200 for the performance gate.
      const row = Math.floor(i / 10), col = i % 10;
      this.victims.push({ x: i < 18 ? ((i % 6) - 2.5) * 3.8 : (col - 4.5) * 3.7,
        z: i < 18 ? -3 - Math.floor(i / 6) * 6.0 : -2 - row * 1.25,
        dx: 0, dz: 0, since: -100, hits: 0, lastK: -1 });
    }
    window.addEventListener("pointerdown", this.unlockAudio);
    window.addEventListener("keydown", this.unlockAudio);
    document.addEventListener("visibilitychange", this.hideAudio); window.addEventListener("pagehide", this.leaveAudio);
    this.ready = Promise.all([this.fx.ready, this.loadCrowd(), this.audio.prepare().catch(() => undefined)]).then(() => undefined);
  }

  private async loadCrowd(): Promise<void> {
    const loader = new GLTFLoader();
    for (const [species, name] of ["blight-wolf", "tusk-boar"].entries()) {
      const gltf = await loader.loadAsync(`/art-src/lab/models/${name}.glb`);
      const root = gltf.scene; root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
      const factor = 1.9 / Math.max(size.x, size.z);
      const normal = new THREE.Matrix4().makeScale(factor, factor, factor);
      normal.setPosition(-(box.min.x + box.max.x) * factor / 2, -box.min.y * factor, -(box.min.z + box.max.z) * factor / 2);
      root.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const source = Array.isArray(o.material) ? o.material[0] : o.material;
        const material = (source as THREE.MeshStandardMaterial).clone();
        const inst = new THREE.InstancedMesh(o.geometry, material, 100);
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage); inst.frustumCulled = false;
        inst.castShadow = true; inst.receiveShadow = true;
        this.parts.push({ mesh: inst, transform: new THREE.Matrix4().multiplyMatrices(normal, o.matrixWorld), species });
        this.crowdRoot.add(inst);
      });
    }
  }

  activate(count = 18): void {
    this.enabled = true; this.count = Math.max(0, Math.min(200, Math.round(count)));
    this.originalHerd.visible = false; this.crowdRoot.visible = true;
  }
  cast(): boolean {
    this.activate(this.count); this.resetVictims(); this.lastImpact = -1; this.impacts.length = 0;
    this.caster.faceTo(0, -9);
    const accepted = this.fx.cast();
    if (accepted) { this.unlockAudio(); this.audio.begin(); }
    return accepted;
  }
  clear(): void { this.audio.clear(); this.fx.clear(); this.resetVictims(); }
  get active(): boolean { return this.enabled; }
  deactivate(): void { this.clear(); this.enabled = false; this.crowdRoot.visible = false; this.originalHerd.visible = true; }
  private resetVictims(): void { this.recoil.fill(0); this.reached.fill(0); for (const v of this.victims) { v.lastK = -1; v.hits = 0; v.since = -100; v.dx = v.dz = 0; } }
  private recoilAt(v: Victim, i: number, age: number): void {
    const rain = this.fx instanceof IceMeteorV13 && v.lastK !== FINISH;
    if (rain) age = Math.max(0, age - .032);
    const remain = 1 - smooth01(age / .16);
    const shove = .75 * smooth01(age / .12) * (1 - smooth01((age - 1.6) / .7));
    const hop = age < .48 ? (rain ? .84 : .55) * Math.sin(Math.PI * age / .48) : 0;
    const k = i * 3;
    this.pos.set(
      this.recoil[k]! * remain + v.dx * shove,
      this.recoil[k + 1]! * remain + hop,
      this.recoil[k + 2]! * remain + v.dz * shove,
    );
  }
  update(dt: number): void {
    if (!this.enabled) return;
    this.clock += dt; this.audio.advance(dt);
    const modern = this.fx instanceof IceMeteorV5 || this.fx instanceof IceMeteorV6 || this.fx instanceof IceMeteorV7 || this.fx instanceof IceMeteorV8 || this.fx instanceof IceMeteorV9 || this.fx instanceof IceMeteorV10 || this.fx instanceof IceMeteorV11 || this.fx instanceof IceMeteorV12 || this.fx instanceof IceMeteorV13;
    if (modern && this.fx.time >= 0 && this.fx.time < ICE_METEOR.charge) {
      this.caster.charge("k5", smooth01(this.fx.time / ICE_METEOR.charge), 0, -9);
    }
    this.fx.update(dt);
    this.audio.update(modern ? this.fx.audioTime() : this.fx.time);
    for (let k = 0; k < this.fx.centres.length; k++) {
      const radius = this.fx.waveRadius(k); if (radius <= 0) continue;
      const c = this.fx.centres[k]!, base = k * 200;
      for (let i = 0; i < this.count; i++) {
        if (this.reached[base + i]) continue;
        const v = this.victims[i]!, dx = v.x - c.x, dz = v.z - c.z, d = Math.hypot(dx, dz);
        if (d > radius) continue;
        this.reached[base + i] = 1;
        if (this.fx instanceof IceMeteorV6 || this.fx instanceof IceMeteorV7 || this.fx instanceof IceMeteorV8 || this.fx instanceof IceMeteorV9 || this.fx instanceof IceMeteorV10 || this.fx instanceof IceMeteorV11 || this.fx instanceof IceMeteorV12 || this.fx instanceof IceMeteorV13) {
          this.recoilAt(v, i, this.clock - v.since);
          this.pos.toArray(this.recoil, i * 3);
          // The shared tint and recoil use the same age. Skip one frame of
          // the three-frame hit pose in reduced motion, keeping its impulse.
          v.since = this.clock - (this.fx.reduced ? 1 / 60 : 0);
          if (this.fx instanceof IceMeteorV13) {
            v.lastK = k;
            const push = (k === FINISH ? 2.35 : k > FINISH ? 1.22 : 1.38) / Math.max(.01, d);
            v.hits++; v.dx = dx * push; v.dz = dz * push;
            continue;
          }
          const push = (k === FINISH ? 2.35 : k > FINISH ? .72 : 1) / Math.max(.01, d);
          v.hits++; v.dx = dx * push; v.dz = dz * push;
          continue;
        }
        if (modern) {
          // A second front can catch a beast mid-hop. Take off from the
          // previous pose instead of snapping it back to its original tile.
          this.recoilAt(v, i, this.clock - v.since);
          this.pos.toArray(this.recoil, i * 3);
        }
        v.hits++; v.since = this.clock; v.dx = dx / Math.max(.01, d); v.dz = dz / Math.max(.01, d);
      }
    }
    for (const part of this.parts) {
      let n = 0;
      for (let i = part.species; i < this.count; i += 2) {
        const v = this.victims[i]!, a = this.clock - v.since;
        this.recoilAt(v, i, a);
        this.pos.x += v.x;
        this.pos.z += v.z;
        this.euler.set(Math.sin(a * 11) * Math.exp(-a * 9) * .20, i * 1.71, 0);
        if (this.fx instanceof IceMeteorV13 && v.lastK !== FINISH && a < .48) {
          const kick = Math.exp(-Math.max(0, a - .04) * 9) * Math.cos(Math.max(0, a - .04) * 17);
          this.euler.x += .30 * kick;
          this.euler.z = -.24 * v.dx * kick;
        }
        this.quat.setFromEuler(this.euler);
        this.world.compose(this.pos, this.quat, this.scale); this.matrix.multiplyMatrices(this.world, part.transform);
        part.mesh.setMatrixAt(n, this.matrix);
        const ice = (1 - smooth01((a - 1.4) / .7)) * (v.hits ? 1 : 0);
        this.tint.setRGB(1 - ice * .25, 1 + ice * .12, 1 + ice * .35);
        if (a < 3 / 60) {
          if (this.fx instanceof IceMeteorV13 && v.lastK !== FINISH) this.tint.setRGB(1.08, 1.52, 1.84);
          else this.tint.setRGB(1.4, 2.0, 2.6);
        }
        part.mesh.setColorAt(n++, this.tint);
      }
      part.mesh.count = n; part.mesh.instanceMatrix.needsUpdate = true;
      if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
    }
  }
  state(): Record<string, unknown> {
    return { revision: this.fx.revision, components: this.fx instanceof IceMeteorV9 || this.fx instanceof IceMeteorV10 || this.fx instanceof IceMeteorV11 || this.fx instanceof IceMeteorV12 || this.fx instanceof IceMeteorV13 ? this.fx.direction : this.fx instanceof IceMeteorV6 || this.fx instanceof IceMeteorV7 || this.fx instanceof IceMeteorV8 ? "ice-sigil+xm36+shock+fracture+rocks" : this.fx instanceof IceMeteorV5 ? "formation-ice+r5+xm35+xm36" : "xm29-I1-I4+xm31-J1-J3+J4-fix1", enabled: this.enabled, count: this.count, time: this.fx.time, lastImpact: this.lastImpact,
      radius: this.fx instanceof IceMeteorV5 || this.fx instanceof IceMeteorV6 || this.fx instanceof IceMeteorV7 || this.fx instanceof IceMeteorV8 || this.fx instanceof IceMeteorV9 || this.fx instanceof IceMeteorV10 || this.fx instanceof IceMeteorV11 || this.fx instanceof IceMeteorV12 || this.fx instanceof IceMeteorV13 ? this.fx.radii : ICE_METEOR.radius, impacts: this.impacts, victimsHit: this.victims.slice(0, this.count).filter(v => v.hits > 0).length,
      hits: this.victims.slice(0, this.count).map(v => v.hits), audio: this.audio.state(), render: this.view.info() };
  }
  dispose(): void {
    window.removeEventListener("pointerdown", this.unlockAudio); window.removeEventListener("keydown", this.unlockAudio);
    document.removeEventListener("visibilitychange", this.hideAudio); window.removeEventListener("pagehide", this.leaveAudio);
    this.audio.dispose();
    this.fx.dispose(); this.crowdRoot.removeFromParent();
    for (const p of this.parts) { p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); }
    this.originalHerd.visible = true;
  }
}
