// Offline: node scripts/capture/ui-xu12-check.mjs (after the matrix).
import { readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { readFrame, contrastLine } from "./lib/ui-measure.mjs";
const root=resolve(import.meta.dirname,"../../../../../typing-game-review/captures/tu-tien");
const out=join(root,"ui-xu12");
const read=async path=>JSON.parse(await readFile(path,"utf8"));
const {samples,timings,keys}=await read(join(out,"matrix.json"));
const history={};
for(const folder of ["hierarchy-focus-xu07","pause-settings-xu08","hud-xu09","shop-xu10b","results-xu11"]){
  const metrics=await read(join(root,folder,"metrics.json"));
  history[folder.split("-").at(-1)]=metrics.panels??metrics;
}
const report={screens:{},errors:[],keys:keys.length,maxMs:Math.max(...timings.map(t=>t.ms)),probes:timings.length};
if(report.maxMs>16||timings.length<36)report.errors.push("latency");
for(const [id,m] of Object.entries(samples)){
  const [,name,width]=id.match(/^(.*)-(\d+)-\d+$/);
  const lines=m.lines.filter(l=>!l.box[4]);
  if(process.argv.includes("--resample")){
    const px=readFrame(join(out,id+".png"),Number(width));
    for(const l of lines){
      const stats={brightness:l.box[5]};
      l.contrast=contrastLine(px,l.box,Number(width),stats);
      l.p99Median=stats.p99Median;
      l.p99Box=stats.p99Box;
    }
    m.minimum=Math.min(...lines.map(l=>l.contrast));
  }
  const s=report.screens[id]={...m.counts,measured:lines.length,fade:m.lines.length-lines.length,
    min:m.minimum,pixelMin:Math.min(...lines.map(l=>l.p99Median)),comparisons:[]};
  if(m.status!=="PASS"||!(s.min>=4.5)||!(s.pixelMin>=4.5)||!s.measured)report.errors.push(id);
  const compare=(source,role,prior,now)=>{
    const pass=Number.isFinite(now)&&now>=prior;
    s.comparisons.push({source,role,prior,now,pass});
    if(!pass)report.errors.push([id,role,prior,now]);
  };
  // Retain the historical minimum per panel / role, separating the overlaid
  // shop and skill picker from the rest of the HUD. Identical text scales only.
  if(name==="tinh")compare("xu07",name,history.xu07[id].textMin,m.minimum);
  const menu=history.xu08[id];
  if(menu)compare("xu08",name,menu.minimum,m.minimum);
  const hud=history.xu09[id.replace("combat-high","combat")];
  if(hud)for(const old of hud.ratios){
    const matches=lines.filter(l=>l.box[0]===old.label);
    if(matches.length)compare("xu09",old.label,old.ratio,Math.min(...matches.map(l=>l.contrast)));
  }
  if(name.startsWith("shop")){
    const old=history.xu10b[id].ratios;
    for(const poor of [true,false]){
      const prior=old.filter(r=>(r.value<10)===poor);
      const here=lines.filter(l=>prior.some(r=>r.label===l.box[0])&&
        (l.box[2].includes("ic-shop__price")&&l.box[6]<1)===poor);
      if(prior.length&&here.length)compare("xu10b",poor?"dim price":"shop body",Math.min(...prior.map(r=>r.value)),Math.min(...here.map(l=>l.contrast)));
    }
  }
  if(history.xu11[id]){
    const current=name==="slot4-card"?lines.filter(l=>["kbd","strong","legend","small"].includes(l.box[2])):lines;
    compare("xu11",name,history.xu11[id].textMin,Math.min(...current.map(l=>l.contrast)));
  }
}
for(const w of [1280,1920])for(const scale of [100,150])for(const name of [
  "home","pause","knowhow","settings-general","settings-typing","settings-display","settings-audio",
  "settings-controls","settings-accessibility","reduced","hud","shop","shop-placing","slot4-card",
  "hud-combat","hud-combat-high","win","loss","tinh",
])if(!samples[[name,w,scale].join("-")])report.errors.push("Missing "+[name,w,scale].join("-"));
if(process.argv.includes("--resample"))await writeFile(join(out,"matrix.json"),JSON.stringify({samples,timings,keys},null,2));
await writeFile(join(out,"metrics.json"),JSON.stringify(report,null,2));
console.log(Object.keys(samples).length,"screens",keys.length,"keys",timings.length,"probes",report.maxMs,"ms",report.errors);
if(report.errors.length)process.exitCode=1;
