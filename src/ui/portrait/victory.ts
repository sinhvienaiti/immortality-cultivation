import { hero } from "../moon-lake/hero";
import { behind, over, type Tail } from "../moon-lake/wind";
import type { Rig } from "./rig";

// The same pins, guides and arm planes as Character, in unmirrored paint
// coordinates. Negative turns lift the train out to screen right.
const lift:Record<string,number>={
  blue:1.24, ivory:1.28, knot:-.72, train:-1.85, left:-1.88, right:.86,
  lining:.86, hair1:-1.65, hair2:-1.85, hair3:-1.96, hair4:-2.08,
  wisp:-1.58, sash:-.94, belt:-.8, tassel:-.8,
};
function panel(part:Tail,front:boolean) {
  return {cut:{...part,lift:lift[part.name]},front};
}

export const victory:Rig={
  id:"victory", width:470, centre:1490, mirror:true, gain:.69, speed:1,
  insetY:40,
  body:{
    ...hero, scale:.88,
    // Opaque bounds of the body plane, including the contact shadow.
    spans:[[165,290],[154,299],[113,330],[116,337],[107,380],[116,449],
           [156,454],[132,305],[118,288],[106,286],[62,339],[59,334]],
  },
  lips:[246,164,263,164],
  eyes:[[237,134,11,6.5,.09],[272,134,10.5,6.4,-.12]],
  locks:[],
  panels:[...behind.map(p=>panel(p,false)),...over.map(p=>panel(p,true))],
};
