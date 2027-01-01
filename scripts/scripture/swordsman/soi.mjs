// node src/kit/tools/cdp-run.mjs scripts/scripture/swordsman/soi.mjs
// Return 3x crops in memory. SOI=hat or SOI=hat,chem-cheo for the join.
import { pathToFileURL } from "node:url";

function review(pair) {
  const [name,next]=pair.split(",");
  const canvas=document.createElement("canvas");
  canvas.style.cssText="position:fixed;left:0;top:0;width:1440px;height:612px";
  document.body.append(canvas);
  const actor=new Frames(atlas);
  const {gl,paint}=stage(canvas,pictures);
  const m=actor.m;
  const frames=next ? [name+5,name+6,...(name===next?[name+1]:[]),next+2,next+3,next+4] :
    Array.from({length:6},(_,i)=>name+(i+1));
  const crops=[];
  const w=740,h=600;
  let board,ctx;
  const begin=move=>{
    m.next=move;
    actor.key(move==="ket");
    actor.advance(0);
  };
  if(next) begin(name);
  for(const [i,id] of frames.entries()) {
    if(i%2===0) {
      board=document.createElement("canvas");
      board.width=w*Math.min(2,frames.length-i);
      board.height=h;
      ctx=board.getContext("2d");
      ctx.fillStyle="#f1f5fe"; ctx.fillRect(0,0,board.width,h);
    }
    if(next) {
      if(i===2) m.next=next;
      if(i===frames.length-2) begin(next);
      m.age=[m.follow,m.recover,...(name===next?[m.ready]:[]),m.bridge,0,m.contact][i];
    } else m.pose=()=>id;
    paint(actor,false);
    const s=canvas.width/1600;
    const left=w/2+15*s, base=h-22;
    const dx=i%2*w;
    ctx.drawImage(canvas,800*s-left,664*s-base,w,h,dx,0,w,h);
    if(!next) {
      const cell=atlas.cells[id];
      for(const [pin,color] of [["foot","red"],["grip","#00a8ff"],["tip","#ed0059"]]) {
        const [x,y]=m.transform(id).point(cell[pin]);
        ctx.beginPath(); ctx.arc(dx+left+x*s,base-y*s,3,0,2*Math.PI);
        ctx.fillStyle=color; ctx.fill();
      }
    }
    if(i%2===1 || i===frames.length-1) crops.push(board.toDataURL("image/jpeg",.91));
  }
  canvas.remove();
  return {crops,error:gl.getError(),scale:canvas.width/960};
}

export default async function(page) {
  await page.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  await page.viewport(1440,850,2);
  await page.goto(pathToFileURL("tmp/shots/scripture/kiem-khach/go-thu.html").href);
  await page.eval("Promise.all(pictures.map(p=>p.decode())).then(()=>true)");
  await page.eval("document.querySelector('#night').click()");
  for(const selector of ["#miss","#end","#rest","[data-wpm='130']","#slow"]) {
    await page.eval("document.querySelector("+JSON.stringify(selector)+").click()");
    await page.sleep(90);
  }
  return page.eval("("+review+")("+JSON.stringify(process.env.SOI ?? "chem-cheo")+")");
}
