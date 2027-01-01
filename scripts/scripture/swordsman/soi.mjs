import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { read, root, save } from "./atlas.mjs";
import { Figure } from "../../../src/scripture/swordsman/figure.js";
import { MOVES } from "../../../src/scripture/swordsman/motion.js";

const atlas = JSON.parse(readFileSync(new URL("manh/atlas.json",root)));
const {w:width,pixels:tex} = read(new URL("manh/atlas.png",root));
const dir = new URL(process.env.SOI_DIR ?? "soi/",root);
mkdirSync(dir,{recursive:true});
writeFileSync(new URL("ABOUT.md",dir),"purpose: Soi khớp và nhịp kiếm khách A1\nmade-by: Codex\ndoc: docs/scripture/BAO_CAO_CHUYEN_DONG.md\ndelete-when: Chủ dự án đã duyệt chuyển động\n");
const pass = process.argv[2] || "v2-1";

// Barycentric rasterization, premultiplied bilinear filtering.
function paint(vertices, dst, stride, ox, oy, w,h,scale,black) {
  const X = i => w*.5+vertices[i]*scale, Y = i => h-9-vertices[i+1]*scale;
  for (let k=0;k<vertices.length;k+=18) {
    const x=X(k), y=Y(k), x1=X(k+6), y1=Y(k+6), x2=X(k+12), y2=Y(k+12);
    const det=(x1-x)*(y2-y)-(x2-x)*(y1-y);
    if (Math.abs(det)<1e-6) continue;
    const right=Math.min(w,Math.ceil(Math.max(x,x1,x2))), bottom=Math.min(h,Math.ceil(Math.max(y,y1,y2)));
    const left=Math.max(0,Math.floor(Math.min(x,x1,x2))), top=Math.max(0,Math.floor(Math.min(y,y1,y2)));
    for(let j=top;j<bottom;j++) for(let i=left;i<right;i++){
      const s=((i+.5-x)*(y2-y)-(j+.5-y)*(x2-x))/det;
      const t=((j+.5-y)*(x1-x)-(i+.5-x)*(y1-y))/det;
      if(s<0 || t<0 || s+t>1) continue;
      const u=vertices[k+2]*(1-s-t)+vertices[k+8]*s+vertices[k+14]*t-.5;
      const v=vertices[k+3]*(1-s-t)+vertices[k+9]*s+vertices[k+15]*t-.5;
      const ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy;
      const style=vertices[k+5]*(1-s-t)+vertices[k+11]*s+vertices[k+17]*t;
      const opacity=vertices[k+4]*(1-s-t)+vertices[k+10]*s+vertices[k+16]*t;
      let grey=0, alpha=0;
      for(let a=0;a<4;a++){
        const idx=((iy+(a>>1))*width+ix+(a&1))*4;
        const weight=(a&1?fx:1-fx)*(a&2?fy:1-fy)*tex[idx+3]/255*opacity;
        alpha+=weight; if(!black) grey+=weight*(style>0?167:Math.min(255,tex[idx]*(-style||1)));
      }
      const dest=((j+oy)*stride+i+ox)*4;
      for(let a=0;a<3;a++) dst[dest+a]=Math.round(dst[dest+a]*(1-alpha)+grey);
    }
  }
}
function sheet(name,cols,frames,w,h,scale,night=false,black=false,samples=2) {
  const width=w*cols,height=h*Math.ceil(frames.length/cols);
  if(frames.some(frame=>!frame.every(Number.isFinite))) throw Error("Non-finite vertex in "+name);
  const buf=Buffer.alloc(width*height*4,Buffer.from(night?[20,24,45,255]:[241,245,254,255]));
  // Supersample each cell independently. This previews fine lines at 1x
  // without claiming to emulate a particular driver's mip selection.
  const stride=w*samples;
  const cell=Buffer.alloc(stride*h*samples*4);
  frames.forEach((v,i)=>{
    cell.fill(Buffer.from(night?[20,24,45,255]:[241,245,254,255]));
    paint(v,cell,stride,0,0,stride,h*samples,scale*samples,black);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const k=((Math.floor(i/cols)*h+y)*width+i%cols*w+x)*4;
      for(let c=0;c<3;c++) {
        let total=0;
        for(let j=0;j<samples;j++) for(let l=0;l<samples;l++)
          total+=cell[((y*samples+j)*stride+x*samples+l)*4+c];
        buf[k+c]=Math.round(total/(samples*samples));
      }
    }
  });
  save(new URL(pass+"-"+name+".png",dir),width,height,buf);
}
const attacks=[];
for(const move of Object.values(MOVES)) for(const phase of ["w","h","t"]) {
  const f=new Figure(atlas); f.m.pose=move[phase]; f.m.face=1;
  attacks.push(f.draw());
}
sheet("don",5,[0,5].flatMap(first=>[0,1].flatMap(phase=>
  Array.from({length:5},(_,i)=>attacks[3*(first+i)+phase]))),320,222,.344);
sheet("bong",5,attacks.filter((_,i)=>i%3===1),316,244,.35,false,true);
function sequence(name,cols,times,events,night=false,scale=.51,w=386,h=320) {
  const f=new Figure(atlas);
  const frames=times.map(time=>{
    while(events.length && events[0][0]<=time) {
      const [at,type]=events.shift();
      f.step(at-f.m.now);
      if(type==="miss") f.m.miss(); else f.m.key(type==="space");
    }
    return f.step(time-f.m.now,night);
  });
  sheet(name,cols,frames,w,h,scale,night);
}
for(const wpm of [45,80,130]) {
  const gap=12000/wpm;
  sequence(String(wpm),4,Array.from({length:24},(_,i)=>2*gap-32+i*8),
    Array.from({length:8},(_,i)=>[i*gap]),false,.398,392,260);
}
sequence("choang",4,[0,68,90,145,230,305,420,505,610,740,865,1040],[[0,"miss"]],false,.51,396,270);
sequence("nghi",4,[620,800,970,1120,1290,1410,1550,2100,5600,6080,6200,6630],[[0]],true,.56,396,300);
sequence("rut",4,[0,12,24,36,48,56,64,76,92,106,122,145],[[0]],false,.406,398,300);
// Include the next release, so both sides of the turn are visible.
for(const wpm of [80,130]) {
  const gap=12000/wpm;
  sequence(wpm===80?"xoay":"xoay-130",4,Array.from({length:24},(_,i)=>4*gap-4+i*8),
    Array.from({length:7},(_,i)=>[i*gap]),false,.389,396,249);
}
sequence("thap",4,Array.from({length:12},(_,i)=>784+i*8),
  Array.from({length:6},(_,i)=>[i*150]),false,.45,396,218);
sequence("dung",4,[6700,6716,6732,6748,6764,6780,6796,6812],[[6700]],false,.408,400,285);
sequence("nhay",5,Array.from({length:15},(_,i)=>1770+i*20),
  Array.from({length:14},(_,i)=>[i*150]),false,.329,320,224);
sequence("da",5,Array.from({length:10},(_,i)=>1480+i*16),
  Array.from({length:11},(_,i)=>[i*150]),false,.345,320,205);
sequence("ket",5,Array.from({length:10},(_,i)=>290+i*16),[[0],[150],[300,"space"]],false,.326,320,222);
console.log("Rendered pass",pass);
