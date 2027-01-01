import type { Target } from "./target.js"
import type { Blow, Effects } from "../frames.js"
import type { Point } from "../motion.js"

export interface VfxMap {
  width: number
  height: number
  cells: Record<string,{x:number; y:number; w:number; h:number; lip?:number; center?:number}>
  target?: Target | null
  starts?: { move:string; tip:Point; grip:Point; next:Point; track?:number[] }[]
  missing: string[]
}
export declare class Show implements Effects {
  constructor(gl: WebGLRenderingContext, picture: TexImageSource, map: VfxMap)
  aim(hit: Point, big: boolean, left: number): void
  strike(blow: Blow): void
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
