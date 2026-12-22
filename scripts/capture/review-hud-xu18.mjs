// Run under heavy.sh --gpu after pnpm build. Type before, before-2, after,
// video or quit on stdin, rebuilding between passes in the same Chrome.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {resolve} from 'node:path';
import {rm,writeFile} from 'node:fs/promises';
import {clockSource,closeProcess,createCapture,poll} from './lib/capture-core.mjs';

const root=resolve(import.meta.dirname,'../..'), reviewRoot=resolve(root,'../../../typing-game-review');
const out=reviewRoot+'/captures/tu-tien/review-hud-xu18', base='http://127.0.0.1:3038/';
const exceptions=[],networkErrors=[];
process.env.TMPDIR='/tmp';
process.env.ART_MAGICK='/opt/homebrew/bin/magick';
const browser=createCapture({root,reviewRoot,exceptions,networkErrors,
  chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  launch:(cmd,args,opt)=>spawn(cmd,[...args,'--use-mock-keychain','--password-store=basic','--mute-audio','--disable-features=DialMediaRouteProvider'],opt)});
const vite=spawn('pnpm',['exec','vite','preview','--port','3038','--strictPort','--host','127.0.0.1'],{cwd:root,detached:true,stdio:['ignore','pipe','inherit']});
try {
  let msg='';
  vite.stdout.on('data',s=>msg+=s);
  await poll(()=>msg.includes('3038'),{label:'preview',timeoutMs:15000});
  await browser.start();
  await browser.send('Network.setCacheDisabled',{cacheDisabled:true});
  const {identifier}=await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:clockSource+`
    let seed=1;
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    Date.now=()=>1797206400000+Math.floor(performance.now());
    document.addEventListener("DOMContentLoaded",()=>{
      const style=document.createElement("style");
      style.textContent="*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}";
      document.head.append(style);
    });
  `});
  console.log('Ready',browser.profile);
  for await(const line of createInterface({input:process.stdin})){
    if(line==='quit')break;
    if(!/^(?:before|before-2|after|video)(?: |$)/.test(line.trim()))continue;
    try {
      const {capture}=await import('./review-hud-states-xu18.mjs?'+Date.now());
      await capture({browser,base,out,identifier},...line.trim().split(' '));
    } catch(e){console.error(e,exceptions.slice(-1))}
    console.log('Ready');
  }
}finally{
  try {
    await browser.cleanup().catch(async error=>{
      // Chrome may finish writing its network state just after exit.
      if(error.code!=='ENOTEMPTY'||!browser.profile)throw error;
      await rm(browser.profile,{recursive:true,force:true,maxRetries:5});
    });
  } finally {
    await closeProcess(vite,true);
    await writeFile(out+'/browser.json',JSON.stringify({exceptions,networkErrors},null,2));
  }
}
