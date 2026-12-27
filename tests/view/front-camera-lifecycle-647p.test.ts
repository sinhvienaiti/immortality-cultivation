import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OPEN_ARENA } from "../../src/content/open-arena";
import { createRenderer, VIEW } from "../../src/view/renderer";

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
  ownerDocument = {
    defaultView: null,
    documentElement: { addEventListener() {}, removeEventListener() {} },
    addEventListener() {}, removeEventListener() {}, hasFocus: () => false,
    querySelector: () => null, getElementById: () => null,
  };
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
