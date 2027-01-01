import type { Skeleton } from "./body";
import { piece, type Tail } from "./motion";

// Master gain in xa338 units. Local multipliers describe exposure to the wind.
export const windLevel = 1;
type Quad = Tail["crop"];
export interface Panel {
  name: string;
  mask: number[]; // polygon in the cropped painting, before reflection
  spine: Quad;
  mass: number;
  guides?: 2|3;
  reach: number;
  roll: number;
  // Signed pixels of lining to extend under the foreground, from the cut.
  lining: number;
  front?: boolean;
  // x at the root, x at the tip and signed width of the pinned side seam.
  seam?: [number,number,number];
}
export interface Rig {
  id: string;
  width: number;
  centre: number;
  mirror?: boolean;
  speed: number;
  gain: number;
  body: Skeleton;
  lips:[number,number,number,number];
  // Each lid has its own centre, half-width, half-height and slope.
  eyes: [number,number,number,number,number][];
  locks: Quad[];
  insetY?: number;
  panels: (Panel | { cut: Tail; front: boolean; seam?: never })[];
}
export const height = 1112;
export const lidSize = 48;

function masked(p:Panel,i:number,width:number) {
  const xs=p.mask.filter((_,j)=>!(j%2)), ys=p.mask.filter((_,j)=>j%2);
  const l=Math.max(0,Math.min(...xs)+Math.min(0,p.lining)-2);
  const r=Math.min(width,Math.max(...xs)+Math.max(0,p.lining)+2);
  const top=Math.min(...ys)-2, w=r-l, h=Math.max(...ys)-top+2;
  const section=piece(p.name,[l,top,w,h],0,0,p.spine,p.reach,
    .06+.29*p.mass,.22+.24*p.mass,1.67*i,p.roll);
  section.guides=p.guides;
  return section;
}

// The same layout packs both the offline alpha masks and the GPU mesh.
export function layout(rig: Rig) {
  let x=0, y=height+2*lidSize+4, next=y;
  const parts=rig.panels.map((p,i)=>{
    const section="cut" in p ? {...p.cut} : masked(p,i,rig.width);
    const [,,w,h]=section.crop;
    if (x+w>rig.width) { x=0; y=next; }
    section.atlas=[x,y];
    x+=w+3;
    next=Math.max(next,y+h+3);
    return section;
  });
  return {parts,height:next};
}
