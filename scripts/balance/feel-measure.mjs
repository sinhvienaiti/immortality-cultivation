import {runM0a} from './m0a-bot.ts'
import {runSurvival} from './survival-bot.ts'
import {DEFAULT_SKILLS} from '../../src/content/data/skill-registry.ts'
import {mkdirSync,writeFileSync,existsSync} from 'node:fs'
// node --import tsx scripts/balance/feel-measure.mjs perf127 127 100
// Optional worker index and count partition the seeds, with no shared state.
const [tag,m,n,i='0',k='1']=process.argv.slice(2)
if (!tag || !/^[a-z0-9]+$/i.test(tag) || ![m,n,i,k].every(x=>/^\d+$/.test(x)) || +m>127 || +i>=+k || +n<1) throw Error('Expected tag, mask 0..127, seeds, [worker, workers]')
mkdirSync('xa262',{recursive:true})
function play(mode,bot,seed,mask){
 const buckets=[], max={wave:0,break:0,warning:0,boss:0,lull:0},seen=new Set()
 let feel=null;let last='',gap=0,all=0,allMax=0,dec=0,near=0,low=0,minHp=1,clean=0,far=0,peak=null,events={},times=[],prev=1
 function watch(w,l){
  feel=w.feel;const phase=w.phase,t=w.tick,live=w.beasts.live,idx=Math.floor((t-1)/600)
  if(phase!==last)gap=0
  last=phase
  const b=buckets[idx]??={ticks:0,wave:0,break:0,warning:0,boss:0,lull:0,live:0,idle:0,pressure:0,dec:0,kills:0,gold:0,clean:0,novel:[],choices:[],min:100,far:0,hits:0,ready:0,offer:0,picks:0,bonus:0,doubles:0,counters:0}
  b.ticks++;b[phase]++; if(live)b.live++
  const hp=mode==='heart'?w.formation.heart/w.formation.heartMax:l.hp/l.hpMax
  minHp=Math.min(minHp,hp);b.min=Math.min(b.min,Math.round(100*hp))
  if(hp<=.2&&hp>0&&!low)low=t
  if(low>0&&hp>0&&(hp>=.35||t-low>=900)){near++;low=-1}
  if(low===-1&&hp>=.35)low=0
  if(hp<prev||w.telegraphs.active.some(x=>!x.cancelled)||live>=8)b.pressure++
  prev=hp
  if(w.cardOffer)b.offer++
  if(t%30===0){
   let ready=0
   for(const a of w.words.live)if(a.kitSlot>=0&&!a.jammed&&['ready','typing'].includes(a.state)){
    ready++;let v=a.slot||a.kind;if(!b.choices.includes(v))b.choices.push(v)
   }
   if(ready>=2)b.ready++
  }
  let hit=false
  for(const e of w.events.lastTick()){
   events[e.type]=(events[e.type]||0)+1
   if(e.type==='camp-pick')b.picks++
   if(e.type==='counter')b.counters++
   if(e.type==='sword-ready')b.doubles++
   if(e.type==='linh-sa'&&e.reason==='goal')b.bonus++
   if(e.type==='hit'&&e.amount>0)hit=true
   if(e.type==='death')b.kills++
   if(e.type==='linh-sa'&&e.delta>0)b.gold+=e.delta
   if(e.type==='spawn'&&!seen.has(e.species)){seen.add(e.species);b.novel.push(e.species)}
   if(e.type==='word-complete'&&!e.errors){clean++;b.clean++}
   if(['camp-pick','word-complete','card-pick','card-pass','card-renew','consumable'].includes(e.type)||e.type==='mechanism'&&e.stage!=='trigger'){dec++;b.dec++}
  }
  if(hit)b.hits++
  if(live&&!hit){
   allMax=Math.max(allMax,++all);gap++;b.idle++
   if(gap>(max[phase]??0)){
    max[phase]=gap
    if(phase==='wave')peak=[t,w.waves.index,live]
   }
   if(phase==='wave'&&gap>=120&&t%6===0){
    const p=w.heroes?.[0]??l
    if(w.beasts.list.every(a=>!a.alive||(a.x-p.x)**2+(a.z-p.z)**2>(60000*12)**2)){far++;b.far++}
   }
  }else all=gap=0
  return false
 }
 const opt={bot,seed,preset:'balanced',policy:'stand',arena:'open',pacing:true,skills:DEFAULT_SKILLS,iceRain:'lotus',mask,watch,clock:tag.startsWith('perf')?(x)=>times.push(x):undefined}
 const r=mode==='heart'?runM0a(opt):runSurvival(opt,watch)
 if(['timeout','quit'].includes(r.outcome))throw Error('timeout')
 return {mode,bot,seed,mask,win:+['won','victory'].includes(r.outcome),ticks:r.endTick,max,allMax,dec,near,minHp,clean,far,peak,events,feel,hash:r.checkpoints.at(-1),p95:times.sort((a,b)=>a-b)[Math.floor(times.length*.95)],buckets:seed<=20?buckets:undefined}
}
for(let seed=+i+1;seed<=+n;seed+=+k)for(const bot of seed<=20?['standard','novice','fast']:['standard'])for(const mode of ['heart','survival']){
 const path='xa262/'+tag+'-'+mode+'-'+bot+'-'+seed+'.json'
 if(existsSync(path))continue
 const a=play(mode,bot,seed,+m)
 writeFileSync(path,JSON.stringify(a))
 if(seed<=2||seed%10===0) console.log(tag,mode,bot,seed,a.win,a.ticks,a.max,a.peak,a.dec)
}
