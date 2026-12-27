// ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-xu21.mjs
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {mkdir,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {createCapture,sleep} from './lib/capture-core.mjs';
import {contrastLine,measureLayering,readFrame} from './lib/ui-measure.mjs';
import {recorder} from './lib/ui-movie.mjs';
import {Keyboard} from './review-keyboard-xu18.mjs';

const root=resolve(import.meta.dirname,'../..'),reviewRoot=resolve(root,'../../../typing-game-review');
const out=reviewRoot+'/captures/tu-tien/ui-compact-xu21';
const owner=reviewRoot+'/owner-review/2026-12-22/tu-tien/ui-compact-xu21';
const base='http://127.0.0.1:3040/';
const configs=[[1920,100],[1280,100],[1920,150],[1280,150]];
const pick={kind:'meaning-pick',text:'thank',wordId:'xu21-thank',ipa:'/θæŋk/',vi:'cảm ơn',choices:['núi','cảm ơn','sông'],answer:1};
const long={...pick,text:'responsibility',wordId:'xu21-responsibility',ipa:'/rɪˌspɒnsəˈbɪləti/',vi:'trách nhiệm, bổn phận phải gánh vác',
  choices:['khả năng tự mình đưa ra quyết định','trách nhiệm, bổn phận phải gánh vác','quyền hạn được trao cho một người']};

function inspect(selector,layering) {
  const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const panel=q(selector),r=panel.getBoundingClientRect(),body=panel.querySelector('.ic-results__body')??panel;
  const box=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]};
  const {result,lines,full}=layering(selector,',.ic-wave__gate-name,.ic-wave__title,.ic-wave__legend,.ic-strip,.ic-wave__foot,.ic-lpanel__result');
  const ink=lines.filter(l=>!l.fade&&!l.e.closest('button:disabled,.ic-lpanel__answer .b')).map(({e,r,text})=>{
    let opacity=1,brightness=1;
    for(let a=e;a;a=a.parentElement){
      const style=getComputedStyle(a);
      opacity*=Number(style.opacity);
      brightness*=Number(style.filter.match(/brightness\(([.\d]+)\)/)?.[1]??1);
    }
    return {box:[text,[r.left,r.top,r.right,r.bottom],parseFloat(getComputedStyle(e).fontSize),getComputedStyle(e).color,e.className,null,opacity],brightness};
  });
  const hud=Object.fromEntries(['.ic-hud__left','.ic-hud__money','.ic-hud__cards','.ic-hud__wave','.kit-qs__corner','.ic-change-skill']
    .map(s=>[s,all(s).filter(e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(box)]));
  const m={box:box(panel),height:r.height,gap:q('.ic-bq').getBoundingClientRect().top-r.bottom,
    dx:r.left+r.width/2-innerWidth/2,scroll:body.scrollHeight-body.clientHeight,client:body.clientHeight,
    overflow:Math.max(body.scrollWidth-body.clientWidth,panel.scrollWidth-panel.clientWidth),hud,layering:result,ink};
  if(selector==='.ic-wave')Object.assign(m,{
    centre:r.right>innerWidth/4&&r.left<innerWidth*.75&&r.bottom>innerHeight/4&&r.top<innerHeight*.75,
    compact:+panel.dataset.compact,cols:+panel.style.getPropertyValue('--wave-cols'),more:all('.ic-wave__more').length,
    gates:all('.ic-wave__chips').map(g=>[...g.children].map(box)),legend:all('.ic-wave__legend>span').map(box),
    species:all('.ic-wave__frame>img').map(e=>[e.src.split('/').pop(),box(e)]),
    gridOverflow:q('.ic-wave__gates').scrollWidth-q('.ic-wave__gates').clientWidth});
  if(selector==='.ic-results')Object.assign(m,{
    groups:all('.ic-book__title').map(e=>[e.innerText,full(e),full(e.nextElementSibling)]),
    words:all('.ic-book__word').map(e=>[e.innerText,box(e)]),columns:getComputedStyle(q('.ic-book__list')).gridTemplateColumns});
  if(selector==='.ic-lpanel')Object.assign(m,{hudGap:r.left-box(q('.ic-hud__left'))[2],
    focus:box(document.activeElement),close:box(q('.ic-lpanel__close'))});
  return m;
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

function observeResults(){
  const w=__ic.world();
  w.economy.wallets[0].linhSa=12345;
  w.phase='boss';w.waves.index=w.waves.total;w.waves.bossStarted=true;
  return new Promise(resolve=>{
    const root=document.querySelector('.ic-results');
    const observer=new MutationObserver(()=>{
      if(!root.dataset.revealing)return;
      observer.disconnect();resolve(true);
    });
    observer.observe(root,{attributes:true});
  });
}

async function stage(ctx,command){
  const {browser,metrics}=ctx,{send,evaluate:ev,shot}=browser;
  const keyboard=new Keyboard({send}),press=k=>keyboard.press(k);
  const wait=s=>browser.waitFor(s,{timeoutMs:20000});
  const resize=width=>send('Emulation.setDeviceMetricsOverride',{width,height:width*9/16,deviceScaleFactor:1,mobile:false});
  async function boot(width=1920,scale=100,still=true){
    await send('Page.navigate',{url:'about:blank'});
    await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'local_storage'});
    await resize(width);
    const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:
      'localStorage.setItem("immortality-cultivation.settings",JSON.stringify({v:1,textScale:'+scale+'}))'});
    try{
      await send('Page.navigate',{url:base+'index.html?mode=heart&debug=1&seed=505'});
      await wait('window.__ic?.state().paceCard || window.__ic?.ready');
      if(await ev('__ic.state().paceCard'))await press('Enter');
      await wait("__ic.ready && !document.querySelector('.ic-boot')");
    }finally{await send('Page.removeScriptToEvaluateOnNewDocument',{identifier})}
    await sleep(620);await press('Shift');await wait('!__ic.state().paused');
    if(still)await freeze();
  }
  const freeze=()=>ev("if(!document.getElementById('xu21-still')){const s=document.createElement('style');s.id='xu21-still';s.textContent='*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}';document.head.append(s)}");
  async function open(question){
    if(!await ev('__ic.openReview(['+JSON.stringify(question)+'])'))throw Error('Review unavailable');
    await press('Tab');await press('ArrowDown');
  }
  async function snap(name,selector,width,scale){
    if(name!=='review-long-wrong')await ev("Promise.all([document.fonts.ready,...[...document.querySelectorAll('"+selector+" img[src]')].map(e=>e.decode())]).then(()=>true)");
    if(name!=='review-long-wrong')await sleep(240);
    const id=[name,width,scale].join('-'),path=out+'/'+id+'.png';
    const m=await ev('('+inspect+')("'+selector+'",'+measureLayering+')');
    if(!m.height||!m.ink.length)throw Error('Panel closed: '+id);
    await shot(path,{format:'png'});
    if(name==='review-long-wrong')m.closeReachable=await ev("(()=>{const p=document.querySelector('.ic-lpanel');p.scrollTop=p.scrollHeight;const c=p.querySelector('.ic-lpanel__close').getBoundingClientRect();return c.bottom+6<=p.getBoundingClientRect().bottom})()");
    const px=readFrame(path,width);
    for(const l of m.ink)l.ratio=contrastLine(px,l.box,width,{brightness:l.brightness});
    m.contrast=Math.min(...m.ink.map(l=>l.ratio));
    metrics[id]=m;
    await writeFile(out+'/metrics.json',JSON.stringify(metrics,null,2)+'\n');
    console.log(id,m.height,m.gap,m.scroll,m.contrast,m.layering.counts,m.cols??m.groups??m.hudGap);
  }
  if(command==='panels'){
    await boot();
    for(const [k,name] of [['Escape','pause'],['Backquote','shop']]){
      await press(k);await sleep(650);await shot(out+'/'+name+'.png',{format:'png'});await press('Escape');await sleep(350);
    }
  }
  if(command==='movie'){
    await boot(1920,100,false);
    ctx.movie=await recorder({send,reviewRoot,out,outputFile:owner+'/ui-compact-xu21.mp4',intro:false});
    await ev('__ic.waveCardDemo(6)');await sleep(450);
    await ctx.movie.clip('Wave 6',3.5);
    await ev('__ic.waveCardDemo(null)');await open(pick);
    await ctx.movie.clip('Review',2);await press('ArrowUp');await ctx.movie.clip('Review choices',1.5);
    await press('Escape');
    await boot(1920,100,false);
    metrics.typed=await typeBook(ev,press,wait);
    await ev('('+observeResults+')()');
    await ctx.movie.clip('Results',5);
    await ctx.movie.close();ctx.movie=null;
    await wait("document.querySelector('.ic-results:not([hidden]):not([data-revealing])')");
  }
  if(command==='wrong'){
    await boot(1280,150);await open(long);await sleep(600);
    await ev("document.fonts.ready.then(()=>true)");
    // Hold the 1.8 s correction while CDP reads geometry and captures the pixels.
    await press('ArrowUp');
    await send('Emulation.setVirtualTimePolicy',{policy:'pause'});
    await press('Enter');
    await snap('review-long-wrong','.ic-lpanel',1280,150);
  }
  for(const [w,t] of configs){
    if(command==='wave'||command==='review'){
      await boot(w,t);
      if(command==='wave'){
        await ev('__ic.waveCardDemo(6)');await sleep(640);
        await snap('wave-6','.ic-wave',w,t);
      }else{
        await open(pick);await snap('review-pick','.ic-lpanel',w,t);
      }
    }
    if(command==='results'){
      await freeze();await resize(w);
      await ev("document.documentElement.style.setProperty('--ic-text-scale','"+t/100+"');window.dispatchEvent(new Event('resize'))");
      await sleep(400);await snap('win-book','.ic-results',w,t);
    }
  }
}

async function main(){
  process.env.TMPDIR='/tmp';
  process.env.ART_MAGICK='/opt/homebrew/bin/magick';
  for(const dir of [out,owner])await mkdir(dir,{recursive:true});
  const exceptions=[],networkErrors=[];
  const browser=createCapture({root,reviewRoot,exceptions,networkErrors,
    chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    launch:(cmd,args,opt)=>spawn(cmd,[...args,'--use-mock-keychain','--password-store=basic','--mute-audio','--disable-features=DialMediaRouteProvider'],opt)});
  const vite=await createServer({root,server:{port:3040,host:'127.0.0.1',strictPort:true,hmr:false}});
  const ctx={browser,metrics:{}};
  try{
    await vite.listen();await browser.start();console.log('Ready',browser.profile);
    // Run the timed correction last so the film always uses the real clock.
    for(const step of ['panels','wave','review','movie','results','wrong'])await stage(ctx,step);
  }finally{
    try{await ctx.movie?.close()}finally{
      try{await browser.cleanup().catch(async e=>{
        if(e.code!=='ENOTEMPTY'||!browser.profile)throw e;
        await rm(browser.profile,{recursive:true,force:true,maxRetries:5});
      })}finally{
        await vite.close();await writeFile(out+'/browser.json',JSON.stringify({exceptions,networkErrors},null,2));
      }
    }
  }
}
await main();

