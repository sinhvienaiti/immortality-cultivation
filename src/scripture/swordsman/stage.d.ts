import type { Frames } from "./frames.js";
export interface Scene {
  distance: number;
  hero?: [number, number];
  dispose?(): void;
  /** A new run in the same place, on the pictures already loaded. */
  renew?(seed: number): void;
  paint(front: boolean): void;
}
export type Picture = HTMLImageElement | ImageBitmap;
export declare function stage(canvas: HTMLCanvasElement, image: Picture | Picture[]): {
  gl: WebGLRenderingContext;
  paint(actor: Frames, night: boolean, still?: boolean, scene?: Scene): void;
};
