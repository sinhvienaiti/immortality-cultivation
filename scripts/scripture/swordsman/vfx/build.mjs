import { readFileSync,writeFileSync } from "node:fs"
import { root } from "../atlas.mjs"
import { dest,pack } from "./pack.mjs"

const map=pack(process.argv.includes("--preview"))
const src=name=>readFileSync(new URL(name,import.meta.url),"utf8")
const moduleText=name=>src("../../../../src/scripture/swordsman/"+name+".js")
  .replace(/^import .*$/gm,"").replace(/^export /gm,"")
const code=["target","sweep","batch","show"].map(name=>moduleText("vfx/"+name)).join("\n")
const actor=["motion","frames","stage"].map(moduleText).join("\n")
const frames=JSON.parse(readFileSync(new URL("frames.json",dest),"utf8"))
const pages=frames.pages.map(page=>readFileSync(new URL(page.file,dest)).toString("base64"))
const html=src("lab.html")
  .replace("/* CODE */",()=>code)
  .replace("/* MAP */",()=>JSON.stringify(map))
  .replace("/* VFX */",()=>readFileSync(new URL("vfx.png",dest)).toString("base64"))
  .replace("/* ACTOR */",()=>actor)
  .replace("/* FRAMES */",()=>JSON.stringify(frames))
  .replace("/* PAGES */",()=>JSON.stringify(pages))
new Function(html.split("<script>")[1].split("</script>")[0])
writeFileSync(new URL("vfx-thu.html",root),html)
console.log("vfx-thu.html",Buffer.byteLength(html))
