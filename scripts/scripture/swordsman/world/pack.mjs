import {existsSync} from "node:fs"
import {crc32,deflateSync} from "node:zlib"
import {read} from "../atlas.mjs"
import {dest} from "../vfx/pack.mjs"
import {forestSheets,forestParts} from "../../../../src/scripture/swordsman/world/layers.js"
import {scenes,sceneParts} from "../../../../src/scripture/swordsman/world/scenes.js"

// "-": hình không dùng, vì dấu của Gemini nằm đè lên đó.
const objectSheets=[
  ["vat-a/vat-1","grass grass2 bush bush2","fern mushroom branch branch2","vine vine2 root log"],
  ["vat-a/vat-2","crow crow2 moth","spirit spirit2 saplingProp"],
  ["vat-a/manh-vo","grassBlade grassBlade2 grassBlade3 leaf leaf2 leaf3","twig twig2 twig3 chip chip2 chip3",
    "bark bark2 bark3 feather feather2 feather3","needle needle2 berry berry2 fiber fiber2"],
  ["vat-b/ke-cuop","thief1 thief2 thief3","thief4 thief5 -"],
  ["vat-b/ke-cuop-ngoai","thiefLook1 thiefLook2 thiefLook3","thiefLook4 thiefLook5 -"],
  ["vat-b/be-nang","win1 win2 win3","win4 win5 -"],
  ["vat-b/ke-cuop-vap","thiefTrip thiefSkid thiefPant1","thiefPant2 thiefDown -"],
  ["vat-b/quai-di","spiritGo1 spiritGo2 spiritGo3 spiritGo4","crowGo1 crowGo2 crowGo3 crowGo4","mothGo1 mothGo2 mothGo3 mothGo4","beeGo1 beeGo2 beeGo3 -"],
  ["vat-b/bay","snare snareGo snareUp snareHid","pit pitGo pitOpen pitHid","puff puffOpen puffHid -"],
  ["vat-b/ke-cuop-cuoi","thiefLaugh1 thiefLaugh2 thiefLaugh3","thiefLaugh4 thiefLaugh5 -"],
  ["vat-b/my-nhan-nem","thiefToss1 thiefToss2 thiefToss3","thiefToss4 thiefToss5 -"],
  ["vat-b/vat-pham","chest chestOpen coins","peach wine slipper","bundle bundleOpen -"]
]

export const sheetRows=slot=>[...scenes.flatMap(s=>s.sheets),...objectSheets].find(s=>s[0]===slot)?.slice(1)

// Đo màu phông ở hai biên rồi khôi phục RGB trước khi nhân alpha.
export function splitSheet({w,h,n,pixels},rows,file=""){
  const edge=[]
  for(let y=0;y<h;y+=3) for(const x of [0,w-1]){
    const i=(w*y+x)*n
    if(pixels[i+1]-pixels[i]>90) edge.push(i)
  }
  if(!edge.length) throw Error("No green margin")
  const [red,green,blue]=[0,1,2].map(c=>edge.map(i=>pixels[i+c]).sort((a,b)=>a-b)[edge.length>>1])
  const rgba=Buffer.alloc(w*h*4), labels=new Int32Array(w*h), queue=new Int32Array(w*h)
  for(let p=0;p<w*h;p++){
    const i=p*n,r=pixels[i],g=pixels[i+1],b=pixels[i+2]
    // Vàng kim cũng nhiều lục hơn lam: ở tờ vật phẩm chỉ phần lục trội hẳn mới là phông.
    const spill=file==="vat-b/vat-pham"?(g-Math.max(r,b))/(green-Math.max(red,blue)):(g-(r+b)/2)/(green-(red+blue)/2)
    let a=1-Math.max(0,spill)
    if(a<.09) continue
    if(a>.90) a=1
    const clean=(v,bg)=>Math.min(255,Math.max(0,Math.round((v-bg*(1-a))/a)))
    const j=p*4
    rgba[j]=clean(r,red); rgba[j+2]=clean(b,blue)
    rgba[j+1]=Math.min(clean(g,green),Math.max(rgba[j],rgba[j+2]))
    rgba[j+3]=Math.round(255*a)
  }
  const blobs=[]
  // Bỏ viền dính vào thân cây và tách hai cành chạm nhau trên bản gốc.
  if(file==="canh/ghost/cao-1"){
    for(let y=0;y<h;y++) rgba[(y+1)*w*4-1]=0
    rgba.fill(0,(h-1)*w*4)
  }
  if(file==="canh/ghost/cao-2") for(let y=0;y<h;y++){
    const v=y*1152/h
    const cut=v<267?1260:v<320?1150+(v-267)*.8:v<386?1191:v<565?1205:v<675?1148:1116
    for(let x=Math.ceil((cut-1.5)*w/1536);x<(cut+1.5)*w/1536;x++) rgba[(y*w+x)*4+3]=0
  }
  let count=0
  for(let p=0;p<w*h;p++){
    if(labels[p] || !rgba[p*4+3]) continue
    const id=++count
    let l=w,r=0,t=h,b=0,end=1,ink=0
    labels[p]=id; queue[0]=p
    for(let j=0;j<end;j++){
      const pos=queue[j],x=pos%w,y=pos/w|0
      ink+=rgba[pos*4+3]
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
      for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++)
        for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
          const k=v*w+u
          if(!labels[k] && rgba[k*4+3]){labels[k]=id;queue[end++]=k}
        }
    }
    // Dấu mờ của máy vẽ ở góc ảnh không phải là tranh.
    if(ink/end>110 && end>=Math.max(4,w*h*.000014)) blobs.push({id,l,r,t,b,area:end,x:(l+r)/2,y:(t+b)/2})
  }
  // Quả hoặc lá rời đi cùng vật gần nhất.
  let names=rows.map(row=>row.split(" ").map(x=>x.split("/")[0]))
  blobs.sort((a,b)=>b.area-a.area)
  // Ô "-" có khi trống hẳn: dấu mờ không đủ lớn để tính là một hình.
  const real=names.flat().filter(name=>name!=="-").length, all=names.flat().length
  if(real<all && !(blobs[all-1]?.area>=(blobs[real-1]?.area??0)/6)) names=names.map(row=>row.filter(name=>name!=="-"))
  const total=names.flat().length
  if(blobs.length<total) throw Error("Expected "+total+" separate subjects, found "+blobs.length)
  const main=blobs.slice(0,total).sort((a,b)=>a.y-b.y)
  const items=[]
  for(const row of names){
    const line=main.splice(0,row.length).sort((a,b)=>a.x-b.x)
    line.forEach((m,i)=>items.push({...m,name:row[i],ids:new Set([m.id])}))
  }
  for(const v of blobs.slice(total)){
    const dist=m=>Math.hypot(Math.max(0,m.l-v.x,v.x-m.r),Math.max(0,m.t-v.y,v.y-m.b))
    // Hai nửa cầu gãy cùng thuộc ô cuối.
    const bridge=file==="canh/ghost/rieng" && v.x>w/2 && v.y>h/2 && v.area>w*h*.005
    const m=bridge?items.at(-1):items.reduce((a,b)=>dist(a)<dist(b)?a:b)
    if(!bridge && dist(m)>Math.max(w,h)*.06) continue
    m.ids.add(v.id); m.l=Math.min(m.l,v.l); m.r=Math.max(m.r,v.r)
    m.t=Math.min(m.t,v.t); m.b=Math.max(m.b,v.b)
  }
  return items.filter(m=>m.name!=="-").map(m=>{
    const width=m.r-m.l+1,height=m.b-m.t+1, tile=Buffer.alloc(width*height*4)
    const feet=[]
    for(let x=0;x<width;x++){
      let bottom=0
      for(let y=0;y<height;y++){
        const p=(y+m.t)*w+x+m.l
        if(!m.ids.has(labels[p])) continue
        tile.writeUInt32LE(rgba.readUInt32LE(p*4),(y*width+x)*4)
        if(rgba[p*4+3]>=128) bottom=y+1
      }
      if(bottom) feet.push(bottom)
    }
    feet.sort((a,b)=>a-b)
    const foot=(feet[Math.floor(feet.length*.94)]||height)/height
    return {name:m.name,w:width,h:height,foot,from:[m.l,m.t],pixels:tile}
  })
}

// Như atlas.mjs nhưng giữ trong bộ nhớ để nhúng vào lab.
function png(w,h,pixels){
  const chunk=(type,bytes)=>{
    const raw=Buffer.concat([Buffer.from(type),bytes]), out=Buffer.alloc(raw.length+8)
    out.writeUInt32BE(bytes.length); raw.copy(out,4); out.writeUInt32BE(crc32(raw),raw.length+4)
    return out
  }
  const head=Buffer.alloc(13), stride=w*4, data=Buffer.alloc((stride+1)*h)
  head.writeUInt32BE(w); head.writeUInt32BE(h,4);head[8]=8;head[9]=6
  for(let y=0;y<h;y++) pixels.copy(data,y*(stride+1)+1,y*stride,(y+1)*stride)
  return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",head),
    chunk("IDAT",deflateSync(data)),chunk("IEND",Buffer.alloc(0))]).toString("base64")
}

// Lọc mềm ảnh bụi đã duyệt ngay trong atlas, không làm mờ từng khung.
function mistTile(base,r){
  const pad=30,w=r.w+2*pad,h=r.h+2*pad
  let a=new Float32Array(w*h), b=new Float32Array(w*h)
  for(let y=0;y<r.h;y++) for(let x=0;x<r.w;x++)
    a[(y+pad)*w+x+pad]=base.pixels[((y+r.y)*base.w+x+r.x)*4+3]
  for(let pass=0;pass<3;pass++) for(const step of [1,w]){
    for(let i=0;i<a.length;i++){
      let sum=0
      for(let j=-10;j<=10;j++) sum+=a[i+j*step]||0
      b[i]=sum/21
    }
    const prev=a;a=b;b=prev
  }
  const pixels=Buffer.alloc(w*h*4,255)
  for(let i=0;i<a.length;i++) pixels[i*4+3]=Math.round(a[i])
  return {name:"mist",w,h,pixels,foot:1}
}

// Vật để chém sáng hơn rừng một bậc và bớt ngả xanh, nét mực vẫn tối.
function lift({pixels}){
  const top=1-Math.exp(-1.5)
  for(let i=0;i<pixels.length;i+=4){
    const grey=pixels[i]*.3+pixels[i+1]*.59+pixels[i+2]*.11
    const warm=pixels[i]>pixels[i+2]+45 // than hồng giữ nguyên màu
    for(let c=0;c<3;c++){
      const v=warm?pixels[i+c]:pixels[i+c]*.55+grey*[.94,1,1.1][c]*.45
      pixels[i+c]=Math.min(255,Math.round(255*(1-Math.exp(-1.5*v/255))/top))
    }
  }
}

// Đoạn dây thẳng trong hình dây leo, xếp nối nhau để treo các cành.
function rope(vine){
  const [x,y,w,h]=[.26,.15,.121,.245].map((v,i)=>Math.round(v*(i%2?vine.h:vine.w)))
  const pixels=Buffer.alloc(w*h*4)
  for(let v=0;v<h;v++) vine.pixels.copy(pixels,v*w*4,((y+v)*vine.w+x)*4,((y+v)*vine.w+x+w)*4)
  return {name:"rope",w,h,foot:1,pixels}
}

// Cây vẽ tràn mép giấy có một cạnh thẳng đứng: cho cành tan dần, so le từng hàng.
function softSide(tile){
  const {w,h,pixels}=tile
  if(h<900) return tile
  for(const x0 of [1,w-2]){
    let cut=0
    for(let y=0;y<h;y++) if(pixels[(y*w+x0)*4+3]>140) cut++
    if(cut<h*.08) continue
    for(let y=0;y<h;y++){
      const reach=w*(.13+.035*Math.sin(y*.061)+.03*Math.sin(y*.023+2)+.02*Math.sin(y*.29))
      for(let d=0;d<reach;d++){
        const u=d/reach, i=(y*w+(x0===1?d:w-1-d))*4+3
        pixels[i]=Math.round(pixels[i]*u*u*(3-2*u))
      }
    }
  }
  return tile
}
// Mặt đường của dải đất: hàng đầu tiên gần như kín màu.
function surface({w,h,pixels}){
  for(let y=0;y<h;y++){
    let n=0
    for(let x=0;x<w;x++) if(pixels[(y*w+x)*4+3]>200) n++
    if(n>w*.9) return Math.round(y/h*1e3)/1e3
  }
  return 0
}
function renderPages(pages,map){
  return pages.map((page,i)=>{
    const width=Math.max(...page.tiles.map(t=>t.x+t.w)), height=page.height
    if(width>4096 || height>4096) throw Error("Oversize forest atlas")
    const pixels=Buffer.alloc(width*height*4)
    for(const {x,y,w,h,pixels:p} of page.tiles)
      for(let v=0;v<h;v++) p.copy(pixels,((y+v)*width+x)*4,v*w*4,(v+1)*w*4)
    if(!i && map){map.width=width;map.height=height}
    console.log("Page",i,width,height)
    return png(width,height,pixels)
  })
}
export function packWorld(dir,map){
  const base=read(new URL("vfx.png",dest))
  const props=[], scenery=[], absent=[]
  for(const [file,...rows] of [...forestSheets,...objectSheets]){
    const url=new URL(file+".png",dir)
    if(!existsSync(url)){absent.push(file);continue}
    try{
      const parts=splitSheet(read(url),rows,file)
      const target=file.startsWith("vat-")?props:scenery
      if(target===props && !/ke-cuop|nem|vat-pham/.test(file)) parts.forEach(lift)
      if(target===scenery) parts.forEach(softSide)
      target.push(...parts)
      console.log(file,parts.map(p=>p.name+" "+p.w+"×"+p.h+" @"+p.foot.toFixed(2)).join(", "))
    }catch(e){throw Error(file+": "+e.message)}
  }
  const preview=!scenery.length
  const vine=props.find(p=>p.name==="vine2")
  if(vine) props.push(rope(vine))
  // Vẫn nhận PNG rời, ưu tiên các tờ tranh mới.
  scenery.push(mistTile(base,map.cells.dust))
  const weather=["sky","moon","beast","flash"]
  for(const name of [...weather,"seed","sawdust","spore","smoke","crack","leaf","twig","berry","fiber","bark","feather"]){
    const url=new URL(name+".png",dir)
    if(!existsSync(url) || props.some(item=>item.name===name)) continue
    const part=read(url)
    if(part.n!==4) throw Error(name+" needs RGBA")
    const list=weather.includes(name)?scenery:props
    list.push({...part,name,foot:1})
  }
  console.log("Missing sheets:",absent)
  const pages=[{tiles:[{...base,x:0,y:0}],height:base.h,x:4,y:base.h+4}]
  const cells={}
  for(const list of [props,scenery]) for(const tile of list.sort((a,b)=>b.h-a.h)){
    let page=pages.at(-1)
    if(page.x+tile.w+4>4096){page.x=4;page.y=page.height+4}
    if(page.y+tile.h+4>4096){
      if(pages.length===2 || list===props) throw Error("Forest atlas overflow")
      page={tiles:[],height:0,x:4,y:4}
      pages.push(page)
    }
    const {x,y}=page, {w,h,name,foot}=tile
    const cell={x,y,w,h,foot,page:pages.length-1}
    if(list===props) map.cells[name]=cell
    else cells[name]=cell
    page.tiles.push({...tile,x,y})
    page.x+=w+4;page.height=Math.max(page.height,y+h+4)
  }
  // Khi chờ tranh chỉ thử bằng nét cọ và đèn từ vat/co, vat/den.
  if(preview){
    const sample={tree:["lamp","big"],plant:["paper","paper2","paper3"],crown:["silk"],soil:["ink","wind","silk"],landmark:["big"]}
    for(const [i,p] of forestParts.entries()){
      const group=sample[p.group]
      cells[p.id]={...map.cells[group[i%group.length]],foot:1}
    }
  }
  for(const name of ["dust","spark","ember","wind","crow","leaf","crow2"])
    if(map.cells[name]) cells[name]=map.cells[name]
  const images=renderPages(pages,map)
  const layout={cells,preview}
  map.world={images:Object.fromEntries(images.map((_,i)=>["sheet"+i,i?"forest-2.png":"vfx.png"])),layers:layout}
  return {images,layout,absent}
}

function sharedTiles(dir,map){
  const base=read(new URL("vfx.png",dest)), tiles=new Map()
  for(const name of ["sky","mist","moon","ember","spark","leaf","crow","crow2","petal"]){
    const r=map.cells[name], url=new URL(name+".png",dir)
    if(r && r.x+r.w<=base.w && r.y+r.h<=base.h){
      const {x,y,w,h}=r, pixels=Buffer.alloc(w*h*4)
      for(let v=0;v<h;v++){
        const start=((v+y)*base.w+x)*4
        base.pixels.copy(pixels,v*w*4,start,start+w*4)
      }
      tiles.set(name,{name,w,h,pixels,foot:1})
    }else if(existsSync(url)){
      const part=read(url)
      if(part.n!==4) throw Error(name+" needs RGBA")
      tiles.set(name,{...part,name,foot:1})
    }
  }
  // Bản vfx cũ chỉ có bụi. Thiếu trời và trăng thì để trống như rừng thông.
  if(!tiles.has("mist")) tiles.set("mist",mistTile(base,map.cells.dust))
  for(const [file,...rows] of objectSheets.slice(1,3)){
    const names=file.endsWith("vat-2")?["crow","crow2"]:["leaf"]
    if(names.every(k=>tiles.has(k))) continue
    for(const tile of splitSheet(read(new URL(file+".png",dir)),rows)){
      if(!names.includes(tile.name) || tiles.has(tile.name)) continue
      lift(tile)
      tiles.set(tile.name,tile)
    }
  }
  return [...tiles.values()]
}

export function packScene(dir,map,scene){
  if(scene.id==="pine") return packWorld(dir,map)
  const absent=scene.sheets.map(([file])=>file).filter(file=>!existsSync(new URL(file+".png",dir)))
  if(absent.some(file=>/\/(cao-1|thap|dat)$/.test(file))){
    console.log("Bỏ màn",scene.id,absent.join(", "))
    return null
  }
  const parts=sceneParts(scene), needed=new Set(parts.map(p=>p.file))
  const tiles=[]
  for(const [file,...rows] of [...scene.sheets,...forestSheets]){
    if(!needed.has(file) || absent.includes(file)) continue
    const url=new URL(file+".png",dir)
    if(!existsSync(url)) continue
    const names=new Map(parts.filter(p=>p.file===file).map(p=>[p.source??p.id,p.id]))
    try{
      for(const tile of splitSheet(read(url),rows,file))
        if(names.has(tile.name)) tiles.push({...softSide(tile),name:names.get(tile.name)})
    }catch(e){throw Error(file+": "+e.message)}
  }
  const common=sharedTiles(dir,map), cells={}, pages=[]
  function place(page,tile){
    const {w,h,name,foot}=tile
    if(page.x+w+4>4096){page.x=4;page.y=page.height+4}
    const {x,y}=page
    if(w+8>4096 || y+h+4>4096) return false
    cells[name]??={x,y,w,h,foot,page:pages.length-1,...name.startsWith("soil")?{top:surface(tile)}:{}}
    page.tiles.push({...tile,x,y})
    page.x+=w+4
    page.height=Math.max(page.height,y+h+4)
    return true
  }
  function newPage(){
    const page={tiles:[],height:0,x:4,y:4}
    pages.push(page)
    for(const tile of common) if(!place(page,tile)) throw Error("Shared atlas overflow")
    page.x=4;page.y=page.height+4
    return page
  }
  let page=newPage()
  for(const tile of tiles.sort((a,b)=>b.h-a.h)){
    if(place(page,tile)) continue
    if(pages.length===2 || !place(page=newPage(),tile)) throw Error("Scene atlas overflow: "+scene.id)
  }
  return {layout:{cells},images:renderPages(pages),absent}
}
