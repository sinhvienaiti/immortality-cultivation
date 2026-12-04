/** Join callbacks at the same rAF timestamp; preserve raw evidence and report key dispatch separately. */
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
const out = process.argv[2];
const names = ['cpu', 'sim', 'ai', 'collision', 'actors', 'ui'];
const quant = (a,p) => { a=[...a].sort((a,b)=>a-b);return a[Math.min(a.length-1,Math.floor(a.length*p))]??0; };
const stats = a => ({p50:quant(a,.5),p95:quant(a,.95),over33:a.filter(x=>x>33).length,over50:a.filter(x=>x>50).length});
const results = [];
for (const label of ['before','after']) for (const quality of ['medium','high']) {
  const stem=label+'-'+quality;
  const raw=JSON.parse(await readFile(join(out,stem+'.json'),'utf8'));
  const frames=[];
  for (const row of raw.rows) {
    if(row.raf>0 || !frames.length) frames.push({...row});
    else for (const name of names) frames.at(-1)[name]+=row[name];
  }
  const trace=JSON.parse(gunzipSync(await readFile(join(out,stem+'-trace.json.gz'))));
  const keys=trace.traceEvents.filter(e=>e.ph==='X'&&e.name==='EventDispatch'&&e.args?.data?.type==='keydown');
  const cpu=JSON.parse(gunzipSync(await readFile(join(out,stem+'-cpu.json.gz'))));
  const nodes=new Map(cpu.nodes.map(n=>[n.id,n.callFrame]));
  const hot=new Map();
  for(let i=0;i<cpu.samples.length;i++) {
    const f=nodes.get(cpu.samples[i]);const key=f.functionName+' · '+f.url.split('?')[0].replace('http://127.0.0.1:3023/','');
    hot.set(key,(hot.get(key)??0)+cpu.timeDeltas[i]/1000);
  }
  const result={label,quality,frames:frames.length,live:raw.live,metrics:Object.fromEntries([...names,'raf'].map(n=>[n,stats(frames.map(r=>r[n]))])),
    keydown:{count:keys.length,...stats(keys.map(e=>e.dur/1000))},allocationBytesPerFrame:raw.allocation.sampledBytes/frames.length,
    gc:{count:raw.gc.count,totalMs:raw.gc.totalMs},hot:[...hot].sort((a,b)=>b[1]-a[1]).slice(0,40),exceptions:raw.exceptions,networkErrors:raw.networkErrors};
  results.push(result);
}
await writeFile(join(out,'summary.json'),JSON.stringify(results,null,2));
let text='# xa80 · CPU với 200 quái\n\n';
text+='| Mức | Lượt | Khung | CPU p50/p95 (ms) | CPU >33/>50 | rAF p50/p95 (ms) | rAF >33/>50 | Cấp phát ước tính/khung | GC: số / ms |\n|---|---|---:|---:|---:|---:|---:|---:|---:|\n';
const f=n=>n.toFixed(3);
for(const r of results){const c=r.metrics.cpu,a=r.metrics.raf;text+=`| ${r.quality} | ${r.label} | ${r.frames} | ${f(c.p50)} / ${f(c.p95)} | ${c.over33} / ${c.over50} | ${f(a.p50)} / ${f(a.p95)} | ${a.over33} / ${a.over50} | ${Math.round(r.allocationBytesPerFrame).toLocaleString('en-US')} B | ${r.gc.count} / ${f(r.gc.totalMs)} |\n`;}
text+='\n| Mức/lượt | Sim khác p50/p95 | AI p50/p95 | Va chạm p50/p95 | Actor p50/p95 | UI p50/p95 | Keydown p50/p95 (ms/sự kiện) |\n|---|---:|---:|---:|---:|---:|---:|\n';
for(const r of results)text+=`| ${r.quality}/${r.label} | `+['sim','ai','collision','actors','ui'].map(n=>f(r.metrics[n].p50)+' / '+f(r.metrics[n].p95)).join(' | ')+` | ${f(r.keydown.p50)} / ${f(r.keydown.p95)} |\n`;
await writeFile(join(out,'MEASUREMENTS.md'),text);
console.log(text);
