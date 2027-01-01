import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import type { FrameInfo, Projector } from "../../src/app/contracts";
import { mToU } from "../../src/sim/fixed";
import { colorizeArrowPixels, createOffscreenFoeArrows, OFFSCREEN_FOE_COLOUR,
  offscreenArrowArt, offscreenArrowScale, offscreenArrowSize, offscreenFoeDirections } from "../../src/view/offscreen-foe-arrows";
import { addBeast, makeWorld } from "../sim/combat-fixture";

/** Decode the shipped 8-bit RGBA PNGs so signal tests sample real art, without a canvas dependency. */
function arrowPixels(url: string): { width: number; height: number; data: Uint8ClampedArray } {
  const png = readFileSync(`public${url}`), chunks: Buffer[] = [];
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  expect([png[24], png[25], png[28]]).toEqual([8, 6, 0]);
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    if (png.toString("ascii", offset + 4, offset + 8) === "IDAT") chunks.push(png.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * 4, data = new Uint8ClampedArray(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x, a = x < 4 ? 0 : data[i - 4]!, b = y === 0 ? 0 : data[i - stride]!;
      const c = x < 4 || y === 0 ? 0 : data[i - stride - 4]!;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const prediction = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? Math.floor((a + b) / 2) : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      data[i] = (raw[y * (stride + 1) + 1 + x]! + prediction) & 255;
    }
  }
  return { width, height, data };
}

const project: Projector = (_x, _y, _z, out) => Object.assign(out, { x: 2200, y: 300, visible: false });
const openWorld = () => {
  const world = makeWorld({ mode: "survival" }).world;
  world.heroes = [{ x: 0, z: mToU(-18) }];
  return { ...world, stage: { ...world.stage, arena: "open" as const }, arena: "open" as const };
};

describe("647g offscreen arrow readability", () => {
  it("uses height-based 56 px art, a 40 px floor and the approved 96 px source at every DPR", () => {
    expect([480, 720, 1080, 1440, 2160].map(offscreenArrowSize)).toEqual([40, 40, 56, 56 * 1440 / 1080, 112]);
    for (const [size, dpr, resolution] of [[40, 1, 96], [56, 1, 96], [40, 2, 96], [56, 2, 96], [112, 2, 96]]) {
      expect(offscreenArrowArt(size!, dpr!)).toMatch(new RegExp(`arrow-final-${resolution}\\.v2\\.png$`));
    }
  });

  it.each([96])("reads the %s px PNG centre: saturated orange/red, neutral silver and preserved alpha", resolution => {
    const source = arrowPixels(offscreenArrowArt(resolution, 1));
    const offset = ((source.height / 2 | 0) * source.width + (source.width / 2 | 0)) * 4;
    expect(source.data[offset + 3]).toBe(255);
    for (const kind of ["normal", "elite", "boss"] as const) {
      const data = source.data.slice();
      colorizeArrowPixels(data, OFFSCREEN_FOE_COLOUR[kind]);
      const [r, g, b] = Array.from(data.slice(offset, offset + 3), n => n / 255) as [number, number, number];
      const max = Math.max(r, g, b), min = Math.min(r, g, b), light = (max + min) / 2;
      const saturation = (max - min) / (1 - Math.abs(2 * light - 1));
      if (kind !== "normal") {
        expect(saturation).toBeGreaterThanOrEqual(.6);
        expect(r).toBeGreaterThan(g);
        if (kind === "elite") expect(g).toBeGreaterThan(b * 3);
        else expect(Math.abs(g - b)).toBeLessThan(.01);
      } else {
        expect(b).toBeGreaterThan(r);
        expect(b - r).toBeLessThan(.06);
      }
      for (let i = 3; i < data.length; i += 4) expect(data[i]).toBe(source.data[i]);
    }
  });

  it("places all eight bearings in their true quadrants, with at most 10 degrees error", () => {
    for (const [width, height] of [[1920, 1080], [1440, 1080], [1280, 720], [3840, 2160]]) {
      const world = openWorld();
      const headings = new Map<number, number>();
      for (let i = 0; i < 8; i++) {
        const heading = i * Math.PI / 4;
        const beast = addBeast(world, "phong-lang", { x: Math.round(50 * Math.cos(heading)), z: Math.round(50 * Math.sin(heading)) });
        headings.set(beast.serial, heading);
      }
      const project: Projector = (x, _y, z, out) => Object.assign(out, { x: width! / 2 + x * 100, y: height! / 2 + z * 100, visible: false });
      const before = JSON.stringify(world.beasts);
      const directions = offscreenFoeDirections(world, project, width!, height!);
      expect(directions).toHaveLength(8);
      for (const p of directions) {
        const heading = headings.get(p.serial)!, dx = p.x - width! / 2, dy = p.y - height! / 2;
        const error = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 180 / Math.PI;
        expect(error(Math.atan2(dy, dx), heading)).toBeLessThanOrEqual(10);
        expect(error(p.angle - Math.PI / 2, heading)).toBeLessThanOrEqual(10);
        if (Math.abs(Math.cos(heading)) > .01) expect(Math.sign(dx)).toBe(Math.sign(Math.cos(heading)));
        if (Math.abs(Math.sin(heading)) > .01) expect(Math.sign(dy)).toBe(Math.sign(Math.sin(heading)));
        const ellipse = (dx / (width! / 2 - 72 * height! / 1080)) ** 2 + (dy / (height! / 2 - 72 * height! / 1080)) ** 2;
        if (Math.sin(heading) <= 0) expect(ellipse).toBeCloseTo(1, 8);
        else expect(ellipse).toBeLessThanOrEqual(1 + 1e-8);
      }
      const north = directions.find(p => p.serial === [...headings.keys()][6])!;
      const east = directions.find(p => p.serial === [...headings.keys()][0])!;
      expect(north.y).toBeCloseTo(72 * height! / 1080);
      expect(east.x).toBeCloseTo(width! - 72 * height! / 1080);
      expect(JSON.stringify(world.beasts)).toBe(before);
    }
  });

  it("shows each physical cluster once and combines co-located counters without losing or double-counting foes", () => {
    const world = openWorld();
    for (let i = 0; i < 30; i++) {
      const beast = addBeast(world, "phong-lang", { x: -70 + (i % 15) * 10, z: -50 + Math.floor(i / 15) * 10 });
      beast.telegraph = 0;
    }
    addBeast(world, "thiet-boi-lang-vuong", { x: 70, z: -20 });
    const directions = offscreenFoeDirections(world, project, 1920, 1080);
    expect(directions).toHaveLength(1);
    expect(directions[0]).toMatchObject({ count: 31, kind: "boss", danger: true });
    expect(offscreenFoeDirections(world, project, 1920, 1080, 700)).toHaveLength(1);
    const separate = openWorld();
    for (const [x, z] of [[-50, -50], [-48, -50], [50, -50], [50, -48]]) addBeast(separate, "phong-lang", { x: x!, z: z! });
    const spread: Projector = (x, _y, z, out) => Object.assign(out, { x: 960 + x * 100, y: 540 + z * 100, visible: false });
    expect(offscreenFoeDirections(separate, spread, 1920, 1080).map(p => p.count)).toEqual([2, 2]);
  });

  it("breathes from .9 to 1.05 every 1.2 seconds, beats harder near the inner pass and respects reduced motion", () => {
    expect(offscreenArrowScale(0, false)).toBeCloseTo(.9);
    expect(offscreenArrowScale(600, false)).toBeCloseTo(1.05);
    expect(offscreenArrowScale(1200, false)).toBeCloseTo(.9);
    expect(offscreenArrowScale(200, true)).toBeCloseTo(1.2);
    expect(offscreenArrowScale(400, true)).toBeCloseTo(.9);
    for (const time of [0, 200, 600]) expect(offscreenArrowScale(time, true, true)).toBe(1);
    const world = openWorld(), beast = addBeast(world, "phong-lang", { x: 0, z: -50 });
    expect(offscreenFoeDirections(world, project, 1920, 1080)[0]!.pulse).toBe(false);
    beast.z = mToU(-18);
    expect(offscreenFoeDirections(world, project, 1920, 1080)[0]!.pulse).toBe(true);
  });
});

/** Presenter port records painting and interaction, without claiming browser visual acceptance. */
class NodePort extends EventTarget {
  style: Record<string, string> = {};
  children: NodePort[] = [];
  attributes = new Map<string, string>();
  className = ""; textContent = ""; title = ""; src = ""; complete = true;
  width = 0; height = 0; naturalWidth = 96; naturalHeight = 96;
  drawn: { alpha: number; filter: string; args: unknown[] }[] = [];
  data = arrowPixels(offscreenArrowArt(56, 1)).data;
  context = {
    globalAlpha: 1, filter: "none", scale: vi.fn(),
    drawImage: (...args: unknown[]) => this.drawn.push({ alpha: this.context.globalAlpha, filter: this.context.filter, args }),
    getImageData: vi.fn(() => ({ data: this.data.slice() })),
    putImageData: (pixels: { data: Uint8ClampedArray }) => { this.data = pixels.data; },
  };
  constructor(readonly ownerDocument: DocPort) { super(); }
  getContext() { return this.context; }
  getBoundingClientRect() { return this.ownerDocument.viewport; }
  append(...nodes: NodePort[]) { this.children.push(...nodes); }
  remove() { this.ownerDocument.removed.push(this); }
  setAttribute(key: string, value: string) { this.attributes.set(key, value); }
  getAttribute(key: string) { return this.attributes.get(key) ?? null; }
}
class DocPort {
  removed: NodePort[] = [];
  reduced = false;
  viewport = { left: 80, top: 30, width: 1920, height: 1080 };
  panelTop: number | null = null;
  wordTop: number | null = null;
  defaultView = { devicePixelRatio: 1, matchMedia: () => { const doc = this; return { get matches() { return doc.reduced; } }; } };
  createElement() { return new NodePort(this); }
  querySelector() {
    return this.panelTop === null ? null : { getBoundingClientRect: () => ({ top: this.viewport.top + this.panelTop!, height: 150 }) };
  }
  querySelectorAll() {
    return this.wordTop === null ? [] : [{ getBoundingClientRect: () => ({ top: this.viewport.top + this.wordTop!, width: 100, height: 30 }) }];
  }
  getElementById() { return null; }
}

describe("647g presenter", () => {
  it.each([1, 2])("draws the cropped 96 px normal art at 56 CSS px with a 2 px dark rim at DPR %s", dpr => {
    const doc = new DocPort(), overlay = new NodePort(doc), canvas = new NodePort(doc);
    doc.defaultView.devicePixelRatio = dpr;
    doc.reduced = true;
    const presenter = createOffscreenFoeArrows(overlay as unknown as HTMLElement, canvas as unknown as HTMLCanvasElement, project);
    const world = openWorld();
    addBeast(world, "phong-lang", { x: 0, z: -50 });
    presenter.frame(world, { now: 0 } as FrameInfo);
    const button = overlay.children[0]!, art = button.children[0]!;
    expect(button.style.width).toBe("56px");
    expect(button.style.height).toBe("56px");
    expect(button.style.color).toBe("#E8EEF5");
    expect(art.style.transform).toContain("scale(1)");
    expect(art.style.width).toBe("76px");
    expect(art.width).toBe(76 * dpr);
    expect(art.context.scale).toHaveBeenCalledWith(dpr, dpr);
    const paint = art.drawn.at(-1)!, source = paint.args[0] as NodePort;
    expect(source.width).toBe(96);
    expect(source.height).toBe(96);
    expect(paint.args[4]).toBeLessThan(96);
    expect(paint.args[8]).toBe(56);
    expect(art.drawn[0]).toMatchObject({ alpha: .45, filter: "blur(4px) brightness(0)" });
    const rim = art.drawn.filter(p => p.filter === "brightness(0)");
    expect(rim).toHaveLength(8);
    for (const p of rim) expect(Math.hypot(Number(p.args[5]) - Number(paint.args[5]), Number(p.args[6]) - Number(paint.args[6]))).toBeCloseTo(2);
    presenter.dispose();
  });

  it("keeps every rendered button, rotated canvas and counter above the typing strip and floating words", () => {
    for (const [width, height] of [[1920, 1080], [1440, 1080], [1280, 720], [3840, 2160]]) {
      const doc = new DocPort(), overlay = new NodePort(doc), canvas = new NodePort(doc);
      doc.viewport = { left: 80, top: 30, width: width!, height: height! };
      doc.panelTop = height! * .85;
      doc.wordTop = height! * .8;
      const project: Projector = (x, _y, z, out) => Object.assign(out, { x: width! / 2 + x * 100, y: height! / 2 - z * 100, visible: false });
      const presenter = createOffscreenFoeArrows(overlay as unknown as HTMLElement, canvas as unknown as HTMLCanvasElement, project);
      const world = openWorld();
      for (let i = 0; i < 8; i++) {
        const heading = i * Math.PI / 4, radius = i === 2 ? 18 : 50;
        addBeast(world, "phong-lang", { x: Math.round(radius * Math.cos(heading)), z: -Math.round(radius * Math.sin(heading)) });
      }
      presenter.frame(world, { now: 200 } as FrameInfo);
      expect(overlay.children).toHaveLength(8);
      let pulses = 0;
      for (const button of overlay.children) {
        const [art, badge] = button.children as [NodePort, NodePort];
        const cx = parseFloat(button.style.left!), cy = parseFloat(button.style.top!);
        const size = parseFloat(button.style.height!);
        const [, angle, pulse] = art.style.transform!.match(/rotate\(([^r]+)rad\) scale\(([^)]+)\)/)!;
        const a = Number(angle), s = Number(pulse);
        if (s === 1.2) pulses++;
        const extent = parseFloat(art.style.height!) * s / 2 * (Math.abs(Math.sin(a)) + Math.abs(Math.cos(a)));
        const badgeY = cy - size / 2 + parseFloat(badge.style.top!);
        const badgeBottom = badgeY + parseFloat(badge.style.height!) / 2;
        const forbidden = doc.wordTop - 26;
        expect(cy + size / 2).toBeLessThanOrEqual(forbidden);
        expect(cy + extent).toBeLessThanOrEqual(forbidden + 1e-6);
        expect(badgeBottom).toBeLessThanOrEqual(forbidden + 1e-6);
        expect(cx - extent).toBeGreaterThanOrEqual(-1e-6);
        expect(cx + extent).toBeLessThanOrEqual(width! + 1e-6);
        expect(cy - extent).toBeGreaterThanOrEqual(-1e-6);
      }
      expect(pulses).toBe(1);
      presenter.dispose();
    }
  });

  it("renders one counter per cluster and hides surplus buttons when clusters recombine", () => {
    const doc = new DocPort(), overlay = new NodePort(doc), canvas = new NodePort(doc);
    const project: Projector = (x, _y, z, out) => Object.assign(out, { x: 960 + x * 100, y: 540 + z * 100, visible: false });
    const presenter = createOffscreenFoeArrows(overlay as unknown as HTMLElement, canvas as unknown as HTMLCanvasElement, project);
    const world = openWorld();
    addBeast(world, "phong-lang", { x: -50, z: -50 });
    const second = addBeast(world, "phong-lang", { x: 50, z: -50 });
    const visible = () => overlay.children.filter(b => b.style.display === "block");
    presenter.frame(world, { now: 0 } as FrameInfo);
    expect(visible()).toHaveLength(2);
    const source = visible()[0]!.children[0]!.drawn.at(-1)!.args[0] as NodePort;
    expect(source.context.getImageData).toHaveBeenCalledTimes(1);
    second.x = mToU(-48);
    for (let i = 0; i < 3; i++) {
      presenter.frame(world, { now: i * 100 } as FrameInfo);
      expect(visible()).toHaveLength(1);
      expect(visible()[0]!.children[1]!.textContent).toBe("2");
    }
    doc.defaultView.devicePixelRatio = 2;
    presenter.frame(world, { now: 400 } as FrameInfo);
    expect(source.context.getImageData).toHaveBeenCalledTimes(1);
    presenter.dispose();
  });

  it("moves the warning with the hero and makes the follow indicator passive", () => {
    const doc = new DocPort(), overlay = new NodePort(doc), canvas = new NodePort(doc), pan = vi.fn();
    const presenter = createOffscreenFoeArrows(overlay as unknown as HTMLElement, canvas as unknown as HTMLCanvasElement, project, 0, pan);
    const world = openWorld();
    world.heroes = [{ x: mToU(50), z: mToU(30) }];
    const beast = addBeast(world, "phong-lang", { x: 65, z: 30 });
    expect(offscreenFoeDirections(world, project, 1920, 1080)[0]!.pulse).toBe(true);
    beast.x = 0; beast.z = mToU(-18);
    expect(offscreenFoeDirections(world, project, 1920, 1080)[0]!.pulse).toBe(false);
    presenter.frame(world, { now: 200, local: { survival: {} } } as FrameInfo);
    const button = overlay.children[0]!;
    expect(button.style.pointerEvents).toBe("none");
    button.dispatchEvent(new Event("click"));
    expect(pan).not.toHaveBeenCalled();
    presenter.dispose();
  });

  it("paints opaque typed colours and a bounded halo; puts a circular counter behind the tail and keeps click-pan", () => {
    const doc = new DocPort(), overlay = new NodePort(doc), canvas = new NodePort(doc), pan = vi.fn();
    const media = vi.spyOn(doc.defaultView, "matchMedia");
    const presenter = createOffscreenFoeArrows(overlay as unknown as HTMLElement, canvas as unknown as HTMLCanvasElement, project, 0, pan);
    const world = openWorld();
    const beast = addBeast(world, "phong-lang", { x: 15, z: -18, elite: "cuong" });
    beast.telegraph = 0;
    const info = { now: 200 } as FrameInfo;
    presenter.frame(world, info);
    const button = overlay.children[0]!, [art, badge] = button.children as [NodePort, NodePort];
    expect(button.style.width).toBe("56px");
    expect(button.style.opacity).toBe("0.85");
    expect(button.style.color).toBe("#FFB020");
    expect(art.style.transform).toContain("scale(1.2)");
    expect(art.drawn[0]).toMatchObject({ alpha: .45, filter: "blur(4px) brightness(0.9)" });
    expect(art.drawn.at(-1)).toMatchObject({ alpha: 1, filter: "none" });
    expect(art.drawn.at(-1)!.args.at(-1)).toBe(56);
    expect(art.drawn.some(p => p.filter === "brightness(0)")).toBe(true);
    expect(badge.style.cssText).toContain("background:#101820");
    expect(badge.style.cssText).toContain("border:2px solid #DDB85C");
    expect(badge.style.cssText).toContain("border-radius:50%");
    expect(badge.style.width).toBe(badge.style.height);
    expect(badge.style.fontSize).toBe("20px");
    expect(badge.textContent).toBe("1");
    const heading = Math.atan2(300 - 540, 2200 - 960);
    expect((parseFloat(badge.style.left!) - 28) * Math.cos(heading) + (parseFloat(badge.style.top!) - 28) * Math.sin(heading)).toBeLessThan(-28);
    button.dispatchEvent(new Event("click"));
    expect(pan).toHaveBeenCalledWith(15, -18);
    const paints = art.drawn.length;
    const labelWrites = vi.spyOn(button, "setAttribute");
    let countWrites = 0, text = badge.textContent;
    Object.defineProperty(badge, "textContent", { get: () => text, set: value => { text = value; countWrites++; } });
    doc.reduced = true;
    presenter.frame(world, { ...info, now: 600 });
    expect(art.style.transform).toContain("scale(1)");
    expect(media).toHaveBeenCalledTimes(1);
    expect(art.drawn).toHaveLength(paints);
    expect(countWrites).toBe(0);
    expect(labelWrites).not.toHaveBeenCalled();
    beast.telegraph = -1; beast.attackAt = -1;
    presenter.frame(world, info);
    expect(button.title).toBe("View offscreen elite group: 1");
    expect(button.getAttribute("aria-label")).toBe(button.title);
    expect(labelWrites).toHaveBeenCalledTimes(1);
    addBeast(world, "phong-lang", { x: 15, z: -18 });
    presenter.frame(world, info);
    expect(badge.textContent).toBe("2");
    expect(countWrites).toBe(1);
    expect(labelWrites).toHaveBeenCalledTimes(2);
    beast.alive = false;
    for (const b of world.beasts.list) b.alive = false;
    presenter.frame(world, info);
    expect(button.style.display).toBe("none");
    presenter.dispose();
    expect(doc.removed).toContain(button);
  });
});
