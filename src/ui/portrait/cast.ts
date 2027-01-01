import { f9 } from "./f9";
import type { Sheet } from "../paper-ink";
import type { Rig } from "./rig";

export function rigFor(sheet:Sheet) {
  return sheet==="goals" ? f9 : undefined;
}

export function stillPortrait(doc:Document, ui:string, rig:Rig) {
  const image=doc.createElement("img");
  image.src=ui+"cast/"+rig.id+"-still.webp";
  image.alt="";
  const unit=" * min(1dvh, .5625vw) / 10.8)";
  image.style.cssText=`position:absolute;pointer-events:none;max-width:none;
    left:calc(50% + ${rig.centre-960}${unit};top:calc(50% - 461${unit};
    width:calc(${.88*rig.width}${unit};translate:-50% 0;scale:${rig.mirror?-1:1} 1;
    filter:sepia(.06) saturate(.94)`;
  return image;
}
