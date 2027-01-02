import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { read, root, save } from "./atlas.mjs";

import { airborne, legacy, strings, running } from "../../../src/scripture/swordsman/strings.js";

// --local builds a self-contained rehearsal next to the lab, leaving release art alone.
const output = new URL(process.argv.includes("--local") ? "./" : "../../../public/assets/scripture/swordsman/", import.meta.url);
const json = url => JSON.parse(readFileSync(url, "utf8"));
// Overrides are in original 512px cell coordinates, before trimming.
const edits = json(new URL("frames.meta.json", import.meta.url));
// Additional guard/tip pairs measured on the 3x Chrome overlays. Keep the
// original cell origin even for blades crossing a seam. Manual edits win.
const measured = {
  dam1:[[269,253],[403,197]], dam2:[[269,249],[418,223]],
  dam3:[[336,259],[487,251]], dam4:[[369,283],[497,292]],
  dam5:[[332,317],[487,371]], dam6:[[270,334],[411,427]],
  hat4:[[312,179],[388,26]], hat5:[[279,105],[218,-12]], hat6:[[254,96],[77,16]],
  xoay2:[[126,250],[-6,238]], xoay4:[[325,244],[483,234]],
  xoay5:[[306,330],[470,433]], xoay6:[[301,285],[468,234]],
  thap1:[[172,151],[59,26]], thap2:[[188,192],[194,28]],
  thap4:[[344,382],[490,410]], thap6:[[240,367],[58,437]],
  nhay1:[[230,432],[81,484]], nhay2:[[328,250],[428,114]],
  nhay3:[[324,177],[402,21]], nhay4:[[284,98],[90,43]],
  nhay5:[[321,361],[460,450]], nhay6:[[297,386],[471,414]],
  ket1:[[151,161],[49,22]], ket2:[[242,67],[12,69]],
  ket3:[[316,184],[398,9]], ket4:[[300,325],[424,410]],
  ket5:[[302,381],[434,460]], ket6:[[236,348],[54,475]],
  choang1:[[288,347],[475,430]], choang2:[[236,352],[330,485]],
  choang3:[[274,369],[455,449]], choang4:[[150,348],[49,478]],
  choang5:[[239,355],[402,472]], choang6:[[298,290],[441,136]],
  ccb1:[[396,251],[560,241]], ccb2:[[307,265],[464,259]], ccb3:[[347,244],[497,195]],
  ccb4:[[241,99],[94,3]], ccb5:[[309,319],[464,411]], ccb6:[[167,300],[19,329]],
  ccc1:[[316,166],[369,14]], ccc2:[[224,108],[17,47]], ccc3:[[325,210],[469,160]],
  ccc4:[[321,324],[460,407]], ccc5:[[333,214],[487,230]], ccc6:[[140,328],[-12,388]],
  ccd1:[[330,228],[450,125]], ccd2:[[295,150],[254,16]], ccd3:[[337,306],[494,324]],
  ccd4:[[184,181],[25,175]], ccd5:[[400,300],[561,318]], ccd6:[[300,198],[370,46]],
  // Sheathed poses use the scabbard end and guard.
  thien1:[[283,265],[68,417]], thien2:[[290,297],[91,412]],
  thien3:[[286,356],[83,437]], thien4:[[319,378],[183,382]],
  thien5:[[324,378],[188,382]], thien6:[[286,346],[90,423]],
};
const soles={
  hat1:[77,474],dam1:[164,491],nhay1:[199,489],
  nhay3:[218,402],nhay4:[264,385],choang4:[175,482],
  thien4:[234,485],thien5:[239,486],thien6:[112,482],
};
const hips={nhay3:[219,262],nhay4:[247,269]};
const W = 512;
const tiles = [];
const newSheets=new Set(Object.values(strings).flat().filter(s=>!s.wind).map(s=>s.sheet));
const fourth=new Set(["di","chay",...Object.keys(running),"nga","bat"]);
const names=[...legacy.map(s=>s.sheet),"choang","thien",...newSheets,...fourth];

// Find whole silhouettes before using the grid to name them. A sword can
// cross a seam in either direction. Coordinates stay relative to its own cell.
function extract({pixels:p,n,w,h}) {
  const rgba=Buffer.alloc(w*h*4);
  const bg = n*(2*w+2), green = p[bg+1]-p[bg];
  if (green < 90) throw Error("Expected a green backing");
  for (let i=0;i<w*h;i++) {
    const k=i*n, j=i*4;
    const a=Math.min(1, 1-(p[k+1]-p[k])/green);
    if (a < .06) continue;
    const v=Math.min(255, Math.round(p[k]/a));
    rgba.fill(v,j,j+3);
    rgba[j+3]=Math.round(255*a);
  }
  const labels=new Int32Array(w*h), queue=new Int32Array(w*h);
  const cells=Array(6).fill(null);
  let label=0;
  for(let i=0;i<w*h;i++) {
    if(labels[i] || !rgba[4*i+3]) continue;
    labels[i]=++label;
    queue[0]=i;
    let count=1, sumX=0, sumY=0, l=w, t=h, r=0, b=0;
    for(let head=0;head<count;head++) {
      const k=queue[head], x=k%w, y=Math.floor(k/w);
      l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
      sumX+=x; sumY+=y;
      for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++)
        for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++) {
          const j=v*w+u;
          if(!labels[j] && rgba[4*j+3]) {
            labels[j]=label;
            queue[count++]=j;
          }
        }
    }
    const ox=Math.floor(sumX/count/W)*W, oy=Math.floor(sumY/count/W)*W;
    const slot=(ox+oy*3)/W;
    if(count>(cells[slot]?.count ?? 0))
      cells[slot]={count,label,ox,oy,l:l-ox,r:r-ox,t:t-oy,b:b-oy};
  }
  return cells.map((cell,i)=>{
    if(!cell || cell.count<1000) throw Error("Missing silhouette "+i);
    const {l,r,t,b,ox,oy,label}=cell;
    const stride=r-l+1, data=Buffer.alloc(stride*(b-t+1)*4);
    const index=(x,y)=>4*((y-t)*stride+x-l);
    for(let y=t;y<=b;y++) for(let x=l;x<=r;x++) {
      const k=(oy+y)*w+ox+x;
      if(labels[k]===label) data.writeUInt32LE(rgba.readUInt32LE(4*k),index(x,y));
    }
    return {rgba:data,l,r,t,b,index};
  });
}

function sole({rgba,l,r,b,index}, guess) {
  // Search the rear sandal only. A low sword can extend below the other foot.
  const end=Math.min(Math.round((l+r)/2),guess+85);
  const solid=(x,y)=>rgba[index(x,y)+3]>128;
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

// Match the planted sandal, which alternates sides on the running sheets.
// A prone figure is supported by its body, not the raised rear sandal.
function support(cell,joints,id) {
  const {l,r,t,b,rgba,index}=cell;
  const side=joints.muiP[1]>joints.muiT[1] ? "P" : "T";
  const toe=joints["mui"+side], ankle=joints["matCa"+side];
  const guess=(toe[0]+ankle[0])/2;
  const prone=/^nga[234]$/.test(id);
  const left=Math.max(l,prone ? 130 : Math.floor(guess-70));
  const right=Math.min(r,prone ? 375 : Math.ceil(guess+70));
  for(let y=b;y>=t;y--) {
    let sum=0,count=0;
    for(let x=left;x<=right;x++) if(rgba[index(x,y)+3]>128) {
      sum+=x; count++;
    }
    if(count>=5) return [Math.round(sum/count),y+1];
  }
  return sole(cell,guess);
}

function measure(id, cell, name, i) {
  const fix=edits[id] ?? {};
  const guide=ext=>new URL((fourth.has(name)?"khung-4/":newSheets.has(name)?"khung-3/":"khung-2/")+id+ext,root);
  const joints=existsSync(guide(".json")) ? json(guide(".json")).khop : null;
  const hip=hips[id] ?? (joints ? [(joints.hongP[0]+joints.hongT[0])/2,joints.hongP[1]] : [220,330]);
  // Low blades, touching sandals and crossed legs need a measured anchor.
  const foot=soles[id] ?? (fourth.has(name) && joints ? support(cell,joints,id) : sole(cell,joints?.matCaP[0] ?? 150));
  let [grip,tip]=measured[id] ?? [];
  if (joints && !grip && existsSync(guide(".draw"))) {
    const [x,y,u,v]=readFileSync(guide(".draw"),"utf8").split(/\r?\n/)[0].match(/-?\d+/g).map(Number);
    const len=Math.hypot(u-x,v-y), dx=(u-x)/len, dy=(v-y)/len;
    // Slide the guide perpendicular to its axis to find a long, light blade.
    let best=0;
    for(let offset=-96;offset<=96;offset+=2) {
      let score=0, first=Infinity, last=0;
      for(let d=0;d<275;d++) {
        const px=Math.round(x+d*dx-offset*dy), py=Math.round(y+d*dy+offset*dx);
        if(px<cell.l || px>cell.r || py<cell.t || py>cell.b) continue;
        const k=cell.index(px,py);
        if(cell.rgba[k+3]<150 || cell.rgba[k]<=125) continue;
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
  if(!(fix.tip ?? tip) || !(fix.grip ?? grip)) throw Error("Missing blade guide for "+id);
  const width=edits.brims[name]?.[i] ?? edits.brims[name]?.[0];
  const scale=width ? edits.brims["chem-cheo"][0]/width : 1;
  return {foot,hip,air:airborne.includes(id),grip,tip,scale,...fix};
}

function tile(id, {rgba,l,t,r,b,index}, pins) {
  // A replacement painting can move the blade away from a hand-tuned pin.
  // Report it during packing, before opening the overlay in Chrome.
  for(const key of ["tip","grip",pins.air?"hip":"foot"]) {
    const [x,y]=pins[key];
    let found=false;
    for(let v=Math.max(t,Math.ceil(y-7));v<=Math.min(b,y+7) && !found;v++)
      for(let u=Math.max(l,Math.ceil(x-7));u<=Math.min(r,x+7);u++)
        if(rgba[index(u,v)+3]>128) { found=true; break; }
    if(!found) console.warn(id,key,"outside the silhouette",x,y);
  }
  const w=r-l+9,h=b-t+9;
  const data=Buffer.alloc(w*h*4);
  for(let y=t;y<=b;y++) {
    data.set(rgba.subarray(index(l,y),index(r+1,y)),4*((y-t+4)*w+4));
  }
  const local=([x,y])=>[x-l+4,y-t+4];
  const {foot,hip,air,grip,tip}=pins;
  // The kick strikes with the sandal, while the sword stays behind the body.
  // Retain both measured blade pins for inspection.
  const marks={scale:pins.scale,origin:[l-4,t-4],foot:local(foot),hip:local(hip),air,grip:local(grip),tip:local(tip)};
  if(pins.toe && pins.knee) {
    marks.sword={grip:marks.grip,tip:marks.tip};
    marks.grip=local(pins.knee);
    marks.tip=local(pins.toe);
  }
  tiles.push({id,data,w,h,marks});
}

const moves=[];
for (const name of names) {
  const url=new URL((name==="chem-cheo"?"lien-1/":fourth.has(name)?"bo-4/":newSheets.has(name)?"bo-3/":"bo-2/")+name+".png",root);
  if(!existsSync(url)) continue;
  const sheet=read(url);
  if(sheet.w!==1536 || sheet.h!==1024) throw Error(name+": expected 1536x1024");
  for(const [i,cell] of extract(sheet).entries()) {
    const id=name+(i+1);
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
// Fill the tightest existing shelf first. The older rows often have
// space for a narrow pose that would otherwise start another page.
function arrange() {
  const pages=[], cells={}, rows=[];
  const width=tiles.length<=16 ? 2048 : 4096;
  tiles.sort((a,b)=>b.h-a.h || b.w-a.w);
  for(const {id,w,h,marks} of tiles) {
    let row=rows.filter(r=>r.x+w<=width).sort((a,b)=>b.x-a.x)[0];
    if(!row) {
      const page=pages.findIndex(p=>p.height+h<=2048);
      const i=page<0 ? pages.length : page;
      const p=pages[i] ??= {file:i?"frames-"+(i+1)+".png":"frames.png",width,height:0};
      row={page:i,x:0,y:p.height};
      p.height+=h;
      rows.push(row);
    }
    cells[id]={page:row.page,x:row.x,y:row.y,w,h,...marks};
    row.x+=w;
  }
  for(const p of pages) p.height=2**Math.ceil(Math.log2(p.height));
  return {pages,cells};
}

let {pages,cells}=arrange();
if(pages.length>4) throw Error("More than four 4096x2048 pages");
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
