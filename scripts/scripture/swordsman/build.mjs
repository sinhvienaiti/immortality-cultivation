import { readFileSync, writeFileSync } from "node:fs";
import { root } from "./atlas.mjs";

const source = name => readFileSync(new URL(name,import.meta.url),"utf8");
const css=source("../../../src/scripture/ui/style.css");
const theme=css.slice(0,css.indexOf(".sa[data-font")).concat(
  ".sa *, .sa *::before {box-sizing:border-box} .sa :is(h1,p){margin:0}",
  css.match(/^\.sa button[^\n]+/gm).slice(0,3).join("\n"));
const modules=["motion.js","figure.js","stage.js"].map(file=>
  source("../../../src/scripture/swordsman/"+file).replace(/^import .*;\r?$/gm,"").replace(/^export /gm,"")).join("\n");
const html=source("lab.html")
  .replace("/* THEME */",()=>theme)
  .replace("/* MODULES */",()=>modules)
  .replace("/* ATLAS */",()=>readFileSync(new URL("manh/atlas.json",root),"utf8"))
  .replace("/* PNG */",()=>readFileSync(new URL("manh/atlas.png",root)).toString("base64"));
new Function(html.split("<script>")[1].split("</script>")[0]);
const page=process.env.PAGE ?? "go-thu.html";
writeFileSync(new URL(page,root),html);
console.log(page,Buffer.byteLength(html),"bytes");
