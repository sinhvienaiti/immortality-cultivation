// ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-xu23.mjs
// XU23_COMPARE=1 keeps this single browser open between baseline and edits.
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {mkdir,rm,writeFile} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {createServer} from 'vite';
import {createCapture,sleep} from './lib/capture-core.mjs';
import {contrastLine,measureLayering,readFrame,hudBoxes} from './lib/ui-measure.mjs';
import {Keyboard} from './review-keyboard-xu18.mjs';

const root=resolve(import.meta.dirname,'../..'),reviewRoot=resolve(root,'../../../typing-game-review');
const out=reviewRoot+'/captures/tu-tien/ui-xu23';
const base='http://127.0.0.1:3043/';
const configs=[[1280,150],[1280,100],[1920,100],[1920,150]];

async function inspect(layering,boxes,name) {
  const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const box=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
  const {lines,result}=layering('.ic-app',',.ic-wave__gate-name,.ic-wave__title,.ic-wave__legend,.ic-strip,.ic-wave__foot,.ic-bq__cell');
  const ink=lines.filter(l=>!l.fade&&!l.e.closest('button:disabled')).map(({e,r,text})=>{
    let opacity=1,brightness=1;
    for(let a=e;a;a=a.parentElement){
      const style=getComputedStyle(a);
      opacity*=Number(style.opacity);
      brightness*=Number(style.filter.match(/brightness\(([.\d]+)\)/)?.[1]??1);
    }
    return {box:[text,[r.left,r.top,r.right,r.bottom],parseFloat(getComputedStyle(e).fontSize),getComputedStyle(e).color,e.className,null,opacity],brightness};
  });
  const {SLOTS}=await import('/src/content/rules.ts');
  const deck=__ic.world().header.deck.map(w=>w.text);
  const fit=all('.ic-bq__words .ic-bq__cell').map((cell,i)=>{
    const word=cell.querySelector('.ic-bq__word'),probe=word.cloneNode(false);
    probe.style.cssText+=';position:absolute;visibility:hidden;width:max-content';
    word.after(probe);
    const sizes=deck.filter(text=>text.length<=SLOTS[i+1].maxLen).map(text=>{
      probe.replaceChildren(...Array.from(text,c=>{
        const glyph=document.createElement('span');glyph.className='ic-bq__letter';glyph.textContent=c;return glyph;
      }));
      return {text,width:box(probe)[2]};
    });
    probe.remove();
    const widest=sizes.sort((a,b)=>b.width-a.width)[0];
    return {widest,longest:sizes.sort((a,b)=>b.text.length-a.text.length)[0],gap:cell.clientWidth-widest.width,
      font:getComputedStyle(word).fontSize,rows:getComputedStyle(cell).gridTemplateRows,word:word.innerText};
  });
  const posture=q('.ic-hud__posture'),copy=posture.cloneNode(true);
  copy.hidden=false;copy.querySelector('.ic-hud__label').textContent='Posture · Armored boar · Regenerating';
  copy.querySelector('.ic-hud__num').textContent='1,000/1,000';
  posture.after(copy);const postureBottom=copy.getBoundingClientRect().bottom;copy.remove();
  return {name,layering:result,ink,fit,postureBottom,hud:boxes(name==='typing'?'hud-combat':name==='shop'?'shop':'hud'),
    scale:getComputedStyle(document.documentElement).getPropertyValue('--ic-text-scale'),
    bar:box(q('.ic-bq')),wave:box(q('.ic-wave')),core:box(q('.ic-hud__heart')),
    gridOverflow:q('.ic-wave__gates').scrollWidth-q('.ic-wave__gates').clientWidth,
    more:all('.ic-wave__more').length,gates:all('.ic-wave__gate').map(g=>[...g.querySelectorAll('.ic-wave__gate-name>span,.ic-wave__foe')].map(box)),
    bars:all('.ic-hud__left .ic-bar').map(box),
    icons:all('.ic-bq__slot-icon').map(box),
    top:all('.ic-hud__heart,.ic-hud__money,.ic-shop-handle,.kit-qs__corner').map(box),
    wolf:all('.ic-wave__frame>img[src*="phong-lang"],.ic-wave__signs img[src*="crown"]').map(box)};
}
async function stage(browser,stageName){
  const {send,evaluate:ev,shot}=browser;
  const metrics={};
  const keyboard=new Keyboard({send}),press=k=>keyboard.press(k);
  const wait=s=>browser.waitFor(s,{timeoutMs:20000});
  const resize=width=>send('Emulation.setDeviceMetricsOverride',{width,height:width*9/16,deviceScaleFactor:1,mobile:false});
  async function boot(width,scale){
    await send('Page.navigate',{url:'about:blank'});
    await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'local_storage'});
    await wait("location.href==='about:blank' && document.readyState==='complete'");
    await send('HeapProfiler.collectGarbage');
    await resize(width);
    const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:
      'localStorage.setItem("immortality-cultivation.settings",JSON.stringify({v:1,textScale:'+scale+'}))'});
    try{
      await send('Page.navigate',{url:base+'index.html?mode=heart&debug=1&seed=505'});
      await wait('window.__ic?.state().paceCard || window.__ic?.ready');
      if(await ev('__ic.state().paceCard'))await press('Enter');
      for(let attempt=0;attempt<3;attempt++){
        try{await wait("__ic.ready && !document.querySelector('.ic-boot')");break}
        catch(e){if(attempt===2)throw e}
      }
    }finally{await send('Page.removeScriptToEvaluateOnNewDocument',{identifier})}
    await sleep(620);await press('Shift');await wait('!__ic.state().paused');
    await freeze();
  }
  const freeze=()=>ev("if(!document.getElementById('xu23-still')){const s=document.createElement('style');s.id='xu23-still';s.textContent='*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}';document.head.append(s)}");
  for(const [width,scale] of configs){
    await boot(width,scale);
    async function snap(name){
      await sleep(480);
      await ev('document.fonts.ready.then(()=>true)');
      const id=[name,width,scale].join('-'),path=out+'/'+stageName+'-'+id+'.png';
      const m=await ev('('+inspect+')('+measureLayering+','+hudBoxes+',"'+name+'")');
      if(!m.bar[3]||!m.ink.length||+m.scale!==scale/100)throw Error('Missing UI '+id);
      await shot(path,{format:'png'});
      const px=readFrame(path,width);
      for(const l of m.ink)l.ratio=contrastLine(px,l.box,width,{brightness:l.brightness});
      m.contrast=Math.min(...m.ink.map(l=>l.ratio));
      metrics[id]=m;
      await writeFile(out+'/'+stageName+'.json',JSON.stringify(metrics,null,2)+'\n');
      console.log(id,m.wave[3],m.bar[3],m.core[2],m.layering.counts,m.contrast,m.more,m.gridOverflow);
    }
    for(const n of [4,6]){
      if(!await ev('__ic.waveCardDemo('+n+')'))throw Error('Wave '+n);
      await snap('wave-'+n);
    }
    await press('Backquote');await wait("document.querySelector('.ic-shop:not([hidden])')");
    await snap('shop');
    await press('Escape');await ev('__ic.waveCardDemo(null)');
    await press('Enter');await wait('__ic.state().banQuyetLive');
    await wait("__ic.world().words.live.some(w=>w.state==='ready'&&w.text.length>1)");
    await press(await ev("__ic.world().words.live.find(w=>w.state==='ready'&&w.text.length>1).text[0]"));
    await wait("document.querySelector('.ic-bq__cell.is-typing')");
    await snap('typing');
  }
  if(stageName==='after')verify(metrics);
}

function verify(metrics){
  const caps={'1280-100':296,'1280-150':372,'1920-100':297,'1920-150':458};
  for(const [width,scale] of configs){
    const key=width+'-'+scale, factor=width===1920?1.2:1;
    const idle=metrics['wave-6-'+key].bar[3];
    for(const name of ['wave-4','wave-6','shop','typing']){
      const id=name+'-'+key, m=metrics[id];
      const centres=m.top.filter(b=>b[2]).map(b=>b[1]+b[3]/2);
      const badGate=m.gates.some(([label,total,...chips])=>label[1]!==total[1]||
        (key==='1920-100'?chips.some(b=>Math.abs(b[1]+b[3]/2-label[1]-label[3]/2)>1):chips[0][1]<label[1]+label[3]));
      if(m.hud.status!=='PASS'||m.layering.status!=='PASS'||m.contrast<4.5||
         Math.abs(m.core[2]-360*factor)>1||m.postureBottom>=184*factor||
         Math.max(...centres)-Math.min(...centres)>1||m.bar[3]!==idle||m.fit.some(f=>f.gap<0)||
         (name!=='typing'&&(!m.wave[3]||m.wave[3]>caps[key]||m.more||m.gridOverflow||badGate))){
        throw Error('Kiểm tra bố cục thất bại ở '+id);
      }
    }
  }
}
async function main(){
  process.env.TMPDIR='/tmp';
  process.env.ART_MAGICK='/opt/homebrew/bin/magick';
  await mkdir(out,{recursive:true});
  const exceptions=[],networkErrors=[];
  const browser=createCapture({root,reviewRoot,exceptions,networkErrors,
    chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    launch:(cmd,args,opt)=>spawn(cmd,[...args,'--use-mock-keychain','--password-store=basic','--mute-audio','--disable-features=DialMediaRouteProvider'],opt)});
  const vite=await createServer({root,server:{port:3043,host:'127.0.0.1',strictPort:true,hmr:false}});
  const input=process.env.XU23_COMPARE?createInterface({input:process.stdin,output:process.stdout}):null;
  try{
    await vite.listen();await browser.start();console.log('Ready',browser.profile);
    await browser.send('Network.setCacheDisabled',{cacheDisabled:true});
    let pass=input?'before':'after';
    do{
      try{await stage(browser,pass)}
      catch(e){if(!input)throw e;console.error(e)}
      await browser.send('Page.navigate',{url:'about:blank'});
      if(!input)break;
      pass=await input.question('before / after / quit > ');
    }while(['before','after'].includes(pass));
  }finally{
    input?.close();
    try{await browser.cleanup().catch(async e=>{
      if(e.code!=='ENOTEMPTY'||!browser.profile)throw e;
      await rm(browser.profile,{recursive:true,force:true,maxRetries:5});
    })}finally{
      await vite.close();await writeFile(out+'/browser.json',JSON.stringify({exceptions,networkErrors},null,2));
    }
  }
}
await main();
