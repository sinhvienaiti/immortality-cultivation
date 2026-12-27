import { Vector3, type Camera } from "three";
import { el } from "./skin";
import { SOUL_ART } from "./styles/souls";
import { strike, strikeShape } from "./soul-motion";
import { WORD_STYLE_RECIPES } from "./word-style";
import type { SoulProjection } from "./soul-layout";

export const SOUL_FACE = "imperial-gold"; // Kaisei Decol Bold
export const face = WORD_STYLE_RECIPES[SOUL_FACE];
const colours=["#F2FFFB","#101B33"];
type Paint=HTMLCanvasElement[];

// Decode once during prep. Both inks use the exact same painted alpha.
async function tint(doc:Document,name:string,paint:Paint) {
  const image=el(doc,"img");
  image.src=SOUL_ART+name+".webp";
  await image.decode();
  for(const colour of colours) {
    const c=el(doc,"canvas");
    c.width=c.height=192;
    const g=c.getContext("2d")!;
    g.drawImage(image,0,0,192,192);
    g.globalCompositeOperation="source-in";
    g.fillStyle=colour; g.fillRect(0,0,192,192);
    paint.push(c);
  }
}

export class StrikePool {
  readonly hits=Array.from({length:12},()=>({
    id:-1,index:0,at:new Vector3(),offset:0,letter:"",start:-1,power:1,pose:strike(0),
    screen:false,shape:0,rot:0,mirror:false,x:0,y:0,em:0,
  }));
  private serial=0;
  private previous=-1;
  trigger(id:number,index:number,letter:string,offset:number,at:Vector3 | null,last=false) {
    const hit=this.hits[this.serial++%this.hits.length]!;
    const v=strikeShape(this.serial,8,this.previous);
    this.previous=v.shape;
    hit.id=id; hit.index=index; hit.letter=letter; hit.offset=offset; hit.screen=at===null;
    if(at) hit.at.copy(at);
    hit.start=-1; hit.power=last?1.35:1;
    hit.shape=v.shape; hit.mirror=v.mirror; hit.rot=v.rot*Math.PI/180;
    return hit;
  }
  triggerScreen(id:number,index:number,letter:string,x:number,y:number,em:number,last=false) {
    const hit=this.trigger(id,index,letter,0,null,last);
    hit.x=x; hit.y=y; hit.em=em;
  }
  at(id:number,index:number) {
    for(const h of this.hits) if(h.id===id && h.index===index) return h;
    return undefined;
  }
  cancel(id:number,typed:number) {
    for(const h of this.hits) if(h.id===id && h.index>=typed) h.id=-1;
  }
  advance(time:number,reduced:boolean,off:boolean) {
    for(const h of this.hits) if(h.id!==-1) {
      if(h.start<0) h.start=time;
      if(off || !strike(time-h.start,h.power,reduced,h.pose).on) h.id=-1;
    }
  }
}

export function createStrikes(field:HTMLElement) {
  const doc=field.ownerDocument;
  const canvas=el(doc,"canvas","soul-strikes");
  canvas.hidden=true; canvas.setAttribute("aria-hidden","true"); field.append(canvas);
  const g=canvas.getContext("2d")!, pool=new StrikePool(), point=new Vector3();
  const tasks:Promise<void>[]=[];
  function load(prefix:string,n:number) {
    return Array.from({length:n},(_,i)=>{
      const paint:Paint=[];
      tasks.push(tint(doc,prefix+"-"+(i+1),paint));
      return paint;
    });
  }
  const spikes=load("gai",8), rings=load("vong",3), shards=load("manh",6);
  const ready=Promise.all(tasks).then(()=>{},e=>console.warn("Soul ink unavailable",e));

  function stamp(image:HTMLCanvasElement|undefined,w:number) {
    if(image) g.drawImage(image,-w/2,-w/2,w,w);
  }
  function paint(h:typeof pool.hits[number],left:number,top:number,reduced:boolean,age:number) {
    const a=h.pose, em=h.em;
    g.save();
    g.translate(h.x-left,h.y-top);
    if(!reduced) {
      g.save();
      g.rotate(h.rot);
      if(h.mirror) g.scale(-1,1);
      if(a.spikes) {
        g.save();
        const w=2.5*a.spikes*em;
        if(a.spikeCut) {
          g.beginPath(); g.rect(-w,-w,w*2,w*2);
          g.moveTo(w*.52*a.spikeCut,0); g.arc(0,0,w*.52*a.spikeCut,0,Math.PI*2); g.clip("evenodd");
        }
        stamp(spikes[h.shape]![a.flip],w);
        g.restore();
      }
      if(a.ring) {
        g.save();
        const w=em*a.ring;
        // Masks only. All brush contours come from vong-*.webp.
        if(a.ringCut) {
          g.beginPath(); g.moveTo(0,0);
          g.arc(0,0,w,Math.PI*2*a.ringCut,Math.PI*2); g.clip();
        }
        if(a.ringWidth<.20) {
          g.beginPath(); g.rect(-w,-w,w*2,w*2);
          g.moveTo(w*(.45-a.ringWidth),0); g.arc(0,0,w*(.45-a.ringWidth),0,Math.PI*2); g.clip("evenodd");
        }
        stamp(rings[h.shape%3]![1-a.flip],w);
        g.restore();
      }
      if(h.power>1) {
        const k=1-(1-Math.min(1,age/200))**2;
        for(let i=0;i<6;i++) {
          g.rotate(Math.PI/3); g.save();
          g.translate(em*(.32+k*(1+i%3*.19)),0); g.rotate(k*1.8);
          stamp(shards[i]![i%2],em*(.38-.32*a.ringCut)); g.restore();
        }
      }
      g.restore();
    }
    if((!reduced && (a.scale!==1 || a.flash)) || (h.power>1 && !h.screen)) {
      g.scale(a.scale,a.scale);
      g.font=face.weight+' '+em+'px "'+face.family+'"';
      g.textAlign="center"; g.lineJoin="round"; g.lineWidth=em*(a.scale>2?.067:.12);
      g.strokeStyle=colours[1]!; g.fillStyle=a.flash?colours[0]!:"#FFE3A0";
      g.globalAlpha=reduced?a.flash:h.power>1 && !h.screen?1-a.ringCut:1;
      g.strokeText(h.letter,0,em*.36); g.fillText(h.letter,0,em*.36);
    }
    g.restore();
  }
  function render(cam:Camera,c:SoulProjection,time:number,reduced:boolean,off:boolean) {
    pool.advance(time,reduced,off);
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    for(const h of pool.hits) if(h.id!==-1) {
      if(!h.screen) {
        point.copy(h.at).project(cam);
        const m=c.vp.elements;
        const ppm=c.focal/(m[3]!*h.at.x+m[7]!*h.at.y+m[11]!*h.at.z+m[15]!);
        h.em=Math.max(c.min,Math.min(c.max,.85*ppm))*c.scale;
        h.x=(point.x+1)*c.W*.5+h.offset*h.em;
        h.y=(1-point.y)*c.H*.5;
      }
      const pad=h.em*(h.power>1?2.6:1.9);
      l=Math.min(l,h.x-pad); r=Math.max(r,h.x+pad);
      t=Math.min(t,h.y-pad); b=Math.max(b,h.y+pad);
    }
    if(r<l) {
      if(!canvas.hidden) {
        canvas.hidden=true;
        // Release a rare cross-field surface once the two bursts settle.
        if(canvas.width>512 || canvas.height>512) canvas.width=canvas.height=256;
      }
      return;
    }
    // Grow only when simultaneous strikes need more space.
    l=Math.floor(l); t=Math.floor(t);
    if(canvas.width<r-l) canvas.width=Math.ceil((r-l)/128)*128;
    if(canvas.height<b-t) canvas.height=Math.ceil((b-t)/128)*128;
    canvas.style.transform="translate3d("+l+"px,"+t+"px,0)";
    canvas.hidden=false;
    g.clearRect(0,0,canvas.width,canvas.height);
    for(const h of pool.hits) if(h.id!==-1) paint(h,l,t,reduced,time-h.start);
  }
  return {pool,render,ready};
}
