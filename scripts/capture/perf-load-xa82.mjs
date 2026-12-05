/** xa82: one Chrome process; three paired cold/warm production navigations per build.
 * Run under heavy.sh --gpu, without concurrent builds/tests during the measured navigations.
 * Build baseline first; after BASELINE_DONE build candidate, then create out/after.ready.
 * Times exclude screenshot/user delay. Shader timings are CPU API cost, not GPU elapsed time.
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile, access, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createCapture, key, sleep } from './lib/capture-core.mjs';
const root = new URL('../..', import.meta.url).pathname;
const out = '/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-05/tu-tien/load-time';
await mkdir(out, {recursive:true});
process.env.TMPDIR = '/tmp';
await rm(join(out, 'after.ready'), {force:true});
const errors=[], networkErrors=[];
const cap=createCapture({root, reviewRoot:out, chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', exceptions:errors, networkErrors,
 launch:(exe,args,opts)=>spawn(exe,[...args,'--use-mock-keychain','--password-store=basic','--disable-features=DialMediaRouteProvider'],opts)});
const preview=spawn(process.execPath,[join(root,'node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port','3032','--strictPort'],{cwd:root,stdio:'ignore'});
const source=`
performance.setResourceTimingBufferSize(10000);
window.__load={long:[],shader:[],ready:0,first:0,click:0};
new PerformanceObserver(l=>window.__load.long.push(...l.getEntries().map(e=>({start:e.startTime,ms:e.duration})))).observe({type:'longtask',buffered:true});
for(const C of [WebGLRenderingContext,WebGL2RenderingContext]) for(const name of ['compileShader','linkProgram','getProgramParameter']) {
 const original=C.prototype[name]; C.prototype[name]=function(...args){const at=performance.now();try{return original.apply(this,args)}finally{window.__load.shader.push({name,at,ms:performance.now()-at})}};
}
const raf=requestAnimationFrame.bind(window);
window.requestAnimationFrame=cb=>raf(t=>{ cb(t); const m=window.__load;
 if(!m.ready && window.__ic?.ready) m.ready=performance.now();
 if(m.click && !m.first && window.__ic?.state().phase==='wave') m.first=performance.now();
});
`;
try {
 await sleep(1200); await cap.start();
 await cap.send('Page.addScriptToEvaluateOnNewDocument',{source});
 for(const label of ['before','after']) {
  if(label==='after') {
   console.log('BASELINE_DONE: waiting for after.ready');
   while(true){try{await access(join(out,'after.ready'));break}catch{} await sleep(1000)}
  }
  const runs=[];
  for(let run=1;run<=3;run++) for(const cache of ['cold','warm']) {
   await cap.send('Page.navigate',{url:'about:blank'});
   if(cache==='cold') await cap.send('Network.clearBrowserCache');
   await cap.send('Storage.clearDataForOrigin',{origin:'http://127.0.0.1:3032',storageTypes:'local_storage'});
   await cap.send('Page.navigate',{url:'http://127.0.0.1:3032/?mode=survival&arena=open&skills=talisman&debug=1&q=high&seed=1&wpm=70&review=0&speech=0'});
   for(let i=0;i<120;i++){if(await cap.evaluate('window.__load?.ready>0'))break;await sleep(1000)}
   if(!await cap.evaluate('window.__load?.ready>0'))throw Error('prep timeout');
   if(run===1)await cap.shot(join(out,label+'-'+cache+'-prep.png'),{format:'png'});
   await cap.evaluate('window.__load.click=performance.now()');
   await key(cap.send,'Enter');
   for(let i=0;i<60;i++){if(await cap.evaluate('window.__load.first>0'))break;await sleep(100)}
   if(!await cap.evaluate('window.__load.first>0'))throw Error('first frame timeout');
   if(run===1)await cap.shot(join(out,label+'-'+cache+'-first.png'),{format:'png'});
   const data=await cap.evaluate(`({...window.__load,resources:performance.getEntriesByType('resource').map(r=>({url:r.name,bytes:r.transferSize,body:r.encodedBodySize,start:r.startTime,end:r.responseEnd})),gpu:window.__ic.perf().gpu,state:window.__ic.state()})`);
   const resources=data.resources.filter(r=>r.start<=data.first);
   const row={label,run,cache,prepMs:data.ready,entryMs:data.first-data.click,totalMs:data.ready+data.first-data.click,bytes:resources.reduce((n,r)=>n+r.bytes,0),requests:resources.length,longTasks:data.long.filter(t=>t.start<=data.first).length,longMs:data.long.filter(t=>t.start<=data.first).reduce((n,t)=>n+t.ms,0),shaderMs:data.shader.filter(t=>t.at<=data.first).reduce((n,t)=>n+t.ms,0),entryShaderMs:data.shader.filter(t=>t.at>=data.click&&t.at<=data.first).reduce((n,t)=>n+t.ms,0),...{data}};
   runs.push(row);await writeFile(join(out,label+'.json'),JSON.stringify({runs,errors,networkErrors},null,2));
   console.log(JSON.stringify({...row,data:undefined}));
  }
 }
} finally {
 const profile=cap.profile;
 try { await cap.cleanup(); }
 finally {
  preview.kill('SIGTERM');
  if(profile) await rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:200});
 }
}
