import type { Target } from "./target.js"
import type { Blow, Effects } from "../frames.js"
import type { Point } from "../motion.js"

export interface VfxMap {
  width: number
  height: number
  cells: Record<string,{x:number; y:number; w:number; h:number; lip?:number; center?:number}>
  target?: Target | null
  world?: {
    seed?: number
    material?: string
    images?: Record<string, TexImageSource>
    layers?: {seed?:number; inset?:boolean; cells:Record<string,{
      x:number; y:number; w:number; h:number; foot?:number; page?:number
    }>}
  }
  starts?: { end:Point; guard:Point; base?:number; peak?:number; carry?:boolean; tip?:Point; grip?:Point; next?:Point }[]
  missing: string[]
}
export interface Road { readonly wall: number; readonly distance: number }
export declare class Show implements Effects {
  constructor(gl: WebGLRenderingContext, picture: TexImageSource, map: VfxMap)
  aim(hit: Point, big: boolean, left: number, plan?: {kind:string; lane:"low"|"high"; eta:number; material?:string}): void
  run(speed: number, pace: "idle"|"walk"|"run"|"sprint"): void
  travel(px: number): void
  chasing(on: boolean, foe: {id:number; roll:number; left:number} | null, trap: {id:number; roll:number; hidden:boolean; keys:number; size:number} | null, metres?: number, flee?: boolean): void
  stumble(): void
  behind(lag: number): void
  finale(ms?: number, hero?: number, tall?: number): void
  trap(phase: "sprung" | "passed", hidden: boolean): void
  bite(): void
  slay(): void
  haste(on: boolean): void
  readonly road: Road
  span(wide: number, left: number, right: number, page?: boolean): void
  fall(): void
  leap(blow: Blow): void
  material?: string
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
