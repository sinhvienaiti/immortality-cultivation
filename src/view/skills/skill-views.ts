import { prepareGrain } from "./forge/grain";
/**
 * One row per skill: how the hero moves, how long the idle ward yields, and
 * who draws it (skills3-ingame B6). fx.ts loops over the rows of the equipped
 * skills and never names one. A new skill is one row here, one in
 * content/data/skill-registry.ts and one in audio/skill-sounds.ts; TypeScript
 * names the missing ones.
 *
 * `create` starts loading at once; the view module comes by dynamic import, so
 * a match fetches only the skills it holds. A view draws on the sim's clock
 * from events and never looks for foes.
 */
import type { DragonHost } from "./forge/coiling-dragon";
import { END_AT as bellEnd, tickOf as bellTick } from "../../content/data/bell-clock";
import { END as earthEnd, tickOf as earthTick } from "../../content/data/earth-clock";
import { END as waterEnd, tickOf as waterTick } from "../../content/data/water-clock";
import { END as stormEnd } from "../../content/data/sword-rain-clock";
import { END as buddhaEnd } from "../../content/data/buddha-palm";
import { END as thoughtEnd } from "../../content/data/one-thought-clock";
import { END as palmsEnd } from "../../content/data/tempest-palms-clock";
import { END as decreeEnd } from "../../content/data/flame-decree-clock";
import { END as moonEnd, tickOf as moonTick } from "../../content/data/blood-moon-clock";
import { END as seaEnd, tickOf as seaTick } from "../../content/data/fire-sea-clock";
import { METEOR, tickOf } from "../../content/data/meteor-clock";
import { BLAST, ENDS, tickOf as voidTick } from "../../content/data/void-clock";
import * as THREE from "three";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { FrameInfo } from "../../app/contracts";
import { tick as dragonTick, END as dragonEnd } from "../../content/data/dragon-clock";
import { END_TICK as whaleEnd } from "../../content/data/sky-whale-clock";
import { FROST_LANCE } from "../../content/data/frost-lance";
import { skillIn, slotOfSkill } from "../../content/data/skill-registry";
import type { BaseSkillId, BeastRef, HitSource, Loadout, SimEvent, SkillId, World } from "../../content/types";
import type { ClipKey } from "../anim/animator";
import type { SkillStage } from "../skill-stage";
import type { CrescentW1Host } from "./crescent-barrage-w1";
import { StillMindCool } from "./still-mind-cool";

export type SkillEvent = Extract<SimEvent, { type: "skill-fx" }>;
export type HitEvent = Extract<SimEvent, { type: "hit" }>;

/** What the game lends a skill view. Seats other than the player's own shake nothing. */
export interface SkillViewHost {
  /** This machine's seat. */
  readonly seat: number;
  /** World space, no transform on it or above it. */
  readonly layer: THREE.Object3D;
  readonly camera: THREE.PerspectiveCamera;
  readonly skillCamera?: import("../skill-camera").ShotControl;
  readonly scene: THREE.Scene;
  readonly renderer?: THREE.WebGLRenderer;
  readonly stage: SkillStage;
  reduced(): boolean;
  /** The local hero's body; undefined for another seat or before it exists. */
  hero(seat: number): THREE.Object3D | undefined;
  feet(seat: number, out: THREE.Vector3): void;
  hand(seat: number, out: THREE.Vector3): void;
  /** A beast's drawn centre; false once it is gone. */
  locate(ref: BeastRef, out: THREE.Vector3): boolean;
  /**
   * How far (CSS px) a disc of `radius` metres at `at` reaches out of the free view: past the screen's sides, or under
   * the word bar or the HUD's edge. 0: all of it shows. Read through the play camera, also while a skill holds it low.
   */
  hidden?(at: THREE.Vector3, radius: number): number;
  /** The stage's short impact light. */
  light(at: THREE.Vector3, gain: number, colour: THREE.ColorRepresentation): void;
  /** Hit stop (`ms` ≥ 70 the long one, 0 none) and a jolt of `px` at 1080p. */
  slam(seat: number, ms: number, px: number): void;
  /** A hit stop alone, also with reduced motion (30 ms there). */
  stop(ms: number): void;
  /** The lab's shake: `px` at 1080p, gone in `seconds`, rolling up to `rollDeg`. Silent with reduced motion. */
  shake(px: number, seconds: number, rollDeg?: number): void;
  /** The lab's jolt: as `shake`, but close blows never add up. */
  jolt(px: number, seconds: number, rollDeg?: number): void;
  /** Holds a low shake under many small blows. */
  rumble(px: number, seconds: number): void;
  /** Camera zoom: `share` of the field of view, back in `seconds`. */
  punch(share: number, seconds: number): void;
  /** ScreenFx's timed darkening with its vignette; `(0, 0)` lifts it. */
  darken(strength: number, seconds: number): void;
  /** ScreenFx's held darkening until it is set to 0; `desat` drains the world's colour at that level (default none). */
  holdDark(level: number, desat?: number): void;
  /** Send the large film sheets before a private pass can draw them synchronously. */
  uploadFilm?(textures: Iterable<THREE.Texture>): Promise<void>;
  /** Decodes and uploads textures and links the object's shaders: in prep, so the first cast does not stall. */
  warm(object: THREE.Object3D, textures?: readonly THREE.Texture[], pass?: Pass): Promise<void>;
}

export interface SkillFx {
  /** Loaded, uploaded and linked. Rejects when a file is missing; fx.ts then disposes this view and tries again. */
  readonly ready: Promise<void>;
  /** A cast is on screen. */
  readonly live: boolean;
  /** A cast's last blow has landed: after a win it plays to its end. */
  readonly landed: boolean;
  onEvent(event: SkillEvent, world: World): void;
  /** A hit this skill dealt; `y` the struck body's drawn height. */
  onHit?(event: HitEvent, y: number): void;
  /** The rules stopped a strike from afar at this seat (local/zones.ts). */
  onBlock?(seat: number, world: World): void;
  /** Once a drawn frame while the match runs, after the events of the frame. */
  frame(world: World, info: FrameInfo): void;
  /** May move the camera after the renderer has set it for this frame (app.ts, after `updateCamera`). */
  frameCamera?(camera: THREE.PerspectiveCamera, world: World, alpha: number): void;
  /** Match over, restart or teardown. `won`: a landed cast stays for `playOut`. Drops what it asked of `stage`. */
  clear(won: boolean): void;
  /** One frame after a win, on real time: the sim's clock stands still. */
  playOut?(world: World, info: FrameInfo, events: readonly SimEvent[]): void;
  setReduced(on: boolean): void;
  dispose(): void;
  /** The loaded view (tests, pool counts). */
  readonly inner?: unknown;
}

export interface SkillView {
  /** The Animator's move (player-view.ts): the wind-up of the word and the release. */
  readonly heroMove: string;
  /** Clips of that move, one per release; absent: the move's own. */
  readonly heroClips?: readonly ClipKey[];
  /** Ticks after the cast that the idle ward and presence stay out of the way. */
  readonly backdropTicks: number;
  /** It draws its own contacts: no generic spark, number spark or per-hit stop from fx.ts, and nothing from the sword bridge. */
  readonly ownFx: boolean;
  /** Struck bodies flash in this colour (linear, ≤ .9); absent: the hit family's (actors.ts HIT_TINT). */
  readonly hitTint?: readonly [number, number, number];
  /** Kills by it: "clean" leave no ink smoke and stop nothing, "own" keep the smoke but only its own blow may stop the world. */
  readonly kills?: "clean" | "own";
  /** Loads on hosts without a WebGL context too (tests of the ported views). */
  readonly anyHost?: boolean;
  create(host: SkillViewHost): SkillFx;
}

const over = (world: World): boolean => world.phase === "victory" || world.phase === "defeat";

/** No picture of its own: the bridge draws it, or nothing does yet. */
const quiet = (): SkillFx => ({ ready: Promise.resolve(), live: false, landed: false, onEvent() {}, frame() {}, clear() {}, setReduced() {}, dispose() {} });

interface Inner { readonly ready: Promise<void>; clear(won?: boolean): void; dispose(): void }
/**
 * A view whose module, then files, arrive later; what comes before that is not
 * drawn. `use` gives the view's own calls; its `dispose` runs after the view's.
 */
function loaded<M, T extends Inner>(load: () => Promise<M>, make: (module: M) => T, use: (inner: () => T | null) => Pick<SkillFx, "onEvent" | "frame"> & Partial<SkillFx>, discard?: (module: M) => void): SkillFx {
  let inner: T | null = null, disposed = false;
  const own = use(() => inner);
  const base: SkillFx = {
    ready: load().then(async module => {
      // Start file imports in parallel. No scene or texture survives a cancelled pick.
      if (!disposed && typeof Worker !== "undefined") await prepareGrain();
      if (disposed) { discard?.(module); return; }
      inner = make(module);
      await inner.ready;
    }),
    get live() { return inner !== null && Number((inner as { live?: number | boolean }).live ?? 0) > 0; },
    landed: false,
    onEvent() {}, frame() {}, setReduced() {},
    clear() { inner?.clear(); },
    dispose() {},
    get inner() { return inner; },
  };
  Object.defineProperties(base, Object.getOwnPropertyDescriptors(own));
  base.dispose = () => { if (disposed) return; disposed = true; inner?.dispose(); inner = null; own.dispose?.(); };
  return base;
}

/** The host the four sword views share since the crescents (crescent-barrage-w1.ts); `time` is the crescents' clock. */
const swordHost = (host: SkillViewHost, light: string): CrescentW1Host => ({
  layer: host.layer, camera: host.camera, time: 0, reduced: () => host.reduced(),
  feet: (seat, out) => host.feet(seat, out), hand: (seat, out) => host.hand(seat, out), locate: (ref, out) => host.locate(ref, out),
  light: (at, gain) => host.light(at, gain, light), slam: (seat, ms, px) => host.slam(seat, ms, px),
  warm: (object, textures) => host.warm(object, textures),
});

/** The finishing strike, and the ticks from its contact to the end of the cast, on either schedule (data/frost-lance.ts). */
const ICE_FINISH_K = 5, ICE_AFTERMATH = FROST_LANCE.effect.endTick - FROST_LANCE.effect.finishTick;

/** Ice Meteor Rain, with the gold pad that steps back under it. */
function iceFx(host: SkillViewHost): SkillFx {
  const stillMind = new StillMindCool();
  /** Absolute tick of the last own cast (−1: none), for the Still Mind pad. */
  let castTick = -1, won = false;
  /** That cast's length: read from its own strikes, for older replays rain faster. */
  let endTick = 0;
  const make = ({ IceMeteorV13Skill }: typeof import("./ice-meteor-v13")) => {
    // `ms` is a hit stop, never a shake's length: only the finishing blow asks for one (70 ms; 30 ms with reduced motion).
    // The shake keeps the lab's own lengths, so it never goes through the jolt the sword skills share.
    const ice = { layer: host.layer, hand: (out: THREE.Vector3) => host.hand(host.seat, out),
      slam: (ms: number, px: number, seconds = 0, rollDeg = 0) => { if (ms > 0) host.stop(ms); if (px > 0) host.shake(px, seconds, rollDeg); },
      rumble: (px: number, seconds: number) => host.rumble(px, seconds), punch: (share: number, seconds: number) => host.punch(share, seconds),
      darken: (strength: number, seconds: number) => host.darken(strength, seconds), holdDark: (level: number, desat = 0) => host.holdDark(level, desat),
      lamp: (index: number, at: THREE.Vector3, colour: THREE.Color, power: number, distance: number, decay: number) => { host.stage.lamps.set("frost-lance", index, at, colour, power, distance, decay); },
      warm: (object: THREE.Object3D, textures?: readonly THREE.Texture[]) => host.warm(object, textures) };
    const made = new IceMeteorV13Skill(ice);
    made.setReduced(host.reduced());
    return made;
  };
  return loaded(() => import("./ice-meteor-v13"), make, inner => {
    const live = (): boolean => (inner()?.live ?? 0) > 0;
    const draw = (world: World, info: FrameInfo, dt: number): void => {
      const ice = inner();
      if (!ice) return;
      ice.update(world.tick, info.alpha, host.camera, dt);
      // The lights come down through the bridge (darken, holdDark); the frame's exposure and bloom are asked for here.
      if (ice.grade > 0) host.stage.dim.ask("frost-lance", { light: 1, grade: ice.grade }); else host.stage.dim.drop("frost-lance");
      // The gold pad steps back from the first typed key until the aftermath's last 40 ticks (skills/frost-lance.ts's curve).
      const end = endTick, age = castTick < 0 ? Infinity : world.tick + info.alpha - castTick, u = Math.min(1, Math.max(0, (age - end + 40) / 40));
      const loadout = world.seats?.[host.seat]?.loadout, slot = loadout ? slotOfSkill(loadout, "frost-lance") : null;
      const typing = slot !== null && world.words?.live?.some(w => w.slot === slot && w.seat === host.seat && w.state === "typing") === true;
      stillMind.update(host.scene, typing ? 1 : 1 - u * u * (3 - 2 * u), info.dt);
    };
    return {
      get landed() { return won && live(); },
      onEvent({ frost: meteor, seat }, world) {
        if (meteor?.stage === "frost-charge") {
          if (over(world)) return;
          won = false;
          inner()?.charge(meteor, out => host.hand(seat, out), host.camera);
          if (seat === host.seat) { castTick = meteor.castTick; endTick = Math.max(...meteor.strikes.map(s => s.hitTick)) - castTick + ICE_AFTERMATH; }
        } else if (meteor?.stage === "frost-impact") { if (seat === host.seat) inner()?.impact(meteor); } // a contact shakes only its own caster's screen
        else if (meteor?.stage === "frost-end") inner()?.end(meteor);
      },
      frame: (world, info) => draw(world, info, over(world) ? info.dt : info.worldDt),
      clear(victory) {
        inner()?.clear(victory);
        won = victory;
        if (victory && live()) return;
        stillMind.clear(); castTick = -1; host.stage.dim.drop("frost-lance");
      },
      playOut(world, info, events) {
        // The app ends the match before it hands events out: a finishing blow that wins it is felt from here.
        for (const event of events) {
          if (event.type !== "skill-fx" || event.seat !== host.seat || event.frost?.stage !== "frost-impact") continue;
          if (event.frost.k === ICE_FINISH_K) inner()?.impact(event.frost);
        }
        draw(world, info, info.dt);
        if (!live()) stillMind.clear();
      },
      setReduced(on) { inner()?.setReduced(on); },
      dispose: () => { stillMind.dispose(); host.stage.dim.drop("frost-lance"); },
    };
  });
}

/** A lab module run as it is; its code and files arrive with the match. */
function forgeFx(host: SkillViewHost, id: SkillId, look: () => Promise<import("./forge/view").ForgeLook & { discard?(): void }>): SkillFx {
  return loaded(() => Promise.all([import("./forge/view"), look()]).then(([view, look]) => ({ view, look })), m =>
    // The trial command never creates mirror casts. Keep one copy of the film.
    id === "nhu-lai" ? new m.view.ForgeView(host, id, m.look) : new m.view.EchoedView(host, id, m.look), inner => ({
    get landed() { return inner()?.landed ?? false; },
    onEvent(event, world) { if (event.forge && !over(world)) inner()?.onEvent(event, world); },
    onBlock(seat, world) { if (!over(world)) inner()?.onBlock(seat, world); },
    frame(world, info) { if (!over(world)) inner()?.frame(world, info); },
    clear(won) { inner()?.clear(won); },
    playOut(world, info) { inner()?.playOut(world, info); },
    frameCamera(camera, world) { if (!over(world)) inner()?.frameCamera(camera); },
  }), m => m.look.discard?.());
}

/** Mirror Selves (forge/mirror-selves.ts): the selves stand beside the hero on the world's own axes; their casts are drawn by each skill's view. */
function mirrorFx(host: SkillViewHost): SkillFx {
  return loaded(() => import("./forge/mirror-view"), m => new m.MirrorView(host), inner => ({
    onEvent(event, world) { if (event.mirror && !over(world)) inner()?.onEvent(event.mirror, event.seat, world); },
    frame(world, info) { if (!over(world)) inner()?.frame(world, info); },
    clear() { inner()?.clear(); },
  }));
}

/** Myriad Swords: drawn on the sim's clock, its camera and its shakes for the caster only. */
function vanFx(host: SkillViewHost): SkillFx {
  return loaded(() => import("./van-kiem-v13"), m => new m.VanKiemV13(host), inner => ({
    get landed() { return inner()?.landed ?? false; },
    onEvent({ van, seat }, world) { if (van && !over(world)) inner()?.onEvent(van, seat); },
    frame(world, info) { if (!over(world)) inner()?.update(world, info.alpha, info.dt, info.worldDt); },
    frameCamera(camera, world, alpha) { inner()?.frameCamera(camera, world, alpha, over(world)); },
    clear(won) { inner()?.clear(won); },
    playOut(world, info, events) { inner()?.playOut(world, info.dt, events); },
    setReduced(on) { inner()?.setReduced(on); },
  }));
}

function dragonView(key: Exclude<import("./forge/coiling-dragon-elements").Key, "kim">, hitTint: [number, number, number]): SkillView {
  return {
    heroMove: "k5", heroClips: ["ult"], backdropTicks: dragonTick(dragonEnd), ownFx: true, kills: "own", hitTint,
    create: host => forgeFx(host, `${key}-long`, async () => {
      const { CoilingDragon, dragonBodies } = await import("./forge/coiling-dragon");
      const { ELEMENTS } = await import("./forge/coiling-dragon-elements");
      const Thunder = key === "loi" ? (await import("./forge/thunder-dragon")).ThunderDragon : null;
      const make = (bodies?: DragonHost["bodies"]): import("./forge/view").ForgeLook["make"] =>
        (parent, page, base, reduced) => {
          const own: DragonHost = {
            ...page, bodies, aim: page.aim!, act() {}, release() {}, glow() {}, shove() {}, sound: undefined,
            jolt: tier => reduced ? (tier === 2 && page.slam(40, 0, 0)) : page.jolt(tier),
          };
          // What fills the whole screen belongs to the hero's own cast, not to a self beside him.
          return Thunder && !page.echo ? new Thunder(parent, own, page, base, reduced) : new CoilingDragon(parent, own, base, reduced, key);
        };
      return { light: "#" + new THREE.Color(...ELEMENTS[key].matter[5]).getHexString(), jolt: [[0, 6, .2, 0], [70, 18, .5, 0]],
        make: make(), prepare: async () => make(await dragonBodies()) };
    }),
  };
}

export const SKILL_VIEWS: Readonly<Record<SkillId, SkillView>> = {
  "nhat-tuyen-xuyen-van": {
    heroMove: "k2", backdropTicks: 0, ownFx: true,
    create: host => loaded(() => import("./cloudpiercer-v3"), m => new m.CloudpiercerV3(swordHost(host, "#fff9f1")), inner => ({
      onEvent(event, world) { if (event.stage === "line" && !over(world)) inner()?.open(event); },
      onHit(event, y) { if (event.cleave) inner()?.hit(event, y); },
      // world.tick points to the next step. Show contact only once step +72 has run.
      frame(world, info) { if (!over(world)) inner()?.update(world.tick - 1 + info.alpha); },
    })),
  },
  "lac-kiem-tran": {
    heroMove: "k4", backdropTicks: 540, ownFx: true,
    create: host => loaded(() => import("./sword-array-v3"), m => new m.SwordArrayV3(swordHost(host, "#fbfcff")), inner => ({
      onEvent(event, world) { if (!over(world)) inner()?.onEvent(event); },
      frame(world, info) { if (!over(world)) inner()?.update(world.tick + info.alpha); },
    })),
  },
  // Drawn by the sword bridge (sword-fx-bridge.ts) from its hits and beats.
  "thien-ha-kiem-vu": { heroMove: "k5", backdropTicks: 300, ownFx: false, create: quiet },
  // Out of the game since 23/11; old replays only move the hero.
  "luu-quang-bo": { heroMove: "dash", backdropTicks: 0, ownFx: true, create: quiet },
  "nguyet-nhan-lien-hoan": {
    // One arm gesture per sweep, the giant sixth on the widest swing. The fires burn until 8.5 s (lab w1).
    heroMove: "k4", heroClips: ["g6", "g7", "g6", "g7", "g6", "ult"], backdropTicks: 510, ownFx: true, anyHost: true, kills: "clean",
    create(host) {
      const sweeps = swordHost(host, "#cfe6ff");
      return loaded(() => import("./crescent-barrage-w1"), m => new m.CrescentBarrageW1(sweeps), inner => ({
        onEvent(event) { inner()?.onEvent(event); },
        frame(world, info) { if (over(world)) return; sweeps.time = (world.tick + info.alpha) / 60; inner()?.update(); },
      }));
    },
  },
  "hoi-kiem-ho-than": {
    // Struck bodies flash gold (owner's r1 film). The hero's three launch swings are player-view.ts's.
    heroMove: "guard", backdropTicks: 948, ownFx: true, hitTint: [.9, .55, .2],
    create: host => loaded(() => import("./sword-guard-v17"), m => new m.SwordGuardV17(host), inner => ({
      get landed() { return inner()?.landed ?? false; },
      onEvent(event, world) { if (!over(world)) inner()?.onEvent(event); },
      frame(world, info) { if (!over(world)) inner()?.frame(world, info); },
      clear(won) { inner()?.clear(won); },
      playOut(world, info, events) { inner()?.playOut(world, info, events); },
      setReduced(on) { inner()?.setReduced(on); },
    })),
  },
  // One raise, let go as the first meteors leave (player-view.ts, on frost-charge). The tint is actors.ts ICE_HIT_TINT.rain.
  "frost-lance": { heroMove: "k5", heroClips: ["ult"], backdropTicks: 0, ownFx: true, anyHost: true, kills: "own", hitTint: [.53, .74, .9], create: iceFx },
  "van-kiem": { heroMove: "k5", heroClips: ["ult"], backdropTicks: 474, ownFx: true, kills: "own", hitTint: [.52, .73, .9], create: vanFx },
  // The owner's films of 23/12/2026, their lab modules as they are (forge/view.ts).
  "ngu-kiem-giang": {
    heroMove: "k4", heroClips: ["ult"], backdropTicks: 500, ownFx: true, kills: "own", hitTint: [.9, .62, .34],
    create: host => forgeFx(host, "ngu-kiem-giang", async () => { const { SwordCommandV7 } = await import("./forge/sword-command-v7"); return { light: "#fff4e6", jolt: [[0, 3, .12, 0], [70, 16, .48, .26]], make: (parent, page, base, reduced) => new SwordCommandV7(parent, page, base, reduced) }; }),
  },
  "phi-kiem-tran": {
    heroMove: "k4", heroClips: ["ult"], backdropTicks: 640, ownFx: true, kills: "own", hitTint: [.62, .8, .9],
    create: host => forgeFx(host, "phi-kiem-tran", async () => { const { FlyingSwordV4 } = await import("./forge/flying-sword-v4"); return { light: "#e4f6ff", jolt: [[0, 2.4, .1, 0], [65, 15, .46, .24]], make: (parent, page, base, reduced) => new FlyingSwordV4(parent, page, base, reduced) }; }),
  },
  "nhat-tuyen-khai-son": {
    heroMove: "k2", heroClips: ["ult"], backdropTicks: 400, ownFx: true, kills: "own", hitTint: [.75, .82, .9],
    create: host => forgeFx(host, "nhat-tuyen-khai-son", async () => { const { CloudpiercerV5c } = await import("./forge/cloudpiercer-v5c"); return { light: "#f4f6ff", jolt: [[0, 3, .12, 0], [65, 16, .46, .26]], make: (parent, page, base, reduced) => new CloudpiercerV5c(parent, page, base, reduced) }; }),
  },
  "phan-than": {
    // The selves glide out of him; they take his pose from his own bones, so they swing when he swings.
    heroMove: "guard", heroClips: ["ult"], backdropTicks: 110, ownFx: true, create: mirrorFx,
  },
  "hoa-long": dragonView("hoa", [.9, .33, .08]),
  "loi-long": dragonView("loi", [.65, .5, .9]),
  "thuy-long": dragonView("thuy", [.25, .75, .9]),
  "doc-long": dragonView("doc", [.4, .9, .24]),
  "tho-long": dragonView("tho", [.9, .64, .32]),
  "thien-thach": {
    heroMove: "k5", heroClips: ["ult"], backdropTicks: tickOf(METEOR.end), ownFx: true, kills: "own", hitTint: [.9, .4, .12],
    create: host => forgeFx(host, "thien-thach", async () => (await import("./forge/meteor-look")).METEOR_LOOK),
  },
  "kiem-tho": {
    heroMove: "k5", heroClips: ["ult"], backdropTicks: earthTick(earthEnd), ownFx: true, kills: "own", hitTint: [.90, .55, .20],
    create: host => forgeFx(host, "kiem-tho", async () => (await import("./forge/earth-look")).EARTH_LOOK),
  },
  "kiem-thuy": {
    heroMove: "k5", heroClips: ["ult"], backdropTicks: waterTick(waterEnd), ownFx: true, kills: "own", hitTint: [.03, .14, .18],
    create: host => forgeFx(host, "kiem-thuy", async () => (await import("./forge/water-look")).WATER_LOOK),
  },
  "nhat-niem": { heroMove: "k5", heroClips: ["ult"], backdropTicks: thoughtEnd, ownFx: true, kills: "clean", hitTint: [.90, .73, .45],
    create: host => forgeFx(host, "nhat-niem", async () => (await import("./forge/thought-look")).THOUGHT_LOOK), },
  "nhu-lai": { heroMove: "k5", heroClips: ["ult"], backdropTicks: buddhaEnd, ownFx: true, kills: "clean", hitTint: [.90, .72, .38],
    create: host => forgeFx(host, "nhu-lai", async () => (await import("./forge/buddha-look")).BUDDHA_LOOK) },
  "van-phong-van": { heroMove: "k5", heroClips: ["ult"], backdropTicks: palmsEnd, ownFx: true, kills: "clean", hitTint: [.90, .72, .38],
    create: host => forgeFx(host, "van-phong-van", async () => (await import("./forge/palm-look")).PALM_LOOK) },
  "mua-kiem": { heroMove: "k5", heroClips: ["ult", "thrust"], backdropTicks: stormEnd, ownFx: true, kills: "clean", hitTint: [.41, .62, .90],
    create: host => forgeFx(host, "mua-kiem", async () => (await import("./forge/storm-look")).STORM_LOOK) },
  "hoa-tu-quyet": { heroMove: "k5", heroClips: ["ult"], backdropTicks: decreeEnd, ownFx: true, kills: "clean", hitTint: [.90, .21, .015],
    create: host => forgeFx(host, "hoa-tu-quyet", async () => (await import("./forge/decree-look")).DECREE_LOOK),
  },
  "tram-huyet-nguyet": { heroMove: "k5", heroClips: ["ult"], backdropTicks: moonTick(moonEnd), ownFx: true,
    create: host => loaded(() => import("./forge/moon-look"), m => new m.MoonView(host), inner => ({
      get landed() { return inner()?.landed ?? false; },
      onEvent(event, world) { if (event.forge && !over(world)) inner()?.onEvent(event, world); },
      frame(world, info) { if (!over(world)) inner()?.frame(world, info); },
      clear(won) { inner()?.clear(won); },
      playOut(world, info) { inner()?.playOut(world, info); },
    })),
  },
  "hoa-hai": {
    heroMove: "k5", heroClips: ["ult"], backdropTicks: seaTick(seaEnd), ownFx: true, kills: "clean", hitTint: [.72, .14, .015], // its dead go to ash (world-touch.ts `fallen`), not to ink
    create: host => forgeFx(host, "hoa-hai", async () => (await import("./forge/sea-look")).SEA_LOOK),
  },
  "chuong-ho-the": {
    heroMove: "k5", heroClips: ["ult"], backdropTicks: bellTick(bellEnd), ownFx: true, kills: "own", hitTint: [.90, .60, .18],
    create: host => forgeFx(host, "chuong-ho-the", async () => (await import("./forge/bell-look")).BELL_LOOK),
  },
  "kiem-khong": {
    heroMove: "k5", heroClips: ["ult"], backdropTicks: voidTick(BLAST + ENDS), ownFx: true, kills: "own", hitTint: [.45, .30, .90],
    create: host => forgeFx(host, "kiem-khong", async () => (await import("./forge/void-look")).VOID_LOOK),
  },
  "phi-kinh": {
    heroMove: "k5", heroClips: ["ult"], backdropTicks: whaleEnd, ownFx: true, kills: "own", hitTint: [.07, .4, .52],
    create: host => forgeFx(host, "phi-kinh", async () => {
      const { KunpengSea } = await import("./forge/kunpeng-sea");
      return { light: "#4ce0fb", jolt: [[0, 0, 0, 0], [0, 0, 0, 0]],
        make: (parent, page, base, reduced) => new KunpengSea(parent, {
          ...page, upload: page.upload!, act() {}, release() {}, glow() {}, sound() {},
          targets: Object.assign(page.targets, { setElementLook() {}, launch() {}, status() {}, shove() {}, silhouette() {}, hit: () => false }),
        }, base, reduced) };
    }),
  },
  "thien-ha-tinh-ha": {
    heroMove: "k5", heroClips: ["ult"], backdropTicks: 560, ownFx: true, kills: "own", hitTint: [.5, .6, .85],
    create: host => forgeFx(host, "thien-ha-tinh-ha", async () => {
      const { SwordGalaxyV6 } = await import("./forge/sword-galaxy-v6"), { FORGE } = await import("./forge/light-skill-kit"), ribbonTex = await new THREE.TextureLoader().loadAsync(FORGE + "tex/smoke_01.png");
      return { discard: () => ribbonTex.dispose(), light: "#dbeaff", jolt: [[0, 3, .12, 0], [0, 6, .14, 0]], make: (parent, page, base, reduced) => new SwordGalaxyV6(parent, {
        ...page, ribbonTex, audio: { registerTakes() {}, playTake() {}, preDuck() {} }, targets: Object.assign(page.targets, { dieOver() {} }), pose() {}, launch() {}, blow() {},
        shake: (px, seconds, stop) => page.slam(stop ?? 0, px, seconds),
      }, base, reduced) };
    }),
  },
  "nguyet-nhan-man-nguyet": {
    heroMove: "k4", heroClips: ["g6", "g7", "g6", "g7", "g6", "ult"], backdropTicks: 555, ownFx: true, kills: "clean",
    create: host => loaded(() => Promise.all([import("./forge/view"), import("./forge/crescent-barrage-v7")]).then(([view, module]) => ({ view, module })), m => new m.view.EchoedView(host, "nguyet-nhan-man-nguyet",
      { light: "#cfe6ff", jolt: [[0, 4, .14, 0], [0, 6, .14, 0]], follows: true, last: 351, make: (parent, page, base, reduced) => new m.module.CrescentBarrageV7(parent, page, base, reduced) }), inner => ({
      onEvent(event, world) {
        const c = event.crescent;
        if (event.stage !== "crescent-charge" || !c || over(world)) return;
        inner()?.of(c.echo)?.begin(world, c.castId, c.castTick, event.seat, event.x, event.z, c.dirX1e6 / 1e6, c.dirZ1e6 / 1e6, 12, c.sizePm / 1000);
      },
      frame(world, info) { if (!over(world)) inner()?.frame(world, info); },
      clear(won) { inner()?.clear(won); },
    })),
  },
};

/** What the hero does for a cast of `slot`; seals, cleanse and anything unknown get the plain gesture. */
export function heroMoveOf(id: string | undefined): string {
  if (id === "ngu-kiem-quyet") return "k1";
  return SKILL_VIEWS[id as SkillId]?.heroMove ?? "k9";
}

/**
 * The skill that dealt a hit. `event.skill` when the sim says so; loadouts from
 * before the four slots carry only the family, which named one skill each.
 */
export function hitSkill(event: { readonly skill?: SkillId | BaseSkillId; readonly source: HitSource }, loadout: Partial<Loadout> | undefined): SkillId | BaseSkillId | undefined {
  if (event.skill !== undefined) return event.skill;
  if (event.source === "slot3") return "hoi-kiem-ho-than";
  return event.source === "slot4" && loadout?.skills === undefined ? skillIn(loadout ?? {}, 4)?.id : undefined;
}

/** Ticks the idle ward yields for the two basic attacks. */
const BASE_BACKDROP: Readonly<Record<BaseSkillId, number>> = { "phi-kiem": 45, "ngu-kiem-quyet": 40 };

/** Which skills of the local seat are on stage: each holds from its cast for its row's `backdropTicks`. */
export class SkillActivity {
  private readonly until = new Map<SkillId | BaseSkillId, number>();
  cast(id: SkillId | BaseSkillId, tick: number): void {
    const ticks = SKILL_VIEWS[id as SkillId]?.backdropTicks ?? BASE_BACKDROP[id as BaseSkillId] ?? 0;
    if (ticks > 0) this.until.set(id, Math.max(this.until.get(id) ?? -1, tick + ticks));
  }
  activeSkills(tick: number): readonly (SkillId | BaseSkillId)[] { return [...this.until].flatMap(([id, end]) => tick < end ? [id] : []); }
  active(tick: number): boolean { for (const end of this.until.values()) if (tick < end) return true; return false; }
  clear(): void { this.until.clear(); }
}
