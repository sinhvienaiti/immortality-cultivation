/** Run from the game root with node --import tsx scripts/balance/run-events.mjs --jobs=2 off */
import { fork } from 'node:child_process'
import { readFileSync, existsSync, appendFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const [jobs, policy, worker] = process.argv.slice(2)
if (jobs !== '--jobs=2' || !['off','take','pass','play','feel','first'].includes(policy)) throw Error('Expected --jobs=2 off|take|pass|play|feel|first')
if (!worker) {
  await Promise.all(['0','1'].map(i => new Promise((resolve,reject) => {
    fork(fileURLToPath(import.meta.url), [jobs,policy,i]).on('exit', code => code === 0 ? resolve() : reject(Error(String(code))))
  })))
} else {
  const {runSurvival} = await import('./survival-bot.ts')
  const {DEFAULT_SKILLS} = await import('../../src/content/data/skill-registry.ts')
  const {eventPlan} = await import('../../src/content/data/run-events.ts')
  const {feelMask} = await import('../../src/sim/feel.ts')
  const file = '../../../typing-game-review/captures/tu-tien/xg04/'+policy+'-'+worker+'.jsonl'
  const prior = existsSync(file) ? readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []
  // Revision 2 changes fog payouts and acceptance while waiting for a pack.
  const done = new Set(prior.filter(r => policy === 'off' || r.revision === 2).map(r => r.bot+r.seed))
  const retry = prior.length > done.size
  const rows = new Map(prior.map(r => [r.bot+r.seed,r]))
  let previous = []
  for(let seed=1;seed<=(policy==='feel'?220:200);seed++) {
    const plan = eventPlan(seed,previous)
    previous = plan.ids
    if ((policy === 'feel' && seed <= 200) || (seed - 1) % 2 !== +worker) continue
    for(const bot of ['novice','standard','fast']) {
      if(done.has(bot+seed)) continue
      const options = {bot,seed,preset:'balanced',policy:'stand',arena:'open',skills:DEFAULT_SKILLS,iceRain:'lotus'}
      const events = []
      if (policy !== 'off') options.encounter = {policy: policy==='feel'?'take':policy,previous:plan.previous}
      if (policy === 'feel') options.mask = feelMask(null)
      const r = runSurvival(options, policy === 'off' ? undefined : w => {
        for (const event of w.events.lastTick()) if (event.type === 'run-event' && !['progress','start','offer'].includes(event.status)) {
          const {id,status,accepted,gold,qiPm,bought,wave} = event
          events.push({id,status,accepted,gold,qiPm,bought,wave})
        }
        return false
      })
      if(r.outcome==='timeout') throw Error('timeout '+bot+seed)
      const row = {revision:2,bot,seed,win:r.outcome==='victory',tick:r.endTick,...(options.encounter?{plan,events,rejected:r.stats.rejected}:{}),hash:r.checkpoints.at(-1)}
      if (retry) rows.set(bot+seed,row)
      else appendFileSync(file,JSON.stringify(row)+'\n')
    }
    if(seed%20<=2) console.log(policy,seed)
  }
  if (retry) writeFileSync(file,Array.from(rows.values(),row => JSON.stringify(row)+'\n').join(''))
}
