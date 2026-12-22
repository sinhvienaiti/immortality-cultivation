// Run under ../../.local/bin/heavy.sh --gpu after pnpm build --sourcemap hidden.
// Pass before or after for three cold profiles, then analyse before rebuilding.
// shots runs the image fixtures alone. one is a single intermediate measurement.
import { createCapture, key, sleep } from './lib/capture-core.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SourceMap } from 'node:module';

const out = '/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/startup-long-task-xn32';
const label = process.argv[2];
const base = 'http://localhost:3026/?q=medium&debug=1&seed=1&review=0&speech=0';
const save = (name,data) => writeFileSync(out+'/'+name+'.json', JSON.stringify(data,null,2));
const path = i => out+'/'+label+'-run'+i+'.trace.json.gz';
async function run(i) {
  const errors = [];
  let stream, buffer = '';
  const cap = createCapture({ root:process.cwd(),reviewRoot:out,exceptions:errors,networkErrors:errors,
    chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    launch(exe,args,opts) {
      const child=spawn(exe,[...args,'--use-mock-keychain','--password-store=basic','--disable-features=DialMediaRouteProvider','--mute-audio'],opts);
      child.stdio[4].setEncoding('utf8').on('data',chunk=>{
        buffer+=chunk;
        for(let n;(n=buffer.indexOf('\0'))>=0;) {
          const msg=JSON.parse(buffer.slice(0,n)); buffer=buffer.slice(n+1);
          if(msg.method==='Tracing.tracingComplete') stream=msg.params.stream;
          if(msg.method==='Runtime.consoleAPICalled' && ['warn','warning','error'].includes(msg.params.type)) errors.push(msg.params.args.map(a=>a.value??a.description));
        }
      });
      return child;
    }});
  const {send,evaluate,waitFor}=cap;
  try {
    await cap.start();
    if(!i) { await bosses(cap); console.log(errors); return; }
    await send('Network.setCacheDisabled',{cacheDisabled:true});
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
    await send('Tracing.end');
    for(let n=0;!stream && n<600;n++) await sleep(50);
    const chunks=[];
    for(;;){
      const r=await send('IO.read',{handle:stream,size:1048576});
      chunks.push(Buffer.from(r.data,'base64'));
      if(r.eof) break;
    }
    await send('IO.close',{handle:stream});
    writeFileSync(path(i),Buffer.concat(chunks));
    const events=JSON.parse(gunzipSync(Buffer.concat(chunks))).traceEvents;
    const mark=name=>events.find(e=>e.name==='xn-'+name);
    const {pid,tid,ts}=mark('ready'), origin=ts-times.ready*1000;
    const tasks=events.filter(e=>e.pid===pid&&e.tid===tid&&e.name==='RunTask'&&e.dur>50000&&e.ts>=origin&&e.ts<mark('end').ts)
      .map(e=>({start:(e.ts-origin)/1000,ms:e.dur/1000,phase:['warm','prep','menu'].find(k=>e.ts>=mark(k).ts)??'page',ts:e.ts}));
    const row={...times,errors,tasks,max:Math.max(0,...tasks.map(t=>t.ms)),n50:tasks.length,n100:tasks.filter(t=>t.ms>100).length,blocked:tasks.reduce((s,t)=>s+t.ms-50,0)};
    console.log(row);

    if(i===3 && ['before','after'].includes(label)) await bosses(cap);
    return row;
  } finally {await cap.cleanup();}
}
// Production equivalents of xiangliu-emerge and taotie-walk fixtures (no dev imports).
async function bosses({send,evaluate,waitFor,shot}) {
  const data={};
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const raf=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=cb=>raf(function step(t){
      if(window.freeze) raf(step); else cb(t);
    });
    window.monitor=(test)=>new Promise(resolve=>{
      let last=performance.now(), gaps=[];
      raf(function step(t){
        gaps.push(t-last);last=t;
        if(test()){window.freeze=true;resolve({max:Math.max(...gaps),gaps,tick:__ic.world().tick});}
        else raf(step);
      });
    });
  `});
  for(const name of ['ready','xiangliu','taotie']){
    await evaluate('window.old=true');
    await send('Page.navigate',{url:base+'&wpm=45'+(name==='ready'?'':'&mode=survival&arena=open&boss='+name)});
    await waitFor('!window.old && window.__ic?.ready===true',{timeoutMs:20000});
    if(name==='ready'){
      await evaluate(`__ic.send({type:'loadout',seat:0,guard:'ward',tamPhap:'kiem-tam',slot4:'frost-lance'});monitor(()=>__ic.ready)`,30000);
    } else {
      for(const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{type,x:960,y:540,button:'left',clickCount:1});
      await key(send,'Enter');
      await waitFor("__ic.state().phase==='wave'&&!__ic.state().paused",{timeoutMs:20000});

      data[name]=await evaluate(`(()=>{
        const w=__ic.world(),l=__ic.local();l.autoNext=1e6;l.hp=l.hpMax=1e5;
        // Production has no dev-summon command. Enter through waves.enterBoss.
        w.stage={...w.stage,boss:'${name==='taotie'?'taotie':'tuong-lieu'}'};
        w.phase='lull';w.phaseEndsAt=w.tick+1;

        const start=w.tick;
        return monitor(()=>{
          const b=w.beasts.list.find(b=>b.alive&&b.boss);
          if(!b)return false;
          if('${name}'==='taotie'&&w.tick<=start+2){b.x=l.x;b.z=l.z-17*60000;}
          return w.tick>=start+60;
        });
      })()`);
      console.log(name,data[name].max);
    }
    await shot(out+'/'+label+'-'+name+'.png',{format:'png'});
    save(label+'-boss',data);
  }
}
if(process.argv[3]==='causes') {
  const stacks=JSON.parse(readFileSync(out+'/'+label+'-stacks.json'));
  const sums={}, rows=[];
  let total=0;
  for(const [i,run] of stacks.entries()) for(const t of run.filter(task=>task.ms>100)) {
    // Normalize sample weights per task; GPU waits inherit their JS caller.
    const groups={}, sampleMs=t.stacks.reduce((sum,[,ms])=>sum+ms,0);
    for(const [stack,ms] of t.stacks) {
      const group=/uploadTexture|initTexture/.test(stack)?'Texture':
        /getUniforms|compile|Programiv/.test(stack)?'Shader':
        /bladeFromObject|GLTFLoader|blades.ts/.test(stack)?'Model':
        /slot-aura|hud.ts/.test(stack)?'HUD':/hooks.ts/.test(stack)?'Audio':'Khác';
      groups[group]=(groups[group]??0)+ms*t.ms/sampleMs;
    }
    const percent={};
    for(const [group,ms] of Object.entries(groups)) {
      sums[group]=(sums[group]??0)+ms;
      percent[group]=ms*100/t.ms;
    }
    total+=t.ms;
    rows.push({run:i+1,start:t.start,phase:t.phase,ms:t.ms,groups,percent,top:t.stacks.slice(0,6)});
  }
  save(label==='before'?'causes':label+'-causes',{total,sums,rows});
  process.exit(0);
}
if(process.argv[3]==='shots'){await run(0);process.exit(0);}
if(process.argv[3]==="analyse"){analyse(JSON.parse(readFileSync(out+"/"+label+".json")));process.exit(0);}
const rows=[];
for(let i=1;i<=(process.argv[3]==="one"?1:3);i++){
  rows.push(await run(i));
  save(label,rows);
}

function analyse(rows) {
  const maps=new Map();
  const results=rows.map((row,i)=>{
    const events=JSON.parse(gunzipSync(readFileSync(path(i+1)))).traceEvents;
    const {pid,tid}=events.find(e=>e.name==='xn-ready');
    const profile=events.find(e=>e.name==='Profile'&&e.tid===tid);
    let ts=profile.args.data.startTime;
    const nodes=new Map();
    const tasks=row.tasks.map(t=>({...t,stacks:{}}));
    function locate(f,line,col) {
      if(!f.url?.startsWith(base.split('?')[0])) return f.functionName;
      const file='dist'+new URL(f.url).pathname+'.map';
      if(!maps.has(file)) maps.set(file,new SourceMap(JSON.parse(readFileSync(file))));
      const a=maps.get(file).findEntry(line,col);
      return (a.name||f.functionName)+'@'+a.originalSource?.split('/').pop()+':'+(a.originalLine+1);
    }
    for(const e of events.filter(e=>e.name==='ProfileChunk'&&e.pid===pid&&e.id===profile.id).sort((a,b)=>a.ts-b.ts)){
      const d=e.args.data;
      for(const n of d.cpuProfile.nodes??[]) nodes.set(n.id,n);
      for(const [j,id] of (d.cpuProfile.samples??[]).entries()){
        const dt=d.timeDeltas[j]; ts+=dt;
        const task=tasks.find(t=>ts>=t.ts&&ts<t.ts+t.ms*1000);
        if(!task) continue;
        const stack=[];
        for(let n=nodes.get(id);n;n=nodes.get(n.parent)){
          const f=n.callFrame;
          stack.push(locate(f,n.id===id&&d.lines?.[j]?d.lines[j]-1:f.lineNumber,n.id===id&&d.columns?.[j]?d.columns[j]-1:f.columnNumber));
        }
        const name=stack.join(' ');
        task.stacks[name]=(task.stacks[name]??0)+dt/1000;
      }
    }
    for(const t of tasks){
      t.stacks=Object.entries(t.stacks).sort((a,b)=>b[1]-a[1]);
      if(t.ms>100) console.log(t.ms,...t.stacks.slice(0,2).map(([s,n])=>Math.round(n)+' '+s.slice(0,220)));
    }
    return tasks;
  });
  save(label+'-stacks',results);
}
