/** xa78: recorded runtime graph; 180 seconds of simulation, first 60 seconds filmed. */
import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createCapture, clockSource, key, sleep, closeProcess, run } from './lib/capture-core.mjs';
process.env.TMPDIR='/tmp';
const root=resolve(import.meta.dirname,'../..');
const review='/Volumes/SS990TPRO/htdocs/typing-game-review';
const work=join(review,'captures/tu-tien/audio-wiring'), out=join(review,'owner-review/2026-12-04/tu-tien/audio-wiring');
const errors=[],networkErrors=[];
const capture=createCapture({root,reviewRoot:review,chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',autoplay:true,exceptions:errors,networkErrors,
 launch:(cmd,args,opts)=>spawn(cmd,[...args,'--use-mock-keychain','--password-store=basic','--disable-features=DialMediaRouteProvider','--use-angle=metal','--ignore-gpu-blocklist'],opts)});
const ev=(s,t)=>capture.evaluate(s,t), send=(...a)=>capture.send(...a);
let vite,frames,frame=0;
const audio=`(()=>{const Native=OfflineAudioContext;window.__audio=[];window.__takes=[];window.__consoleErrors=[];const originalError=console.error.bind(console);console.error=(...a)=>{__consoleErrors.push(a.map(String).join(' '));originalError(...a);};
window.AudioContext=function(){const c=new Native(2,240*48000,48000);
Object.defineProperty(c,'state',{get:()=> 'running'});Object.defineProperty(c,'currentTime',{get:()=>performance.now()/1000});c.resume=()=>Promise.resolve();c.close=()=>Promise.resolve();
for(const k of ['createGain','createWaveShaper','createDelay','createBiquadFilter','createConvolver','createBufferSource']){const make=c[k].bind(c);c[k]=(...a)=>{const n=make(...a);n.disconnect=()=>{};if(k==='createBufferSource'){const stop=n.stop.bind(n);n.stop=t=>stop(t??performance.now()/1000);}return n;};}__audio.push(c);return c;};})();`;
async function tick(n=1){for(let i=0;i<n;i++)await capture.step(20000);}
async function until(s){for(let i=0;i<900;i++){if(await ev(s))return;await tick();await sleep(10);}throw Error('Timeout '+s+' '+JSON.stringify(await ev('__ic.state()')));}
try{
 await mkdir(work,{recursive:true});await mkdir(out,{recursive:true});
 const about='purpose: Kiểm nối âm xa78, trận 180 giây và clip 60 giây\nmade-by: Codex, làn A\ndoc: docs/work/tasks/audio-backlog.md §xa78\ndelete-when: Chủ dự án nghe duyệt và đã lưu bằng chứng\n';
 for(const d of [work,out])await writeFile(join(d,'ABOUT.md'),about);
 let log='';vite=spawn(process.execPath,[join(root,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','3038','--strictPort'],{cwd:root,stdio:['ignore','pipe','pipe']});
 vite.stdout.on('data',b=>log+=b);vite.stderr.on('data',b=>log+=b);
 for(let i=0;i<100&&!log.includes('http://127.0.0.1:3038');i++)await sleep(100);
 if(!log.includes('http://127.0.0.1:3038'))throw Error(log);
 await capture.start();await send('Page.addScriptToEvaluateOnNewDocument',{source:clockSource+audio});
 await send('Page.navigate',{url:'http://127.0.0.1:3038/?mode=survival&skills=slots&debug=1&seed=55'});
 for(let i=0;i<300&&!await ev('!!window.__ic');i++)await sleep(100);
 await ev(`(async()=>{const{RecordedCardAudio}=await import('/src/audio/hooks.ts');const p=RecordedCardAudio.prototype.play;RecordedCardAudio.prototype.play=function(card,o={}){this.onTake=t=>__takes.push({...t,id:card.id});return p.call(this,card,o);};})()`);
 await until(`(document.querySelector('.ic-pace__row[data-wpm="35"]')?.click(),__ic.state().ready)`);
 console.log('ready',await ev('__ic.state()'));await key(send,'Shift');await until('!__ic.state().paused');await key(send,'Enter');
 await until(`__ic.state().phase==='wave'&&!__ic.state().paused&&!__ic.state().countdown`);
 await sleep(5000);
 const start=await ev('performance.now()/1000');frames=await capture.createFrames(work,'.frames-xa78-');
 for(let f=0;f<10800;f++){
  if(f%60===0)await ev(`(()=>{const w=__ic.world(),p=__ic.local();p.hp=p.hpMax;w.formation.heart=w.formation.heartMax;w.waves.groupsTotal=999;})()`);
  if(f%8===0){const c=await ev(`(()=>{const slots=__ic.words().slots;const s=slots.find(s=>s.state==='typing')??slots.find(s=>s.state==='ready');return s?.text?.[s.typed]??s?.text?.[0]??'';})()`);if(c)await key(send,c);}
  await tick();
  if(f<3600&&f%6===5)await capture.shot(join(frames,String(frame++).padStart(6,'0')+'.jpg'),{quality:70});
  if(f%1800===0)console.log('sim seconds',f/60,await ev('__ic.state().phase'));
 }
 const trace=await ev('({takes:__takes,consoleErrors:__consoleErrors,state:__ic.state(),tick:__ic.world().tick})');
 if(trace.consoleErrors.length||errors.length||networkErrors.length)throw Error('Capture errors: '+JSON.stringify({console:trace.consoleErrors,errors,networkErrors}));
 if(!trace.takes.some(t=>t.id.startsWith('kiem-')))throw Error('No new xa78 cue captured');
 await writeFile(join(out,'cue-log.json'),JSON.stringify({seconds:180,start,errors,networkErrors,...trace},null,2));
 await ev(`(async()=>{window.__rendered=await __audio[0].startRendering();})()`,120000);
 const size=await ev(`(()=>{const b=__rendered,n=60*48000,a=new Float32Array(n*2),l=b.getChannelData(0),r=b.getChannelData(1),start=Math.round(${start}*48000);for(let i=0;i<n;i++){a[2*i]=l[start+i]??0;a[2*i+1]=r[start+i]??0;}window.__pcm=new Uint8Array(a.buffer);return __pcm.length;})()`);
 const chunks=[];for(let n=0;n<size;n+=512000)chunks.push(Buffer.from(await ev(`(()=>{const b=__pcm.subarray(${n},${Math.min(n+512000,size)});let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);})()`),'base64'));
 const pcm=join(work,'mix.f32');await writeFile(pcm,Buffer.concat(chunks));
 await run('ffmpeg',['-y','-v','error','-framerate','10','-i',join(frames,'%06d.jpg'),'-f','f32le','-ar','48000','-ac','2','-i',pcm,'-t','60','-c:v','libx264','-preset','fast','-crf','27','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','-threads','4',join(out,'audio-wiring-60s.mp4')]);
 await rm(pcm);console.log('DONE',trace.takes.length,errors,networkErrors);
}finally{await capture.cleanup();await closeProcess(vite);if(frames)await rm(frames,{recursive:true,force:true});}
