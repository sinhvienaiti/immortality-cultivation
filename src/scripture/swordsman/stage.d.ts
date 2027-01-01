import type { Frames } from "./frames.js";
export interface Scene {
  distance: number;
  paint(front: boolean): void;
}
export type Picture = HTMLImageElement | ImageBitmap;
export declare function stage(canvas: HTMLCanvasElement, image: Picture | Picture[]): {
  gl: WebGLRenderingContext;
  paint(actor: Frames, night: boolean, still?: boolean, scene?: Scene): void;
};
