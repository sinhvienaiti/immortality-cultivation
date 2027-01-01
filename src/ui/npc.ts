import { playPortrait } from "./portrait/player-stage";
import { cast, positionNpc, type Reel, type Screen } from "./npc-layout";
import { playReel } from "./npc-video";

const reactions = new WeakMap<Document,{tab:Screen; react:()=>void}>();
export function npcReaction(doc: Document, tab: Screen) {
  const actor = reactions.get(doc);
  if (actor?.tab===tab) actor.react();
}

export function mountNpc(host: HTMLElement, tab: Screen, live: boolean) {
  const id = cast[tab], doc = host.ownerDocument, win = doc.defaultView;
  if (!win?.fetch) return;
  const controller = new AbortController();
  const {signal} = controller;
  const folder = new URL(import.meta.env.BASE_URL+"assets/npc-clips/",doc.baseURI);
  const animated = id==="F1" || id==="M10";
  let pending = false, launch = 0;
  let stopPortrait: (()=>void) | undefined;
  let player: ReturnType<typeof playReel> | undefined;
  let stopLayout: (()=>void) | undefined;
  const actor = {tab,react() { if (player) player.react(); else pending=true; }};
  reactions.set(doc,actor);
  const layer = doc.createElement("div");
  layer.className="pi-npc";
  layer.setAttribute("aria-hidden","true");
  const poster = doc.createElement("img");
  poster.alt="";
  layer.append(poster);
  // Reserve the final layout before the first paint, even on a slow connection.
  host.dataset.npc=id;
  // Removing src can leave decode() pending indefinitely. Let load() finish
  // on close so the pending operation no longer owns the sheet or abort stack.
  const closed = new Promise<void>(resolve => {
    signal.addEventListener("abort", () => resolve(), {once:true});
  });
  async function load() {
    const manifest = id==="M10" ? "M10/index.json" : animated ? "index.json" : "cast.json";
    const response = await Promise.race([win!.fetch(new URL(manifest,folder),{signal}),closed]);
    if (!response || signal.aborted) return;
    if (!response.ok) return close();
    const index: Record<string,Reel> = await Promise.race([response.json(),closed]);
    if (signal.aborted) return;
    const reel = index[id];
    if (!reel || (animated && !reel.clips.includes("a"))) return close();
    const {width,height,bounds:[x,y,r,b]} = reel;
    if (!(width*height<=1920*1080 && x>=0 && y>=0 && r>x && b>y && r<=width && b<=height)) return close();
    const url = new URL(id+"/",folder).href;
    poster.src=url+"first.png";
    await Promise.race([poster.decode(),closed]);
    if (signal.aborted || !host.isConnected) return;
    Object.assign(poster.style,{width:100*width/(r-x)+"%",height:100*height/(b-y)+"%",
      left:-100*x/(r-x)+"%",top:-100*y/(b-y)+"%"});
    layer.dataset.id=id;
    host.append(layer);
    // Settings reserves the same corner for the movie and the poster at all text sizes.
    if (tab==="settings") layer.style.aspectRatio=(r-x)+"/"+(b-y);
    else {
      const fit:Reel = !live ? reel
        : id==="F5" ? {width:636,height:1080,bounds:[0,0,636,763],clips:[]}
        : id==="F8" ? {width:797,height:1350,bounds:[0,0,797,1097],clips:[]} : reel;
      stopLayout=positionNpc(host,layer,tab,fit);
    }
    if(live && (id==="F5" || id==="F8")) {
      try {
        stopPortrait=playPortrait(layer,id==="F5"?"f5":"f8");
      } catch { /* Retain the still on browsers without transferable canvases. */ }
    }
    if (live && animated) {
      // Separate decoder / GL startup from the backdrop and initial text animation.
      launch = win!.setTimeout(() => {
        if (signal.aborted || !host.isConnected) return;
        try { player=playReel(layer,reel,url,pending,id); }
        catch { /* The decoded poster stays visible without WebGL. */ }
      }, 220);
    }
  }
  function close() {
    if (signal.aborted) return;
    controller.abort();
    win?.clearTimeout(launch);
    if (reactions.get(doc)===actor) reactions.delete(doc);
    stopLayout?.();
    stopPortrait?.();
    player?.close();
    // Clearing src can register a Blink viewport listener. Detach the image
    // afterwards to release it, even if the layer never made it past decode().
    poster.removeAttribute("src");
    poster.remove();
    layer.remove();
    if (host.dataset.npc===id) delete host.dataset.npc;
  }
  void load().catch(close);
  return close;
}
