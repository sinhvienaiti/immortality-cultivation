import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { root } from "./atlas.mjs";

const source = name => readFileSync(new URL(name,import.meta.url),"utf8");
const css=source("../../../src/scripture/ui/style.css");
const theme=css.slice(0,css.indexOf(".sa[data-font")).concat(
  ".sa *, .sa *::before {box-sizing:border-box} .sa :is(h1,p){margin:0}",
  css.match(/^\.sa button[^\n]+/gm).slice(0,3).join("\n"));
const modules=["pace.js","strings.js","motion.js","frames.js","stage.js"].map(file=>
  source("../../../src/scripture/swordsman/"+file).replace(/^import .*;\r?$/gm,"").replace(/^export /gm,"")).join("\n");
const local=process.argv.includes("--local");
const assets=new URL(local ? "./" : "../../../public/assets/scripture/swordsman/",import.meta.url);
const manifest=new URL("frames.json",assets);
const atlas=existsSync(manifest) ? JSON.parse(readFileSync(manifest)) : null;
const images=atlas?.pages.every(({file})=>existsSync(new URL(file,assets)))
  ? atlas.pages.map(({file})=>readFileSync(new URL(file,assets)).toString("base64")) : [];
const html=source("lab.html")
  .replace("/* THEME */",()=>theme)
  .replace("/* MODULES */",()=>modules)
  .replace("/* ATLAS */",()=>JSON.stringify(atlas))
  .replace("/* PNG */",()=>JSON.stringify(images));
new Function(html.split("<script>")[1].split("</script>")[0]);
const page=process.env.PAGE ?? "go-thu.html";
writeFileSync(new URL(page,local ? import.meta.url : root),html);
console.log(page,Buffer.byteLength(html),"bytes");
