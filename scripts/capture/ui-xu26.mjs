// ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-xu26.mjs
// One Chrome session. Enter e.g. "1 before 1280", "1 after 1920", then "quit".
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve, basename } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { createServer } from 'vite';
import { createCapture, sleep } from './lib/capture-core.mjs';
import { contrastLine, readFrame, measureLayering } from './lib/ui-measure.mjs';
import { tour } from './lib/ui-tour.mjs';
import { Keyboard } from './review-keyboard-xu18.mjs';

const root = resolve(import.meta.dirname,'../..');
const reviewRoot = resolve(root,'../../../typing-game-review');
const out = reviewRoot+'/captures/tu-tien/ui-xu26';
const save = (file,data) => writeFile(out+'/'+file+'.json',JSON.stringify(data,null,2)+'\n');

function focusState() {
  const el=document.activeElement, r=el.getBoundingClientRect(), s=getComputedStyle(el);
  const x=r.x+r.width/2, y=r.y+r.height/2;
  return {id:el.id||el.className||el.localName, text:el.innerText?.trim().slice(0,38),
    visible:el.matches(':focus-visible'), outline:s.outline, box:[r.x,r.y,r.width,r.height],
    exposed:el.contains(document.elementFromPoint(x,y)), panel:window.__ic?.state().panel};
}

function inspect(selector,layering) {
  const root=document.querySelector(selector);
  const {result,lines,clip}=layering(selector,',.ic-wave__gate-name,.ic-wave__title,.ic-wave__legend,.ic-strip,.ic-wave__foot,.ic-bq__cell,.ic-lpanel__result');
  const overflow=[],small=[],vietnamese=[],debug=[],targets=[];
  const ink=lines.filter(l=>!l.fade).map(({e,r,text})=>{
    const style=getComputedStyle(e), size=parseFloat(style.fontSize);
    let alpha=1,brightness=1;
    for(let p=e;p;p=p.parentElement){
      const s=getComputedStyle(p);
      alpha*=Number(s.opacity);
      brightness*=Number(s.filter.match(/brightness\(([.\d]+)\)/)?.[1]??1);
    }
    const label=[text,e.className||e.localName];
    if(size<14)small.push([...label,size]);
    if(/[ăâđêôơưàáãảạ-ỹèéìíòóõùúý]/iu.test(text)&&!e.closest('.ic-book__vi,.ic-lpanel__choice,.ic-lpanel__answer,.ic-lpanel__mean,.ic-lpanel__ipa,.ic-bq__note,.ic-book__ipa'))vietnamese.push(label);
    if(/\b(debug|undefined|null|nan|todo|fps|placeholder|localhost|devtools)\b|__ic|\[object Object\]/i.test(text))debug.push(label);
    return {box:[text,[r.left,r.top,r.right,r.bottom],size,style.color,label[1],null,alpha],brightness,
      disabled:!!e.closest(':disabled,[aria-disabled=true]')};
  });
  for(const e of [root,...root.querySelectorAll('*')]){
    if(!e.clientWidth||!e.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
    const r=e.getBoundingClientRect();
    if(e.scrollWidth>e.clientWidth+1&&!/auto|scroll/.test(getComputedStyle(e).overflowX))
      overflow.push([e.className||e.localName,e.scrollWidth-e.clientWidth]);
    if(e.matches('button,input,select,[role=button]')&&clip(e,r)&&(r.width<32||r.height<32))
      targets.push([e.className||e.localName,e.innerText,r.width,r.height]);
  }
  return {...result,ink,overflow,small,targets,vietnamese,debug,
    scale:+getComputedStyle(document.documentElement).getPropertyValue('--ic-text-scale')||1};
}

async function main(){
  process.env.TMPDIR='/tmp';
  process.env.ART_MAGICK='/opt/homebrew/bin/magick';
  await mkdir(out,{recursive:true});
  await writeFile(out+'/ABOUT.md','purpose: Rà bố cục, chữ và bàn phím ở bốn cấu hình Tu Tiên.\nmade-by: Codex xu26\ndoc: docs/codex-queue/xu26-report.md\ndelete-when: Khi chủ dự án duyệt xu26.\n');
  const exceptions=[], networkErrors=[];
  const browser=createCapture({root,reviewRoot,exceptions,networkErrors,
    chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    launch:(cmd,args,opt)=>spawn(cmd,[...args,'--mute-audio','--use-mock-keychain','--password-store=basic','--disable-features=DialMediaRouteProvider'],opt)});
  const vite=await createServer({root,server:{host:'127.0.0.1',port:3066,hmr:false}});
  const input=createInterface({input:process.stdin,output:process.stdout});
  try {
    await vite.listen(); await browser.start();
    await browser.send('Network.setCacheDisabled',{cacheDisabled:true});
    console.log(browser.profile);
    for(;;){
      const line=await input.question('batch before/after width [scale] / quit > ');
      if(line==='quit')break;
      const start=Date.now();
      try {
        const mod=await import(import.meta.url+'?'+start);
        await mod.run(browser,vite.resolvedUrls.local[0],line);
      } catch(e) {
        console.error(e,await browser.evaluate('document.body.innerText.slice(0,600)').catch(()=>null));
      }
      await browser.send('Page.navigate',{url:'about:blank'});
      console.log((Date.now()-start)/1000,'s',exceptions.length,networkErrors.length);
      await save('browser',{exceptions,networkErrors});
    }
  } finally {
    input.close();
    try { await browser.cleanup().catch(async e=>{
      if(e.code!=='ENOTEMPTY'||!browser.profile)throw e;
      await rm(browser.profile,{recursive:true,force:true,maxRetries:5});
    }); } finally { await vite.close(); }
  }
}
if(!new URL(import.meta.url).search)await main();

export async function run(browser,base,line){
  if(line==='test')return testWithChrome(browser,base);
  const [batch,pass,w,t]=line.trim().split(/\s+/),width=Number(w);
  if(!['1','2','confirm','3'].includes(batch)||!['before','after'].includes(pass)||![1280,1920].includes(width))throw Error(line);
  const {send,evaluate:ev,shot}=browser;
  const kb=new Keyboard({send}), wait=s=>browser.waitFor(s,{timeoutMs:18000});
  const focus=()=>ev('('+focusState+')()');
  let log,scale,metrics;
  function reset(n){scale=n;log=[];metrics={};}
  const persist=()=>save([batch,pass,width,scale].join('-'),{metrics,log});
  async function press(...keys){
    for(const key of keys){
      await kb.press(key); await sleep(55);
      log.push({key,...await focus()});
    }
  }
  async function tabTo(selector){
    for(let i=0;i<25;i++){
      if(await ev('document.activeElement.matches('+JSON.stringify(selector)+')'))return;
      await press('Tab');
    }
    throw Error('Tab → '+selector);
  }
  async function snap(name,selector='.ic-app',path){
    await wait('document.querySelector('+JSON.stringify(selector)+')?.offsetWidth');
    if(!path)await sleep(340);
    await wait(`document.querySelector('${selector}').checkVisibility({opacityProperty:true,visibilityProperty:true})`);
    await ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
    await ev(`Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll('${selector} img[src]')).filter(i=>i.offsetWidth).map(i=>i.decode())]).then(()=>true)`);
    const id=[pass,name,width,scale].join('-'), file=path??out+'/'+id+'.png';
    const m=await ev('('+inspect+')('+JSON.stringify(selector)+','+measureLayering+')');
    if(!m.ink.length||m.scale!==scale/100)throw Error(id+' '+m.scale);
    m.focus=await focus();
    await shot(file,{format:'png'});
    const px=readFrame(file,width);
    for(const l of m.ink)l.ratio=contrastLine(px,l.box,width,{brightness:l.brightness});
    m.low=m.ink.filter(l=>l.ratio!==null&&l.ratio<4.5).map(l=>[l.box[0],l.box[4],l.ratio,l.disabled]);
    metrics[name]=m;
    await persist();
    console.log(id,Object.values(m.counts).join('/'),['overflow','small','targets','vietnamese','debug','low'].map(k=>m[k].length).join('/'),m.focus.id,m.focus.visible);
  }
  async function boot(){
    await send('Page.navigate',{url:'about:blank'});
    await wait("location.href==='about:blank' && document.readyState==='complete'");
    await send('HeapProfiler.collectGarbage');
    await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'local_storage'});
    await send('Emulation.setDeviceMetricsOverride',{width,height:width*9/16,deviceScaleFactor:1,mobile:false});
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:
      'localStorage.setItem("immortality-cultivation.settings",JSON.stringify({v:1,textScale:'+scale+'}))'});
    try{
      await send('Page.navigate',{url:base+'?mode=heart&debug=1&seed=505'});
      await wait('window.__ic?.state().paceCard');
      await press('Enter');
      await wait("__ic.ready && !document.querySelector('.ic-boot')");
    }finally{await send('Page.removeScriptToEvaluateOnNewDocument',{identifier})}
    await sleep(700);await press('Shift');await wait('!__ic.state().paused');
  }
  const api={type:key=>kb.press(key),recordKey:(key,state)=>log.push({key,...state}),browser,base,width,pass,ev,send,wait,press,tabTo,snap,reset,persist,focus};
  if(batch==='2')return settings(api);
  for(const n of t?[Number(t)]:[150,100]){
    reset(n);
    await boot();
    try{
      if(batch==='confirm'){
        await press('Escape','ArrowUp','Enter');
        await snap('confirm','.ic-menu');
        await press('Escape');
        if(pass==='after')await wait("document.activeElement.matches('.ic-menu__item:last-child') && !document.querySelector('.ic-menu__hint').textContent");
      }else await (batch==='1'?combat:results)(api);
    }finally{await persist()}
  }
}

async function combat({ev,press,wait,tabTo,snap}){
  for(const [name,wave] of [['wave',6],['boss','boss']]){
    if(!await ev('__ic.waveCardDemo('+JSON.stringify(wave)+')'))throw Error(name);
    await snap(name);
  }
  await ev('__ic.waveCardDemo(null)');
  await tabTo('.ic-shop-handle'); await press('Enter');
  await wait("document.querySelector('[data-ui=shop-strip]:not([hidden])')");
  await tabTo('.ic-shop__item'); await press('ArrowDown','ArrowUp');
  await snap('strip');
  await press('Escape');
  await wait("document.querySelector('[data-ui=shop-strip]').hidden");
  await press('Backquote');
  await wait("document.activeElement.matches('.ic-shop__item')");
  await press('Tab','ArrowRight','ArrowLeft');
  await snap('shop');
  await press('ArrowDown'); await snap('placing');
  await press('Escape'); await wait('!__ic.state().shop');
  await tabTo('.ic-change-skill'); await press('Enter','Tab','Tab','Tab','ArrowDown','ArrowUp');
  await snap('skill');
  await press('Escape');
  await wait("document.querySelector('.ic-slot4-choice').hidden");
  await tabTo('.ic-change-skill'); await press('Enter','ArrowDown','ArrowUp','Enter');
  await wait("__ic.ready && document.querySelector('.ic-slot4-choice').hidden");
  await tabTo('.ic-shop-handle');
  await press('Backquote');await wait('__ic.state().shop');
  await press('Escape');await wait('!__ic.state().shop');
  // Start the wave with the normal Enter binding after leaving the HUD buttons.
  await ev('document.activeElement.blur()');
  await press('Enter');await wait('__ic.state().banQuyetLive');
  await ev('__ic.setSpeed(4)');await wait('__ic.state().live>0');
  await ev('__ic.setSpeed(1)');await snap('hud');
  await press('Escape');await wait('__ic.state().menu');
  await press('Enter');await wait('__ic.state().countdown');
  await snap('countdown');
  await press('Tab','ArrowDown','Escape');
}

// Reuse the real tour through Accessibility. Stop there, before it starts
// changing options, playing another match or navigating to Meditation Hall.
async function settings({recordKey,browser,base,width,pass,ev,send,wait,press,tabTo,snap,reset,persist,focus}){
  const command=width===1280?'720':'1080';
  const done=Symbol('settings complete');
  const panel='.kit-qs__dialog[data-panel="settings"] .kit-qs__panel';
  const {rename}=await import('node:fs/promises');
  const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:
    'window.addEventListener("keydown",e=>window.probeKey?.(e,performance.now()),true)'});
  try{
    for(const scale of [150,100]){
      reset(scale);
      const files=[];
      const capture={...browser,
        async shot(path){
          const name=basename(path).replace(/-\d+-\d+\.png$/,'');
          const selector=name==='home'?'.ic-pace':name.startsWith('settings-')?panel:'.ic-menu';
          if(name==='home'){
            // The first tour configuration is 150% at 720p, 100% at 1080p.
            if(width===1280&&scale===100)await press('F1','Enter','ArrowRight','ArrowRight','Escape');
            if(width===1920&&scale===150)await press('F1','ArrowUp','Enter','ArrowLeft','ArrowLeft','Escape');
            await press('Tab','ArrowUp');
          }
          if(name==='pause')await press('Tab','ArrowUp');
          if(name==='knowhow')await press('Tab','ArrowDown','Enter');
          await sleep(180);
          await snap(name,selector,path);
          files.push([path,out+'/'+[pass,name,width,scale].join('-')+'.png']);
          if(name==='pause'&&pass==='after'){
            await press('ArrowUp','Enter');
            await snap('confirm','.ic-menu');
            await press('Escape');
            await wait("document.activeElement.matches('.ic-menu__item:last-child') && !document.querySelector('.ic-menu__hint').textContent");
            await press('ArrowDown');
          }
          if(['settings-general','settings-typing','settings-display','settings-audio'].includes(name)){
            await press('Enter','ArrowDown','ArrowUp','Tab');
            await tabTo('#ic-tab-'+name.slice(9));
          }
          if(name==='settings-controls'){
            await press('Enter','Enter');
            await wait("document.querySelector('.ic-bindings [data-target]')");
            await snap('bindings',panel);
            await press('Escape','ArrowUp');
            await snap('keys-end',panel);
            await tabTo('#ic-tab-controls');
          }
          if(name==='settings-accessibility'){
            await press('Enter','Enter','ArrowDown','Escape','Escape');
            await wait('__ic.state().menu');
            await press('Escape'); await wait('!__ic.state().paused');
            throw done;
          }
        },
        async send(method,params,...args){
          const result=await send(method,params,...args);
          if(method==='Input.dispatchKeyEvent'&&params.type==='keyUp')recordKey(params.code,await focus());
          return result;
        },
      };
      try{await tour({capture,out,base,reviewRoot,command})}
      catch(e){if(e!==done)throw e}
      finally{
        await persist();
        for(const [from,to] of files)await rename(from,to);
        await rm(out+'/'+command+'.json',{force:true});
      }
    }
  }finally{await send('Page.removeScriptToEvaluateOnNewDocument',{identifier})}
}
async function typeBook(ev,press,wait) {
  await press('Enter');
  await wait('__ic.state().banQuyetLive');
  await ev('__ic.world().phaseEndsAt=__ic.world().tick+36000;__ic.setSpeed(5)');
  const seen=new Set(),clean=new Set(),typed=[];
  for(let n=0;seen.size<10&&n<350;n++){
    const ready=await ev("__ic.world().words.live.filter(w=>w.state==='ready').map(({wordId,text,group})=>({wordId,text,group}))");
    ready.sort((a,b)=>Number(b.group==='new')-Number(a.group==='new')||Number(seen.has(a.wordId))-Number(seen.has(b.wordId)));
    const w=ready[0];
    if(!w){await sleep(100);continue}
    if(w.group==='known'&&clean.size<3)clean.add(w.wordId);
    const wrong=w.group==='known'&&!clean.has(w.wordId),letters=[...w.text];
    if(wrong)letters.splice(letters.length-1,0,letters.at(-1)==='z'?'x':'z');
    const before=await ev('__ic.state().words');
    for(const c of letters){await press(c);await sleep(18)}
    await wait('__ic.state().words>'+before);
    seen.add(w.wordId);typed.push({...w,wrong});
  }
  await ev('__ic.setSpeed(1)');
  if(seen.size<10||!await ev('__ic.resultsBookDemo(3)'))throw Error('Insufficient vocabulary');
  return typed;
}

async function results({ev,press,type,wait,snap,tabTo}){
  await tabTo('.ic-change-skill');
  const q={text:'thank',wordId:'xu26-thank',ipa:'/θæŋk/',vi:'cảm ơn',choices:['núi','cảm ơn','sông'],answer:1};
  for(const kind of ['meaning-pick','meaning-type','listening']){
    if(!await ev('__ic.openReview(['+JSON.stringify({...q,kind})+'])'))throw Error(kind);
    if(kind==='meaning-pick'){
      await press('Tab','ArrowDown');
      await snap('review','.ic-lpanel');
      await press('ArrowUp','Enter');
      await snap('correction','.ic-lpanel');
    }else{
      if(kind==='listening')await press('Tab','Enter');
      await press('t','h');
      await snap(kind,'.ic-lpanel');
    }
    if(await ev("__ic.state().panel==='review'"))await press('Escape');
    await wait("__ic.state().panel!=='review'");
  }
  if(await ev("document.activeElement.matches('.ic-change-skill')"))await press('Escape','Enter');
  // As in xu21, type real words for the book, then drive only the end conditions.
  await typeBook(ev,type,wait);
  await ev("(()=>{const w=__ic.world(); w.phase='boss';w.waves.index=w.waves.total;w.waves.bossStarted=true})()");
  await wait("__ic.state().panel==='results' && !document.querySelector('.ic-results[data-revealing]')");
  await snap('win','.ic-results');
  await press('ArrowRight','ArrowLeft','ArrowLeft');
  await wait("document.activeElement.matches('.ic-book__word')");
  await press('Enter');
  await snap('book','.ic-results');
  await tabTo('.ic-results button[data-tier=primary]');
  await press('Enter');
  await wait('__ic.ready&&!__ic.state().finished&&!__ic.state().paused');
  await sleep(1600);
  await ev('__ic.world().formation.heart=0');
  await wait("__ic.state().panel==='results'");
  await press('Tab','ArrowLeft');
  await snap('loss','.ic-results');
  await press('Escape'); await wait('__ic.state().paceCard');
}

// XA79 expects the active Chrome on localhost. Accept only its single,
// checked-in stylesheet probe. Never evaluate arbitrary request content.
async function testWithChrome(browser,base){
  const {createServer:serve}=await import('node:http');
  const {readFile}=await import('node:fs/promises');
  const {once}=await import('node:events');
  const spec=await readFile(root+'/tests/ui/modal-stacking-xa79.test.ts','utf8');
  const probe=spec.match(/code: `([^`]+)`/s)?.[1];
  if(!probe)throw Error('XA79 probe missing');
  await browser.send('Page.navigate',{url:base+'?mode=heart'});
  await browser.waitFor("!!document.querySelector('.ic-overlay')",{timeoutMs:18000});
  const server=serve(async (req,res)=>{
    try{
      if(req.method!=='POST'||req.headers.origin)throw Error('Local test only');
      let data='';
      for await(const chunk of req){data+=chunk;if(data.length>8192)throw Error('Too long')}
      if(JSON.parse(data).code!==probe)throw Error('Unexpected probe');
      const result=await browser.evaluate(probe);
      await save('xa79',result);
      res.end(JSON.stringify({result}));
    }catch(error){res.writeHead(400);res.end(JSON.stringify({error:String(error)}))}
  });
  server.listen(3179,'127.0.0.1');
  await once(server,'listening');
  try{
    const child=spawn('../../.local/bin/heavy.sh',['npx','vitest','run','tests/ui','tests/app'],
      {cwd:root,stdio:'inherit',env:{...process.env,XA79_BROWSER:'1'}});
    const [status]=await once(child,'exit');
    if(status!==0)throw Error('Vitest '+status);
  }finally{server.close()}
}
