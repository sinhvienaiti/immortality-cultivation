// Replay xa72's captured collision clock; reuse its exact video, never re-render the approved art.
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
const root='/Volumes/SS990TPRO/htdocs/typing-game-review';
const out=root+'/owner-review/2026-12-07/tu-tien/ice-meteor-rain-weight';
const events=JSON.parse(await readFile(root+'/captures/tu-tien/ice-meteor-rain-xa72/final-events-xa72.json','utf8')).takes;
const label=process.argv[2] ?? 'xb02-r2';
if(!/^(xb01|xb02-r[12])(-raw)?$/.test(label))throw Error('Expected xb01 or xb02-r1/r2, optionally -raw');
async function evaluate(code){const r=await fetch('http://127.0.0.1:3068/eval',{method:'POST',body:JSON.stringify({code})});const b=await r.json();if(b.error)throw Error(b.error);return b.value;}
// Freeze the xa72 comparison clock; never import another lane's changing VFX.
const baseline = label.startsWith('xb01');
let source = baseline ? execFileSync('git',['show','17ad3bf:src/view/skills/ice-meteor-rain-audio.ts'],{encoding:'utf8'}) : await readFile('src/view/skills/ice-meteor-rain-audio.ts','utf8');
source = source.replace('import { ICE_METEOR } from "./ice-meteor-rain-fx";', 'const ICE_METEOR = { count: 6, charge: 1.15, flight: .78, stagger: .36 };');
const raw = label.endsWith('-raw');
// Sidechains are driven by all hits even when monitoring one stem.
source=source.replace('for (const t of selected.filter(p => p.cast === id)) {\n        if (t.role === "head") duck(g, t.at, t.priority === "P0");', 'for (const t of this.log.filter(p => p.cast === id && p.role === "head")) duck(g, t.at, t.priority === "P0");\n      for (const t of selected.filter(p => p.cast === id)) {');
// Linear diagnostic tap before bus guard, 1/8 gain to avoid PCM16 clipping.
if(raw) source=source.replace('guard.connect(limiter).connect(output).connect(context.destination);','input.connect(output).connect(context.destination);').replaceAll('output.gain.value = .92','output.gain.value = .115').replaceAll('setValueAtTime(.92, cut)','setValueAtTime(.115, cut)');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const moduleUrl='data:text/javascript;base64,'+Buffer.from(js).toString('base64');
const setup=`(async()=>{const m=await import(${JSON.stringify(moduleUrl)});window.__xbAudio=new m.IceMeteorRainAudio();const a=__xbAudio;await a.prepare();a.record();Math.random=(()=>{let s=72;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}})();`;
{
 const hits=events.filter(t=>t.role==='head').map((t,i)=>({at:t.at,index:i%6,pan:t.pan}));
 await evaluate(setup+`const hits=${JSON.stringify(hits)};for(let f=0;f<1200;f++){const time=f/60;if(f===0||f===600)a.begin();a.update(time%10);for(const h of hits)if(Math.abs(h.at-time)<.009)a.impact(h.index,h.pan*22);a.advance(1/60)}return a.state()})()`);
}
await writeFile(out+'/'+label+'-events.json',JSON.stringify(await evaluate('__xbAudio.takes()'),null,2));
for(const [name,roles] of [['mix',null],['gather',['gather','swell']],['release',['release','releaseBody','releaseLow']],['travel',['travel','travelWind']],['impact',['head','body','low','tail']],['sweetener',['sweetener']],['wind',['wind']], ... (raw ? ['head','body','low','tail','releaseLow','releaseBody','travelWind'].map(r=>[r,[r]]) : [])]){
 const data=await evaluate(`__xbAudio.render(20,${JSON.stringify(roles)})`);
 await writeFile(out+'/'+label+'-'+name+'.wav',Buffer.from(data,'base64'));
 console.log(label,name);
}
