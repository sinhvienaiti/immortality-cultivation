import type { WordStyleSetting } from "../app/storage";
import { WORD_STYLE_RECIPES } from "./word-style";

const libraries = new WeakMap<Document, Map<string, HTMLCanvasElement>>();

/** Crop/tint only the approved r2 seal node. One accent, fixed beside the word, with no drift. */
export function wordStyleFinishes(doc: Document): Map<string, HTMLCanvasElement> {
  const previous=libraries.get(doc);if(previous)return previous;
  const nodes=new Map<string,HTMLCanvasElement>();libraries.set(doc,nodes);
  const image=doc.createElement("img");
  image.onload=()=>{
    for(const [id,recipe] of Object.entries(WORD_STYLE_RECIPES)){
      if(!recipe.finish)continue;
      const side=id==="blood-moon",[sx,sy,w,h]=side?[66,428,222,118]:[426,52,172,214];
      const points=side?[[66,486],[150,476],[227,430],[286,487],[227,544],[150,498]]:[[512,52],[532,140],[598,196],[590,226],[512,266],[434,226],[426,196],[492,140]];
      const canvas=doc.createElement("canvas");canvas.width=w!;canvas.height=h!;
      const ctx=canvas.getContext("2d");if(!ctx)continue;
      ctx.save();ctx.beginPath();for(const [i,p]of points.entries())i?ctx.lineTo(p[0]!-sx!,p[1]!-sy!):ctx.moveTo(p[0]!-sx!,p[1]!-sy!);ctx.closePath();ctx.clip();
      ctx.drawImage(image,sx!,sy!,w!,h!,0,0,w!,h!);ctx.restore();
      const pixels=ctx.getImageData(0,0,w!,h!),rgb=recipe.finish.match(/\w\w/g)!.map(c=>parseInt(c,16));
      for(let i=0;i<pixels.data.length;i+=4){const light=(pixels.data[i]!*.2126+pixels.data[i+1]!*.7152+pixels.data[i+2]!*.0722)/255*1.7;for(let c=0;c<3;c++)pixels.data[i+c]=Math.min(255,rgb[c]!*light);}
      ctx.putImageData(pixels,0,0);
      nodes.set(id,canvas);
    }
  };
  image.src="/assets/immortality-cultivation/ui/word-style/seal-burst.png";
  return nodes;
}

export function wordStyleFinishSize(style: WordStyleSetting, size: number): {w:number;h:number} {
  return style==="blood-moon"?{w:size*.85,h:size*.45}:{w:size*.6,h:size*.75};
}
