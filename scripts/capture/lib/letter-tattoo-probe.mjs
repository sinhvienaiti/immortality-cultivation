// Browser-only raster checks: opaque face contrast and the exact clipping contract.
export async function probe(styles) {
  const { WORD_STYLES } = await import('/src/app/storage.ts');
  const { wordInkCache } = await import('/src/ui/word-style.ts');
  const { engraveLetter, TATTOO_BACKGROUND } = await import('/src/ui/letter-tattoo.ts');
  const { textContrast } = await import('/src/ui/hud-legibility.ts');
  const tattoos = ['peach-blossom','lotus','cloud','flame','frost','butterfly'];
  const rows=[];let outsideChanges=0, unchangedAlpha=true, changed=0;
  const glyph=new OffscreenCanvas(100,100),g=glyph.getContext('2d');g.font='700 72px sans-serif';g.fillText('B',15,80);
  for(const tattoo of tattoos){
    const face=new OffscreenCanvas(100,100),c=face.getContext('2d');c.fillStyle='#f4efe3';c.font=g.font;c.fillText('B',15,80);
    const before=c.getImageData(0,0,100,100).data,mask=g.getImageData(0,0,100,100).data;
    engraveLetter(c,glyph,tattoo,'B',2,{x:15,top:25,width:52,height:55},'#3c1e00','#fffff0',1);
    const after=c.getImageData(0,0,100,100).data;
    for(let i=0;i<before.length;i+=4){
      const diff=before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2];
      if(diff)changed++;if(!mask[i+3]&&diff)outsideChanges++;
      if(before[i+3]!==after[i+3])unchangedAlpha=false;
    }
  }
  for(const size of [28,32])for(const style of styles ?? WORD_STYLES)for(const tattoo of tattoos)for(const state of ['dorm','lit','done']){
    let min=Infinity,count=0;
    for(const [index,char]of [...'abegmw'].entries()){
      const tile=wordInkCache.get(char,style,size,state,tattoo,index),c=tile.image.getContext('2d');
      const mask=new OffscreenCanvas(tile.image.width,tile.image.height),m=mask.getContext('2d');
      // Match the live tile's canonical font and baseline using its recipe.
      const { WORD_STYLE_RECIPES }=await import('/src/ui/word-style.ts');
      const recipe=WORD_STYLE_RECIPES[style],font=`${recipe?.weight??700} ${size}px "${recipe?.family??'Be Vietnam Pro'}"`;
      m.scale(2,2);m.font=font;const metrics=m.measureText(char),height=Math.ceil(size*1.1),ascent=metrics.fontBoundingBoxAscent||size*.8,descent=metrics.fontBoundingBoxDescent||size*.2;
      m.fillText(char,8,8+(height-ascent-descent)/2+ascent);
      const pixels=c.getImageData(0,0,tile.image.width,tile.image.height).data,alpha=m.getImageData(0,0,tile.image.width,tile.image.height).data;
      for(let i=0;i<pixels.length;i+=4)if(alpha[i+3]>=250){const hex='#'+[pixels[i],pixels[i+1],pixels[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');min=Math.min(min,textContrast(hex,TATTOO_BACKGROUND));count++;}
    }
    rows.push({size,style,tattoo,state,minContrast:min,opaqueFacePixels:count});
  }
  return {rows,minContrast:Math.min(...rows.map(r=>r.minContrast)),outsideChanges,unchangedAlpha,changed,background:TATTOO_BACKGROUND,scope:'Opaque glyph face against the conservative bar background; antialias fringe excluded.'};
}
