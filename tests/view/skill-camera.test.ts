import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { Projector } from "../../src/app/contracts";
import type { World } from "../../src/content/types";
import { mmToU } from "../../src/sim/fixed";
import { CameraPunch } from "../../src/view/camera-punch";
import { CameraZoom } from "../../src/view/camera-zoom";
import { panHome, stepEdgePan } from "../../src/view/edge-pan";
import { createFx, type FxDeps } from "../../src/view/fx";
import { createFoeBadges } from "../../src/view/foe-badges";
import { createHealthBars } from "../../src/view/health-bars";
import { offscreenFoeDirections } from "../../src/view/offscreen-foe-arrows";
import { fitCamera, placeCamera, placeOpenArenaCamera, projectPoint, type Renderer3D } from "../../src/view/renderer";
import { bossLens, SkillCamera, type ShotControl, type SkillCameraKey } from "../../src/view/skill-camera";

// This cast exists only here. Each path holds its side of the action through contact.
const low = [
  { tick: 96, eye: [1, 2, 9], look: [0, 6, -8], fov: 46 },
  { tick: 147, eye: [2, 1.4, 8], look: [0, 9, -10], fov: 54 },
  { tick: 214, eye: [3, 1.6, 7], look: [1, 4, -12], fov: 50 },
  { tick: 258, eye: [3, 1.6, 7], look: [1, 4, -12], fov: 50 },
] as const;
const arc = [
  { tick: 96, eye: [0, 6, 12], look: [0, 3, 0], fov: 42 },
  { tick: 161, eye: [12, 4, 0], look: [0, 3, 0], fov: 48 },
  { tick: 230, eye: [0, 3, -12], look: [0, 3, 0], fov: 52 },
  { tick: 300, eye: [0, 3, -12], look: [0, 3, 0], fov: 52 },
] as const;
const options = { seat: 1, castTick: 0, returnSeconds: 2.1, fog: { near: 24, far: 90 } };
const homeFrames = options.returnSeconds * 60;
function cast(host: ShotControl, path: readonly SkillCameraKey[]) { return host.begin(path, options); }
const eye = () => new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
const mist = () => new THREE.Fog(0x334455, 60, 200);
const point = () => ({ x: 0, y: 0, visible: false });
const base = (c: THREE.PerspectiveCamera) => placeCamera(c, 42, 52.8, 0, -7.55);
const snapshot = (c: THREE.PerspectiveCamera, f: THREE.Fog) => [
  ...c.matrix.elements, ...c.matrixWorld.elements, ...c.matrixWorldInverse.elements,
  ...c.projectionMatrix.elements, ...c.projectionMatrixInverse.elements, c.fov, f.near, f.far,
];
function fixture() {
  const camera = eye(), scene = new THREE.Scene(), fog = mist(), scratch = new THREE.Vector3();
  scene.fog = fog;
  const project: Projector = (x, y, z, out) => projectPoint(camera, 1920, 1080, x, y, z, out, scratch);
  const renderer = { camera, scene, project, quality: "low", stage: { scene, size: { width: 1920, height: 1080 } },
    layers: { actors: new THREE.Group(), fx: new THREE.Group(), ground: new THREE.Group() } } as unknown as Renderer3D;
  const part = () => ({ live: 0, clear() {}, dispose() {}, update() {} });
  let reduced = false;
  const fx = createFx(renderer, { seat: 1, reduced: () => reduced,
    deps: { hitFx: part, swords: part, inkSmoke: part, damageNumbers: () => ({ ...part(), show() {} }) } as unknown as FxDeps });
  const world = { tick: 1, phase: "wave", arena: "open", beasts: { list: [] }, boss: { beast: null }, waves: { bossStarted: false } } as unknown as World;
  const frame = { hero: { x: 0, z: 0 }, width: 1920, height: 1080, bottom: 855, dt: 1 / 60, stopped: false };
  const draw = (t: number) => {
    world.tick = Math.floor(t) + 1;
    fx.frameCamera(camera, world, t - Math.floor(t), frame);
  };
  return { camera, fx, shot: fx.skillCamera, frame, world, draw, project, scene, fog, reduce() { reduced = true; } };
}

describe.each([{ name: "low", path: low }, { name: "reverse", path: arc }])("$name shot", ({ path }) => {
  const end = path[path.length - 1]!.tick;
  function run(times: number[]) {
    const c = eye(), fog = mist(), shot = new SkillCamera(c, 1, () => false);
    cast(shot, path);
    let last = 0;
    return times.map(t => {
      shot.restore(); base(c);
      shot.frame(t, (t - last) / 60, false, 2, -3, fog);
      last = t;
      return { p: c.position.clone(), q: c.quaternion.clone(), fov: c.fov, dir: c.getWorldDirection(new THREE.Vector3()) };
    });
  }
  it("hits every authored eye, sight line and lens relative to the hero", () => {
    run(path.map(k => k.tick)).forEach(({ p, dir, fov }, i) => {
      const k = path[i]!, origin = new THREE.Vector3(2, 0, -3);
      expect(p.distanceTo(new THREE.Vector3(...k.eye).add(origin))).toBeLessThan(1e-8);
      expect(dir.distanceTo(new THREE.Vector3(...k.look).add(origin).sub(p).normalize())).toBeLessThan(1e-8);
      expect(fov).toBeCloseTo(k.fov, 8);
    });
  });
  it("matches one-sided velocities at entry, all knots and the end of the real-time return", () => {
    const h = .0001;
    for (const t of [0, ...path.map(k => k.tick), end + homeFrames]) {
      // The endpoint may also be a setup sample. Include it exactly once.
      const times = [t - h, t, t + h];
      if (t > end) times.unshift(end);
      const poses = run(times).slice(-3);
      const left = poses[0]!, mid = poses[1]!, right = poses[2]!;
      for (const key of ["p", "dir"] as const) {
        const incoming = mid[key].clone().sub(left[key]).divideScalar(h);
        const outgoing = right[key].clone().sub(mid[key]).divideScalar(h);
        expect(incoming.distanceTo(outgoing)).toBeLessThan(1e-4);
      }
      expect(Math.abs(left.fov + right.fov - 2 * mid.fov) / h).toBeLessThan(1e-4);
    }
  });
  it("stays smooth at every possible interruption tick on both fields", () => {
    let metres = 0, degrees = 0;
    const c = eye(), shot = new SkillCamera(c, 1, () => false);
    const a = new THREE.Vector3(), mid = new THREE.Vector3();
    const q = new THREE.Quaternion(), half = new THREE.Quaternion();
    const pan = { x: 0, z: 0 };
    for (const open of [false, true]) for (let cut = 1; cut <= end; cut++) {
      cast(shot, path);
      // Two half steps before the cut establish the incoming velocity. Freeze sim time on the cut.
      let f = 0, g = 0;
      for (let i = -2; i <= homeFrames * 2; i++) {
        shot.restore();
        if (open) placeOpenArenaCamera(c, pan); else base(c);
        shot.frame(cut + Math.min(0, i / 2), 1 / 120, i > 0, 0, open ? -18 : 0, null);
        if (i % 2 === 0) {
          if (i >= 0) {
            metres = Math.max(metres, mid.lerp(a, -1).distanceTo(c.position));
            degrees = Math.max(degrees, THREE.MathUtils.radToDeg(q.slerp(half, 2).angleTo(c.quaternion)),
              Math.abs(g * 2 - f - c.fov));
          }
          a.copy(c.position); q.copy(c.quaternion); f = c.fov;
        } else {
          mid.copy(c.position); half.copy(c.quaternion); g = c.fov;
        }
      }
      expect(shot.busy).toBe(false);
    }
    expect(metres).toBeLessThanOrEqual(.02);
    expect(degrees).toBeLessThanOrEqual(.5);
    shot.dispose();
  });
  it("has no frame jumps beyond the local trajectory, including the half turn and return", () => {
    const poses = run(Array.from({ length: (end + homeFrames) * 2 + 1 }, (_, i) => i / 2));
    let metres = 0, degrees = 0;
    for (let i = 2; i < poses.length; i += 2) {
      const a = poses[i - 2]!, mid = poses[i - 1]!, b = poses[i]!;
      // Compare actual travel/rotation with twice the first half-frame's motion.
      metres = Math.max(metres, mid.p.clone().lerp(a.p, -1).distanceTo(b.p));
      degrees = Math.max(degrees, THREE.MathUtils.radToDeg(a.q.clone().slerp(mid.q, 2).angleTo(b.q)),
        Math.abs(2 * mid.fov - a.fov - b.fov));
      expect(Math.abs(b.dir.y)).toBeLessThan(.999);
      expect(b.p.y).toBeGreaterThan(0);
    }
    expect(metres).toBeLessThanOrEqual(.02);
    expect(degrees).toBeLessThanOrEqual(.5);
  });
});

it.each(["end", "cut", "pause", "defeat", "victory", "boss", "summon", "replace", "clear", "zoom"])(
  "returns to this frame's play camera to 1e-6 on %s, with the sim frozen", reason => {
    const { shot, frame, fx, world, camera, fog, draw } = fixture();
    const zoom = new CameraZoom(), fit = fitCamera(camera, 16 / 9), token = cast(shot, arc);
    const t = reason === "end" ? 300 : 185;
    base(camera); draw(t);
    expect(camera.fov).not.toBe(fit.fovDeg);
    expect(fog.near).toBe(24);
    if (reason === "cut" || reason === "zoom") shot.cancel(token);
    if (reason === "pause") frame.stopped = true;
    if (reason === "defeat" || reason === "victory") world.phase = reason;
    if (reason === "boss") world.waves.bossStarted = true;
    if (reason === "summon") world.boss.beast = { slot: 0, serial: 9 };
    if (reason === "replace") expect(cast(shot, low)).toBe(0);
    if (reason === "clear") fx.clear();
    let pan = panHome();
    zoom.zoomIn();
    let previous = camera.position.clone();
    for (let i = 1; i <= homeFrames; i++) {
      shot.restore();
      pan = stepEdgePan(pan, { dt: frame.dt, enabled: true, reducedMotion: false, focused: true, cutIn: false,
        viewport: { left: 0, top: 0, right: 1920, bottom: 1080 }, pointer: { x: 1920, y: 0 }, banQuyet: null, zoom: 0 });
      if (reason === "zoom") {
        if (i === homeFrames - 22) zoom.toggle();
        zoom.update(camera, fit, pan.x, i * .02, pan.z, frame.dt);
      } else placeCamera(camera, fit.tiltDeg, fit.distanceM, pan.x, pan.z);
      const play = snapshot(camera, fog);
      draw(t);
      if (i === 1 || i === homeFrames) expect(previous.distanceTo(camera.position)).toBeLessThan(i === 1 ? .6 : 1);
      previous = camera.position.clone();
      if (i === homeFrames - 1) expect(shot.showing).toBe(true);
      if (i === homeFrames) {
        expect(shot.busy).toBe(false);
        expect(snapshot(camera, fog)).toEqual(play);
        expect([camera.fov, fog.near, fog.far]).toEqual([fit.fovDeg, 60, 200]);
      }
    }
    expect(pan.x).toBeGreaterThan(0);
    fx.dispose();
  });

it("leaves play matrices, fog, lens and projections bit-identical when idle or reduced", () => {
  const { shot, camera, fx, fog, draw, reduce, project } = fixture();
  expect(shot.begin(low, { ...options, seat: 0 })).toBe(0);
  for (let i = 0; i < 120; i++) {
    if (i === 60) reduce();
    if (i >= 60) expect(cast(shot, arc)).toBe(0);
    if (i < 60) placeCamera(camera, 42, 52.8, i / 20, -8);
    else placeOpenArenaCamera(camera, { x: i / 20, z: -4 });
    const before = snapshot(camera, fog), screen = project(4, 1, -9, point());
    draw(i);
    expect(snapshot(camera, fog)).toEqual(before);
    expect(fx.playProject(4, 1, -9, point())).toEqual(screen);
  }
  fx.dispose();
});

it("ignores remote requests and stale cancels, yields instantly to reduced motion and cleans up on disposal", () => {
  const { shot, camera, fx, fog, draw, reduce } = fixture();
  base(camera);
  const before = snapshot(camera, fog);
  const id = cast(shot, arc);
  expect(shot.begin(low, { ...options, seat: 0 })).toBe(0);
  shot.cancel(id - 1);
  draw(130);
  expect(shot.showing).toBe(true);
  reduce(); shot.restore(); base(camera); draw(131);
  expect(snapshot(camera, fog)).toEqual(before);
  fx.dispose();
  const other = fixture();
  base(other.camera); cast(other.shot, low); other.draw(105); other.fx.dispose();
  expect(snapshot(other.camera, other.fog)).toEqual(before);
});

it("points south-east to a rear pack when following at the northern rim", () => {
  const { camera, fx, draw } = fixture();
  placeOpenArenaCamera(camera, { x: -40, z: -52 });
  draw(1);
  const p = fx.playProject(-20, 0, 34, point());
  expect(p.visible).toBe(false);
  expect(p.x).toBeGreaterThan(960);
  expect(p.y).toBeGreaterThan(540);
  fx.dispose();
});

it("projects through the reverse shot, corrects behind/eye-plane arrows, and leaves the typing strip clear", () => {
  const { camera, shot, fx, draw, project, world, frame } = fixture();
  base(camera); cast(shot, arc); draw(250);
  expect(fx.playProject(2, 3, 0, point())).toEqual(project(2, 3, 0, point()));
  expect(fx.playProject(2, 3, 0, point()).x).toBeLessThan(960);
  for (const z of [-20, -12]) {
    const p = fx.playProject(2, 3, z, point());
    expect(p.visible).toBe(false);
    expect(p.x).toBeLessThan(960);
    expect(Number.isFinite(p.x + p.y)).toBe(true);
  }
  const b = { slot: 0, serial: 7, x: mmToU(2000), y: 0, z: mmToU(-20000), alive: true, hp: 5, hpMax: 10 };
  world.beasts.list.push(b as World["beasts"]["list"][number]);
  const arrows = offscreenFoeDirections(world, fx.playProject, 1920, 1080, frame.bottom);
  expect(arrows).toHaveLength(1);
  expect(arrows[0]!.x).toBeLessThan(960);
  expect(arrows[0]!.y).toBeLessThan(frame.bottom - 40);
  const badges = createFoeBadges(new THREE.Group(), {
    project, bottom: () => shot.bottom, viewport: () => frame, capacity: 1,
    locate: (_slot, _serial, _anchor, out) => { out.x = 1; out.y = 3; out.z = -6; return true; },
    load: (_url, ready) => { ready(); return new THREE.Texture(); },
  });
  badges.frame(world, {} as import("../../src/app/contracts").FrameInfo);
  expect(badges.mesh.count).toBe(1);
  shot.bottom = 500;
  badges.frame(world, {} as import("../../src/app/contracts").FrameInfo);
  expect(badges.mesh.count).toBe(0);
  shot.bottom = frame.bottom;
  badges.dispose();
  const bars = createHealthBars(new THREE.Group(), 1);
  for (const y of [0, 3]) {
    bars.update(world, (_slot, _serial, _anchor, out) => { out.x = 0; out.y = y; out.z = -6; return true; }, camera);
    expect(bars.mesh.count).toBe(y ? 1 : 0);
  }
  bars.dispose(); fx.dispose();
});

it.each([true, false])("composes roll, shake, punch and a boss lens in either preload order (%s)", first => {
  const { camera, scene, shot, fx, draw, fog } = fixture();
  base(camera); cast(shot, low); draw(140);
  const e = camera.projectionMatrix.elements;
  e[8] = .02; e[9] = -.01; e[1] = .003;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  shot.saveProjection();
  const before = snapshot(camera, fog), fov = camera.fov, scale = e[0]!;
  const punch = new CameraPunch();
  punch.attach(scene, camera); punch.hit(.08, .3); punch.update(.04);
  if (first) bossLens(camera, fov - 2);
  (scene.onBeforeRender as () => void)();
  if (!first) bossLens(camera, fov - 2);
  expect(e[0]).toBeGreaterThan(scale * 1.11);
  expect(e[1]).toBeGreaterThan(.003);
  expect(e[8]).toBeGreaterThan(.02);
  (scene.onAfterRender as () => void)();
  bossLens(camera, fov, true);
  expect(snapshot(camera, fog)).toEqual(before);
  punch.dispose(); fx.dispose();
});

it("rejects vertical or unordered keys, and reuses frame scratch storage", () => {
  const { camera, shot, fx, draw } = fixture();
  expect(() => cast(shot, [{ ...low[0], eye: [0, 15, -8] }])).toThrow(RangeError);
  expect(() => cast(shot, [low[1], low[0]])).toThrow(RangeError);
  cast(shot, arc);
  const values = Object.values(shot).filter(v => typeof v === "object" && v);
  for (let t = 1; t < 300; t++) { shot.restore(); base(camera); draw(t); }
  for (const v of values) expect(Object.values(shot)).toContain(v);
  const code = readFileSync("src/view/skill-camera.ts", "utf8");
  const hot = code.slice(code.indexOf("function sample"), code.indexOf("const shots")) + code.slice(code.indexOf("  cancel("));
  expect(hot).not.toMatch(/\bnew\s|\.clone\(|\.map\(|\.slice\(|\.filter\(|\.find\(/);
  fx.dispose();
});
