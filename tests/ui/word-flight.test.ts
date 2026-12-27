import { describe, expect, it, vi } from "vitest";
import { createWordFlight, wordFlightRegions, type WordRelease } from "../../src/ui/word-flight";
import { overlapArea } from "../../src/ui/screen-zones";
import { TYPING_PALETTE } from "../../src/ui/palette";
import { WORD_GLINT_COLOR } from "../../src/ui/styles/word-fx-css";
import { TestDocument, type TestNode } from "./word-fx-dom";
import type { TypingFxSetting } from "../../src/app/storage";

const release = (text: string, direction: "attack" | "defence", actionId = 0): WordRelease =>
  ({ seat: 0, key: "slot-1", generation: actionId + 1, actionId, text, direction });

function canvasFixture(width: number, height: number, effects: () => TypingFxSetting = () => "full") {
  const doc = new TestDocument();
  doc.defaultView.innerWidth = width;
  doc.defaultView.innerHeight = height;
  const ctx = { globalAlpha: 1, fillStyle: "", scale: vi.fn(), measureText: (text: string) => ({ width: text.length * 16 }), setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), translate: vi.fn(), rotate: vi.fn(), fillText: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn() };
  const create = doc.createElement.bind(doc);
  let image: TestNode | undefined;
  doc.createElement = tag => {
    const node = create(tag);
    if (tag === "canvas") node.getContext = () => ctx as unknown as null;
    if (tag === "img") image = node;
    return node;
  };
  const host = doc.createElement("main");
  const flight = createWordFlight(host as unknown as HTMLElement, effects);
  const word = doc.createElement("span");
  const letters = Array.from("ward", (text, i) => {
    const glyph = doc.createElement("span");
    glyph.textContent = text;
    glyph.getBoundingClientRect = () => ({ left: 80 + i * 18, top: height - 52, width: 16, height: 32 });
    return glyph;
  });
  const capture = (direction: "attack" | "defence") => flight.capture(release("ward", direction), word as unknown as HTMLElement, letters as unknown as HTMLElement[], 0);
  return { doc, ctx, flight, letters, capture, canvas: host.children[0]!, loadGlint: () => (image as unknown as { onload(): void }).onload() };
}

describe("protected pooled word canvas", () => {
  it.each(["rgb(23, 38, 74)", "rgb(246, 238, 255)"])("uses the classic flash and departure colours independently of panel ink %s", color => {
    const { doc, ctx, flight, capture } = canvasFixture(1920, 1080);
    const style = doc.defaultView.getComputedStyle;
    doc.defaultView.getComputedStyle = node => ({ ...style(node), color });
    capture("attack");
    doc.defaultView.getComputedStyle = style;
    const inks: string[] = [];
    ctx.fillText.mockImplementation(() => { inks.push(ctx.fillStyle); });
    for (const time of [10, 240]) flight.paint(time, false, () => []);
    expect(inks).toEqual([
      ...Array(4).fill(TYPING_PALETTE["gold-radiance"]),
      ...Array(4).fill(TYPING_PALETTE["gold-imperial"]),
    ]);
    flight.dispose();
  });

  it("retains the viewport canvas pixel scale at fractional DPR through a resize and DPR change", () => {
    const { doc, ctx, flight, capture, canvas } = canvasFixture(1279, 719);
    Object.assign(doc.defaultView, { devicePixelRatio: 1.25 });
    capture("attack");
    for (const [width, height, dpr] of [[1279, 719, 1.25], [1023, 767, 1.25], [1023, 767, 2]]) {
      Object.assign(doc.defaultView, { innerWidth: width, innerHeight: height, devicePixelRatio: dpr });
      flight.paint(240, false, () => []);
      const surface = canvas as unknown as HTMLCanvasElement;
      const pixelX = width! / Math.round(width! * dpr!), pixelY = height! / Math.round(height! * dpr!);
      expect(parseFloat(canvas.style.getPropertyValue("width")) / surface.width).toBe(pixelX);
      expect(parseFloat(canvas.style.getPropertyValue("height")) / surface.height).toBe(pixelY);
      const transform = ctx.setTransform.mock.calls.at(-1)!;
      expect(-transform[4]).toBeCloseTo(parseFloat(canvas.style.getPropertyValue("left")) / pixelX);
      expect(-transform[5]).toBeCloseTo(parseFloat(canvas.style.getPropertyValue("top")) / pixelY);
      expect(-transform[4]).toBe(Math.round(-transform[4]));
      expect(-transform[5]).toBe(Math.round(-transform[5]));
    }
    flight.dispose();
  });

  it("rasterizes a small reusable surface while retaining every rotated glyph and mote in viewport coordinates", () => {
    for (const direction of ["attack", "defence"] as const) {
      const { ctx, flight, capture, loadGlint, canvas } = canvasFixture(1920, 1080);
      capture(direction); loadGlint();
      let backing = "";
      for (let now = 0; now < 640; now += 4) {
        ctx.translate.mockClear(); ctx.rotate.mockClear(); ctx.drawImage.mockClear();
        flight.paint(now, false, () => []);
        const x = parseFloat(canvas.style.getPropertyValue("left")), y = parseFloat(canvas.style.getPropertyValue("top"));
        const w = Number((canvas as unknown as HTMLCanvasElement).width), h = Number((canvas as unknown as HTMLCanvasElement).height);
        expect(w * h).toBeLessThan(1920 * 1080 / 4);
        expect(ctx.setTransform.mock.calls.at(-1)).toEqual([1, 0, 0, 1, -x, -y]);
        const size = `${w}:${h}`;
        if (backing) expect(size).toBe(backing);
        backing = size;
        for (const [gx, gy] of ctx.translate.mock.calls) {
          // 1.1× the glyph diagonal covers rotation and the 9 % release flash.
          const r = Math.hypot(8, 16) * 1.1;
          expect(gx - r).toBeGreaterThanOrEqual(x);
          expect(gx + r).toBeLessThanOrEqual(x + w);
          expect(gy - r).toBeGreaterThanOrEqual(y);
          expect(gy + r).toBeLessThanOrEqual(y + h);
        }
        for (const [, mx, my, mw, mh] of ctx.drawImage.mock.calls) {
          expect(mx).toBeGreaterThanOrEqual(x); expect(my).toBeGreaterThanOrEqual(y);
          expect(mx + mw).toBeLessThanOrEqual(x + w); expect(my + mh).toBeLessThanOrEqual(y + h);
        }
      }
      flight.dispose();
    }
  });

  it("draws eight / four / zero outgoing motes in Full / Soft / Off and never captures a new Off word", () => {
    for (const [mode, count] of [["full", 8], ["soft", 4], ["off", 0]] as const) {
      const { ctx, flight, capture, loadGlint } = canvasFixture(1280, 720, () => mode);
      capture("attack"); loadGlint(); ctx.drawImage.mockClear();
      flight.paint(400, false, () => []);
      expect(ctx.drawImage).toHaveBeenCalledTimes(count);
      expect(flight.has("slot-1", 400)).toBe(mode !== "off");
      if (mode === "off") expect(ctx.fillText).not.toHaveBeenCalled();
      flight.dispose();
    }
  });

  it("clips every part of overlapping core/gate/slot/warning keepouts with a 4 px margin", () => {
    const keeps = [{ x: 50, y: 20, w: 40, h: 70 }, { x: 70, y: 40, w: 80, h: 20 }, { x: -10, y: 80, w: 40, h: 50 }];
    const regions = wordFlightRegions(200, 100, keeps);
    for (const region of regions) for (const keep of keeps) expect(overlapArea(region, { x: keep.x - 4, y: keep.y - 4, w: keep.w + 8, h: keep.h + 8 })).toBe(0);
    regions.forEach((a, i) => regions.slice(i + 1).forEach(b => expect(overlapArea(a, b)).toBe(0)));
    expect(wordFlightRegions(200, 100, [{ x: -10, y: -10, w: 220, h: 120 }])).toEqual([]);
  });

  it("uses one canvas across releases, clears the previous frame and suppresses travel in reduced motion", () => {
    const doc = new TestDocument();
    const canvas = doc.createElement("canvas");
    const ctx = { scale: vi.fn(), measureText: (text: string) => ({ width: text.length * 16 }), setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), translate: vi.fn(), rotate: vi.fn(), fillText: vi.fn() };
    canvas.getContext = () => ctx as unknown as null;
    const create = doc.createElement.bind(doc);
    doc.createElement = tag => tag === "canvas" ? canvas : create(tag);
    const host = doc.createElement("main");
    const flight = createWordFlight(host as unknown as HTMLElement);
    const word = doc.createElement("span"), glyph = doc.createElement("span");
    glyph.textContent = "a";
    glyph.getBoundingClientRect = () => ({ left: 80, top: 500, width: 16, height: 32 });
    flight.capture(release("a", "attack"), word as unknown as HTMLElement, [glyph as unknown as HTMLElement], 0);
    const created = doc.created;
    flight.paint(240, false, () => [{ x: 0, y: 0, w: 40, h: 40 }]);
    expect(ctx.clip).toHaveBeenCalledOnce();
    expect(ctx.fillText).toHaveBeenCalledWith("a", 0, 0);
    ctx.fillText.mockClear();
    const pose = ctx.translate.mock.calls.at(-1);
    flight.paint(240, true, () => []);
    expect(ctx.fillText).toHaveBeenCalledOnce();
    expect(ctx.translate.mock.calls.at(-1)).toEqual(pose);
    expect(ctx.rotate.mock.calls.at(-1)).toEqual([0]);
    expect(ctx.clearRect).toHaveBeenCalledTimes(2);
    ctx.fillText.mockClear();
    flight.paint(420, true, () => []);
    expect(ctx.fillText).not.toHaveBeenCalled();
    // A new release may arrive before paint retires the old record on the exact expiry frame.
    glyph.getBoundingClientRect = () => ({ left: 180, top: 500, width: 16, height: 32 });
    flight.capture(release("a", "defence", 1), word as unknown as HTMLElement, [glyph as unknown as HTMLElement], 640);
    flight.paint(900, false, () => []);
    expect(ctx.fillText).toHaveBeenCalledOnce();
    expect(ctx.translate.mock.calls.at(-1)?.[0]).toBe(188);
    expect(doc.created).toBe(created);
    expect(host.children).toEqual([canvas]);
    flight.dispose();
    expect(host.children).toHaveLength(0);
  });

  for (const [width, height] of [[1280, 720], [1920, 1080]]) {
    it(`keeps the entire rotated defence glyph inside ${width}×${height}, including its rebound`, () => {
      for (const bottomGap of [52, 180]) {
        const { ctx, flight, letters, capture, doc } = canvasFixture(width!, height!);
        letters.forEach((glyph, i) => {
          glyph.getBoundingClientRect = () => ({ left: 6 + i * 18, top: height! - bottomGap, width: 16, height: 32 });
        });
        capture("defence");
        const originY = height! - bottomGap + 16;
        const ys = new Map<number, number[]>();
        for (let now = 40; now < 640; now += 2) {
          ctx.translate.mockClear();
          ctx.rotate.mockClear();
          flight.paint(now, false, () => []);
          expect(ctx.translate).toHaveBeenCalledTimes(4);
          const positions = ctx.translate.mock.calls;
          ys.set(now, positions.map(([, y]) => y as number));
          positions.forEach(([x, y], i) => {
            const angle = ctx.rotate.mock.calls[i]![0] as number;
            const halfW = Math.abs(Math.cos(angle)) * 8 + Math.abs(Math.sin(angle)) * 16;
            const halfH = Math.abs(Math.sin(angle)) * 8 + Math.abs(Math.cos(angle)) * 16;
            expect(x - halfW).toBeGreaterThanOrEqual(4);
            expect(x + halfW).toBeLessThanOrEqual(width! - 4);
            expect(y - halfH).toBeGreaterThanOrEqual(4);
            expect(y + halfH).toBeLessThanOrEqual(height! - 4);
          });
        }
        for (const i of [0, 3]) {
          const drop = ys.get(460)![i]! - originY;
          expect(drop).toBeGreaterThan(0);
          expect(drop).toBeLessThanOrEqual(80);
          if (bottomGap === 180) expect(drop).toBeGreaterThanOrEqual(50);
          else expect(drop).toBeLessThan(50);
          expect(ys.get(550)![i]).toBeLessThan(ys.get(460)![i]!);
          expect(ys.get(638)![i]).toBeGreaterThan(ys.get(550)![i]!);
        }
        // Bounds follow the viewport on the next paint, even during the exit.
        doc.defaultView.innerHeight -= 40;
        ctx.translate.mockClear();
        flight.paint(500, false, () => []);
        for (const [, y] of ctx.translate.mock.calls) expect(y + Math.hypot(8, 16)).toBeLessThanOrEqual(doc.defaultView.innerHeight - 4);
        flight.dispose();
      }
    });
  }

  it("renders the full attack rise at readable opacity and keeps painted motes inside the viewport until expiry", () => {
    const { ctx, flight, capture, loadGlint } = canvasFixture(1280, 720);
    capture("attack");
    loadGlint();
    expect(ctx.fillStyle).toBe(WORD_GLINT_COLOR);
    const glyphAlpha: number[] = [], moteAlpha: number[] = [];
    ctx.fillText.mockImplementation(() => { glyphAlpha.push(ctx.globalAlpha); });
    ctx.drawImage.mockClear().mockImplementation(() => { moteAlpha.push(ctx.globalAlpha); });
    flight.paint(400, false, () => []);
    const rise = ctx.translate.mock.calls.map(([, y]) => 684 - y);
    expect(rise[0]).toBe(80);
    expect(rise.at(-1)).toBe(110);
    expect(glyphAlpha.every(alpha => alpha > .95)).toBe(true);
    expect(ctx.drawImage).toHaveBeenCalledTimes(8);
    expect(moteAlpha.every(alpha => alpha > .85 && alpha <= .9)).toBe(true);
    for (const [, x, y, w, h] of ctx.drawImage.mock.calls) {
      expect(w).toBeGreaterThanOrEqual(36);
      expect(x).toBeGreaterThanOrEqual(4);
      expect(y).toBeGreaterThanOrEqual(4);
      expect(x + w).toBeLessThanOrEqual(1276);
      expect(y + h).toBeLessThanOrEqual(716);
    }
    ctx.drawImage.mockClear();
    ctx.fillText.mockClear();
    flight.paint(640, false, () => []);
    expect(ctx.drawImage).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
    flight.dispose();
  });
});
