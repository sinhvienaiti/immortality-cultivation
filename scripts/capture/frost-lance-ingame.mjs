#!/usr/bin/env node
// xa1b: run with ../../.local/bin/heavy.sh --gpu node scripts/capture/frost-lance-ingame.mjs
// A dev server and one headless Chrome only; casts go through actual keyboard events.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, closeProcess, createCapture, createStepper, key, run, sleep } from "./lib/capture-core.mjs";
import { navigateCapture } from "./capture-preflight.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
const repo=resolve(root,"../.."), reviewRoot=resolve(repo,"../typing-game-review");
const out=join(reviewRoot,"owner-review/2026-11-29/tu-tien/frost-lance-ingame");
const profile="/private/tmp/claude-501/s/prof-xa1";
const exceptions=[],networkErrors=[],frames=[],casts=[],heartProof=[];
let vite,base,frameDir,filming=false,frame=0,profileOwned=false;
const capture=createCapture({root,reviewRoot,chrome:process.env.CHROME_PATH??"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true,autoplay:true,exceptions,networkErrors,
 launch(command,args,options){return spawn(command,args.map(a=>a.startsWith("--user-data-dir=")?`--user-data-dir=${profile}`:a),options);}});
const {send,evaluate}=capture;
const stepper=createStepper({capture,fps:60,frameDir:()=>frameDir,filming:()=>filming,frames,onCount:n=>{frame=n;}});
const tick=stepper.tick;
const shot=name=>capture.shot(join(out,name),{format:"png"});
async function startVite(){
 for(const port of [3019,3020,3021]){
  let log="",exited=false;
  vite=spawn(process.execPath,[join(root,"node_modules/vite/bin/vite.js"),"--host","127.0.0.1","--port",String(port),"--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
  vite.stdout.on("data",b=>{log+=b;});vite.stderr.on("data",b=>{log+=b;});vite.once("exit",()=>{exited=true;});
  const deadline=performance.now()+15000;
  while(!exited&&performance.now()<deadline){if(log.includes("http://127.0.0.1:"+port)){base="http://127.0.0.1:"+port;return;}await sleep(100);}
  await closeProcess(vite);vite=undefined;
  if(!/already in use/.test(log))throw new Error("Vite unavailable: "+log.trim());
 }
 throw new Error("All permitted Vite ports are busy");
}
async function click(expression){
 const p=await evaluate(`(()=>{const n=${expression};if(!n)throw Error('UI target missing');const r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
 await send("Input.dispatchMouseEvent",{type:"mousePressed",...p,button:"left",clickCount:1});
 await send("Input.dispatchMouseEvent",{type:"mouseReleased",...p,button:"left",clickCount:1});
}
async function until(expression,{virtual=true,maxFrames=3600,timeoutMs=90000}={}){
 const deadline=performance.now()+timeoutMs;
 for(let n=0;n<maxFrames&&performance.now()<deadline;n++){
  const v=await evaluate(expression);if(v)return v;
  if(virtual)await tick();else await sleep(40);
 }
 throw new Error("Capture condition timed out: "+expression+"; "+JSON.stringify(await evaluate("window.__ic?.state()")));
}
async function boot(mode,virtual){
 await navigateCapture(capture,`${base}/?debug=1${mode==="survival"?"&mode=survival":""}&wpm=35&seed=1`);
 await send("Page.bringToFront");
 // Lift the start/focus veil through an actual pointer gesture.
 await send("Input.dispatchMouseEvent",{type:"mousePressed",x:960,y:540,button:"left",clickCount:1});
 await send("Input.dispatchMouseEvent",{type:"mouseReleased",x:960,y:540,button:"left",clickCount:1});
 await until("window.__ic.state().phase === 'prep' && !window.__ic.state().paused",{virtual});
 await click("[...document.querySelectorAll('.ic-slot4-choice button')].find(n=>n.textContent.includes('Frost Lance'))");
 await until("window.__ic.world().seats[0].loadout.slot4 === 'frost-lance'",{virtual});
 // Give the prep-time texture uploads and compilation real time to finish.
 await sleep(3500);if(virtual)await tick(3);
 const gpu=await evaluate("window.__ic.state().gpu");
 if(!gpu||/swiftshader|llvmpipe|software/i.test(gpu))throw new Error("Hardware WebGL required: "+gpu);
 await key(send,"Enter");
 await until("window.__ic.state().phase === 'wave' && window.__ic.state().banQuyetLive && !window.__ic.state().countdown && !window.__ic.state().paused",{virtual});
}
const clusterExpression="(()=>{const w=window.__ic.world(),h=w.heroes[0];return w.beasts.list.filter(b=>b.alive&&!b.boss&&(b.x-h.x)**2+(b.z-h.z)**2<=(600000)**2).length>=4;})()";
const wordExpression="window.__ic.words()?.slots.find(s=>s.key==='slot-4' && s.state==='ready' && !s.preview)?.text";
async function typeSlot4(virtual){
 const word=await until(wordExpression,{virtual});
 for(const letter of word){await key(send,letter);if(virtual)await tick(4);else await sleep(60);}
 return word;
}
async function measurePerf(){
 await boot("survival",false);
 await until(clusterExpression,{virtual:false});
 const before=await evaluate("window.__ic.state()");
 // Real rAF only. CDP screenshots and the virtual capture clock are absent from this measurement.
 const without=await evaluate(`new Promise(resolve=>{const a=[];let last;function f(t){if(last!==undefined)a.push(t-last);last=t;if(a.length<180)requestAnimationFrame(f);else resolve(a);}requestAnimationFrame(f);})`);
 await evaluate(`(()=>{window.__xa1Perf={a:[],last:null,done:false,cast:null};const p=window.__xa1Perf;function f(t){const w=window.__ic.world(),c=w.skills.frostLances?.[0];if(c)p.cast={...c};if(p.cast&&p.last!==null)p.a.push(t-p.last);p.last=t;if(p.cast&&w.tick>p.cast.impactTick+152)p.done=true;else requestAnimationFrame(f);}requestAnimationFrame(f);})()`);
 await typeSlot4(false);
 await until("window.__xa1Perf.done",{virtual:false,timeoutMs:20000});
 const active=await evaluate("window.__xa1Perf.a"), after=await evaluate("window.__ic.state()"), device=await evaluate("({userAgent:navigator.userAgent,dpr:devicePixelRatio,gpu:window.__ic.state().gpu,quality:window.__ic.state().quality})");
 const stats=a=>{const s=[...a].sort((a,b)=>a-b);return {samples:s.length,p95Ms:s[Math.max(0,Math.ceil(s.length*.95)-1)],medianMs:s[Math.floor(s.length/2)],intervals:a};};
 await writeFile(join(out,"perf.json"),JSON.stringify({clock:"real-rAF",width:1920,height:1080,device,before,after,withoutFrost:stats(without),withFrost:stats(active)},null,2)+"\n");
}
async function captureCast(index,{movie=false}={}){
 await until(clusterExpression+" && "+wordExpression);
 if(movie)filming=true;
 const word=await typeSlot4(true);
 const cast=await until("window.__ic.world().skills.frostLances?.[0]",{maxFrames:180});
 const record={index,word,cast,frames:[],victims:[],outside:[]};
 let impactSnapshot=false;
 const targets=[{tick:cast.castTick+15,name:"1-charge.png"},{tick:cast.launchTick+1,name:"2-release.png"},{tick:Math.floor((cast.launchTick+cast.impactTick)/2),name:"3-travel.png"},{tick:cast.impactTick+8,name:"4-impact.png"},{tick:cast.impactTick+85,name:"5-aftermath.png"}];
 let ring=false;
 while(true){
  const w=await evaluate(`(()=>{const w=window.__ic.world();return {tick:w.tick,cast:w.skills.frostLances?.find(c=>c.id===${cast.id}),beasts:w.beasts.list.filter(b=>b.alive).map(b=>({serial:b.serial,x:b.x,z:b.z,hp:b.hp,hardUntil:b.hardUntil}))};})()`);
  if(w.tick>cast.impactTick+154)break;
  if(!impactSnapshot&&w.tick>=cast.impactTick&&w.cast){
   impactSnapshot=true;record.victims=w.cast.victims.map(v=>({...v,beastAt:w.beasts.find(b=>b.serial===v.beast.serial)}));
   record.outside=w.beasts.filter(b=>!w.cast.victims.some(v=>v.beast.serial===b.serial));
  }
  if(index===1)for(const s of targets)if(!s.done&&w.tick>=s.tick){await shot(s.name);s.done=true;record.frames.push({name:s.name,tick:w.tick,frame});}
  if(!ring&&w.tick>=cast.impactTick+30){
   ring=true;if(index===1){await shot("ring-vs-hits.png");record.ring={tick:w.tick,radiusMm:cast.radiusMm,beasts:w.beasts};}
  }
  await tick();
 }
 if(index===1&&targets.some(s=>!s.done))throw new Error("Missing one of the five phase images");
 if(!record.victims.length||!record.outside.length)throw new Error("This take lacks inside/outside foes; keep the take and inspect it");
 casts.push(record);
 return record;
}
let cleaning=false;
async function cleanup(){if(cleaning)return;cleaning=true;try{await capture.cleanup();}finally{try{await closeProcess(vite);}finally{if(profileOwned)await rm(profile,{recursive:true,force:true});}}}
for(const signal of ["SIGINT","SIGTERM"])process.once(signal,async()=>{await cleanup();process.exit(signal==="SIGINT"?130:143);});
try{
 await startVite();
 await mkdir(out,{recursive:true});
 await writeFile(join(out,"ABOUT.md"),"purpose: Kiểm Frost Lance trong trận thật ở tim và survival; hai lần thi triển survival, năm pha, vòng và nạn nhân, p95 thật\nmade-by: Codex, phiếu xa1b\ndoc: docs/codex-queue/xa1-balance.md\ndelete-when: Chủ dự án duyệt xong Frost Lance trong trận\n");
 if(existsSync(profile))throw new Error("Temporary profile already exists; do not erase another run: "+profile);
 await mkdir(profile,{recursive:true});profileOwned=true;await capture.start();
 await measurePerf();
 await send("Page.addScriptToEvaluateOnNewDocument",{source:clockSource});
 await boot("heart",true);heartProof.push(await captureCast(0));await shot("heart-frost-lance.png");
 await boot("survival",true);frameDir=await capture.createFrames(out,".frames-frost-lance-");
 await captureCast(1,{movie:true});await captureCast(2,{movie:true});filming=false;
 await writeFile(join(out,"sim-view.json"),JSON.stringify({width:1920,height:1080,fps:60,frameCount:frame,heartProof,casts,exceptions,networkErrors},null,2)+"\n");
 if(exceptions.length||networkErrors.some(e=>String(e).includes("/fx/frost-lance/")))throw new Error("Runtime/Frost asset errors: "+JSON.stringify({exceptions,networkErrors}));
 await capture.encode({out,frameDir,fps:60,name:"frost-lance-ingame-1080p60.mp4"});
 console.log("PASS: "+out);
} catch(error){
 if(existsSync(out))await writeFile(join(out,"error.json"),JSON.stringify({error:error.stack,exceptions,networkErrors,casts,heartProof},null,2)+"\n");
 console.error(error.stack);process.exitCode=1;
}finally{await cleanup();if(existsSync(out))await run(process.execPath,[join(repo,"scripts/review-index.mjs")],{cwd:repo});}
