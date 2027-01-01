import { afterEach, describe, expect, it, vi } from "vitest";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { banQuyetView } from "../../src/ui/ban-quyet";
import { SLOT_AURA, SlotAura, slotAuraGeometry, slotAuraLevels, slotAuraPhase, slotAuraStyle, type SlotEffect } from "../../src/ui/slot-aura";
import { makeWorld } from "../typing/world-fixture";

describe("approved slot art", () => {
  it.each([
    [1, "round", "common", "crystal/ngu-kiem-quyet.webp"],
    [2, "round", "rare", "crystal/nhat-tuyen-xuyen-van.webp"],
    [3, "round", "rare", "crystal/hoi-kiem-ho-than.webp"],
    [4, "round", "rare", "crystal/lac-kiem-tran.webp"],
    [5, "square", "legendary", "crystal/thien-ha-kiem-vu.webp"],
  ] as const)("maps equipped slot %i to its frame, tier and icon", (slot, shape, tier, icon) => {
    const style = slotAuraStyle(slot, kiemSkill(slot).effect.kind);
    expect(style).toMatchObject({ shape, tier });
    expect(style.frame).toMatch(new RegExp(`slot-${shape}\\.v1-a\\.png$`));
    expect(style.icon).toBe(`/assets/immortality-cultivation/ui/slots/icons/${icon}`);
    expect(style.atlas).toBe(tier === "common" ? null : `/assets/immortality-cultivation/ui/slots/slot-energy-v8medium-${shape}${tier === "rare" ? "-grey" : ""}.atlas.png`);
    expect(style.edge).toBe(tier === "common" ? null : `/assets/immortality-cultivation/ui/slots/slot-edge-${shape}.v1.png`);
  });

  it.each([
    ["auto", "crystal/phi-kiem.webp"], ["line-volley", "crystal/ngu-kiem-quyet.webp"],
    ["line", "crystal/nhat-tuyen-xuyen-van.webp"], ["ward", "crystal/hoi-kiem-ho-than.webp"],
    ["dash", "crystal/luu-quang-bo.webp"], ["zone", "crystal/lac-kiem-tran.webp"],
    ["ultimate", "crystal/thien-ha-kiem-vu.webp"],
  ] satisfies readonly (readonly [SlotEffect, string])[])("uses the approved icon for %s", (effect, icon) => {
    expect(slotAuraStyle(1, effect).icon).toBe(`/assets/immortality-cultivation/ui/slots/icons/${icon}`);
  });

  it("reads the equipped effects through the view, including a guard loadout change", () => {
    const { world } = makeWorld();
    expect(banQuyetView(world, 0).slots.map(cell => cell.effect)).toEqual(["line-volley", "line", "ward", "zone", "ultimate"]);
    world.seats[0]!.loadout = { guard: "dash", tamPhap: "kiem-tam" };
    expect(banQuyetView(world, 0).slots[2]?.effect).toBe("dash");
    expect(banQuyetView(world, 0).extras.every(cell => cell.effect === undefined)).toBe(true);
  });

  it.each([28, 52, 104])("anchors a %i px frame to the atlas centre and rim", width => {
    const geometry = slotAuraGeometry(width);
    expect(geometry.diameter).toBeCloseTo(width * 0.402 / 0.1724, 10);
    expect(geometry.x + geometry.diameter * 0.5).toBeCloseTo(0, 10);
    expect(geometry.y + geometry.diameter * 0.5948).toBeCloseTo(0, 10);
    expect(geometry.diameter * 0.1724).toBeCloseTo(width * 0.402, 10);
  });

  it("uses the copied atlas grid, a 12.8 fps loop and a four-second sweep", () => {
    expect(SLOT_AURA).toMatchObject({ cols: 8, frames: 64, cell: 512, fps: 12.8 });
    expect(slotAuraPhase(0, false)).toEqual({ frame: 0, rotation: 0 });
    expect(slotAuraPhase(1000, false)).toEqual({ frame: 12, rotation: Math.PI / 2 });
    expect(slotAuraPhase(4000, false).rotation).toBe(0);
    expect(slotAuraPhase(5000, false).frame).toBe(0);
    expect(slotAuraPhase(3999, true)).toEqual({ frame: 0, rotation: 0 });
  });

  it("dims cooling icons by half and gates only the ultimate aura on ultimate-ready", () => {
    for (const slot of [1, 2, 3, 4] as const) {
      expect(slotAuraLevels(slot, false, false)).toEqual({ opacity: 1, aura: 1 });
      expect(slotAuraLevels(slot, true, false)).toEqual({ opacity: 0.5, aura: 1 });
    }
    expect(slotAuraLevels(5, false, true)).toEqual({ opacity: 1, aura: 1 });
    expect(slotAuraLevels(5, false, false)).toEqual({ opacity: 1, aura: 0.35 });
    expect(slotAuraLevels(5, true, false)).toEqual({ opacity: 0.5, aura: 0.35 });
  });
});

// Canvas port for scheduling/resource checks; makes no perceptual claims.
function animationPort() {
  const pending = new Map<number, FrameRequestCallback>();
  let serial = 0, cssWidth = 52;
  const loads: string[] = [];
  vi.stubGlobal("Image", class {
    naturalWidth = 4096;
    naturalHeight = 4096;
    onload: (() => void) | null = null;
    set src(value: string) { loads.push(value); queueMicrotask(() => this.onload?.()); }
  });
  vi.stubGlobal("ResizeObserver", undefined);
  const motion = Object.assign(new EventTarget(), { matches: false });
  const win = Object.assign(new EventTarget(), {
    devicePixelRatio: 3,
    matchMedia: () => motion,
    requestAnimationFrame: vi.fn((callback: FrameRequestCallback) => { pending.set(++serial, callback); return serial; }),
    cancelAnimationFrame: vi.fn((id: number) => { pending.delete(id); }),
  });
  const canvases: HTMLCanvasElement[] = [];
  const doc = Object.assign(new EventTarget(), {
    hidden: false, defaultView: win,
    createElement: () => {
      const ctx = {
        setTransform: vi.fn(), clearRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
        save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), roundRect: vi.fn(), clip: vi.fn(),
        fillRect: vi.fn(), drawImage: vi.fn(), createRadialGradient: () => ({ addColorStop: vi.fn() }),
      };
      const canvas = {
        style: {}, dataset: {}, width: 300, height: 150,
        setAttribute: vi.fn(), getContext: () => ctx, getBoundingClientRect: () => ({ width: cssWidth }),
      } as unknown as HTMLCanvasElement;
      canvases.push(canvas);
      return canvas;
    },
  });
  const group = () => {
    const aura = new SlotAura(doc as unknown as Document);
    const icons = ([1, 2, 3, 4, 5] as const).map(slot => aura.add(slot, kiemSkill(slot).effect.kind));
    return { aura, icons };
  };
  return {
    group, doc, win, motion, pending, canvases, loads,
    tick(timestamp: number) { const callbacks = [...pending.values()]; pending.clear(); callbacks.forEach(callback => callback(timestamp)); },
    resize(width: number) { cssWidth = width; win.dispatchEvent(new Event("resize")); },
    visibility(hidden: boolean) { doc.hidden = hidden; doc.dispatchEvent(new Event("visibilitychange")); },
  };
}

const settleImages = async () => { await Promise.resolve(); await Promise.resolve(); };
afterEach(() => vi.unstubAllGlobals());

describe("slot animation lifecycle", () => {
  it("shares one rAF across five canvases, reuses buffers and caps DPR at two on resize", async () => {
    const port = animationPort();
    const { aura, icons } = port.group();
    await settleImages();
    expect(port.pending.size).toBe(1);
    expect(port.loads.length).toBeGreaterThan(0);
    expect(new Set(port.loads).size).toBe(port.loads.length);
    const allocated = port.canvases.length;
    for (let frame = 0; frame < 120; frame++) {
      port.tick(frame * 1000 / 60);
      expect(port.pending.size).toBe(1);
    }
    expect(port.canvases).toHaveLength(allocated);
    expect(icons.every(canvas => canvas.width === 104 && canvas.height === 104)).toBe(true);
    port.resize(78);
    port.tick(2100);
    expect(icons.every(canvas => canvas.width === 156 && canvas.height === 156)).toBe(true);
    aura.update(2, "line", true, false);
    expect(icons[1]?.style.opacity).toBe("0.5");
    aura.update(2, "line", false, false);
    expect(icons[1]?.style.opacity).toBe("1");
    aura.dispose();
    expect(port.pending.size).toBe(0);
  });

  it("stops when hidden and after disposal, and resumes with one scheduled frame", async () => {
    const port = animationPort();
    const { aura } = port.group();
    port.visibility(true);
    await settleImages();
    expect(port.pending.size).toBe(0);
    port.visibility(false);
    expect(port.pending.size).toBe(1);
    port.tick(1200);
    aura.dispose();
    port.visibility(true);
    port.visibility(false);
    port.resize(70);
    expect(port.pending.size).toBe(0);
  });

  it("draws once in reduced motion, then only for state or preference changes", async () => {
    const port = animationPort();
    const { aura } = port.group();
    await settleImages();
    port.motion.matches = true;
    port.motion.dispatchEvent(new Event("change"));
    port.tick(1300);
    expect(port.pending.size).toBe(0);
    aura.update(5, "ultimate", false, true);
    expect(port.pending.size).toBe(1);
    port.tick(1700);
    expect(port.pending.size).toBe(0);
    port.motion.matches = false;
    port.motion.dispatchEvent(new Event("change"));
    port.tick(1800);
    expect(port.pending.size).toBe(1);
    aura.setReducedMotion(true);
    port.tick(1900);
    expect(port.pending.size).toBe(0);
    aura.dispose();
  });

  it("loads each URL once across slots and presenter restarts", async () => {
    const port = animationPort();
    const first = port.group();
    await settleImages();
    const loaded = port.loads.length;
    expect(new Set(port.loads).size).toBe(loaded);
    first.aura.dispose();
    const second = port.group();
    await settleImages();
    expect(port.loads).toHaveLength(loaded);
    second.aura.update(3, "dash", false, false);
    await settleImages();
    expect(second.icons[2]?.dataset.icon).toContain("luu-quang-bo.webp");
    second.aura.dispose();
  });
});

it("xg51 retries only missing slot art when the connection returns", async () => {
  const port = animationPort();
  const { aura } = port.group();
  await settleImages();
  const reads: string[] = [];
  vi.stubGlobal("Image", class {
    onerror?: () => void;
    onload?: () => void;
    set src(value: string) {
      reads.push(value);
      if (reads.length === 1) this.onerror?.();
      else this.onload?.();
    }
  });
  aura.update(4, "frost-lance", false, false);
  await settleImages();
  port.win.dispatchEvent(new Event("online"));
  await settleImages();
  port.win.dispatchEvent(new Event("online"));
  await settleImages();
  expect(reads[0]).toContain("frost-lance.webp");
  expect(reads).toEqual([reads[0], reads[0]]);
  aura.dispose();
  expect(port.pending.size).toBe(0);
});
