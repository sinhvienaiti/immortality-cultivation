import { Frames, type Effects } from "./frames.js";
import type { Atlas } from "./motion.js";
import { stage, type Picture, type Scene } from "./stage.js";

export type { Atlas };
/** A foe on the page: which one, its kind as 0–1, keys left before its word. */
export interface Foe { readonly id: number; readonly roll: number; readonly left: number }
/** The next trap: keys left until its word is done, and how many the word has. */
export interface Snare { readonly id: number; readonly roll: number; readonly hidden: boolean; readonly keys: number; readonly size: number }
export interface Swordsman {
  reset(seed: number): void;
  key(wordEnd: boolean): void;
  miss(): void;
  word(left: number): void;
  energy(fill: number, flow: number): void;
  /** Foes come from the page's rules instead of the road's own. */
  chase?(on: boolean, foe: Foe | null, trap: Snare | null, metres: number, hunter?: number): void;
  /** The swordsman has reached the bandit: won for the player, or lost. */
  finale?(won: boolean): void;
  /** The foe strikes back, or the next blow fells it. */
  foe?(phase: "bite" | "won"): void;
  /** The trap is jumped, or it snaps shut and throws him back. */
  trap?(phase: "sprung" | "passed", hidden: boolean): void;
  haste?(on: boolean): void;
  advance?(ms: number): void;
  frame(ms: number, night: boolean): void;
  readonly scene?: boolean;
  still(night: boolean): void;
}

type Module = { Show: new (gl: WebGLRenderingContext, picture: HTMLImageElement, map: unknown) => Effects };

type Layout = { cells: Record<string, { page?: number }>; preview?: boolean };
type World = { images?: Record<string, string> | string[]; layout?: Layout; layers?: Layout };
type Scenery = { Scroll: new (gl: WebGLRenderingContext, images: Record<string, HTMLImageElement>, layout: Layout & { seed: number }) => Scene };
type SceneFactory = (seed: number) => Scene;

async function effects(gl: WebGLRenderingContext, actor: Frames): Promise<SceneFactory | undefined> {
  // A lazy glob becomes an empty map in builds without lane B.
  const load = import.meta.glob<Module>("./vfx/show.js")["./vfx/show.js"];
  if (!load) return;
  const base = import.meta.env.BASE_URL + "assets/scripture/swordsman/";
  const read = async (name: string) => {
    const response = await fetch(base + name + ".json");
    if (!response.ok) throw new Error("Missing " + name);
    return { name, map: await response.json() };
  };
  // The forest pack holds the strike art too. Without it, use the strike art alone.
  const [{ Show }, { name, map }] = await Promise.all([load(), read("world").catch(() => read("vfx"))]);
  const picture = new Image();
  picture.src = base + name + ".png";
  await picture.decode();
  if (gl.isContextLost()) return;
  // Show keeps its props in actor units. Draw the optional panorama in a
  // separate viewport so its edges never clip to the companion rectangle.
  const world: World | undefined = map.world;
  actor.attach(new Show(gl, picture, { ...map, world: { ...world, images: undefined } }));
  const scenery = import.meta.glob<Scenery>("./world/scroll.js")["./world/scroll.js"];
  const layout = world?.layout ?? world?.layers;
  if (!scenery || !world?.images || !layout?.cells || layout.preview) return;
  const images: Record<string, HTMLImageElement> = {};
  const { Scroll } = await scenery();
  await Promise.all(Object.entries(world.images).map(async ([cell, file]) => {
    const layer = new Image();
    layer.src = new URL(file, picture.src).href;
    await layer.decode();
    images[Array.isArray(world.images) ? "sheet" + cell : cell] = layer;
  }));
  if (gl.isContextLost() || !images.sheet0 || !Object.keys(layout.cells).length ||
      Object.values(layout.cells).some(cell => !images["sheet" + (cell.page ?? 0)])) return;
  return seed => new Scroll(gl, images, { ...layout, seed });
}

export function swordsman(canvas: HTMLCanvasElement, atlas: Atlas, picture: Picture | Picture[]): Swordsman {
  const { gl, paint } = stage(canvas, picture);
  const actor = new Frames(atlas);
  let started = false;
  let seed = 1904;
  let makeScene: SceneFactory | undefined;
  let scene: Scene | undefined;
  return {
    get scene() { return !!scene; },
    reset(next) {
      actor.reset(next);
      seed = next;
      if (makeScene) {
        scene?.dispose?.();
        scene = makeScene(seed);
      }
    },
    key: wordEnd => actor.key(wordEnd),
    miss: () => actor.miss(),
    word: left => actor.word(left),
    energy: (fill, flow) => actor.energy(fill, flow),
    advance: ms => actor.advance(ms),
    chase: (on, foe, trap, metres, hunter) => actor.chase(on, foe, trap, metres, hunter),
    finale: won => actor.finale(won),
    trap: (phase, hidden) => actor.trap(phase, hidden),
    foe: phase => actor.foe(phase),
    haste: on => actor.haste(on),
    frame(ms, night) {
      if (!started) {
        started = true;
        void effects(gl, actor).then(value => {
          scene = value?.(seed);
          makeScene = value;
        }).catch(error => {
          if (import.meta.env.DEV) console.warn("Swordsman effects unavailable", error);
        });
      }
      actor.advance(ms);
      paint(actor, night, false, canvas.classList.contains("sa-panorama") ? scene : undefined);
    },
    still: night => paint(actor, night, true, canvas.classList.contains("sa-panorama") ? scene : undefined),
  };
}
