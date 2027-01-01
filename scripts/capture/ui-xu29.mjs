// ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-xu29.mjs <before|after|keys|perf|perf-base>
// A fresh headless browser per bounded run. The before case serves .base-xu29.
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createCapture, sleep } from './lib/capture-core.mjs';
import { lum, ratio } from './lib/ui-measure.mjs';
import { Keyboard } from './review-keyboard-xu18.mjs';

const root = resolve(import.meta.dirname,'../..'), reviewRoot = resolve(root,'../../../typing-game-review');
const out = reviewRoot+'/owner-review/2026-12-24/tu-tien/ui-xu29';
const save = (id,data) => writeFile(out+'/'+id+'.json',JSON.stringify(data,null,2)+'\n');
const line=process.argv[2], start=Date.now();
if(!['before','after','keys','perf','perf-base'].includes(line))throw Error('Select a capture case');
process.env.TMPDIR='/tmp';
await mkdir(out,{recursive:true});
const exceptions=[],networkErrors=[];
const browser=createCapture({root,reviewRoot,exceptions,networkErrors,
  chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  launch:(cmd,args,opt)=>spawn(cmd,[...args,'--mute-audio','--use-mock-keychain','--password-store=basic','--disable-features=DialMediaRouteProvider'],opt)});
const vite=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port:3189,hmr:false,watch:null},
  plugins:line==='before'||line==='perf-base'?[{name:'xu29-base',enforce:'pre',load(id){
    if(line==='perf-base' && id!==root+'/src/app/app.ts')return;
    if(id.startsWith(root+'/src/') && id.endsWith('.ts'))return readFile(root+'/.base-xu29'+id.slice(root.length),'utf8');
  }}]:[]});
const cleanup=async()=>{
  await browser.cleanup().catch(async e=>{
    if(e.code!=='ENOTEMPTY'||!browser.profile)throw e;
    await rm(browser.profile,{recursive:true,force:true,maxRetries:5});
  });
  await vite.close();
};
const deadline=setTimeout(async()=>{await cleanup();process.exit(75)},81000);
try {
  await vite.listen();await browser.start();
  await run(browser,vite.resolvedUrls.local[0],line,start);
} catch(e) {
  console.error(await browser.evaluate('document.body.innerText.slice(0,500)').catch(()=>null));
  throw e;
} finally {
  clearTimeout(deadline);
  await cleanup();
  console.log((Date.now()-start)/1000,'s',exceptions.slice(-2),networkErrors.slice(-2));
}
// Vite can keep idle timers alive after the server and Chrome have both closed.
process.exit(0);

function inspect(selector) {
  const root=document.querySelector(selector), panel=root.matches('.ic-loadout');
  const grid=root.querySelector('.ic-loadout__grid'), scroll=grid?.getBoundingClientRect();
  const lines=[], overflow=[], overlap=[], clipped=[], buttons=[];
  for(const e of [root,...root.querySelectorAll('*')]){
    if(!e.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
    const r=e.getBoundingClientRect(), style=getComputedStyle(e);
    if(!r.width||!r.height)continue;
    const label=e.className||e.localName;
    if(e.matches('button'))buttons.push(Math.min(r.width,r.height));
    const dx=e.scrollWidth-e.clientWidth, dy=e.scrollHeight-e.clientHeight;
    if(e.clientWidth&&(dx>1||dy>1&&e!==grid))overflow.push([label,dx,dy,style.overflow]);
    for(const n of e.childNodes){
      if(n.nodeType!==3||!n.textContent.trim()||!parseFloat(style.fontSize))continue;
      const range=document.createRange(); range.selectNodeContents(n);
      for(const box of range.getClientRects()){
        const {left:l,right:r,top:t,bottom:b}=box;
        if(!box.width||!box.height)continue;
        const text=n.textContent.trim();
        const inList=grid?.contains(e), off=inList&&(t<scroll.top-1||b>scroll.bottom+1);
        if(off && (e.closest('button')===document.activeElement || (b>scroll.top+1 && t<scroll.bottom-1)))clipped.push(text);
        const card=e.closest('button,.ic-bq__cell,.ic-loadout__details')??root;
        const limit=card.getBoundingClientRect();
        if(l<Math.max(0,limit.left)-1||r>Math.min(innerWidth,limit.right)+1||
           (!inList&&(t<Math.max(0,limit.top)-1||b>Math.min(innerHeight,limit.bottom)+1))) clipped.push(text);
        let alpha=1;
        for(let p=e;p;p=p.parentElement)alpha*=+getComputedStyle(p).opacity;
        for(const other of lines){
          const [x,y,X,Y]=other.box;
          if(Math.min(X,r)-Math.max(x,l)>.5&&Math.min(Y,b)-Math.max(t,y)>.5&&other.off===!!off)overlap.push([other.text,text]);
        }
        lines.push({text,label,box:[l,t,r,b],color:style.color,alpha,size:parseFloat(style.fontSize),off:!!off});
      }
    }
  }
  return {lines,overflow,overlap,clipped,minFont:Math.min(...lines.map(x=>x.size)),minButton:buttons.length?Math.min(...buttons):null,
    grid:panel?[grid.clientHeight,grid.scrollHeight]:null,focus:document.activeElement.dataset.pickSkill};
}

// Remove only the glyph ink for a second capture, leaving the actual art and borders behind it.
function contrast(data,width,lines){
  const rgb=execFileSync('/opt/homebrew/bin/magick',['png:-','-depth','8','rgb:-'],{input:Buffer.from(data,'base64'),maxBuffer:16000000});
  for(const line of lines.filter(line=>!line.off)){
    const {color,alpha,box:[l,t,r,b]}=line;
    const c=color.match(/[\d.]+/g).map(Number), opacity=alpha*(c[3]??1);
    const ink=c.slice(0,3).map(x=>color.startsWith('color(srgb ')?x*255:x);
    let lo=2,hi=-1;
    for(let y=Math.max(0,Math.ceil(t));y<Math.min(width*9/16,Math.floor(b));y++)
      for(let x=Math.max(0,Math.ceil(l));x<Math.min(width,Math.floor(r));x++){
        const i=3*(width*y+x), bg=[rgb[i],rgb[i+1],rgb[i+2]], L=lum(bg);
        if(L>=lo&&L<=hi)continue;
        const value=ratio(L,lum(ink.map((channel,j)=>channel*opacity+bg[j]*(1-opacity))));
        if(L<lo){lo=L;line.dark=value;}
        if(L>hi){hi=L;line.bright=value;}
      }
  }
}

export async function run(browser,base,line,start){
  const {evaluate:ev,send,shot}=browser, kb=new Keyboard({send});
  const wait=expr=>browser.waitFor(expr,{timeoutMs:Math.min(19000,Math.max(1,84000-(Date.now()-start)))});
  const press=async(...keys)=>{for(const key of keys)await kb.press(key)};
  const held=()=>ev('__ic.world().seats[0].loadout.skills');
  const assert=async expr=>{if(!await ev(expr))throw Error(expr)};

  const match=base+'?mode=heart&debug=1&seed=505&wpm=35&q='+(line.startsWith('perf')?'high':'medium');
  const ready=async()=>{
    for(let i=0;i<110&&Date.now()-start<66000;i++){
      if(await ev("window.__ic?.ready && !document.querySelector('.ic-boot')"))break;
      await sleep(450);
    }
    await assert("window.__ic?.ready");
    await press('Shift');await wait("!__ic.state().paused && __ic.state().phase==='prep'");
    await sleep(450);
    console.log(await held(),await ev('[__ic.state().quality,__ic.state().gpu]'));
  };
  const size=async(width,scale)=>{
    await send('Emulation.setDeviceMetricsOverride',{width,height:width*9/16,deviceScaleFactor:1,mobile:false});
    await ev('document.documentElement.style.setProperty("--ic-text-scale","'+scale/100+'");dispatchEvent(new Event("resize"))');
    await sleep(210);
  };
  const open=async()=>{
    for(let k=0;k<25&&!await ev("document.activeElement.matches('.ic-change-skill')");k++)await press('Tab');
    await assert("document.activeElement.matches('.ic-change-skill')");
    await press('Enter');
    await wait("document.activeElement.matches('[data-pick-slot]')");
  };
  const snap=async(name,width,selector)=>{
    await ev('Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll(".ic-loadout img[src]")).map(i=>i.decode())]).then(()=>true)');
    // Wait for smooth keyboard navigation to settle before sampling the same pixels twice.
    await sleep(300);
    await ev(`(async()=>{
      const grid=document.querySelector(".ic-loadout__grid");
      if(!grid)return;
      let last=grid.scrollTop, stable=0;
      for(let n=0;n<90 && stable<5;n++){
        await new Promise(requestAnimationFrame);
        stable=grid.scrollTop===last ? stable+1 : 0;
        last=grid.scrollTop;
      }
      if(stable<5)throw Error("Scrolling during sample");
    })()`);
    const m=await ev('('+inspect+')("'+selector+'")');
    if(!m.lines.length)throw Error('empty '+name);
    await shot(out+'/'+name+'.png',{format:'png'});
    await ev(`(()=>{const s=document.createElement("style");s.id="ink-off";s.textContent="${selector},${selector} *{-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration:none!important;-webkit-text-stroke:0!important} ${selector} .ic-word-ink{visibility:hidden!important}";document.head.append(s)})()`);
    const bg=await send('Page.captureScreenshot',{format:'png'});
    await ev("document.getElementById('ink-off').remove()");
    contrast(bg.data,width,m.lines);
    const visible=m.lines.filter(x=>!x.off);
    m.dark=Math.min(...visible.map(x=>x.dark));m.bright=Math.min(...visible.map(x=>x.bright));
    console.log(name,m.grid,m.minFont,m.minButton,m.dark,m.bright,'clip',m.clipped.slice(0,4),'overlap',m.overlap.slice(0,4),'overflow',m.overflow.slice(0,5),
      visible.filter(x=>Math.min(x.dark,x.bright)<7).map(x=>[x.text,x.dark,x.bright]).slice(0,5));
    await save(name,m);
  };
  const sizes=[[1280,100],[1280,150],[1920,100],[1920,150],[2560,100],[2560,150]];
  async function book(){
    const count=await ev("document.querySelectorAll('[data-pick-skill]').length");
    for(const [w,s] of sizes){
      await size(w,s);
      await ev("document.querySelector('[data-pick-slot]').click()");
      await snap([line,'picker',w,s].join('-'),w,'.ic-loadout');
      const traversal=await ev(`(async()=>{
        const all=Array.from(document.querySelectorAll('[data-pick-skill]'));
        const results=[];
        for(const a of all){
          a.focus({preventScroll:true});
          a.scrollIntoView({block:'nearest',behavior:'instant'});
          const g=document.querySelector('.ic-loadout__grid'),d=document.querySelector('.ic-loadout__details');
          const rect=a.getBoundingClientRect(),box=g.getBoundingClientRect();
          const m=(${inspect})('.ic-loadout');
          results.push({id:a.dataset.pickSkill,clip:m.clipped,overlap:m.overlap,name:d.querySelector('h3').textContent,
            visible:rect.top>=box.top-1&&rect.bottom<=box.bottom+1,
            overflow:[d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight],y:g.scrollTop});
        }
        return results;
      })()`);
      if(traversal.length!==count)throw Error('count');
      console.log('traversal',count,traversal.filter(r=>!r.visible||r.clip.length||r.overlap.length||Math.max(...r.overflow)>1).slice(0,2));
      await save('traversal-'+line+'-'+w+'-'+s,traversal);
      await ev(`(()=>{const card=document.querySelector('[data-pick-skill="kiem-khong"]');card.focus({preventScroll:true});card.scrollIntoView({block:'center',behavior:'instant'})})()`);
      await snap([line,'energy',w,s].join('-'),w,'.ic-loadout');
      await ev("document.querySelector('[data-element=all]').click()");
    }
    await press('b');
    await assert("document.activeElement.dataset.pickSkill==='ngu-kiem-giang'");
    await press('s');
    const first=await ev('document.activeElement.dataset.pickSkill');
    await press('s');
    if(first===await ev('document.activeElement.dataset.pickSkill'))throw Error('repeat initial');
    await ev("document.querySelector('[data-element=water]').focus()");
    await press('Enter','ArrowDown');
    await snap(line+'-water',2560,'.ic-loadout');
    await press('ArrowUp');
    await ev("document.querySelector('[data-element=all]').click()");
    await press('ArrowDown');
    const ids=[];
    for(let i=0;i<count;i++){
      ids.push(await ev('document.activeElement.dataset.pickSkill'));
      if(i<count-1)await press('ArrowRight');
    }
    await sleep(550);
    await assert("(()=>{const a=document.activeElement,r=a.getBoundingClientRect(),g=document.querySelector('.ic-loadout__grid').getBoundingClientRect();return !!a.dataset.pickSkill&&r.top>=g.top-1&&r.bottom<=g.bottom+1})()");
    if(new Set(ids).size!==count)throw Error('arrow navigation '+ids);
    await save('arrows-'+line,ids);
    console.log('arrows',ids.length);
  }
  await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'local_storage'});
  await send('HeapProfiler.collectGarbage');
  await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
  // A returning player with long names and shared artwork. Keep the same loadout in both runs.
  const ids=['hoi-kiem-ho-than','phan-than','nguyet-nhan-lien-hoan','van-kiem'];
  const registry=await readFile(root+'/src/content/data/skill-registry.ts','utf8');
  const seen=[...registry.split('export const BASE_SKILLS')[0].matchAll(/\{ id: "([^"]+)", def:/g)].map(m=>m[1]);
  const loadout={v:1,slots:ids.map((id,i)=>({id,since:i+1})),seq:4,seen,unviewed:seen.slice(-8)};
  const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:
    "localStorage.setItem('immortality-cultivation.loadout',"+JSON.stringify(JSON.stringify(loadout))+")"});
  try {
    await send('Page.navigate',{url:match});
    await ready();
    if((await held()).join()!==ids.join())throw Error('profile');
  } finally {
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  }
  if(line.startsWith('perf')){
    for(const [w,s] of line==='perf-base'?sizes.slice(0,1):sizes){
      await size(w,s);
      await sleep(500);
      const runs=[];
      const id=line+'-'+w+'-'+s;
      do {
        const result=await benchmark(ev);
        runs.push(result);
        await save(id,runs);
        console.log(id,runs.length,result.max,result.p95,result.steps.map(x=>x.max));
        await wait('__ic.ready');
        await sleep(450);
      } while(runs[0].max>34 && runs.length<3);
    }
    return;
  }

  if(line==='keys' || line==='after'){
    const probe=(await readFile(root+'/tests/ui/modal-stacking-xa79.test.ts','utf8')).match(/code: `([^`]+)`/s)[1];
    const stacking=await ev(probe);
    if(!stacking.rows.every(x=>x.top&&x.overlayZ>x.wingZ)||stacking.closedZ>=stacking.wingZ)throw Error('xa79');
    await size(1280,150);
    await open();
    await assert("!document.querySelector('.ic-loadout video') && !performance.getEntriesByType('resource').some(r=>r.name.includes('/previews/'))");
    if(line==='after'){
      await book();
      await size(1280,150);
      await ev("document.querySelector('[data-pick-slot]').focus()");
    }
    await press('Tab','Tab','Tab','Tab');
    await assert("document.activeElement.dataset.element==='all'");
    await press('ArrowRight','ArrowRight','Enter','ArrowDown');
    await assert("document.activeElement.dataset.pickSkill==='ngu-kiem-giang'");
    await press('ArrowUp','Tab','Tab','Tab','Tab','Enter','ArrowUp');
    await assert("document.activeElement.dataset.pickSlot==='2'");
    await press('Enter','Enter');
    await assert("document.activeElement.matches('[data-pick-slot=\"2\"]')");
    const replaced=await held();
    await press('ArrowRight','Enter','b','Enter');
    const swapped=await held();
    await ev("document.querySelector('[data-element=new]').focus()");
    await press('Enter','ArrowDown');
    await assert("document.querySelectorAll('[data-pick-skill]:not([hidden])').length===8 && document.activeElement.dataset.pickSkill==='kiem-khong'");
    const playing=id=>wait(`document.querySelector('.ic-loadout video')?.src.endsWith('/${id}.webm') && document.querySelector('.ic-loadout video').currentTime>.2`);
    await playing('void-sword');
    await press('ArrowRight');
    await playing('meteor-fall');
    await snap('after-new',1280,'.ic-loadout');
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await wait("document.documentElement.dataset.motion==='reduce' && !document.querySelector('.ic-loadout video')");
    await press('ArrowLeft'); await sleep(300);
    await assert("!document.querySelector('.ic-loadout video') && document.querySelector('.ic-loadout__still').src.endsWith('sword-space.webp')");
    await send('Emulation.setEmulatedMedia',{features:[]});
    await playing('void-sword');
    const click=async selector=>{
      const point=await ev(`(()=>{const e=document.querySelector('${selector}');const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
      for(const type of ['mouseMoved','mousePressed','mouseReleased'])
        await send('Input.dispatchMouseEvent',{type,...point,button:type==='mouseMoved'?'none':'left',clickCount:1});
    };
    await click('[data-pick-slot="4"]');
    await click('[data-pick-skill="thien-thach"]');
    await click('[data-pick-slot="5"]');
    await click('[data-pick-skill="kiem-khong"]');
    await playing('void-sword');
    const equipped=await held();
    await assert("document.querySelector('.ic-loadout video').muted && document.querySelector('.ic-loadout video').loop");
    await snap('after-equipped',1280,'.ic-loadout');
    await ev("window.lastClip=document.querySelector('.ic-loadout video');true");
    await press('Escape');
    await assert("lastClip.paused && !lastClip.hasAttribute('src') && !document.querySelector('.ic-loadout video')");
    await assert("document.activeElement.matches('.ic-change-skill')");
    await sleep(400);
    await wait('__ic.ready');
    await assert("!document.querySelector('.ic-loadout video')");
    await send('Page.reload');
    await sleep(450);await ready();
    const reload=await held();
    // The closed detail pane is populated on focus. Check the actual trigger and persisted badges here.
    await assert("!document.querySelector('.ic-change-skill .ic-loadout__new:not([hidden])')");
    await assert("JSON.parse(localStorage.getItem('immortality-cultivation.loadout')).unviewed.length===0");
    await press('Enter');
    await wait("__ic.state().banQuyetLive");
    const battle=await held();
    console.log({replaced,swapped,equipped,reload,battle});
    await shot(out+'/after-battle.png',{format:'png'});
    const bar=await ev("Array.from(document.querySelectorAll('.ic-bq__cell[data-slot] .ic-bq__slot-icon')).map(el=>el.dataset.icon)");
    if(!['mirror-selves','bladefall','meteor-fall','sword-space'].every((name,i)=>bar[i+1]?.endsWith('/'+name+'-192.png')))throw Error('bar icons '+bar);
    if(equipped.slice(2).join()!=='thien-thach,kiem-khong'||equipped.join()!==reload.join()||battle.join()!==reload.join()||swapped[1]!==replaced[0]||swapped[0]!==replaced[1])throw Error('persistence');
    return save('keys',{replaced,swapped,equipped,reload,battle,stacking,bar,previews:{lazy:true,reducedStill:true,stopped:true}});
  }
  await open();
  await book();
  await press('Escape');
}

async function benchmark(ev){
  return ev(`(async()=>{
    const click=s=>document.querySelector(s).click();
    const frame=()=>new Promise(requestAnimationFrame);
    const slots=()=>__ic.world().seats[0].loadout.skills;
    const video=()=>document.querySelector('.ic-loadout video');
    const stats=gaps=>({max:Math.max(...gaps),p95:[...gaps].sort((a,b)=>a-b)[Math.ceil(.95*gaps.length)-1]});
    const steps=[];
    const measure=async (name,action,film=false)=>{
      let last=await frame(),start=last,gaps=[];
      action();
      do { const t=await frame();gaps.push(+(t-last).toFixed(2));last=t; } while(last<start+500 || (film && !(video()?.currentTime>.2) && last<start+4500));
      steps.push({name,gaps,...stats(gaps),playing:video()?.currentTime});
    };
    const pick=id=>document.querySelector('[data-pick-skill="'+id+'"]');
    const select=()=>click('[data-pick-slot="2"]');
    const original=[...slots()];
    await measure('open',()=>click('.ic-change-skill'));
    await measure('swap',()=>{select();pick(original[1]).click()});
    if(slots()[0]!==original[1])throw Error('swap');
    for(const id of ['thien-thach','kiem-khong']){
      await measure(id,()=>{
        const card=pick(id);
        card.focus({preventScroll:true});
        card.scrollIntoView({block:'nearest',behavior:'instant'});
        card.click();
      },true);
      if(slots()[0]!==id||!video()||video().hidden||video().paused||!video().currentTime)throw Error(JSON.stringify({id,held:slots(),clip:video()?.outerHTML,time:video()?.currentTime,paused:video()?.paused,motion:document.documentElement.dataset.motion,details:document.querySelector('.ic-loadout__details').innerText,steps}));
    }
    const clip=video();
    await measure('restore',()=>{for(const id of [original[1],original[0]]){pick(id).focus();pick(id).click()}});
    if(slots().join()!==original.join()||!clip.paused||video())throw Error('restore');
    click('.ic-loadout__done');
    return {quality:__ic.state().quality,gpu:__ic.state().gpu,steps,...stats(steps.flatMap(row=>row.gaps))};
  })()`,15000);
}
