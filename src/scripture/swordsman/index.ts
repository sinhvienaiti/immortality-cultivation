import { Frames, type Effects } from "./frames.js";
import type { Atlas } from "./motion.js";
import { sceneFile } from "./places";
import { stage, type Picture, type Scene } from "./stage.js";

export type { Atlas };
/** A foe on the page: which one, its kind as 0–1, keys left before its word. */
export interface Foe { readonly id: number; readonly roll: number; readonly left: number }
/** The next trap: keys left until its word is done, and how many the word has. */
export interface Snare { readonly id: number; readonly roll: number; readonly hidden: boolean; readonly keys: number; readonly size: number }
/** What lies at the golden word ahead, counted like a trap. */
export interface Present { readonly id: number; readonly kind: string; readonly keys: number; readonly size: number }
/** Where the speakers' heads are, in page pixels from the canvas corner; the bandit may be out of sight. */
export interface Heads { readonly scale: number; readonly hero: readonly [number, number]; readonly thief: readonly [number, number]; readonly lady: readonly [number, number]; readonly seen: boolean; readonly speed: number; /** The lady is throwing something. */ readonly tossing?: boolean }
export interface Swordsman {
  lock?(): void;
  /** The run is over and nobody sees the road: the next place may be built now. */
  unlock?(): void;
  dispose?(): void;
  reset(seed: number, resuming?: boolean): void;
  key(wordEnd: boolean): void;
  miss(): void;
  word(left: number): void;
  energy(fill: number, flow: number): void;
  /** Foes come from the page's rules instead of the road's own. */
  chase?(on: boolean, foe: Foe | null, trap: Snare | null, metres: number, hunter?: number, gift?: Present | null): void;
  /** The present at the golden word is picked up, or left behind. */
  gift?(won: boolean): void;
  heads?(): Heads | null;
  /** The swordsman has reached the bandit: won for the player, or lost. */
  finale?(won: boolean): void;
  /** The foe strikes back, or the next blow fells it. */
  foe?(phase: "bite" | "won"): void;
  /** The trap is jumped, or it snaps shut and throws him back. */
  trap?(phase: "sprung" | "passed", hidden: boolean): void;
  haste?(on: boolean): void;
  /** Where the next run goes; an unknown place is the pine forest. */
  at?(place: string): void;
  advance?(ms: number): void;
  frame(ms: number, night: boolean): void;
  readonly scene?: boolean;
  still(night: boolean): void;
}

type Module = { Show: new (gl: WebGLRenderingContext, picture: Picture, map: unknown) => Effects };

type Layout = { cells: Record<string, { page?: number }>; preview?: boolean };
type World = { images?: Record<string, string> | string[]; layout?: Layout; layers?: Layout };
/** The people of a place and what lies in the way there: one more page of pictures. */
type Cast = { cells: Record<string, unknown>; images: { sheet: string } };
type Scenery = { Scroll: new (gl: WebGLRenderingContext, images: Record<string, Picture>, layout: Layout & { seed: number; scene: string }) => Scene };
type SceneFactory = (seed: number) => Scene;
type Places = (place: string) => Promise<SceneFactory | undefined>;

/** Unpacked off the main thread: a 4096 sheet handed over as an image holds the keys up for a quarter of a second. */
const picture = async (src: string, premultiplyAlpha: PremultiplyAlpha): Promise<Picture> => {
  if (typeof createImageBitmap === "function") try {
    // Only from a blob is it unpacked elsewhere; from an <img> it is done here and now.
    const response = await fetch(src);
    if (response.ok) return await createImageBitmap(await response.blob(), { premultiplyAlpha, colorSpaceConversion: "none" });
  } catch { /* An <img> may still know it. */ }
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};
const close = (image: Picture) => { if ("close" in image) image.close(); };

async function effects(gl: WebGLRenderingContext, actor: Frames): Promise<Places | undefined> {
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
  const art = await picture(base + (name === "world" ? Object.values(map.world.images as Record<string, string>)[0] : "vfx.png"), "none");
  if (gl.isContextLost()) return;
  // Show keeps its props in actor units. Draw the optional panorama in a
  // separate viewport so its edges never clip to the companion rectangle.
  const world: World | undefined = map.world;
  const show = new Show(gl, art, { ...map, world: { ...world, images: undefined } });
  close(art);
  actor.attach(show);
  const scenery = import.meta.glob<Scenery>("./world/scroll.js")["./world/scroll.js"];
  if (!scenery) return;
  const { Scroll } = await scenery();
  const make = async (place: string, pack: World | undefined, cast?: Cast): Promise<SceneFactory | undefined> => {
    const layout = pack?.layout ?? pack?.layers;
    if (!pack?.images || !layout?.cells || layout.preview) return;
    const images: Record<string, Picture> = {};
    await Promise.all(Object.entries(pack.images).map(async ([cell, file]) => {
      images[Array.isArray(pack.images) ? "sheet" + cell : cell] = await picture(base + file, "premultiply");
    }));
    // Without them the road is emptier, no more.
    const people = cast && await picture(base + cast.images.sheet, "none").catch(() => undefined);
    if (gl.isContextLost() || !images.sheet0 || !Object.keys(layout.cells).length ||
        Object.values(layout.cells).some(cell => !images["sheet" + (cell.page ?? 0)])) return;
    return seed => {
      show.at?.(place, cast && people && { cells: cast.cells, picture: people, width: people.width, height: people.height });
      const scene = new Scroll(gl, images, { ...layout, seed, scene: place });
      // They are on the graphics card now, and a new run in this place reuses them (Scene.renew).
      Object.values(images).forEach(close);
      if (people) close(people);
      return scene;
    };
  };
  const packed: unknown = map.scenes;
  return async place => {
    if (place !== "pine" && Array.isArray(packed) && packed.includes(place)) {
      try {
        const pack = (await read(sceneFile(place))).map;
        const scene = await make(place, pack, pack.cast);
        if (scene) return scene;
      } catch (error) { if (import.meta.env.DEV) console.warn("No " + place, error); }
    }
    return make("pine", world, map.cast);
  };
}

export function swordsman(canvas: HTMLCanvasElement, atlas: Atlas, picture: Picture | Picture[]): Swordsman {
  const { gl, paint } = stage(canvas, picture);
  const actor = new Frames(atlas);
  let started = false;
  let seed = 1904;
  let places: Places | undefined;
  let place = "pine";
  let asked: string | undefined;
  let revision = 0;
  let disposed = false;
  let makeScene: SceneFactory | undefined;
  /** A place that is ready but waits for the run to end. */
  let waiting: SceneFactory | undefined;
  let running = false;
  let scene: Scene | undefined;
  const build = () => {
    if (disposed || gl.isContextLost()) return;
    if (!waiting && scene?.renew) return scene.renew(seed);
    makeScene = waiting ?? makeScene;
    waiting = undefined;
    if (!makeScene) return;
    const next = makeScene(seed);
    scene?.dispose?.();
    scene = next;
  };
  const unavailable = (error: unknown) => { if (import.meta.env.DEV) console.warn("Swordsman effects unavailable", error); };
  const go = () => {
    if (disposed || !places || asked === place || gl.isContextLost()) return;
    const ticket = ++revision;
    waiting = undefined;
    const wanted = asked = place;
    places(wanted).then(value => {
      if (disposed || revision !== ticket || !value || gl.isContextLost()) return;
      waiting = value;
      // The first scenery may come at any time; another never under a run.
      if (!scene || !running) build();
    }).catch(unavailable);
  };
  return {
    get scene() { return !!scene; },
    lock() { running = true; },
    unlock() { running = false; if (waiting) build(); },
    dispose() {
      disposed = true;
      waiting = makeScene = places = undefined;
      scene?.dispose?.();
      scene = undefined;
    },
    at(next) { place = next; go(); },
    reset(next, resuming = false) {
      actor.reset(next);
      seed = next;
      running = resuming;
      if (!scene || !running) build();
    },
    key(wordEnd) { running = true; actor.key(wordEnd); },
    miss() { running = true; actor.miss(); },
    word: left => actor.word(left),
    energy: (fill, flow) => actor.energy(fill, flow),
    advance: ms => actor.advance(ms),
    chase: (on, foe, trap, metres, hunter, gift) => actor.chase(on, foe, trap, metres, hunter, gift),
    gift: won => actor.gift(won),
    heads: () => (scene && canvas.classList.contains("sa-panorama") ? actor.heads() : null),
    finale: won => actor.finale(won),
    trap: (phase, hidden) => actor.trap(phase, hidden),
    foe: phase => actor.foe(phase),
    haste: on => actor.haste(on),
    frame(ms, night) {
      if (!started) {
        started = true;
        void effects(gl, actor).then(value => { places = value; go(); }).catch(unavailable);
      }
      actor.advance(ms);
      paint(actor, night, false, canvas.classList.contains("sa-panorama") ? scene : undefined);
    },
    still: night => paint(actor, night, true, canvas.classList.contains("sa-panorama") ? scene : undefined),
  };
}
