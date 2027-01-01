import { Frames, type Effects } from "./frames.js";
import type { Atlas } from "./motion.js";
import { stage, type Picture } from "./stage.js";

export type { Atlas };
export interface Swordsman {
  reset(seed: number): void;
  key(wordEnd: boolean): void;
  miss(): void;
  word(left: number): void;
  energy(fill: number, flow: number): void;
  frame(ms: number, night: boolean): void;
  still(night: boolean): void;
}

type Module = { Show: new (gl: WebGLRenderingContext, picture: HTMLImageElement, map: unknown) => Effects };

async function effects(gl: WebGLRenderingContext, actor: Frames): Promise<void> {
  // A lazy glob becomes an empty map in builds without lane B.
  const load = import.meta.glob<Module>("./vfx/show.js")["./vfx/show.js"];
  if (!load) return;
  const base = import.meta.env.BASE_URL + "assets/scripture/swordsman/vfx.";
  const picture = new Image();
  picture.src = base + "png";
  const [{ Show }, map] = await Promise.all([
    load(), fetch(base + "json").then(r => r.json()), picture.decode(),
  ]);
  if (!gl.isContextLost()) actor.attach(new Show(gl, picture, map));
}

export function swordsman(canvas: HTMLCanvasElement, atlas: Atlas, picture: Picture | Picture[]): Swordsman {
  const { gl, paint } = stage(canvas, picture);
  const actor = new Frames(atlas);
  let started = false;
  return {
    reset: seed => actor.reset(seed),
    key: wordEnd => actor.key(wordEnd),
    miss: () => actor.miss(),
    word: left => actor.word(left),
    energy: (fill, flow) => actor.energy(fill, flow),
    frame(ms, night) {
      if (!started) {
        started = true;
        void effects(gl, actor).catch(error => {
          if (import.meta.env.DEV) console.warn("Swordsman effects unavailable", error);
        });
      }
      actor.advance(ms);
      paint(actor, night);
    },
    still: night => paint(actor, night, true),
  };
}
