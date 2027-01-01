import {readFileSync,writeFileSync,existsSync,mkdirSync} from "node:fs"
import {root} from "../atlas.mjs"
import {dest,starts} from "../vfx/pack.mjs"
import {diversity} from "./check.mjs"
import {packWorld} from "./pack.mjs"

const dir=new URL("../rung/",root)
const read=(url)=>readFileSync(url,"utf8")
const data=url=>readFileSync(url).toString("base64")
const moduleText=name=>read(new URL("../../../../src/scripture/swordsman/"+name+".js",import.meta.url))
  .replace(/^import .*$/gm,"").replace(/^export /gm,"")
const actor=["pace","strings","motion","frames","stage"].map(moduleText).join("\n")
const code=["vfx/target","world/layers","world/forest","world/scroll","world/cut","world/props","world/chase","world/burst",
  "vfx/sweep","vfx/batch","vfx/show"].map(moduleText).join("\n")
const map=JSON.parse(read(new URL("vfx.json",dest)))
for(const key of ["co","den"]){
  if(map.sources[key]!=="vat/"+key+".png" || !existsSync(new URL(map.sources[key],root)))
    throw Error("Check VFX source "+key)
}
const local=new URL("../",import.meta.url)
const framesAt=!process.argv.includes("--public") && existsSync(new URL("frames.json",local))?local:dest
const frames=JSON.parse(read(new URL("frames.json",framesAt)))
map.starts=starts(framesAt)
const pages=frames.pages.map(p=>data(new URL(p.file,framesAt)))
const world=packWorld(dir,map)
if(process.argv.includes("--measure")) diversity(world.layout.cells)
// Xuất gói cho làn ghép, không ghi vào public và không xuất ảnh thử.
if(process.argv.includes("--assets")){
  if(world.absent.length) throw Error("Incomplete forest: "+world.absent.join(", "))
  const out=new URL("assets/",import.meta.url)
  mkdirSync(out,{recursive:true})
  for(const [i,img] of world.images.entries()){
    writeFileSync(new URL(map.world.images["sheet"+i],out),Buffer.from(img,"base64"))
  }
  writeFileSync(new URL("vfx.json",out),JSON.stringify(map,null,2)+"\n")
}
// Gói cho trang gõ: tên riêng, để ảnh gốc vfx.png còn nguyên cho lần gói sau.
if(process.argv.includes("--public")){
  for(const [i,img] of world.images.entries()){
    const name=i?"world-2.png":"world.png"
    writeFileSync(new URL(name,dest),Buffer.from(img,"base64"))
    map.world.images["sheet"+i]=name
  }
  writeFileSync(new URL("world.json",dest),JSON.stringify(map)+"\n")
  console.log("public: world.json, missing",world.absent.length)
}
const html=read(new URL("lab.html",import.meta.url))
  .replace("/* ACTOR */",()=>actor)
  .replace("/* CODE */",()=>code)
  .replace("/* DATA */",()=>JSON.stringify({map,frames,pages,world}))
new Function(html.split("<script>")[1].split("</script>")[0])
writeFileSync(new URL("rung-thu.html",dir),html)
console.log("rung-thu.html",frames.pages.length,frames.moves.includes("bat"),html.length)
