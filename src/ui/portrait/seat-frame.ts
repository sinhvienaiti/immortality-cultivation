import { positionNpc } from "../npc-layout";
import { m9 } from "./m9";
import { m10 } from "./m10";

export function seatFor(sheet:string) {
  return sheet==="realm" ? m9 : sheet==="settings" ? m10 : undefined;
}

// Use the same DOM frame for the poster and the live mesh. The background
// canvas uses object-fit:cover, so convert the frame to its visible clip space.
export function seatFrame(host:HTMLElement, rig:typeof m9|typeof m10, ui:string, update:(box:number[])=>void) {
  const doc=host.ownerDocument;
  const frame=doc.createElement("div");
  frame.className="pi-npc";
  frame.setAttribute("aria-hidden","true");
  frame.dataset.id=host.dataset.npc=rig.id.toUpperCase();
  frame.style.aspectRatio=rig.width+"/"+rig.height;
  const still=doc.createElement("img");
  still.alt="";
  still.style.width="100%";
  still.src=ui+"cast/"+rig.id+"-still.webp";
  frame.append(still);
  host.append(frame);

  function place() {
    const area=host.getBoundingClientRect(), r=frame.getBoundingClientRect();
    const s=Math.max(area.width/1920,area.height/1080);
    if(!s||!r.width) return update([0,0,0,0]);
    const x=(rig.mirror?r.right:r.left)-area.left-area.width/2;
    const y=area.height/2-r.top+area.top;
    update([x/(960*s),y/(540*s),(rig.mirror?-1:1)*r.width/(rig.width*960*s),-r.height/(rig.height*540*s)]);
  }
  const resize=typeof ResizeObserver==="undefined" ? null : new ResizeObserver(place);
  const release=rig.id==="m9" && resize ? positionNpc(host,frame,"realm",{
    width:rig.width,height:1620,bounds:[0,0,rig.width,rig.height],clips:[],
  },place) : undefined;
  resize?.observe(host);
  resize?.observe(frame);
  place();
  return {
    ready(){ still.remove(); },
    fallback(){ frame.append(still); },
    close(){
      resize?.disconnect();
      release?.();
      // Clearing src after ready() detaches the poster makes Blink retain it
      // via ViewportChangeListener. Cancel only while it is in the frame.
      if(still.parentNode===frame) still.removeAttribute("src");
      frame.remove();
      delete host.dataset.npc;
    },
  };
}
