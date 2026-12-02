// xa55: ship the approved r2 fonts as external assets, never as tracked media.
import { copyFileSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const game=fileURLToPath(new URL("../",import.meta.url));
const sources=["shipporiminchob1","kaiseidecol","almendra","uncialantiqua","philosopher"];
const files=["ShipporiMinchoB1-ExtraBold.ttf","KaiseiDecol-Bold.ttf","Almendra-Bold.ttf","UncialAntiqua-Regular.ttf","Philosopher-Bold.ttf"];
const out=join(game,"public/assets/immortality-cultivation/ui/word-style/fonts");mkdirSync(out,{recursive:true});
for(const [index,file] of files.entries()) {
  copyFileSync(join(game,"art-src/ui/font-study-v2/fonts",file),join(out,file));
  const license=join(game,"art-src/ui/font-study-v2/fonts",file.replace(/\.ttf$/,".OFL.txt"));
  const destination=join(out,file.replace(/\.ttf$/,".OFL.txt"));
  if(existsSync(license)) copyFileSync(license,destination);
  else if(!existsSync(destination)) {
    const response=await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${sources[index]}/OFL.txt`);
    if(!response.ok) throw new Error("Cannot download font licence: "+response.status);
    writeFileSync(destination,await response.text());
  }
}
