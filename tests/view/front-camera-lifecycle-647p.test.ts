import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OPEN_ARENA } from "../../src/content/open-arena";
import { edgePanFor } from "../../src/view/edge-pan";
import { CameraZoom } from "../../src/view/camera-zoom";
import { SkillCamera } from "../../src/view/skill-camera";
import { OPEN_GROUND_EXTENT } from "../../src/view/open-ground";
import { createRenderer, placeOpenArenaCamera, VIEW } from "../../src/view/renderer";

vi.mock("../../src/kit/three/stage", async () => {
  const three = await import("three");
  return { Stage3D: class {
    scene = new three.Scene();
    camera = new three.PerspectiveCamera(28, 1, 1, 400);
    quality = "low";
    dpr = 1;
    renderer = {
      info: { render: { calls: 0, triangles: 0 } },
      getContext: () => ({ RENDERER: 1, getExtension: () => null, getParameter: () => "test" }),
      getPixelRatio: () => this.dpr,
      setPixelRatio: (value: number) => { this.dpr = value; },
    };
    composer = { setPixelRatio() {}, renderTarget1: { samples: 0, dispose() {} }, renderTarget2: { samples: 0, dispose() {} } };
    constructor(private canvas: { width: number; height: number }, options: { quality: string }) { this.quality = options.quality; }
    get size() { return { width: this.canvas.width, height: this.canvas.height }; }
    resize() { this.camera.aspect = this.canvas.width / this.canvas.height; this.camera.updateProjectionMatrix(); }
    emitPointScale() {}
    setQuality(quality: string) { this.quality = quality; }
    update() {}
    render() {}
    dispose() {}
  } };
});

class TestCanvas {
  width = 1920;
  height = 1080;
  ownerDocument = Object.assign(new EventTarget(), {
    defaultView: null,
    documentElement: { addEventListener() {}, removeEventListener() {} },
    hasFocus: () => true,
    querySelector: () => null, getElementById: () => null,
  });
  getBoundingClientRect() { return { left: 0, right: this.width, top: 0, bottom: this.height }; }
}

afterEach(() => vi.unstubAllGlobals());

describe("647p live renderer camera", () => {
  it("keeps the translated formation at the lab's 71.5% through render, resize, insets and quality refits", () => {
    vi.stubGlobal("HTMLCanvasElement", TestCanvas);
    const canvas = new TestCanvas();
    const renderer = createRenderer(canvas as unknown as HTMLCanvasElement, "low");
    const point = { x: 0, y: 0, visible: false };
    const check = () => {
      renderer.project(OPEN_ARENA.hero.xMm / 1000, 0, OPEN_ARENA.hero.zMm / 1000, point);
      expect(point.visible).toBe(true);
      expect(point.y / canvas.height).toBeCloseTo(.71469, 4);
      expect(renderer.camera.rotation.x * 180 / Math.PI).toBeCloseTo(-VIEW.tiltDeg);
      expect(renderer.fit.tiltDeg).toBe(VIEW.tiltDeg);
      expect(renderer.fit.distanceM).toBe(VIEW.distanceM);
    };
    try {
      renderer.updateCamera(1 / 60, { arena: "open", enabled: false, followReset: true });
      check();
      renderer.render(1 / 60); check();
      renderer.setViewInsets({ top: 80, bottom: 180 }); check();
      canvas.width = 1280; canvas.height = 720;
      renderer.resize(); check();
      renderer.setQuality("low"); check();
      renderer.pinPixelRatio(null); check();
      renderer.updateCamera(1 / 60, { enabled: false });
      expect(renderer.fit.tiltDeg).toBe(VIEW.tiltDeg);
      expect(renderer.fit.distanceM).toBe(VIEW.distanceM);
    } finally { renderer.dispose(); }
  });
});

it("keeps Ultra at native through opening and casts, drops once per match with both MSAA targets intact", () => {
  vi.stubGlobal("HTMLCanvasElement", TestCanvas);
  vi.stubGlobal("window", { devicePixelRatio: 2 });
  const canvas = new TestCanvas();
  const renderer = createRenderer(canvas as unknown as HTMLCanvasElement, "ultra", 2);
  const config = () => [renderer.info().pixelRatio, renderer.stage.composer.renderTarget1.samples,
    renderer.stage.composer.renderTarget2.samples, renderer.ultraLowered];
  try {
    for (let i = 0; i < 300; i++) renderer.render(.02, 0, false, false);
    for (let i = 0; i < 249; i++) renderer.render(.02, 200, true);
    expect(config()).toEqual([2, 0, 0, false]);
    renderer.render(.02, 0, true);
    expect(config()).toEqual([1.5, 0, 0, true]);
    renderer.resize();
    expect(config()).toEqual([1.5, 0, 0, true]);
    renderer.setQuality("high");
    expect(config()).toEqual([1.5, 2, 2, false]);
    renderer.render(.016, 200);
    expect(config()).toEqual([1.25, 2, 2, false]);
    renderer.setQuality("ultra");
    expect(config()).toEqual([1.5, 0, 0, true]);
    renderer.resetMatchResolution();
    expect(config()).toEqual([2, 0, 0, false]);
    canvas.width = 3200;
    renderer.resize();
    expect(config()).toEqual([1.2, 0, 0, false]);
  } finally { renderer.dispose(); }
});

describe("open survival follow", () => {
  const [nw, ne, , sw] = OPEN_ARENA.play.inset;
  const x = ne.xMm / 1000, top = nw.zMm / 1000, bottom = sw.zMm / 1000, mid = OPEN_ARENA.hero.zMm / 1000;
  const route = [[0, mid], [0, top], [x, top], [x, mid], [x, bottom], [0, bottom], [-x, bottom],
    [-x, mid], [-x, top], [0, top], [-x, top], [x, bottom], [-x, top], [x, top], [-x, bottom]] as const;

  it.each([30, 60, 144])("keeps the hero and floor in frame through edges, diagonals and reversals at %i Hz", hz => {
    vi.stubGlobal("HTMLCanvasElement", TestCanvas);
    const canvas = new TestCanvas();
    const r = createRenderer(canvas as unknown as HTMLCanvasElement, "low"), c = r.camera;
    const old = new THREE.PerspectiveCamera(28, 16/9, 1, 400);
    placeOpenArenaCamera(old);
    const anchor = new THREE.Vector3(0, 0, mid).project(old);
    const point = new THREE.Vector3(), ray = new THREE.Vector3(), box = OPEN_GROUND_EXTENT;
    const follow = { x: 0, z: mid }, dt = 1 / hz;
    const status = { arena: "open" as const, enabled: true, follow, followReset: true };
    const pan = edgePanFor(c)!;
    try {
      for (const width of [1920, 2520, 1440]) {
        canvas.width = width; r.resize();
        canvas.ownerDocument.dispatchEvent(Object.assign(new Event("pointermove"), { clientX: width, clientY: 540 }));
        old.aspect = c.aspect; old.updateProjectionMatrix();
        status.followReset = true;
        follow.x = 0; follow.z = mid;
        r.updateCamera(dt, status);
        expect(c.matrixWorld.equals(old.matrixWorld)).toBe(true);
        status.followReset = false;
        let maxX = 0, maxY = 0, lag = 0, turn = 0, margin = Infinity, count = 0;
        for (const [i, [endX, endZ]] of route.entries()) {
          const startX = follow.x, startZ = follow.z;
          const dx = endX - startX, dz = endZ - startZ, d = Math.hypot(dx, dz);
          if (!d) continue;
          let responded = false;
          for (let j = 1; j <= Math.ceil(d * hz / 5); j++) {
            const t = Math.min(1, j * 5 / hz / d);
            follow.x = startX + dx * t; follow.z = startZ + dz * t;
            const prev = pan.state;
            pan.panTo(-x, bottom);
            r.updateCamera(dt, status);
            const at = pan.state;
            if (!responded && (at.x-prev.x)*dx + (at.z-prev.z)*dz > 0) {
              responded = true;
              turn = Math.max(turn, j * dt);
            }
            lag = Math.max(lag, Math.hypot(follow.x-at.x, follow.z+VIEW.lookZM-at.z)/5);
            point.set(follow.x, 0, follow.z).project(c);
            maxX = Math.max(maxX, Math.abs(point.x-anchor.x)/2);
            maxY = Math.max(maxY, Math.abs(point.y-anchor.y)/2);
            for (const sx of [-1,1]) for (const sy of [-1,1]) {
              ray.set(sx,sy,.5).unproject(c).sub(c.position);
              ray.multiplyScalar(-c.position.y/ray.y).add(c.position);
              margin = Math.min(margin, ray.x-box.minX, box.maxX-ray.x, ray.z-box.minZ, box.maxZ-ray.z);
            }
            count++;
          }
          expect(responded).toBe(true);
          if (process.env.XU65_MEASURE && width === 1920 && hz === 60 && i <= 8) {
            const prev = new THREE.Vector3(follow.x,0,follow.z).project(old);
            console.log("station",i, (1+prev.x)*50,(1-prev.y)*50,(1+point.x)*50,(1-point.y)*50);
          }
        }
        if (process.env.XU65_MEASURE) console.log("range",hz,width,count,maxX*100,maxY*100,lag,turn,margin);
        expect(maxX).toBeLessThan(.06); expect(maxY).toBeLessThan(.06);
        expect(lag).toBeLessThan(.25); expect(turn).toBeLessThanOrEqual(.25);
        expect(margin).toBeGreaterThan(0);
        expect(c.fov).toBe(28);
        expect(r.fit).toMatchObject({ tiltDeg: 42, distanceM: 52.8 });
      }
    } finally { r.dispose(); }
  });

  it("keeps one origin through a pause, shove, resize, zoom and moving shot return", () => {
    vi.stubGlobal("HTMLCanvasElement", TestCanvas);
    const canvas = new TestCanvas(), r = createRenderer(canvas as unknown as HTMLCanvasElement, "low");
    const c = r.camera, zoom = new CameraZoom(), shot = new SkillCamera(c, 0, () => false);
    const follow = { x: -32, z: -56 }, state = { arena: "open" as const, enabled: true, follow };
    try {
      r.updateCamera(0, state);
      expect(c.position.x).toBe(-32);
      follow.x += .09; r.updateCamera(.016, state);
      expect(c.position.x).toBe(-32);
      follow.x += 8;
      r.updateCamera(5, { ...state, enabled: false });
      expect(c.position.x).toBe(-32);
      r.updateCamera(5, state);
      expect(c.position.x).toBeGreaterThan(-32);
      expect(c.position.x).toBeLessThanOrEqual(-30);
      for (let i=0; i<60; i++) {
        const before = c.position.x;
        r.updateCamera(1/60, state);
        expect(c.position.x-before).toBeGreaterThanOrEqual(0);
        expect(c.position.x-before).toBeLessThanOrEqual(1);
      }
      expect(follow.x-c.position.x).toBeCloseTo(.1, 4);
      const pose = c.matrixWorld.clone();
      canvas.width = 2520; r.resize();
      zoom.set(1); zoom.update(c,r.fit,0,follow.x,follow.z,.016);
      zoom.set(0); zoom.update(c,r.fit,0,follow.x,follow.z,.016);
      pose.elements.forEach((n,i)=>expect(c.matrixWorld.elements[i]).toBeCloseTo(n,10));
      shot.begin([{ tick:12, eye:[0,6,10], look:[0,1,0], fov:40 }], { seat:0, castTick:0, returnSeconds:.3 });
      for (let i=1; i<=30; i++) {
        shot.restore(); follow.z += 5/60;
        r.updateCamera(1/60,state); pose.copy(c.matrixWorld);
        shot.frame(i,1/60,false,follow.x,follow.z,null);
        if (i===12) expect(shot.showing).toBe(true);
      }
      expect(shot.busy).toBe(false); expect(c.matrixWorld.equals(pose)).toBe(true);
      expect(c.fov).toBe(28);
      r.updateCamera(.016, { enabled:false });
      expect(c.position.x).toBe(0); expect(r.fit.targetZ).toBe(VIEW.lookZM);
    } finally { shot.dispose(); r.dispose(); }
  });
});
