// node src/kit/tools/cdp-run.mjs scripts/scripture/swordsman/probe.mjs
// Measure the bundled actor, then check page geometry with the production CSS.
import { readFileSync } from "node:fs";
export default async function probe(page) {
  await page.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  await page.goto(new URL("go-thu.html",import.meta.url).href);
  const css=readFileSync(new URL("../../../src/scripture/ui/style.css",import.meta.url),"utf8");
  return page.eval(`(async()=>{
    await Promise.all(pictures.map(p=>p.decode()));
    const speed=document.querySelector("#speed");
    speed.value=100;
    speed.dispatchEvent(new Event("input"));
    document.querySelector("#long").click();
    document.querySelector("#miss").click();
    await new Promise(resolve=>setTimeout(resolve,720));
    const status=document.querySelector("#status").textContent;
    if(!status.includes("100 WPM")) throw Error(status);
    speed.value=0; speed.dispatchEvent(new Event("input"));
    const canvas=document.createElement("canvas");
    canvas.style.cssText="position:fixed;width:960px;height:408px";
    document.body.append(canvas);
    const gl=canvas.getContext("webgl");
    const view=stage(canvas,pictures);
    const actor=new Frames(atlas,39);
    const cpu=[],interval=[];
    let last;
    for(let i=0;i<200;i++) {
      const now=await new Promise(requestAnimationFrame);
      if(i>=20) interval.push(now-last);
      last=now;
      const start=performance.now();
      if(i%60===0) actor.miss();
      else if(i%10===0) actor.key(i%40===0);
      actor.advance(12);
      view.paint(actor,false);
      if(i>=20) cpu.push(performance.now()-start);
    }
    const quantiles=a=>{
      a.sort((x,y)=>x-y);
      return {p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],max:a.at(-1)};
    };
    const style=document.createElement("style");
    style.textContent=${JSON.stringify(css)};
    document.head.append(style);
    const app=document.createElement("div");
    app.className="sa";
    app.innerHTML='<div class="sa-sky"></div><main class="sa-write"><header></header><div class="sa-field"><div class="sa-stage"><span>the wind draws steel</span></div><div class="sa-room"></div></div></main>';
    document.body.append(app);
    const line=app.querySelector("span");
    const rect=()=>line.getBoundingClientRect();
    canvas.style.cssText="";
    canvas.className="sa-companion";
    app.querySelector(".sa-room").append(canvas);
    const before=rect();
    canvas.classList.add("sa-panorama");
    app.prepend(canvas);
    const after=rect();
    const shift=Math.hypot(after.x-before.x,after.y-before.y);
    actor.reset(39);
    const guard=atlas.cells[actor.m.guard];
    const hip=actor.m.transform(actor.m.guard).point(guard.hip)[0];
    const viewport=gl.viewport.bind(gl);
    let center;
    gl.viewport=(x,y,w,h)=>{
      if(y) center=(x+(hip+800)*w/1600)/canvas.width;
      viewport(x,y,w,h);
    };
    view.paint(actor,false,true,{paint(){}});
    gl.viewport=viewport;
    const w=canvas.width,h=canvas.height,rgba=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    let top=0,bottom=h;
    for(let i=0;i<w*h;i++) if(rgba[4*i+3]>128) {
      const y=Math.floor(i/w);
      top=Math.max(top,y);bottom=Math.min(bottom,y);
    }
    if(shift!==0 || w!==innerWidth || h!==innerHeight || Math.abs(bottom/h-.16)>.01 || Math.abs(center-.36)>.002)
      throw Error(JSON.stringify({shift,w,h,bottom}));
    return {shift,w,h,center,feet:1-bottom/h,height:(top-bottom)/h,status,gl:gl.getError(),cpu:quantiles(cpu),raf:quantiles(interval),pages:pictures.length};
  })()`);
}
