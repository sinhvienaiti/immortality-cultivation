/**
 * This machine's player and the Hộ thân rings (canon §9.1, §12.1, §21.1).
 * The player uses A3, with a capsule while loading or if loading fails,
 * a ground ring and a facing mark (≥ 64 px tall at 1080p across the field),
 * read from the `local` layer (FrameInfo.local: position in u, facing in ‰,
 * Sinh lực, khiên, down), interpolated between ticks; it lies down while
 * down, shows a silver dome while a Kim Thân Phù shield holds, flashes on
 * `player-hit`, and marks its right-click goal. `ward` rings (r 2 m) are
 * drawn from `ward` events (start, block flash, end) with the world's list
 * as the truth for place, radius and charges left (3 pips).
 * Owner: Lane 6.
 */
import * as THREE from "three";
import type { FrameInfo, Presenter } from "../app/contracts";
import { FROST_LANCE } from "../content/data/frost-lance";
import { VAN_KIEM } from "../content/data/van-kiem";
import { SCHOOL_ELEMENT } from "../content/data/school-kiem";
import { gestures, onThoughtRim } from "./skills/forge/thought/actors";
import { prepareRim } from "./skills/forge/decree/rim";
import { prepareHeroAnswer } from "./souls/hero-answer";
import { BLOWS, strokes } from "../content/data/flame-decree-clock";
import { FLAME_DECREE_SCALE } from "../content/data/flame-decree";
import { skillById, skillIn } from "../content/data/skill-registry";
import { matchMode } from "../content/rules";
import type { LocalState, SimEvent, SkillId, SlotId, Ward, World } from "../content/types";
import { uToM } from "../sim/fixed";
import type { Renderer3D } from "./renderer";
import { HeroA3Animator } from "./anim/hero-a3-animator";
import type { ClipKey } from "./anim/animator";
import { PresenceKit, presenceKitBaseUrl, type PresenceState } from "./presence-kit";
import { StillMindView } from "./still-mind-view";
import { heroMoveOf, SKILL_VIEWS } from "./skills/skill-views";
import { createGroundTalismans } from "./talisman-ground";

/** The placeholder's size (metres): 1.8 m tall meets canon §21.1's 64 px at 1080p at the far edge (tests/view/actors-player.test.ts). */
export const PLAYER_LOOK = { heightM: 1.8, radiusM: 0.42, colour: "#ece6d6", down: "#8d8a82", ring: "#dfe8f0", ink: "#1b1d24", shield: "#cfe3ff", ward: "#cfe3ff" } as const;

/** Where the player is drawn, metres, from the local layer (u, between the last two ticks). */
export function playerPoint(local: Pick<LocalState, "x" | "z">): { x: number; z: number } {
  return { x: uToM(local.x), z: uToM(local.z) };
}

/** Yaw (radians about +y) of a facing given in ‰ (x east, z south). */
export function facingYaw(facingX: number, facingZ: number): number {
  return facingX === 0 && facingZ === 0 ? Math.PI : Math.atan2(facingX, facingZ);
}

export interface PlayerView extends Presenter {
  debugPoolCounts(): Record<"presence", { live: number; capacity: number; kind: string }>;
  clear(): void;
  readonly root: THREE.Group;
  /** The drawn position (metres). */
  readonly position: THREE.Vector3;
  /** Live ward rings drawn. */
  readonly wards: number;
}

export interface PlayerViewOptions {
  readonly souls?: boolean;
  readonly seat?: number;
  readonly reduced?: () => boolean;
  /** Keep the original ground ring when presence is disabled. */
  readonly presence?: boolean;
}

interface WardRec {
  id: number;
  /** Radius (metres) from the world's ward. */
  r: number;
  ring: THREE.Mesh;
  pips: THREE.Mesh[];
  flash: number;
  fade: number;
  active: boolean;
}

const WARD_POOL = 4;
const FADE_S = 0.25;

/** The Animator's strike reaches the hand's peak ~45 ms after its release: 3 ticks before the sweep's launch. */
const RELEASE_LEAD_TICKS = 3;
/** Each later sweep winds up over this many ticks before its release. */
const SWEEP_WIND_TICKS = 18;
/** Sword Ward v17: ticks after the cast at which the picture looses each sword (its release at 180, 480, 780 plus GUARD_V17_LAG). */
const GUARD_LAUNCH_TICKS = [184, 484, 784] as const;
/** Slot skills face the nearest beast within this range (m); none: straight ahead. */
const AIM_RANGE_M = 16;

/** One arm swing of a long cast, on the sim's clock. The player's own typing always comes first: it is skipped then. */
interface Swing {
  readonly castId: number;
  readonly skill: SkillId;
  readonly k: number;
  readonly at: number;
  /** Ticks of wind-up before it. */
  readonly wind: number;
  readonly start?: { x: number; z: number };
  readonly raise?: { x: number; z: number };
  /** Where it points (metres). */
  x: number;
  z: number;
}

export function createPlayerView(renderer: Renderer3D, options: PlayerViewOptions = {}): PlayerView {
  const seat = options.seat ?? 0;
  const reduced = options.reduced ?? (() => false);
  const root = new THREE.Group();
  root.name = "player";
  const look = PLAYER_LOOK;
  const bodyGeometry = new THREE.CapsuleGeometry(look.radiusM, look.heightM - 2 * look.radiusM, 6, 16);
  bodyGeometry.translate(0, look.heightM / 2, 0);
  const bodyMaterial = new THREE.MeshLambertMaterial({ color: look.colour, emissive: "#000000" });
  const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
  body.name = "player-body";
  const hull = new THREE.Mesh(bodyGeometry, new THREE.MeshBasicMaterial({ color: look.ink, side: THREE.BackSide }));
  hull.scale.set(1.08, 1.03, 1.08);
  const figure = new THREE.Group();
  figure.name = "player-fallback";
  figure.add(hull, body);
  // A facing mark: a flat triangle in front of the feet.
  const arrowGeometry = new THREE.BufferGeometry();
  arrowGeometry.setAttribute("position", new THREE.Float32BufferAttribute([-0.28, 0.04, 0.55, 0.28, 0.04, 0.55, 0, 0.04, 1.05], 3));
  const arrow = new THREE.Mesh(arrowGeometry, new THREE.MeshBasicMaterial({ color: look.ring, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  const ringGeometry = new THREE.RingGeometry(0.62, 0.78, 40);
  ringGeometry.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color: look.ring, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.name = "player-ground-ring";
  ring.position.y = 0.04;
  const shieldDome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: look.shield, transparent: true, opacity: 0.22, depthWrite: false }));
  shieldDome.visible = false;
  root.add(ring, arrow, figure, shieldDome);
  // The right-click goal.
  const goalGeometry = new THREE.RingGeometry(0.3, 0.42, 24);
  goalGeometry.rotateX(-Math.PI / 2);
  const goal = new THREE.Mesh(goalGeometry, new THREE.MeshBasicMaterial({ color: look.ring, transparent: true, opacity: 0.8, depthWrite: false }));
  goal.visible = false;
  goal.position.y = 0.05;

  // Ward rings (pool).
  const wardGroup = new THREE.Group();
  wardGroup.name = "wards";
  const wardRecs: WardRec[] = [];
  const unitRing = new THREE.RingGeometry(0.93, 1, 64);
  unitRing.rotateX(-Math.PI / 2);
  const pipGeometry = new THREE.CircleGeometry(0.16, 12);
  pipGeometry.rotateX(-Math.PI / 2);
  for (let k = 0; k < WARD_POOL; k += 1) {
    const wardRing = new THREE.Mesh(unitRing, new THREE.MeshBasicMaterial({ color: look.ward, transparent: true, opacity: 0.85, depthWrite: false }));
    wardRing.visible = false;
    wardRing.renderOrder = 2;
    const pips: THREE.Mesh[] = [];
    for (let p = 0; p < 3; p += 1) {
      const pip = new THREE.Mesh(pipGeometry, new THREE.MeshBasicMaterial({ color: look.ward, transparent: true, opacity: 0.95, depthWrite: false }));
      pip.visible = false;
      pips.push(pip);
      wardGroup.add(pip);
    }
    wardGroup.add(wardRing);
    wardRecs.push({ id: -1, r: 1, ring: wardRing, pips, flash: 0, fade: -1, active: false });
  }
  renderer.layers.actors.add(root, goal, wardGroup);

  const position = new THREE.Vector3();
  let prevX = 0;
  let prevZ = 0;
  let curX = 0;
  let curZ = 0;
  let lastTick = -1;
  let hitFlash = 0;
  let yaw = Math.PI;
  let drawnDown = false;
  let hero: HeroA3Animator | null = null;
  let presence: PresenceKit | null = null;
  let stillMind: StillMindView | null = null;
  let groundTalismans: Presenter | null = null;
  // Reused by every frame; cast signals survive until the next rendered frame.
  const presenceState: { -readonly [K in keyof PresenceState]: PresenceState[K] } = { typing01: 0, release: false, element: null, reduced: false };
  const loading = new AbortController();
  // Crescent Barrage sweeps: release ticks and the next one; the typed word followed by the wind-up (its id and keys).
  let sweepAt: number[] = [];
  let sweepNext = 0;
  let sweepMove = "k4";
  let sweepClips: readonly ClipKey[] = [];
  /** Where every sweep points (metres); null: at the nearest beast, sweep by sweep. */
  let sweepAim: { readonly x: number; readonly z: number } | null = null;
  /** Swings still to come of Sword Ward and Myriad Swords, soonest first. */
  let swings: Swing[] = [];
  let filmId = -1, filmFrame = -1;
  let gestureTick = -1;
  let gestureTickCharged = -1;
  let chargeWord = "";
  let chargeTyped = -1;
  let doneWord = "";
  let faceX = 0;
  let faceZ = 0;
  let heroDown = false;
  const aim = { x: 0, z: 0 };
  /** The nearest live beast within AIM_RANGE_M of the drawn player (metres in `aim`), else straight ahead. */
  const aimAt = (world: World): void => {
    const list = world.beasts?.list;
    let best = AIM_RANGE_M * AIM_RANGE_M;
    aim.x = position.x + Math.sin(yaw) * 6;
    aim.z = position.z + Math.cos(yaw) * 6;
    if (list === undefined) return;
    for (let k = 0; k < list.length; k += 1) {
      const beast = list[k]!;
      if (!beast.alive) continue;
      const dx = uToM(beast.x) - position.x;
      const dz = uToM(beast.z) - position.z;
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        aim.x = position.x + dx;
        aim.z = position.z + dz;
      }
    }
  };

  void HeroA3Animator.load(look.heightM, loading.signal).then((loaded) => {
    if (loading.signal.aborted) {
      loaded.dispose();
      return;
    }
    hero = loaded;
    prepareRim(renderer.scene, loaded.root);
    if (options.souls) prepareHeroAnswer(renderer.scene, loaded.root);
    // The body lives in the world (the Animator writes its root's position and yaw); the rings stay on `root`.
    renderer.layers.actors.add(loaded.root);
    faceX = Math.sin(yaw);
    faceZ = Math.cos(yaw);
    figure.visible = false;
    if (options.presence !== false) {
      presence = new PresenceKit(root, presenceKitBaseUrl(), look.heightM);
      onThoughtRim.get(renderer.scene)?.();
      ring.visible = false;
    }
  }).catch(() => {
    if (!loading.signal.aborted) console.info("A3: model unavailable; keeping the player capsule.");
  });

  const wardFor = (id: number): WardRec | null => {
    for (const rec of wardRecs) if (rec.active && rec.id === id) return rec;
    return null;
  };

  /** The world's ward `id` (null once it is gone). */
  const worldWard = (world: World, id: number): Ward | null => {
    const list = world.wards?.list;
    if (list === undefined) return null;
    for (let k = 0; k < list.length; k += 1) if (list[k]!.id === id) return list[k]!;
    return null;
  };

  /**
   * The body on the lab's Animator: the drawn position and facing, the typed word's wind-up (its slot's gesture and
   * clip, progress by keys), the Crescent Barrage sweeps on their launch ticks, the down pose. View only.
   */
  const driveHero = (body: HeroA3Animator, world: World, local: LocalState, dt: number, alpha: number): void => {
    if (local.down) {
      if (!heroDown) {
        heroDown = true;
        body.model.rotation.x = Math.PI / 2;
        body.model.position.y = body.floorY + look.radiusM;
        sweepAt = [];
        swings = [];
      }
      body.root.position.set(position.x, 0, position.z);
      body.root.rotation.y = yaw + Math.PI;
      return;
    }
    if (heroDown) {
      heroDown = false;
      body.model.rotation.x = 0;
      body.model.position.y = body.floorY;
      body.place(position.x, position.z, Math.sin(yaw), Math.cos(yaw));
    }
    const fx = local.facingX;
    const fz = local.facingZ;
    body.follow(position.x, position.z, Math.sin(yaw), Math.cos(yaw));
    // Standing: a new facing from the sim turns the body (a walk faces its own motion).
    if ((fx !== faceX || fz !== faceZ) && !body.busy && (fx !== 0 || fz !== 0)) body.face(fx, fz);
    faceX = fx;
    faceZ = fz;
    // The typed word: each key moves the wind-up (lab `typed=1`); a word left untyped lets it go.
    const locked = world.words?.seats[seat]?.locked ?? -1;
    const word = locked >= 0 ? world.words.live[locked] : undefined;
    const typing = word !== undefined && word.seat === seat && word.state === "typing" && word.typed > 0 && word.text.length > 0 && word.wordId !== doneWord;
    if (typing) {
      if (word.wordId !== chargeWord || word.typed !== chargeTyped) {
        chargeWord = word.wordId;
        chargeTyped = word.typed;
        aimAt(world);
        // The lab Animator's move (its gesture and, through the A3 profile, its clip): skill-views.ts.
        const move = word.slot === null ? "k9" : heroMoveOf(skillIn(world.seats[seat]?.loadout ?? {}, word.slot)?.id);
        body.charge(move, word.typed / word.text.length, aim.x, aim.z, word.text.length - word.typed);
      }
    } else {
      if (chargeWord !== "") {
        chargeWord = "";
        chargeTyped = -1;
        if (sweepNext >= sweepAt.length) body.cancelCharge();
      }
      if (word === undefined || word.state !== "typing") doneWord = "";
    }
    // Crescent Barrage (and Ice Meteor Rain's single raise): the first sweep's wind-up holds from the word; later sweeps wind up over SWEEP_WIND_TICKS.
    if (sweepNext < sweepAt.length) {
      const at = sweepAt[sweepNext]!;
      const clip = sweepClips[sweepNext % sweepClips.length]!;
      const point = (): void => { if (sweepAim === null) aimAt(world); else { aim.x = sweepAim.x; aim.z = sweepAim.z; } };
      if (world.tick >= at) {
        // A late frame (tab hidden, hitch) skips a stale sweep rather than replaying a burst of them.
        if (world.tick - at < 20) {
          point();
          body.release(sweepMove, aim.x, aim.z, clip);
        }
        sweepNext += 1;
      } else if (sweepNext === 0 || at - world.tick <= SWEEP_WIND_TICKS) {
        const p = sweepNext === 0 ? 1 : 1 - (at - world.tick) / SWEEP_WIND_TICKS;
        if (world.tick !== gestureTickCharged) {
          gestureTickCharged = world.tick;
          point();
          body.charge(sweepMove, p, aim.x, aim.z, p >= 0.66 ? 1 : 2, clip);
        }
      }
    }
    // Match the film's sub-tick clock, including a nearly whole tick left in the frame accumulator.
    const decreeTick = world.tick + Math.floor(alpha + 1e-6);
    // A late Ward launch must not postpone a Decree cut, even while typing.
    const swing = swings.find(s => s.start && decreeTick >= s.at - s.wind) ?? swings[0];
    if (swing !== undefined) {
      const now = swing.start ? decreeTick : world.tick;
      const free = !!swing.start || !typing && sweepNext >= sweepAt.length, { heroMove, heroClips } = SKILL_VIEWS[swing.skill];
      if (now >= swing.at) {
        swings.splice(swings.indexOf(swing), 1);
        if (free && now - swing.at < 20) body.release(heroMove, swing.x, swing.z, heroClips?.[0]);
      } else if (free && swing.at - now <= swing.wind && now !== gestureTickCharged) {
        gestureTickCharged = now;
        const p = 1 - (swing.at - now) / swing.wind;
        if (swing.start) {
          const left = swing.at - now, b = BLOWS[swing.k]!, wind = b.cut - b.ready + 4;
          if (swing.raise && left > wind) body.charge(heroMove, (swing.wind - left) / 62, swing.raise.x, swing.raise.z, 1, heroClips?.[0]);
          else body.charge(heroMove, (wind - left) / (wind - 1), swing.start.x, swing.start.z, 1, heroClips?.[0]);
        } else body.charge(heroMove, p, swing.x, swing.z, p >= 0.66 ? 1 : 2, heroClips?.[0]);
      }
    }
    const move = gestures.get(renderer.scene);
    if (move) {
      const cast = world.skills.forge?.find(c => c.id === filmId);
      if (cast) {
        const f = world.tick + alpha - cast.castTick + .0001;
        if (f > filmFrame) move(body, f, filmFrame, position.x, position.z);
        filmFrame = f;
      }
    }
    body.update(dt);
    // The rings and the presence turn with the body.
    root.rotation.y = body.yaw;
  };

  return {
    root,
    position,
    get wards(): number {
      let count = 0;
      for (const rec of wardRecs) if (rec.active) count += 1;
      return count;
    },
    onEvents(events: readonly SimEvent[], world: World): void {
      if (world.talismans && !groundTalismans) groundTalismans = createGroundTalismans(renderer, seat, reduced);
      groundTalismans?.onEvents(events, world);
      if (world.talismans && !stillMind) stillMind = new StillMindView(renderer, seat);
      stillMind?.onEvents(events);
      for (const event of events) {
        if (event.type === "cast" && event.seat === seat && event.state === "resolved") {
          presenceState.release = true;
          // Current loadouts are all Kiếm (Kim), including both guard and slot-4 choices.
          presenceState.element = typeof event.slot === "number" && world.seats[seat]?.loadout ? SCHOOL_ELEMENT : null;
        } else if (event.type === "skill-fx" && event.seat === seat && event.stage === "auto") {
          presenceState.release = true;
          presenceState.element = null; // Auto is elementless; later impact/volley events do not retrigger.
        }
        if (hero !== null && event.type === "cast" && event.seat === seat && event.state === "resolved") {
          const skill = typeof event.slot === "number" ? event.skill === undefined ? skillIn(world.seats[seat]!.loadout, event.slot) : skillById(event.skill as SkillId) : undefined;
          const view = skill === undefined ? undefined : SKILL_VIEWS[skill.id as SkillId], effect = skill?.def.effect;
          doneWord = event.wordId;
          chargeWord = "";
          chargeTyped = -1;
          if (effect?.kind === "crescent-barrage") {
            // The wind-up holds until the first sweep; each sweep then releases on its own launch tick.
            sweepAt = effect.launchTicks.map((t) => world.tick + t - RELEASE_LEAD_TICKS);
            sweepNext = 0; sweepMove = view!.heroMove; sweepClips = view!.heroClips!; sweepAim = null;
          } else if (skill?.id === "frost-lance" || skill?.id === "van-kiem" || effect?.kind === "forge" || effect?.kind === "mirror") {
            // Its frost-charge, van-charge or forge-cast has set the raise (below).
          } else {
            aimAt(world);
            hero.release(heroMoveOf(skill?.id), aim.x, aim.z, view?.heroClips?.[0]);
          }
        } else if (hero !== null && event.type === "skill-fx" && event.seat === seat && event.stage === "auto" && sweepNext >= sweepAt.length && (!hero.busy || hero.move === "auto")) {
          hero.release("auto", event.toX ?? aim.x, event.toZ ?? aim.z);
        }
        if (hero !== null && event.type === "skill-fx" && event.seat === seat && event.frost?.stage === "frost-charge") {
          // Ice Meteor Rain: the arm stays up while the ice gathers in the palm and lets go with the first launch (tick 69),
          // towards the rain's middle, as the lab faces it.
          sweepAt = [event.frost.castTick + FROST_LANCE.effect.releaseTick - RELEASE_LEAD_TICKS];
          sweepNext = 0; sweepMove = SKILL_VIEWS["frost-lance"].heroMove; sweepClips = SKILL_VIEWS["frost-lance"].heroClips!;
          sweepAim = { x: event.frost.centreX / 1000, z: event.frost.centreZ / 1000 };
        }
        if (hero !== null && event.type === "skill-fx" && event.seat === seat) {
          const { aegis, van } = event;
          if (event.stage === "aegis-open" && aegis) {
            // Sword Ward: the cast's own gesture came with the word; then one swing as each sword is loosed.
            GUARD_LAUNCH_TICKS.forEach((tick, k) => swings.push({ castId: aegis.castId, skill: "hoi-kiem-ho-than", k, at: aegis.castTick + tick - RELEASE_LEAD_TICKS, wind: SWEEP_WIND_TICKS, x: event.toX, z: event.toZ }));
          } else if ((event.stage === "aegis-plan" || event.stage === "aegis-aim") && aegis) {
            for (const item of swings) if (item.skill === "hoi-kiem-ho-than" && item.castId === aegis.castId && item.k === aegis.k) { item.x = event.toX; item.z = event.toZ; }
          } else if (event.stage === "aegis-cancel" && aegis) {
            swings = swings.filter((item) => item.skill !== "hoi-kiem-ho-than" || item.castId !== aegis.castId || item.k < aegis.k);
          } else if (van?.stage === "van-charge") {
            // Myriad Swords: the arm rises while the array grows and lets go with the first sword; it rises again as the
            // rest merge and strikes with the great one. It faces the array, up the field, as the film does.
            const [, fire] = VAN_KIEM.effect.swords[0]!, { mergeTick, dropTick } = VAN_KIEM.effect, x = van.x / 1000, z = van.z / 1000 - 10;
            for (const [k, tick, from] of [[0, fire, 0], [1, dropTick, mergeTick]] as const) swings.push({ castId: van.castId, skill: "van-kiem", k, at: van.castTick + tick - RELEASE_LEAD_TICKS, wind: tick - from - RELEASE_LEAD_TICKS, x, z });
          } else if (van?.stage === "van-merge") {
            for (const item of swings) if (item.skill === "van-kiem" && item.castId === van.castId) { item.x = van.x / 1000; item.z = van.z / 1000; }
          } else if (van?.stage === "van-end") swings = swings.filter((item) => item.skill !== "van-kiem" || item.castId !== van.castId);
          const { forge, mirror } = event;
          if (mirror?.stage === "mirror-open") swings.push({ castId: mirror.castId, skill: event.skill as SkillId, k: 0, at: mirror.castTick + 84 - RELEASE_LEAD_TICKS, wind: 84 - RELEASE_LEAD_TICKS, x: event.x, z: event.z - 6 });
          if (forge?.stage === "forge-cast" && forge.echo === undefined) {
            // The arm rises while the sword gathers and lets go as it leaves.
            const skill = event.skill as SkillId, own = skillById(skill).def.effect;
            if (skill === "nhat-niem" || skill === "mua-kiem" || skill === "van-phong-van") {
              filmId = forge.castId; filmFrame = -1;
            } else if (skill === "hoa-tu-quyet") {
              const point = ([, x, z]: readonly number[]) => ({ x: forge.x / 1000 + x! * FLAME_DECREE_SCALE, z: forge.z / 1000 + (z! - 3) * FLAME_DECREE_SCALE });
              BLOWS.forEach((b, k) => {
                const row = strokes[k]!, release = b.cut - 4;
                swings.push({ castId: forge.castId, skill, k, at: forge.castTick + release, wind: k ? release - b.ready + 8 : release,
                  raise: k ? undefined : point([0, 0, -6]), start: point(row[0]!), ...point(row.at(-1)!) });
              });
            } else if (own.kind === "forge") swings.push({ castId: forge.castId, skill, k: 0, at: forge.castTick + own.releaseTick - RELEASE_LEAD_TICKS, wind: own.releaseTick - RELEASE_LEAD_TICKS, x: forge.toX / 1000, z: forge.toZ / 1000 });
          } else if (forge?.stage === "forge-end") swings = swings.filter((item) => item.skill !== event.skill || item.castId !== forge.castId);
          swings.sort((a, b) => a.at - b.at);
        }
        if (event.type === "skill-fx" && event.seat === seat && event.stage === "crescent-end" && event.crescent?.cancelled) {
          sweepAt = [];
          hero?.cancelCharge();
        }
        if (event.type === "player-hit" && event.seat === seat) hitFlash = event.blocked ? 0.5 : 1;
        else if (event.type === "ward" && event.seat === seat) {
          let rec = wardFor(event.wardId);
          if (event.stage === "start") {
            rec ??= wardRecs.find((item) => !item.active) ?? wardRecs[0]!;
            rec.active = true;
            rec.id = event.wardId;
            rec.fade = -1;
            rec.flash = 0.6;
          } else if (rec !== null) {
            if (event.stage === "block") rec.flash = 1;
            else rec.fade = FADE_S;
          }
        }
      }
    },
    frame(world: World, info: FrameInfo): void {
      if (world.talismans && !groundTalismans) groundTalismans = createGroundTalismans(renderer, seat, reduced);
      groundTalismans?.frame(world, info);
      if (world.talismans && !stillMind) stillMind = new StillMindView(renderer, seat);
      stillMind?.update(world, info.dt, reduced());
      const aegis = !!world.talismans && (world.stillMind?.[seat]?.layers ?? 0) > 0;
      const presenceSigil = presence?.group.getObjectByName("presence-kit-sigil");
      if (presenceSigil) presenceSigil.visible = !aegis;
      ring.visible = !presence && !aegis;
      if (world.tick < gestureTick || world.phase === "victory" || world.phase === "defeat") { sweepAt = []; swings = []; }
      gestureTick = world.tick;
      const local = info.local;
      const x = uToM(local.x);
      const z = uToM(local.z);
      if (lastTick < 0 || world.tick - lastTick > 1) {
        prevX = curX = x;
        prevZ = curZ = z;
      } else if (world.tick !== lastTick) {
        prevX = curX;
        prevZ = curZ;
        curX = x;
        curZ = z;
      }
      lastTick = world.tick;
      const a = info.alpha < 0 ? 0 : info.alpha > 1 ? 1 : info.alpha;
      position.set(prevX + (curX - prevX) * a, 0, prevZ + (curZ - prevZ) * a);
      root.position.copy(position);
      const want = facingYaw(local.facingX, local.facingZ);
      let delta = want - yaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      yaw += Math.abs(delta) < info.dt * 12 ? delta : Math.sign(delta) * info.dt * 12;
      root.rotation.y = yaw;
      if (hero !== null) driveHero(hero, world, local, swings.some(s => s.start) || gestures.has(renderer.scene) ? info.worldDt : info.dt, info.alpha);
      if (presence !== null) {
        const locked = world.words?.seats[seat]?.locked ?? -1;
        const word = locked >= 0 ? world.words.live[locked] : undefined;
        presenceState.typing01 = !local.down && word?.seat === seat && word.state === "typing" && word.text.length > 0 ? word.typed / word.text.length : 0;
        if (presenceState.typing01 > 0) presenceState.element = word?.slot != null && world.seats[seat]?.loadout ? SCHOOL_ELEMENT : null;
        presenceState.reduced = reduced();
        presenceState.arena = matchMode(world.header ?? {}) === "survival";
        presence.update(info.dt, presenceState);
      }
      presenceState.release = false;
      // Down: lying on the ground, dim, no facing mark.
      if (local.down !== drawnDown) {
        drawnDown = local.down;
        figure.rotation.x = drawnDown ? -Math.PI / 2 : 0;
        figure.position.y = drawnDown ? look.radiusM : 0;
        arrow.visible = !drawnDown;
        bodyMaterial.color.set(drawnDown ? look.down : look.colour);
      }
      hitFlash = Math.max(0, hitFlash - info.dt * 5);
      bodyMaterial.emissive.setScalar(hitFlash * 0.7);
      shieldDome.visible = local.shield > 0 && !local.down;
      if (shieldDome.visible && !reduced()) shieldDome.rotation.y += info.dt * 0.6;
      const target = local.moveTarget;
      goal.visible = target !== null && !local.down;
      if (target !== null) goal.position.set(uToM(target.x), 0.05, uToM(target.z));
      // Wards: the world's list is the truth for place, radius and charges.
      for (let k = 0; k < wardRecs.length; k += 1) {
        const rec = wardRecs[k]!;
        if (!rec.active) continue;
        const ward = worldWard(world, rec.id);
        if (ward === null && rec.fade < 0) rec.fade = FADE_S;
        if (ward !== null) {
          const r = uToM(ward.radiusU);
          const wx = uToM(ward.originU.x);
          const wz = uToM(ward.originU.z);
          rec.ring.position.set(wx, 0.06, wz);
          rec.r = r;
          for (let p = 0; p < rec.pips.length; p += 1) {
            const pip = rec.pips[p]!;
            pip.visible = p < ward.charges;
            const angle = Math.PI / 2 + (p - 1) * 0.35;
            pip.position.set(wx + Math.cos(angle) * r, 0.07, wz + Math.sin(angle) * r);
          }
          if (ward.untilTick <= world.tick && rec.fade < 0) rec.fade = FADE_S;
        }
        rec.flash = Math.max(0, rec.flash - info.dt * 4);
        let alpha = 0.85;
        if (rec.fade >= 0) {
          rec.fade -= info.dt;
          alpha *= Math.max(0, rec.fade / FADE_S);
          if (rec.fade <= 0) {
            rec.active = false;
            rec.id = -1;
          }
        }
        rec.ring.visible = rec.active;
        for (const pip of rec.pips) if (!rec.active) pip.visible = false;
        const material = rec.ring.material as THREE.MeshBasicMaterial;
        material.opacity = Math.min(1, alpha + rec.flash * 0.15);
        // A block swells the ring a little (not with reduced motion).
        const grow = rec.r * (reduced() ? 1 : 1 + rec.flash * 0.06);
        rec.ring.scale.set(grow, 1, grow);
      }
    },
    debugPoolCounts() {
      return { presence: presence?.debugWispCounts() ?? { live: 0, capacity: 0, kind: "absent" } };
    },
    clear(): void {
      groundTalismans?.dispose(); groundTalismans = null;
      stillMind?.dispose(); stillMind = null;
      presence?.settle();
      presenceState.typing01 = 0;
      presenceState.release = false;
      presenceState.element = null;
    },
    dispose(): void {
      loading.abort();
      groundTalismans?.dispose();
      stillMind?.dispose();
      stillMind = null;
      presence?.dispose();
      presence = null;
      if (hero !== null) {
        hero.dispose();
        hero = null;
      }
      root.removeFromParent();
      goal.removeFromParent();
      wardGroup.removeFromParent();
      for (const object of [root, goal, wardGroup]) {
        object.traverse((node) => {
          const mesh = node as THREE.Mesh;
          mesh.geometry?.dispose();
          (mesh.material as THREE.Material | undefined)?.dispose();
        });
      }
    },
  };
}
