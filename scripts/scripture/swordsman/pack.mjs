import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { read, root, save } from "./atlas.mjs";

const output = new URL("../../../public/assets/scripture/swordsman/", import.meta.url);
const json = url => JSON.parse(readFileSync(url, "utf8"));
// Overrides are in original 512px cell coordinates, before trimming.
const edits = json(new URL("frames.meta.json", import.meta.url));
const W = 512;
const tiles = [];
const names = ["chem-cheo", "hat", "dam", "xoay", "thap", "nhay", "ket", "choang", "thien"];

function extract(sheet, i) {
  const { pixels: p, n, w } = sheet;
  const start = i%3*W + Math.floor(i/3)*W*w;
  const rgba = Buffer.alloc(W*W*4);
  const bg = n*(2*w+2), green = p[bg+1]-p[bg];
  if (green < 90) throw Error("Expected a green backing");
  let l=W, t=W, r=0, b=0;
  for (let y=0; y<W; y++) for (let x=0; x<W; x++) {
    const k=(start+y*w+x)*n, j=(y*W+x)*4;
    const a=Math.min(1, 1-(p[k+1]-p[k])/green);
    if (a < .06) continue;
    const v=Math.min(255, Math.round(p[k]/a));
    rgba.fill(v,j,j+3);
    rgba[j+3]=Math.round(255*a);
    if (a < .35) continue;
    l=Math.min(x,l); t=Math.min(y,t); r=Math.max(x,r); b=Math.max(y,b);
  }
  if (r<=l || b<=t) throw Error("Empty cell "+i);
  return {rgba,l:Math.max(0,l-1),t:Math.max(0,t-1),r:Math.min(W-1,r+1),b:Math.min(W-1,b+1)};
}

function sole({rgba,l,r,b}, guess) {
  // Search the rear sandal only. A low sword can extend below the other foot.
  const end=Math.min(Math.round((l+r)/2),guess+85);
  const solid=(x,y)=>rgba[4*(y*W+x)+3]>128;
  let bottom=b;
  for (;bottom>0;bottom--) {
    let count=0;
    for(let x=l;x<end;x++) if(solid(x,bottom)) count++;
    if(count>=5) break;
  }
  let left=end,right=l;
  for(let y=bottom-10;y<=bottom;y++) for(let x=l;x<end;x++) {
    if(solid(x,y)) { left=Math.min(left,x); right=Math.max(right,x); }
  }
  return [(left+right+1)/2,bottom+1];
}

function measure(id, cell, name, i) {
  const fix=edits[id] ?? {};
  const guide=ext=>new URL("khung-2/"+id+ext,root);
  const joints=existsSync(guide(".json")) ? json(guide(".json")).khop : null;
  const hip=joints ? [(joints.hongP[0]+joints.hongT[0])/2,joints.hongP[1]] : [220,330];
  const foot=sole(cell,joints?.matCaP[0] ?? 150);
  let grip=fix.grip, tip=fix.tip;
  if (joints) {
    const [x,y,u,v]=readFileSync(guide(".draw"),"utf8").split(/\r?\n/)[0].match(/-?\d+/g).map(Number);
    const len=Math.hypot(u-x,v-y), dx=(u-x)/len, dy=(v-y)/len;
    // Slide the guide perpendicular to its axis to find a long, light blade.
    let best=0;
    for(let offset=-96;offset<=96;offset+=2) {
      let score=0, first=Infinity, last=0;
      for(let d=0;d<275;d++) {
        const px=Math.round(x+d*dx-offset*dy), py=Math.round(y+d*dy+offset*dx);
        const k=4*(py*W+px);
        if(px<0 || px>=W || cell.rgba[k+3]<150 || !(cell.rgba[k]>125)) continue;
        if(d>65) score++;
        if(d<90 && d>8) first=Math.min(first,d);
        last=d;
      }
      score-=Math.abs(offset)*.16;
      if(score>best && last>95 && name!=="thien") {
        best=score;
        const at=d=>[Math.round(x+d*dx-offset*dy),Math.round(y+d*dy+offset*dx)];
        grip=fix.grip ?? at(Math.max(12,Number.isFinite(first)?first-5:last-158));
        tip=fix.tip ?? at(last);
      }
    }
    grip ??= [x,y]; tip ??= [u,v];
  }
  return {foot,hip,air:name==="nhay" && (i===2 || i===3),grip,tip,...fix};
}

function tile(id, {rgba,l,t,r,b}, pins) {
  const w=r-l+9,h=b-t+9;
  const data=Buffer.alloc(w*h*4);
  for(let y=t;y<=b;y++) {
    data.set(rgba.subarray(4*(y*W+l),4*(y*W+r+1)),4*((y-t+4)*w+4));
  }
  const local=([x,y])=>[x-l+4,y-t+4];
  const {foot,hip,air,grip,tip}=pins;
  tiles.push({id,data,w,h,marks:{origin:[l-4,t-4],foot:local(foot),hip:local(hip),air,grip:local(grip),tip:local(tip)}});
}

const moves=[];
for (const name of names) {
  const url=new URL((name==="chem-cheo"?"lien-1/":"bo-2/")+name+".png",root);
  if(!existsSync(url)) continue;
  const sheet=read(url);
  if(sheet.w!==1536 || sheet.h!==1024) throw Error(name+": expected 1536x1024");
  for(let i=0;i<6;i++) {
    const id=name+(i+1), cell=extract(sheet,i);
    tile(id,cell,measure(id,cell,name,i));
  }
  moves.push(name);
}
if(!moves.includes("chem-cheo")) throw Error("Missing lien-1/chem-cheo.png");
const paper=json(new URL("manh/atlas.json",root)).cells.paper;
const old=read(new URL("manh/atlas.png",root));
const data=Buffer.alloc(paper.w*paper.h*4);
for(let y=0;y<paper.h;y++) {
  const start=4*((paper.y+y)*old.w+paper.x);
  data.set(old.pixels.subarray(start,start+4*paper.w),4*y*paper.w);
}
tiles.push({id:"paper",data,w:paper.w,h:paper.h});

mkdirSync(output,{recursive:true});
const pages=[], cells={};
// Tallest first. Leave a full transparent gutter outside each sampled rect.
tiles.sort((a,b)=>b.h-a.h);
const width=tiles.length<=16 ? 2048 : 4096;
let page=0, x=0, y=0, row=0;
for(const {id,w,h,marks} of tiles) {
  if(x+w>width) { x=0; y+=row; row=0; }
  if(y+h>2048) { page++; x=y=row=0; }
  if(page>1) throw Error("More than two pages");
  cells[id]={page,x,y,w,h,...marks};
  x+=w; row=Math.max(row,h);
  pages[page]={file:page?"frames-2.png":"frames.png",width,height:2**Math.ceil(Math.log2(y+row))};
}
for(const [i,{file,width,height}] of pages.entries()) {
  const pixels=Buffer.alloc(width*height*4);
  for(const {id,data,w,h} of tiles) {
    const c=cells[id];
    if(c.page!==i) continue;
    for(let j=0;j<h;j++) pixels.set(data.subarray(j*w*4,(j+1)*w*4),4*((c.y+j)*width+c.x));
  }
  save(new URL(file,output),width,height,pixels);
}
writeFileSync(new URL("frames.json",output),JSON.stringify({pages,moves,cells},null,2)+"\n");
console.log(moves,pages);
