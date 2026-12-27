import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import { sleep } from "./capture-core.mjs";

// Stream JPEG frames directly to the encoder. No raw frame directory.
export async function recorder({send,reviewRoot,out,target: destination,outputFile=destination,intro=true}){
  const target=outputFile??join(reviewRoot,"owner-review/2026-12-16/tu-tien/ui-theme-a/theme-a.mp4");
  const fps=24;
  const encoder=spawn("ffmpeg",["-loglevel","error","-y","-f","image2pipe","-framerate",String(fps),
    "-vcodec","mjpeg","-i","-","-pix_fmt","yuv420p","-c:v","libx264","-threads","4","-preset","veryfast",
    "-crf","16","-maxrate","7M","-bufsize","9M","-movflags","+faststart",target],{stdio:["pipe","ignore","inherit"]});
  const done=once(encoder,"close"),chapters=[];
  let total=0;
  const mark=name=>{chapters.push({name,at:total/fps});console.log(name)};
  const write=async(frame,n)=>{
    for(let i=0;i<n;i++)if(!encoder.stdin.write(frame))await once(encoder.stdin,"drain");
    total+=n;
  };
  const still=(...args)=>execFileSync(process.env.ART_MAGICK??"magick",[...args,"-quality","96","jpg:-"],{maxBuffer:6000000});
  async function slate(title,subtitle) {
    mark(title);
    const art="public/assets/immortality-cultivation/ui/themes/lacquer/";
    await write(still(art+"panel.webp","-resize","1920x1080!","-background","#0b0f16","-alpha","remove",
      "(" ,art+"divider.webp","-resize","700x40!",")","-gravity","center","-composite",
      "-font","/System/Library/Fonts/Supplemental/Arial.ttf","-fill","#fffaf0","-pointsize","66","-annotate","+0-78",title,
      "-fill","#e9d6a6","-pointsize","36","-annotate","+0+70",subtitle),48);
  }
  if(intro&&!outputFile){
    await slate("Immortality Cultivation","Before UI-06    /    Archive stills");
    for(const name of ["pause","difficulty","keys","settings","hud","shop","win","loss","tinh"]) {
      mark("before-"+name);
      await write(still(join(reviewRoot,"captures/tu-tien/ui-xu05/after",name+"-1920-100.png")),36);
    }
    await slate("Lacquer & Gold","Theme A    /    UI-12    /    Keyboard tour");
  }
  return {
    async clip(name,seconds){
      mark(name);
      const count=Math.round(seconds*fps),start=performance.now();
      let sent=0,unique=0;
      while(sent<count) {
        const {data}=await send("Page.captureScreenshot",{format:"jpeg",quality:94,optimizeForSpeed:true,captureBeyondViewport:false});
        const next=Math.min(count,Math.max(sent+1,Math.round((performance.now()-start)*fps/1000)));
        await write(Buffer.from(data,"base64"),next-sent);
        sent=next;unique++;
        await sleep(Math.max(0,1000*sent/fps-(performance.now()-start)));
      }
      chapters.at(-1).shots=unique;
    },
    async close(){
      encoder.stdin.end();
      if((await done)[0]!==0)throw Error("ffmpeg failed");
      await writeFile(join(out,"chapters.json"),JSON.stringify(chapters,null,2));
    }
  };
}
