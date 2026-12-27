import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import { sleep } from "./capture-core.mjs";
import { measureLayering, hudBoxes, contrastLine, readFrame } from "./ui-measure.mjs";

function inspect(selector,layering) {
  const {result, lines}=layering(selector);
  const ink=[];
  for (const {e,r,text,fade} of lines) {
    let alpha=1, brightness=1;
    for(let a=e;a;a=a.parentElement){
      const s=getComputedStyle(a);
      alpha*=Number(s.opacity);
      brightness*=Number(s.filter.match(/brightness\(([\d.]+)\)/)?.[1]??1);
    }
    const s=getComputedStyle(e);
    ink.push([text,[r.left,r.top,r.right,r.bottom],e.className||e.localName,s.color,fade,brightness,alpha]);
  }
  return {...result,ink,focus:document.activeElement.className,motion:document.documentElement.dataset.motion};
}

export async function tour({capture,out,base,reviewRoot,command}) {
  const {send,evaluate:ev,shot,waitFor}=capture;

  const video=command==="video";
  const movie=video && await (await import("./ui-movie.mjs")).recorder({send,reviewRoot,out});
  const wait=expr=>waitFor(expr,{timeoutMs:18000});
  const check=async expr=>{if(!await ev(expr))throw Error("Expected "+expr)};
  const keys=[],samples={},timings=[];
  async function press(...codes) {
    for(const code of codes) {
      const key=code==="Backquote"?"`":code.replace(/^(Digit|Key)/,"");
      for(const type of ["rawKeyDown","keyUp"])await send("Input.dispatchKeyEvent",{type,code,key,windowsVirtualKeyCode:({Tab:9,Enter:13,Escape:27})[code]});
      keys.push(code);
    }
  }
  async function probe(code,selector){

    await ev(`window.probeKey=(e,start)=>{
      window.latency=null;
      const respond=()=>{
        const target=document.querySelector('${selector}');
        if(!target?.getClientRects().length)return;
        const style=getComputedStyle(target);
        window.latency={ms:performance.now()-start,code:e.code,selector:'${selector}',color:style.color};
        observer.disconnect();
        document.removeEventListener("focusin",respond,true);
      };
      const observer=new MutationObserver(respond);
      document.addEventListener("focusin",respond,true);
      observer.observe(document.body,{attributes:true,childList:true,subtree:true});
      window.probeKey=null;
    }`);
    await press(code);
    timings.push(await wait("window.latency"));
  }
  const persist=()=>writeFile(join(out,command+".json"),JSON.stringify({samples,timings,keys},null,2));
  async function config(width,text){
    const suffix="-"+width+"-"+text;
    console.log("Keyboard tour",suffix);
    const media=value=>send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value}]});
    const settings='.kit-qs__dialog[data-panel="settings"] .kit-qs__panel';
    async function take(name,selector=".ic-app",duration=2){
      await wait("document.querySelector('"+selector+"')?.getClientRects().length");
      if(movie)return movie.clip(name,duration);
      await sleep(385);
      await ev("document.fonts.ready.then(()=>true)");
      const id=name+suffix,path=join(out,id+".png");
      const m=await ev(`(${inspect})('${selector}',${measureLayering})`);
      if(selector===".ic-app")m.hud=await ev(`(${hudBoxes})('${name}')`);
      await shot(path,{format:"png"});
      const px=readFrame(path,width);
      m.lines=m.ink.map(box=>{
        const stats={brightness:box[5]};
        const contrast=box[4]?null:contrastLine(px,box,width,stats);
        return {box,contrast,p99Median:stats.p99Median,p99Box:stats.p99Box};
      });
      delete m.ink;
      m.minimum=Math.min(...m.lines.filter(l=>!l.box[4]).map(l=>l.contrast));
      samples[id]=m;
      if(m.minimum<4.5||m.hud?.status==="FAIL"||!m.lines.length)m.status="FAIL";
      console.log(id,m.status,m.minimum, Object.values(m.counts).join("/"),m.focus);
      if(name==="settings-accessibility"){
        await send("Emulation.setEmulatedVisionDeficiency",{type:"deuteranopia"});
        await sleep(150);
        await shot(join(out,"deuteranopia"+suffix+".png"),{format:"png"});
        await send("Emulation.setEmulatedVisionDeficiency",{type:"none"});
      }
    }
    await send("Page.navigate",{url:"about:blank"});
    await wait("location.href==='about:blank' && document.readyState==='complete'");
    await send("Page.resetNavigationHistory");
    await send("HeapProfiler.collectGarbage");
    await send("Storage.clearDataForOrigin",{origin:base,storageTypes:"local_storage"});
    await send("Emulation.setDeviceMetricsOverride",{width,height:width*9/16,deviceScaleFactor:1,mobile:false});
    await media(video?"no-preference":"reduce");
    await send("Page.navigate",{url:base+"?mode=heart&debug=1&seed=505"});
    await wait("window.__ic?.state().paceCard");
    await sleep(800);
    await check("document.documentElement.dataset.theme==='lacquer'");
    if(text===150){
      await press("F1","ArrowUp","Enter","ArrowLeft","ArrowLeft","Escape");
      await check("Number(document.documentElement.style.getPropertyValue('--ic-text-scale'))===1.5");
    }
    await ev(`window.motionLog=[];
      document.addEventListener("animationstart",event=>{
        if(event.animationName.startsWith("ic-")){
          const css=getComputedStyle(event.target);
          motionLog.push([event.animationName,css.animationDuration,css.scale]);
        }
      })`);
    await take("home",".ic-pace",2.6);
    await probe("ArrowDown",".ic-pace__row:focus");
    await press("ArrowUp","Enter");
    await wait("__ic.ready && !document.querySelector('.ic-boot')");
    await sleep(800);
    await press("Shift");
    await wait("!__ic.state().paused");
    await probe("Escape",".ic-menu__item:focus");
    await take("pause",".ic-menu");
    await press("ArrowDown","ArrowDown","Enter");
    await take("knowhow",".ic-menu",1.4);
    await press("Escape","ArrowUp");
    await probe("Enter",".ic-tab:focus");
    const tabs=["general","typing","display","audio","controls","accessibility"];
    for(const tab of tabs){
      if(!await ev("document.activeElement.id==='ic-tab-"+tab+"'"))await probe("ArrowDown","#ic-tab-"+tab+":focus");
      await check("document.activeElement.matches('#ic-tab-"+tab+"[aria-selected=true]')");
      await take("settings-"+tab,settings,tab==="accessibility"?2.5:1.8);
    }
    if(video){
      await check("document.documentElement.dataset.motion==='full' && motionLog.some(([name,time])=>name==='ic-panel-in'&&time==='0.18s')");
      await press("Enter","ArrowDown","Enter","ArrowDown","Enter");
      await movie.clip("accessibility-options",1.6);
      await press("Enter","ArrowUp","Enter");
    }else{
      await check("document.documentElement.dataset.motion==='reduce'");
      await press("Enter","ArrowDown","Enter","ArrowDown","Enter","ArrowDown");
      await check("document.documentElement.matches('[data-word-contrast=high][data-key-hints=off]') && !document.querySelector('.ic-settings .ic-legend').offsetHeight");
      await media("no-preference");
      await wait("document.documentElement.dataset.motion==='full'");
      await press("ArrowLeft");
      await check("document.documentElement.dataset.motion==='reduce'");
      await take("reduced",settings);
      samples["reduced"+suffix].motionLog=await ev("window.motionLog");
      await check("motionLog.some(([name,time])=>name==='ic-fade'&&time==='0.12s')&&!motionLog.some(([name])=>name==='ic-panel-in')");
      await press("ArrowRight","ArrowUp","Enter","ArrowUp","Enter");
      await media("reduce");
    }
    await press("Escape");
    await wait("__ic.state().menu");
    await press("Escape");
    await wait("!__ic.state().paused");
    await take("hud",".ic-app",2.4);
    await press("Backquote");
    await wait("document.activeElement.matches('.ic-shop__item')");
    await take("shop");
    await press("ArrowDown");
    await wait("document.activeElement.matches('[data-row]')");
    await take("shop-placing",".ic-app",1.5);
    await press("Escape");
    await wait("!__ic.state().shop && !document.querySelector('.ic-shopmode:not([hidden])')");
    for(let i=0;i<12&&!await ev("document.activeElement.matches('.ic-change-skill')");i++)await press("Tab");
    await check("document.activeElement.matches('.ic-change-skill')");
    await probe("Enter",".ic-slot4-choice button:focus");
    await take("slot4-card");
    await press("ArrowDown","ArrowUp","Digit1");
    await wait("document.querySelector('.ic-slot4-choice').hidden");
    await ev("new Promise((r,j)=>{const until=performance.now()+45000;function next(){if(__ic.ready)r(true);else if(performance.now()>until)j(Error('loadout'));else setTimeout(next,100)}next()})",50000);
    await press("Backquote");
    await wait("document.activeElement.matches('.ic-shop__item')");
    await press("Escape");
    await wait("!__ic.state().shop && !document.querySelector('.ic-shopmode:not([hidden])')");
    await press("Enter");
    await wait("__ic.state().phase==='warning'");
    await ev("new Promise((r,j)=>{const until=performance.now()+50000;function next(){if(__ic.state().phase==='wave')r(true);else if(performance.now()>until)j(Error('wave'));else setTimeout(next,75)}next()})",55000);
    await wait("__ic.state().live>0");
    if(video)await wait("__ic.state().live>=8");
    await sleep(video?2400:950);
    await take("hud-combat",".ic-app",3.5);
    await press("Escape");
    await wait("__ic.state().menu");
    await press("ArrowDown","Enter");
    await wait("document.querySelector('#ic-tab-accessibility')");
    await press("Enter","ArrowDown","Enter","ArrowDown","Enter","Escape","Escape");
    await wait("!__ic.state().paused");
    await check("document.documentElement.matches('[data-word-contrast=high][data-key-hints=off]')");
    await take("hud-combat-high",".ic-app",2.4);
    const letter=await ev("document.querySelector('.ic-bq__letter.is-lead:not([hidden])').textContent.trim().toUpperCase()");
    await press("Key"+letter);
    await wait("__ic.state().keysToSim>0");
    if(movie)await movie.clip("typing",1.2);
    if(await ev("__ic.state().locked>=0"))await press("Escape");
    await press("Escape","ArrowDown","Enter","Enter","ArrowDown","Enter","ArrowDown","Enter","Escape");
    await check("document.documentElement.dataset.keyHints==='on'");
    await press("ArrowDown","ArrowDown","Enter","Enter");
    await wait("__ic.ready&&__ic.state().phase==='prep'&&!__ic.state().paused");
    for (const win of [true,false]){
      // Let the restarted scene finish its asynchronous shader warmup
      // before simulating the result and disposing its materials.
      await sleep(1700);
      // Same end conditions as xu11. Do not replace the real results presenter.
      await ev(`(()=>{const w=__ic.world();if(${win}){w.phase='boss';w.waves.index=w.waves.total;w.waves.bossStarted=true;}else w.formation.heart=0})()`);
      await wait("__ic.state().panel==='results'");
      await take(win?"win":"loss",".ic-results",3.4);
      await press("ArrowRight","ArrowLeft");
      await check("document.activeElement.matches('.ic-results button[data-tier=primary]')");
      await press("Enter");
      await wait("__ic.ready&&!__ic.state().finished&&!__ic.state().paused");
      await sleep(1200);
    }

    await send("Page.navigate",{url:base+"tinh-tu.html"});
    await wait("document.querySelector('.tt-row')");
    await take("tinh",".tt-app",2.5);
    await press("ArrowDown","ArrowUp","Enter");
    await wait("document.querySelector('.tt-kq')");
    await press("Escape");
    await wait("document.querySelector('.tt-home')");
    await persist();
  }
  try {
    if(video)await config(1920,100);
    else for(const [w,t] of [[1920,100],[1280,150],[1280,100],[1920,150]]){
      if(command==="matrix"||command===(w===1280?"720":"1080"))await config(w,t);
    }
  }finally{await persist();if(movie)await movie.close()}
  if(!video&&!Object.keys(samples).length)throw Error("Unknown command");
  if(Object.values(samples).some(s=>s.status==="FAIL")||timings.some(t=>t.ms>16))throw Error("UI gates failed");
}
