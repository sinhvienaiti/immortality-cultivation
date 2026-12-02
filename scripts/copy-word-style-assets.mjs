// xa55: ship the approved r2 fonts as external assets, never as tracked media.
import { copyFileSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const game=fileURLToPath(new URL("../",import.meta.url));
const fonts=[
  ["ShipporiMinchoB1-ExtraBold.ttf","shipporiminchob1",2],
  ["KaiseiDecol-Bold.ttf","kaiseidecol",2],
  ["Almendra-Bold.ttf","almendra",2],
  ["UncialAntiqua-Regular.ttf","uncialantiqua",2],
  ["Philosopher-Bold.ttf","philosopher",2],
  ["PlayfairDisplay[wght].ttf","playfairdisplay",3],
  ["RozhaOne-Regular.ttf","rozhaone",3],
  ["YesevaOne-Regular.ttf","yesevaone",3],
  ["CormorantGaramond[wght].ttf","cormorantgaramond",3],
];
const out=join(game,"public/assets/immortality-cultivation/ui/word-style/fonts");mkdirSync(out,{recursive:true});
for(const [file,source,version] of fonts) {
  const input=join(game,`art-src/ui/font-study-v${version}/fonts`);
  copyFileSync(join(input,file),join(out,file));
  const license=join(input,file.replace(/\.ttf$/,".OFL.txt"));
  const destination=join(out,file.replace(/\.ttf$/,".OFL.txt"));
  if(existsSync(license)) copyFileSync(license,destination);
  else if(!existsSync(destination)) {
    const response=await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${source}/OFL.txt`);
    if(!response.ok) throw new Error("Cannot download font licence: "+response.status);
    writeFileSync(destination,await response.text());
  }
}
// r2 uses these two approved game images. Crop the caret's painted core and turn it upright.
const art=join(game,"art-src/ui/typing-fx-v1"),target=join(out,"..");
copyFileSync(join(art,"seal-burst.v1-try1-alpha.png"),join(target,"seal-burst.png"));
const result=spawnSync(process.env.ART_MAGICK??"magick",[join(art,"caret-jade-glow.v1-try3-alpha.png"),"-crop","232x28+140+50","+repage","-rotate","90",join(target,"caret.png")],{stdio:"inherit"});
if(result.error||result.status!==0)throw result.error??new Error("Caret art crop failed");

// xa57: preserve the approved xm19 art and alpha; downsample only for small UI sprites.
const finish=join(game,"art-src/ui/word-finish-v1");
for(const key of ["butterfly-A","butterfly-B","butterfly-C","butterfly-half","petal-D","petal-E","petal-F"]) {
  const result=spawnSync(process.env.ART_MAGICK??"magick",[join(finish,key+".v1-try1-alpha.png"),"-resize","128x128","-background","none","-gravity","center","-extent","128x128",join(target,key+".png")],{stdio:"inherit"});
  if(result.error||result.status!==0)throw result.error??new Error("Letter art resize failed: "+key);
}

// xa58: optical derivatives of approved art, not new shapes. Runtime reuses them.
for (const [name,args] of [
  ["spirit-glint",[join(game,"public/assets/immortality-cultivation/ui/typing-fx/glint.png"),"-crop","256x272+240+120","+repage","-resize","112x112","-background","none","-gravity","center","-extent","128x128"]],
  ["spirit-glow",[join(finish,"butterfly-A.v1-try1-alpha.png"),"-resize","76x76","-background","none","-gravity","center","-extent","128x128","-channel","RGBA","-blur","0x7"]],
  ["spirit-silk",[join(art,"caret-jade-glow.v1-try3-alpha.png"),"-crop","232x28+140+50","+repage","-resize","112x18!","-background","none","-gravity","center","-extent","128x128"]],
]) {
  const result=spawnSync(process.env.ART_MAGICK??"magick",[...args,join(target,name+".png")],{stdio:"inherit"});
  if(result.error||result.status!==0)throw result.error??new Error("Spirit art packaging failed: "+name);
}
