// ../../.local/bin/heavy.sh --gpu node scripts/capture/tinh-tu-xu24.mjs
// Send before, then after (repeat as needed) and quit on stdin.
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { createServer } from 'vite';
import { createCapture, sleep } from './lib/capture-core.mjs';
import { contrastLine, measureLayering, readFrame } from './lib/ui-measure.mjs';

const root = resolve(import.meta.dirname, '../..');
const reviewRoot = resolve(root, '../../../typing-game-review');
const out = reviewRoot + '/captures/tu-tien/tinh-tu-xu24';
const owner = reviewRoot + '/owner-review/2026-12-23/tu-tien/tinh-tu-xu24';
const configs = [[1920,100],[1920,150],[1280,100],[1280,150]];
const magick = process.env.ART_MAGICK = '/opt/homebrew/bin/magick';
process.env.TMPDIR = '/tmp';

function inspect(layering) {
  const q = s => document.querySelector(s);
  const list = q('.tt-rows,.tt-kq,.tt-end__body');
  const last = q('.tt-actions button:last-child') ?? list.lastElementChild;
  const gap = q('.tt-keys').getBoundingClientRect().top - last.getBoundingClientRect().bottom;
  const {result,lines} = layering('.tt-app', ',.tt-kq li,.tt-keys,.tt-top,h1,.tt-note,.tt-divider,.tt-row img,.tt-meter');
  const overflow = [...document.querySelectorAll('.tt-app,.tt-main,.tt-view>section,.tt-rows,.tt-kq,.tt-end__body,.tt-row,.tt-kq li,.tt-words li')]
    .filter(e => e.scrollWidth > e.clientWidth+1 || (e!==list && e.scrollHeight > e.clientHeight+1))
    .map(e => e.className || e.localName);
  const ink = lines.filter(l => !l.fade).map(({e,r,text}) => {
    const css = getComputedStyle(e);
    const brightness = Number(getComputedStyle(e.closest('.tt-row') ?? e).filter.match(/brightness\(([.\d]+)\)/)?.[1] ?? 1);
    return {box:[text,[r.left,r.top,r.right,r.bottom],css.fontSize,css.color],brightness};
  });
  return {...result,overflow,ink,scroll:list.scrollHeight-list.clientHeight,
    gapPct:+(100*gap/innerHeight).toFixed(2),font:getComputedStyle(document.documentElement).fontSize,
    rowHeights:[...list.children].map(e=>Math.round(e.getBoundingClientRect().height)),
    icon:q('.tt-row>img')?.offsetWidth,score:q('.tt-end-score')?.textContent};
}

// Replay the same seeded lesson through key events. Advance only the session
// clock in fixed steps so both results include a mistake and a mastered lesson.
function play() {
  const press = (code,key=code) => window.dispatchEvent(new KeyboardEvent('keydown',{code,key,cancelable:true}));
  const type = word => { for (const c of word) press('Key'+c.toUpperCase(),c); };
  for (const word of __tt.state().khauQuyet.words) type(word);
  const request = window.requestAnimationFrame;
  let pending = [];
  window.requestAnimationFrame = cb => pending.push(cb);
  try {
    press('Enter');
    const now = performance.now();
    for (let i=1; i<=605; i++) {
      const callbacks = pending;
      pending = [];
      for (const cb of callbacks) cb(now+i*100);
      const {screen,session:s} = __tt.state();
      if (screen==='end') return;
      const word = s.papers.find(p=>p.kind==='minh') ??
        s.papers.find(p=>p.kind==='tam-ma' && !s.result.wrong) ??
        s.papers.find(p=>p.kind==='thuong' && s.result.thuong<2);
      if (word) type(word.text);
    }
    throw Error('Session did not finish');
  } finally {
    window.requestAnimationFrame = request;
    pending.forEach(cb=>request.call(window,cb));
  }
}

function board() {
  const args = ['-background','#111318','-fill','#f6edda','-font','/System/Library/Fonts/Supplemental/Arial.ttf','-pointsize','30'];
  for (const [w,t] of configs) {
    const label = '   ·   '+w+' × '+w*9/16+'   ·   '+t+'%';
    args.push('(','-size','1088x68','-gravity','center','caption:Trước'+label,'caption:Sau'+label,'+append',')');
    for (const name of ['hall','mantra','end','locked']) {
      args.push('(');
      for (const stage of ['before','after']) args.push('(',out+'/'+[stage,name,w,t].join('-')+'.png','-resize','1088x612',')');
      args.push('+append',')');
    }
  }
  execFileSync(magick,[...args,'-append','-quality','94',owner+'/truoc-sau.jpg']);
}

const exceptions=[], networkErrors=[];
const browser = createCapture({root,reviewRoot,exceptions,networkErrors,
  chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  launch:(cmd,args,opt)=>spawn(cmd,[...args,'--use-mock-keychain','--password-store=basic','--mute-audio','--disable-features=DialMediaRouteProvider'],opt)});
const vite = await createServer({root,server:{host:'127.0.0.1',port:3074,hmr:false}});
async function capture(stage) {
  const base = vite.resolvedUrls.local[0];
  const {send,evaluate:ev,shot,waitFor} = browser;
  const metrics = {};
  const before = stage==='after' && JSON.parse(await readFile(out+'/before.json','utf8'));
  async function key(code,key=code) {
    for (const type of ['rawKeyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,code,key});
  }
  for (const [w,t] of configs) {
    async function snap(name) {
      const id = [name,w,t].join('-'), path = out+'/'+stage+'-'+id+'.png';
      await ev('Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll(".tt-view img"),i=>i.decode())]).then(()=>true)');
      await sleep(550);
      const m = metrics[id] = await ev('('+inspect+')('+measureLayering+')');
      await shot(path,{format:'png'});
      const px = readFrame(path,w);
      for (const line of m.ink) line.contrast = contrastLine(px,line.box,w,{brightness:line.brightness});
      m.minimum = Math.min(...m.ink.map(l=>l.contrast));
      const limit = ['hall','locked'].includes(name) ? 12 : 15;
      if (!m.ink.length || m.minimum<4.5 || m.overflow.length || (before && m.scroll>before[id].scroll) ||
          (w===1920 && t===100 && (m.gapPct<0 || m.gapPct>limit))) m.status='FAIL';
      console.log(id,m.status,m.font,'gap%',m.gapPct,'scroll',m.scroll,'contrast',m.minimum,m.counts,m.overflow,m.score??'');
    }
    await send('Page.navigate',{url:'about:blank'});
    await waitFor("location.href==='about:blank'");
    await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'local_storage'});
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:w*9/16,deviceScaleFactor:1,mobile:false});
    const {identifier} = await send('Page.addScriptToEvaluateOnNewDocument',{source:
      'localStorage.setItem("immortality-cultivation.settings",JSON.stringify({v:1,textScale:'+t+'}))'});
    try {
      await send('Page.navigate',{url:base+'tinh-tu.html?debug=1&seed=7&tier=tham-ngo'});
      await waitFor("window.__tt?.state().screen==='home' && document.querySelector('.ic-orn[data-ready]')",{timeoutMs:20000});
    } finally { await send('Page.removeScriptToEvaluateOnNewDocument',{identifier}); }
    await snap('hall');
    await key('Enter');
    await snap('mantra');
    await ev('('+play+')()');
    await snap('end');
    await key('Escape'); await key('Digit2','2'); await key('Enter');
    await waitFor("document.querySelector('.tt-home .tt-note')?.textContent.length>0");
    await snap('locked');
  }
  await writeFile(out+'/'+stage+'.json',JSON.stringify(metrics,null,2)+'\n');
  if (before) board();
}

for (const dir of [out,owner]) {
  await mkdir(dir,{recursive:true});
  await writeFile(dir+'/ABOUT.md','purpose: Đối chiếu giao diện Tĩnh Tu trước và sau xu24 ở bốn cấu hình\nmade-by: Codex\ndoc: docs/codex-queue/xu24-report.md\ndelete-when: Khi chủ dự án đã duyệt xu24 và không cần đối chiếu nữa\n');
}
try {
  await vite.listen();
  await browser.start();
  console.log('Ready',browser.profile);
  for await (const command of createInterface({input:process.stdin})) {
    if (command==='quit') break;
    if (!['before','after'].includes(command)) continue;
    try { await capture(command); console.log('Done',command); }
    catch (error) { console.error(error); process.exitCode = 1; }
  }
} finally {
  process.stdin.pause();
  try {
    await browser.cleanup().catch(async e=>{
      if(e.code!=='ENOTEMPTY'||!browser.profile) throw e;
      await rm(browser.profile,{recursive:true,force:true,maxRetries:5});
    });
  } finally {
    await vite.close();
    await writeFile(out+'/browser.json',JSON.stringify({exceptions,networkErrors},null,2));
  }
}
