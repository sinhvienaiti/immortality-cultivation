import { node } from "../learning-frame";
import film from "./hop.json";

const base = "/assets/immortality-cultivation/ui/review/casket/";
type Clip = keyof typeof film.clips;
type Layer = typeof film.layers.hop;
const layers = film.order.map(name => film.layers[name as keyof typeof film.layers]);
const frames = (clip: Clip) => film.clips[clip].frames;
const page = (layer: Layer, id: number) => layer.pages[layer.tiles[id]![0]!]!;
const [width, height] = film.canvas as [number, number];
const step = 1000 / film.fps;

interface Page {
  controller: AbortController;
  bitmap?: ImageBitmap;
}

/** The canvas keeps the last complete pair while the decoder changes pages. */
function pages(view: Window, failed: () => void) {
  const cache = new Map<string, Page>();
  function retain(wanted: Set<string>, current = wanted) {
    for (const [path, entry] of cache) {
      if (wanted.has(path)) continue;
      cache.delete(path);
      entry.controller.abort();
      entry.bitmap?.close();
    }
    for (const path of wanted) {
      if (cache.has(path)) continue;
      const controller = new AbortController();
      const entry: Page = { controller };
      cache.set(path, entry);
      void decode(path, entry, current.has(path) ? "high" : "low");
    }
  }
  async function decode(path: string, entry: Page, priority: RequestPriority) {
    const { signal } = entry.controller;
    try {
      const response = await view.fetch(base + path, { signal, priority });
      if (!response.ok) throw Error(path);
      const blob = await response.blob();
      if (signal.aborted) return;
      const bitmap = await view.createImageBitmap(blob);
      // Decoding itself cannot be aborted, including across a reopen.
      if (signal.aborted) bitmap.close();
      else entry.bitmap = bitmap;
    } catch {
      if (!signal.aborted) failed();
    }
  }
  return {
    retain,
    image: (path: string) => cache.get(path)?.bitmap,
    clear: () => retain(new Set()),
  };
}

export function createCasket(scene: HTMLElement) {
  const doc = scene.ownerDocument;
  const { size, anchor, foreground } = film.scene;
  const [x, y, w, h] = foreground.dest as [number, number, number, number];
  const [ax, ay] = anchor as [number, number];
  const percent = (v: number, total: number) => 100 * v / total + "%";
  const plates = new Map<HTMLImageElement, string>();
  const image = (name: string, file: string) => {
    const img = node(doc, "img", "ic-lpanel__" + name);
    img.alt = "";
    plates.set(img, base + file);
    return img;
  };
  const layer = node(doc, "div", "ic-lpanel__chest");
  const canvas = node(doc, "canvas", "ic-lpanel__film");
  const target = node(doc, "i", "ic-lpanel__chest-anchor");
  layer.style.left = percent(x, size[0]!);
  layer.style.top = percent(y, size[1]!);
  layer.style.width = percent(w, size[0]!);
  layer.style.height = percent(h, size[1]!);
  target.style.left = percent(ax - x, w);
  target.style.top = percent(ay - y, h);
  scene.style.transformOrigin = percent(ax, size[0]!) + " " + percent(ay, size[1]!);
  layer.append(canvas, target, image("hand", foreground.file));
  scene.append(image("sky", foreground.background), image("sky", foreground.background), layer);

  let ctx: CanvasRenderingContext2D | null = null;
  let pool: ReturnType<typeof pages> | undefined;
  let clip: Clip = "mo", index = 0, painted = -1, due = 0;
  let still = false, pending = false, closing = false;
  let finishAnswer = false;
  let previous: HTMLCanvasElement | undefined;
  let blend = 0;
  function release() {
    pool?.clear();
    pool = undefined;
    previous = undefined;
    ctx = null;
    canvas.width = canvas.height = 0;
  }

  // The last frame of mo/dung is also nghi[0] and dung[0]. Show it just once.
  function next(part: Clip, i: number): [Clip, number] | undefined {
    if (i + 1 < frames(part).length) return [part, i + 1];
    if (part === "dong") return;
    if (part === "nghi") return ["nghi", 0];
    if (part === "dung" && finishAnswer) return ["dong", 1];
    return [pending ? "dung" : "nghi", 1];
  }

  // Two pages per layer, even across loops and the non-contiguous shared tiles.
  function prepare() {
    if (!pool) return;
    const visible = new Set<string>(), ahead = new Set<string>();
    for (const layer of layers) {
      const current = page(layer, frames(clip)[index]!);
      visible.add(current);
      if (still) continue;
      let cursor = next(clip, index);
      while (cursor) {
        const [part, i] = cursor;
        const path = page(layer, frames(part)[i]!);
        if (path !== current) { ahead.add(path); break; }
        cursor = next(part, i);
      }
    }
    pool.retain(new Set([...visible, ...ahead]), visible);
  }

  function paint(id: number) {
    if (!pool || !ctx || layers.some(layer => !pool!.image(page(layer, id)))) return false;
    ctx.clearRect(0, 0, width, height);
    for (const layer of layers) {
      const [, sx, sy] = layer.tiles[id]!;
      const [sw, sh] = layer.tileSize;
      const [dx, dy, dw, dh] = layer.dest;
      ctx.drawImage(pool.image(page(layer, id))!, sx!, sy!, sw!, sh!, dx!, dy!, dw!, dh!);
    }
    if (previous && blend > 0) {
      // Interpolate premultiplied colours, including translucent crystal edges.
      ctx.save();
      ctx.globalCompositeOperation = "copy";
      ctx.globalAlpha = 1 - blend / 4;
      ctx.drawImage(canvas, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = blend / 4;
      ctx.drawImage(previous, 0, 0);
      ctx.restore();
      if (--blend === 0) previous = undefined;
    }
    return true;
  }

  function jump(part: Clip, i = 0, soften = false) {
    previous = undefined;
    if (soften && painted >= 0) {
      previous = doc.createElement("canvas");
      previous.width = width;
      previous.height = height;
      previous.getContext("2d")?.drawImage(canvas, 0, 0);
      blend = 3;
    }
    clip = part;
    index = i;
    due = 0;
    prepare();
  }

  function open(reduced: boolean) {
    release();
    for (const [img, src] of plates) {
      if (img.src && (!img.complete || img.naturalWidth)) continue;
      img.fetchPriority = "high";
      img.src = src;
    }
    const view = doc.defaultView;
    if (!view?.createImageBitmap) return;
    canvas.width = width;
    canvas.height = height;
    ctx = canvas.getContext("2d");
    if (!ctx) return release();
    pool = pages(view, release);
    pending = closing = finishAnswer = false;
    painted = -1;
    still = reduced;
    jump(still ? "nghi" : "mo", still ? 18 : 0);
  }

  function frame(now: number, reduced: boolean) {
    if (!pool) return;
    if (still !== reduced) {
      still = reduced;
      pending = false;
      if (closing) return release();
      jump("nghi", 18);
    }
    if (now < due) return;
    const id = frames(clip)[index]!;
    if (!paint(id)) return;
    painted = id;
    if (still) {
      pool.clear();
      due = Infinity;
      return;
    }
    // Keep fractional presentation time, but never race through a stalled decode.
    const period = pending && clip === "mo" ? step / 2 : step;
    due = due && now - due < period ? due + period : now + period;
    const cursor = next(clip, index);
    if (!cursor) {
      // Keep the closed pose for a full frame before the panel disappears.
      pool.clear();
      return;
    }
    if (clip !== "dung" && cursor[0] === "dung") pending = false;
    [clip, index] = cursor;
    prepare();
  }

  return {
    target, open, release,
    get resting() { return !pool || still || (clip === "nghi" && !closing); },
    frame(now: number, reduced: boolean) {
      if (closing && clip === "dong" && painted === 0 && now >= due) release();
      else frame(now, reduced);
      return !!pool;
    },
    light(amount: number) {
      layer.style.setProperty("--light", String(amount));
      if (!pool || still || closing || !amount) return;
      if (clip === "mo") {
        pending = amount > 0;
        prepare();
      } else if (amount > 0) jump("dung", 0, true);
      else if (clip === "dung") jump("nghi", 0, true);
    },
    close(automatic: boolean) {
      if (automatic && pool && !still && (pending || clip === "dung")) {
        closing = finishAnswer = true;
        prepare();
        return true;
      }
      if (!pool || still || painted <= 0) {
        release();
        return false;
      }
      closing = true;
      pending = false;
      // xa310: the lid opens on mo[3..26], then settles. Reverse the same
      // easing at the nearest hinge angle rather than reopening on Escape.
      const reverse = clip === "mo" ? Math.max(0, Math.min(23, 26 - painted)) : 0;
      jump("dong", reverse, reverse === 0 && painted !== frames("dong")[0]);
      return true;
    },
  };
}
