// Chia theo lọn liền nét. Các đoạn có chiều dài cố định, góc tính từ dáng nghỉ.
// Mỗi hàng là gốc, cuối trục, lực hứng gió, độ nặng và độ trễ ở chân.
export const axes=[
 [666,242,827,301,.69,.55,0],   // sợi mảnh sát má
 [670,299,972,423,.46,.77,.04], // vòng trên
 [693,319,918,419,.42,.91,.075],
 [730,372,1002,592,.399,1.02,.095],
 [808,414,1040,770,.369,1.32,.14],
 [438,273,392,397,.20,.61,.075],
 [519,196,526,267,.79,.51,.03],
 [514,196,505,265,.72,.64,.055]
]
export const sections=12
const dt=1/120
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
export function gustRig(){
 const locks=new Float32Array(4*axes.length*(sections+1))
 const cloth=new Float32Array(48)
 const phi=new Float32Array(locks.length/4),omega=phi.slice(),rate=cloth.slice()
 const history=new Float32Array(128)
 let cursor=0,angle=0,v=0,elapsed=0,drive=0,clock=0
 const lag=t=>history[(cursor-Math.round(t/dt))&127]
 function step(){
   clock+=dt
   history[++cursor&127]=drive
   v+=dt*(55*(.563*lag(.03)-angle)-6.4*v)
   angle+=v*dt
   // Góc đổi lần lượt từ chân đến ngọn, sợi mảnh bắt gió sớm hơn.
   for(let i=0;i<axes.length;i++){
     const [x,y,X,Y,gain,mass,delay]=axes[i]
     const dx=(X-x)/sections,dy=(Y-y)/sections
     let sx=0,sy=0
     for(let j=1;j<=sections;j++){
       const u=j/sections,k=i*(sections+1)+j
       const t=delay+(.19+.19*mass)*u
       const f=lag(t),front=f-lag(t+.14)
       const ripple=Math.sin(8.9*(clock-t)-u*3+i*1.77)
       const lift=i<5&&f<0
       const load=lift?-f*(1.22-.63*u+.19*Math.sin(5*u+1.4*i)):f
       const target=-gain*(.46+.74*u)*(load+.21*(lift?-front:front)+load*ripple*.158*u)
       const spring=(231-175*u)/mass
       omega[k]+=dt*(spring*(target-phi[k])+24*(phi[k-1]-phi[k])-Math.sqrt(spring)*(.82+.19*Math.min(1,Math.abs(f)*4))*omega[k])
       phi[k]+=omega[k]*dt
       const c=Math.cos(phi[k])-1,s=Math.sin(phi[k])
       sx+=dx*c-dy*s;sy+=dx*s+dy*c
       const b=4*k
       locks[b]=sx;locks[b+1]=sy;locks[b+2]=c;locks[b+3]=s
     }
   }
   // Hai ống tay, tà và dải đai. Truyền lực từ khuỷu hoặc nút thắt.
   for(let j=0;j<12;j++)for(let p=0;p<4;p++){
     const i=4*j+p,u=j/11
     const t=(p===0?.09:p===1?.165:p===2?.17:.08)+u*(p===3?.28:.39)
     const f=lag(t),front=f-lag(t+.22)
     const wave=Math.sin(7.8*(clock-t)+p*1.8-u*2.3)
     const target=f*(1+.102*wave)+.26*front
     const tension=(j?cloth[i-4]-cloth[i]:0)+(j<11?cloth[i+4]-cloth[i]:0)
     const spring=(115-69*u)*(p===3?1.32:1)
     rate[i]+=dt*(spring*(target-cloth[i])+74*tension-(.79+.24*Math.min(1,Math.abs(f)*4))*Math.sqrt(spring)*rate[i])
   }
   for(let i=0;i<48;i++){
     cloth[i]+=dt*rate[i]
   }
 }
 return {locks,cloth,get angle(){return angle},get drive(){return drive},
   update(h,air){
     const wind=-air.data[204],rush=air.localGust
     const breeze=Math.sign(wind)*.274*ease((Math.abs(wind)-.014)/.021)
     const w=air.shelter*breeze+rush*Math.min(.995,Math.max(.906,.95+.15*(air.data[206]-.65)+.53*(wind-rush*.102)))
     drive+=(w-drive)*(1-Math.exp(-18*h))
     elapsed+=h
     while(elapsed>=dt){step();elapsed-=dt}
   }
 }
}
