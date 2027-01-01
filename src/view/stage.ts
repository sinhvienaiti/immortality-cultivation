/**
 * The grey-box scene on Lane 1's renderer (canon §8.1, §8.2, §21.1): the
 * procedural ground (ground.ts), a shared lane gate (two posts and a lintel), the
 * two Trận Trụ (stone columns; cracked after two rams), the Trận Tâm (a stone
 * disc with a rune ring that turns urgent orange under 30 % Trận Lực), the
 * Kết Giới ring (r 9 m), the Tâm nhãn (pale when lit; dark with an urgent
 * ring while a beast holds it, the Tẩy word is up), the 6 mechanism slot
 * marks (prep and breaks only), the shop mechanisms, and the sky route hint
 * (dashed lines from the top corners at flight height). Ramp shading in
 * 3 steps (toon gradient) and a temporary ink
 * outline (inverted hull) on the solid pieces.
 * Reads the stage once and the world each frame; never writes the world.
 * Owner: Lane 6.
 */
import * as THREE from "three";
import type { FrameInfo, Presenter } from "../app/contracts";
import { THANH_THACH_AI } from "../content/data/stage-m0a";
import { FIELD, SURVIVAL, matchMode } from "../content/rules";
import { preparePosts, releasePost, type PostLoader } from "./shop-posts";
import { prepareStakes, releaseStakes, type StakeLoader } from "./sword-stakes";
import { TAOTIE } from "../content/data/taotie";
import { taotieMealProgress, taotieMealLift } from "./taotie-motion";
import type { MechanismId, MechSlotDef, Phase, SimEvent, StageDef, World } from "../content/types";
import { HEART_LOW_PCT, SEMANTIC } from "../ui/styles/palette";
import { slotPoint as simSlotPoint } from "../sim/mechanisms";
import { uToM } from "../sim/fixed";
import { createActors, FLY_DRAW_M, type ActorsView } from "./actors";
import { createFx, type FxDeps, type FxView } from "./fx";
import { createGround } from "./ground";
import { createOpenEdge } from "./open-edge";
import type { EdgeSubjects } from "./open-edge-guard";
import { updateOpenGround } from "./open-ground";
import { OPEN_CLOUD_BACKGROUND } from "./cliff-altar";
import { createPickups, type PickupsView } from "./pickups";
import { createPlayerView, type PlayerView } from "./player-view";
import type { Renderer3D } from "./renderer";
import { createTelegraphView, type TelegraphView } from "./telegraphs";
import { createOffscreenFoeArrows } from "./offscreen-foe-arrows";
import { edgePanFor } from "./edge-pan";
import { createSpawnPortals, type SpawnPortalsView } from "./spawn-portals";

export { HEART_LOW_PCT };

export const STAGE_COLOURS = {
  stone: "#d8d2c0",
  pillar: "#8c8d88",
  pillarCracked: "#6c6862",
  gate: "#6e655a",
  ink: "#1b1d24",
  barrier: "#eef2e6",
  rune: "#f3ecd6",
  nodeOn: "#dcefe6",
  nodeOff: "#3b3f48",
  mark: "#f4efe2",
  sky: "#eef0f2",
} as const;

/** Slot mark sizes (metres): a strip 4 × 2 m laid towards the heart (Kiếm Thung, canon §8.3), a post r 0.8 m. */
export const SLOT_MARK = { stripLength: 4, stripWidth: 2, postRadius: 0.8 } as const;

/** Gate placeholder (metres): 0.6 m inside the far edge, posts ±2.2 m, its top under VIEW.headroomM (tests/view/stage.test.ts). */
export const GATE_M = { inset: 0.6, halfWidth: 2.2, postHeight: 1.9, lintel: 0.35 } as const;

/** Mechanism slot marks show only in prep and breaks (canon §8.2). */
export function marksVisible(phase: Phase): boolean {
  return phase === "prep" || phase === "break";
}

/** Heading (radians, about +y) that lays a strip slot along its path towards the heart. */
export function slotYaw(slot: Pick<MechSlotDef, "at" | "alongPm">): number {
  return Math.atan2(slot.alongPm?.x ?? -slot.at.xMm, slot.alongPm?.z ?? -slot.at.zMm);
}

/** The rune ring colour for Trận Lực `heart` of `max`. */
export function heartColour(heart: number, max: number, urgent: string): string {
  return max > 0 && heart * 100 < max * HEART_LOW_PCT ? urgent : STAGE_COLOURS.rune;
}

const inkMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: STAGE_COLOURS.ink, side: THREE.BackSide });

/** A solid with its ink hull (the same geometry scaled up, back faces, ink). */
function inked(geometry: THREE.BufferGeometry, material: THREE.Material, hull = 1.06): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(geometry, material);
  body.name = "body";
  const ink = new THREE.Mesh(geometry, inkMaterial());
  ink.name = "ink";
  ink.scale.setScalar(hull);
  group.add(ink, body);
  return group;
}

function flatRing(inner: number, outer: number, colour: string, opacity: number, segments = 96): THREE.Mesh {
  const geometry = new THREE.RingGeometry(inner, outer, segments);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }));
  mesh.renderOrder = 1;
  return mesh;
}

function flatDisc(radius: number, colour: string, opacity: number): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(radius, 48);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: colour, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
  mesh.renderOrder = 1;
  return mesh;
}

/** Outline points (x, z pairs) of a slot mark at the origin, before its yaw: a strip's rectangle, a post's circle. */
export function slotOutline(kind: MechSlotDef["kind"]): number[] {
  if (kind === "strip") {
    const l = SLOT_MARK.stripLength / 2;
    const w = SLOT_MARK.stripWidth / 2;
    return [-w, -l, w, -l, w, l, -w, l];
  }
  const out: number[] = [];
  for (let k = 0; k < 24; k += 1) {
    const a = (k / 24) * Math.PI * 2;
    out.push(Math.cos(a) * SLOT_MARK.postRadius, Math.sin(a) * SLOT_MARK.postRadius);
  }
  return out;
}

export interface StageView extends Presenter {
  readonly group: THREE.Group;
  /** Current match arena, forwarded to actors before their frame. */
  readonly openArena: boolean;
  /** The slot marks show (prep and breaks). */
  readonly marksShown: boolean;
  /** Highlights mechanism slot `index` (shop cursor; −1 none). */
  highlightSlot(index: number): void;
  /** A slot's ground point in metres (null: no such slot). */
  slotPoint(index: number): { readonly x: number; readonly z: number } | null;
}

export interface StageViewOptions {
  readonly subjects?: EdgeSubjects;
  readonly stakeLoader?: StakeLoader;
  readonly postLoader?: PostLoader;
  /** Reduced motion (canon §24): the rune ring and highlights hold still. */
  readonly reduced?: () => boolean;
}

interface MechRec {
  /** Mechanism requested by the slot, including pending assets. */
  mech: MechanismId | null;
  group: THREE.Group | null;
  /** Restore authored GLTF emission after a trigger. */
  readonly emission: Map<THREE.Color, THREE.Color>;
  flash: number;
  lit: boolean;
}

/** The scene of `stage` on the renderer's ground layer. */
export function createStageView(renderer: Renderer3D, stage: StageDef = THANH_THACH_AI, options: StageViewOptions = {}): StageView {
  // One three-step ramp per stage. A material's dispose does not free its maps.
  const ramp = new THREE.DataTexture(new Uint8Array([92, 92, 92, 255, 168, 168, 168, 255, 255, 255, 255, 255]), 3, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  const toon = (colour: string) => new THREE.MeshToonMaterial({ color: colour, gradientMap: ramp });
  const urgent = SEMANTIC.urgent;
  const reduced = options.reduced ?? (() => false);
  const field = stage.field;
  const group = new THREE.Group();
  group.name = "stage";
  let ground = createGround(stage);
  let groundArena = stage.arena;
  let openArena = stage.arena === "open";
  group.add(ground);
  const scene = renderer.scene;
  const previousBackground = scene?.background, previousFog = scene?.fog;
  let openBackground: THREE.Color | undefined, openFog: THREE.Fog | undefined;
  const applyOpenAtmosphere = () => {
    if (!scene || openBackground) return;
    openBackground = new THREE.Color(OPEN_CLOUD_BACKGROUND);
    openFog = new THREE.Fog(OPEN_CLOUD_BACKGROUND, 70, 210);
    scene.background = openBackground; scene.fog = openFog;
  };
  let edge: ReturnType<typeof createOpenEdge> | undefined;
  let stopEdge: (() => void) | undefined;
  const mountOpen = () => {
    applyOpenAtmosphere();
    if (!renderer.beforeDraw) return;
    edge = createOpenEdge(ground, renderer, options.subjects ?? {});
    stopEdge = renderer.beforeDraw((width, height) => edge?.draw(width, height, lastWorld));
  };
  if (groundArena === "open") mountOpen();

  // Kết Giới (r 9 m): an ivory ring and a faint fill.
  const barrierM = field.barrierRadiusMm / 1000;
  const barrier = flatRing(barrierM - 0.12, barrierM + 0.12, STAGE_COLOURS.barrier, 0.6, 160);
  barrier.position.y = 0.03;
  barrier.name = "barrier";
  const barrierFill = flatDisc(barrierM, STAGE_COLOURS.barrier, 0.05);
  barrierFill.position.y = 0.025;
  group.add(barrier, barrierFill);

  // Trận Tâm: a stone disc, a centre stone and a rune ring at the heart edge.
  const edgeM = FIELD.heartEdgeMm / 1000;
  const heart = inked(new THREE.CylinderGeometry(edgeM * 0.85, edgeM * 0.95, 0.45, 40), toon(STAGE_COLOURS.stone), 1.04);
  heart.position.y = 0.22;
  heart.name = "heart";
  const heartStone = inked(new THREE.CylinderGeometry(0.35, 0.5, 1.4, 8), toon(STAGE_COLOURS.stone));
  heartStone.position.y = 1.1;
  const rune = flatRing(edgeM - 0.12, edgeM + 0.06, STAGE_COLOURS.rune, 0.9, 64);
  rune.position.y = 0.04;
  rune.name = "rune";
  group.add(heart, heartStone, rune);

  // Tâm nhãn: pale when lit; dark with an urgent ring while a beast holds it.
  const nodes = field.nodes.map((node) => {
    const disc = flatDisc(0.75, STAGE_COLOURS.nodeOn, 1);
    const ring = flatRing(0.8, 0.98, STAGE_COLOURS.nodeOn, 0.95, 40);
    disc.position.set(node.at.xMm / 1000, 0.035, node.at.zMm / 1000);
    ring.position.set(node.at.xMm / 1000, 0.04, node.at.zMm / 1000);
    disc.name = "node-" + node.id;
    ring.name = "node-ring-" + node.id;
    group.add(disc, ring);
    return { id: node.id, disc, ring, on: true };
  });

  // Trận Trụ.
  const pillars = field.pillars.map((pillar) => {
    const r = pillar.radiusMm / 1000;
    const material = toon(STAGE_COLOURS.pillar);
    const column = inked(new THREE.CylinderGeometry(r * 0.92, r * 1.1, 3.4, 16), material, 1.05);
    column.position.set(pillar.at.xMm / 1000, 1.7, pillar.at.zMm / 1000);
    column.name = "pillar-" + pillar.id;
    group.add(column);
    return { id: pillar.id, column, material, cracked: false };
  });

  // One shared mouth for an authored lane; old stages retain one gate per entry.
  const gateMaterial = toon(STAGE_COLOURS.gate);
  const drawnGates = field.lane ? [{ id: "lane", at: { xMm: 0, zMm: -43_500 }, ground: true }] : field.gates;
  const gates = new THREE.Group();
  gates.name = "gates";
  group.add(gates);
  for (const gate of drawnGates) {
    if (!gate.ground) continue;
    const x = gate.at.xMm / 1000;
    const z = gate.at.zMm / 1000 + (field.lane ? 0 : GATE_M.inset);
    for (const side of [-GATE_M.halfWidth, GATE_M.halfWidth]) {
      const post = inked(new THREE.BoxGeometry(0.6, GATE_M.postHeight, 0.6), gateMaterial, 1.06);
      post.position.set(x + side, GATE_M.postHeight / 2, z);
      gates.add(post);
    }
    const lintel = inked(new THREE.BoxGeometry(GATE_M.halfWidth * 2 + 1, GATE_M.lintel, 0.7), gateMaterial, 1.05);
    lintel.position.set(x, GATE_M.postHeight + GATE_M.lintel / 2 - 0.05, z);
    lintel.name = "gate-" + gate.id;
    gates.add(lintel);
  }

  // Sky route hint: dashed lines from the top corners at flight height, and their ground shadow.
  // At the drawn flight height (actors.ts FLY_DRAW_M), where the Hỏa Nha fly.
  const flyM = FLY_DRAW_M;
  const skyPoints: number[] = [];
  const skyShadow: number[] = [];
  for (const entry of field.skyEntries) {
    const x = entry.xMm / 1000;
    const z = entry.zMm / 1000;
    skyPoints.push(x, flyM, z, 0, flyM, 0);
    skyShadow.push(x, 0.03, z, 0, 0.03, 0);
  }
  const skyGeometry = new THREE.BufferGeometry();
  skyGeometry.setAttribute("position", new THREE.Float32BufferAttribute(skyPoints, 3));
  const sky = new THREE.LineSegments(skyGeometry, new THREE.LineDashedMaterial({ color: STAGE_COLOURS.sky, dashSize: 0.8, gapSize: 0.6, transparent: true, opacity: 0.7, depthWrite: false }));
  sky.computeLineDistances();
  sky.name = "sky-route";
  const shadowGeometry = new THREE.BufferGeometry();
  shadowGeometry.setAttribute("position", new THREE.Float32BufferAttribute(skyShadow, 3));
  const skyGround = new THREE.LineSegments(shadowGeometry, new THREE.LineDashedMaterial({ color: STAGE_COLOURS.ink, dashSize: 0.3, gapSize: 0.7, transparent: true, opacity: 0.3, depthWrite: false }));
  skyGround.computeLineDistances();
  skyGround.name = "sky-route-shadow";
  group.add(sky, skyGround);

  // Mechanism slot marks (one line draw) and the shop cursor's highlight.
  const markPoints: number[] = [];
  for (const slot of field.mechSlots) {
    const outline = slotOutline(slot.kind);
    const yaw = slotYaw(slot);
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const cx = slot.at.xMm / 1000;
    const cz = slot.at.zMm / 1000;
    const n = outline.length / 2;
    for (let k = 0; k < n; k += 1) {
      const ax = outline[k * 2]!;
      const az = outline[k * 2 + 1]!;
      const bx = outline[((k + 1) % n) * 2]!;
      const bz = outline[((k + 1) % n) * 2 + 1]!;
      markPoints.push(cx + ax * c + az * s, 0.05, cz - ax * s + az * c, cx + bx * c + bz * s, 0.05, cz - bx * s + bz * c);
    }
  }
  const markGeometry = new THREE.BufferGeometry();
  markGeometry.setAttribute("position", new THREE.Float32BufferAttribute(markPoints, 3));
  const marks = new THREE.LineSegments(markGeometry, new THREE.LineBasicMaterial({ color: STAGE_COLOURS.mark, transparent: true, opacity: 0.9, depthWrite: false }));
  marks.name = "slot-marks";
  marks.renderOrder = 2;
  group.add(marks);
  const highlight = flatDisc(1, STAGE_COLOURS.mark, 0.28);
  highlight.name = "slot-highlight";
  highlight.visible = false;
  group.add(highlight);

  const stakes = field.mechSlots.length && (options.stakeLoader || renderer.stage?.renderer)
    ? prepareStakes(group, ground, SLOT_MARK.stripWidth, SLOT_MARK.stripLength, options.stakeLoader) : undefined;
  const posts = field.mechSlots.length && (options.postLoader || renderer.stage?.renderer)
    ? preparePosts(group, options.postLoader) : undefined;
  const mechs: MechRec[] = field.mechSlots.map(() => ({ mech: null, group: null, emission: new Map(), flash: 0, lit: false }));
  let marksShown = true;
  let highlighted = -1;
  let time = 0;
  let runeUrgent = false;
  let lastWorld: World | null = null;
  let survival = false;
  const runeMaterial = rune.material as THREE.MeshBasicMaterial;

  renderer.layers.ground.add(group);

  const disposeGroup = (node: THREE.Object3D): void => {
    // Ink hulls share geometry.
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
    node.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      const material = mesh.material as THREE.Material | undefined;
      if (material && material !== gateMaterial) materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
  };

  const placeHighlight = (): void => {
    const slot = highlighted >= 0 ? field.mechSlots[highlighted] : undefined;
    highlight.visible = slot !== undefined && (survival ? marksVisible(lastWorld!.phase) && highlighted < SURVIVAL.escort.slots : marksShown);
    if (slot === undefined) return;
    const strip = !survival && slot.kind === "strip";
    highlight.scale.set(strip ? SLOT_MARK.stripWidth / 2 : SLOT_MARK.postRadius, 1, strip ? SLOT_MARK.stripLength / 2 : SLOT_MARK.postRadius);
    highlight.rotation.y = slotYaw(slot);
    const at = survival && lastWorld ? simSlotPoint(lastWorld, highlighted) : null;
    highlight.position.set(at ? uToM(at.x) : slot.at.xMm / 1000, 0.045, at ? uToM(at.z) : slot.at.zMm / 1000);
  };

  const releaseMech = (rec: MechRec): void => {
    rec.flash = 0;
    rec.lit = false;
    if (!rec.group) return;
    rec.group.removeFromParent();
    if (rec.mech === "kiem-thung") releaseStakes(rec.group);
    else releasePost(rec.group);
    rec.group = null;
    rec.emission.clear();
  };

  const mealEnd = new THREE.Vector3();
  const peak = new THREE.Color(.9, .9, .9);
  const syncMechs = (world: World, dt: number, alpha: number): void => {
    const states = world.mechanisms?.slots;
    for (let index = 0; index < field.mechSlots.length; index += 1) {
      const slot = field.mechSlots[index]!;
      const state = states?.[index];
      const rec = mechs[index]!;
      const mech = state?.mech ?? null;
      const level = mech === null ? 0 : (state?.level ?? 0);
      // A rank change scales the same instance. Pending files attach
      // only to slots still occupied on this frame, never from a load callback.
      if (mech !== rec.mech) releaseMech(rec);
      rec.mech = mech;
      if (mech && !rec.group) {
        const model = mech === "kiem-thung" ? stakes?.build() : posts?.build(mech);
        if (!model) continue;
        model.name = "mech-" + index;
        model.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return;
          const material = object.material;
          if (material instanceof THREE.MeshStandardMaterial && (mech === "kiem-thung" || material.name === "glow")) {
            rec.emission.set(material.emissive, material.emissive.clone());
          }
        });
        rec.group = model;
        group.add(model);
      }
      if (rec.group) {
        rec.group.visible = !survival || index < SURVIVAL.escort.slots;
        const rank = Math.max(0, level - 1);
        const strip = mech === "kiem-thung";
        rec.group.rotation.y = strip ? slotYaw(slot) : 0;
        if (strip) rec.group.scale.set(1, 1 + 0.18 * rank, 1);
        else rec.group.scale.setScalar(1 + 0.08 * rank);
        rec.group.position.set(slot.at.xMm / 1000, 0, slot.at.zMm / 1000);
        if (survival && index < SURVIVAL.escort.slots) {
          const at = simSlotPoint(world, index);
          rec.group.position.set(uToM(at.x), 0, uToM(at.z));
        }
        const flight = world.telegraphs?.active.find(t => t.def === TAOTIE.devourTravel && t.taotieMechanism?.slot === state?.index);
        const boss = flight?.source && world.beasts.list[flight.source.slot];
        if (flight && boss?.alive && boss.serial === flight.source?.serial) {
          const t = Math.min(1, Math.max(0, (world.tick - 1 + alpha - flight.startTick) / Math.max(1, flight.strikeTick - flight.startTick)));
          const u = taotieMealProgress(t), shrink = (1 + Math.sin(t * Math.PI) * .5) * (1 - Math.max(0, (u - .7) / .3) * .88);
          const socket = renderer.layers.actors.getObjectByName("boss-taotie-approved-31-bones")?.getObjectByName("FX_MOUTH");
          if (socket) { socket.getWorldPosition(mealEnd); group.worldToLocal(mealEnd); }
          else mealEnd.set(uToM(boss.x), TAOTIE.heightMm / 1000 * .625, uToM(boss.z));
          rec.group.position.set(uToM(flight.from.x), .7, uToM(flight.from.z)).lerp(mealEnd, u);
          rec.group.position.y += taotieMealLift(t, reduced());
          rec.group.scale.multiplyScalar(shrink);
          if (!reduced()) rec.group.rotation.y += t * Math.PI * 2;
        }
        if (!strip || rec.flash > 0 || rec.lit) {
          rec.flash = Math.max(0, rec.flash - dt * 4);
          rec.lit = rec.flash > 0;
          const breath = strip || reduced() ? 0 : 0.025 * Math.sin(time * 2 * Math.PI / 3);
          for (const [colour, base] of rec.emission) {
            if (strip) colour.copy(base).addScalar(rec.flash * 0.6);
            else {
              const idle = 1 + 0.08 * rank + breath;
              colour.copy(base).multiplyScalar(idle).lerp(peak, rec.flash);
            }
          }
        }
      }
    }
  };

  return {
    group,
    get openArena() { return openArena; },
    get marksShown() {
      return marksShown;
    },
    highlightSlot(index: number): void {
      highlighted = index;
      placeHighlight();
    },
    slotPoint(index: number) {
      if (survival && lastWorld) {
        if (index < 0 || index >= SURVIVAL.escort.slots) return null;
        const at = simSlotPoint(lastWorld, index);
        return { x: uToM(at.x), z: uToM(at.z) };
      }
      const slot = field.mechSlots[index];
      return slot ? { x: slot.at.xMm / 1000, z: slot.at.zMm / 1000 } : null;
    },
    onEvents(events: readonly SimEvent[], _world: World): void {
      for (const event of events) {
        if (event.type === "mechanism" && event.stage === "trigger") {
          const rec = mechs[event.slot];
          if (rec) rec.flash = 1;
        }
      }
    },
    frame(world: World, info: FrameInfo): void {
      openArena = world.arena === "open";
      // Compatibility for callers supplying the base stage: resolve the match's
      // arena before any open-stage shaders are rendered.
      if (world.arena === "open" && groundArena !== "open") {
        group.remove(ground);
        disposeGroup(ground);
        ground = createGround({ ...stage, arena: "open" });
        groundArena = "open";
        group.add(ground);
        mountOpen();
      }
      time += info.dt;
      if (edge && !reduced()) edge.advance(info.dt);
      if (groundArena === "open") updateOpenGround(ground, time, reduced(), world.seed);
      lastWorld = world;
      survival = matchMode(world.header ?? {}) === "survival";
      heart.visible = heartStone.visible = rune.visible = barrier.visible = barrierFill.visible = !survival;
      gates.visible = sky.visible = skyGround.visible = !survival;
      for (const node of nodes) node.disc.visible = node.ring.visible = !survival;
      for (const pillar of pillars) pillar.column.visible = !survival;
      const show = !survival && marksVisible(world.phase);
      if (show !== marksShown) {
        marksShown = show;
        placeHighlight();
      }
      marks.visible = show;
      if (survival) {
        placeHighlight();
        syncMechs(world, info.dt, info.alpha);
        return;
      }
      const formation = world.formation;
      // Tâm nhãn on/off (indexed loops: nothing allocates per frame).
      const nodeStates = formation?.nodes;
      for (let k = 0; k < nodes.length; k += 1) {
        const node = nodes[k]!;
        let on = true;
        if (nodeStates) for (let n = 0; n < nodeStates.length; n += 1) if (nodeStates[n]!.id === node.id) on = nodeStates[n]!.on;
        if (on !== node.on) {
          node.on = on;
          (node.disc.material as THREE.MeshBasicMaterial).color.set(on ? STAGE_COLOURS.nodeOn : STAGE_COLOURS.nodeOff);
          (node.ring.material as THREE.MeshBasicMaterial).color.set(on ? STAGE_COLOURS.nodeOn : urgent);
        }
      }
      // Cracked Trận Trụ: darker and leaning a little.
      const pillarStates = formation?.pillars;
      for (let k = 0; k < pillars.length; k += 1) {
        const pillar = pillars[k]!;
        let cracked = false;
        if (pillarStates) for (let n = 0; n < pillarStates.length; n += 1) if (pillarStates[n]!.id === pillar.id) cracked = pillarStates[n]!.cracked;
        if (cracked !== pillar.cracked) {
          pillar.cracked = cracked;
          pillar.material.color.set(cracked ? STAGE_COLOURS.pillarCracked : STAGE_COLOURS.pillar);
          pillar.column.rotation.z = cracked ? (pillar.column.position.x < 0 ? 0.07 : -0.07) : 0;
        }
      }
      // Rune ring: Trận Lực under 30 % turns urgent and breathes (still with reduced motion).
      const low = heartColour(formation?.heart ?? 1, formation?.heartMax ?? 1, urgent) === urgent;
      if (low !== runeUrgent) {
        runeUrgent = low;
        runeMaterial.color.set(low ? urgent : STAGE_COLOURS.rune);
      }
      runeMaterial.opacity = low && !reduced() ? 0.65 + 0.3 * Math.sin(time * 5) : 0.9;
      syncMechs(world, info.dt, info.alpha);
    },
    dispose(): void {
      if (scene && openBackground && scene.background === openBackground) scene.background = previousBackground ?? null;
      if (scene && openFog && scene.fog === openFog) scene.fog = previousFog ?? null;
      group.removeFromParent();
      for (const rec of mechs) releaseMech(rec);
      stakes?.dispose();
      posts?.dispose();
      stopEdge?.();
      edge?.dispose();
      disposeGroup(group);
      gateMaterial.dispose();
      ramp.dispose();
    },
  };
}

// ── The whole grey-box view for integration (M0A_PLAN §6.9) ─────────────────

export interface GreyBoxOptions {
  readonly souls?: boolean;
  readonly stage?: StageDef;
  /** This machine's seat (player view, own effects, motes). */
  readonly seat?: number;
  /** Reduced motion now (skin.ts watchMotion): every part asks each frame. */
  readonly reduced?: () => boolean;
  /** The DOM overlay for the Linh Sa motes (#ic-overlay); without it there are no motes. */
  readonly overlay?: HTMLElement;
  /** Where motes fly (the HUD's Linh Sa chip, hud.ts linhSaAnchor). */
  readonly damageNumbers?: () => import("../app/storage").SettingsV1["damageNumbers"];
  readonly numberScale?: () => number;
  readonly numberWords?: () => import("./damage-numbers").WordLayout | null;
  readonly moteTarget?: () => { readonly x: number; readonly y: number } | null;
  /** Lane 1 factories (tests and previews pass stand-ins). */
  readonly fxDeps?: Partial<FxDeps>;
}

export interface GreyBoxView {
  /** `won`: an ice rain whose finishing blow has landed keeps its aftermath (fx.playOut). */
  clear(won?: boolean): void;
  readonly stage: StageView;
  readonly actors: ActorsView;
  readonly player: PlayerView;
  readonly telegraphs: TelegraphView;
  readonly fx: FxView;
  readonly pickups: PickupsView | null;
  readonly spawnPortals: SpawnPortalsView;
  /** Every part in the order the app calls them (onEvents for all, then frame for all). */
  readonly presenters: readonly Presenter[];
  /** World seconds of a frame (the feedback profile's hit stop): the loop's world clock (FrameInfo.worldDt). */
  worldDt(dt: number, nowMs: number): number;
  dispose(): void;
}

/**
 * The grey-box scene on one renderer: stage and ground, beasts, this
 * machine's player and the wards, telegraphs, effects, Linh Sa motes. Effects
 * and telegraphs find a beast where the actors view draws it (flyers
 * included). The HUD and other DOM parts are separate presenters (src/ui).
 */
export function createGreyBoxView(renderer: Renderer3D, options: GreyBoxOptions = {}): GreyBoxView {
  const reduced = options.reduced ?? (() => false);
  const seat = options.seat ?? 0;
  const subjects: EdgeSubjects = { words: options.numberWords };
  const stage = createStageView(renderer, options.stage ?? THANH_THACH_AI, { reduced, subjects });
  const actors = createActors(renderer, { reduced, stage: options.stage, openArena: () => stage.openArena });
  const locate = actors.locate.bind(actors);
  const player = createPlayerView(renderer, { seat, reduced, souls: options.souls });
  subjects.hero = player.position;
  subjects.locate = locate;
  const telegraphs = createTelegraphView(renderer, { locate, reduced });
  const fx = createFx(renderer, { locate, reduced, seat, numberWords: options.numberWords, numberScale: options.numberScale, ...(options.damageNumbers ? { damageNumbers: options.damageNumbers } : {}), ...(options.fxDeps ? { deps: options.fxDeps } : {}) });
  const spawnPortals = createSpawnPortals(renderer.layers.fx);
  const pickups = options.overlay ? createPickups(renderer, options.overlay, { seat, reduced, ...(options.moteTarget ? { target: options.moteTarget } : {}) }) : null;
  const presenters: Presenter[] = [stage, actors, player, telegraphs, fx, spawnPortals];
  if (pickups !== null) presenters.push(pickups);
  if (options.overlay) presenters.push(createOffscreenFoeArrows(options.overlay, renderer.canvas, fx.playProject, seat,
    (x, z) => edgePanFor(renderer.camera)?.panTo(x, z),
    () => fx.skillCamera?.showing ? fx.skillCamera.bottom : undefined));
  const cleared = new Set<Presenter>();
  return {
    clear(won = false): void {
      if (cleared.has(fx)) return;
      actors.clear(); player.clear();
      fx.clear(won); telegraphs.clear();
      for (const p of presenters) if (p !== stage && p !== actors && p !== player && p !== fx && p !== telegraphs && !cleared.has(p)) {
        p.dispose(); cleared.add(p);
      }
    },
    stage,
    actors,
    player,
    telegraphs,
    fx,
    pickups,
    spawnPortals,
    presenters,
    worldDt: (dt, nowMs) => fx.worldDt(dt, nowMs),
    dispose(): void {
      for (let k = presenters.length - 1; k >= 0; k -= 1) {
        const p = presenters[k]!;
        if (!cleared.has(p)) { p.dispose(); cleared.add(p); }
      }
    },
  };
}
