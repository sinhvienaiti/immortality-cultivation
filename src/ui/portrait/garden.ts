import { motionReduced } from "../skin";
import { stillPortrait } from "./cast";
import { f3 } from "./f3";

export function mountHerbalist(root: HTMLElement) {
  const doc=root.ownerDocument, win=doc.defaultView!;
  const ui=import.meta.env.BASE_URL+"assets/immortality-cultivation/ui/";
  const surface=doc.createElement("div");
  surface.setAttribute("aria-hidden","true");
  surface.className="garden-portrait";
  root.append(surface);
  let worker:Worker|undefined;
  const visibility=()=>worker?.postMessage({hidden:doc.hidden});
  function stop() {
    if(worker) {
      worker.onmessage=worker.onerror=null;
      worker.terminate();
      worker=undefined;
    }
    doc.removeEventListener("visibilitychange",visibility);
    surface.replaceChildren();
  }
  function still() {
    stop();
    surface.append(stillPortrait(doc,ui,f3));
  }
  const narrow=win.matchMedia?.("(aspect-ratio < 4/3)");
  function refresh() {
    if(narrow?.matches) return stop();
    still();
    if(motionReduced(doc.documentElement)) return;
    try {
      const view=doc.createElement("canvas");
      view.width=640;
      view.style.left=`calc(50% + ${f3.centre-960} * min(1dvh, .5625vw) / 10.8)`;
      view.height=1080;
      const canvas=view.transferControlToOffscreen();
      worker=new Worker(new URL("../relief/worker.js",import.meta.url),{type:"module"});
      worker.onerror=still;
      worker.onmessage=({data})=>{
        if(!data.ready) return still();
        surface.replaceChildren(view);
        doc.addEventListener("visibilitychange",visibility);
        visibility();
      };
      worker.postMessage({canvas,ui:new URL(ui,doc.baseURI).href,rig:f3},[canvas]);
    } catch { still(); }
  }
  const observer=new win.MutationObserver(refresh);
  observer.observe(doc.documentElement,{attributes:true,attributeFilter:["data-motion"]});
  narrow?.addEventListener("change",refresh);
  refresh();
  return ()=>{ narrow?.removeEventListener("change",refresh); observer.disconnect(); stop(); surface.remove(); };
}
