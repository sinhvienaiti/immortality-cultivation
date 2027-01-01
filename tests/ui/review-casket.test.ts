import { setImmediate } from "node:timers/promises";
import { expect, it, vi } from "vitest";
import type { ReviewQuestion } from "../../src/app/learning";
import { createReviewCard } from "../../src/ui/review-card";
import film from "../../src/ui/review-casket/hop.json";
import { TestDocument, TestNode } from "./word-fx-dom";

const pick: ReviewQuestion = {
  wordId: "r", text: "river", vi: "sông", ipa: "/ˈrɪvər/",
  kind: "meaning-pick", choices: ["núi", "sông", "hồ"], answer: 1,
};
const { mo, nghi, dung, dong } = film.clips;
class Button extends TestNode {
  addEventListener() {}
  focus() {}
  override append(...children: (TestNode | string)[]) {
    super.append(...children.map(n => typeof n === "string" ? this.ownerDocument.createTextNode(n) : n));
  }
}
class Dom extends TestDocument {
  override createElement(tag: string) { return new Button(this, tag); }
}

// Decode only the page identity. Recover each frame from the actual crop and
// verify the reflection is from the same exposure, underneath the crystal.
function setup(blocked?: () => boolean) {
  const doc = new Dom();
  const host = doc.createElement("main");
  const onSound = vi.fn(), claimSound = vi.fn();
  const send = vi.fn(), later = vi.fn(), onClose = vi.fn();
  const decoded = new Set<object>(), painted: number[] = [], requests: string[] = [];
  let peak = 0, now = 0, reflection = -1;
  let wait: Promise<void> | undefined;
  Object.assign(doc.defaultView, {
    fetch: async (url: string) => {
      requests.push(url);
      return { ok: true, blob: () => url };
    },
    createImageBitmap: async (url: string) => {
      await wait;
      const bitmap = { url, close: () => decoded.delete(bitmap) };
      decoded.add(bitmap);
      peak = Math.max(peak, decoded.size);
      return bitmap;
    },
  });
  const panel = createReviewCard(host as unknown as HTMLElement, send, 0, {
    blocked, later, onClose, onSound, claimSound, now: () => now, reduced: () => doc.systemReduced,
  });
  const get = (name: string) => host.find(n => n.classList.contains("ic-lpanel__" + name))!;
  const canvas = get("film");
  const context = {
    save() {}, restore() {}, clearRect() {},
    drawImage(bitmap: { url?: string }, sx: number, sy: number, ...rect: number[]) {
      if (!bitmap.url) return;
      expect(decoded.has(bitmap)).toBe(true);
      const stone = bitmap.url.includes("/da-");
      const layer = stone ? film.layers.da : film.layers.hop;
      const page = layer.pages.findIndex(path => bitmap.url!.endsWith(path));
      const id = layer.tiles.findIndex(([p, x, y]) => p === page && sx === x && sy === y);
      expect(id).toBeGreaterThanOrEqual(0);
      expect(rect).toEqual([...layer.tileSize, ...layer.dest]);
      if (stone) reflection = id;
      else {
        expect(id).toBe(reflection);
        painted.push(id);
        reflection = -1;
      }
    },
  };
  Object.assign(canvas, { getContext: () => context });
  const tick = async (count: number) => {
    for (let i = 0; i < count; i++) {
      await setImmediate();
      panel.frame({} as never, { now } as never);
      now += 34;
    }
  };
  return { panel, get, tick, doc, send, later, onClose, onSound, claimSound, painted, decoded, requests,
    peak: () => peak, hold(p?: Promise<void>) { wait = p; } };
}

it("spaces idle cues, claims Escape immediately and waits for lid contact", async () => {
  const { panel, tick, onSound, claimSound } = setup();
  panel.open([pick]);
  await tick(36);
  expect(onSound.mock.calls.flat()).toEqual(["review-open"]);
  await tick(75);
  expect(onSound.mock.calls.flat()).toEqual(["review-open", "review-idle", "review-idle"]);
  panel.handleAction("item-1");
  await tick(75);
  panel.handleAction("escape");
  expect(claimSound).toHaveBeenCalledOnce();
  await tick(20);
  expect(onSound.mock.calls.flat().slice(3)).toEqual(["review-wrong"]);
  await tick(6);
  expect(onSound.mock.calls.flat().slice(3)).toEqual(["review-wrong", "review-close"]);
});

it("plays the full opening, loops, joins the answer once, then lands closed before resuming", async () => {
  const { panel, tick, painted, later, decoded, peak, send, onClose, get } = setup();
  panel.open([pick, pick]);
  await tick(36 + 72 + 11);
  expect(painted).toEqual([...mo.frames, ...nghi.frames.slice(1), ...nghi.frames.slice(0, 12)]);
  panel.handleAction("item-2");
  await tick(24);
  expect(later.mock.calls[0]![0]).toBe(800);
  later.mock.calls[0]![1]();
  await tick(15);
  expect(painted.slice(-39)).toEqual([...dung.frames, ...nghi.frames.slice(1, 4)]);
  panel.handleAction("item-1");
  expect(Number(get("chest").style.getPropertyValue("--light"))).toBeLessThan(0);
  await tick(5);
  expect(painted.slice(-5)).toEqual(nghi.frames.slice(4, 9));
  later.mock.calls[1]![1]();
  expect(panel.isOpen).toBe(true);
  panel.handleAction("item-2");
  expect(send).toHaveBeenCalledTimes(2);
  await tick(24);
  expect(painted.slice(-24)).toEqual(dong.frames);
  await tick(2);
  expect(onClose).toHaveBeenCalledOnce();
  expect(panel.isOpen).toBe(false);
  expect(peak()).toBeLessThanOrEqual(4);
  expect(decoded.size).toBe(0);
  expect(get("film")).toHaveProperty("width", 0);
});

it("handles early consecutive answers, including auto-close during the last pulse", async () => {
  const { panel, later, tick, painted, decoded, send } = setup();
  panel.open([pick, pick]);
  panel.handleAction("item-2");
  await tick(24);
  later.mock.calls[0]![1]();
  panel.handleAction("item-2");
  await tick(24);
  later.mock.calls[1]![1]();
  await tick(82);
  expect(painted.slice(0, 36)).toEqual(mo.frames);
  expect(painted.slice(-58)).toEqual([...dung.frames.slice(1), ...dong.frames.slice(1)]);
  expect(send).toHaveBeenCalledTimes(2);
  expect(panel.isOpen).toBe(false);
  expect(decoded.size).toBe(0);
});

it("reverses a partly open lid, then discards an interrupted close on reopen", async () => {
  const { panel, tick, painted, decoded, onClose } = setup();
  panel.open([pick]);
  await tick(14);
  panel.handleAction("escape");
  await tick(2);
  expect(painted.slice(-2)).toEqual(dong.frames.slice(13, 15));
  panel.open([pick]);
  await tick(40);
  expect(painted.slice(-40, -4)).toEqual(mo.frames);
  expect(onClose).not.toHaveBeenCalled();
  panel.dispose();
  expect(decoded.size).toBe(0);
});

it("closes late bitmaps even when the same pages are already decoding again", async () => {
  const { panel, tick, decoded, hold, painted } = setup();
  let resume!: () => void;
  hold(new Promise<void>(resolve => { resume = resolve; }));
  panel.open([pick]);
  await tick(1);
  panel.close();
  expect(panel.isOpen).toBe(false);
  hold();
  panel.open([pick]);
  await tick(3);
  resume();
  await tick(1);
  expect(painted).toEqual(mo.frames.slice(0, 4));
  panel.dispose();
  expect(decoded.size).toBe(0);
});

it("uses one open exposure with reduced motion, and releases its two pages immediately", async () => {
  const { panel, doc, tick, requests, decoded, painted } = setup();
  doc.systemReduced = true;
  panel.open([pick]);
  await tick(2);
  panel.handleAction("item-2");
  await tick(3);
  expect(painted).toEqual([nghi.frames[18]]);
  expect(requests).toHaveLength(2);
  expect(decoded.size).toBe(0);
  panel.close();
  expect(panel.isOpen).toBe(false);
});

it("places the foreground above the film and pins the zoom to the pearl at every scale", () => {
  const { get, panel, requests } = setup();
  panel.open([]);
  for (const id of ["sky", "hand", "cloud", "crane"]) expect(Reflect.get(get(id), "src")).toBeFalsy();
  expect(requests).toEqual([]);
  panel.open([pick]);
  const scene = get("scene"), chest = get("chest"), target = get("chest-anchor");
  expect(chest.children).toEqual([get("film"), target, get("hand")]);
  expect(get("hand")).toHaveProperty("src", expect.stringContaining("webp/truoc.webp"));
  expect(get("sky")).toHaveProperty("src", expect.stringContaining("xm238/canh-trong.png"));
  const ratio = (n: TestNode, prop: string) => parseFloat(Reflect.get(n.style, prop)) / 100;
  for (const [vw, vh] of [[1366,768],[1920,1080],[2560,1080],[1024,768],[390,844]] as const) {
    const scale = Math.min(vh / 936, 4 / 3 * vw / 1664);
    const x = ratio(chest,"left") + ratio(chest,"width") * ratio(target,"left");
    const y = ratio(chest,"top") + ratio(chest,"height") * ratio(target,"top");
    expect(x * 1664 * scale).toBeCloseTo(1245 * scale);
    expect(y * 936 * scale).toBeCloseTo(712 * scale);
    const origin = String(Reflect.get(scene.style,"transformOrigin")).split(" ").map(parseFloat);
    expect(origin[0]).toBeCloseTo(x * 100);
    expect(origin[1]).toBeCloseTo(y * 100);
  }
});

it("lands every petal on the mouth even in an offset overlay", async () => {
  const { get, panel, tick, doc } = setup();
  const paths: { frames: Keyframe[]; size: number }[] = [];
  const create = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const element = create(tag);
    if (tag === "i") Object.assign(element, {
      animate(frames: Keyframe[]) {
        paths.push({ frames, size: parseFloat(Reflect.get(element.style, "width")) });
        return {};
      },
    });
    return element;
  };
  Object.assign(get("flock"), { animate() {}, getBoundingClientRect: () => ({ left: 40, top: 17 }) });
  Object.assign(get("chest-anchor"), { getBoundingClientRect: () => ({ left: 1245, top: 712 }) });
  panel.open([pick]);
  await tick(40);
  panel.handleAction("item-2");
  expect(paths).toHaveLength(16);
  for (const { frames, size } of paths) {
    const end = /translate\(([.\d]+)px,([.\d]+)px\)/.exec(String(frames.at(-1)?.transform))!;
    expect(Number(end[1]) + 40 + size / 2).toBeCloseTo(1245);
    expect(Number(end[2]) + 17 + size / 2).toBeCloseTo(712);
  }
  panel.dispose();
});

it("holds the last complete frame while decoding and can leave even if the network stalls", async () => {
  const { panel, tick, hold, decoded, painted, onClose } = setup();
  panel.open([pick]);
  await tick(45);
  hold(new Promise<void>(() => {}));
  panel.handleAction("item-2");
  await tick(3);
  expect(painted).toHaveLength(45);
  vi.useFakeTimers();
  try {
    panel.close();
    vi.advanceTimersByTime(1400);
    expect(onClose).toHaveBeenCalledOnce();
    expect(decoded.size).toBe(0);
    expect(panel.isOpen).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

it("xg44 releases late pages after 20 interrupted opens and never paints stale crops", async () => {
  const { panel, tick, painted, decoded, hold, get, onClose } = setup();
  let resume!: () => void;
  hold(new Promise<void>(resolve => { resume = resolve; }));
  for (let i = 0; i < 20; i++) {
    panel.open([pick]);
    await tick(1);
    panel.close();
    expect(get("film")).toHaveProperty("width", 0);
  }
  hold();
  panel.open([pick]);
  await tick(3);
  resume();
  await tick(2);
  expect(painted).toEqual(mo.frames.slice(0, 5));
  expect(decoded.size).toBeLessThanOrEqual(4);
  panel.dispose();
  expect(decoded.size).toBe(0);
  expect(onClose).toHaveBeenCalledTimes(20);
});

it("xg44 keeps a resting casket quiet while a focus or settings overlay blocks review", async () => {
  let blocked = false;
  const { panel, tick, onSound } = setup(() => blocked);
  panel.open([pick]);
  await tick(36);
  blocked = true;
  await tick(90);
  expect(onSound.mock.calls.flat()).toEqual(["review-open"]);
  blocked = false;
  await tick(2);
  expect(onSound.mock.calls.flat()).toEqual(["review-open", "review-idle"]);
  panel.dispose();
});

it("xg44 resumes on the first missing exposure after a long decode mid-opening", async () => {
  const { panel, tick, painted, decoded, hold, later, onClose } = setup();
  let resume!: () => void;
  panel.open([pick]);
  await tick(5);
  hold(new Promise<void>(resolve => { resume = resolve; }));
  await tick(12);
  const stalled = painted.length;
  panel.handleAction("item-2");
  await tick(24);
  expect(painted).toEqual(mo.frames.slice(0, stalled));
  expect(stalled).toBeLessThan(mo.frames.length);
  later.mock.calls[0]![1]();
  hold();
  resume();
  await tick(100);
  expect(painted).toEqual([...mo.frames, ...dung.frames.slice(1), ...dong.frames.slice(1)]);
  expect(onClose).toHaveBeenCalledOnce();
  expect(decoded.size).toBe(0);
  panel.dispose();
});

it("xg54 retries only a broken plate after reopening a review offline then online", () => {
  const { panel, get } = setup();
  const hand = get("hand"), sky = get("sky"), crane = get("crane");
  const install = (image: TestNode, naturalWidth: number) => {
    const set = vi.fn();
    Object.defineProperties(image, { src: { set, get: () => set.mock.calls[0]?.[0] }, complete: { value: true }, naturalWidth: { value: naturalWidth } });
    return set;
  };
  const broken = install(hand, 0), loaded = install(sky, 1024), bird = install(crane, 0);
  panel.open([pick]);
  panel.handleAction("escape");
  panel.open([pick]);
  expect.soft(broken).toHaveBeenCalledTimes(2);
  expect.soft(bird).toHaveBeenCalledTimes(2);
  expect(loaded).toHaveBeenCalledOnce();
  panel.dispose();
});
