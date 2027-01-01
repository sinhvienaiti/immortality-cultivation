/** 647g: clustered, clickable art on the viewport ellipse, clear of the typing strip. */
import type { Presenter, Projector } from "../app/contracts";
import type { World } from "../content/types";
import { TICK_HZ, uToM } from "../sim/fixed";
import { foeBadgeKind } from "./foe-badges";

export const OFFSCREEN_FOE_PX = 56;
export const OFFSCREEN_FOE_COLOUR = { normal: "#E8EEF5", elite: "#FFB020", boss: "#FF4A4A" } as const;
const ART_ROOT = "/assets/immortality-cultivation/ui/offscreen-arrow/";
export const offscreenArrowSize = (height: number): number => Math.max(40, OFFSCREEN_FOE_PX * height / 1080);
export function offscreenArrowArt(_cssPx: number, _dpr: number): string {
  return ART_ROOT + "arrow-final-96.v2.png";
}
export function offscreenArrowScale(now: number, pulse: boolean, reduced = false): number {
  if (reduced) return 1;
  return pulse ? 1.05 - .15 * Math.cos(now * 2 * Math.PI / 400) : .975 - .075 * Math.cos(now * 2 * Math.PI / 1200);
}
export interface FoeDirection {
  readonly serial: number; readonly kind: keyof typeof OFFSCREEN_FOE_COLOUR;
  readonly x: number; readonly y: number; readonly angle: number;
  readonly count: number; readonly worldX: number; readonly worldZ: number;
  readonly danger: boolean; readonly pulse: boolean;
}
function counterSize(height: number, count: number): number {
  return Math.max(32, Math.max(20, 20 * height / 1080) * (String(count).length * .65 + .8));
}

export function offscreenFoeDirections(world: World, project: Projector, width: number, height: number, bottom = height * 930 / 1080, seat = 0, shot = false): FoeDirection[] {
  if (world.arena !== "open" || width < 96 || height < 120) return [];
  const scale = height / 1080, size = offscreenArrowSize(height);
  const cx = width / 2, cy = height / 2, inset = 72 * scale;
  const rx = Math.max(1, cx - inset), ry = Math.max(1, cy - inset);
  const hero = world.heroes?.[world.seats.findIndex(row => row.seat === seat)];
  const originX = hero ? uToM(hero.x) : 0, originZ = hero ? uToM(hero.z) : -18;
  const candidates: { b: World["beasts"]["list"][number]; x: number; z: number }[] = [];
  const projected = { x: 0, y: 0, visible: false };
  for (const b of world.beasts.list) {
    if (!b.alive || b.freed) continue;
    const x = uToM(b.x), z = uToM(b.z);
    const p = project(x, uToM(b.y), z, projected);
    if (!p.visible && Number.isFinite(p.x + p.y)) candidates.push({ b, x, z });
  }
  candidates.sort((a, b) => a.b.serial - b.b.serial);
  const groups: typeof candidates[] = [];
  for (const c of candidates) {
    // Complete-link grouping avoids swallowing distant threats through a chain of neighbours.
    const group = groups.find(g => g.every(p => (p.x - c.x) ** 2 + (p.z - c.z) ** 2 <= 64));
    if (group) group.push(c); else groups.push([c]);
  }
  const direction = (group: typeof candidates): FoeDirection | null => {
    const worldX = group.reduce((sum, p) => sum + p.x, 0) / group.length;
    const worldZ = group.reduce((sum, p) => sum + p.z, 0) / group.length;
    let yM = 0;
    if (shot) for (let i = 0; i < group.length; i++) yM += uToM(group[i]!.b.y) / group.length;
    const p = project(worldX, yM, worldZ, { x: 0, y: 0, visible: false });
    const dx = p.x - width / 2, dy = p.y - height / 2;
    if (!Number.isFinite(dx + dy) || (dx === 0 && dy === 0)) return null;
    const heading = Math.atan2(dy, dx);
    const ux = Math.cos(heading), uy = Math.sin(heading);
    // Reserve the rotated canvas at its largest pulse, plus the entire tail counter.
    const badge = counterSize(height, group.length), tail = size / 2 + badge * .35;
    const extent = (size + 20) * .6 * (Math.abs(ux) + Math.abs(uy));
    const left = Math.max(size / 2, extent, ux * tail + badge / 2);
    const right = Math.max(size / 2, extent, -ux * tail + badge / 2);
    const top = Math.max(size / 2, extent, uy * tail + badge / 2);
    const below = Math.max(size / 2, extent, -uy * tail + badge / 2);
    const maxY = Math.min(height, bottom - 26) - below;
    if (width < left + right || maxY < top) return null;
    let distance = 1 / Math.hypot(ux / rx, uy / ry);
    if (ux > 1e-12) distance = Math.min(distance, (width - right - cx) / ux);
    else if (ux < -1e-12) distance = Math.min(distance, (cx - left) / -ux);
    if (uy > 1e-12) distance = Math.min(distance, (maxY - cy) / uy);
    else if (uy < -1e-12) distance = Math.min(distance, (cy - top) / -uy);
    // Shorten the downward ray above the strip without changing its true bearing.
    const x = cx + ux * distance, y = cy + uy * distance;
    if (distance <= 0 || y < top - 1e-6 || y > maxY + 1e-6 || x < left - 1e-6 || x > width - right + 1e-6) return null;
    const kind = group.some(p => p.b.boss) ? "boss" as const : group.some(p => foeBadgeKind(p.b) === "elite") ? "elite" as const : "normal" as const;
    const danger = group.some(p => p.b.telegraph >= 0 || (p.b.attackAt >= world.tick && p.b.attackAt - world.tick <= TICK_HZ));
    const pulse = group.some(p => [-15, 0, 15].some(x => (p.x - originX - x) ** 2 + (p.z - originZ) ** 2 <= 64));
    return { serial: Math.min(...group.map(p => p.b.serial)), kind, count: group.length, worldX, worldZ, danger, pulse,
      x, y, angle: heading + Math.PI / 2 };
  };
  const priority = (a: FoeDirection, b: FoeDirection): number => Number(b.kind === "boss" || b.danger) - Number(a.kind === "boss" || a.danger)
    || Number(b.kind === "elite") - Number(a.kind === "elite") || a.serial - b.serial;
  const placed: { group: typeof candidates; point: FoeDirection }[] = [];
  const spacing = Math.max(64, 64 * scale);
  for (const initial of groups) {
    let group = initial, point = direction(group);
    if (!point) continue;
    // Co-located indicators share one counter; never shift a cluster to a false bearing.
    for (let i = 0; i < placed.length;) {
      const q = placed[i]!;
      if (Math.hypot(point.x - q.point.x, point.y - q.point.y) >= spacing) { i++; continue; }
      group = [...group, ...q.group];
      placed.splice(i, 1);
      point = direction(group);
      if (!point) break;
      i = 0;
    }
    if (point) placed.push({ group, point });
  }
  return placed.map(p => p.point).sort(priority);
}

/** HSL colorize: fixed signal hue/saturation, with the source relief in lightness. */
export function colorizeArrowPixels(data: Uint8ClampedArray, hex: string): void {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(...rgb), min = Math.min(...rgb), light = (max + min) / 2, d = max - min;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * light - 1));
  const hue = d === 0 ? 0 : ((max === rgb[0] ? (rgb[1]! - rgb[2]!) / d : max === rgb[1] ? (rgb[2]! - rgb[0]!) / d + 2 : (rgb[0]! - rgb[1]!) / d + 4) + 6) % 6;
  for (let i = 0; i < data.length; i += 4) {
    const luma = (data[i]! * .2126 + data[i + 1]! * .7152 + data[i + 2]! * .0722) / 255;
    // Near-white silver must stay neutral when its relief gets darker.
    if (d < .1) {
      for (let k = 0; k < 3; k++) data[i + k] = rgb[k]! * (.65 + .35 * luma) * 255;
      continue;
    }
    const l = light * (.65 + .35 * luma), c = (1 - Math.abs(2 * l - 1)) * sat;
    const x = c * (1 - Math.abs(hue % 2 - 1)), m = l - c / 2;
    const channels = hue < 1 ? [c, x, 0] : hue < 2 ? [x, c, 0] : hue < 3 ? [0, c, x] : hue < 4 ? [0, x, c] : hue < 5 ? [x, 0, c] : [c, 0, x];
    for (let k = 0; k < 3; k++) data[i + k] = (channels[k]! + m) * 255;
  }
}

export function createOffscreenFoeArrows(overlay: HTMLElement, canvas: HTMLCanvasElement, project: Projector, seat = 0,
  panTo?: (x: number, z: number) => void, shotBottom?: () => number | undefined): Presenter {
  const doc = overlay.ownerDocument, win = doc.defaultView;
  const reducedMotion = win?.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
  const markers: { button: HTMLButtonElement; art: HTMLCanvasElement; count: HTMLSpanElement; point?: FoeDirection; key: string; countValue: number }[] = [];
  const sources = new Map<string, HTMLImageElement>(), tinted = new Map<string, HTMLCanvasElement>();
  const bounds = new Map<HTMLCanvasElement, { left: number; top: number; width: number; height: number }>();
  const tintedArt = (url: string, colour: string): HTMLCanvasElement | null => {
    const key = url + colour, cached = tinted.get(key);
    if (cached) return cached;
    let source = sources.get(url);
    if (!source) { source = doc.createElement("img"); source.src = url; sources.set(url, source); }
    if (!source.complete || !source.naturalWidth) return null;
    const result = doc.createElement("canvas");
    result.width = source.naturalWidth; result.height = source.naturalHeight;
    // This canvas is read on the CPU; avoid a synchronous GPU readback in the match loop.
    const ctx = result.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(source, 0, 0);
    const pixels = ctx.getImageData(0, 0, result.width, result.height);
    let left = result.width, top = result.height, right = 0, bottom = 0;
    for (let y = 0; y < result.height; y++) for (let x = 0; x < result.width; x++) {
      if (pixels.data[(y * result.width + x) * 4 + 3]! < 32) continue;
      left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
    }
    bounds.set(result, { left, top, width: right - left + 1, height: bottom - top + 1 });
    colorizeArrowPixels(pixels.data, colour); ctx.putImageData(pixels, 0, 0);
    tinted.set(key, result);
    return result;
  };
  const makeMarker = (): typeof markers[number] => {
    const button = doc.createElement("button"), art = doc.createElement("canvas"), count = doc.createElement("span");
    button.type = "button"; button.className = "ic-offscreen-foe";
    button.style.cssText = "position:absolute;display:none;background:none;border:0;padding:0;pointer-events:auto;z-index:8;cursor:pointer;transform:translate(-50%,-50%);touch-action:manipulation";
    art.style.cssText = "position:absolute;pointer-events:none;transform-origin:center";
    count.style.cssText = "position:absolute;display:grid;place-items:center;box-sizing:border-box;transform:translate(-50%,-50%);border-radius:50%;background:#101820;border:2px solid #DDB85C;color:#FFF1C6;font:700 20px/1 var(--kit-font-battle,sans-serif);font-variant-numeric:tabular-nums;pointer-events:none";
    art.setAttribute("aria-hidden", "true"); count.setAttribute("aria-hidden", "true");
    button.append(art, count); overlay.append(button);
    const marker = { button, art, count, point: undefined as FoeDirection | undefined, key: "", countValue: -1 };
    button.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); });
    button.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); if (!button.disabled && marker.point) panTo?.(marker.point.worldX, marker.point.worldZ); });
    button.addEventListener("focus", () => { button.style.outline = "2px solid currentColor"; });
    button.addEventListener("blur", () => { button.style.outline = ""; });
    return marker;
  };
  return {
    onEvents() {},
    frame(world, info) {
      const viewport = canvas.getBoundingClientRect(), host = overlay.getBoundingClientRect();
      const panel = (doc.querySelector("#ic-quyet .ic-bq") ?? doc.getElementById("ic-quyet"))?.getBoundingClientRect();
      const words = [...doc.querySelectorAll(".ic-bq__word-float")].map(n => n.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
      const limit = shotBottom?.();
      const bottom = Math.min(viewport.height * 930 / 1080, limit ?? (panel && panel.height > 0 ? panel.top - viewport.top : Infinity),
        ...words.map(r => r.top - viewport.top));
      const directions = offscreenFoeDirections(world, project, viewport.width, viewport.height, bottom, seat, limit !== undefined);
      const size = offscreenArrowSize(viewport.height);
      const dpr = win?.devicePixelRatio ?? 1, url = offscreenArrowArt(size, dpr);
      if (world.phase === "prep") for (const colour of Object.values(OFFSCREEN_FOE_COLOUR)) tintedArt(url, colour);
      const reduced = reducedMotion?.matches ?? false;
      while (markers.length < directions.length) markers.push(makeMarker());
      markers.forEach((marker, i) => {
        const p = directions[i], previous = marker.point; marker.point = p;
        marker.button.style.display = p ? "block" : "none";
        if (!p) return;
        const follow = !!info.local?.survival;
        if (marker.button.disabled !== follow) {
          marker.button.disabled = follow;
          marker.button.style.pointerEvents = follow ? "none" : "auto";
          marker.button.style.cursor = follow ? "default" : "pointer";
        }
        const colour = OFFSCREEN_FOE_COLOUR[p.kind];
        const art = tintedArt(url, colour), key = url + colour + size + dpr;
        if (art && key !== marker.key) {
          // The approved PNGs include transparent padding: fit their visible height, not the square file.
          const { left, top, width: sw, height: sh } = bounds.get(art)!;
          const drawWidth = size * sw / sh;
          const extent = size + 20, x = (extent - drawWidth) / 2;
          marker.art.width = marker.art.height = Math.ceil(extent * dpr);
          const ctx = marker.art.getContext("2d");
          if (ctx) {
            ctx.scale(dpr, dpr); ctx.globalAlpha = .45;
            ctx.filter = p.kind === "normal" ? "blur(4px) brightness(0)" : "blur(4px) brightness(0.9)";
            ctx.drawImage(art, left, top, sw, sh, x, 10, drawWidth, size);
            ctx.globalAlpha = 1; ctx.filter = "brightness(0)";
            // A dark rim keeps the normal silver arrow legible on stone.
            const rim = p.kind === "normal" ? 2 : 1.25, diagonal = rim / Math.SQRT2;
            const offsets = [[-rim, 0], [rim, 0], [0, -rim], [0, rim]];
            if (p.kind === "normal") offsets.push([-diagonal, -diagonal], [-diagonal, diagonal], [diagonal, -diagonal], [diagonal, diagonal]);
            for (const [dx, dy] of offsets)
              ctx.drawImage(art, left, top, sw, sh, x + dx!, 10 + dy!, drawWidth, size);
            ctx.filter = "none"; ctx.drawImage(art, left, top, sw, sh, x, 10, drawWidth, size);
          }
          marker.art.style.width = marker.art.style.height = `${extent}px`;
          marker.art.style.left = marker.art.style.top = "-10px";
          marker.key = key;
        }
        marker.button.style.width = marker.button.style.height = `${size}px`;
        marker.button.style.color = colour;
        marker.button.style.left = `${viewport.left - host.left + p.x}px`;
        marker.button.style.top = `${viewport.top - host.top + p.y}px`;
        marker.art.style.transform = `rotate(${p.angle}rad) scale(${offscreenArrowScale(info.now, p.pulse, reduced)})`;
        marker.button.style.opacity = "0.85";
        const fontSize = Math.max(20, 20 * viewport.height / 1080);
        const badgeSize = counterSize(viewport.height, p.count);
        const tail = size / 2 + badgeSize * .35, heading = p.angle - Math.PI / 2;
        marker.count.style.left = `${size / 2 - Math.cos(heading) * tail}px`;
        marker.count.style.top = `${size / 2 - Math.sin(heading) * tail}px`;
        marker.count.style.width = marker.count.style.height = `${badgeSize}px`;
        marker.count.style.fontSize = `${fontSize}px`;
        // textContent replaces the Text node even when the count has not changed.
        if (marker.countValue !== p.count) {
          marker.count.textContent = String(p.count); marker.countValue = p.count;
        }
        if (!previous || previous.count !== p.count || previous.kind !== p.kind || previous.danger !== p.danger) {
          const label = `${follow ? "Offscreen" : "View offscreen"} ${p.danger ? "attacking " : ""}${p.kind === "normal" ? "beasts" : p.kind === "boss" ? "boss group" : "elite group"}: ${p.count}`;
          marker.button.setAttribute("aria-label", label); marker.button.title = label;
        }
      });
    },
    dispose() { for (const marker of markers) marker.button.remove(); sources.clear(); tinted.clear(); bounds.clear(); },
  };
}
