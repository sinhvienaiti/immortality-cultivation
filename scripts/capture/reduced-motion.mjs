// xa43: fixed-step pairs from production presenters; one owned Chrome and Vite, always closed.
import {spawn} from 'node:child_process';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createCapture,closeProcess,run,sleep} from './lib/capture-core.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),repo=resolve(root,'../..');
const reviewRoot=resolve(repo,'../typing-game-review'),out=join(reviewRoot,'owner-review/2026-12-02/tu-tien/reduced-motion');
const exceptions=[],networkErrors=[],results=[];
const capture=createCapture({root,reviewRoot,chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,exceptions,networkErrors});
let vite,base;
try{
 await mkdir(out,{recursive:true});
 await writeFile(join(out,'ABOUT.md'),'purpose: So sánh bảy hệ VFX khi tắt/bật giảm chuyển động, cùng mốc thời gian và camera 55°; trái tắt, phải bật. Ảnh từ presenter thật trên trang kiểm tra dev, chưa phải chấm mỹ thuật trong trận.\nmade-by: Codex, phiếu xa43\ndoc: docs/codex-queue/xa43-report.md\ndelete-when: Chủ dự án xem xong bản giảm chuyển động\nreference: games/immortality-cultivation/art-src/lab/vfx/sigils/ice/ice-crack.png\n');
 for(const port of [3022,3023]){
  let log='',ended=false;
  vite=spawn(process.execPath,[join(root,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:root,stdio:['ignore','pipe','pipe']});
  vite.stdout.on('data',b=>log+=b);vite.stderr.on('data',b=>log+=b);vite.once('exit',()=>ended=true);
  const deadline=performance.now()+15000;
  while(!ended&&performance.now()<deadline){if(log.includes(`http://127.0.0.1:${port}`)){base=`http://127.0.0.1:${port}`;break;}await sleep(100);}
  if(base)break;await closeProcess(vite);vite=undefined;if(!log.includes('already in use'))throw Error(log);
 }
 if(!base)throw Error('Ports 3022–3023 unavailable');
 await capture.start();await capture.send('Page.navigate',{url:base+'/scripts/capture/reduced-motion.html'});
 await capture.waitFor('!!window.__reducedCapture',{label:'comparison entry',maxFrames:0,timeoutMs:20000});
 for(const [i,system] of ['Frost Lance','Formation','Hero formation','Xiangliu','Ground talismans','HUD pouch','Snow'].entries()){
  const names=[];
  for(const reduced of [false,true]){
   const stats=await capture.evaluate(`window.__reducedCapture.select(${JSON.stringify(system)},${reduced})`,90000);
   if(/swiftshader|llvmpipe|software/i.test(stats.gpu))throw Error('Hardware WebGL required');
   results.push(stats);const file=join(out,`.xa43-${i}-${reduced}.png`);names.push(file);await capture.shot(file,{format:'png'});
  }
  await run('/opt/homebrew/bin/magick',[...names,'+append',join(out,`${i+1}-${system.toLowerCase().replaceAll(' ','-')}.png`)]);
  for(const file of names)await rm(file);
  console.log(system+': comparison saved');
 }
 await writeFile(join(out,'checks.json'),JSON.stringify({results,exceptions,networkErrors},null,2)+'\n');
 if(exceptions.length||networkErrors.length)throw Error(JSON.stringify({exceptions,networkErrors}));
}finally{try{await capture.cleanup();}finally{await closeProcess(vite);}}
