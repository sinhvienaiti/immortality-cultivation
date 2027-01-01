import {gustRig} from './gio.js'
// Thời gian theo giây. Hạt cố định chỉ dùng cho phép đo và phim so sánh.
const clamp=x=>Math.min(1,Math.max(0,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const follow=(a,b,k,h)=>a+(b-a)*(1-Math.exp(-k*h))
function lungs(random,speed){
 let from=0,rise,hold,fall,end=0,depth,count=0
 return t=>{
   t*=speed
   while(t>=end){
     from=end
     rise=1.4+.4*random();hold=.09+.12*random();fall=2.2+.8*random()
     end+=rise+hold+fall+.35+.68*random()
     depth=++count%4===0?1.435:.84+.28*random()
   }
   const age=t-from
   return depth*ease(age/rise)*ease(1-(age-rise-hold)/fall)
 }
}
function lids(random,start){
 let next=start,last=-10,double=false
 return t=>{
   if(t>=next){
     last=next
     double=!double&&random()<.19
     next+=double?.32+.085*random():2.5+4.5*random()
   }
   const u=t-last
   return ease(u/.08)*ease((.22-u)/.14)
 }
}
export function animate(rig,seed,quiet=false){
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const breath=lungs(rand,1),animal=lungs(rand,1.66)
 const blink=lids(rand,2.5+rand()*3),deerBlink=lids(rand,1.6+rand()*2)
 const vec=n=>new Float32Array(n)
 const pose=vec(4),look=vec(4),deer=vec(4),spark=vec(4)
 const rigWind=gustRig()
 let at=0,from=-1,flash=-10,next=12+rand()*13
 let earTime=1.8,side=0,aim=0,idle=1.3,glance=0,tx=0,ty=0,move=-9
 let pupilX=0,pupilY=0,smallX=0,smallY=0,jitter=0,reply=-10,mood=0
 let neck=0,turnAt=2.5,turn=0
 function step(t,h,air,px,py,calm=false){
   if(t<0)return
   at=t
   const minimal=quiet||calm
   const b=breath(t)*(quiet?.19:1),db=animal(t)*(quiet?.19:1)
   const lid=blink(t),dl=deerBlink(t)
   if(t>=next){flash=next;next=flash+12+13*rand()}
   if(t>=earTime){from=earTime;side=rand()>.49?1:-1;earTime+=1.85+4.1*rand()}
   if(t>=turnAt){turn=(rand()-.46)*.063;turnAt=t+1.9+rand()*3}
   neck=follow(neck,turn,4.1,h)
   const e=t-from
   const flick=ease(e/.068)*ease((.24-e)/.172)-.23*ease((e-.19)/.08)*ease((.44-e)/.17)
   if(t>=idle){
     glance=rand()<.69?0:rand()>.5?1:-1
     idle=t+(glance?.39+rand()*.49:1.1+rand()*1.74)
   }
   if(t>=jitter){smallX=(rand()-.5)*.39;smallY=(rand()-.5)*.22;jitter=t+.09+rand()*.29}
   const focus=t-aim<1.18&&aim>0
   const active=t-move<1.22
   const gx=active?-px*3.5:focus?tx:-1.85+glance*2.45
   const gy=active?py*1.24:focus?ty:.24+.56*glance
   pupilX=follow(pupilX,gx+smallX,39,h)
   pupilY=follow(pupilY,gy+smallY,37,h)
   if(!minimal)rigWind.update(h,air)
   const pull=minimal?0:rigWind.drive
   const f=t-flash
   const pulse=ease(f/.15)*ease((.75-f)/.6)
   const react=mood*ease((t-reply)/.14)*ease((reply+.93-t)/.79)
   pose[0]=b;pose[1]=minimal?0:rigWind.angle;pose[2]=db;pose[3]=minimal?0:neck
   deer[0]=minimal?0:Math.max(side,0)*flick*.109-.046*pull
   deer[1]=minimal?0:Math.max(-side,0)*flick*.143-.036*pull;deer[2]=dl;deer[3]=pull
   look[0]=minimal?0:pupilX;look[1]=minimal?0:pupilY;look[2]=lid;look[3]=minimal?0:react
   spark[0]=minimal?0:pulse;spark[1]=clamp((f-.09)/.32)
   spark[2]=minimal?0:pull
 }
 return {step,hair:rigWind.locks,silk:rigWind.cloth,pose,look,deer,spark,
   point(){move=at},
   select(x,y){aim=at;tx=Math.max(-3.4,Math.min(3.4,-x*5+1.2));ty=y*2.2+.36},
   buy(tier,ok){reply=at;mood=ok?1:-1
     if(ok&&tier?.toLowerCase()==='legendary'){flash=at;next=at+12+13*rand()}}
 }
}
