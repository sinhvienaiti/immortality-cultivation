/**
 * Measurements for the `?debug=1` handle (`window.__ic`, app.ts) that Lane 7's
 * browser scenarios read: where the field, the gates, the sky entries, the
 * heart and every beast land on screen as the view draws them (ic-camera-frame,
 * canon D48: flyers and edge bodies are drawn where actors.ts puts them, so
 * this projects `actors.locate`, not the sim position), the drawn size of each
 * beast and of the player (ic-scale, canon §21.1), and percentiles of the
 * frame and key timings (ic-perf, ic-hitstop-keys). Reads only; never writes
 * the world.
 * Owner: integration (LANES.md).
 */
import { TextureUtils, type Texture, type Object3D, type Mesh, type ShaderMaterial, type WebGLRenderTarget } from "three";
import type { ScreenPoint } from "./contracts";
import type { LocalState, World } from "../content/types";
import { uToM } from "../sim/fixed";
import { drawSize, FLY_DRAW_M, type ActorsView, type Point3 } from "../view/actors";
import { CROWD_LOOKS } from "../view/crowd";
import { PLAYER_LOOK } from "../view/player-view";
import type { Renderer3D } from "../view/renderer";

export { mean, percentile, pushCapped } from "./metrics";

export interface ScreenXY {
  readonly x: number;
  readonly y: number;
}

export interface FrameReport {
  /** Viewport, CSS px; `band` is the top of the Bàn Quyết band (the field must stay above it). */
  readonly width: number;
  readonly height: number;
  readonly band: number;
  /** Field corners, gates, sky entries (at the flyers' drawn height), the heart. */
  readonly points: Readonly<Record<string, ScreenXY>>;
  /** Names of points outside [0, width] × [0, band]. */
  readonly outside: readonly string[];
  /** Live beasts and how many have their drawn base or top outside that box. */
  readonly beasts: number;
  readonly beastsOut: readonly { readonly slot: number; readonly serial: number; readonly species: string; readonly base: ScreenXY; readonly top: ScreenXY }[];
}

const inside = (point: ScreenXY, width: number, band: number): boolean => point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= band;

/** ic-camera-frame: projects the field's landmarks and every live beast's drawn base and top (canon D48). */
export function frameReport(renderer: Renderer3D, actors: ActorsView, world: World, width: number, height: number, band: number): FrameReport {
  const out: ScreenPoint = { x: 0, y: 0, visible: false };
  const project = (x: number, y: number, z: number): ScreenXY => {
    renderer.project(x, y, z, out);
    return { x: Math.round(out.x * 10) / 10, y: Math.round(out.y * 10) / 10 };
  };
  const field = world.stage.field;
  const points: Record<string, ScreenXY> = {};
  points["corner-nw"] = project(field.minXMm / 1000, 0, field.minZMm / 1000);
  points["corner-ne"] = project(field.maxXMm / 1000, 0, field.minZMm / 1000);
  points["corner-sw"] = project(field.minXMm / 1000, 0, field.maxZMm / 1000);
  points["corner-se"] = project(field.maxXMm / 1000, 0, field.maxZMm / 1000);
  for (const gate of field.gates) points["gate-" + gate.id] = project(gate.at.xMm / 1000, 0, gate.at.zMm / 1000);
  field.skyEntries.forEach((entry, k) => (points["sky-" + k] = project(entry.xMm / 1000, FLY_DRAW_M, entry.zMm / 1000)));
  points["heart"] = project(0, 0, 0);
  const outside = Object.entries(points)
    .filter(([, point]) => !inside(point, width, band))
    .map(([name]) => name);
  const p: Point3 = { x: 0, y: 0, z: 0 };
  let beasts = 0;
  const beastsOut: FrameReport["beastsOut"][number][] = [];
  for (const beast of world.beasts.list) {
    if (!beast.alive) continue;
    beasts += 1;
    if (!actors.locate(beast.slot, beast.serial, "base", p)) continue;
    const base = project(p.x, p.y, p.z);
    actors.locate(beast.slot, beast.serial, "top", p);
    const top = project(p.x, p.y, p.z);
    if (!inside(base, width, band) || !inside(top, width, band)) beastsOut.push({ slot: beast.slot, serial: beast.serial, species: beast.species, base, top });
  }
  return { width, height, band, points, outside, beasts, beastsOut };
}

export interface FoeSize {
  readonly species: string;
  readonly tier: string;
  readonly elite: boolean;
  readonly general: boolean;
  /** Drawn height (base to top) and width on screen, CSS px. */
  readonly px: number;
  readonly widthPx: number;
  /** Ground distance to the heart, m. */
  readonly distM: number;
}

/** ic-scale (canon §21.1 sizes at 1080p): every live beast as drawn, and the player (species "player"). */
export function foeSizes(renderer: Renderer3D, actors: ActorsView, world: World, local: LocalState): FoeSize[] {
  const a: ScreenPoint = { x: 0, y: 0, visible: false };
  const b: ScreenPoint = { x: 0, y: 0, visible: false };
  const c: ScreenPoint = { x: 0, y: 0, visible: false };
  const base: Point3 = { x: 0, y: 0, z: 0 };
  const top: Point3 = { x: 0, y: 0, z: 0 };
  const sizes: FoeSize[] = [];
  for (const beast of world.beasts.list) {
    if (!beast.alive || !actors.locate(beast.slot, beast.serial, "base", base) || !actors.locate(beast.slot, beast.serial, "top", top)) continue;
    renderer.project(base.x, base.y, base.z, a);
    renderer.project(top.x, top.y, top.z, b);
    const look = CROWD_LOOKS[beast.species];
    const half = (Math.max(look.sizeM[0], look.sizeM[2]) * drawSize(beast)) / 2;
    renderer.project(base.x + half, base.y, base.z, c);
    sizes.push({
      species: beast.species,
      tier: beast.tier,
      elite: beast.elite !== null,
      general: beast.general,
      px: Math.abs(a.y - b.y),
      widthPx: Math.abs(c.x - a.x) * 2,
      distM: Math.hypot(base.x, base.z),
    });
  }
  const px = uToM(local.x);
  const pz = uToM(local.z);
  renderer.project(px, 0, pz, a);
  renderer.project(px, PLAYER_LOOK.heightM, pz, b);
  renderer.project(px + PLAYER_LOOK.radiusM, 0, pz, c);
  sizes.push({ species: "player", tier: "player", elite: false, general: false, px: Math.abs(a.y - b.y), widthPx: Math.abs(c.x - a.x) * 2, distM: Math.hypot(px, pz) });
  return sizes;
}

interface TextureRow {
  name: string;
  url: string;
  width: number;
  height: number;
  format: number;
  type: number;
  mipmaps: boolean;
  bytes: number;
  module: string;
  kind: "map" | "uniform" | "renderTarget";
}

/** One estimate per source. The capture can join live GL allocations by identity
 * without mutating Three's property cache or serializing native objects. */
export function textureAudit(scene: Object3D, renderer?: Pick<Renderer3D, "stage">): TextureRow[] {
  const rows = new Map<string, TextureRow>();
  const handles = Symbol.for("ic.textureHandles");
  const properties = renderer?.stage.renderer?.properties;
  function visit(value: unknown, module: string, slot: string, kind: TextureRow["kind"]): void {
    const target = value as WebGLRenderTarget | undefined;
    if (target?.isRenderTarget) {
      target.textures.forEach((t, i) => visit(t, module, slot + "." + i, "renderTarget"));
      if (target.depthTexture) visit(target.depthTexture, module, slot + ".depth", "renderTarget");
      return;
    }
    const t = value as Texture | undefined;
    if (!t?.isTexture) return;
    const { uuid, data } = t.source;
    let row = rows.get(uuid);
    if (!row) {
      const image = Array.isArray(data) ? data[0] : data;
      const width = image?.videoWidth || image?.width || 0;
      const height = image?.videoHeight || image?.height || 0;
      const mipmaps = t.generateMipmaps || (t.mipmaps?.length ?? 0) > 1;
      let base: number;
      try { base = TextureUtils.getByteLength(width, height, t.format, t.type); }
      catch { base = width * height * 4; } // Depth/stencil formats outside TextureUtils.
      const url = image?.currentSrc || image?.src || t.userData.url || t.userData.src || t.userData.sourceUrl || "";
      row = { name: t.name || slot, url: String(url), width, height, format: t.format, type: t.type,
        mipmaps, bytes: Math.round(base * (mipmaps ? 4 / 3 : 1)), module,
        kind: t.isRenderTargetTexture ? "renderTarget" : kind };
      Object.defineProperty(row, handles, { value: new Set<WebGLTexture>() });
      rows.set(uuid, row);
    }
    if (properties?.has(t)) {
      const gl = (properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture;
      if (gl) Reflect.get(row, handles).add(gl);
    }
  }
  scene.traverse(object => {
    const material = (object as Mesh).material;
    if (!material) return;
    const path: string[] = [];
    for (let p: Object3D | null = object; p; p = p.parent) if (p.name) path.unshift(p.name);
    for (const mat of Array.isArray(material) ? material : [material]) {
      const module = path.join("/") || mat.name || object.type;
      for (const [slot, value] of Object.entries(mat)) visit(value, module, slot, "map");
      for (const [slot, uniform] of Object.entries((mat as ShaderMaterial).uniforms ?? {})) {
        visit(uniform.value, module, slot, "uniform");
      }
    }
  });
  const composer = renderer?.stage.composer;
  if (composer) {
    visit(composer.readBuffer, "composer", "readBuffer", "renderTarget");
    visit(composer.writeBuffer, "composer", "writeBuffer", "renderTarget");
    for (const pass of composer.passes) {
      for (const [key, value] of Object.entries(pass)) {
        const inspect = (v: unknown, slot: string) => {
          if ((v as WebGLRenderTarget | null)?.isRenderTarget) visit(v, pass.constructor.name, slot, "renderTarget");
        };
        if (Array.isArray(value)) value.forEach((v, i) => inspect(v, key + "." + i));
        else inspect(value, key);
      }
    }
  }
  return [...rows.values()].sort((a, b) => b.bytes - a.bytes);
}
