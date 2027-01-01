import type { Player } from "./players";

// The enclosing NPC box already accounts for text, scrolling and controls.
// Keep the decoded still until the first complete transparent frame arrives.
export function playPortrait(layer:HTMLElement,id:Extract<Player,"f5"|"f8">) {
  const doc=layer.ownerDocument;
  const view=doc.createElement("canvas");
  [view.width,view.height]=id==="f5"?[548,657]:[560,771];
  const canvas=view.transferControlToOffscreen();
  const worker=new Worker(new URL("../relief/worker.js",import.meta.url),{type:"module"});
  const visibility=()=>worker.postMessage({hidden:doc.hidden});
  function close(){
    worker.onmessage=worker.onerror=null;
    worker.terminate();
    doc.removeEventListener("visibilitychange",visibility);
    view.remove();
    delete layer.dataset.playing;
  }
  worker.onerror=close;
  worker.onmessage=({data})=>{
    if(!data.ready)return close();
    layer.append(view);
    layer.dataset.playing="";
    doc.addEventListener("visibilitychange",visibility);
    visibility();
  };
  const ui=new URL(import.meta.env.BASE_URL+"assets/immortality-cultivation/ui/",doc.baseURI).href;
  try {worker.postMessage({canvas,ui,player:id},[canvas]);} catch {close();}
  return close;
}
