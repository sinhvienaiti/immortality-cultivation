import type { Box } from "./tab-frames";

export type Clip = "a" | "b" | "c" | "vui" | "o1" | "o2" | "o3" | "o4";
export interface Reel {
  width: number;
  height: number;
  bounds: [number, number, number, number];
  clips: Clip[];
  seconds?: Partial<Record<Clip, number>>;
}

export const cast = { shop:"F1", realm:"M9", pace:"F8", pause:"F5", settings:"M10" } as const;
export type Screen = keyof typeof cast;

// Fit the union of all frames. Never chase the moving hand.
export function fitNpc(tab: Exclude<Screen,"settings">, reel: Reel, width: number, height: number, blocked: Box[]): Box | null {
  const [l,t,r,b] = reel.bounds;
  const ratio = (r-l)/(b-t);
  const s = Math.min(width/1920, height/1080);
  const sourceHeight = (b-t)/reel.height * 1080;
  if (tab!=="shop") {
    // Grow up and left from a small set of usable ledges. A caption below
    // a ledge does not constrain it. Never move a button to fit a portrait.
    const gap = 16*s;
    const right = width-(tab==="realm" ? 30 : 90)*s;
    const floor = height-30*s;
    const ledges = [floor];
    if (tab==="realm") {
      for (const o of blocked) {
        if (o.y>height*.28 && o.y<floor && o.x+o.width>width*.7) ledges.push(o.y-gap);
      }
    }
    let best: Box | null = null;
    for (const bottom of ledges) {
      let h = Math.min(sourceHeight*s,bottom-gap);
      for (const o of blocked) {
        if (o.x>=right+gap || o.y>=bottom+gap || o.y+o.height<=0) continue;
        h = Math.min(h,Math.max((right-o.x-o.width-gap)/ratio,bottom-o.y-o.height-gap));
      }
      if (h < 180*s || h<=0 || (best && best.height>=h)) continue;
      best = {x:right-h*ratio,y:bottom-h,width:h*ratio,height:h};
    }
    return best;
  }
  let h = sourceHeight * s * .85;
  for (const o of blocked) {
    const spaceX = width-o.x-o.width-25;
    const spaceY = height-o.y-o.height-25;
    h = Math.min(h, Math.max(spaceX/ratio, spaceY));
  }
  if (h < 180*s || h<=0) return null;
  return { x:width-h*ratio, y:height-h, width:h*ratio, height:h };
}

export function positionNpc(host: HTMLElement, layer: HTMLElement, tab: Exclude<Screen,"settings">, reel: Reel, placed?:()=>void) {
  const doc = host.ownerDocument, win = doc.defaultView!;
  let pending = 0;
  const place = () => {
    pending = 0;
    const area = host.getBoundingClientRect();
    const rects: Box[] = [];
    const add = (r: DOMRect) => {
      if (r.width && r.height && r.right > area.left+area.width*.4-25)
        rects.push({x:r.x-area.x, y:r.y-area.y, width:r.width, height:r.height});
    };
    const controls = "button,input,select,textarea,a,img,kbd,video,[role=tab],[data-keepout],.pi-crest,.ic-shop__detail,.ic-shop__carry";
    const range = doc.createRange();
    function collect(el: Element) {
      if (el===layer || el.matches(".pi-stage,.ic-painting,.ic-shop__sr,[hidden],script,style")) return;
      if (el!==host && el.matches(".pb-light,.pb-here,.ic-content,.ic-menu")) { add(el.getBoundingClientRect()); return; }
      if (el!==host && el.matches(controls)) add(el.getBoundingClientRect());
      for (const node of el.childNodes) {
        if (node.nodeType===1) collect(node as Element);
        else if (node.nodeType===3 && node.textContent?.trim()) {
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) add(r);
        }
      }
    }
    collect(host);
    const box = fitNpc(tab,reel,area.width,area.height,rects);
    layer.hidden = !box;
    if (box) Object.assign(layer.style, { left:box.x+"px",top:box.y+"px",width:box.width+"px",height:box.height+"px" });
    placed?.();
  };
  const schedule = () => { if (!pending) pending = win.requestAnimationFrame(place); };
  const resize = new ResizeObserver(schedule);
  resize.observe(host);
  const changes = new MutationObserver(records => {
    if (records.some(r => !layer.contains(r.target))) schedule();
  });
  changes.observe(host,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:["hidden","class","open"]});
  changes.observe(doc.documentElement,{attributes:true,attributeFilter:["style"]});
  host.addEventListener("scroll",schedule,true);
  doc.fonts?.addEventListener("loadingdone",schedule);
  place();
  return () => {
    changes.disconnect();
    resize.disconnect();
    host.removeEventListener("scroll",schedule,true);
    doc.fonts?.removeEventListener("loadingdone",schedule);
    win.cancelAnimationFrame(pending);
  };
}
