import {readFile,writeFile} from 'node:fs/promises';
const out='/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/sword-vfx-diagnose/';
export async function call(route,obj={}){const r=await fetch('http://127.0.0.1:3044/'+route,{method:'POST',body:JSON.stringify(obj)});const d=await r.json();if(d.error)throw Error(d.error);return d.value;}
const ev=code=>call('eval',{code}), sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function boot(q='high'){
 const root=`http://127.0.0.1:3043/${process.env.CAPTURE_VARIANT==='fixed'?'fixed/':''}`;
 let served=false;
 for(let i=0;i<200;i++){
  try{const res=await fetch(root);const html=await res.text();const main=html.match(/<script[^>]+src="([^"]+)"/);
   if(res.ok&&main&&(await fetch(new URL(main[1],root))).ok){served=true;break;}}
  catch{}await sleep(100);
 }
 if(!served)throw Error('Built host unavailable before navigation');
 await call('send',{method:'Page.navigate',params:{url:`${root}?mode=survival&arena=open&debug=1&q=${q}&seed=1&wpm=35&review=0&speech=0&four=nhat-tuyen-xuyen-van,hoi-kiem-ho-than,lac-kiem-tran,thien-ha-kiem-vu`}});
 await sleep(1000);
 for(let i=0;i<180;i++){if(await ev('window.__ic?.ready===true'))break;await sleep(500);if(i===179)throw Error('boot timeout');}
 await ev('window.__xa48Renderer.pinPixelRatio(1)');
 for(const type of ['mousePressed','mouseReleased'])await call('send',{method:'Input.dispatchMouseEvent',params:{type,x:960,y:540,button:'left',clickCount:1}});
 for(const type of ['keyDown','keyUp'])await call('send',{method:'Input.dispatchKeyEvent',params:{type,key:'Enter',code:'Enter'}});
 for(let i=0;i<100;i++){if(await ev("__ic.state().phase==='wave'&&!__ic.state().countdown&&!__ic.state().paused"))break;await sleep(200);}
 await ev(await readFile(out+'fixture.js','utf8'));await ev(await readFile(out+'fixture-fn.js','utf8'));await sleep(1500);
}
export const skills=[['flying-sword','auto',null],['sword-command',1,null],['cloudpiercer',2,null],['sword-ward',3,null],['swordfall',4,'lac-kiem-tran'],['celestial-rain',5,null],['crescent-barrage',4,'nguyet-nhan-lien-hoan']];
const until=async at=>sleep(Math.max(0,at-Date.now()));
async function charge(slot,id,p){
 if(slot==='auto')return;
 await ev(`(()=>{const w=__ic.world();if(${JSON.stringify(id)}){const l=w.seats[0].loadout;if(!l.skills)throw Error("four-slot match expected");w.seats[0].loadout={...l,skills:l.skills.map((s,i)=>i===2?${JSON.stringify(id)}:s)};};const n=w.words.live.find(n=>n.seat===0&&n.slot===${slot});if(!n)throw Error('Missing charge word for slot ${slot}');n.state='typing';n.typed=Math.max(1,Math.floor(n.text.length*${p}));n.firstKeyTick=w.tick;})()`);
}
async function cast(slot,id){
 const result=await ev(`(()=>{const w=__ic.world(),l=__ic.local();for(const n of w.words.live)if(n.state==='typing'){n.state='ready';n.typed=0;}if(${JSON.stringify(slot)}==='auto'){if(w.tick<w.skills.seats[0].autoReadyAt)return {ok:false,tick:w.tick};const b=w.beasts.list.find(b=>b.alive&&Math.hypot(b.x-l.x,b.z-l.z)<10*60000);if(!b)return {ok:false,tick:w.tick};__ic.send({type:'auto',seat:0,beast:{slot:b.slot,serial:b.serial},origin:{x:l.x,z:l.z}});return {ok:true,tick:w.tick,auto:true};}const cooldown=w.skills.seats[0].cooldownUntil[${JSON.stringify(slot)}]??0,energy=w.seats[0].chanNguyenPm;const ok=__proof.cast(${JSON.stringify(slot)},${JSON.stringify(id)});return {ok,tick:w.tick,cooldown,energy,afterEnergy:w.seats[0].chanNguyenPm};})()`);
 return {slot,id,...result};
}
export async function scenario(name,record=true){
 const single=skills.find(s=>s[0]===name),duration=single?8:20;
 // Warmed scene, fresh navigation and a single initial energy bar. No timer casts, cooldown resets or resource refills.
 await boot('high');
 if(record)await call('film-start');
 const start=Date.now(),log=[];
 if(single){
  const [,slot,id]=single;await until(start+200);await charge(slot,id,.3);await until(start+550);await charge(slot,id,.75);await until(start+950);log.push(await cast(slot,id));
  if(!log[0].ok)throw Error('Cast rejected: '+JSON.stringify(log[0]));
 }else{
  const schedule=[[.25,3,null],[1.1,4,'lac-kiem-tran'],[2.5,'auto',null],[3,1,null],[4.1,2,null],[5,1,null],[6,'auto',null],[7.6,5,null],[10.8,2,null],[12,1,null],[14.8,4,'nguyet-nhan-lien-hoan'],[15.8,'auto',null],[16.6,3,null],[17.6,2,null],[18.9,1,null]];
  for(const [at,slot,id]of schedule){await until(start+at*1000);const ready=await ev(`__ic.world().tick>=(${slot==='auto'?'__ic.world().skills.seats[0].autoReadyAt':`__ic.world().skills.seats[0].cooldownUntil[${slot}]??0`})`);if(!ready){log.push({slot,id,skipped:'cooldown'});continue;}await charge(slot,id,.4);await sleep(200);await charge(slot,id,.8);await sleep(200);log.push(await cast(slot,id));}
 }
 await until(start+duration*1000);
 const state=await ev(`({tick:__ic.world().tick,energy:__ic.world().seats[0].chanNguyenPm,events:__proof.events,cooldown:__ic.world().skills.seats[0].cooldownUntil})`);
 const video=record?await call('film-end',{name,duration,path:out+name+'.mp4'}):null;
 const data={commit:process.env.CAPTURE_VARIANT==='fixed'?'9c2143a+xa68-lifecycle':'9c2143a',name,duration,log,state,video};await writeFile(out+name+'.json',JSON.stringify(data,null,2));return data;
}
export async function measure(q){
 await boot(q);
 await ev(`(()=>{const r=__xa48Renderer,gl=r.stage.renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),old=r.render;const m=window.__xa68Perf={frames:[],cpu:[],gpu:[],pending:[],last:null,active:true,disjoint:0};
 const next=stamp=>{if(!m.active)return;if(m.last!==null)m.frames.push(stamp-m.last);m.last=stamp;requestAnimationFrame(next)};requestAnimationFrame(next);
 r.render=function(dt){const query=ext?gl.createQuery():null;if(query)gl.beginQuery(ext.TIME_ELAPSED_EXT,query);const t=performance.now();old.call(this,dt);m.cpu.push(performance.now()-t);if(query){gl.endQuery(ext.TIME_ELAPSED_EXT);m.pending.push(query);}const disjoint=ext&&gl.getParameter(ext.GPU_DISJOINT_EXT);if(disjoint)m.disjoint++;for(let i=m.pending.length-1;i>=0;i--){const z=m.pending[i];if(gl.getQueryParameter(z,gl.QUERY_RESULT_AVAILABLE)){if(!disjoint)m.gpu.push(gl.getQueryParameter(z,gl.QUERY_RESULT)/1e6);gl.deleteQuery(z);m.pending.splice(i,1);}}};m.stop=()=>{m.active=false;r.render=old;for(const z of m.pending)gl.deleteQuery(z);const p=(a,v)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.max(0,Math.ceil(v*s.length)-1)]??null;};return {frameSamples:m.frames.length,gpuSamples:m.gpu.length,frameP50:p(m.frames,.5),frameP95:p(m.frames,.95),renderCpuP50:p(m.cpu,.5),renderCpuP95:p(m.cpu,.95),gpuP50:p(m.gpu,.5),gpuP95:p(m.gpu,.95),disjoint:m.disjoint,dpr:r.info().pixelRatio,gpu:r.info().gpu,live:__ic.world().beasts.live};};})()`);
 // Same cooldown script as the combined clip; separate run, no screencast/screenshot/virtual clock.
 const start=Date.now(),casts=[];
 for(const [s,slot,id]of [[.25,3,null],[1.1,4,'lac-kiem-tran'],[2.5,'auto',null],[3,1,null],[4.1,2,null],[5,1,null],[6,'auto',null],[7.6,5,null],[10.8,2,null],[12,1,null],[14.8,4,'nguyet-nhan-lien-hoan'],[15.8,'auto',null],[16.6,3,null],[17.6,2,null],[18.9,1,null]]){await until(start+s*1000);const ready=await ev(`__ic.world().tick>=(${slot==='auto'?'__ic.world().skills.seats[0].autoReadyAt':`__ic.world().skills.seats[0].cooldownUntil[${slot}]??0`})`);if(!ready){casts.push({slot,id,skipped:'cooldown'});continue;}await charge(slot,id,.4);await sleep(200);await charge(slot,id,.8);await sleep(200);casts.push(await cast(slot,id));}
 await until(start+20000);const data=await ev('__xa68Perf.stop()');data.casts=casts;return data;
}
export async function runAll(){
 for(const [name]of skills){console.log('FILM',name);await scenario(name);}
 console.log('FILM combined');await scenario('combined');
 const perf={method:'rAF timestamp intervals, nearest-rank p95 = sorted[ceil(.95*n)-1]; separate 20s real-time cooldown scenario, no capture or virtual clock; CPU render submission measured separately; GPU EXT_disjoint_timer_query_webgl2 for full render, disjoint results excluded',medium:await measure('medium'),high:await measure('high')};await writeFile(out+'performance.json',JSON.stringify(perf,null,2));
 await writeFile(out+'browser-errors.json',JSON.stringify(await call('errors'),null,2));console.log('DONE',perf);
}
export async function main(arg='all') {
 if(skills.some(([name])=>name===arg)||arg==='combined')await scenario(arg);else await runAll();
}
if(process.argv[1]===new URL(import.meta.url).pathname)await main(process.argv[2]);
