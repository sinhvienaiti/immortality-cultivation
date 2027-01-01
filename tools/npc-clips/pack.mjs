// Node 24 + ffmpeg/ffprobe. Run from the game root. No external JS modules.
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readdirSync, statSync, writeFileSync, renameSync, existsSync, readFileSync } from "node:fs";
import { join as path } from "node:path";
import { pipeline } from "node:stream/promises";
import { difference, join, matte, screen } from "./matte.mjs";

const [, , input = "/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/firefly-npc/goc",
  output = "public/assets/npc-clips", opaque = ""] = process.argv;
const ff = ["-v","error","-threads","2","-filter_threads","1"];
const raw = ["-f","rawvideo","-pix_fmt","rgb24"];
const probe = file => JSON.parse(execFileSync("ffprobe",["-v","error","-select_streams","v:0",
  "-show_entries","stream=width,height,nb_frames,r_frame_rate","-of","json",file])).streams[0];
async function* read(file,w,h,crop="") {
  const p=spawn("ffmpeg",[...ff,"-i",file,"-an","-vf",crop+"scale="+w+":"+h+":flags=lanczos",...raw,"-"],
    {stdio:["ignore","pipe","inherit"]});
  const done=once(p,"close");
  let buf=Buffer.allocUnsafe(3*w*h), offset=0;
  try {
    for await (const chunk of p.stdout) {
      for (let i=0;i<chunk.length;) {
        const size=Math.min(chunk.length-i,buf.length-offset);
        chunk.copy(buf,offset,i,i+size); offset+=size; i+=size;
        if (offset===buf.length) { yield buf; buf=Buffer.allocUnsafe(buf.length); offset=0; }
      }
    }
    if ((await done)[0] || offset) throw Error("Giải mã lỗi: "+file);
  } finally { if (p.exitCode===null) p.kill(); }
}

function poster(frame,w,h,file) {
  const rgba=Buffer.alloc(4*w*h);
  for(let i=0;i<w*h;i++) {
    const a=frame[3*(w*h+i)];
    rgba[4*i+3]=a;
    if(a<=5) { rgba[4*i+3]=0; continue; }
    if(a>=250) rgba[4*i+3]=255;
    for(let j=0;j<3;j++) rgba[4*i+j]=Math.min(255,Math.round(frame[3*i+j]*255/a));
  }
  execFileSync("ffmpeg",[...ff,"-y","-f","rawvideo","-s",w+"x"+h,"-pix_fmt","rgba","-i","-",
    "-frames:v","1","-c:v","png",file],{input:rgba});
}

async function pack(id, files, qp=id==="M5" ? 31 : 21) {
  const first=probe(files.a);
  // The counter and steps meet the right and bottom edges of the approved plates.
  // Remove empty green to keep the hair at display resolution.
  const plate=first.width===1920 && first.height===1080 && !opaque;
  const cropWidth=plate ? (id==="F1" ? 960 : 1344) : first.width;
  const crop=plate ? `crop=${cropWidth}:1080:${1920-cropWidth}:0,` : "";
  const scale=Math.min(1,1120/cropWidth,1080/first.height);
  const w=Math.floor(cropWidth*scale/4)*4, h=Math.floor(first.height*scale/4)*4;
  const folder=path(output,id);
  mkdirSync(folder,{recursive:true});
  const info={width:w,height:h,clips:{},joins:{}};
  const edges={}, bounds=[w,h,0,0];
  let anchor;
  const publish=[];
  for (const name of ["a","b","c","vui","o1","o2","o3","o4"]) {
    const file=files[name];
    if (!file) continue;
    const meta=probe(file), count=Number(meta.nb_frames);
    if (meta.width!==first.width || meta.height!==first.height || meta.r_frame_rate!=="24/1" ||
        !Number.isInteger(count) || count<16) throw Error("Cần cùng khung hình, 24 fps: "+file);
    const temp=path(folder,name+".part.mp4");
    const stats=info.clips[name]={frames:count};
    async function* frames() {
      let prior,index=0;
      for await (const rgb of read(file,w,h,crop)) {
        if (!index) stats.key=opaque ? null : screen(rgb,w);
        const frame=matte(rgb,w,h,stats.key,prior);
        prior=frame;
        if (!anchor) anchor=frame;
        if (!index) edges[name]={start:frame};
        if (index===count-1) edges[name].end=frame;
        const left=count-1-index;
        // Unify both ends, easing in from the master and out over six frames.
        yield left<6 ? join(frame,anchor,1-left/6)
          : name!=="a" && index<4 ? join(frame,anchor,1-index/4) : frame;
        index++;
      }
      if(index!==count) throw Error("Thiếu khung: "+file);
    }
    {
      const encoder=spawn("ffmpeg",[...ff,"-y",...raw,"-s",w+"x"+h*2,"-r","24","-i","-","-an",
        "-c:v","libx264","-threads","2","-preset","fast","-pix_fmt","yuv420p","-profile:v","main",
        "-bf","0","-refs","1","-qp",String(qp),"-force_key_frames","expr:eq(n,"+(count-1)+")",
        "-movflags","+faststart",temp],{stdio:["pipe","ignore","inherit"]});
      const done=once(encoder,"close");
      await pipeline(frames(),encoder.stdin);
      if((await done)[0]) throw Error("Nén lỗi: "+file);
      stats.bytes=statSync(temp).size; stats.qp=qp;
      // The shared endpoint must use the same quantizer for every clip.
      if (stats.bytes>2500000 && qp<34) return pack(id,files,qp+3);
    }
    if(stats.bytes>2500000) throw Error("Vượt 2,5 MB: "+file);
    let index=0, minArea=Infinity, maxArea=0, edgePixels=0, spill=0;
    for await (const frame of read(temp,w,h*2)) {
      if (!index++) {
        edges[name].decodedStart=frame;
        if(name==="a") {
          poster(frame,w,h,path(folder,"first.part.png"));
          publish.push(["first.part.png","first.png"]);
        }
      }
      edges[name].decodedEnd=frame;
      // Conservative union of every decoded silhouette (including reaction).
      let area=0;
      for(let i=0;i<w*h;i++) {
        const alpha=frame[3*(w*h+i)];
        if (alpha<=5) continue;
        area+=alpha>=250 ? 255 : alpha;
        if (alpha<245 && alpha>10 && stats.key) {
          edgePixels++;
          const r=frame[3*i], g=frame[3*i+1], b=frame[3*i+2];
          if ((stats.key[0]>128 ? Math.min(r,b)-g : g-Math.max(r,b))>16) spill++;
        }
        const x=i%w,y=Math.floor(i/w);
        bounds[0]=Math.min(bounds[0],x); bounds[1]=Math.min(bounds[1],y);
        bounds[2]=Math.max(bounds[2],x+1); bounds[3]=Math.max(bounds[3],y+1);
      }
      minArea=Math.min(minArea,area);
      maxArea=Math.max(maxArea,area);
    }
    stats.areaRangePct=+(100*(maxArea-minArea)/Math.max(1,maxArea)).toFixed(3);
    stats.spillPct=+(100*spill/Math.max(1,edgePixels)).toFixed(3);
    if(index!==count) throw Error("Mất khung sau nén: "+file);
    publish.push([name+".part.mp4",name+".mp4"]);
  }
  for(const [a,from] of Object.entries(edges)) for(const [b,to] of Object.entries(edges))
    info.joins[a+"-"+b]={before:difference(from.end,to.start),after:difference(from.decodedEnd,to.decodedStart)};
  if(bounds[0]>=bounds[2]) throw Error("Mặt nạ rỗng: "+id);
  // A bad input or size retry must not replace just part of a working set.
  for (const [src,dst] of publish) renameSync(path(folder,src),path(folder,dst));
  info.bounds=bounds;
  writeFileSync(path(folder,"metrics.json"),JSON.stringify(info,null,2)+"\n");
  console.log(id,info.clips,info.bounds);
  const clips=Object.keys(info.clips);
  const seconds=Object.fromEntries(clips.map(key=>[key,info.clips[key].frames/24]));
  return {width:w,height:h,bounds,clips,seconds};
}

const groups={};
if (opaque) groups.DEMO={a:opaque};
else for(const file of readdirSync(input).sort()) {
  const match=/^(f1|m5)-(a|b|c|v|vui|o[1-4])\.mp4$/i.exec(file);
  if(match && !/^(m5-o|f1-b)/i.test(file)) (groups[match[1].toUpperCase()]??={})[match[2].toLowerCase().replace(/^v$/,"vui")]=path(input,file);
}
const index=path(output,"index.json");
const actors=existsSync(index)?JSON.parse(readFileSync(index,"utf8")):{};
mkdirSync(output,{recursive:true});
if (!existsSync(index)) writeFileSync(index,"{}\n");
for(const [id,files] of Object.entries(groups)) {
  if (!files.a) { console.warn(id+": chờ đoạn a"); continue; }
  actors[id]=await pack(id,files);
  writeFileSync(index+".part",JSON.stringify(actors,null,2)+"\n");
  renameSync(index+".part",index);
}
