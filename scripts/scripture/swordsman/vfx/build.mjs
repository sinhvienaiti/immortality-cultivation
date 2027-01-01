import { readFileSync,writeFileSync } from "node:fs"
import { root } from "../atlas.mjs"
import { dest,pack } from "./pack.mjs"

const map=pack(process.argv.includes("--preview"))
const src=name=>readFileSync(new URL(name,import.meta.url),"utf8")
const code=["sweep","batch","show"].map(name=>src("../../../../src/scripture/swordsman/vfx/"+name+".js")
  .replace(/^import .*$/gm,"").replace(/^export /gm,"")).join("\n")
const html=src("lab.html")
  .replace("/* CODE */",()=>code)
  .replace("/* MAP */",()=>JSON.stringify(map))
  .replace("/* VFX */",()=>readFileSync(new URL("vfx.png",dest)).toString("base64"))
  .replace("/* HERO */",()=>readFileSync(new URL("lien-1/chem-cheo.png",root)).toString("base64"))
new Function(html.split("<script>")[1].split("</script>")[0])
writeFileSync(new URL("vfx-thu.html",root),html)
console.log("vfx-thu.html",Buffer.byteLength(html))
