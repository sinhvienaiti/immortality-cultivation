import { backstage } from "../../backstage";
import { prepareGrain, usesFilmGrain } from "./grain";
import { disposePrivate } from "../../match-resources";
/**
 * Runs a lab module of this folder as a skill of the game: places it (frame.ts), sets its clock to the sim's, and answers what it asks of
 * its page. The module sees the crowd (its swords fly at it) but hurts nobody: the blows, the shoves and the flashes are the sim's (sim/forge.ts).
 */
import * as THREE from "three";
import { disposeTree, type Compiled } from "../../dispose-tree";
import type { FrameInfo } from "../../../app/contracts";
import { filmSeed } from "../../../content/data/sky-whale-clock";
import { whaleStrikes, MIRROR } from "../../../content/data/forge";
import { equippedSkills, skillById } from "../../../content/data/skill-registry";
import type { BeastState, ForgeFx, SkillId, World } from "../../../content/types";
import { mToU } from "../../../sim/fixed";
import { bellStrain } from "../../../sim/bell-wall";
import { bellGuards } from "../../../sim/wards";
import type { SkillFx, SkillViewHost } from "../skill-views";
import type { TargetField } from "../targets";
import { inkForLow } from "./low-ink";
import { ForgeFrame } from "./frame";
import type { FlyingSwordV3Host } from "./host";
import type { LocalCourt } from "./local-court";
import { labHerd, type LabHerd } from "./lab/herd";
import { PageLamp } from "./lab/lamp";
import { FORGE } from "./light-skill-kit";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";

export interface ForgeModule {
  readonly group: THREE.Group;
  /** Absent: `ready` turns true once the files are in. */
  readonly loaded?: Promise<void>;
  readonly ready: boolean;
  readonly error: string | null;
  active: boolean;
  clock: number;
  /** Private scenes drawn by prepareWater, outside the stage's own compilation. */
  linkFilm?(renderer: THREE.WebGLRenderer): Promise<void>;
  prepareWater?(renderer: THREE.WebGLRenderer): void | Generator<void, void>;
  /** What it draws into pictures of its own. */
  readonly apart?: THREE.Object3D | readonly THREE.Object3D[];
  /** Moves the eye while it plays, in its own frame (the lab's play camera). */
  cameraLift?(camera: THREE.PerspectiveCamera): void;
  dispose?(): void;
  /** While true the module's frame goes with the hero. */
  readonly carried?: boolean;
  /** The rules stopped a strike at the shield it draws; it came from here. */
  blocked?(x: number, z: number, heavy: boolean): void;
  /** Its ending comes `seconds` before its time; `skipped` is how much. */
  hurry?(seconds: number): void;
  readonly skipped?: number;
  /** How worn what it raised is, 0…1 (sim/bell-wall.ts). */
  worn?(strain: number): void;
  cast(seed?: number): void;
  update(dt: number): void;
  clear(): void;
}
export type ForgePage = FlyingSwordV3Host & { dim(k: number): void; mountPass(pass: Pass): void; rise(): void; rubble(): void; launch(): void; airY(): number; slam(ms?: number, px?: number, seconds?: number): void; /** How light the world is, 0…1: the darkest of what all skills ask (scene-dim.ts). */ daylight(): number;
  /** Take a reference picture before applying the film's own lighting. */
  withDaylight(draw: () => void): void;
  /** The camera that draws the page, its scene and renderer; what of it is alive (hidden while a skill takes a picture of the bare court). */ readonly eye: THREE.PerspectiveCamera; readonly scene: THREE.Scene; readonly renderer?: THREE.WebGLRenderer; alive(): THREE.Object3D[]; /** With `ForgeLook.court`. */ court?: LocalCourt; /** The picture of one self of the hero, beside his own. */ readonly echo?: boolean; /** The Low picture: drawn straight to the canvas, without the post chain. */ low?(): boolean;
  /** Drawn on the canvas after the post chain and before the numbers; returns its removal. */ overlay(o: { draw(r: THREE.WebGLRenderer): void; warm?(r: THREE.WebGLRenderer): Promise<void> }): () => void;
  /** Asks for the camera from the cast on (skill-camera.ts). */ readonly shot: { begin(path: readonly import("../../skill-camera").SkillCameraKey[], slack?: number): number; cancel(token: number): void };
  /** The foes with everything a lab asks of its herd. */ readonly herd: LabHerd;
  /** Stands in for a light of the lab's scene: one of the four lamps every skill shares, so nothing is relinked. */ lamp(colour: number, power: number, reach: number, decay?: number): PageLamp };
export interface ForgeLook {
  /** Prepare CPU data before allocating a scene. A factory can carry private data for this cast. */
  prepare?(): Promise<ForgeLook["make"] | void>;
  make(parent: THREE.Object3D, page: ForgePage, base: string, reduced: boolean): ForgeModule;
  /** The hero may walk while it plays: the module asks where he stands. */
  readonly follows?: true;
  /** Lab metres from the casting feet to the film's origin. */
  readonly forward?: number;
  /** Tick of its last blow, for skills that are not content/data/forge.ts's. */
  readonly last?: number;
  /** It breaks and bends the world: the page gives it the shared court (world-court.ts). */
  readonly court?: true;
  /** Its fragment shaders march rays from the eye. */
  readonly marched?: true;
  /** It has frames of its own and stands in the world's metres: the page is not turned or moved under it. */
  readonly world?: true;
  /** It may be drawn at another size than the lab's. */
  readonly exact?: true;
  /** That size; its law uses the same number (content/data/night-skills.ts SKILL_SCALE). */
  readonly scale?: number;
  /** Colour of its short light, and the lab's screen answers to jolt(1) and jolt(2): hit stop ms, px, seconds, roll. */
  readonly light: string;
  readonly jolt: readonly [readonly [number, number, number, number], readonly [number, number, number, number]];
}

const TIERS: Readonly<Record<string, number>> = { swarm: 0, small: 1, medium: 2, elite: 3, general: 3, king: 4, boss: 4 }, U = 1 / mToU(1);
/** The sim's beasts in the module's frame, by their slots: to fly at, never to hurt. */
class Crowd implements TargetField {
  size = 0;
  private readonly beasts: (BeastState | undefined)[] = [];
  private readonly p = new THREE.Vector3();
  constructor(private readonly frame: ForgeFrame) {}
  see(world: World): void { this.beasts.length = 0; for (const b of world.beasts.list) if (b.alive && b.slot < 250) this.beasts[b.slot] = b; this.size = this.beasts.length; }
  private at(i: number): THREE.Vector3 { const b = this.beasts[i]; return b ? this.frame.toLocal(this.p.set(b.x * U, 0, b.z * U)) : this.p.set(0, 0, 1e4); }
  alive(i: number): boolean { return this.beasts[i]?.alive === true; }
  x(i: number): number { return this.at(i).x; }
  z(i: number): number { return this.at(i).z; }
  midY(): number { return .8; }
  radius(): number { return .6; }
  tier(i: number): number { return TIERS[this.beasts[i]?.tier ?? "small"] ?? 1; }
  nearest(x: number, z: number, maxR: number, skip = -1): number { let best = -1, d = maxR * maxR; for (let i = 0; i < this.size; i++) { if (i === skip || !this.alive(i)) continue; const p = this.at(i), e = (p.x - x) ** 2 + (p.z - z) ** 2; if (e < d) { d = e; best = i; } } return best; }
  inCircle(x: number, z: number, r: number, out: Int32Array): number { let n = 0; for (let i = 0; i < this.size && n < out.length; i++) { if (!this.alive(i)) continue; const p = this.at(i); if ((p.x - x) ** 2 + (p.z - z) ** 2 <= r * r) out[n++] = i; } return n; }
  inCapsule(ax: number, az: number, bx: number, bz: number, half: number, out: Int32Array): number {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let n = 0;
    for (let i = 0; i < this.size && n < out.length; i++) { if (!this.alive(i)) continue; const p = this.at(i), u = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / l2)); if ((p.x - ax - dx * u) ** 2 + (p.z - az - dz * u) ** 2 <= half * half) out[n++] = i; }
    return n;
  }
  hit(): boolean { return false; }
}
/** A kit's refraction pass keeps its own scene of warp meshes, a full-screen target and a cover. The pass releases its full-screen quad separately. */
export function freePass(pass?: Pass, compiled?: Compiled): void {
  const own = pass as Partial<{ scene: THREE.Scene; material: THREE.Material; target: THREE.WebGLRenderTarget }> | undefined;
  if (own?.scene instanceof THREE.Scene) disposeTree([own.scene], own.material ? [own.material] : [], compiled);
  if (own?.target) disposePrivate(own.target);
}
/** A cast further behind the sim than this was lost (a view attached mid-cast). */
const LOST_S = .5;

export class ForgeView implements SkillFx {
  readonly ready: Promise<void>;
  private readonly frameOf: ForgeFrame;
  private readonly page: ForgePage;
  private readonly crowd: Crowd;
  private readonly textures = new Set<THREE.Texture>();
  private readonly at = new THREE.Vector3();
  private last: number;
  private module: ForgeModule | null = null;
  private pass?: Pass;
  private directLight?: { value: number };
  private court?: LocalCourt;
  private readonly lamps: PageLamp[] = [];
  /** The play camera's own lens while a module may change it; 0: untouched. */
  private lens = 0;
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private castId = -1;
  private castTick = 0;
  private seat = -1;
  /** Where the cast was made. */
  private stood = { x: 0, z: 0 };
  private reach = 12;
  private disposed = false;
  private real = 0;

  /** `echo`: the picture of one self of the hero (sim/mirror.ts). What belongs to the whole screen stays the hero's own: no dark, no pass,
   * no shake, no lamp, and its light leans to jade so four casts read as four. */
  constructor(private readonly host: SkillViewHost, private readonly skill: SkillId, private readonly look: ForgeLook, private readonly echo?: { readonly index: number; readonly dx: number; readonly dz: number }) {
    // A skill on trial (try-skills.ts) says its own last tick and has no entry yet.
    const effect = look.last === undefined ? skillById(skill).def.effect : null;
    this.last = look.last ?? (effect?.kind === "forge" ? effect.strikes.at(-1)!.tick : 0);
    const frame = this.frameOf = new ForgeFrame(host.layer, "forge-" + skill + (echo ? "-echo-" + echo.index : "")), local = (out: THREE.Vector3) => frame.toLocal(out);
    this.crowd = new Crowd(frame);
    this.page = {
      echo: echo !== undefined, low: () => host.stage.quality?.() === "low", eye: host.camera, scene: host.scene, renderer: host.renderer, alive: () => host.scene.children.filter(o => !(o as THREE.Light).isLight && !o.getObjectByName("ground-field") && o !== host.layer && !o.getObjectById(host.layer.id)), herd: labHerd(this.crowd, host.scene),
      lamp: (colour, power, reach, decay) => { const lamp = new PageLamp(colour, power, reach, decay); this.lamps.push(lamp); return lamp; },
      overlay: o => echo ? () => {} : host.stage.overlay?.(o) ?? (() => {}),
      shot: { begin: (path, slack) => echo ? 0 : host.skillCamera?.begin(path, { seat: this.seat, castTick: this.castTick, returnSeconds: 3.9, ...(slack === undefined ? {} : { about: { ...this.stood, slack } }) }) ?? 0, cancel: token => host.skillCamera?.cancel(token) },
      camera: frame.camera, targets: this.crowd, caster: out => { if (!look.follows && !look.world || this.seat < 0) { out.set(0, 0, 0); return; } host.feet(this.seat, out); out.x += echo?.dx ?? 0; out.z += echo?.dz ?? 0; local(out.setY(0)); }, hand: out => { host.hand(this.seat < 0 ? host.seat : this.seat, out); out.x += echo?.dx ?? 0; out.z += echo?.dz ?? 0; local(out); }, aim: out => { out.set(0, 0, -this.reach); },
      anticipate() {}, release() {}, blow: () => false, knock() {}, rise() {}, rubble() {}, launch() {}, airY: () => 0,
      slam: (ms = 0, px = 2, seconds = .1) => { if (echo || this.seat !== host.seat) return; if (ms) host.stop(ms); host.jolt(px, seconds, px >= 8 ? .3 : 0); },
      jolt: tier => { if (echo || tier === 0 || this.seat !== host.seat) return; const [ms, px, seconds, roll] = look.jolt[tier - 1]!; if (ms) host.stop(ms); host.jolt(px, seconds, roll); },
      light: (at, gain) => { if (!echo) host.light(frame.toWorld(this.at.copy(at)), gain, look.light); },
      upload: t => { if (this.released) disposePrivate(t); else this.textures.add(t); },
      dim: k => { if (echo) return; if (k > .995) host.stage.dim.drop(skill); else host.stage.dim.ask(skill, { light: k, props: k, sky: k, ward: k, grade: Math.min(1, (1 - k) * 2.2) }); },
      daylight: () => host.stage.dim.levels?.light ?? 1,
      withDaylight: draw => host.stage.dim.withDaylight(draw, host.stage.lamps.others(this)),
      mountPass: pass => { this.pass = pass; if (!echo) host.stage.mount(pass); },
    };
    this.ready = this.load().finally(() => {
      this.loading = false;
      if (this.disposed) this.release();
    });
  }
  private loading = true;
  private released = false;
  private detached = false;
  private async load(): Promise<void> {
    const film = usesFilmGrain(this.skill);
    if (this.host.uploadFilm && typeof Worker !== "undefined") {
      await prepareGrain(this.skill);
      if (this.disposed) return;
    }
    if (this.look.court && !this.echo) {
      const { LocalCourt, courtHost } = await import("./local-court");
      if (this.disposed) return;
      this.court = this.page.court = new LocalCourt(courtHost(this.host), this.frameOf);
    }
    const prepared = !this.echo && this.look.prepare ? await this.look.prepare() : undefined;
    if (this.disposed) return;
    await backstage.turn();
    if (this.disposed) return;
    const module = this.module = (prepared ?? this.look.make)(this.frameOf.root, this.page, FORGE + "vfx/", this.host.reduced());
    await module.loaded;
    while (!this.disposed && !module.ready && !module.error) await new Promise(done => setTimeout(done, 40));
    if (module.error) throw new Error(module.error);
    if (this.disposed) return;
    if (this.echo) this.jade(module.group);
    if (!this.look.world) { this.frameOf.adopt(this.look.marched, undefined, this.look.exact); for (const tree of module.apart ? [module.apart].flat() as THREE.Object3D[] : []) this.frameOf.adopt(this.look.marched, tree, this.look.exact); }
    this.frameOf.root.traverse(o => { if (o instanceof PageLamp && !this.lamps.includes(o)) this.lamps.push(o); });
    await this.court?.world.ready;
    if (this.disposed) return;
    if ((film || this.skill === "nhu-lai") && this.host.renderer instanceof THREE.WebGLRenderer && this.host.uploadFilm) {
      await this.host.uploadFilm(this.textures);
      if (this.disposed) return;
      await module.linkFilm?.(this.host.renderer);
      if (this.disposed) return;
    }
    if (module.prepareWater && this.host.renderer) {
      this.frameOf.look(this.host.camera);
      const work = module.prepareWater(this.host.renderer);
      if (work) {
        // No renderer state or visibility changes may cross a yield.
        try {
          while (!this.disposed) {
            await backstage.turn(true);
            if (this.disposed || work.next().done) break;
          }
        } finally { work.return(); }
        if (this.disposed) return;
      }
    }
    // These films sum HDR light before the output pass on High. On the direct
    // canvas, compress just their emissive layers, never the captured court.
    if (this.skill === "thien-thach" || this.skill === "kiem-khong") {
      this.directLight = { value: 0 };
      inkForLow(module.group, this.directLight, (mesh, m) =>
        m.blending === THREE.AdditiveBlending || mesh.name.startsWith("half-fire-"));
    }
    // compileAsync traverses hidden meshes too. Only the original cast mounts a pass.
    await this.host.warm(module.group, [...this.textures], this.echo ? undefined : this.pass);
  }

  private jade(tree: THREE.Object3D): void {
    const lean = [[.004, .020, .020], [.02, .17, .20], [.13, .62, .60], [1.10, 1.75, 1.62], [4.0, 4.6, 4.2]].map(c => new THREE.Vector3(...c)), seen = new Map<unknown, THREE.Vector3[]>();
    tree.traverse(o => {
      const m = (o as THREE.Mesh).material, own = m instanceof THREE.ShaderMaterial ? m.uniforms.uRamp?.value as THREE.Vector3[] | undefined : undefined;
      if (!own || !(m instanceof THREE.ShaderMaterial)) return;
      if (!seen.has(own)) seen.set(own, own.map((c, i) => c.clone().lerp(lean[i] ?? c, [.8, .8, .72, .55, .35][i] ?? .5).multiplyScalar(i > 2 ? .55 : .85)));
      m.uniforms.uRamp = { value: seen.get(own)! };
    });
  }

  get live(): boolean { return this.module?.active === true && this.castId >= 0; }
  get landed(): boolean { return this.live && (this.module!.clock + (this.module!.skipped ?? 0)) * 60 >= this.last; }
  get inner(): unknown { return this.module; }

  onEvent({ forge, seat }: { readonly forge?: ForgeFx; readonly seat: number }, world: World): void {
    const module = this.module;
    if (!forge || !module) return;
    if (forge.stage === "forge-cast") {
      const x = forge.x / 1000, z = forge.z / 1000, dx = forge.toX / 1000 - x, dz = forge.toZ / 1000 - z, d = Math.hypot(dx, dz);
      // A film round the hero himself has no way of its own: it looks north.
      this.begin(world, forge.castId, forge.castTick, seat, x, z, d > .01 ? dx / d : 0, d > .01 ? dz / d : -1, d || 1, this.look.scale);
    } else if (forge.stage === "forge-end" && forge.cancelled && forge.castId === this.castId) this.clear(false);
    else if (forge.stage === "forge-siege" && forge.castId === this.castId) module.hurry?.(forge.skip / 60);
    else if (forge.stage === "forge-block" && forge.castId === this.castId && module.blocked) { const p = this.frameOf.toLocal(this.at.set(forge.x / 1000, 0, forge.z / 1000)); module.blocked(p.x, p.z, false); }
  }
  begin(world: World, castId: number, castTick: number, seat: number, x: number, z: number, dx: number, dz: number, reach: number, scale = 1): void {
    if (!this.module) return;
    this.castId = castId; this.castTick = castTick; this.seat = seat; this.stood = { x, z }; this.reach = reach / scale; this.real = 0;
    if (this.look.world) this.frameOf.place(0, 0, 0, -1); else {
      const ahead = (this.look.forward ?? 0) * scale;
      this.frameOf.place(x + dx * ahead, z + dz * ahead, dx, dz, scale);
    }
    this.frameOf.look(this.host.camera); this.crowd.see(world);
    if (this.skill === "phi-kinh") this.last = whaleStrikes(castId).at(-1)!.tick;
    this.module.cast(this.skill === "mua-kiem" ? 38 + castId % 2 : filmSeed(castId));
  }
  /** The module follows the sim's clock, so a pause or a hit stop never parts the picture from the blows. */
  private run(seconds: number): void {
    const module = this.module;
    if (!module || !this.live) return;
    if (this.directLight) {
      const exposure = this.host.renderer?.toneMappingExposure ?? 1;
      this.directLight.value = this.page.low?.() ? exposure * .32 : 0;
    }
    const dt = seconds - module.clock;
    if (dt > LOST_S * 4) { this.clear(false); return; }
    if (module.carried && this.seat >= 0) { this.host.feet(this.seat, this.at); this.frameOf.carry(this.at.x, this.at.z); }
    this.frameOf.look(this.host.camera);
    // Long frames in steps: the module spawns by passed marks and moves its swords by time.
    for (let left = Math.max(0, dt); this.live;) { const step = Math.min(left, 1 / 30); if (this.court) this.court.world.now = module.clock + step; module.update(step); left -= step; if (left <= 1e-6) break; }
    this.court?.world.frame(module.clock);
    if (!this.echo) for (let i = 0; i < this.lamps.length; i++) { const l = this.lamps[i]!, size = this.frameOf.root.scale.x; this.host.stage.lamps.set(this, i, l.parent ? l.getWorldPosition(this.at) : this.frameOf.toWorld(this.at.copy(l.position)), l.color, module.active ? l.intensity * size * size : 0, l.distance * size, l.decay); }
    if (!module.active) { this.castId = -1; if (this.lens) { this.host.camera.fov = this.lens; this.host.camera.updateProjectionMatrix(); this.lens = 0; } }
  }
  frame(world: World, info: FrameInfo): void { if (this.live) this.crowd.see(world); if (this.live && this.module!.worn) { const cast = world.skills.forge?.find(c => c.id === this.castId); if (cast?.wall) this.module!.worn(bellStrain(cast, world.tick) / 1000); } this.run((world.tick + info.alpha - this.castTick) / 60); this.real = this.module?.clock ?? 0; }
  private answer(foe: BeastState): void { const p = this.frameOf.toLocal(this.at.set(foe.x * U, 0, foe.z * U)); this.module!.blocked!(p.x, p.z, true); }
  /** A strike from afar was stopped (local/zones.ts): it came from the boss, or from whoever stands nearest. */
  onBlock(seat: number, world: World): void {
    if (!this.live || seat !== this.seat || !this.module!.blocked || !bellGuards(world, seat)) return; const near = (b: BeastState) => { const p = this.frameOf.toLocal(this.at.set(b.x * U, 0, b.z * U)); return b.boss ? -1 : p.x * p.x + p.z * p.z; };
    let foe: BeastState | null = null, d = Infinity; for (const b of world.beasts.list) if (b.alive) { const e = near(b); if (e < d) { d = e; foe = b; } } if (foe) this.answer(foe);
  }
  playOut(_world: World, info: FrameInfo): void { this.real += info.dt; this.run(this.real); }
  clear(won: boolean): void {
    if (won && this.landed) return;
    if (this.lens) { if (this.host.camera.fov !== this.lens) { this.host.camera.fov = this.lens; this.host.camera.updateProjectionMatrix(); } this.lens = 0; }
    this.module?.clear(); this.castId = -1; if (this.lamps.length) this.host.stage.lamps.drop(this); if (!this.echo) this.host.stage.dim.drop(this.skill);
  }
  /** The lab's camera move, made in the module's frame and brought back to the world. */
  frameCamera(camera: THREE.PerspectiveCamera): void {
    const lift = this.module?.cameraLift; if (!lift || !this.live || this.echo) return;
    if (this.lens === 0) this.lens = camera.fov; camera.updateMatrixWorld(); this.frameOf.look(camera); const own = this.frameOf.camera; lift.call(this.module, own); own.matrix.compose(own.position, own.quaternion, this.s.setScalar(1));
    this.m.multiplyMatrices(this.frameOf.root.matrixWorld, own.matrix).decompose(camera.position, this.q, this.s); camera.quaternion.copy(this.q); camera.updateMatrixWorld();
    if (own.fov !== camera.fov) { camera.fov = own.fov; camera.updateProjectionMatrix(); }
  }
  setReduced(): void { /* read when the view is made; the next match makes a new one */ }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.clear(false);
    this.frameOf.dispose();
    this.court?.world.dispose();
    if (this.pass) { if (this.echo) this.pass.dispose(); else this.host.stage.unmount(this.pass); }
    // Builders can still attach meshes and samplers after an await. Detach
    // immediately, sweep the complete detached tree once the builder settles.
    if (this.module?.ready) this.detach();
    if (!this.loading) this.release();
  }
  private detach(): void {
    if (this.detached) return;
    this.detached = true;
    this.module?.dispose?.();
  }
  private release(): void {
    this.released = true;
    this.detach();
    freePass(this.pass, this.host.stage.compiled);
    // What the module marches in pictures of its own hangs in scenes outside the root.
    disposeTree([this.frameOf.root, ...(this.module?.apart ? [this.module.apart].flat() as THREE.Object3D[] : [])], [], this.host.stage.compiled, this.textures);
    this.textures.clear();
  }
}

/** A skill with the pictures of the hero's selves beside its own. They are made only for a loadout that holds Mirror Selves. */
export class EchoedView implements SkillFx {
  readonly ready: Promise<void>;
  private readonly own: ForgeView;
  private selves: ForgeView[] = [];
  constructor(private readonly host: SkillViewHost, private readonly skill: SkillId, private readonly look: ForgeLook) { this.own = new ForgeView(host, skill, look); this.ready = this.own.ready; }
  private all(f: (view: ForgeView) => void): void { f(this.own); this.selves.forEach(f); }
  get live(): boolean { return this.own.live || this.selves.some(v => v.live); }
  get landed(): boolean { return this.own.landed; }
  get inner(): unknown { return this.own.inner; }
  /** The view that draws `echo`, or the hero's own. */
  of(echo: number | undefined): ForgeView | undefined { return echo === undefined ? this.own : this.selves[echo]; }
  onEvent(event: { readonly forge?: ForgeFx; readonly seat: number }, world: World): void {
    if (event.forge?.stage === "forge-cast") this.of(event.forge.echo)?.onEvent(event, world); else this.all(v => v.onEvent(event, world));
  }
  frame(world: World, info: FrameInfo): void {
    if (this.selves.length === 0 && this.own.inner && world.seats?.some(seat => equippedSkills(seat.loadout).some(row => row.id === MIRROR.id)))
      this.selves = MIRROR.effect.selves.map((self, index) => { const view = new ForgeView(this.host, this.skill, this.look, { index, dx: self.xMm / 1000, dz: self.zMm / 1000 }); view.ready.catch(() => {}); return view; });
    this.all(v => v.frame(world, info));
  }
  playOut(world: World, info: FrameInfo): void { this.all(v => v.playOut(world, info)); }
  onBlock(seat: number, world: World): void { this.own.onBlock(seat, world); }
  frameCamera(camera: THREE.PerspectiveCamera): void { this.own.frameCamera(camera); }
  clear(won: boolean): void { this.all(v => v.clear(won)); }
  setReduced(): void { /* see ForgeView */ }
  dispose(): void { this.all(v => v.dispose()); }
}
