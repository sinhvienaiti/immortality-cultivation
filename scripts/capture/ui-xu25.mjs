// XU25_COMPARE=1 ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-xu25.mjs
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { createServer } from 'vite';
import { createCapture, sleep, key } from './lib/capture-core.mjs';

const root = resolve(import.meta.dirname, '../..');
const reviewRoot = resolve(root, '../../../typing-game-review');
const out = reviewRoot + '/captures/tu-tien/ui-xu25';
const save = (name, data) => writeFile(out + '/' + name + '.json', JSON.stringify(data, null, 2) + '\n');

function observe() {
  const probe = window.xu25 = { contexts: [], starts: [], files: [] };
  const paths = new WeakMap();
  const read = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function () {
    const raw = await read.call(this);
    if (this.url.includes('/audio/')) {
      paths.set(raw, new URL(this.url).pathname);
      probe.files.push(paths.get(raw));
    }
    return raw;
  };
  window.AudioContext = class extends AudioContext {
    constructor(...args) {
      super(...args);
      this.index = probe.contexts.push(this);
    }
    async decodeAudioData(raw, ...args) {
      const buf = await super.decodeAudioData(raw, ...args);
      paths.set(buf, paths.get(raw));
      return buf;
    }
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    start.apply(this, args);
    probe.starts.push({ file: paths.get(this.buffer), context: this.context.index,
      state: this.context.state, at: performance.now(), duration: this.buffer.duration });
  };
  function frame() {
    if (document.querySelector('.ic-pace__row')?.offsetWidth) probe.first = performance.now();
    else requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

async function measure({ boot, read }, name) {
  await boot(); // warm Vite
  const runs = [];
  for (let i = 0; i < 5; i++) {
    await boot();
    runs.push(await read('({first: xu25.first, contexts: xu25.contexts.length, paint: performance.getEntriesByName("first-contentful-paint")[0]?.startTime})'));
  }
  const median = runs.map(r => r.first).sort((a,b) => a-b)[2];
  console.log(name, { runs, median });
  await save(name, { runs, median });
}

async function main() {
  process.env.TMPDIR = '/tmp';
  await mkdir(out, { recursive: true });
  await writeFile(out + '/ABOUT.md', 'purpose: Đo khung đầu chọn tốc độ và đếm âm giao diện trước, trong, sau trận. Chưa ai nghe.\nmade-by: Codex xu25\ndoc: docs/codex-queue/xu25-report.md\ndelete-when: Sau khi chủ dự án duyệt xu25.\n');
  const exceptions = [], networkErrors = [];
  const browser = createCapture({ root, reviewRoot, exceptions, networkErrors,
    chrome: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    launch: (cmd, args, opts) => spawn(cmd, [...args, '--mute-audio', '--use-mock-keychain',
      '--password-store=basic', '--disable-features=DialMediaRouteProvider'], opts) });
  const vite = await createServer({ root, server: { host: '127.0.0.1', port: 3055, hmr: false } });
  const input = process.env.XU25_COMPARE ? createInterface({ input: process.stdin, output: process.stdout }) : null;
  const { send } = browser;
  const read = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? expression);
    return r.result.value;
  };
  const wait = async expression => {
    const until = Date.now() + 90000;
    while (Date.now() < until) {
      if (await read(expression)) return;
      await sleep(50);
    }
    throw Error(expression);
  };
  const blank = async () => {
    await send('Page.navigate', { url: 'about:blank' });
    await wait('location.href==="about:blank"');
  };
  const boot = async () => {
    await blank();
    const url = vite.resolvedUrls.local[0] + "?mode=heart";
    await send('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes:'local_storage' });
    await send('Page.navigate', { url });
    await wait('window.xu25?.first');
    await sleep(300);
  };
  const api = { send, boot, wait, read };
  try {
    await vite.listen();
    await browser.start();
    console.log(browser.profile);
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observe + ')()' });
    if (input) {
      await measure(api, 'before');
      await blank();
      for (;;) {
        const cmd = await input.question('after / check / quit > ');
        if (cmd === 'quit') break;
        try {
          if (cmd === 'after') await measure(api, 'after');
          if (cmd === 'check') await (await import(import.meta.url + '?' + Date.now())).check(api);
        } catch (e) { console.error(e); }
        await blank();
      }
    } else {
      await measure(api, 'after');
      await check(api);
    }
  } finally {
    input?.close();
    try {
      await browser.cleanup().catch(async e => {
        if (e.code !== 'ENOTEMPTY' || !browser.profile) throw e;
        await rm(browser.profile, { recursive:true, force:true, maxRetries:5 });
      });
    } finally {
      await vite.close();
      await save('browser', { exceptions, networkErrors });
    }
  }
}
if (!new URL(import.meta.url).search) await main();

export async function check({ boot, read, wait, send }) {
  await boot();
  const before = await read('({contexts:xu25.contexts.length, files:xu25.files, starts:xu25.starts})');
  await read(`(async () => {
    const {soundCard, backlogCard} = await import('/src/audio/catalog.ts');
    const ids = ['ui-back','ui-confirm','ui-panel-open','ui-panel-close','ui-cursor-move','ui-reject','ui-notify','ui-skill-ready','reward-tally-tick','key-letter','kiem-auto','scribe-voice'];
    xu25.codes = Object.fromEntries(ids.flatMap(id => (backlogCard(id) ?? soundCard(id)).files.map(file => [file,id])));
    window.addEventListener('unhandledrejection', e => { xu25.error = String(e.reason?.stack || e.reason); });
    window.addEventListener('error', e => { xu25.error = String(e.error?.stack || e.message); });
  })()`);
  const log = [];
  const controls = () => read(`[...document.querySelectorAll('button,input')].filter(b=>b.offsetWidth).map(b=>[b.className,b.title||b.textContent.slice(0,32)])`);
  const click = async selector => {
    const point = await read(`(() => {
      const b = [...document.querySelectorAll(${JSON.stringify(selector)})].find(b => b.offsetWidth);
      if (!b) return null;
      b.scrollIntoView({block:'nearest'});
      const r = b.getBoundingClientRect();
      const x=r.x+r.width*.4, y=r.y+r.height/2;
      if (!b.contains(document.elementFromPoint(x,y))) throw Error('Covered by ' + document.elementFromPoint(x,y)?.outerHTML.slice(0,180));
      return {x,y};
    })()`);
    if (!point) throw Error(selector + ' ' + JSON.stringify(await controls()));
    for (const type of ['mousePressed','mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, ...point, button:'left', clickCount:1 });
    }
  };
  const step = async (label, act) => {
    const n = await read('xu25.input = performance.now(); xu25.starts.length');
    await act?.();
    await sleep(270);
    const row = await read(`({
      panel:__ic.state().panel, pace:__ic.state().paceCard,
      contexts:xu25.contexts.map(c=>c.state),
      starts:xu25.starts.slice(${n}).map(s=>({...s,id:xu25.codes[s.file],inputMs:s.at-xu25.input}))
    })`);
    const counts = {};
    for (const s of row.starts) if (s.id) counts[s.id] = (counts[s.id] || 0) + 1;
    console.log(label, row.panel, row.contexts, counts, row.starts.filter(s=>s.id).map(s=>[s.context,s.inputMs]));
    log.push({ label, counts, ...row });
    await save('events', { before, log });
  };
  const settings = '.kit-qs__corner[data-panel="settings"]';
  const close = '.kit-qs__dialog[data-panel="settings"] .kit-qs__close';
  const quit = '.ic-menu__item:last-child';
  await step('Menu');
  await step('Settings', () => click(settings));
  await step('Audio', () => click('#ic-tab-audio'));
  for (const id of ['master','ui','keyboardVolume','effects','voice']) {
    await step(id, () => click('[data-setting="' + id + '"] input'));
  }
  await step('Bật Mute', () => click('[data-setting="muted"]'));
  await step('Tắt Mute', () => click('[data-setting="muted"]'));
  await step('Đóng', () => click(close));
  await step('Start', () => click('.ic-pace__row'));
  await wait("__ic.ready || xu25.error || __ic.state().paceCard");
  if (!await read('__ic.ready')) throw Error(await read('xu25.error || document.body.innerText.slice(0,500)'));
  await sleep(800);
  await step('Pause', () => key(send,'Escape'));
  await step('Know-How', () => click('.ic-menu__item:nth-child(3)'));
  await step('Quay lại Pause', () => key(send,'Escape'));
  await step('Quit to Home', () => click(quit));
  await step('Xác nhận', () => click(quit));
  await step('Return', () => click('.ic-results__foot button:nth-child(2)'));
  await sleep(700);
  await step('Settings sau trận', () => click(settings));
  await step('Đóng sau trận', () => click(close));
  const table = ['| Thao tác | Mã âm | Lần phát | Bộ trộn |','|---|---|---:|---|'];
  for (const { label, counts, starts } of log) {
    if (!Object.keys(counts).length) table.push('| ' + label + ' | — | 0 | — |');
    for (const [id, n] of Object.entries(counts)) {
      const mixer = starts.find(s => s.id === id).context === 1 ? 'Menu' : 'Trận';
      table.push('| ' + label + ' | ' + id + ' | ' + n + ' | ' + mixer + ' |');
    }
  }
  await writeFile(out + '/counts.md', table.join('\n') + '\n');
  if (before.contexts || before.starts.length || log[1].starts[0]?.inputMs > 200 ||
      log.at(-1).contexts.join() !== 'running,closed' || !log.at(-1).pace ||
      log.some(row => row.starts.filter(s => s.id).length !== (['Menu','Bật Mute'].includes(row.label) ? 0 : 1))) {
    throw Error('Kiểm tra lại events.json');
  }

  // Start as the first input. The match begins in a microtask after the key.
  await boot();
  const at = await read('performance.now()');
  await key(send, 'Enter');
  await sleep(350);
  const firstStart = await read(`({pace:__ic.state().paceCard, starts:xu25.starts.filter(s=>s.file?.includes('/ui-')).map(s=>({...s,inputMs:s.at-${at}}))})`);
  console.log('Enter', firstStart);
  await save('enter', firstStart);
  if (firstStart.pace || firstStart.starts.length !== 1 || firstStart.starts[0].inputMs > 200 ||
      !firstStart.starts[0].file.includes('ui-confirm') || firstStart.starts[0].context !== 1) throw Error('Enter');
}
