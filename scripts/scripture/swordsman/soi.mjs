import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { read, root, save } from "./atlas.mjs";
import { Figure } from "../../../src/scripture/swordsman/figure.js";
import { MOVES } from "../../../src/scripture/swordsman/motion.js";

const atlas = JSON.parse(readFileSync(new URL("manh/atlas.json",root)));
const {w:width,pixels:tex} = read(new URL("manh/atlas.png",root));
const dir = new URL(process.env.SOI_DIR ?? "soi/",root);
mkdirSync(dir,{recursive:true});
writeFileSync(new URL("ABOUT.md",dir),"purpose: Soi khớp và nhịp kiếm khách A1\nmade-by: Codex\ndoc: docs/scripture/BAO_CAO_CHUYEN_DONG.md\ndelete-when: Chủ dự án đã duyệt chuyển động\n");
const pass = process.argv[2] || "4";

// Barycentric rasterization, premultiplied bilinear filtering.
function paint(vertices, dst, stride, ox, oy, w,h,scale) {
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
      let grey=0, alpha=0;
      for(let a=0;a<4;a++){
        const idx=((iy+(a>>1))*width+ix+(a&1))*4;
        const weight=(a&1?fx:1-fx)*(a&2?fy:1-fy)*tex[idx+3]/255*vertices[k+4];
        alpha+=weight; grey+=weight*(vertices[k+5]?167:tex[idx]);
      }
      const dest=((j+oy)*stride+i+ox)*4;
      for(let a=0;a<3;a++) dst[dest+a]=Math.round(dst[dest+a]*(1-alpha)+grey);
    }
  }
}
function sheet(name,cols,frames,w,h,scale,night=false) {
  const width=w*cols,height=h*Math.ceil(frames.length/cols);
  const buf=Buffer.alloc(width*height*4,Buffer.from(night?[20,24,45,255]:[241,245,254,255]));
  frames.forEach((v,i)=>paint(v,buf,width,i%cols*w,Math.floor(i/cols)*h,w,h,scale));
  save(new URL(pass+"-"+name+".png",dir),width,height,buf);
}
const attacks=[];
for(const move of Object.values(MOVES)) for(const phase of ["w","h","t"]) {
  const f=new Figure(atlas); f.m.pose=move[phase]; f.m.face=1;
  attacks.push(f.draw());
}
for(let i=0;i<2;i++) sheet("don"+(i+1),3,attacks.slice(i*15,i*15+15),426,292,.46);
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
sequence("80",4,Array.from({length:24},(_,i)=>136+i*16),[[0],[150],[300],[450]],false,.43,378,260);
sequence("choang",4,[0,35,68,90,120,165,220,305,370,465,610,740],[[0,"miss"],[280,"miss"]],false,.58,396,270);
sequence("nghi",4,[620,800,970,1120,1290,1410,1550,2100,5600,6080,6200,6630],[[0]],true,.56,396,300);
sequence("rut",4,[0,12,24,36,48,56,64,76,92,106,122,145],[[0]],false,.51,398,300);
sequence("xoay",4,[506,540,554,572,601,614,628,642,656,670,692,718],[[0],[150],[300],[450],[600]],false,.51,400,313);
sequence("dung",4,[6700,6716,6732,6748,6764,6780,6796,6812],[[6700]],false,.56,400,345);
console.log("Rendered pass",pass);
