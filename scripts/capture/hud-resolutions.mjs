// xa46: repeatable survival HUD fixture in a built host; owns and closes its browser/server.
import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCapture, clockSource, closeProcess, key, sleep } from './lib/capture-core.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const reviewRoot = resolve(root, '../../../typing-game-review');
const out = join(reviewRoot, 'owner-review/2026-12-02/tu-tien/hud-resolutions');
const label = process.env.PHASE ?? 'before';
const sizes = [[1280,720,1],[1366,768,1],[1920,1080,1],[2560,1440,1],[3440,1440,1],[1024,768,1],[1920,1080,2]];
const exceptions = [], networkErrors = [], results = [];
const capture = createCapture({ root, reviewRoot, chrome: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, autoplay: true, exceptions, networkErrors });
const { send, evaluate } = capture;
let vite, base;
async function advance(n = 1) { for (let i=0;i<n;i++) await capture.step(); }
async function until(expression, maxFrames = 1200) {
  for (let i=0;i<maxFrames;i++) { const r=await evaluate(expression); if(r)return r; await advance(); }
  throw Error(`Fixture timeout: ${expression}; ${JSON.stringify(await evaluate('__ic.state()'))}`);
}
function measure() {
  const rect = n => { const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}; };
  const textRect = n => { const range=document.createRange();range.selectNodeContents(n);return rect(range); };
  const visible = n => !n.closest('[hidden]') && getComputedStyle(n).visibility!=='hidden' && n.getBoundingClientRect().width>0;
  const rgb = colour => { const values=colour.match(/[\d.]+/g)?.map(Number)??[];return colour.startsWith('color(srgb')?values.slice(0,3).map(x=>x*255):values.slice(0,3); };
  const contrast = (a,b) => {
    const light = c => c.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
    const x=light(a),y=light(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
  };
  const cells = [...document.querySelectorAll('.ic-wing-slot,.ic-pouch-cell,.ic-bq__extras .ic-bq__cell')].filter(visible).map(n=>({key:n.dataset.wordKey??n.dataset.pouchUid,box:rect(n),word:n.querySelector('.ic-bq__word')?.textContent}));
  const text = [...document.querySelectorAll('.ic-hud span,.ic-hud__wave,.ic-pouch-count,.ic-pouch-action,.ic-pouch-quantity,.ic-bq__word,.ic-bq__letter,.ic-bq__note')].filter(n=>visible(n)&&n.textContent.trim()).map(n=>{
    const style=getComputedStyle(n),panel=n.closest('.ic-panel');
    const background=panel?getComputedStyle(panel).backgroundColor:null;
    const alpha=background?Number(background.match(/[\d.]+/g)?.[3]??1):0;
    const backing=parseFloat(style.webkitTextStrokeWidth)>0?rgb(style.webkitTextStrokeColor):background?rgb(background).map(x=>x*alpha+255*(1-alpha)):[255,255,255];
    return {class:n.className,text:n.textContent,size:parseFloat(style.fontSize),color:style.color,stroke:style.webkitTextStrokeColor,strokePx:style.webkitTextStrokeWidth,contrast:contrast(rgb(style.color),backing),box:textRect(n)};
  });
  const w=__ic.world();
  return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,cells,text,coverage:__ic.layout(),state:__ic.state(),pouch:w.talismans.pouch[0].length,frost:w.skills.frostLances?.map(f=>({launch:f.launchTick,impact:f.impactTick,blocks:f.blocks.map(b=>({launch:b.launchTick,impact:b.impactTick}))})),boss:w.beasts.list.filter(b=>b.alive&&b.boss).map(b=>({species:b.species,telegraph:b.telegraph,attackAt:b.attackAt})),bossStrikes:w.boss.strikes,bars:[...document.querySelectorAll('.ic-hud .ic-bar')].filter(visible).map(rect)};
}
function audit(row) {
  const issues=[];
  const inside = r => r.x>=0 && r.y>=0 && r.x+r.w<=row.width+.1 && r.y+r.h<=row.height+.1;
  const touches = (a,b) => a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
  const hero=row.coverage.critical.find(r=>r.name==='hero');
  for(const [i,cell] of row.cells.entries()) {
    if(!inside(cell.box))issues.push(`Cell ${cell.key} outside viewport`);
    if(touches(cell.box,hero))issues.push(`Cell ${cell.key} covers hero`);
    for(const other of row.cells.slice(i+1))if(touches(cell.box,other.box))issues.push(`Cell ${cell.key} overlaps ${other.key}`);
  }
  for(const text of row.text) {
    if(text.size<14)issues.push(`Small text: ${text.text} (${text.size}px)`);
    if(text.contrast<7)issues.push(`Contrast: ${text.text} (${text.contrast.toFixed(2)}:1)`);
    if(!inside(text.box))issues.push(`Text outside viewport: ${text.text}`);
    if(touches(text.box,hero))issues.push(`Text covers hero: ${text.text}`);
  }
  const labels=row.text.filter(t=>['ic-bq__word','ic-bq__note','ic-pouch-count','ic-pouch-action','ic-pouch-quantity'].includes(t.class));
  for(const [i,a] of labels.entries())for(const b of labels.slice(i+1))if(touches(a.box,b.box))issues.push(`Text overlap: ${a.text} / ${b.text}`);
  for(const bar of row.bars)if(!inside(bar)||bar.w<=0||bar.h<=0)issues.push('Clipped health/energy/posture bar');
  if(row.pouch!==3||!row.bossStrikes||!row.boss.some(b=>b.telegraph>=0)||!row.frost?.length||row.state.locked<0)issues.push('Incomplete active survival fixture');
  return issues;
}
try {
  await mkdir(out,{recursive:true});
  for(const port of [3022,3023]) {
    let log='',ended=false;
    vite=spawn(process.execPath,[join(root,'node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port',String(port),'--strictPort',...(process.env.BUILD_DIR?['--outDir',process.env.BUILD_DIR]:[])],{cwd:root,stdio:['ignore','pipe','pipe']});
    vite.stdout.on('data',b=>log+=b);vite.stderr.on('data',b=>log+=b);vite.once('exit',()=>ended=true);
    for(let i=0;i<150&&!ended;i++){if(log.includes(`http://127.0.0.1:${port}`)){base=`http://127.0.0.1:${port}`;break;}await sleep(100);}
    if(base)break;await closeProcess(vite);if(!log.includes('already in use'))throw Error(log);
  }
  if(!base)throw Error('Ports 3022–3023 busy');
  await capture.start();
  await send('Page.addScriptToEvaluateOnNewDocument',{source:clockSource});
  await send('Page.navigate',{url:base+'/?mode=survival&skills=talisman&arena=open&boss=xiangliu&debug=1&q=high&seed=46&wpm=70&review=0&speech=0'});
  for(let n=0;n<600;n++) {
    if(await evaluate('window.__ic?.ready'))break;
    await evaluate('window.__captureClock?.step()');await sleep(100);
    if(n===599)throw Error('Ready timeout: '+JSON.stringify(await evaluate('window.__ic?.state()')));
  }
  await send('Input.dispatchMouseEvent',{type:'mousePressed',x:960,y:540,button:'left',clickCount:1});
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:960,y:540,button:'left',clickCount:1});
  await until("__ic.state().phase==='prep'&&!__ic.state().paused");
  await evaluate(`(()=>{const w=__ic.world();w.header.devTools=true;__ic.send({type:'loadout',seat:0,guard:'ward',tamPhap:'kiem-tam',slot4:'frost-lance'});for(const s of Object.values(w.talismans.slotState[0]))s.unlocked=true;})()`);
  await until('__ic.ready',2400);
  await sleep(1500); await key(send,'Enter');
  await evaluate("__ic.send({type:'start'})");
  await until("__ic.state().phase==='wave'&&!__ic.state().countdown&&!__ic.state().paused");
  await evaluate(`(()=>{const w=__ic.world();w.stage.boss='tuong-lieu';for(const talisman of ['cloudpiercer','swordfall-formation','celestial-sword-rain'])__ic.send({type:'dev-grant-talisman',seat:0,talisman});__ic.summonBoss(9,'tuong-lieu');})()`);
  await until("__ic.world().boss.strikes>0");await sleep(2000);
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:960,y:330,button:'none'});
  const word=await evaluate("__ic.world().words.live.find(e=>e.slot===4&&e.kitSlot>=0)?.text");
  if(!word)throw Error('No Frost Lance word');
  for(const ch of word){await key(send,ch.toLowerCase());await advance(3);}
  const cast=await until("__ic.world().skills.frostLances?.[0]");
  await until(`__ic.world().tick>=${cast.launchTick+8}`);
  const typing=await evaluate("__ic.world().words.live.find(e=>e.slot===1&&e.kitSlot>=0)?.text");
  await key(send,typing[0].toLowerCase());await advance(2);
  for(const [width,height,dpr] of sizes){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpr,mobile:false});
    await sleep(100);await advance(2);
    await evaluate('document.fonts.ready');
    const row=await evaluate(`(${measure.toString()})()`);
    if(/swiftshader|llvmpipe|software/i.test(row.state.gpu))throw Error('Hardware WebGL required');
    const name=`${label}-${width}x${height}-dpr${dpr}.jpg`;
    await capture.shot(join(out,name),{quality:92});results.push({...row,file:name,issues:audit(row)});
    console.log(`${label}: ${width}x${height} DPR ${dpr}, tick ${row.state.tick}, pouch ${row.pouch}`);
  }
  await writeFile(join(out,`${label}-checks.json`),JSON.stringify({label,host:'Vite production preview',fixture:'Seeded debug fixture: slots unlocked and three talismans granted, Xiangliu summoned; Frost Lance and partial word via CDP keyboard; fixed 60 Hz clock.',results,exceptions,networkErrors},null,2)+'\n');
  if(exceptions.length||networkErrors.length)throw Error(JSON.stringify({exceptions,networkErrors}));
  if(label==='after'&&results.some(r=>r.issues.length))throw Error(JSON.stringify(results.map(r=>({file:r.file,issues:r.issues}))));
} catch(error) {
  await writeFile(join(out,`${label}-error.json`),JSON.stringify({error:error.stack,exceptions,networkErrors,state:await evaluate('window.__ic?.state()').catch(()=>null)},null,2));
  await capture.shot(join(out,`${label}-error.jpg`)).catch(()=>{});throw error;
} finally {
  const ownedProfile=capture.profile;
  try { await capture.cleanup(); }
  catch(error) { if(!ownedProfile)throw error;await rm(ownedProfile,{recursive:true,force:true,maxRetries:8,retryDelay:300}); }
  finally { await closeProcess(vite); }
}
