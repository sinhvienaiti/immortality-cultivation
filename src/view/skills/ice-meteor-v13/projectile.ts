/**
 * What falls on the 40 rain strikes. The cast owns strikes, launches, contacts and the lotuses; a look only draws the
 * body between them, and its own part of the contact if it has one. `meteorLook` is v13's ice meteor and the default; the
 * game plays `lotusLook` (lotus-rain.ts, approved v16s1). Another look is another factory, IceMeteorCast's seventh argument.
 */
import type * as T from "three";
import type { WinterArt } from "./art";
import { Drift, type Fall } from "./flight";
import type { Lotus } from "./lotus";
import type { LotusLight } from "./lotus-light";

export interface ProjectileLook {
  /** Share of loose light and snow: 1, less in reduced motion. May change during a cast. */
  gain:number;
  /** Seconds the body is still drawn after its contact; −Infinity: `draw` is never called, the look draws in `travel`. */
  readonly linger:number;
  /** One body in the air at `t` (s from the cast), from its launch until `linger` after its contact. The cast has
   * emptied every WinterArt batch of the frame; stamp into them, or into meshes of your own. */
  draw(d:Fall,t:number):void;
  /** Once a frame before any `draw`, for looks that keep their own meshes. */
  begin?(t:number):void;
  /** At the cast, once per rain strike in launch order. The look may move `d.from` (then call `d.setup()`). */
  prepare?(k:number,d:Fall,flower:Lotus):void;
  /** Every rain strike `k` on every frame of the cast, before its launch and after its contact too. */
  travel?(k:number,t:number):void;
  /** `ownContact`: the look draws the front and the print of a contact itself and snow falls from the cast on; the shared impact
   * keeps its puffs and stones. `shatter`: strike `k`, `age` s after its contact, `cool` 1 → 0 as the ground forgets. */
  readonly ownContact?:boolean;
  shatter?(k:number,age:number,cool:number):void;
  /** Once a frame after every `travel` and `shatter`. */
  flush?(t:number):void;
  /** 0–2: how hard strike `k` lands; the camera answers by it. */
  rank?(k:number):number;
  /** The cast ended or was taken back: draw nothing until the next `draw`. */
  clear?():void;
  /** Only what the look made itself; the art's batches go with the art. */
  dispose?():void;
}
/** `root` is the cast's space, moved but never turned or scaled. Add a look's own meshes there: they are linked before the match. */
export type ProjectileLookFactory=(art:WinterArt,root:T.Object3D,camera:T.Camera,gain:number,light:LotusLight|null)=>ProjectileLook;

/** The approved ice meteor (v13). */
export const meteorLook:ProjectileLookFactory=(art,_root,camera,gain)=>{
  const drift=new Drift(art,camera,false,gain);
  return {
    get gain() { return drift.gain; }, set gain(v:number) { drift.gain=v; },
    linger:.14,
    draw(d,t) { drift.travel(d,t,false); },
  };
};
