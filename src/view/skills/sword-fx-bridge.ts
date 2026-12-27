import { debugVisibleCounts } from "./fxkit";
/** xa60: the lab's sword artwork on the live game's poses and sim events. No lab imports or second combat clock. */
import * as THREE from "three";
import type { FrameInfo } from "../../app/contracts";
import { HERO_ASSETS } from "../../content/hero-assets";
import { SCHOOL_ELEMENT } from "../../content/data/school-kiem";
import { skillById, skillIn } from "../../content/data/skill-registry";
import type { SimEvent, SlotId, World } from "../../content/types";
import { mmToU, mulDiv, uToM } from "../../sim/fixed";
import { heroArea } from "../../sim/skill-area";
import { cardParam } from "../../sim/card-effects";
import type { BeastAnchor, Point3 } from "../actors";
import type { Renderer3D } from "../renderer";
import { DamageCompiler } from "../damage-compile";
import { createSkillNumbers, type SkillNumbers } from "../hitfx";
import { SceneDim } from "../scene-dim";
import { ScreenFx } from "../screen-fx";
import type { SwordPool, SwordPoseVisitor } from "../swords";
import { WindSilkMantle } from "./aura-mantle";
import { loadSwordModels } from "./blades";
import { ElementStage } from "./element-stage";
import { METAL } from "./element-metal";
import { GroundDecalPool } from "./ground-decals";
import { SwordAura } from "./sword-aura";
import { SwordGroundArt } from "./sword-ground-art";
import { hitSkill, SKILL_VIEWS, SkillActivity } from "./skill-views";
import { SwordCommandFx } from "./sword-command-fx";
import { SWORD_COMPONENTS } from "./sword-components-flag";
import { warmTextures } from "../warm-textures";
import { SwordSkillFx, type SwordSkillHost, type SwordSkillTextures, type SwordSlot } from "./sword-skills";
import type { TargetField } from "./targets";
import { DEFAULT_WEAPON, weaponById } from "./weapons";

const BASE = "/assets/immortality-cultivation/fx/sword/";
const SLOTS: readonly SwordSlot[] = ["auto", "k1", "k2", "guard", "k4", "k5"];
/** Palette of a hit family's number. */
const SOURCES: Readonly<Record<string, SwordSlot>> = { auto: "auto", slot1: "k1", slot2: "k2", slot4: "k4", slot5: "k5" };
/** Hits without a skill of their own (cards, old records) count to their family's last cast. */
const SOURCE_SKILL: Readonly<Record<string, string>> = { auto: "phi-kiem", slot1: "ngu-kiem-quyet", slot2: "nhat-tuyen-xuyen-van", slot5: "thien-ha-kiem-vu" };
/** The skills whose picture is still this bridge's; every other row of skill-views.ts draws itself. */
const DRAWN: Readonly<Record<string, SwordSlot>> = { "phi-kiem": "auto", "ngu-kiem-quyet": "k1", "thien-ha-kiem-vu": "k5" };
const POSES = 600, STRIDE = 13;
export interface SwordFxBridgeOptions {
  readonly seat: number;
  readonly reduced: () => boolean;
  readonly locate?: (slot: number, serial: number, anchor: BeastAnchor, out: Point3) => boolean;
  /** Existing view feedback, already coalesced to the strongest blow per frame. */
  readonly shake: (amount: number) => void;
  /** Optional skill jolt: wider, longer camera shake (fx.ts), for skill landings the owner asked to hit harder. */
  readonly jolt?: (amount: number) => void;
  readonly hitStop: (milliseconds: number) => void;
  /** The match's world light (skill-stage.ts); the bridge makes its own without one. */
  readonly dim?: SceneDim;
}

/** World indices are stable beast slots. Reads refresh every frame; all mutations belong to sim/actors. */

export class WorldSwordTargets implements TargetField {
  world: World | null = null;
  constructor(private readonly locate?: SwordFxBridgeOptions["locate"]) {}
  private readonly point: Point3 = { x: 0, y: 0, z: 0 };
  get size(): number { return this.world?.beasts.list.length ?? 0; }
  alive(i: number): boolean { const b = this.world?.beasts.list[i]; return !!b?.alive && b.hp > 0; }
  private at(i: number): Point3 {
    const b = this.world?.beasts.list[i];
    if (b && this.locate?.(b.slot, b.serial, "center", this.point)) return this.point;
    this.point.x = b ? uToM(b.x) : 0; this.point.z = b ? uToM(b.z) : 0; this.point.y = b?.boss ? 2.4 : 0.9;
    return this.point;
  }
  x(i: number): number { return this.at(i).x; }
  z(i: number): number { return this.at(i).z; }
  midY(i: number): number { return this.at(i).y; }
  radius(i: number): number { return this.world?.beasts.list[i]?.boss ? 2.4 : 0.6; }
  tier(i: number): number { const b = this.world?.beasts.list[i]; return b?.boss ? 4 : b?.elite ? 3 : 1; }
  nearest(x: number, z: number, maxR: number, skip = -1): number {
    let best = -1, d = maxR * maxR;
    for (let i = 0; i < this.size; i++) {
      if (i === skip || !this.alive(i)) continue;
      const ds = (this.x(i) - x) ** 2 + (this.z(i) - z) ** 2;
      // Same authority as the sim: kings in range win before the closest ordinary beast.
      if (ds <= maxR * maxR && this.tier(i) === 4) return i;
      if (ds <= d) { d = ds; best = i; }
    }
    return best;
  }
  inCircle(x: number, z: number, r: number, out: Int32Array): number {
    let n = 0;
    for (let i = 0; i < this.size && n < out.length; i++) if (this.alive(i) && Math.hypot(this.x(i) - x, this.z(i) - z) <= r) out[n++] = i;
    return n;
  }
  inCapsule(ax: number, az: number, bx: number, bz: number, halfW: number, out: Int32Array): number {
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz; let n = 0;
    for (let i = 0; i < this.size && n < out.length; i++) {
      if (!this.alive(i)) continue;
      const x = this.x(i), z = this.z(i), t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
      if (Math.hypot(x - ax - t * dx, z - az - t * dz) <= halfW) out[n++] = i;
    }
    return n;
  }
  hit(_i: number, _dx: number, _dz: number, _power: number, _rgb: number): boolean { return false; }
}

export class SwordFxBridge {
  readonly group = new THREE.Group();
  readonly targets: WorldSwordTargets;
  readonly host: SwordSkillHost;
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly fx: SwordSkillFx;
  private readonly stage: ElementStage;
  private readonly aura: SwordAura;
  private readonly mantle: WindSilkMantle;
  private readonly marks: GroundDecalPool;
  private readonly ground = new SwordGroundArt();
  /** Components (06/12): Sword Command (ô 1) from the approved Metal parts; replaces the old k1 path when loaded. */
  private command: SwordCommandFx | null = null;
  /** The same swords for the three selves of Mirror Selves, made when the hero brings that skill. */
  private selves: { readonly fx: SwordCommandFx; readonly from: THREE.Vector3; ready: boolean; last: number }[] | null = null;
  private readonly screen: ScreenFx;
  private sceneDim: SceneDim | undefined;
  private readonly numbers: SkillNumbers;
  private readonly compiler: DamageCompiler;
  private readonly attackOf = new Map<string, number>();
  private attackSerial = 0;
  private readonly launched = new Set<number>();
  private readonly maskMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  private readonly maskClear = new THREE.Color();
  private readonly readyPromise: Promise<void>;
  private readonly poses = new Float32Array(POSES * STRIDE);
  private readonly seen = new Uint8Array(POSES);
  private readonly wasSeen = new Uint8Array(POSES);
  private readonly generation = new Float64Array(POSES).fill(-1);
  private readonly pending: SimEvent[] = [];
  private readonly point = new THREE.Vector3();
  private readonly casterPose = { x: 0, z: 0, fx: 0, fz: -1 };
  private hero: THREE.Object3D | undefined;
  private handBone: THREE.Object3D | undefined;
  private world: World | null = null;
  private enabled = false;
  private disposed = false;
  private activeSlot: SwordSlot | null = null;
  private rain = { tick: -1000, x: 0, z: 0, r: 9, beat: false };
  private readonly activity = new SkillActivity();
  private backdrop = 1;
  private visualTime = 0;
  private readonly releasedAt = new Float64Array(POSES);

  /** LineVolleyFx calls after writing the exact blade matrix. Its existing models/path/wake stay in place. */
  readonly lineSword: SwordPoseVisitor = (id, gen, kind, x, y, z, dx, dy, dz, blade, age, alpha) => {
    this.writePose(500 + id, gen, kind, x, y, z, dx, dy, dz, blade, age, alpha);
  };
  private readonly poolSword: SwordPoseVisitor = (id, gen, kind, x, y, z, dx, dy, dz, blade, age, alpha) =>
    this.writePose(id, gen, kind, x, y, z, dx, dy, dz, blade, age, alpha);
  private writePose(id: number, gen: number, kind: number, x: number, y: number, z: number,
    dx: number, dy: number, dz: number, blade: number, age: number, alpha: number): void {
    if (id >= POSES || !this.enabled) return;
    const o = id * STRIDE;
    const p = this.poses;
    p[o] = gen; p[o + 1] = kind; p[o + 2] = x; p[o + 3] = y; p[o + 4] = z;
    p[o + 5] = dx; p[o + 6] = dy; p[o + 7] = dz; p[o + 8] = blade; p[o + 9] = age; p[o + 10] = alpha;
    this.seen[id] = 1;
  }

  constructor(private readonly renderer: Renderer3D, private readonly options: SwordFxBridgeOptions) {
    this.group.name = "sword-fx-bridge"; renderer.layers.fx.add(this.group);
    this.targets = new WorldSwordTargets(options.locate);
    const pendingTextures: Promise<THREE.Texture>[] = [];
    const loader = new THREE.TextureLoader();
    const texture = (name: string): THREE.Texture => {
      const cached = this.textures.get(name); if (cached) return cached;
      let resolve!: (t: THREE.Texture) => void, reject!: (e: unknown) => void;
      pendingTextures.push(new Promise((yes, no) => { resolve = yes; reject = no; }));
      const t = loader.load(BASE + name + ".png", resolve, undefined, reject); t.colorSpace = THREE.SRGBColorSpace;
      this.textures.set(name, t); return t;
    };
    const tex = (n: string) => texture("tex/" + n);
    const textures: SwordSkillTextures = { glow: tex("circle_05"), flare: tex("star_09"), star: tex("star_07"),
      spark: tex("circle_05"), trace: tex("trace_06"), slash: tex("slash_02"), mote: tex("circle_05"),
      smoke: tex("smoke_07"), splash: tex("dirt_02"), scorch: tex("dirt_03"), ring: tex("circle_02"),
      shock: tex("circle_03"), halo: tex("light_01"), twirl: tex("twirl_01") };
    this.screen = new ScreenFx({ composer: renderer.stage.composer, composerOn: () => renderer.stage.bloom.enabled,
      addOverlay: overlay => renderer.addOverlay(overlay), worldLight: k => this.worldLight(k), drawActorMask: (gl, target) => this.actorMask(gl, target) });
    this.screen.setShapes({ rays: texture("impact/radial-rays-mask"), streaks: texture("impact/sword-streak-field-mask"),
      burst: texture("impact/burst-star-mask"), slash: texture("impact/slash-crescent-mask"), crack: texture("impact/cracked-brush-burst-mask") });
    this.numbers = createSkillNumbers(renderer, 8); this.compiler = new DamageCompiler(this.numbers);
    this.host = {
      layer: this.group, camera: renderer.camera, targets: this.targets,
      caster: out => { this.sampleCaster(); Object.assign(out, this.casterPose); },
      hand: out => {
        this.sampleCaster();
        if (this.handBone) this.handBone.getWorldPosition(out);
        else out.set(this.casterPose.x + this.casterPose.fx * 0.45, 1.2, this.casterPose.z + this.casterPose.fz * 0.45);
      },
      flash: (at, colour, intensity) => renderer.stage.flash(at, colour, intensity),
      impulse: px => options.shake(Math.min(0.08, px * 0.01)), hitStop: options.hitStop,
      shake: metres => options.shake(Math.min(0.12, metres * 0.4)),
      // PlayerView already plays the slot-specific authored clip on the same resolved cast.
      play() {}, moveCaster() {}, pull() {}, struck() {},
    };
    this.fx = new SwordSkillFx(this.host, textures, renderer.quality, { externalSwords: POSES, impactRays: texture("impact/sword-qi-burst") });
    this.stage = new ElementStage({layer: this.group, camera: renderer.camera, quality: renderer.quality,
      textures, texture, vfxBase: "/assets/immortality-cultivation/fx/"});
    this.aura = new SwordAura(renderer.quality);
    const streak = texture("aura/qi-streak-3");
    streak.colorSpace = THREE.NoColorSpace; streak.wrapS = THREE.RepeatWrapping; streak.anisotropy = 4;
    this.mantle = new WindSilkMantle(renderer.quality, streak);
    this.aura.install(this.mantle); this.aura.setDirection("a"); this.fx.setAura(this.aura);
    for (const mesh of this.aura.meshes) this.group.add(mesh);
    this.marks = new GroundDecalPool(24, texture("sigils/metal-crack")); this.group.add(this.marks.mesh); this.group.add(this.ground.group);
    const weapon = { ...weaponById(DEFAULT_WEAPON)!, model: HERO_ASSETS.sword, swarm: HERO_ASSETS.sword.replace(".glb", `-fx-${renderer.quality === "medium" || renderer.quality === "low" ? "medium" : "high"}.glb`), impostor: undefined };
    if (SWORD_COMPONENTS) {
      const shake = options.jolt ?? options.shake;
      const command = new SwordCommandFx({ layer: this.group, camera: renderer.camera,
        // One jolt per sword: the first carries the weight (~7 px), the rest pulse (~1.4 px).
        impact: (k, x, z) => { shake(k === 0 ? .55 : .25); if (k === 0) this.ground.ring(x, z, 3.2, .5, .45); } },
        out => { this.sampleCaster(); out.set(this.casterPose.x, 0, this.casterPose.z); });
      command.ready.then(() => { if (!this.disposed) this.command = command; else command.dispose(); }, error => console.warn("Sword Command components unavailable", error));
    }
    this.readyPromise = Promise.all([Promise.all(pendingTextures).then(() => this.ground.ready), this.fx.setWeapon(weapon), loadSwordModels(weapon), this.stage.prepare(METAL)])
      .then(async ([, , models]) => {
        if (this.disposed) return;
        // Content is authoritative: Kiếm is Kim, not an inferred fallback or a Fire palette.
        if (SCHOOL_ELEMENT !== "kim") throw Error("Sword bridge requires the content's current Metal kit");
        this.fx.setElement(METAL, this.stage); this.aura.setElement(METAL);
        this.aura.setAnchors(models.full.aura, models.full.pommelY);
        this.mantle.setHullSource(models.lod.geometry, models.full.aura, this.group);
        await warmTextures(renderer.stage.renderer, this.textures.values());
        this.screen.prewarm(renderer.stage.renderer);
        this.aura.prewarm(renderer.stage.renderer, renderer.camera);
        this.fx.prewarmAura(renderer.stage.renderer, renderer.camera);
        await renderer.stage.renderer.compileAsync(this.group, renderer.camera, renderer.scene);
        this.enabled = true;
      });
  }
  get active(): boolean { return this.enabled; }
  /**
   * The lab's cast dimming (skills-main.ts worldLight): the world's lights and image-based light step down, effects
   * keep theirs, and the pass adds a vignette. Only the ice meteor rain asks for it. `(0, 0)` lifts it now.
   * The light itself is SceneDim's: with a sword skill on stage too, the darker of the two holds.
   */
  darkenWorld(strength: number, seconds: number): void {
    if (strength > 0) this.screen.darken(strength, seconds, this.screen.darkness);
    else this.screen.liftDark();
  }
  /** The same dimming held at `level` until it is set to 0; `desat` drains the world's colour with it (the lab: none). */
  holdWorldDark(level: number, desat = 0): void { this.screen.holdDark(level, desat); }
  /** The dimming alone, for a won match whose last ice rain is still fading: `frame` no longer runs. */
  fadeWorld(dt: number): void {
    if (!this.enabled) return;
    this.screen.advance(dt); this.screen.update(dt, this.renderer.camera);
  }
  /** A skill that takes the frame's grade (Sword Ward, Myriad Swords, Frost Lance) is on screen. */
  private get bigSkillOn(): boolean { return this.dim.levels.grade > 0.05; }
  private get dim(): SceneDim { return this.sceneDim ??= this.options?.dim ?? new SceneDim(this.renderer); }
  /** ScreenFx's level: one client of the world's light among the skills. The unlit props, sky and fog step down with the lights. */
  private worldLight(k: number): void {
    if (k === 1) this.dim.drop("screen-fx"); else this.dim.ask("screen-fx", { light: k, props: k, sky: k });
  }
  ready(): Promise<void> { return this.readyPromise; }
  private sampleCaster(): void {
    this.hero ??= this.renderer.layers.actors.getObjectByName("player");
    if (this.hero && !this.handBone) this.handBone = this.hero.getObjectByName("hand_r") ?? this.hero.getObjectByName("RightHand") ?? this.hero.getObjectByName("sword_float");
    if (this.hero) { this.hero.updateWorldMatrix(true, true); this.hero.getWorldPosition(this.point); this.casterPose.x = this.point.x; this.casterPose.z = this.point.z; }
    else { const h = this.world?.heroes?.[this.options.seat]; this.casterPose.x = h ? uToM(h.x) : 0; this.casterPose.z = h ? uToM(h.z) : 0; }
    const heading = this.hero?.rotation.y ?? 0;
    this.casterPose.fx = Math.sin(heading); this.casterPose.fz = Math.cos(heading);
  }
  onEvents(events: readonly SimEvent[], world: World): void {
    this.world = this.targets.world = world;
    if (!this.enabled) return;
    for (const e of events) if (("seat" in e && e.seat === this.options.seat) || e.type === "death") {
      if (e.type === "cast" && e.state === "resolved" && typeof e.slot === "number") {
        const id = ++this.attackSerial, entry = e.skill ? skillById(e.skill) : skillIn(world.seats[this.options.seat]?.loadout ?? {}, e.slot);
        this.attackOf.set(entry?.id ?? `slot${e.slot}`, id);
        if (entry) { if (entry.role !== "basic" || !this.command) this.activity.cast(entry.id, e.tick); if (entry.role === "attack" || entry.role === "energy") this.compiler.headline(id); }
      } else if (e.type === "skill-fx" && e.stage === "auto") {
        this.attackOf.set("phi-kiem", ++this.attackSerial); this.activity.cast("phi-kiem", e.tick);
      }
      this.pending.push(e);
    }
  }
  /** True when this bridge draws the contact, so fx.ts adds no spark of its own. */
  ownsHit(event: Extract<SimEvent, { type: "hit" }>): boolean {
    return this.enabled && event.seat === this.options.seat && SOURCES[event.source] !== undefined && event.source !== "slot4" && !this.drawnElsewhere(event);
  }
  private drawnElsewhere(event: Extract<SimEvent, { type: "hit" }>): boolean {
    const id = hitSkill(event, this.world?.seats[this.options.seat]?.loadout);
    return id !== undefined && SKILL_VIEWS[id as keyof typeof SKILL_VIEWS]?.ownFx === true;
  }
  /** The same compiler as the lab: at most eight labels; every real damage value is retained in its total. */
  number(event: Extract<SimEvent, { type: "hit" }>, at: Point3): boolean {
    if (!this.enabled || event.seat !== this.options.seat || !SOURCES[event.source]) return false;
    const id = hitSkill(event, this.world?.seats[this.options.seat]?.loadout);
    if (id === "frost-lance" || id === "van-kiem") return false; // fx.ts shows one number per blow
    const slot = SOURCES[event.source]!;
    const attack = this.attackOf.get(id ?? SOURCE_SKILL[event.source] ?? "") ?? this.attackSerial;
    this.compiler.add(attack, event.beast.serial, event.amount, event.grade === "perfect" || event.grade === "flash",
      at.x + (event.beast.serial % 2 ? 1 : -1) * 3.2 * this.renderer.camera.matrixWorld.elements[0]!,
      at.y + 0.2, at.z + (event.beast.serial % 2 ? 1 : -1) * 3.2 * this.renderer.camera.matrixWorld.elements[2]!, this.fx.paletteOf(slot).flashHex, this.targets.tier(event.beast.slot), 0.15, event.tier >= 4);
    return true;
  }
  /** Sword Command: the cast's queued swords (hit ticks) and where they converge (the splash point, else ~10 m on). */
  private fireCommand(world: World, actionId: number, self?: number): void {
    const strikes = world.skills.strikes.filter(q => q.actionId === actionId && q.source === "slot1" && q.seat === this.options.seat && q.echo === self);
    if (!strikes.length) return;
    const first = strikes[0]!, fx = uToM(first.at.x), fz = uToM(first.at.z);
    let tx: number, tz: number;
    if (first.splashAt) { tx = uToM(first.splashAt.x); tz = uToM(first.splashAt.z); }
    else { const dx = uToM(first.to.x) - fx, dz = uToM(first.to.z) - fz, l = Math.hypot(dx, dz) || 1, r = Math.min(10, l); tx = fx + dx / l * r; tz = fz + dz / l * r; }
    // A boss at the converge point: the flash goes on its near surface.
    let nearM = 0;
    for (const beast of world.beasts.list) if (beast.alive && beast.boss && Math.hypot(uToM(beast.x) - tx, uToM(beast.z) - tz) < 3) nearM = Math.min(4, this.targets.radius(beast.slot));
    if (self !== undefined) this.selves![self]!.from.set(fx, 0, fz);
    (self === undefined ? this.command! : this.selves![self]!.fx).fire({ fromX: fx, fromZ: fz, toX: tx, toZ: tz, nearM, hits: strikes.map(q => Math.max(.06, (q.tick - world.tick) / 60)).sort((a, b) => a - b) });
  }
  /** A self's first sword leaves: its five fly as one cast (one per word and self). */
  private fireSelf(world: World, self: number): void {
    const own = this.selves?.[self];
    if (!own?.ready) return;
    let actionId = -1;
    for (const q of world.skills.strikes) if (q.echo === self && q.source === "slot1" && q.seat === this.options.seat) actionId = Math.max(actionId, q.actionId);
    if (actionId <= own.last) return;
    own.last = actionId; this.fireCommand(world, actionId, self);
  }
  private makeSelves(): void {
    this.selves = [0, 1, 2].map(() => {
      const from = new THREE.Vector3(), fx = new SwordCommandFx({ layer: this.group, camera: this.renderer.camera, light: true, impact() {} }, out => { out.copy(from); }), own = { fx, from, ready: false, last: -1 };
      fx.ready.then(() => { own.ready = true; }, error => console.warn("Sword Command for the selves unavailable", error));
      return own;
    });
  }
  /** The bridge's own picture for what this slot holds; null: skill-views.ts draws it. */
  private slot(world: World, n: SlotId): SwordSlot | null {
    const loadout = world.seats[this.options.seat]?.loadout, id = loadout && skillIn(loadout, n)?.id;
    if (!id || id === "ngu-kiem-quyet" && this.command) return null; // Sword Command components draw ô 1
    return DRAWN[id] ?? null;
  }
  frame(world: World, info: FrameInfo, swords: SwordPool): void {
    this.world = this.targets.world = world;
    if (!this.enabled) return;
    this.visualTime += info.dt; swords.dress?.(info.dt);
    this.aura.reduced = this.options.reduced();
    this.screen.intensity = this.options.reduced() ? 0 : 1;
    const time = (world.tick + info.alpha) / 60;
    this.sampleCaster();
    let charging: SwordSlot | null = null;
    const word = world.words?.live.find(w => w.seat === this.options.seat && w.slot !== null && w.state === "typing");
    if (word?.slot) {
      charging = this.slot(world, word.slot);
      if (charging) {
        const effect = skillIn(world.seats[this.options.seat]!.loadout, word.slot).def.effect;
        const range = "rangeMm" in effect ? effect.rangeMm / 1000 : "lengthMm" in effect ? effect.lengthMm / 1000 : 10;
        const target = this.targets.nearest(this.casterPose.x, this.casterPose.z, range);
        this.fx.setCharge(charging, word.typed / Math.max(1, word.text.length),
          target >= 0 ? this.targets.x(target) : this.casterPose.x + this.casterPose.fx * 12,
          target >= 0 ? this.targets.z(target) : this.casterPose.z + this.casterPose.fz * 12);
      }
    }
    // Sword Command precharges while typing. Swordfall v3 starts at zone-open.
    if (this.command && !this.selves && world.seats[this.options.seat]?.loadout.skills?.includes("phan-than")) this.makeSelves();
    this.command?.preCharge(word?.slot === 1 ? word.typed / Math.max(1, word.text.length) : -1);
    if (this.activeSlot && charging !== this.activeSlot) this.fx.setCharge(this.activeSlot, -1);
    this.activeSlot = charging;
    this.aura.begin(); this.stage.begin();
    this.fx.updateWorld(info.worldDt, () => {
      let hits = 0;
      const fullHits = new Set<SwordSlot>();
      this.rain.beat = false;
      for (const e of this.pending) {
        if (e.type === "skill-fx" && e.stage === "volley" && e.self !== undefined) { this.fireSelf(world, e.self); continue; }
        if (e.type === "cast" && e.state === "resolved" && typeof e.slot === "number") {
          if (e.slot === 1 && this.command) this.fireCommand(world, e.actionId);
          const s = this.slot(world, e.slot); if (s && s !== "guard" && s !== "k2") this.fx.releaseWorld(s, s === "k5" ? 5 : s === "k1" ? 1 : 3);
          if (s === "k5") {
            this.rain.tick = e.tick;
            const strike = world.skills.strikes.find(q => q.actionId === e.actionId && q.skill === "thien-ha-kiem-vu");
            if (strike) {
              this.rain.x = uToM(strike.to.x); this.rain.z = uToM(strike.to.z);
              const effect = skillById("thien-ha-kiem-vu").def.effect;
              if (effect.kind === "ultimate") {
                const base = mulDiv(mmToU(effect.radiusMm) + cardParam(world, "heaven-seal", "radiusBonusU", strike.seat), strike.card?.areaPm ?? 1000, 1000);
                const sizePm = strike.gradeDamagePm !== undefined && strike.gradeSizePm !== undefined ? strike.gradeSizePm : strike.slotSizePm ?? 1000;
                this.rain.r = uToM(heroArea(world, mulDiv(base, sizePm, 1000)));
              }
            }
          }
        } else if (e.type === "skill-fx") {
          if (e.stage === "auto") {
            const strike = world.skills.strikes.find(s => s.source === "auto" && s.launchTick === e.tick && s.seat === e.seat);
            this.fx.autoWorld(strike?.target?.slot ?? this.targets.nearest(e.toX, e.toZ, 0.6), this.bigSkillOn);
          }
          if (e.skill === "thien-ha-kiem-vu" && e.stage === "ultimate") {
            this.rain.x = e.toX; this.rain.z = e.toZ; this.rain.r = e.radiusM ?? 6; this.rain.beat = true;
            if (world.tick - this.rain.tick > 240) this.rain.tick = e.tick - 30;
            this.mark(e.toX, e.toZ, this.rain.r);
            if (e.tick - this.rain.tick >= 120) {
              this.screen.focus(e.toX, 1.2, e.toZ);
              this.screen.graphicFrames(4);
            }
          }
        } else if (e.type === "hit") {
          const s = SOURCES[e.source];
          if (e.cleave || !s || e.source === "slot4" || this.drawnElsewhere(e) || (s === "k1" && this.command)) continue;
          const b = world.beasts.list[e.beast.slot];
          if (b && b.serial === e.beast.serial) this.point.set(this.targets.x(e.beast.slot), this.targets.midY(e.beast.slot), this.targets.z(e.beast.slot));
          else this.point.set(e.x, 0.9, e.z);
          const dx = this.point.x - this.casterPose.x, dz = this.point.z - this.casterPose.z, len = Math.hypot(dx, dz) || 1;
          // Coalesce the full flashes, never the per-target contact sparks (the lab's light-hit path).
          // Paint the contact on the near surface of a king, rather than inside its opaque torso.
          if (b?.boss) {
            const surface = this.targets.radius(e.beast.slot);
            this.point.x -= dx / len * surface; this.point.z -= dz / len * surface;
            this.point.y += 0.35;
          }
          const light = fullHits.has(s); fullHits.add(s); hits++;
          const quiet = s === "auto" && this.bigSkillOn;
          this.fx.impactWorld(s, this.point, dx / len, dz / len, light, quiet);
          if (hits === 1 && !quiet) this.screen.localFlash(this.point.x, this.point.y, this.point.z,
            s === "auto" || s === "k1" ? "basic" : s === "k5" ? "ultimate" : "skill", 1, dx / len, dz / len);
        }
      }
      this.pending.length = 0;
      const rainAge = time - this.rain.tick / 60;
      this.fx.rainWorld(this.rain.x, this.rain.z, this.rain.r, rainAge, this.rain.beat, info.worldDt);
      for (const strike of world.skills.strikes) {
        const remaining = strike.tick - world.tick;
        if (strike.seat !== this.options.seat || strike.kind !== "volley" || strike.skill !== "thien-ha-kiem-vu"
          || remaining <= 0 || remaining > 18 || this.launched.has(strike.id)) continue;
        this.launched.add(strike.id);
        const count = Math.floor((strike.part + 1) * swords.capacity / 3) - Math.floor(strike.part * swords.capacity / 3);
        swords.volley(count, uToM(strike.at.x), uToM(strike.at.z), uToM(strike.to.x), uToM(strike.to.z), false, this.rain.r, 5, remaining / 60);
      }
      for (let i = 0; i < swords.impactCount; i++) if (swords.impactKind?.[i] === 5) this.fx.rainLandingWorld(swords.impactX[i]!, swords.impactZ[i]!, i);
      swords.readPoses?.(this.poolSword);
      for (let id = 0; id < POSES; id++) {
        if (!this.seen[id]) { if (this.wasSeen[id]) this.fx.stopSwordWorld(id); this.wasSeen[id] = 0; continue; }
        const o = id * STRIDE, gen = this.poses[o]!, kind = this.poses[o + 1]!;
        const fresh = !this.wasSeen[id] || this.generation[id] !== gen;
        if (fresh) this.releasedAt[id] = this.visualTime;
        this.fx.swordWorld(id, SLOTS[kind] ?? "auto", this.poses[o + 2]!, this.poses[o + 3]!, this.poses[o + 4]!,
          this.poses[o + 5]!, this.poses[o + 6]!, this.poses[o + 7]!, this.poses[o + 8]!, this.visualTime - this.releasedAt[id]!,
          fresh, this.poses[o + 10]! * (kind === 5 ? Math.min(1, 48 / Math.ceil(swords.capacity / 3)) : 1), info.worldDt);
        this.generation[id] = gen; this.wasSeen[id] = 1; this.seen[id] = 0;
      }
    }, info.dt);
    this.screen.advance(info.dt); // Only advance graphic state; the game's HitStop still owns worldDt.
    this.screen.update(info.dt, this.renderer.camera);
    this.compiler.update(info.dt); this.numbers.update(info.dt);
    // Keep headline totals beside the action, away from the sky gate and central sword arrivals.
    const field = this.numbers.field;
    for (let i = 0; i < field.alive.length; i++) if (field.alive[i] && field.tier[i] === 5) {
      field.x[i] = this.renderer.stage.size.width * 0.82;
      field.y[i] = this.renderer.stage.size.height * (0.12 + (field.key[i]! % 2) * 0.09);
    }
    this.yieldBackdrop(world.tick, charging !== null, info.dt);
    this.ground.update(info.worldDt); this.command?.update(info.worldDt); if (this.selves) for (const own of this.selves) own.fx.update(info.worldDt);
    this.aura.end(info.worldDt, this.renderer.camera); this.stage.update(info.worldDt); this.marks.update(info.worldDt);
  }
  /**
   * The lab yields the idle ward (its lamps, the gold disc, the hero's array) to the cast. It rests at .06 and goes
   * lower while a skill is typed or on stage; SceneDim scales it and never hides a lamp.
   */
  private yieldBackdrop(tick: number, charging: boolean, dt: number): void {
    // xa69: the three judged replacements regressed Crescent; matches from before the four slots keep its xa68 presentation.
    const loadout = this.world?.seats[this.options.seat]?.loadout, busy = charging || this.activity.active(tick);
    // The other old matches hid the ward outright, so theirs is 0: a frame with no skill must look as it did.
    const old = loadout !== undefined && loadout.skills === undefined;
    const level = !old ? (busy ? 0.025 : 0.06) : skillIn(loadout, 4)?.id !== "nguyet-nhan-lien-hoan" ? 0 : busy ? 0.18 : 1;
    this.backdrop += (level - this.backdrop) * (1 - Math.exp(-Math.max(0, dt) * 12));
    if (Math.abs(level - this.backdrop) < 1e-4) this.backdrop = level;
    if (this.backdrop === 1) this.dim.drop("sword-bridge"); else this.dim.ask("sword-bridge", { light: 1, ward: this.backdrop });
  }
  /** The lab's coverage pass adapted to the real scene; restore every renderer/scene state even on failure. */
  private actorMask(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget): void {
    const { scene, camera, layers } = this.renderer;
    const ground = layers.ground.visible, fx = layers.fx.visible, background = scene.background;
    const override = scene.overrideMaterial, shadows = gl.shadowMap.autoUpdate, autoClear = gl.autoClear;
    const previous = gl.getRenderTarget(), alpha = gl.getClearAlpha(); gl.getClearColor(this.maskClear);
    try {
      layers.ground.visible = layers.fx.visible = false; scene.background = null;
      scene.overrideMaterial = this.maskMaterial; gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(target); gl.setClearColor(0, 0); gl.autoClear = true; gl.render(scene, camera);
    } finally {
      gl.setRenderTarget(previous); gl.setClearColor(this.maskClear, alpha); gl.autoClear = autoClear;
      gl.shadowMap.autoUpdate = shadows; scene.overrideMaterial = override; scene.background = background;
      layers.ground.visible = ground; layers.fx.visible = fx;
    }
  }
  private mark(x: number, z: number, r: number): void {
    this.marks.spawn(x, z, r * 2, { texture: "sigils/metal-crack", life: 2, growIn: 0.08, erodeFrom: 0.35,
      body: [0.03, 0.06, 0.12], alpha: 0.35, heat: [0.2, 0.9, 1.5], cool: 3 });
  }
  debugPoolCounts() {
    return { swordFxBridge: debugVisibleCounts(this.group), elementStage: this.stage.debugPoolCounts(),
      screenFx: this.screen.debugPoolCounts(), flipbook: this.stage.flipbooks.debugPoolCounts() };
  }
  /** `keepDark`: an ice rain is playing out after a win; its dimming fades with it (`fadeWorld`). */
  clear(keepDark = false): void {
    this.command?.clear(); if (this.selves) for (const own of this.selves) { own.fx.clear(); own.last = -1; }
    this.activity.clear(); this.backdrop = 1; this.dim.drop("sword-bridge");
    this.pending.length = 0; this.launched.clear(); this.compiler.reset(); this.numbers.clear(); this.attackOf.clear(); this.seen.fill(0); this.wasSeen.fill(0); this.generation.fill(-1);
    this.fx.reset(); this.stage.reset(); if (!keepDark) this.screen.reset(); this.aura.hide(); this.marks.clear(); this.ground.reset(); this.rain.tick = -1000; this.activeSlot = null;
  }
  dispose(): void {
    this.disposed = true; this.enabled = false; this.clear(); this.marks.dispose(); this.ground.dispose(); this.command?.dispose(); if (this.selves) for (const own of this.selves) own.fx.dispose(); this.numbers.dispose(); this.screen.dispose(); this.maskMaterial.dispose();
    this.fx.disposeWorld();
    for (const mesh of [...this.aura.meshes, ...(this.mantle.hull ? [this.mantle.hull] : [])]) {
      const m = mesh as THREE.Mesh; m.geometry.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
    }
    this.stage.flipbooks.dispose();
    this.group.removeFromParent();
    for (const t of this.textures.values()) t.dispose();
  }
}
