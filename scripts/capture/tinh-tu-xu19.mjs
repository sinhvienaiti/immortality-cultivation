// ../../.local/bin/heavy.sh --gpu node scripts/capture/tinh-tu-xu19.mjs [before|after|video|panels]
// Without an argument, rebuild between stdin commands and finish with quit.
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { preview } from 'vite';
import { createCapture, sleep } from './lib/capture-core.mjs';
import { measureLayering, contrastLine, readFrame } from './lib/ui-measure.mjs';
import { recorder } from './lib/ui-movie.mjs';

const root = resolve(import.meta.dirname, '../..');
const reviewRoot = resolve(root, '../../../typing-game-review');
const out = reviewRoot + '/captures/tu-tien/tinh-tu-xu19';
const owner = reviewRoot + '/owner-review/2026-12-22/tu-tien/tinh-tu-xu19';
const pairs = [[1280,150],[1920,100]];
const magick = process.env.ART_MAGICK = '/opt/homebrew/bin/magick';
process.env.TMPDIR = '/tmp';

function inspect(selector, layering, longest = []) {
  const {result, lines, full} = layering(selector, ',.tt-paper,.tt-words li,.tt-kq li,.tt-keys');
  const scroll = document.querySelector('.tt-rows,.tt-kq,.tt-end__body');
  const ink = lines.filter(l=>!l.fade).map(({e,r,text})=>({
    box:[text,[r.left,r.top,r.right,r.bottom],e.className,getComputedStyle(e).color],
    brightness:Number(getComputedStyle(e.closest('.tt-row')??e).filter.match(/brightness\(([.\d]+)\)/)?.[1]??1),
    word:!!e.closest('.tt-word'),
  }));
  // Corner badges may extend past a paper. Check both against the painting,
  // and check the text separately against its own paper.
  const overflow = [...document.querySelectorAll(selector+',.tt-main,.tt-note,.tt-water,.tt-word,.tt-rows,.tt-kq,.tt-end__body')]
    .filter(e=>e.scrollWidth>e.clientWidth+1 || (e!==scroll && e.scrollHeight>e.clientHeight+1))
    .map(e=>e.className);
  const painting = document.querySelector('.tt-water')?.getBoundingClientRect();
  const badges=[];
  if(painting)for(const p of document.querySelectorAll('.tt-paper')){
    const r=p.getBoundingClientRect(), icon=p.querySelector('.tt-icon')?.getBoundingClientRect();
    for(const b of [r,icon])if(b && (b.left<painting.left || b.top<painting.top || b.right>painting.right || b.bottom>painting.bottom))overflow.push(p.className);
    if(icon)badges.push({top:Math.max(0,r.top-icon.top),right:Math.max(0,icon.right-r.right)});
    for(const {e,r:line} of lines)if(p.contains(e) && (line.left<r.left || line.right>r.right || line.top<r.top || line.bottom>r.bottom))overflow.push(e.className);
  }
  let wordFit;
  const word=document.querySelector('.tt-paper .tt-word');
  if(word && longest.length){
    const probe=word.cloneNode(false);
    probe.style.cssText='position:absolute;visibility:hidden;width:max-content;padding:0';
    word.parentElement.append(probe);
    const widths=longest.map(text=>{probe.textContent=text;return [text,probe.getBoundingClientRect().width]});
    probe.remove();
    const [widest,width]=widths.sort((a,b)=>b[1]-a[1])[0];
    const available=word.clientWidth-parseFloat(getComputedStyle(word).paddingRight);
    wordFit={tested:longest.length,widest,width,available};
    if(width>available)overflow.push(widest);
  }
  // The Mastered label shares a line with the mastery text: same baseline.
  const done=lines.find(l=>l.text.trim()==='Mastered');
  const mate=done && lines.find(l=>l.e!==done.e && l.e.closest('.tt-progress')===done.e.closest('.tt-progress'));
  const masteredOffset=mate && Math.round((done.r.bottom-mate.r.bottom)*10)/10;
  if(Math.abs(masteredOffset)>1.5)overflow.push('tt-done off the line by '+masteredOffset);
  const note=document.querySelector('.tt-note:not(:empty)');
  return {...result,ink,overflow,badges,wordFit,masteredOffset,
    note:note && [note.scrollHeight,note.clientHeight],focus:document.activeElement.textContent?.trim().slice(0,30),
    scroll:scroll && scroll.scrollHeight-scroll.clientHeight,
    rows:[...document.querySelectorAll('.tt-row')].filter(full).length,
    papers:[...document.querySelectorAll('.tt-paper')].map(e=>[e.className,e.querySelector('.tt-word').textContent]),
    root:document.documentElement.style.fontSize,px:getComputedStyle(document.documentElement).fontSize};
}

export function board(){
  const args=['-background','#101014','-fill','#f2ebdd','-font','/System/Library/Fonts/Supplemental/Arial.ttf','-pointsize','32'];
  for(const [w,t] of pairs){
    const size=w+' × '+w*9/16+'   ·   '+t+'%';
    args.push('(','-size','1200x80','-gravity','center','caption:Trước   ·   '+size,'caption:Sau   ·   '+size,'+append',')');
    for(const name of ['home','home-locked','mantra','session','end']){
      args.push('(');
      for(const stage of ['before','after'])args.push('(',out+'/'+stage+'-'+name+'-'+w+'-'+t+'.png','-resize','1200x675',')');
      args.push('+append',')');
    }
  }
  execFileSync(magick,[...args,'-append','-quality','94',owner+'/board-before-after.jpg']);
}

export async function capture(browser,base,stage){
  if(!['before','after','video','panels'].includes(stage))throw Error('Unknown stage');
  const {send,evaluate:ev,shot,waitFor}=browser;
  const wait=expr=>waitFor(expr,{timeoutMs:20000});
  const frames=()=>ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
  const before=stage==='before', video=stage==='video';
  const samples=stage==='panels'?JSON.parse(await readFile(out+'/after.json','utf8')):{};
  const pass=stage==='panels'?'after':stage;
  const trial=await readFile(root+'/src/content/data/trial-set.ts','utf8');
  const longest=[...new Set([...trial.matchAll(/text: "([a-z]{8})"/g)].map(m=>m[1]))];
  const configs=before?pairs:[[1280,100],...pairs,[1920,150]];
  async function key(key){
    const code=key.length>1?key:(/\d/.test(key)?'Digit':'Key')+key.toUpperCase();
    const windowsVirtualKeyCode=({Enter:13,Escape:27,Tab:9,Shift:16,PageDown:34,PageUp:33,ArrowDown:40,ArrowUp:38})[key]??key.toUpperCase().charCodeAt(0);
    for(const type of ['rawKeyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,code,key,windowsVirtualKeyCode});
  }
  async function type(text,ms=0){for(const c of text){await key(c);if(ms)await sleep(ms)}}
  async function resize(width,scale){
    await send('Emulation.setDeviceMetricsOverride',{width,height:width*9/16,deviceScaleFactor:1,mobile:false});
    await frames();
    const size=scale*(before?1:Math.max(1,Math.min(1.2,width/1600)));
    await ev('document.documentElement.style.fontSize="'+size+'%"');
    await frames();
  }
  const persist=()=>writeFile(out+'/'+pass+'.json',JSON.stringify(samples,null,2)+'\n');
  async function snap(name,w,t,selector='.tt-app'){
    const id=[name,w,t].join('-'),path=out+'/'+pass+'-'+id+'.png';
    await ev('Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll("'+selector+' img[src]"),i=>i.decode())]).then(()=>true)');
    await sleep(180);
    const probe=name==='session' && w===1280 && t===150 && !before ? longest : [];
    const m=await ev('('+inspect+')("'+selector+'",'+measureLayering+','+JSON.stringify(probe)+')');
    await shot(path,{format:'png'});
    samples[id]=m;
    if(!before){
      const px=readFrame(path,w);
      for(const line of m.ink)line.contrast=contrastLine(px,line.box,w,{brightness:line.brightness});
      m.minimum=Math.min(...m.ink.map(l=>l.contrast));
      const words=m.ink.filter(l=>l.word);
      if(words.length)m.wordMinimum=Math.min(...words.map(l=>l.contrast));
      if(!m.ink.length||m.minimum<4.5||m.wordMinimum<7||m.overflow.length)m.status='FAIL';
    }
    console.log(id,m.root,m.status,m.counts,m.overflow,m.minimum,m.wordMinimum,m.papers);
    await persist();
  }
  async function stills(name,settle){
    for(const [w,t] of configs){
      await resize(w,t);
      await settle?.();
      await snap(name,w,t);
    }
  }
  await send('Page.navigate',{url:'about:blank'});
  await wait("location.href==='about:blank'");
  await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'local_storage'});
  await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:video?'no-preference':'reduce'}]});
  if(stage==='panels')return panels();
  await send('Page.navigate',{url:base+'tinh-tu.html?debug=1&seed=7&tier=tham-ngo&wpm=35&motion='+(video?'full':'reduce')});
  await wait('window.__tt?.state().screen==="home"');
  const state=()=>ev('__tt.state()');
  const target=owner+'/tinh-tu.mp4';
  let play;
  const movie=video && await recorder({send,reviewRoot,out,target,intro:false});
  try {
    await sleep(750);
    if(video){
      await resize(1920,100);
      await movie.clip('Hall',2);
    }else{
      await stills('home');
      await key('Enter');await key('Escape');
      await stills('home-locked');
    }
    await key('Enter');
    const words=(await state()).khauQuyet.words;
    const phrase=words.join('');
    if(video){
      await Promise.all([movie.clip('Mantra',3),type(phrase,Math.floor(2650/phrase.length))]);
    }else{
      const first=words[0]+words[1]+words[2][0];
      await type(first);await stills('mantra');
      if(!before)await resize(1280,150);
      await type(phrase.slice(first.length));
      if(!before)await snap('mantra-done',1280,150);
      await resize(...configs[0]);
    }
    await key('Enter');
    await wait('__tt.state().session?.papers.length');
    if(!video){
      await wait('__tt.state().session.papers.some(p=>p.kind==="minh") && __tt.state().session.papers.some(p=>p.kind==="tam-ma"&&p.labelled)');
      const p=(await state()).session.papers.find(p=>p.kind==='minh');
      await key(p.text[0]);await wait('__tt.state().session.locked>=0');
      await stills('session');
      await key('Escape');await frames();
    }
    play=async()=>{
      while(true){
        const {session:s,screen}=await state();
        if(screen==='end')return;
        const p=s.papers.find(p=>p.kind==='minh')??s.papers.find(p=>p.kind==='thuong');
        if(p && s.result.score<65 && p.expires-s.tick>65)await type(p.text,video?145:75);
        await sleep(280);
      }
    };
    await Promise.all([play(),video && movie.clip('Session',5)]);
    if(video)await movie.clip('Results',3);
    else await stills('end');
  }finally{if(movie)await movie.close()}
  if(stage!=='after')return;
  const scroll=()=>ev('document.querySelector(".tt-end__body").scrollTop');
  const offsets=[await scroll()];
  for(const k of ['PageDown','PageUp','ArrowDown','ArrowUp']){
    await key(k);await sleep(250);offsets.push(await scroll());
  }
  await key('Tab');
  samples.keys={offsets,tab:await ev('document.activeElement.dataset.tier')};
  await key('Enter');samples.keys.enter=(await state()).screen;
  // The locked notice, alone and under the Vietnamese-input banner.
  await key('2');await key('Enter');
  await wait("document.querySelector('.tt-home .tt-note')?.textContent.startsWith('New words left')");
  // Pressing 4 again keeps the notice and scrolls the selected row into view.
  await stills('home-notice',()=>key('4'));
  await resize(1280,150);
  await send('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyA',key:'ă',windowsVirtualKeyCode:65});
  await send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyA',key:'ă',windowsVirtualKeyCode:65});
  await wait("!document.querySelector('.tt-ime').hidden");
  await snap('home-notice-ime',1280,150);
  // A second session on the same lesson reaches 100/100.
  await resize(...configs[0]);
  await key('1');await key('Enter');
  await type((await state()).khauQuyet.words.join(''));await key('Enter');
  await wait('__tt.state().session?.papers.length');
  await play();
  await wait("document.querySelector('.tt-end .tt-done')!==null");
  await stills('end-mastered');
  await key('Escape');await stills('home-mastered');
  await persist();
  execFileSync(magick,[out+'/after-session-1280-100.png','-colorspace','Gray',out+'/session-gray.png']);
  await panels();

  async function panels(){
    await resize(1280,100);
    await send('Page.navigate',{url:base+'index.html?mode=heart&debug=1&seed=505'});
    await wait('window.__ic?.state().paceCard');
    await send('Emulation.setFocusEmulationEnabled',{enabled:false});
    await key('ArrowDown');await key('ArrowUp');await key('Enter');
    await wait("__ic.ready && !document.querySelector('.ic-boot')");
    await sleep(850);
    samples.stagedVeil=await ev(`(()=>{const v=document.querySelector('.ic-veil');
      if(!v.hidden && v.classList.contains('is-soft'))return false;
      v.hidden=false;v.classList.add('is-soft');v.querySelector('.ic-veil__text').textContent='Click or press any key to start';return true})()`);
    await frames();await snap('veil',1280,100,'.ic-veil');
    if(samples.stagedVeil)await ev("document.querySelector('.ic-veil').hidden=true");
    await send('Emulation.setFocusEmulationEnabled',{enabled:true});
    await key('Shift');await wait('!__ic.state().paused');await key('Escape');
    await wait("document.querySelector('.ic-menu__item:focus')!==null");
    await sleep(400);await snap('pause',1280,100,'.ic-menu');
    await key('ArrowDown');await key('Enter');await sleep(420);
    await wait("document.querySelector('.ic-tab:focus')!==null");
    const settings='.kit-qs__dialog[data-panel="settings"] .kit-qs__panel';
    samples.settings=await ev('('+inspect+')('+JSON.stringify(settings)+','+measureLayering+')');
    await key('Escape');await key('Escape');await sleep(450);
    await ev(`__ic.openReview([{kind:'meaning-pick',text:'thank',wordId:'xu19-thank',ipa:'/θæŋk/',vi:'cảm ơn',choices:['núi','cảm ơn','sông'],answer:1}])`);
    await sleep(400);samples.review=await ev('('+inspect+')(".ic-lpanel",'+measureLayering+')');
    if(!samples.settings.ink.length||!samples.review.ink.length)throw Error('Missing panel text');
    await persist();board();
  }
}

async function main(){
  for(const dir of [out,owner]){
    await mkdir(dir,{recursive:true});
    await writeFile(dir+'/ABOUT.md','purpose: Đối chiếu giao diện Tĩnh Tu và khung phím, xu19\nmade-by: Codex, Claude\ndoc: docs/codex-queue/xu19-report.md\ndelete-when: Sau khi chủ dự án duyệt và không cần đối chiếu nữa\n');
  }
  const exceptions=[],networkErrors=[];
  const browser=createCapture({root,reviewRoot,exceptions,networkErrors,
    chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    launch:(cmd,args,opt)=>spawn(cmd,[...args,'--use-mock-keychain','--password-store=basic','--mute-audio','--disable-features=DialMediaRouteProvider'],opt)});
  const vite=await preview({root,preview:{host:'127.0.0.1',port:0,strictPort:false,open:false}});
  const base='http://127.0.0.1:'+vite.httpServer.address().port+'/';
  try{
    await browser.start();
    await browser.send('Network.setCacheDisabled',{cacheDisabled:true});
    console.log('Ready',base,browser.profile);
    if(process.argv[2])await capture(browser,base,process.argv[2]);
    else for await(const line of createInterface({input:process.stdin})){
      if(line==='quit')break;
      try{await (await import('./tinh-tu-xu19.mjs?'+Date.now())).capture(browser,base,line.trim())}
      catch(e){console.error(e,exceptions.slice(-1))}
      console.log('Ready');
    }
  }finally{
    await browser.cleanup().catch(async e=>{
      if(e.code!=='ENOTEMPTY'||!browser.profile)throw e;
      await rm(browser.profile,{recursive:true,force:true,maxRetries:5});
    });
    await vite.close();
    await writeFile(out+'/browser.json',JSON.stringify({exceptions,networkErrors},null,2));
  }
}
if(!new URL(import.meta.url).search)await main();
