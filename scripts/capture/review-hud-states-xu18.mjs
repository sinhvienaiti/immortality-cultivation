import {Keyboard} from './review-keyboard-xu18.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {sleep} from './lib/capture-core.mjs';
import {readFrame,contrastLine,hudBoxes,measureLayering} from './lib/ui-measure.mjs';
const configs=[[1920,1080,100],[1280,720,100],[1280,720,150],[1366,768,100]];
const question=(kind,text,ipa,vi,choices=[])=>({kind,text,ipa,vi,wordId:'xu18-'+text,choices,answer:choices.indexOf(vi)});
const listen=question('listening','mountain','/ˈmaʊntən/','núi');
const type=question('meaning-type','river','/ˈrɪvər/','sông');
const pick=question('meaning-pick','thank','/θæŋk/','cảm ơn',['núi','cảm ơn','sông']);
const long=question('meaning-type','responsibility','/rɪˌspɒnsəˈbɪləti/','trách nhiệm, bổn phận phải gánh vác');
const longPick={...long,kind:'meaning-pick',choices:['khả năng tự mình đưa ra quyết định',long.vi,'quyền hạn được trao cho một người'],answer:1};
const notices={info:'Wave incoming',good:'+40 Gold',soft:'Item cooling down',warn:'Gate breached'};
function inspect(layering,hud,review){
  const $=s=>document.querySelector(s);
  const bounds=e=>{if(!e?.offsetWidth)return null;const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
  const css=(s,p)=>$(s)&&getComputedStyle($(s),p);
  const {lines,result}=layering(review?'.ic-lpanel':'.ic-hud');
  const ink=lines.filter(({e})=>review||e.closest('.ic-notice,.ic-hud__card-detail,.ic-hud__card-stack')).map(({e,r,text})=>{
    let opacity=1,brightness=1;
    for(let a=e;a;a=a.parentElement){
      const s=getComputedStyle(a);
      opacity*=+s.opacity;
      brightness*=Number(s.filter.match(/brightness\(([.\d]+)\)/)?.[1]??1);
    }
    return {box:[text,[r.left,r.top,r.right,r.bottom],false,getComputedStyle(e).color,false,false,opacity],
      cls:e.className,size:getComputedStyle(e).fontSize,brightness,answer:!!e.closest('.ic-lpanel__answer'),disabled:!!e.closest('[data-tier=primary]:disabled')};
  });
  const panel=review?$('.ic-lpanel'):$('.ic-hud__card-detail'),box=bounds(panel);
  const regions={};
  for(const el of document.querySelectorAll('.ic-hud__heart,.ic-hud__posture,.ic-hud__self,.ic-hud__row,.ic-bq')){
    const rect=bounds(el);
    if(rect)regions[[...el.classList].find(c=>c.startsWith('ic-hud__')||c==='ic-bq')+'-'+Object.keys(regions).length]=rect;
  }
  const a=$('.ic-lpanel__answer'),x=document.createElement('span');
  x.className='x';a.append(x);
  const colors=[getComputedStyle(a).color,css('.ic-lpanel__answer .b')?.color,getComputedStyle(x).color,getComputedStyle(x).textDecorationColor];
  x.remove();
  const art=(s,p)=>css(s,p)?.borderImageSource;
  return {phase:__ic.state().phase,...result,ink,regions,colors,box,edge:box&&Math.min(box[0],box[1],innerWidth-box[2],innerHeight-box[3]),
    hud:review?null:hud('hud'),first:bounds($('.ic-hud__card')),cards:__ic.world().cards?.owned,
    notices:[...document.querySelectorAll('.ic-notice')].filter(bounds).map(e=>e.className),
    scale:getComputedStyle(document.documentElement).getPropertyValue('--ic-text-scale'),
    panel:getComputedStyle(panel).borderImageSource,plaque:art('.ic-lpanel__title','::before'),divider:art('.ic-lpanel__title','::after'),
    icon:$('.ic-lpanel__listen img')?.naturalWidth,row:art('.ic-lpanel__choice','::before'),focus:art('.ic-lpanel__choice:focus','::after'),
    selected:art('.ic-lpanel__choice[aria-pressed=true]'),mark:css('.ic-lpanel__choice[aria-pressed=true]','::before')?.backgroundImage,
    notice:art('.ic-notice'),frame:art('.ic-hud__card'),step:$('.ic-lpanel__step').textContent,
    primary:[...document.querySelectorAll('.ic-lpanel [data-tier=primary]')].filter(bounds).length,
    buttons:[...document.querySelectorAll('.ic-lpanel button')].filter(bounds).map(e=>[e.innerText,e.offsetWidth,e.offsetHeight]),
    commands:__ic.replay().body.map(r=>r.command).filter(c=>c?.type==='review-card')};
}
export async function capture({browser,base,out,identifier},phase,only,part){
  const {send,evaluate:ev,shot}=browser;
  const video=phase==='video',after=phase==='after';
  const file=out+'/ui-check.json',data=JSON.parse(await readFile(file,'utf8').catch(()=>'{}'));
  const checks=data[phase]??={};
  const save=()=>writeFile(file,JSON.stringify(data,null,2));
  await mkdir(out+'/'+phase,{recursive:true});
  const frames=async n=>{if(video)return sleep(n*1000/60);for(let i=0;i<n;i+=8)await ev('for(let j=0;j<'+Math.min(8,n-i)+';j++) __captureClock.step()')};
  const wait=s=>browser.waitFor(s,{timeoutMs:20000,maxFrames:240,advance:()=>frames(1)});
  const open=async(...qs)=>{if(!await ev('__ic.openReview('+JSON.stringify(qs)+')'))throw Error('open failed')};
  const page={keyboard:new Keyboard({send})};
  let trace=[];
  async function press(key){
    const shift=key==='Shift+Tab',k=shift?'Tab':key;
    if(shift)await page.keyboard.down('Shift');
    await page.keyboard.press(k);
    if(shift)await page.keyboard.up('Shift');
    trace.push({key,...await ev(`(()=>{
      const e=document.activeElement,r=e.getBoundingClientRect(),s=getComputedStyle(e);
      return {active:e.className,label:e.ariaLabel??e.innerText?.slice(0,28),focus:e.matches(':focus-visible'),
        panel:__ic.state().panel,answer:document.querySelector('.ic-lpanel__answer')?.textContent,
        ring:getComputedStyle(e,'::after').borderImageSource,shadow:s.boxShadow,scale:s.transform,
        tooltip:!!document.querySelector('.ic-hud__card-detail:not([hidden])'),commands:__ic.replay()?.body.filter(r=>r.command?.type==='review-card').length};
    })()`)});
  }
  const sequence=async(...keys)=>{for(const k of keys)await press(k)};
  const setting=async(tab,id,value)=>{
    await press('F1');
    for(const s of ['#ic-tab-'+tab,'[data-setting='+id+']','[data-choice="'+value+'"]'])await ev("document.querySelector('"+s+"').click()");
    await press('Escape');await wait('!__ic.state().paused');await frames(3);
  };
  async function boot(w,h,t,survival){
    await send('Page.navigate',{url:'about:blank'});
    await send('Network.setCacheDisabled',{cacheDisabled:true});
    await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'local_storage'});
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:base+'index.html?debug=1&seed=1&speech=0'+(survival?'&mode=survival&arena=open':'')});
    await send('Network.setCacheDisabled',{cacheDisabled:false});
    for(let attempt=0;attempt<6;attempt++){
      try {await wait('window.__ic?.state().paceCard || window.__ic?.ready');break}
      catch(e){if(attempt===5)throw e}
    }
    if(await ev('__ic.state().paceCard'))await press('Enter');
    for(let attempt=0;attempt<10;attempt++){
      try {await wait('__ic.ready && !document.querySelector(".ic-boot")');break}
      catch(e){console.log(await ev('[__ic.state().paceCard,__ic.ready,document.body.innerText.slice(0,90)]'));if(attempt===9)throw e}
    }
    await sleep(750);await frames(10);
    if(t===150)await setting('accessibility','textScale','150');
    await ev('document.fonts.ready.then(()=>true)');
    console.log(w,h,t,await ev('[__ic.state().phase,__ic.state().panel,__ic.state().paused,__ic.world().arena]'));
    trace=[];
  }
  async function deal(){
    // Advance to the end of each wave without spawning a horde. The game
    // draws and records the real offer, the command chooses the first card.
    await ev(" {const w=__ic.world();w.cards.seenWords=w.header.deck.map(({wordId})=>({seat:0,wordId}))}");
    for(let i=1;i<=5;i++){
      await ev(`{const w=__ic.world();w.phase='wave';Object.assign(w.waves,{index:${i},startedAt:w.tick-1,groupsTotal:0,groupsSpawned:0})}`);
      await frames(3);
      if(video)await wait('__ic.world().cardOffer');
      const card=await ev(`(()=>{const w=__ic.world(),o=w.cardOffer;if(!o)return [w.phase,w.cards?.owned,__ic.state().panel];
        for(let n=0;n<([0,1,2][o.pick]??0);n++)__ic.send({type:'card',seat:0,pick:o.pick,choice:'renew'});
        return __ic.send({type:'card',seat:0,pick:o.pick,choice:w.cardOffer.ids[0]})})()`);
      if(card!==true)throw Error('Missing offer '+JSON.stringify(card));
      await frames(3);
      if(await ev('__ic.state().panel==="review"'))await press('Escape');
      if(await ev('new Set(__ic.world().cards.owned).size>=3 && new Set(__ic.world().cards.owned).size<__ic.world().cards.owned.length'))break;
    }
    await sleep(300);await frames(30);
    await wait('document.querySelector(".ic-run-cards").hidden');
    await wait('document.querySelectorAll("[data-owned-card]").length>=3');
    console.log(await ev('__ic.world().cards.owned'));
  }
  async function tabTo(selector){
    for(let i=0;i<24;i++){
      await press('Tab');
      if(await ev('document.activeElement.matches('+JSON.stringify(selector)+')'))return;
    }
    throw Error('Tab missed '+selector+' '+JSON.stringify(trace.map(t=>t.active)));
  }
  async function notify(){
    return ev(`(()=>{const rows=[];for(const [k,text] of Object.entries(${JSON.stringify(notices)})){
      __ic.notify(text,k);
      const row=document.querySelector('.ic-notice.is-'+k);
      if(row)rows.push(row);
    }
    window.noticeRows=rows;
    return rows.filter(e=>e.isConnected).length;
    })()`);
  }
  if(video){
    if(!browser.realTime){
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
      browser.realTime=true;
    }
    const {movie}=await import('./review-hud-video-xu18.mjs?'+Date.now());
    return movie({boot,deal,open,press,notify,frames,listen,type,pick,ev,send,out,tabTo});
  }
  let previousMode;
  async function prepare(w,h,t,mode){
    if(previousMode!==mode){
      previousMode=mode;
      await boot(w,h,t,mode==='cards');
      if(mode==='cards')await deal();
    }else{
      // Match the resize/frame ordering in the two original survival runs.
      // The bar caches its first text measurement for a given viewport.
      const resize=send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
      if(mode==='cards'&&w===1280&&t===100)await Promise.all([resize,frames(1)]);
      else {await resize;await frames(1)}
      await frames(14);
      if(t===150)await setting('accessibility','textScale','150');
      if(mode==='notices'){await setting('display','hud','full'); await ev('window.noticeRows=undefined')}
      await frames(15);await sleep(220);
      await ev('document.activeElement.blur();window.getSelection().removeAllRanges()');
      trace=[];
    }
  }
  const parts=part?[part]:phase==='before-2'?['notices','cards']:['review','notices','cards'];
  for(const mode of parts)for(const [w,h,t] of [configs[0],configs[1],configs[3],configs[2]]){
    const cfg=w+'-'+t;
    if(only&&only!=='all'&&only!==cfg)continue;
    async function snap(name){
      await sleep(180);
      await ev('document.fonts.ready.then(()=>true)');
      const review=name.startsWith('review'),id=name+'-'+cfg,path=out+'/'+phase+'/'+id+'.png';
      const m=await ev('('+inspect+')('+measureLayering+','+hudBoxes+','+review+')');
      await shot(path,{format:'png'});
      const px=readFrame(path,w);
      for(const l of m.ink)l.ratio=contrastLine(px,l.box,w,{brightness:l.brightness});
      m.min=Math.min(...m.ink.filter(l=>!l.answer).map(l=>l.ratio));
      m.tabs=trace.filter(e=>e.key.includes('Tab')).length;m.trace=trace;trace=[];
      checks[id]=m;await save();
      console.log(id,m.counts,m.min,m.hud?.overlaps,m.edge,m.tabs,m.commands.length);
    }
    await prepare(w,h,t,mode);
    if(mode!=='cards'){
      if(mode==='review'){
        await open(listen,type,pick);
        await sequence('m','o');await snap('review-listen');await press('Escape');
        await open(type);await snap('review-type');
        await sequence(...'rivet','Enter');await snap('review-wrong');await wait('!__ic.state().panel');
        await open(pick);
        if(after)await sequence('Tab','ArrowDown');
        else {await ev("document.querySelectorAll('.ic-lpanel__choice')[0].focus()");await press('Tab')}
        await snap('review-pick');
        await sequence('ArrowUp',after?'Enter':'1');await snap('review-pick-done');await wait('!__ic.state().panel');
        await open(long);await snap('review-long-type');await press('Escape');
        await open(longPick);await sequence('Tab','ArrowDown');await snap('review-long-pick');
        if(after){
          await sequence('ArrowUp','Enter');
          await snap('review-long-wrong');
        }
        await press('Escape');
        if(after){
          await open(listen);await sequence('Tab','a','b','Backspace','Enter','Shift+Tab','Tab','Tab','Tab','Tab','Shift+Tab','Enter');
          await open(type);await sequence('r','Enter');await wait('!__ic.state().panel');
          await open(type);await sequence('r','Tab','Enter');await wait('!__ic.state().panel');
          await open(pick);await sequence('Shift+Tab','Tab','ArrowUp','ArrowDown','ArrowDown','Enter');await wait('!__ic.state().panel');
          await open(pick);await sequence('2','Escape');
          checks['keyboard-'+cfg]={trace,tabs:trace.filter(x=>x.key.includes('Tab')).length,commands:await ev("__ic.replay().body.filter(r=>r.command?.type==='review-card')")};
          trace=[];await save();
        }
      }
      if(mode==='review')continue;
      const count=await notify();
      if(count===1&&!after){
        await snap('hud-single-original');
        // The old one-at-a-time queue removes previous nodes. Reuse the
        // actual four nodes for the simultaneous layout stress test only.
        await ev("document.querySelector('.ic-notices').append(...noticeRows)");
      }
      await snap('hud-notices');
      if(count===1&&!after)await ev("for(const row of noticeRows.slice(0,-1))row.remove()");
      await setting('display','hud','minimal');await notify();await snap('hud-notices-minimal');
    }
    if(mode==='notices')continue;
    await snap('hud-cards');
    await tabTo('[data-owned-card]:first-child');await snap('hud-card-detail');
    await tabTo('[data-owned-card]:last-child');await snap('hud-card-detail-last');
    await press('Tab');checks['leave-'+cfg]=trace;await save();
  }
  await send('Page.navigate',{url:'about:blank'});
}
