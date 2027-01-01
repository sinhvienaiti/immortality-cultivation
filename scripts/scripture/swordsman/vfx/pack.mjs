import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { root, read, save } from "../atlas.mjs"

import { defaultTarget } from "../../../../src/scripture/swordsman/vfx/target.js"
import { Motion } from "../../../../src/scripture/swordsman/motion.js"

export const dest=new URL("../../../../public/assets/scripture/swordsman/",import.meta.url)
const source=name=>new URL(name,root)
const limit=x=>Math.min(1,Math.max(0,x))

// Giữ giá trị xám thẳng, nhân alpha khi trộn hình trong shader.
function key(img){
  const {w,h,n,pixels:p}=img, rgba=Buffer.alloc(w*h*4)
  const values=[]
  for(let y=0;y<h;y+=7) for(const x of [1,w-2]){
    const i=(y*w+x)*n
    values.push(p[i+1]-p[i])
  }
  const bg=values.sort((a,b)=>a-b)[values.length>>1]
  if(bg<100) throw Error("Expected green backing")
  for(let i=0,j=0;i<p.length;i+=n,j+=4){
    let a=limit(1-(p[i+1]-p[i])/bg)
    if(a<.055) continue
    if(a>.945) a=1
    const grey=Math.min(255,Math.round(p[i]/a))
    rgba[j]=rgba[j+1]=rgba[j+2]=grey
    rgba[j+3]=Math.round(255*a)
  }
  return {w,h,pixels:rgba}
}

function bounds(img,x,y,r,b){
  let left=r,right=x,top=b,bottom=y
  for(let j=y;j<b;j++) for(let i=x;i<r;i++){
    if(img.pixels[(j*img.w+i)*4+3]<126) continue
    left=Math.min(left,i); top=Math.min(top,j)
    right=Math.max(right,i+1); bottom=Math.max(bottom,j+1)
  }
  if(right<=left || bottom<=top) throw Error("Empty art cell")
  return [left,top,right,bottom]
}
function bands(img,byY,from,to){
  const groups=[]
  for(let i=0;i<(byY?img.h:img.w);i++){
    let count=0
    for(let j=from;j<to;j++){
      const k=byY?i*img.w+j:j*img.w+i
      if(img.pixels[4*k+3]>110) count++
    }
    if(!count) continue
    const last=groups.at(-1)
    if(!last || i-last[1]>(byY?5:1)) groups.push([i,i+1])
    else last[1]=i+1
  }
  return groups.filter(([l,r])=>r-l>=8)
}
// Làn A có thể bắt đầu path ở thế 3. Chỉ bổ sung thế 2 khi khớp
// mũi kiếm đầu tiên, để không nối nhầm một đường mới hay đường đã đủ.
function starts(){
  const file=new URL("frames.json",dest)
  if(!existsSync(file)) return []
  const atlas=JSON.parse(readFileSync(file,"utf8")), motion=new Motion(atlas)
  return motion.moves.map(move=>{
    motion.next=move
    motion.key(false)
    const id=move+2, cell=atlas.cells[id]
    const {point}=motion.transform(id,motion.ready)
    const next=motion.transform(move+3,0).point(atlas.cells[move+3].tip)
    // path nội suy giữa các hình, còn người giữ nguyên hình tới lần đổi
    // thế. Đo từng hình riêng để không nội suy qua bước nhảy của mũi kiếm.
    const track=[]
    const cuts=move==="nhay"?[0,.48,1]:[0,1]
    for(let i=1;i<cuts.length;i++){
      motion.age=cuts[i-1]*motion.contact
      const frame=motion.pose(), blade=atlas.cells[frame]
      for(let j=0;j<=4;j++){
        const u=cuts[i-1]+(cuts[i]-cuts[i-1])*j/4
        const pose=motion.transform(frame,u*motion.contact)
        track.push(u,...[...pose.point(blade.tip),...pose.point(blade.grip)].map(x=>+x.toFixed(3)))
      }
    }
    return {move,tip:point(cell.tip),grip:point(cell.grip),next,track}
  })
}
export function pack(preview=false){
  const tiles=new Map(), missing=[],sources={}
  function add(name,img,box,scale=1,meta={}){
    const [x,y,r,b]=box,w=Math.ceil((r-x)/scale),h=Math.ceil((b-y)/scale)
    const tile=Buffer.alloc(w*h*4)
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){
      let alpha=0,grey=0
      for(let v=y+j*scale;v<Math.min(b,y+(j+1)*scale);v++)
        for(let u=x+i*scale;u<Math.min(r,x+(i+1)*scale);u++){
          const k=(v*img.w+u)*4,a=img.pixels[k+3]
          alpha+=a; grey+=a*img.pixels[k]
        }
      const k=(j*w+i)*4
      if(alpha) tile.fill(Math.round(grey/alpha),k,k+3)
      tile[k+3]=Math.round(alpha/(scale*scale))
    }
    tiles.set(name,{w,h,tile,meta})
  }
  const old=read(source("manh/atlas.png"))
  const marks=JSON.parse(readFileSync(source("manh/atlas.json"),"utf8")).cells
  for(const [name,original] of Object.entries({ink:"ink",wind:"fine",silk:"ink",spark:"fine",[defaultTarget.chips[0]]:"paper",dust:"dust"})){
    const {x,y,w,h}=marks[original]
    add(name,old,[x,y,x+w,y+h])
  }
  for(const name of ["co",defaultTarget.sheet,"lua","binh"]){
    let path="vat/"+name+".png"
    if(!existsSync(source(path))){
      missing.push(name)
      if(!preview) continue
      path="vat/thu-"+name+"-"+(name===defaultTarget.sheet?defaultTarget.preview:1)+".png"
      if(!existsSync(source(path))) continue
    }
    const img=key(read(source(path))),{w,h}=img
    sources[name]=path
    if(name==="co"){
      const rows=bands(img,true,0,w)
      if(rows.length<4) throw Error("Brush gutters "+JSON.stringify(rows))
      for(const [i,id] of ["ink","wind","silk"].entries()){
        const [y,b]=rows[i]
        add(id,img,bounds(img,0,y,w,b),2)
      }
      const y=rows[3][0], parts=bands(img,false,y,h)
      const ids=["spark","spark2","spark3","paper","paper2","paper3","ember","ember2","dust","flare"]
      if(parts.length!==10) console.warn("Brush items",parts)
      for(const [i,[l,r]] of parts.entries()) if(ids[i]) add(ids[i],img,bounds(img,l,y,r,h),2)
    }
    if(name===defaultTarget.sheet){
      for(const [j,id] of [defaultTarget.small.cell,defaultTarget.large.cell].entries())
        add(id,img,bounds(img,0,j*h/2,w/3|0,(j+1)*h/2),2)
    }
    if(name==="lua"){
      for(let i=0;i<8;i++){
        const x=i%4*w/4,y=(i>>2)*h/2
        add("fire"+i,img,[x,y,x+w/4,y+h/2],2)
      }
    }
    if(name==="binh"){
      const box=bounds(img,0,0,w,h)
      const [l,y,r,b]=box
      const [a,,c]=bounds(img,l,y,r,y+Math.ceil(.066*(b-y)))
      add("jar",img,box,2,{lip:.043,center:((a+c)/2-l)/(r-l)})
    }
  }
  const width=2048,cells={},pad=6
  let x=pad,y=pad,row=0
  for(const [name,{w,h,meta}] of [...tiles].sort((a,b)=>b[1].h-a[1].h)){
    if(x+w+pad>width){x=pad;y+=row+pad;row=0}
    if(w+2*pad>width) throw Error("Atlas overflow")
    cells[name]={x,y,w,h,...meta}
    x+=w+pad;row=Math.max(row,h)
  }
  const height=y+row+pad,pixels=Buffer.alloc(width*height*4)
  for(const [name,{tile}] of tiles){
    const {x,y,w,h}=cells[name]
    for(let j=0;j<h;j++) pixels.set(tile.subarray(j*w*4,(j+1)*w*4),((y+j)*width+x)*4)
  }
  const map={width,height,cells,missing,sources,starts:starts()}
  mkdirSync(dest,{recursive:true})
  save(new URL("vfx.png",dest),width,height,pixels)
  writeFileSync(new URL("vfx.json",dest),JSON.stringify(map,null,2)+"\n")
  console.log(width,height,Object.keys(cells).length,"missing:",missing)
  return map
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) pack(process.argv.includes("--preview"))
