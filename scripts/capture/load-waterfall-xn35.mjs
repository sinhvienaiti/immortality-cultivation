// Run under heavy.sh --gpu with TMPDIR=/tmp, production preview built with --sourcemap hidden.
import { createCapture, key, sleep, clockSource } from './lib/capture-core.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SourceMap } from 'node:module';

const out = '/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/load-time-xn35';
const label = process.argv[2];
const base = 'http://localhost:3026/?q=medium&debug=1&seed=1&review=0&speech=0';
const save = (name,data) => writeFileSync(out+'/'+name+'.json', JSON.stringify(data,null,2));
let mode="cold";
const path = i => out+'/'+label+"-"+mode+'-run'+i+'.trace.json.gz';
async function run(i,boss) {
  const errors = [];
  const net=new Map(), pending=new Map();
  let pipe, stream, buffer = '';
  const cap = createCapture({ root:process.cwd(),reviewRoot:out,exceptions:errors,networkErrors:errors,
    chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    launch(exe,args,opts) {
      const child=spawn(exe,[...args,'--use-mock-keychain','--password-store=basic','--disable-features=DialMediaRouteProvider','--mute-audio'],opts);
      pipe=child.stdio[3]; child.stdio[4].setEncoding('utf8').on('data',chunk=>{
        buffer+=chunk;
        for(let n;(n=buffer.indexOf('\0'))>=0;) {
          const msg=JSON.parse(buffer.slice(0,n)); buffer=buffer.slice(n+1);
          if(pending.has(msg.id)) pending.get(msg.id)(msg.result);
          const p=msg.params;
          if(msg.method==='Network.requestWillBeSent' && /^http/.test(p.request.url)){
            net.set(p.requestId,{url:p.request.url,method:p.request.method,start:p.timestamp,priority:p.request.initialPriority,initiator:p.initiator,bytes:0,decoded:0,fromMemoryCache:false});
          }
          const a=net.get(p?.requestId);
          if(a){
            if(msg.method==='Network.requestServedFromCache') a.fromMemoryCache=true;
            if(msg.method==='Network.responseReceived'){
              const {timing,status,fromDiskCache,headers}=p.response;
              Object.assign(a,{type:p.type,timing,status,fromDiskCache,cache:headers['Cache-Control'],fromMemoryCache:a.fromMemoryCache&&!fromDiskCache});
            }
            if(msg.method==='Network.dataReceived') a.decoded+=p.dataLength;
            if(msg.method==='Network.loadingFinished') Object.assign(a,{end:p.timestamp,bytes:p.encodedDataLength});
          }
          if(msg.method==='Tracing.tracingComplete') stream=msg.params.stream;
          if(msg.method==='Runtime.consoleAPICalled' && ['warn','warning','error'].includes(msg.params.type)) errors.push(msg.params.args.map(a=>a.value??a.description));
        }
      });
      return child;
    }});
  const {send,evaluate,waitFor}=cap;
  try {
    await cap.start();
    if(process.argv[3]==="shots") return await fixedShots(cap,errors);
    async function readTrace(){
    await send('Tracing.end');
    for(let n=0;!stream && n<600;n++) await sleep(50);
    const chunks=[];
    for(;;){
      const r=await send('IO.read',{handle:stream,size:1048576});
      chunks.push(Buffer.from(r.data,'base64'));
      if(r.eof) break;
    }
    await send('IO.close',{handle:stream});
    if(!boss) writeFileSync(path(i),Buffer.concat(chunks));
    const events=JSON.parse(gunzipSync(Buffer.concat(chunks))).traceEvents;
    return events;
    }
    if(boss) return await bossRun(cap,boss,i,errors,readTrace);
    if(mode==='warm'){
      const {targetId}=await send('Target.createTarget',{url:'about:blank'},false);
      const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true},false);
      let id=-1;
      const aux=(method,params)=>new Promise(resolve=>{
        pending.set(--id,resolve);
        pipe.write(JSON.stringify({id,method,params,sessionId})+'\0');
      });
      await aux('Page.navigate',{url:base+'&wpm=45'});
      for(const expression of ['window.__ic?.ready','__ic.ready']){
        const deadline=Date.now()+60000;
        while(!(await aux('Runtime.evaluate',{expression})).result.value){
          if(Date.now()>deadline) throw Error('prime timeout');
          await sleep(50);
        }
        if(expression.startsWith('window')) await aux('Runtime.evaluate',{expression:"__ic.send({type:'loadout',seat:0,guard:'ward',tamPhap:'kiem-tam',slot4:'frost-lance'})"});
      }
      await send('Target.closeTarget',{targetId},false);
      await send('Page.bringToFront');
      net.clear();
    }
    await send('Tracing.start',{categories:'devtools.timeline,disabled-by-default-devtools.timeline,v8.execute,gpu,blink.user_timing,disabled-by-default-v8.cpu_profiler',transferMode:'ReturnAsStream',streamCompression:'gzip'});
    await send('Page.navigate',{url:base});
    const digit=await waitFor("Array.from(document.querySelectorAll('.ic-pace__row')).findIndex(n=>n.textContent.includes('45 WPM'))+1");
    await evaluate("performance.mark('xn-menu')");
    for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:String(digit),code:'Digit'+digit});
    await evaluate("performance.mark('xn-prep')");
    await waitFor("window.__ic?.ready===true",{timeoutMs:20000,maxFrames:240});
    console.log(i,await evaluate('[__ic.state().phase,__ic.state().gpu,__ic.state().quality]'));
    const times=await evaluate(`new Promise(resolve=>{
      const load=performance.mark('xn-warm').startTime;
      __ic.send({type:'loadout',seat:0,guard:'ward',tamPhap:'kiem-tam',slot4:'frost-lance'});
      if(__ic.ready) return resolve(null);
      requestAnimationFrame(function check(){
        if(!__ic.ready) return requestAnimationFrame(check);
        const ready=performance.mark('xn-ready').startTime;
        requestAnimationFrame(()=>requestAnimationFrame(()=>resolve({ready,loadout:ready-load,end:performance.mark('xn-end').startTime})));
      });
    })`,90000);
    if(!times) throw Error('loadout refused');
    const events=await readTrace();
    const marks=new Map(events.filter(e=>e.name?.startsWith('xn-')).map(e=>[e.name,e])); const mark=name=>marks.get('xn-'+name);
    const {pid,tid,ts}=mark('ready'), origin=ts-times.ready*1000;
    const tasks=events.filter(e=>e.pid===pid&&e.tid===tid&&e.name==='RunTask'&&e.dur&&e.ts>=origin&&e.ts<ts)
      .map(e=>({start:(e.ts-origin)/1000,ms:e.dur/1000,phase:['warm','prep','menu'].find(k=>e.ts>=mark(k).ts)??'page',ts:e.ts}));
    const requests=[...net.values()].map(a=>({...a,start:a.start*1000-origin/1000,end:a.end*1000-origin/1000}));
    save(label+'-'+mode+'-run'+i+'.network',requests);
    const prior=requests.filter(a=>a.start<times.ready);
    const row={...times,mode,i,errors,tasks,max:tasks.reduce((m,t)=>Math.max(m,t.ms),0),bytes:prior.reduce((n,a)=>n+a.bytes,0),count:prior.length};
    console.log(mode,i,row.ready,row.loadout,row.max,row.count,errors);
    return row;
  } finally {await cap.cleanup().catch(async e=>{if(e.code!=='ENOTEMPTY')throw e;await sleep(500);await cap.cleanup()});}
}
const rows=process.argv[3]==='warm'?JSON.parse(readFileSync(out+'/'+label+'.json')).filter(r=>r.mode==='cold'):[];
if(process.argv[3]==="shots"){await run(0);process.exit(0);}
if(process.argv[3]==='boss'){
  for(const name of ['ready','xiangliu','taotie']) for(let i=0;i<=(name==='ready'?0:3);i++){
    const r=await run(i,name); console.log(name,i,r.tick,r.max,r.task,r.lead,r.errors); rows.push(r);save(label+'-boss',rows);
  }
  process.exit(0);
}
if(process.argv[3]==="intervals"){intervals();process.exit(0);}
if(process.argv[3]==='analyse'){analyse();process.exit(0);}
for(mode of (process.argv[3]==='warm'?['warm']:process.argv[3]==='cold'?['cold']:['cold','warm'])){
  for(let i=1;i<=3;i++){
    rows.push(await run(i));
    save(label,rows);
  }
}

process.exit(0);
async function bossRun(cap, name, i, errors, readTrace) {
  const {send,evaluate,waitFor,shot}=cap;
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const raf=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=cb=>raf(t=>{if(!window.freeze)cb(t)});
    window.gaps=[];
    raf(function sample(t){
      if(window.last)gaps.push([t,t-last]);
      window.last=t;
      if(window.__ic?.ready&&!window.prepared)window.prepared=t;
      if(window.stopAt?.()) window.freeze=true;
      else raf(sample);
    });
  `});
  await send('Page.navigate',{url:base+'&wpm=45'+(name==='ready'?'':'&mode=survival&arena=open&boss='+name)});
  await waitFor('window.__ic?.ready===true',{timeoutMs:20000});
  if(name==='ready'){
    await evaluate(`__ic.send({type:'loadout',seat:0,guard:'ward',tamPhap:'kiem-tam',slot4:'frost-lance'});window.stopAt=()=>__ic.ready&&__ic.world().tick>=1;true`);
  } else {
    await send('Tracing.start',{categories:'disabled-by-default-devtools.timeline,blink.user_timing',transferMode:'ReturnAsStream',streamCompression:'gzip'});
    for(const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{type,x:960,y:540,button:'left',clickCount:1});
    await key(send,'Enter');
    await waitFor("__ic.state().phase==='wave'&&!__ic.state().paused",{timeoutMs:20000});
    await evaluate(`(()=>{
      const w=__ic.world(),l=__ic.local();l.autoNext=1e6;l.hp=l.hpMax=1e5;
      w.stage={...w.stage,boss:'${name==='taotie'?'taotie':'tuong-lieu'}'};
      w.phase='lull';w.phaseEndsAt=w.tick+1;
      window.call=performance.mark('xn-boss').startTime;
      window.stopAt=()=>{
        const b=w.beasts.list.find(b=>b.alive&&b.boss);
        if(!b)return false;
        if(!window.appear){
          window.appear=performance.now();
          if('${name}'==='taotie'){b.x=l.x;b.z=l.z-17*60000;}
        }
        return ${i===0?'w.tick>=361':'performance.now()-call>=2050'};
      };
    })()`);
  }
  await waitFor('window.freeze',{timeoutMs:20000,maxFrames:240});
  if(!i) {
    await shot(out+'/'+label+'-'+name+'.png',{format:'png'});
    return {name,tick:await evaluate('__ic.world().tick'),errors};
  }
  const events=await readTrace();
  const {pid,tid,ts}=events.find(e=>e.name==='xn-boss');
  const tasks=events.filter(e=>e.pid===pid&&e.tid===tid&&e.name==='RunTask'&&e.dur&&e.ts<=ts+2e6&&e.ts+e.dur>=ts-2e6);
  const data=await evaluate(`({gaps:gaps.filter(([t,d])=>t>=call-2000&&t-d<=call+2000).map(x=>x[1]),call,appear,done:performance.getEntriesByName('boss-warm').at(-1)?.startTime??${label==='before'?'window.prepared':'null'}})`);
  const {gaps,call,appear,done}=data;
  return {name,i,call,appear,done,lead:done===null?null:call-done,max:Math.max(...gaps),n33:gaps.filter(x=>x>33).length,n50:gaps.filter(x=>x>50).length,task:Math.max(...tasks.map(e=>e.dur))/1000,errors,gaps};
}

function analyse(){
  const maps=new Map();
  function locate(f,line=f.lineNumber,col=f.columnNumber){
    if(!f.url?.startsWith(base.split('?')[0])||!f.url.endsWith('.js'))return f.functionName;
    const file='dist'+new URL(f.url).pathname+'.map';
    if(!maps.has(file))maps.set(file,new SourceMap(JSON.parse(readFileSync(file))));
    const a=maps.get(file).findEntry(line,col);
    return (a.name||f.functionName)+'@'+a.originalSource?.split('/').pop()+':'+(a.originalLine+1);
  }
  const result=JSON.parse(readFileSync(out+'/'+label+'.json'));
  for(const row of result){
    if(row.groups)continue;
    mode=row.mode;
    const events=JSON.parse(gunzipSync(readFileSync(path(row.i)))).traceEvents;
    const {pid,tid,ts:end}=events.find(e=>e.name==='xn-ready');
    const profile=events.find(e=>e.name==='Profile'&&e.tid===tid&&e.pid===pid);
    let ts=profile.args.data.startTime,idx=0;
    const nodes=new Map();
    const tasks=row.tasks.sort((a,b)=>a.ts-b.ts);
    const net=JSON.parse(readFileSync(path(row.i).replace('.trace.json.gz','.network.json')));
    const ranges=[];
    for(const n of net.filter(n=>n.start<row.ready).sort((a,b)=>a.start-b.start)){
      const last=ranges.at(-1);
      if(last&&last[1]>=n.start) last[1]=Math.max(last[1],n.end??row.ready);
      else ranges.push([n.start,n.end??row.ready]);
      n.source=n.initiator.stack?.callFrames.map(f=>locate(f)).filter(Boolean)??[];
    }
    const top=net.filter(n=>n.end<=row.ready).sort((a,b)=>b.end-a.end).slice(0,10);
    const seen=new Set();
    row.duplicates=net.filter(n=>seen.has(n.url)||!seen.add(n.url)).map(n=>n.url);
    row.top=top.map(({url,type,bytes,start,end,source})=>({url,type,bytes,start,end,source}));
    for(const e of events.filter(e=>e.name==='ProfileChunk'&&e.pid===pid&&e.id===profile.id).sort((a,b)=>a.ts-b.ts)){
      const d=e.args.data;
      for(const n of d.cpuProfile.nodes??[])nodes.set(n.id,n);
      for(const [j,id] of (d.cpuProfile.samples??[]).entries()){
        const dt=d.timeDeltas[j];ts+=dt;
        while(idx<tasks.length&&tasks[idx].ts+tasks[idx].ms*1000<=ts)idx++;
        const t=tasks[idx];if(!t||ts<t.ts)continue;
        const stack=[];
        for(let n=nodes.get(id);n;n=nodes.get(n.parent)){
          const f=n.callFrame;
          stack.push(locate(f,n.id===id&&d.lines?.[j]?d.lines[j]-1:f.lineNumber,n.id===id&&d.columns?.[j]?d.columns[j]-1:f.columnNumber));
        }
        const s=stack.join(' ');
        t.samples??={};t.samples[s]=(t.samples[s]??0)+dt;
      }
    }
    const groups={shader:0,model:0,texture:0,decode:0,audio:0,hud:0,words:0,other:0};
    let overlap=0,busy=0;
    const from=end-row.ready*1000;
    const spans=events.filter(e=>e.name.startsWith('xn-atlas:')&&e.ph==='b').map(e=>[e.ts,events.find(f=>f.name===e.name&&f.ph==='e'&&f.ts>=e.ts)?.ts??e.ts]);
    for(const t of tasks){
      busy+=t.ms;
      for(const [a,b] of ranges)overlap+=Math.max(0,Math.min(t.start+t.ms,b)-Math.max(t.start,a));
      const entries=Object.entries(t.samples??{}).sort((a,b)=>b[1]-a[1]);
      delete t.samples;
      const total=entries.reduce((s,[,n])=>s+n,0);
      if(!total)groups.other+=t.ms;
      for(const [s,n] of entries){
        const k=/uploadTexture|initTexture|copyTexture|texSubImage/.test(s)?'texture':/getUniforms|compile|Programiv/.test(s)?'shader':/bladeFromObject|GLTFLoader|blades.ts|Meshopt/.test(s)?'model':/decodeImage|ImageDecode|createImageBitmap/.test(s)?'decode':/slot-aura|hud.ts|ban-quyet/.test(s)?'hud':/hooks.ts|Audio/.test(s)?'audio':/vocabulary|word-deck/.test(s)?'words':'other';
        groups[k]+=n*t.ms/total;
      }
      if(t.ms>=5)t.stack=entries[0]?.[0];
      t.atlas=spans.some(([a,b])=>t.ts<=b&&t.ts+t.ms*1000>=a)||
        (t.phase==='warm'&&/warm-textures.ts/.test(t.stack??'')&&/initTexture|copyTexture|uploadTexture/.test(t.stack));
    }
    row.atlas=Math.max(0,...tasks.filter(t=>t.atlas).map(t=>t.ms));
    row.busy=busy;row.groups=groups;row.cpuOnly=busy-overlap;row.networkOnly=ranges.reduce((s,[a,b])=>s+Math.min(b,row.ready)-a,0)-overlap;
    row.tasks=tasks.filter(t=>t.ms>=5);
    console.log(mode,row.i,Math.round(busy),row.atlas,row.tasks.filter(t=>t.ms>98).map(t=>[t.ms,t.stack?.slice(0,180)]));
  }
  save(label,result);
}

// Keep the two builds' hashed assets side by side in dist for fixed-clock captures.
// Pass a baseline HTML path as argument four. Timing trials never use this clock.
async function fixedShots({send,evaluate,shot},errors){
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"window.frameReal=requestAnimationFrame.bind(window);"+clockSource});
  const variants=process.argv[5]==='after'?['after']:['before','after'];
  const names=process.argv[6]? [process.argv[6]] : ['ready','xiangliu','taotie'];
  const shots=variants.length===1?JSON.parse(readFileSync(out+'/fixed-shots.json')).filter(s=>s.variant==='before'||!names.includes(s.name)):[];
  for(const variant of variants)for(const name of names){
    const errorStart=errors.length;
    await evaluate('window.old=true');
    const page=variant==='before'?base.replace('/?',(process.argv[4]??'/before-xn35.html')+'?'):base.replace('/?',(process.argv[7]??'/')+'?');
    await send('Page.navigate',{url:page+'&wpm=45'+(name==='ready'?'':'&mode=survival&arena=open&boss='+name)});
    for(let i=0;!(await evaluate('!window.old && !!window.__captureClock'));i++){
      if(i>500)throw Error('navigation');
      await sleep(20);
    }
    const advance=predicate=>evaluate(`new Promise(resolve=>{
      frameReal(function step(){
        __captureClock.step();
        if(${predicate})resolve(__ic.world().tick);
        else frameReal(step);
      });
    })`,60000);
    await advance('window.__ic?.ready');
    if(name==='ready'){
      await evaluate(`__ic.send({type:'loadout',seat:0,guard:'ward',tamPhap:'kiem-tam',slot4:'frost-lance'});true`);
      await advance('__ic.ready');
    }else{
      for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:960,y:540,button:'left',clickCount:1});
      await key(send,'Enter');
      const start=await advance("__ic.state().phase==='wave'&&!__ic.state().paused");
      await evaluate(`(()=>{
        const w=__ic.world(),l=__ic.local();l.autoNext=1e6;l.hp=l.hpMax=1e5;
        w.stage={...w.stage,boss:'${name==='taotie'?'taotie':'tuong-lieu'}'};
        w.phase='lull';w.phaseEndsAt=w.tick+1;
      })()`);
      await advance('__ic.world().beasts.list.some(b=>b.alive&&b.boss)');
      if(name==='taotie')await evaluate(`(()=>{const l=__ic.local(),b=__ic.world().beasts.list.find(b=>b.alive&&b.boss);b.x=l.x;b.z=l.z-17*60000;})()`);
      await advance('__ic.world().tick>=361');
      console.log('start',start);
    }
    const tick=await evaluate('__ic.world().tick');
    await shot(out+'/'+variant+'-fixed-'+name+'.png',{format:'png'});
    shots.push({variant,name,tick,errors:errors.slice(errorStart)});save('fixed-shots',shots);
    console.log(variant,name,tick,errors.slice(errorStart));
    await send('Page.navigate',{url:'about:blank'});
    await sleep(500);
  }
}

// Recompute overlap from raw traces even after source maps have been replaced.
// Worker requests transferred to another CDP target have no loadingFinished here.
// Count the requests but do not treat their missing end as a continuously busy socket.
function intervals(){
  const runs=JSON.parse(readFileSync(out+'/'+label+'.json'));
  for(const r of runs){
    mode=r.mode;
    const file=path(r.i);
    const events=JSON.parse(gunzipSync(readFileSync(file))).traceEvents;
    const {pid,tid,ts}=events.find(e=>e.name==='xn-ready');
    const origin=ts-r.ready*1000;
    const net=JSON.parse(readFileSync(file.replace('.trace.json.gz','.network.json'))).filter(n=>n.start<r.ready);
    const ranges=[];
    for(const n of net.filter(n=>n.end!=null).sort((a,b)=>a.start-b.start)){
      const last=ranges.at(-1);
      const end=Math.min(r.ready,n.end);
      if(last&&last[1]>=n.start) last[1]=Math.max(last[1],end);
      else ranges.push([Math.max(0,n.start),end]);
    }
    let overlap=0,busy=0;
    for(const e of events){
      if(e.pid!==pid||e.tid!==tid||e.name!=='RunTask'||!e.dur||e.ts<origin||e.ts>=ts)continue;
      const start=(e.ts-origin)/1000,end=Math.min(r.ready,start+e.dur/1000);
      busy+=end-start;
      for(const [a,b] of ranges)overlap+=Math.max(0,Math.min(end,b)-Math.max(start,a));
    }
    r.cpuOnly=busy-overlap;r.networkOnly=ranges.reduce((s,[a,b])=>s+b-a,0)-overlap;
    r.unfinished=net.filter(n=>!n.end).map(n=>n.url);
    r.count=net.length;r.bytes=net.reduce((s,n)=>s+n.bytes,0);
    console.log(label,r.mode,r.i,Math.round(r.ready),Math.round(r.loadout),r.max,r.atlas,r.bytes,r.count,r.errors.length);
  }
  save(label,runs);
}
