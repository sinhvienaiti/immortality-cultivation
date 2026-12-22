/**
 * Ô 1 Ngự Kiếm Quyết's layers in the game view (owner 23/11/2026: "phải có hiệu ứng xung quanh"), ported from the lab's
 * SwordSkillFx slot-1 recipe (games/.wt-ic-lab-all/src/view/skills/sword-skills.ts @ 23/11, adapted: no caster rig, no
 * target field; positions come from the sim's skill-fx and hit events). Code only places, times and tints the CC0 Kenney
 * particle sheets copied to /assets/immortality-cultivation/fx/k1/ (art-src/lab/tex, KENNEY-LICENSE.txt); no drawn shape.
 *
 * Phases: spawn (flash, glint star, sparks), flight (blade-only silver-blue sheath, short separate wakes, tip glints,
 * glitter motes), impact (one cold cut beyond the beast's centre, three faint glints and a ground ring, at most
 * IMPACTS_PER_FRAME shared by sim and hit-through; overflow gets a small glint), aftermath (glitter
 * settling along the 20 m line, gone in ~0.6 s). Every pool is fixed-size; nothing is allocated per frame.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { HERO_ASSETS } from "../content/hero-assets";
import { BladeSet, loadSwordModels } from "./skills/blades";
import { RibbonPool, smooth01, SpritePool } from "./skills/fxkit";
import { FaceRoll, patchSwordMaterial } from "./skills/sword-material";
import type { SwordPoseVisitor } from "./swords";
import { METAL_TRAIL } from "./skills/element-metal";

const BASE = "/assets/immortality-cultivation/fx/k1/";
/** Flat swords tracked for their flight layers (the SwordPool's cap, LINE_SWORD.maxLive). */
const SWORDS = 30;
/** Full impacts per frame; stacked additive flashes blew out to white at 6 (game round 5). */
const IMPACTS_PER_FRAME = 4;
/** Half a lane: five lanes over the 2.5 m row. */
const LANE_HALF_M = 0.25;
/** Sheath tint: pale silver-blue, ≤ 0.9 a channel (support layers stay pale; the blade is the accent). */
const SHEATH: readonly [number, number, number] = [0.55, 0.68, 0.9];
const CORE: readonly [number, number, number] = [0.9, 0.9, 0.9];
const CUT: readonly [number, number, number] = [0.32, 0.64, 0.9];
/** Contact lies beyond the beast's centre along the flight, never back toward the caster. */
const CONTACT_M = 0.65;
/** Same-frame sim contacts wait until old particles have aged, so a newly emitted cut gets its first frame. */
const CONTACTS = 256 * 5;

/** The lab's ô 1 blade (sword-skills.ts FLIGHT_SCALE 1.55 × K1_SCALE 1.5 on a 1.1 m blade), × 1.3 for the game's farther camera: guard to tip, m. */
const BLADE_M = 1.1 * 1.55 * 1.5 * 1.3;
/** Lab k1 rim (element-metal CLEAR_WIND_TONE k1 #1f9ee8, ≤ 0.9 a channel). */
const RIM: readonly [number, number, number] = [0.12, 0.62, 0.9];
/** The blade's flash on a beast it passes (sword-material flash, lab bladeTint 2.6 → 0.5), seconds. */
const FLASH_S = 0.12;

/** Optional view inputs: the camera (blades turn their flat to it) and the WebGL renderer (the blades' own small env). */
export interface LineVolleyView {
  readonly camera?: THREE.Camera;
  readonly gl?: THREE.WebGLRenderer;
  readonly onSword?: SwordPoseVisitor;
}

export interface LineVolleyFx {
  debugPoolCounts(): { live: number; capacity: number; kind: "pool" };
  /** The sim's exact damage footprint, drawn from the existing painted ring. */
  area(x: number, z: number, radius: number): void;
  /** One sword's flight from (x, z) to (toX, toZ) (its lane, 20 m), `flightS` to the range, `overrun` × the line in all. */
  launch(x: number, z: number, toX: number, toZ: number, flightS: number, overrun: number): void;
  /** The caster's release (lab castK1 + launch hook, softened): a gather flash at chest height, a ground ring pulse,
   * five sword-light glints beside him, a small spark burst toward (dx, dz). Channels ≤ 0.9; a thin core only. */
  release(x: number, z: number, dx: number, dz: number): void;
  /** A beast killed by ô 1: pale motes rising instead of ink smoke. */
  kill(x: number, y: number, z: number): void;
  /** A beast hit at (x, y, z) by the last band of `seat`'s line (its direction). */
  impact(x: number, y: number, z: number, dx: number, dz: number): void;
  /** This frame's drawn beasts (x, y mid-body, z; `count` used), for the hit-through flashes as each blade passes one. */
  setBeasts(xs: Float32Array, ys: Float32Array, zs: Float32Array, count: number): void;
  update(dt: number): void;
  clear(): void;
  dispose(): void;
}

export function createLineVolleyFx(layer: THREE.Object3D, load: (url: string) => THREE.Texture = defaultLoad, view: LineVolleyView = {}): LineVolleyFx {
  const glowTex = load(BASE + "circle_05.png");
  const starTex = load(BASE + "star_07.png");
  const traceTex = load(BASE + "trace_06.png");
  const ringTex = load(BASE + "circle_02.png");
  const glow = new SpritePool(256, glowTex, "add", "camera", 12);
  const star = new SpritePool(96, starTex, "add", "camera", 13);
  const trace = new SpritePool(128, traceTex, "add", "camera", 13);
  const ring = new SpritePool(32, ringTex, "add", "ground", 11);
  // Only the replacement contact ring opts in; the approved release keeps its original program.
  const hitRing = new SpritePool(32, ringTex, "add", "ground", 11, { twoSided: true });
  const sheath = new SpritePool(SWORDS, glowTex, "add", "camera", 12, { pull: 0 });
  const pools = [glow, star, trace, ring, sheath, hitRing];
  glow.mesh.name = "slot1-glow";
  star.mesh.name = "slot1-star";
  trace.mesh.name = "slot1-cut";
  ring.mesh.name = "slot1-release-ring";
  hitRing.mesh.name = "slot1-ring";
  sheath.mesh.name = "slot1-sheath";
  for (const p of pools) layer.add(p.mesh);
  // The real sword (the hero's approved GLB, its own PBR maps and the sword-material edge line), as in the lab's k1:
  // one instanced mesh, one draw call. The game has no scene environment (renderer.ts environment 0), so a metal
  // blade read dark grey there; the blades get their own small room env (material only, the scene's light untouched).
  const blades = new BladeSet(SWORDS, 1.1, SWORDS, { hero: false, mid: false });
  blades.mesh.renderOrder = 12;
  layer.add(blades.mesh);
  let env: THREE.WebGLRenderTarget | null = null;
  let ownMaterial: THREE.MeshStandardMaterial | null = null;
  let ownGeometry: THREE.BufferGeometry | null = null;
  let bladeFrom = blades.models().hero.look.bladeFrom;
  let ready = typeof document === "undefined";
  let disposed = false;
  if (typeof document !== "undefined") {
    void loadSwordModels({ model: HERO_ASSETS.sword }).then(({ full }) => {
      if (disposed || !full.real) return;
      // The loader caches full: never darken or attach an env to a material another skill may share.
      const material = full.material.clone();
      const look = { ...full.look, hiltEmission: 0.18 };
      patchSwordMaterial(material, look);
      material.emissiveMap = material.map;
      material.emissive.setRGB(0.45, 0.7, 0.9); material.emissiveIntensity = 0.9;
      ownMaterial = material;
      ownGeometry = full.geometry.clone();
      // Preserve the approved mesh and maps; its face and thickness need more pixels at the 55° play camera.
      ownGeometry.scale(1.4, 1, 1.2);
      if (view.gl !== undefined) {
        const pmrem = new THREE.PMREMGenerator(view.gl);
        const room = new RoomEnvironment();
        env = pmrem.fromScene(room, 0.04);
        room.dispose();
        pmrem.dispose();
        material.envMap = env.texture;
        material.envMapIntensity = 0.5;
      }
      const model = { ...full, material, geometry: ownGeometry, look };
      blades.setModel(model);
      bladeFrom = look.bladeFrom;
      ready = true;
    });
  }
  const faces = new FaceRoll();
  const cam = new THREE.Vector3(0, 30, 20);
  // The lab's textured wake, narrowed and kept below the blade's accent at play-camera size.
  // Two 1/60 s tail intervals: 2.67 m at the game's 80 m/s, formerly 6.67 m (seven points).
  const wake = new RibbonPool(SWORDS, 4, traceTex, 12);
  wake.mesh.name = "slot1-wake";
  layer.add(wake.mesh);
  const flash = new Float32Array(SWORDS);
  // Prewarm: one invisible one-frame sprite per pool so the programs compile at load, not on the first cast.
  for (const p of pools) { const w = p.spec.reset(); w.life = 0; w.a = 0; w.y = -50; p.emit(); }
  sheath.update(0);

  // Flight records: start, unit direction, length to the range, time, flight time, overrun; t < 0 free.
  const sx = new Float32Array(SWORDS), sz = new Float32Array(SWORDS), ux = new Float32Array(SWORDS), uz = new Float32Array(SWORDS);
  const len = new Float32Array(SWORDS), t = new Float32Array(SWORDS).fill(-1), dur = new Float32Array(SWORDS), over = new Float32Array(SWORDS);
  const shed = new Float32Array(SWORDS);
  const settled = new Uint8Array(SWORDS);
  const lastAlong = new Float32Array(SWORDS);
  let bx: Float32Array = new Float32Array(0), by: Float32Array = bx, bz: Float32Array = bx;
  let bn = 0;
  const generation = new Uint32Array(SWORDS);
  let cursor = 0;
  let impacts = 0;
  const queuedContacts = new Float32Array(CONTACTS * 5);
  let queuedCount = 0;
  let seed = 1;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tipClip = new THREE.Vector3(), hiltClip = new THREE.Vector3();
  const offscreen = (x: number, z: number, dx: number, dz: number): boolean => {
    if (view.camera === undefined) return true;
    tipClip.set(x + dx * BLADE_M, 1.2, z + dz * BLADE_M).project(view.camera);
    hiltClip.set(x - dx * BLADE_M, 1.2, z - dz * BLADE_M).project(view.camera);
    return (tipClip.x < -1.1 && hiltClip.x < -1.1) || (tipClip.x > 1.1 && hiltClip.x > 1.1)
      || (tipClip.y < -1.1 && hiltClip.y < -1.1) || (tipClip.y > 1.1 && hiltClip.y > 1.1)
      || (tipClip.z > 1 && hiltClip.z > 1) || (tipClip.z < -1 && hiltClip.z < -1);
  };

  const sprite = (pool: SpritePool, x: number, y: number, z: number, life: number, s0: number, s1: number, c: readonly number[], a: number): THREE.Vector3 | void => {
    const s = pool.spec.reset();
    s.x = x; s.y = y; s.z = z; s.life = life; s.size0 = s0; s.size1 = s1;
    s.r = c[0]!; s.g = c[1]!; s.b = c[2]!; s.a = a;
    s.rot = rnd() * 6.28;
    pool.emit();
  };
  const sparks = (x: number, y: number, z: number, dx: number, dz: number, n: number, speed: number): void => {
    for (let k = 0; k < n; k += 1) {
      const s = glow.spec.reset();
      const spread = (rnd() - 0.5) * 1.2;
      s.x = x; s.y = y; s.z = z;
      s.vx = (dx + -dz * spread) * speed * (0.6 + rnd() * 0.6);
      s.vz = (dz + dx * spread) * speed * (0.6 + rnd() * 0.6);
      s.vy = 1 + rnd() * 2;
      s.gravity = -6; s.drag = 3; s.stretch = 0.035;
      s.life = 0.22 + rnd() * 0.12; s.size0 = 0.1; s.size1 = 0.03;
      s.r = CORE[0]; s.g = CORE[1]; s.b = 0.85; s.a = 0.9;
      glow.emit();
    }
  };

  // Sim contacts and visual hit-throughs share ONE frame budget, including overflow's small glints.
  const contact = (x: number, y: number, z: number, dx: number, dz: number): void => {
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    x += dx * CONTACT_M; z += dz * CONTACT_M;
    if (impacts >= IMPACTS_PER_FRAME) {
      sprite(star, x, y, z, 0.18, 0.28, 0.06, CUT, 0.32);
      return;
    }
    impacts += 1;
    const s = trace.spec.reset();
    s.x = x; s.y = y; s.z = z;
    // Nonzero velocity orients the painted trace in view space; nearly no translation or stretching.
    s.vx = dx * 0.01; s.vz = dz * 0.01; s.stretch = 0.001;
    s.life = 0.24; s.size0 = 2.4; s.size1 = 1.6; s.aspect = 0.12;
    s.r = CUT[0]; s.g = CUT[1]; s.b = CUT[2]; s.a = 0.72;
    trace.emit();
    // Replace the white orb with one cold cut, a faint ring and three separated, smaller glints.
    sprite(hitRing, x, 0.06, z, 0.38, 0.5, 1.8, SHEATH, 0.18);
    for (let k = 0; k < 3; k += 1) {
      const a = (k - 1) * 0.45;
      sprite(star, x + dx * a - dz * 0.16, y + 0.1 + k * 0.08, z + dz * a + dx * 0.16, 0.2 + k * 0.03, 0.32, 0.06, CUT, 0.4);
    }
  };

  return {
    debugPoolCounts() {
      let live = pools.reduce((n, p) => n + p.count, 0);
      for (let i = 0; i < SWORDS; i++) { if (t[i]! >= 0) live++; if (wake.isOn(i)) live++; }
      return { live, capacity: SWORDS * 2 + pools.reduce((n, p) => n + p.capacity, 0), kind: "pool" as const };
    },
    area(x, z, radius) {
      sprite(hitRing, x, 0.065, z, 0.4, radius * 2, radius * 2, SHEATH, 0.55);
    },
    launch(x, z, toX, toZ, flightS, overrun) {
      const i = cursor;
      cursor = (cursor + 1) % SWORDS;
      const dx = toX - x, dz = toZ - z, l = Math.hypot(dx, dz) || 1;
      sx[i] = x; sz[i] = z; ux[i] = dx / l; uz[i] = dz / l; len[i] = l; t[i] = 0; generation[i] = generation[i]! + 1; lastAlong[i] = 0; dur[i] = flightS; over[i] = overrun; shed[i] = 0; settled[i] = 0;
      flash[i] = 0;
      const tr = METAL_TRAIL;
      wake.kill(i);
      wake.start(i, x, 1.2, z, tr.widthM * 0.35, CUT[0], CUT[1], CUT[2], 0.28, Math.min(0.1, flightS * 0.5));
      wake.setRim(i, RIM[0] * 0.3, RIM[1] * 0.3, RIM[2] * 0.3);
      // Spawn: a soft flash, a glint star at the tip, a few sparks forward.
      sprite(glow, x, 1.2, z, 0.16, 1.4, 0.4, SHEATH, 0.8);
      sprite(star, x + ux[i]! * 0.6, 1.25, z + uz[i]! * 0.6, 0.16, 0.8, 0.2, CORE, 0.9);
      sparks(x, 1.2, z, ux[i]!, uz[i]!, 3, 5);
    },
    release(x, z, dx, dz) {
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      sprite(glow, x, 1.3, z, 0.35, 2.6, 1.0, SHEATH, 0.6);
      sprite(glow, x, 1.3, z, 0.08, 0.35, 0.15, CORE, 0.85);
      // Rings at chest height over the hero's dais (at 0.05 m the dais hid them: judges 23/11 "release hardly reads").
      sprite(ring, x, 1.15, z, 0.6, 0.8, 5.2, SHEATH, 0.85);
      sprite(ring, x, 1.15, z, 0.35, 0.4, 2.8, CORE, 0.6);
      sprite(glow, x + dx * 0.8, 1.3, z + dz * 0.8, 0.32, 3.6, 1.2, SHEATH, 0.7);
      for (let k = 0; k < 5; k += 1) {
        const off = (k - 2) * 0.5;
        sprite(star, x - dz * off + dx * 0.4, 1.3 + Math.abs(k - 2) * 0.08, z + dx * off + dz * 0.4, 0.4, 1.2, 0.3, CORE, 0.85);
      }
      sparks(x + dx * 0.4, 1.3, z + dz * 0.4, dx, dz, 5, 4);
      // The launch itself (judges 23/11: "release is weak"): a short forward thrust of light across the row and a
      // bright glint at the row's front, one frame of accent; channels ≤ 0.9 outside the thin core.
      const th = trace.spec.reset();
      th.x = x + dx * 1.6; th.y = 1.25; th.z = z + dz * 1.6; th.vx = dx * 0.5; th.vz = dz * 0.5; th.drag = 20; th.stretch = 3;
      th.life = 0.26; th.size0 = 3.2; th.size1 = 2.2; th.aspect = 0.5;
      th.r = SHEATH[0]; th.g = SHEATH[1]; th.b = SHEATH[2]; th.a = 0.75;
      trace.emit();
      sprite(star, x + dx * 1.2, 1.3, z + dz * 1.2, 0.3, 2.4, 0.4, CORE, 0.95);
      sprite(ring, x + dx * 0.8, 0.05, z + dz * 0.8, 0.35, 0.6, 3.2, CORE, 0.55);
    },
    kill(x, y, z) {
      for (let k = 0; k < 6; k += 1) {
        const m = glow.spec.reset();
        m.x = x + (rnd() - 0.5) * 0.4; m.y = y; m.z = z + (rnd() - 0.5) * 0.4;
        m.vx = (rnd() - 0.5) * 0.8; m.vy = 1 + rnd() * 1.4; m.vz = (rnd() - 0.5) * 0.8; m.drag = 1.4;
        m.life = 0.6 + rnd() * 0.3; m.size0 = 0.16; m.size1 = 0.05;
        m.r = SHEATH[0]; m.g = SHEATH[1]; m.b = SHEATH[2]; m.a = 0.75;
        glow.emit();
      }
    },
    impact(x, y, z, dx, dz) {
      if (queuedCount >= CONTACTS) return;
      const o = queuedCount * 5;
      queuedContacts[o] = x; queuedContacts[o + 1] = y; queuedContacts[o + 2] = z;
      queuedContacts[o + 3] = dx; queuedContacts[o + 4] = dz;
      queuedCount += 1;
    },
    setBeasts(xs, ys, zs, count) {
      bx = xs; by = ys; bz = zs; bn = count;
    },
    update(dt) {
      if (view.camera !== undefined) view.camera.getWorldPosition(cam);
      for (const p of pools) p.update(dt);
      // Persistent blade cards are replaced before emission, so they cannot alternate or accumulate.
      sheath.dropOneFrame();
      for (let j = 0; j < queuedCount; j += 1) {
        const o = j * 5;
        contact(queuedContacts[o]!, queuedContacts[o + 1]!, queuedContacts[o + 2]!, queuedContacts[o + 3]!, queuedContacts[o + 4]!);
      }
      queuedCount = 0;
      for (let i = 0; i < SWORDS; i += 1) {
        if (t[i]! < 0) continue;
        t[i] = t[i]! + dt;
        const u = t[i]! / dur[i]!;
        const along = len[i]! * u;
        const x = sx[i]! + ux[i]! * along, z = sz[i]! + uz[i]! * along;
        if (u >= over[i]! && offscreen(x, z, ux[i]!, uz[i]!)) { t[i] = -1; blades.hide(i); wake.stop(i, 0.18); continue; }
        // Hit-through: a blade passing a beast in its own lane flashes on it and flies on (owner 23/11: never stops).
        const through = Math.min(along, len[i]!);
        if (through > lastAlong[i]!) {
          for (let b = 0; b < bn; b += 1) {
            const vx = bx[b]! - sx[i]!, vz = bz[b]! - sz[i]!;
            const a = vx * ux[i]! + vz * uz[i]!;
            const lat = vx * uz[i]! - vz * ux[i]!;
            // Half-open lane bounds assign a seam beast to exactly one blade.
            if (a <= lastAlong[i]! || a > through || lat < -LANE_HALF_M || lat >= LANE_HALF_M) continue;
            flash[i] = FLASH_S;
            contact(bx[b]!, by[b]!, bz[b]!, ux[i]!, uz[i]!);
          }
          lastAlong[i] = through;
        }
        // The blade itself: the real sword, guard behind, tip forward, its flat turned to the camera (lab faceRoll).
        const gx = x - ux[i]! * BLADE_M * 0.5, gz = z - uz[i]! * BLADE_M * 0.5;
        if (ready) blades.set(i, gx, 1.2, gz, ux[i]!, 0, uz[i]!, BLADE_M / 1.1, faces.of(cam, gx, 1.2, gz, ux[i]!, 0, uz[i]!));
        flash[i] = Math.max(0, flash[i]! - dt);
        if (ready) view.onSword?.(i, generation[i]!, 1, gx, 1.2, gz, ux[i]!, 0, uz[i]!, BLADE_M, t[i]!, 1);
        blades.look(i, 0.45, smooth01(flash[i]! / FLASH_S) * 0.6, RIM[0], RIM[1], RIM[2]);
        // Start the wake at the blade root rather than wrapping the pommel in light.
        wake.push(i, gx + ux[i]! * BLADE_M * bladeFrom, 1.2, gz + uz[i]! * BLADE_M * bladeFrom);
        // circle_05 stays wholly on the blade, aligned with its projected axis. No random rotation per frame.
        const start = Math.min(0.9, bladeFrom + 0.08), end = 0.96;
        const mid = (start + end) * 0.5 * BLADE_M;
        const e = (view.camera ?? DUMMY_CAMERA).matrixWorldInverse.elements;
        const projected = Math.hypot(e[0]! * ux[i]! + e[8]! * uz[i]!, e[1]! * ux[i]! + e[9]! * uz[i]!);
        const size = Math.max(0.01, (end - start) * BLADE_M * projected);
        const sh = sheath.spec.reset();
        sh.x = gx + ux[i]! * mid; sh.y = 1.2; sh.z = gz + uz[i]! * mid;
        sh.life = 0; sh.size0 = sh.size1 = size; sh.aspect = 0.22 / size;
        sh.vx = ux[i]!; sh.vz = uz[i]!; sh.stretch = 0.001;
        sh.r = SHEATH[0]; sh.g = SHEATH[1]; sh.b = SHEATH[2]; sh.a = 0.12 * smooth01(t[i]! / 0.06);
        sheath.emit();
        // Glitter shed along the path (rate per second) and an occasional tip glint.
        shed[i] = shed[i]! + dt * 24;
        while (shed[i]! >= 1) {
          shed[i] = shed[i]! - 1;
          const m = glow.spec.reset();
          m.x = x - ux[i]! * rnd() * 0.8; m.y = 1.1 + rnd() * 0.3; m.z = z - uz[i]! * rnd() * 0.8;
          m.vx = (rnd() - 0.5) * 0.6; m.vy = rnd() * 0.5; m.vz = (rnd() - 0.5) * 0.6; m.drag = 2;
          m.life = 0.3 + rnd() * 0.2; m.size0 = 0.1; m.size1 = 0.04;
          m.r = CORE[0]; m.g = CORE[1]; m.b = 0.9; m.a = 0.6;
          glow.emit();
          if (rnd() < 0.18) sprite(star, x + ux[i]! * 0.9, 1.25, z + uz[i]! * 0.9, 0.1, 0.55, 0.1, CORE, 0.85);
        }
        // Aftermath: glitter settling along the 20 m line once the blade passes the range.
        if (settled[i] === 0 && u >= 1) {
          settled[i] = 1;
          for (let k = 0; k < 4; k += 1) {
            const g = glow.spec.reset();
            const a = len[i]! * (0.2 + 0.2 * k);
            g.x = sx[i]! + ux[i]! * a; g.y = 1.0; g.z = sz[i]! + uz[i]! * a;
            g.vy = -0.8; g.drag = 1; g.life = 0.6; g.size0 = 0.14; g.size1 = 0.05;
            g.r = SHEATH[0]; g.g = SHEATH[1]; g.b = SHEATH[2]; g.a = 0.7;
            glow.emit();
          }
        }
      }
      // Publish new sprites at age zero; even a long frame must show the new contact once.
      for (const p of pools) p.update(0);
      blades.sync();
      wake.update(dt, view.camera ?? DUMMY_CAMERA);
      // Events arrive before update; reset only AFTER both contact sources have spent this frame's budget.
      impacts = 0;
    },
    clear() {
      t.fill(-1); flash.fill(0); queuedCount = impacts = cursor = 0;
      for (const p of pools) p.clear();
      blades.hideAll(); blades.sync();
      for (let i = 0; i < SWORDS; i++) wake.kill(i);
      wake.update(0, view.camera ?? DUMMY_CAMERA);
    },
    dispose() {
      this.clear();
      disposed = true;
      blades.mesh.removeFromParent();
      wake.mesh.removeFromParent();
      env?.dispose();
      ownMaterial?.dispose();
      ownGeometry?.dispose();
      blades.mesh.geometry.dispose();
      wake.mesh.geometry.dispose();
      (wake.mesh.material as THREE.Material).dispose();
      for (const p of pools) { p.mesh.removeFromParent(); p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); }
      for (const tex of [glowTex, starTex, traceTex, ringTex]) tex.dispose();
    },
  };
}

const DUMMY_CAMERA = new THREE.PerspectiveCamera();

function defaultLoad(url: string): THREE.Texture {
  if (typeof document === "undefined") return new THREE.Texture();
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
