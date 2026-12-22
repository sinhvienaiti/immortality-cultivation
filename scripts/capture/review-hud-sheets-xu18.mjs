// Offline comparison of unscaled screenshots. No masking or resampling of
// protected HUD regions. The contact sheets are for visual review only.
import {readFileSync,writeFileSync,mkdirSync,linkSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {readFrame} from './lib/ui-measure.mjs';
const root=resolve(import.meta.dirname,'../../../../../typing-game-review');
const out=root+'/captures/tu-tien/review-hud-xu18',owner=root+'/owner-review/2026-12-22/tu-tien/review-card-hud-xu18';
const file=out+'/ui-check.json',data=JSON.parse(readFileSync(file,'utf8'));
const magick=process.env.ART_MAGICK='/opt/homebrew/bin/magick';
const cfg=['1920-100','1280-100','1280-150','1366-100'];
const names=['review-listen','review-type','review-wrong','review-pick','review-pick-done','review-long-type','review-long-pick','hud-notices','hud-notices-minimal','hud-cards','hud-card-detail','hud-card-detail-last'];
const path=(phase,id)=>out+'/'+phase+'/'+id+'.png';
const pair=['review-pick','review-wrong','hud-notices','hud-card-detail'];
const grey=rgb=>rgb[0]*.299+rgb[1]*.587+rgb[2]*.114;
// Local luminance SSIM with an 8x8 uniform window and K1=.01, K2=.03.
function ssim(a,b,rect){
  const [l,t,r,d]=rect.map((n,i)=>i<2?Math.floor(n):Math.ceil(n));
  let sum=0,count=0;
  for(let y=t;y<d;y+=8)for(let x=l;x<r;x+=8){
    let p=0,q=0,pp=0,qq=0,pq=0,n=0;
    for(let j=y;j<Math.min(y+8,d);j++)for(let i=x;i<Math.min(x+8,r);i++){
      const A=grey(a(i,j)),B=grey(b(i,j));
      p+=A;q+=B;pp+=A*A;qq+=B*B;pq+=A*B;n++;
    }
    p/=n;q/=n;
    sum+=n*(2*p*q+6.5025)*(2*(pq/n-p*q)+58.5225)/((p*p+q*q+6.5025)*(pp/n-p*p+qq/n-q*q+58.5225));
    count+=n;
  }
  return sum/count;
}
const baseline=process.argv.includes('--baseline');
const report={};
for(const name of names){
  if(baseline&&!name.startsWith('hud'))continue;
  const columns=pair.includes(name)?['before','after']:['after'];
  const args=[];
  for(const c of cfg){
    const id=name+'-'+c,w=Number(c.split('-')[0]);
    const a=data.before[id],b=data.after?.[id];
    if(!a||!baseline&&!b)throw Error('Missing '+id);
    if(name.startsWith('hud')){
      const prev=readFrame(path('before',id),w);
      report[id]={};
      for(const run of baseline?['before-2']:['before-2','after']){
        const cmp=readFrame(path(run,id),w);
        report[id][run]=Object.fromEntries(Object.entries(a.regions).map(([key,box])=>[key,ssim(prev,cmp,box)]));
        const min=Math.min(...Object.values(report[id][run]));
        if(min<.999)console.log(id,run,report[id][run]);
      }
    }
    if(baseline)continue;
    args.push('(');
    for(const run of columns){
      const m=data[run][id];
      const label=[run==='before'?'Trước':'Sau',c.replace('-',' · ')+'%',Object.values(m.counts).join('/')+' chồng/phủ/cắt',m.min?m.min.toFixed(2)+':1':'Không có chữ'].join('   |   ');
      args.push('(',path(run,id),'-resize','960x540!','-background','#131820','-gravity','south','-splice','0x42','-fill','#faf1d6','-pointsize','20','-annotate','+0+10',label,')');
    }
    args.push('+append',')');
  }
  if(!baseline){
    const target='/sheet-'+name+'.jpg';
    execFileSync(magick,['-font','/System/Library/Fonts/Supplemental/Arial.ttf',...args,'-append','-quality','95',out+target]);
    if(process.argv.includes('--publish')){
      mkdirSync(owner,{recursive:true});
      if(!existsSync(owner+target))linkSync(out+target,owner+target);
    }
  }
}
data.ssim=report;
writeFileSync(file,JSON.stringify(data,null,2));
if(!baseline){
  const issues=[];
  const check=(ok,label)=>{if(!ok)issues.push(label)};
  for(const c of cfg){
    const screen=name=>data.after[name+'-'+c];
    for(const name of [...names,'review-long-wrong']){
      const id=name+'-'+c,m=screen(name);
      const review=name.startsWith('review');
      check(m.status==='PASS'&&!m.hud?.overlaps.length,id+' geometry');
      check(!m.box||m.edge>=8,id+' screen');
      check(m.ink.length&&m.ink.every(l=>l.answer||l.ratio>=(l.disabled?3:4.5)),id+' contrast');
      if(review){
        check(m.panel.includes('panel.webp')&&m.plaque.includes('plaque.webp')&&m.divider.includes('divider.webp'),id+' art');
        check(m.buttons.every(([,w,h])=>w>=44&&h>=44),id+' hit area');
        check(m.primary===Number(!m.step.startsWith('Choose')),id+' primary');
        if(data.before[id])check(JSON.stringify(m.colors)===JSON.stringify(data.before[id].colors),id+' answer');
      }else{
        for(const [run,regions] of Object.entries(report[id]))check(Object.values(regions).every(n=>n>=.999),id+' SSIM '+run);
        if(name.includes('card')){
          check(m.frame.includes('icon-frame.webp')&&m.first.join()===data.before[id].first.join(),id+' frame');
          if(name.includes('detail'))check(m.panel.includes('panel.webp')&&m.trace.at(-1).tooltip,id+' tooltip');
        }else check(m.notice.includes('row.webp')&&m.notices.length===(name.endsWith('minimal')?1:4),id+' notice');
      }
    }
    check(screen('review-listen').icon>0,c+' speaker');
    const pick=screen('review-pick'),done=screen('review-pick-done');
    check(pick.row.includes('row.webp')&&pick.focus.includes('row-focus.webp')&&pick.trace.at(-1).label.includes('cảm ơn'),c+' row');
    check(done.selected.includes('row-selected.webp')&&done.mark.includes('mark-selected.webp'),c+' selected');
    check(screen('leave').at(-1).tooltip===false,c+' blur');
    const {trace,commands}=screen('keyboard');
    const tab=trace.filter(s=>s.key.includes('Tab')||s.key.startsWith('Arrow'));
    check(tab.every(s=>s.panel==='review'&&s.active.startsWith('ic-lpanel__')&&s.focus&&s.ring.includes('row-focus.webp')),c+' Tab');
    check(trace.find(s=>s.key==='Backspace').answer==='a_______',c+' delete');
    check(trace.filter(s=>s.key==='Enter').map(s=>s.commands-trace[0].commands).join()==='0,0,1,2,3',c+' enter');
    check(commands.length-trace[0].commands===4&&commands.slice(-4).map(r=>r.command.correct).join()==='false,false,true,true',c+' commands');
  }
  const scaled={};
  for(const [screen,word] of [['review-type','sông'],['review-pick','cảm ơn'],['review-pick','Choose the meaning'],['review-type','Delete'],['hud-notices','+40 Gold'],['hud-card-detail','Piercing Thread'],['hud-cards','2']]){
    const [a,b]=scaled[word]=[100,150].map(t=>parseFloat(data.after[screen+'-1280-'+t].ink.find(l=>l.box[0].startsWith(word)).size));
    check(a>=14&&Math.abs(a*1.5-b)<=.5,word+' font');
  }
  console.log({issues,scaled});
  data.verification={issues,scaled};
  writeFileSync(file,JSON.stringify(data,null,2));
  if(issues.length)process.exitCode=1;
}
