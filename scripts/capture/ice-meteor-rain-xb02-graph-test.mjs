// Exercise the actual ice-only graph in the same silent browser as the captures.
import { readFile, writeFile } from 'node:fs/promises';
import ts from 'typescript';
import assert from 'node:assert/strict';
const out='/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-07/tu-tien/ice-meteor-rain-weight';
const source=(await readFile('src/view/skills/ice-meteor-rain-audio.ts','utf8')).replace('import { ICE_METEOR } from "./ice-meteor-rain-fx";', 'const ICE_METEOR = { count:6, charge:1.15, flight:.78, stagger:.36 };')+'\nexport { graph, duck };';
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const url='data:text/javascript;base64,'+Buffer.from(js).toString('base64');
const code=`(async()=>{
 const {graph,duck}=await import(${JSON.stringify(url)});
 async function probe(bus,level){
   const ctx=new OfflineAudioContext(2,24000,48000);
   const g=graph(ctx,ctx.createBuffer(2,128,48000));
   const buffer=ctx.createBuffer(2,24000,48000);
   for(let c=0;c<2;c++)buffer.getChannelData(c).fill(level);
   const s=ctx.createBufferSource();s.buffer=buffer;s.connect(g[bus]);s.start();
   duck(g,.1);
   const pcm=(await ctx.startRendering()).getChannelData(0);
   return {before:pcm[2400],held:pcm[9600],recovered:pcm[21600],peak:Math.max(...pcm)};
 }
 return {launch:await probe('launchLow',.1),impact:await probe('input',.1),ceiling:await probe('input',2)};
})()`;
const response=await fetch('http://127.0.0.1:3068/eval',{method:'POST',body:JSON.stringify({code})});
const {value,error}=await response.json();if(error)throw Error(error);
console.log(value);
assert.ok(Math.abs(value.launch.held/value.launch.before-.12)<.002,'launch sub yields to contact');
assert.ok(Math.abs(value.launch.recovered/value.launch.before-1)<.002,'launch recovers');
assert.ok(Math.abs(value.impact.held/value.impact.before-1)<.002,'contact sub stays untouched by launch duck');
assert.ok(Math.abs(value.impact.before-.092)<.002,'quiet input retains original gain');
assert.ok(value.ceiling.held<.645 && value.ceiling.held>.63,'ice bus peak reserve');
await writeFile(out+'/xb02-graph-tests.json',JSON.stringify({passed:5,...value},null,2));
console.log('5 browser graph assertions passed');
