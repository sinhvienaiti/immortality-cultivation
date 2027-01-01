import type { Quality } from "../content/types";
import { frameFor, placement, type Box, type Frame, type Layer, type Tab } from "./tab-frames";
import { reliefMotion, type Cast, type Motion, type MountRelief, type Plates } from "./tab-motion";

export interface Portrait {
  // A registered, flattened still including all props is mandatory for Low.
  still: string;
  source?: Parameters<typeof placement>[1];
  layers?: Partial<Record<Layer, string>>;
  // With no body plate the cast mounts its own mesh, ready for the first step.
  cast?: Cast;
}
export interface StageOptions {
  quality: Quality;
  reduced: boolean;
  portrait?: Portrait;
  relief?: MountRelief;
  // One composited surface owns drawing and the clock, including the Low still.
  composite?: (root: HTMLElement, signal: AbortSignal, live: boolean) => void;
}
export function positionBox(node: HTMLElement, box: Box) {
  Object.assign(node.style, {
    position: "absolute", left: box.x + "px", top: box.y + "px",
    width: box.width + "px", height: box.height + "px", overflow: "hidden",
  });
}

function scene(host: HTMLElement, frame: Frame, settings: StageOptions, switching: boolean) {
  const controller = new AbortController();
  const { signal } = controller;
  const { portrait, relief } = settings;
  const live = settings.quality !== "low" && !settings.reduced;
  const doc = host.ownerDocument;
  const root = doc.createElement("div");
  root.setAttribute("aria-hidden", "true");
  root.dataset.scene = frame.tab;
  root.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;opacity:0";
  const background = doc.createElement("div");
  background.style.cssText = "position:absolute;inset:0";
  const slot = doc.createElement("div");
  slot.dataset.actor = frame.actor;
  positionBox(slot, frame.box);
  const plate = doc.createElement("div");
  const rect = placement(frame, portrait?.source);
  positionBox(plate, { ...rect, x: rect.x - frame.box.x, y: rect.y - frame.box.y });
  slot.append(plate);
  if (!settings.composite) root.append(background, slot);
  host.append(root);
  const motions: Motion[] = [];
  // A rig may move a plate off the DOM after uploading it. Track ownership directly.
  const images: HTMLImageElement[] = [];

  async function image(parent: HTMLElement, layer: Layer | "still" | "background", url: string) {
    const img = doc.createElement("img");
    images.push(img);
    img.alt = "";
    img.dataset.layer = layer;
    img.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:bottom center";
    parent.append(img);
    img.src = url;
    await img.decode();
    signal.throwIfAborted();
    return img;
  }

  async function load() {
    if (settings.composite) return settings.composite(root, signal, live);
    const layers = live && portrait?.layers;
    const plates: Plates = {};
    const assets = [image(background, "background",
      (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/backdrops/nen-" + frame.backdrop + "-1920.webp")];
    if (layers && layers.body) {
      for (const key of frame.layers) {
        const url = layers[key];
        if (url) assets.push(image(plate, key, url).then(img => plates[key] = img));
      }
    } else if (portrait && (!live || !portrait.cast)) {
      assets.push(image(plate, "still", portrait.still));
    }

    await Promise.all(assets);
    signal.throwIfAborted();
    if (!live) return;
    if (relief) {
      // xa317 appends an unpositioned canvas. Isolate its stacking context above
      // the static plate so a context loss reveals the plate underneath.
      const surface = doc.createElement("div");
      surface.style.cssText = "position:absolute;inset:0;isolation:isolate";
      background.append(surface);
      const sky = await reliefMotion(relief, surface, frame.backdrop, switching, signal);
      signal.throwIfAborted();
      if (sky) motions.push(sky);
    }
    if (portrait?.cast) {
      const actor = await portrait.cast(frame, plates, root, signal, plate);
      signal.throwIfAborted();
      motions.push(actor);
    }
  }

  let time = 0;
  return {
    root, live, load, motions, signal,
    get moving() { return motions.some(m => m.active !== false); },
    advance(dt: number) {
      time += dt;
      for (const m of motions) if (m.active !== false) m.step(time, dt);
    },
    close() {
      controller.abort();
      for (const img of images) img.removeAttribute("src");
      images.length = 0;
      motions.length = 0;
      root.remove();
    },
  };
}

type Scene = ReturnType<typeof scene>;
const fadeMs = 320;

// A dedicated 1920x1080 art host, below the text plane. Scale both planes together.
export function createTabStage(host: HTMLElement) {
  const win = host.ownerDocument.defaultView!;
  let pending: Scene | undefined, current: Scene | undefined, outgoing: Scene | undefined;
  let raf: number | undefined, previous: number | undefined, elapsed = 0;

  function settle() {
    outgoing?.close();
    outgoing = undefined;
    if (current) current.root.style.opacity = "1";
  }
  function stop() {
    if (raf !== undefined) win.cancelAnimationFrame(raf);
    raf = previous = undefined;
  }
  function tick(now: number) {
    raf = undefined;
    if (!current) return;
    const dt = previous === undefined ? 0 : Math.min(.05, (now - previous) / 1000);
    previous = now;
    current.advance(dt);
    if (outgoing) {
      outgoing.advance(dt);
      elapsed += dt * 1000;
      const u = Math.min(1, elapsed / fadeMs);
      current.root.style.opacity = String(u * u * (3 - 2 * u));
      if (u === 1) settle();
    }
    if (outgoing || current.moving) raf = win.requestAnimationFrame(tick);
  }
  function close() {
    stop();
    pending?.close();
    outgoing?.close();
    current?.close();
    pending = outgoing = current = undefined;
  }
  async function open(tab: Tab, settings: StageOptions) {
    pending?.close();
    pending = undefined;
    // A switch to static mode must stop even the outgoing animation immediately.
    if (settings.reduced || settings.quality === "low") close();
    else settle();
    const next = pending = scene(host, frameFor(tab), settings, !!current);
    try {
      // A rig can finish asynchronously even after close. Stop waiting immediately,
      // leaving its signal handler to release any resources that arrive late.
      const cancelled = new Promise<void>(resolve => {
        next.signal.addEventListener("abort", () => resolve(), { once: true });
      });
      await Promise.race([next.load(), cancelled]);
    } catch (error) {
      if (next.signal.aborted) return false;
      next.close();
      pending = undefined;
      throw error;
    }
    if (pending !== next) return false;
    pending = undefined;
    stop();
    outgoing = current;
    current = next;
    elapsed = 0;
    if (!outgoing) settle();
    if (next.live && (outgoing || next.moving)) raf = win.requestAnimationFrame(tick);
    return true;
  }
  return {
    open, close,
    target(element: Element) { current?.motions.forEach(m => m.target(element)); },
    buy(tier: string, ok = true) { current?.motions.forEach(m => m.buy?.(tier, ok)); },
  };
}
