/** The straw-hat swordsman as the page sees him. Everything behind this file may change; this may not. */
import { Figure, type Atlas } from "./figure.js";
import { stage } from "./stage.js";

export type { Atlas };
export interface Swordsman {
  /** A right key: the next blow. `wordEnd`: the finishing blow. */
  key(wordEnd: boolean): void;
  /** A wrong key: paper at his head. */
  miss(): void;
  /** Moves on `ms` and paints. */
  frame(ms: number, night: boolean): void;
  /** Paints without moving, for reduced motion and after a resize. */
  still(night: boolean): void;
}

/** Throws without WebGL. The world is 960 by 680 units, his feet 16 above the lower edge, in the middle. */
export function swordsman(canvas: HTMLCanvasElement, atlas: Atlas, picture: HTMLImageElement | ImageBitmap): Swordsman {
  const paint = stage(canvas, picture);
  const figure = new Figure(atlas);
  return {
    key: (wordEnd) => figure.m.key(wordEnd),
    miss: () => figure.m.miss(),
    frame: (ms, night) => paint(figure.step(ms, night)),
    still: (night) => paint(figure.draw(night)),
  };
}
