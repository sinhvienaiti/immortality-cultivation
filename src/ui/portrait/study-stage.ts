// Keep the 1920 × 1080 painting in the compositor. Allocate a high-DPI
// surface only for the animated crop, including the entire crane flight.
export function mountStudy(root:HTMLElement,live:boolean) {
  const doc=root.ownerDocument;
  const ui=new URL(import.meta.env.BASE_URL+"assets/immortality-cultivation/ui/",doc.baseURI).href;
  const abort=new AbortController(), {signal}=abort;
  const win=doc.defaultView!;
  let worker:Worker|undefined;
  let fallback=false;
  function stop(){
    if(worker){
      worker.onmessage=worker.onerror=null;
      worker.terminate();
      worker=undefined;
    }
  }
  async function still(){
    if(fallback||signal.aborted)return;
    fallback=true;
    stop();
    const image=doc.createElement("img");
    image.alt="";
    image.src=ui+"study/still.webp";
    try{await image.decode();}catch{return;}
    if(!signal.aborted)root.replaceChildren(image);
  }
  async function start(){
    const room=doc.createElement("img");
    room.alt="";
    room.src=ui+"study/room.webp";
    const dust=Array.from({length:14},(_,i)=>{
      const flake=doc.createElement("img");
      flake.className="study-fibre";
      flake.alt="";
      flake.src=ui+"study/dust.webp";
      flake.style.cssText="left:"+(9+i*17%36)+"%;top:"+(7+i*13%36)+"%;width:"+
        (.38+i%4*.1)+"%;animation-duration:"+(6+i%5)+"s;animation-delay:-"+(i*.83)+"s";
      return flake;
    });
    const canvas=doc.createElement("canvas");
    const size=()=>{
      const scale=Math.min(2,win.devicePixelRatio*Math.min(win.innerWidth/1920,win.innerHeight/1080));
      return [Math.ceil(906*scale),Math.ceil(1040*scale)] as const;
    };
    [canvas.width,canvas.height]=size();
    const surface=canvas.transferControlToOffscreen();
    worker=new Worker(new URL("../relief/worker.js",import.meta.url),{type:"module"});
    const ready=new Promise<void>((resolve,reject)=>{
      worker!.onerror=still;
      worker!.onmessage=({data})=>{
        if(data.ready)resolve();
        else {reject();void still();}
      };
    });
    worker.postMessage({canvas:surface,ui,study:true},[surface]);
    await Promise.all([room.decode(),ready,...dust.map(img=>img.decode())]);
    if(signal.aborted||fallback)return;
    root.replaceChildren(room,...dust,canvas);
    // The dialog is detached before stage cleanup, when getAnimations() is already empty.
    const animations=root.getAnimations?.({subtree:true}) ?? [];
    signal.addEventListener("abort",()=>{
      for(const animation of animations){
        animation.cancel();
        // A hidden document can retain even idle animations until its next frame.
        animation.timeline=null;
      }
    },{once:true});
    const visibility=()=>worker?.postMessage({hidden:doc.hidden});
    const resize=()=>worker?.postMessage({size:size()});
    doc.addEventListener("visibilitychange",visibility,{signal});
    win.addEventListener("resize",resize,{signal});
    visibility();
    if(canvas.width!==size()[0]||canvas.height!==size()[1])resize();
  }
  if(live)void start().catch(still);
  else void still();
  return ()=>{abort.abort();stop();root.remove();};
}
