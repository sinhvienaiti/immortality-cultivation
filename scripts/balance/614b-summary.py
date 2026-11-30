"""Đọc số đo thật của phiếu 614b, giữ nguyên ma trận và ngưỡng."""
from pathlib import Path
import json, statistics, sys, shutil
root = Path(__file__).resolve().parents[4]
game = root / 'games/immortality-cultivation'
queue = root / 'docs/codex-queue'
logs = game / 'scripts/balance/614b-logs'
n = sys.argv[1]
archive = logs / f'round{n}-gates.json'
already_saved = archive.exists()
r = json.loads((archive if already_saved else queue / '614b-gates.json').read_text())
b = json.loads((queue / '614-gates.json').read_text())
def rows(report, preset, policy):
    return [x for x in report['runs'] if x['preset']==preset and x['bot']=='standard' and x['policy']==policy and x.get('seats',1)==1 and x.get('trialMode','normal')=='normal' and x['seed']<=20]
s = {'complete':r['complete'], 'matches':len(r['runs']), 'expected':r['expected'], 'failures':len(r['failures']), 'presets':{}, 'gates':{g['id']:{'value':g['value'],'pass':g['pass']} for g in r['gates']}}
for p in ['balanced','challenge']:
    s['presets'][p]={}
    for policy in ['stand','mobile']:
        a=rows(r,p,policy); base=rows(b,p,policy)
        med=statistics.median(x['realTimeMs']/60000 for x in a)
        baseline=statistics.median(x['realTimeMs']/60000 for x in base)
        s['presets'][p][policy]={'wins':sum(x['outcome']=='victory' for x in a),'count':len(a),'medianRealMinutes':med,'delta614':med-baseline, 'cb9DriftPass':med-baseline<=0.5}
    a=s['presets'][p]; a['gapPp']=abs(a['stand']['wins']-a['mobile']['wins'])*5
    a['priority1']=a['gapPp']<=15 and a['mobile']['wins']>=16
    a['windowPass']=(13<=a['stand']['wins']<=16 and 16<=a['mobile']['wins']<=20) if p=='balanced' else (a['stand']['wins']==17 and a['mobile']['wins']==20)
legacy=[g for g in r['gates'] if not g['id'].startswith(('CB2 ·','CB4 ·','Linh Sa ·','614b ·'))]
s['legacyPassed']=sum(g['pass'] for g in legacy);s['legacyCount']=len(legacy)
mandatory=[g for g in r['gates'] if not g['id'].startswith('Linh Sa ·')]
s['mandatoryPassed']=sum(g['pass'] for g in mandatory);s['mandatoryCount']=len(mandatory)
s['slots']={k:r.get('slots',{}).get(k) for k in ['complete','mismatches','elapsedSeconds']}
s['profileSameHashes']=r.get('profile',{}).get('sameHashes')
n = sys.argv[1]
invariants=json.loads((logs/f'round{n}-invariants.json').read_text())
s['knobs']=invariants['rules']['stillMind']
s['rulesHash']=invariants['talisman']['rulesHash']
s['headerSha256']=invariants['talisman']['headerSha256']
def deterministic(run):
    run={k:v for k,v in run.items() if k not in ['timing','header']}
    return run
prior={(x['seed'],x['bot'],x['policy']):x for x in b['runs'] if x['preset']=='challenge'}
challenge=[x for x in r['runs'] if x['preset']=='challenge']
s['challengeUnchanged614']={
    'count':len(challenge),
    'same':len(challenge)==100 and all(deterministic(x)==deterministic(prior[(x['seed'],x['bot'],x['policy'])]) for x in challenge)
}
if not already_saved:
    n=sys.argv[1]
    assert r['complete'] and len(r['runs'])==370 and r['slots']['complete'] and len(r['slots']['runs'])==200 and not r['slots']['mismatches'] and r['profile']['sameHashes']
    for ext in ['json','md']:shutil.copyfile(queue/f'614b-gates.{ext}',logs/f'round{n}-gates.{ext}')
    (logs/f'round{n}-summary.json').write_text(json.dumps(s,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in s.items() if k!='gates'},ensure_ascii=False,indent=2))
for k,v in s['gates'].items():
    if k in ['CB9','CB10 · thắng','NĐ9'] or k.startswith(('NĐ3','CB2','CB4')): print(k,v)
