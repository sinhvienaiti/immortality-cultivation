/** xa147: AST audit and isolated CDP capture for the English UI pass. */
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import ts from 'typescript';
const out = '/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-11/tu-tien/english-pass';
const VIETNAMESE = /[ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯư\u1ea0-\u1ef9]/u;
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
if (process.argv.includes('--scan')) {
  const rows = [];
  for (const path of walk('src').filter(p => p.endsWith('.ts'))) {
    const source = readFileSync(path, 'utf8');
    const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
    const visit = node => {
      if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && VIETNAMESE.test(node.text)) rows.push({ file:path, line:file.getLineAndCharacterOfPosition(node.getStart(file)).line+1, text:node.text, kind:ts.SyntaxKind[node.kind] });
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  // Preserve offsets while removing HTML comments; include text and attribute literals.
  for (const path of readdirSync('.').filter(p => p.endsWith('.html') && p !== 'tinh-tu.html')) {
    const source = readFileSync(path,'utf8').replace(/<!--[\s\S]*?-->/g, s => s.replace(/[^\n]/g,' '));
    for (const m of source.matchAll(/>([^<]+)|[\w:-]+\s*=\s*(["'])(.*?)\2/gs)) {
      const text = m[1] ?? m[3];
      if (VIETNAMESE.test(text)) rows.push({file:path,line:source.slice(0,m.index).split('\n').length,text,kind:m[1] ? 'HtmlText' : 'HtmlAttribute'});
    }
  }
  mkdirSync(out,{recursive:true});
  writeFileSync(`${out}/scan.json`,JSON.stringify(rows,null,2));
  console.log(JSON.stringify(rows.map(r=>({...r,text:r.text.slice(0,160)})),null,2));
} else {
  await capture();
}

async function capture() {
  const { spawn } = await import('node:child_process');
  const { once } = await import('node:events');
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const native = true;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = await mkdtemp("/tmp/prof-xa147-");
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--ignore-gpu-blocklist", "--use-angle=metal",
  ...(!native ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : []), "--autoplay-policy=no-user-gesture-required",
  "--window-size=1280,720", `--user-data-dir=${profile}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
let serial = 0, session, buffer = "", errors = "";
const pending = new Map(), listeners = new Map(), exceptions = [], networkErrors = [], warnings = [];
chrome.stderr.on("data", d => { errors = (errors + d).slice(-3000); });
chrome.on("exit", (code, signal) => { for (const done of pending.values()) done({error:{message:`Chrome exited: ${code ?? signal} ${errors}`}}); pending.clear(); });
const send = (method, params = {}, browser = false) => new Promise((resolve, reject) => {
  if (chrome.exitCode !== null || chrome.signalCode !== null) return reject(Error(`Chrome exited: ${chrome.exitCode ?? chrome.signalCode} ${errors}`));
  const id = ++serial, timeout = setTimeout(() => { pending.delete(id); reject(Error(`CDP timeout: ${method} ${errors}`)); }, 60000);
  pending.set(id, m => { clearTimeout(timeout); m.error ? reject(Error(`${method}: ${m.error.message}`)) : resolve(m.result); });
  chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(!browser && session ? { sessionId: session } : {}) }) + "\0");
});
chrome.stdio[4].on("data", d => {
  buffer += d.toString(); let at;
  while ((at = buffer.indexOf("\0")) >= 0) {
    const raw = buffer.slice(0, at); buffer = buffer.slice(at + 1); if (!raw) continue;
    const m = JSON.parse(raw);
    if (m.id) { const done = pending.get(m.id); pending.delete(m.id); done?.(m); }
    else {
      listeners.get(m.method)?.(m.params);
      if (m.method === "Runtime.exceptionThrown") exceptions.push(m.params.exceptionDetails);
      if (m.method === "Runtime.consoleAPICalled" && ["warning","error"].includes(m.params.type) && warnings.length < 40) warnings.push(m.params.args.map(a=>a.value??a.description??"").join(" ").slice(0,1000));
      if (m.method === "Network.responseReceived" && m.params.response.status >= 400) networkErrors.push(`${m.params.response.status} ${m.params.response.url}`);
    }
  }
});
const evaluate = async expression => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.value;
};

const wait = async expression => {
  for (let i = 0; i < 120; i++) { const r = await evaluate(expression); if (r) return r; await sleep(500); }
  throw Error(`Wait failed: ${expression}`);
};

  const { createInterface } = await import('node:readline');
  const input = createInterface({input:process.stdin});
  const checks = {screens:[], exceptions, networkErrors, console: warnings};
  const key = async (key, code=key, windowsVirtualKeyCode=({Enter:13,Escape:27,ArrowDown:40,ArrowUp:38})[key]) => {
    await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode});
    await sleep(150);
  };
  try {
    const target = await send('Target.createTarget',{url:'about:blank'},true);
    session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true},true)).sessionId;
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    await send('Emulation.setFocusEmulationEnabled',{enabled:true});
    await send('Page.navigate',{url:'http://127.0.0.1:3199/?mode=heart&debug=1&q=medium&seed=147'});
    console.log('READY');
    // Interactive JSON-line commands keep all four checks in the same browser.
    for await (const line of input) {
      if(!line.trim()) continue;
      try {
        const cmd=JSON.parse(line); if(cmd.close)break;
        let result;
        if(cmd.key) {await key(cmd.key); result=await evaluate('({text:document.body.innerText,state:window.__ic?.state()})');}
        else if(cmd.shot) {
          const text=await evaluate('document.body.innerText');
          const matches=text.split('\n').filter(s=>VIETNAMESE.test(s)).map(text=>({text,group:null}));
          const state=await evaluate('window.__ic?.state()');
          const shot=await send('Page.captureScreenshot',{format:'png'});
          await writeFile(`${out}/${cmd.shot}.png`,Buffer.from(shot.data,'base64'));
          const bossCheck = cmd.shot === 'hud' ? await evaluate(`(() => {
            const w = __ic.world();
            return {devTools:w.header.devTools ?? null,bossStarted:w.waves.bossStarted,
              bosses:w.beasts.list.filter(b=>b.boss).map(b=>({species:b.species,elite:b.elite,posture:b.posture})),
              postureName:document.querySelector('.ic-hud__posture .ic-hud__label')?.textContent ?? null};
          })()`) : undefined;
          checks.screens = checks.screens.filter(screen=>screen.name !== cmd.shot);
          checks.screens.push({name:cmd.shot,text,matches,state,bossCheck,...cmd.details});
          result=checks.screens.at(-1);
        } else result=await evaluate(cmd.eval);
        await writeFile(`${out}/checks.json`,JSON.stringify(checks,null,2));
        console.log(JSON.stringify({result,exceptions,networkErrors}));
      }catch(error){console.log(JSON.stringify({error:String(error)}));}
    }
  } finally {
    input.close();
    await writeFile(`${out}/checks.json`,JSON.stringify(checks,null,2));
    await send('Browser.close',{},true).catch(()=>{});
    if(chrome.exitCode===null && chrome.signalCode===null) await Promise.race([once(chrome,'exit'),sleep(4000)]);
    if(chrome.exitCode===null && chrome.signalCode===null){chrome.kill('SIGTERM');await once(chrome,'exit');}
    await rm(profile,{recursive:true,force:true});
  }
}
