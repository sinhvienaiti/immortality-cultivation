// node src/kit/tools/cdp-run.mjs scripts/scripture/swordsman/soi.mjs
// Return 3x crops in memory. SOI=hat or SOI=hat,chem-cheo for the join.
import { pathToFileURL } from "node:url";

function review(pair) {
  const [name,next,mode]=pair.split(",");
  const join=mode==="join";
  const canvas=document.createElement("canvas");
  canvas.style.cssText="position:fixed;left:0;top:0;width:1440px;height:612px";
  document.body.append(canvas);
  const actor=new Frames(atlas);
  const {gl,paint}=stage(canvas,pictures);
  const m=actor.m;
  const crops=[];
  const w=join ? 622 : 740,h=join ? 524 : name==="nhay" || next==="nhay" ? 780 : 600;
  let board,ctx;
  const begin=move=>{
    m.next=move;
    actor.key(move==="ket");
    actor.advance(0);
  };
  if(next) {
    begin(name);
    m.next=next;
    m.age=m.ready;
  }
  const bridge=next && m.pose()!==next+3;
  const times=next ? [m.follow,m.recover,...(bridge?[m.ready]:[]),m.ready+16,0,m.contact] : [];
  const frames=join ? [name+6,next+3] : next ? times : Array.from({length:6},(_,i)=>name+(i+1));
  for(const [i,id] of frames.entries()) {
    if(i%2===0) {
      board=document.createElement("canvas");
      board.width=w*Math.min(2,frames.length-i);
      board.height=h;
      ctx=board.getContext("2d");
      ctx.fillStyle="#f1f5fe"; ctx.fillRect(0,0,board.width,h);
    }
    if(join) {
      m.age=i===0 ? m.ready-1 : m.ready;
    } else if(next) {
      if(i===frames.length-2) begin(next);
      m.age=i===frames.length-1 ? m.contact : times[i];
    } else {
      m.pose=()=>id;
      // Preview air poses at takeoff and apex, with the live hip pivot.
      m.contact=26;
      m.age=id==="nhay4" ? m.contact*.48 : id==="thien4" ? 5975 : 0;
    }
    paint(actor,false);
    const s=canvas.width/1600;
    // Keep both ends of a trailing blade in view, even on a long stride.
    const cell=atlas.cells[id];
    const center=!next && m.transform(id).point([cell.w/2,cell.h/2])[0];
    const left=join ? 368 : w/2+(next ? 15 : -center)*s, base=h-22;
    const dx=i%2*w;
    ctx.drawImage(canvas,800*s-left,664*s-base,w,h,dx,0,w,h);
    if(!next) {
      const cell=atlas.cells[id];
      for(const [pin,color] of [[cell.air?"hip":"foot","red"],["grip","#00a8ff"],["tip","#ed0059"]]) {
        const [x,y]=m.transform(id).point(cell[pin]);
        ctx.beginPath(); ctx.arc(dx+left+x*s,base-y*s,3,0,2*Math.PI);
        ctx.fillStyle=color; ctx.fill();
      }
    }
    if(i%2===1 || i===frames.length-1) crops.push(board.toDataURL("image/jpeg",.91));
  }
  canvas.remove();
  const error=gl.getError();
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return {crops,error,scale:canvas.width/960};
}

export default async function(page) {
  await page.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  await page.viewport(1440,850,2);
  const url=process.env.LOCAL ? new URL("go-thu.html",import.meta.url) : pathToFileURL("tmp/shots/scripture/kiem-khach/go-thu.html");
  await page.goto(url.href);
  await page.eval("Promise.all(pictures.map(p=>p.decode())).then(()=>true)");
  if(process.env.SOI==="combos") {
    return page.eval(`(async()=>{
      const select=document.getElementById("combo"), loop=document.getElementById("loop");
      const inspect=document.getElementById("inspect"), status=document.getElementById("status");
      const rows=[];
      for(const option of [...select.options].slice(1)) {
        select.value=option.value;
        select.dispatchEvent(new Event("change"));
        if(inspect.getAttribute("aria-expanded")!=="true") inspect.click();
        const board=document.querySelector("#review canvas");
        const ctx=board.getContext("2d");
        const w=board.width/strings[option.value].length;
        const ink=strings[option.value].flatMap((s,i)=>[s.hit,...s.back].map((id,j)=>{
          const bytes=ctx.getImageData(i*w,j*760,w,760).data;
          let count=0;
          for(let k=0;k<bytes.length;k+=4) if(bytes[k]<140 && bytes[k+1]<140) count++;
          if(count<4000) throw Error(id+" missing ink: "+count);
          return count;
        }));
        rows.push({name:option.value,frames:ink.length,min:Math.min(...ink)});
      }
      if(!rows.length) throw Error("No combos");
      inspect.click();
      select.value=select.options[1].value; select.dispatchEvent(new Event("change"));
      loop.click();
      await new Promise(resolve=>setTimeout(resolve,520));
      const playing=status.textContent;
      select.value=""; select.dispatchEvent(new Event("change"));
      await new Promise(resolve=>setTimeout(resolve,380));
      loop.click();
      return {rows,playing,random:select.value==="",stopped:loop.getAttribute("aria-pressed")==="false"};
    })()`);
  }
  await page.eval("document.querySelector('#night').click()");
  for(const selector of ["#miss","#end","#rest","[data-wpm='130']","#slow"]) {
    await page.eval("document.querySelector("+JSON.stringify(selector)+").click()");
    await page.sleep(90);
  }
  const pairs=(process.env.SOI ?? "chem-cheo").split(";");
  const results=[];
  for(const pair of pairs) {
    const call="("+review+")("+JSON.stringify(pair)+")";
    results.push(await page.eval(!process.env.COMPACT ? call : `(async()=>{
      const result=${call};
      const board=document.createElement("canvas");
      board.width=740;
      board.height=900;
      const ctx=board.getContext("2d");
      for(const [i,src] of result.crops.entries()) {
        const img=new Image();
        img.src=src;
        await img.decode();
        ctx.drawImage(img,0,300*i,740,300);
      }
      return {error:result.error,crops:[board.toDataURL("image/jpeg",.92)]};
    })()`));
  }
  return results.length===1 ? results[0] : results;
}
