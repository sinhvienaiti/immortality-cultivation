// node them-tranh.mjs <ảnh.png> <ô, vd vat-a/vat-1> [ảnh-soi.png]
// Thu về rộng 1536 như các tờ cũ, cắt thử, báo lỗi trước khi ghi vào kho. Ảnh gốc giữ nguyên.
import {mkdirSync} from "node:fs"
import {pathToFileURL} from "node:url"
import {read,root,save} from "../atlas.mjs"
import {sheetRows,splitSheet} from "./pack.mjs"

const [file,slot,proof]=process.argv.slice(2)
const rows=sheetRows(slot)
if(!rows) throw Error("Unknown sheet "+slot)
const src=read(pathToFileURL(file)), k=Math.max(1,src.w/1536)
const w=Math.round(src.w/k), h=Math.round(src.h/k), pixels=Buffer.alloc(w*h*4,255)
for(let y=0;y<h;y++) for(let x=0;x<w;x++){
  const sum=[0,0,0]
  let area=0
  for(let v=Math.floor(y*k);v<Math.min(src.h,(y+1)*k);v++) for(let u=Math.floor(x*k);u<Math.min(src.w,(x+1)*k);u++){
    const part=(Math.min(u+1,(x+1)*k)-Math.max(u,x*k))*(Math.min(v+1,(y+1)*k)-Math.max(v,y*k))
    for(let c=0;c<3;c++) sum[c]+=part*src.pixels[(v*src.w+u)*src.n+c]
    area+=part
  }
  for(let c=0;c<3;c++) pixels[(y*w+x)*4+c]=Math.round(sum[c]/area)
}
// Dấu của Gemini luôn cách góc 120 điểm ảnh, xem như phông. Đè lên hình thì để nguyên, hình đó không dùng.
const mx=w-120/k, my=h-120/k, mr=26/k
if(!rows.at(-1).endsWith("-") && !slot.includes("/nguoi-")) for(let y=Math.floor(my-mr);y<=my+mr;y++) for(let x=Math.floor(mx-mr);x<=mx+mr;x++) pixels.copy(pixels,(y*w+x)*4,(y*w+w-4)*4,(y*w+w-3)*4)
const parts=splitSheet({w,h,n:4,pixels},rows,slot)
for(const p of parts){
  const tone=[]
  let soft=0,solid=0
  for(let i=0;i<p.pixels.length;i+=4){
    const a=p.pixels[i+3]
    if(a===255){solid++;tone.push((p.pixels[i]*3+p.pixels[i+1]*6+p.pixels[i+2])/10)}
    else if(a) soft++
  }
  tone.sort((a,b)=>a-b)
  console.log(p.name.padEnd(12),p.w+"x"+p.h,"chan",p.foot.toFixed(2),"mep mem",(100*soft/(soft+solid)).toFixed(0)+"%",
    "tu",p.from.join(),"toi/giua/sang",[.1,.5,.95].map(q=>Math.round(tone[Math.floor(q*(tone.length-1))])).join("/"))
}
const out=new URL("../rung/"+slot+".png",root)
mkdirSync(new URL(".",out),{recursive:true})
save(out,w,h,pixels)
if(proof){
  // Từng vật trên nền rừng tối, phóng 1,5 lần, để thấy viền xanh và nét đứt.
  const cols=4, cw=560, ch=560, W=cols*cw, H=Math.ceil(parts.length/cols)*ch, board=Buffer.alloc(W*H*4,255)
  for(let i=0;i<W*H;i++){board[i*4]=27;board[i*4+1]=40;board[i*4+2]=58}
  parts.forEach((p,n)=>{
    const s=Math.min(1.5,540/p.w,540/p.h), ox=n%cols*cw+10, oy=Math.floor(n/cols)*ch+10
    for(let y=0;y<Math.floor(p.h*s);y++) for(let x=0;x<Math.floor(p.w*s);x++){
      const i=(Math.floor(y/s)*p.w+Math.floor(x/s))*4, j=((y+oy)*W+x+ox)*4, a=p.pixels[i+3]/255
      for(let c=0;c<3;c++) board[j+c]=Math.round(p.pixels[i+c]*a+board[j+c]*(1-a))
    }
  })
  save(pathToFileURL(proof),W,H,board)
}
