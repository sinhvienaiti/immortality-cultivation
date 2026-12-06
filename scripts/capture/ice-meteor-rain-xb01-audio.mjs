// Replay xa72's captured collision clock; reuse its exact video, never re-render the approved art.
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
const root='/Volumes/SS990TPRO/htdocs/typing-game-review';
const out=root+'/owner-review/2026-12-07/tu-tien/ice-meteor-rain-weight';
const events=JSON.parse(await readFile(root+'/captures/tu-tien/ice-meteor-rain-xa72/final-events-xa72.json','utf8')).takes;
const label=process.argv[2] ?? 'before';
async function evaluate(code){const r=await fetch('http://127.0.0.1:3068/eval',{method:'POST',body:JSON.stringify({code})});const b=await r.json();if(b.error)throw Error(b.error);return b.value;}
let moduleUrl='/src/view/skills/ice-meteor-rain-audio.ts?v='+label;
if(label==='before') {
 const source=execFileSync('git',['show','b1ebd0f:src/view/skills/ice-meteor-rain-audio.ts'],{encoding:'utf8'}).replace('import { ICE_METEOR } from "./ice-meteor-rain-fx";', 'const ICE_METEOR = { count: 6, charge: 1.15, flight: .78, stagger: .36 };');
 const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
 moduleUrl='data:text/javascript;base64,'+Buffer.from(js).toString('base64');
}
const setup=`(async()=>{const m=await import(${JSON.stringify(moduleUrl)});window.__xbAudio=new m.IceMeteorRainAudio();const a=__xbAudio;await a.prepare();a.record();Math.random=(()=>{let s=72;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}})();`;
if(label==='before')await evaluate(setup+`a.log.push(...${JSON.stringify(events)});return a.state()})()`);
else {
 const hits=events.filter(t=>t.role==='head').map((t,i)=>({at:t.at,index:i%6,pan:t.pan}));
 await evaluate(setup+`const hits=${JSON.stringify(hits)};for(let f=0;f<1200;f++){const time=f/60;if(f===0||f===600)a.begin();a.update(time%10);for(const h of hits)if(Math.abs(h.at-time)<.009)a.impact(h.index,h.pan*22);a.advance(1/60)}return a.state()})()`);
}
await writeFile(out+'/'+label+'-events.json',JSON.stringify(await evaluate('__xbAudio.takes()'),null,2));
for(const [name,roles] of [['mix',null],['gather',['gather','swell']],['release',['release','releaseBody','releaseLow']],['travel',['travel','travelWind']],['impact',['head','body','low','tail']],['sweetener',['sweetener']],['wind',['wind']]]){
 if(label==='before'&&name==='wind')continue;
 const data=await evaluate(`__xbAudio.render(20,${JSON.stringify(roles)})`);
 await writeFile(out+'/'+label+'-'+name+'.wav',Buffer.from(data,'base64'));
 console.log(label,name);
}
