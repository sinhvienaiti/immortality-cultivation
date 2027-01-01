import type { Target } from "./target.js"
import type { Blow, Effects } from "../frames.js"
import type { Point } from "../motion.js"

export interface VfxMap {
  width: number
  height: number
  cells: Record<string,{x:number; y:number; w:number; h:number; lip?:number; center?:number}>
  target?: Target | null
  starts?: { end:Point; guard:Point; base?:number; peak?:number; carry?:boolean; tip?:Point; grip?:Point; next?:Point }[]
  missing: string[]
}
export declare class Show implements Effects {
  constructor(gl: WebGLRenderingContext, picture: TexImageSource, map: VfxMap)
  aim(hit: Point, big: boolean, left: number): void
  strike(blow: Pick<Blow,"contact"|"path"|"hit"|"angle"|"big"|"gap"> & Partial<Blow> & {seed?:number}): void
  miss(): void
  rest(seated: boolean): void
  energy(fill: number, flow: number): void
  step(ms: number): void
  back(night: boolean): void
  front(night: boolean): void
  readonly hold: number
  mask: number
  dispose(): void
}
