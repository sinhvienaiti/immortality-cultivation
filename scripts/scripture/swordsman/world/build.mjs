import {readFileSync,writeFileSync,readdirSync,existsSync} from "node:fs"
import {root} from "../atlas.mjs"
import {dest,starts} from "../vfx/pack.mjs"

const dir=new URL("../rung/",root)
const read=(url)=>readFileSync(url,"utf8")
const data=url=>readFileSync(url).toString("base64")
const moduleText=name=>read(new URL("../../../../src/scripture/swordsman/"+name+".js",import.meta.url))
  .replace(/^import .*$/gm,"").replace(/^export /gm,"")
const actor=["pace","strings","motion","frames","stage"].map(moduleText).join("\n")
const code=["vfx/target","world/layers","world/scroll","world/cut","world/props","world/burst",
  "vfx/sweep","vfx/batch","vfx/show"].map(moduleText).join("\n")
const map=JSON.parse(read(new URL("vfx.json",dest)))
for(const key of ["co","den"]){
  if(map.sources[key]!=="vat/"+key+".png" || !existsSync(new URL(map.sources[key],root)))
    throw Error("Check VFX source "+key)
}
const local=new URL("../",import.meta.url)
const framesAt=existsSync(new URL("frames.json",local))?local:dest
const frames=JSON.parse(read(new URL("frames.json",framesAt)))
map.starts=starts(framesAt)
const pages=frames.pages.map(p=>data(new URL(p.file,framesAt)))
const files=readdirSync(dir).filter(f=>/^rung-.*\.png$/i.test(f)).sort((a,b)=>Number(a.includes("thu"))-Number(b.includes("thu")))
const scenes=Object.fromEntries(files.map(f=>[f,data(new URL(f,dir))]))
const sprites=Object.fromEntries(readdirSync(dir)
  .filter(f=>/^[a-z]+[2-4]?\.png$/.test(f))
  .map(f=>[f.slice(0,-4),data(new URL(f,dir))]))
const html=read(new URL("lab.html",import.meta.url))
  .replace("/* ACTOR */",()=>actor)
  .replace("/* CODE */",()=>code)
  .replace("/* DATA */",()=>JSON.stringify({map,frames,pages,scenes,sprites,atlas:data(new URL("vfx.png",dest))}))
new Function(html.split("<script>")[1].split("</script>")[0])
writeFileSync(new URL("rung-thu.html",dir),html)
console.log(files,frames.pages.length,frames.moves.includes("bat"),html.length)
