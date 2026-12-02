import "@fontsource/be-vietnam-pro/500.css";
import { WORD_STYLES, type WordStyleSetting } from "../app/storage";

/** r2 glyph layers, in the source's order. Plates, smoke and large backdrop seals are omitted. */
export const WORD_STYLE_NAMES: Record<WordStyleSetting, string> = {
  classic: "Classic", "carved-jade": "Carved Jade", "imperial-gold": "Imperial Gold",
  "molten-gold": "Molten Gold", "lightning-runes": "Lightning Runes", "purple-qi": "Purple Qi",
};
export type InkState = "dorm" | "lit" | "done";
type Stops = readonly (readonly [number, string])[];
interface Ink { fill: Stops; rim: Stops; outer: string; outerW: number; rimW: number; glow?: readonly (readonly [string, number])[] }
interface Style { file: string; family: string; weight: number; spacing: number; dorm: Ink; lit: Ink; done: Ink; shadow: string; highlight: string }
const stops = (...colors: string[]): Stops => colors.map((c, i) => [i / (colors.length - 1), c]);
const goldRim = [[0, "#FFF1B8"], [.5, "#E2B04A"], [1, "#8A5A12"]] as const;
const ink = (fill: Stops, rim: Stops | string, outer: string, outerW = 4, rimW = 1.5, glow?: Ink["glow"]): Ink =>
  ({ fill, rim: typeof rim === "string" ? [[0, rim], [1, rim]] : rim, outer, outerW, rimW, glow });
const gold = [[0,"#FFF8D6"],[.3,"#F6D06A"],[.55,"#C98A1E"],[.56,"#FFE7A0"],[.62,"#FFE7A0"],[.66,"#D9A03A"],[1,"#8E5A10"]] as const;
export const WORD_STYLE_RECIPES: Record<Exclude<WordStyleSetting, "classic">, Style> = {
  "carved-jade": {
    file: "ShipporiMinchoB1-ExtraBold.ttf", family: "IC Carved Jade", weight: 800, spacing: .06, shadow: "#001E14", highlight: "#EFFFF7",
    dorm: ink([[0,"#C2C9CD"],[.55,"#8F989D"],[1,"#5E676C"]], stops("#9AA3A8","#4E565B"), "#0B1114"),
    lit: ink([[0,"#F4FFFA"],[.35,"#9CF8D3"],[.7,"#34CF92"],[1,"#138C5F"]], goldRim, "#04140E",4,2,[["#1FD18E",.6],["#9BFFD8",.85]]),
    done: ink([[0,"#FFFFFF"],[.45,"#E9FFF6"],[1,"#7FE3BC"]],goldRim,"#04140E",4,2,[["#1FD18E",.6],["#C8FFE9",.9]]),
  },
  "imperial-gold": {
    file: "KaiseiDecol-Bold.ttf", family: "IC Imperial Gold", weight: 700, spacing: .05, shadow: "#3C1E00", highlight: "#FFFFF0",
    dorm: ink([[0,"#D5DAE2"],[.5,"#9AA2AE"],[.56,"#B9C0CA"],[1,"#5E6672"]],"#3A4250","#07090C",5),
    lit: ink(gold,"#7A4E14","#0A0604",5,1.5,[["#FFAA32",.55],["#FFE9A8",.5]]),
    done: ink(gold,"#7A4E14","#0A0604",5,1.5,[["#FFB43C",.7],["#FFF1C0",.55]]),
  },
  "molten-gold": {
    file: "Almendra-Bold.ttf", family: "IC Molten Gold", weight: 700, spacing: .05, shadow: "#5A1000", highlight: "#FFFFFF",
    dorm: ink([[0,"#C9C4BF"],[.55,"#8E8883"],[1,"#5A5450"]],"#4A4644","#0C0B0B"),
    lit: ink([[0,"#FFFBE0"],[.35,"#FFD34D"],[.7,"#FF8A1A"],[1,"#C2300A"]],"#FF6A00","#1A0602",4,2,[["#B01800",.3],["#FF4A00",.5],["#FFB020",.8]]),
    done: ink(stops("#FFFFFF","#FFF6D0","#FFB040"),"#FF8A20","#1A0602",4,2,[["#B01800",.4],["#FF6A00",.65],["#FFE080",.9]]),
  },
  "lightning-runes": {
    file: "UncialAntiqua-Regular.ttf", family: "IC Lightning Runes", weight: 400, spacing: .06, shadow: "#1A3A8A", highlight: "#FFFFFF",
    dorm: ink([[0,"#CDD3DF"],[.55,"#98A1B4"],[1,"#646D82"]],"#46557A","#050A1E"),
    lit: ink([[0,"#FFFFFF"],[.4,"#D8F4FF"],[.75,"#7FD6FF"],[1,"#3A7BFF"]],"#5FC8FF","#050A1E",4,1.5,[["#3A3AFF",.3],["#36A8FF",.6],["#BFF0FF",.9]]),
    done: ink([[0,"#FFFFFF"],[.6,"#F0FBFF"],[1,"#A8E2FF"]],"#9FE4FF","#050A1E",4,1.5,[["#3A3AFF",.4],["#36A8FF",.8],["#FFFFFF",.9]]),
  },
  "purple-qi": {
    file: "Philosopher-Bold.ttf", family: "IC Purple Qi", weight: 700, spacing: .06, shadow: "#5A1A8A", highlight: "#FFFFFF",
    dorm: ink([[0,"#CFD0D6"],[.55,"#93959F"],[1,"#5F616B"]],"#44464F","#0E0618"),
    lit: ink([[0,"#FFFFFF"],[.35,"#F6DCFF"],[.75,"#D17BFF"],[1,"#8A3BE0"]],goldRim,"#12041F",4,2,[["#6A2BFF",.35],["#D04BFF",.6],["#FFE6FF",.55]]),
    done: ink(stops("#FFFFFF","#FBEFFF","#D9A0FF"),goldRim,"#12041F",4,2,[["#6A2BFF",.45],["#D04BFF",.8],["#FFFFFF",.7]]),
  },
};
export const WORD_FONT_ROOT = "/assets/immortality-cultivation/ui/word-style/fonts/";
export const WORD_STYLE_CSS = `
${Object.entries(WORD_STYLE_RECIPES).map(([id, r]) => `@font-face{font-family:"${r.family}";src:url("${WORD_FONT_ROOT}${r.file}") format("truetype");font-weight:${r.weight};font-display:swap}
[data-word-style="${id}"] {font-family:"${r.family}",serif!important;font-weight:${r.weight}!important;letter-spacing:${r.spacing}em!important}`).join("\n")}
.ic-bq__letter > .ic-word-ink {position:absolute;pointer-events:none;max-width:none;}
.ic-bq__letter.has-word-ink { -webkit-text-fill-color:transparent!important; -webkit-text-stroke:0!important; text-shadow:none!important; }
.ic-bq__note {font-family:"Be Vietnam Pro",sans-serif;font-weight:500;}
.ic-menu.ic-panel {max-height:calc(100vh - 32px);overflow:auto;width:min(640px,calc(100vw - 32px));}
.ic-word-choices {display:flex;flex-wrap:wrap;gap:5px;padding:4px 0 8px;}
.ic-word-choice {display:grid;justify-items:center;gap:2px;min-width:90px;flex:1;padding:5px;font-size:11px;}
.ic-word-choice[aria-pressed="true"] {border-color:var(--gold-imperial);}
.ic-word-preview {position:relative;font-size:23px;line-height:1.5;white-space:nowrap;}
.ic-word-preview .ic-bq__letter {will-change:auto;}
`;

export function installWordStyles(doc: Document): void {
  if (doc.getElementById("ic-word-styles")) return;
  const style = doc.createElement("style"); style.id = "ic-word-styles"; style.textContent = WORD_STYLE_CSS; doc.head.append(style);
  // Load once before a player changes a choice; a loaded face never changes a word mid-key.
  for (const r of Object.values(WORD_STYLE_RECIPES)) void doc.fonts?.load(`${r.weight} 30px "${r.family}"`).then(() => wordInkCache.clear());
}

export interface WordInk { readonly image: OffscreenCanvas; readonly width: number; readonly height: number; readonly pad: number }
/** Cached text only. No scenery, backplate, generated shape or full-frame raster. */
export class WordInkCache {
  epoch = 0;
  private readonly tiles = new Map<string, WordInk>();
  private readonly layer = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1,1);
  private readonly mask = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1,1);
  get(text: string, style: WordStyleSetting, size: number, state: InkState): WordInk | null {
    if (style === "classic" || !this.layer || !this.mask) return null;
    const key = `${style}:${size}:${state}:${text}`;
    const cached = this.tiles.get(key); if (cached) return cached;
    const recipe = WORD_STYLE_RECIPES[style], r = recipe[state];
    const scale = size / 100, pad = 8, dpr = 2;
    const measure = this.mask.getContext("2d")!;
    measure.font = `${recipe.weight} ${size}px "${recipe.family}"`;
    const metrics = measure.measureText(text);
    const width = Math.ceil(metrics.width + recipe.spacing * size), height = Math.ceil(size * 1.1);
    const image = new OffscreenCanvas((width + pad * 2)*dpr, (height + pad * 2)*dpr), c = image.getContext("2d")!;
    c.scale(dpr,dpr); c.font = measure.font; c.lineJoin = "round";
    const ascent = metrics.fontBoundingBoxAscent || size * .8, descent = metrics.fontBoundingBoxDescent || size * .2;
    const x = pad, y = pad + (height - ascent - descent) / 2 + ascent;
    const top = y - metrics.actualBoundingBoxAscent, bottom = y + metrics.actualBoundingBoxDescent;
    const gradient = (st: Stops) => {const g = c.createLinearGradient(0,top,0,Math.max(top+1,bottom));for(const [at,col] of st) g.addColorStop(at,col);return g;};
    // Keep every halo tight to ink (at most 6 px), rather than the study's large blurred plate.
    for (const [col,op] of r.glow ?? []) {c.globalAlpha=op;c.shadowColor=col;c.shadowBlur=6;c.fillStyle=col;c.fillText(text,x,y);}
    c.globalAlpha=1;c.shadowBlur=0;
    c.strokeStyle=r.outer;c.lineWidth=(r.outerW+r.rimW)*2*scale;c.strokeText(text,x,y);
    c.strokeStyle=gradient(r.rim);c.lineWidth=r.rimW*2*scale;c.strokeText(text,x,y);
    c.fillStyle=gradient(r.fill);c.fillText(text,x,y);
    // Inner shadow and highlight: shifted alpha subtracted from the glyph mask, then clipped to ink.
    for(const [dy,col,op] of [[2.5*scale,state==="dorm"?"#141820":recipe.shadow,.65],[-1.5*scale,recipe.highlight,.6]] as const){
      this.layer.width=this.mask.width=image.width;this.layer.height=this.mask.height=image.height;
      const m=this.mask.getContext("2d")!, l=this.layer.getContext("2d")!;
      m.scale(dpr,dpr);m.font=c.font;m.fillStyle=col;m.fillText(text,x,y);
      l.drawImage(this.mask,0,0);l.globalCompositeOperation="destination-out";l.drawImage(this.mask,0,dy*dpr);
      c.save();c.globalAlpha=op;c.drawImage(this.layer,0,0,image.width/dpr,image.height/dpr);c.restore();
    }
    // The source sheen is clipped to the letter, with no new image ingredients.
    if(state!=="dorm" && (style==="carved-jade" || style==="imperial-gold")){
      const l=this.layer.getContext("2d")!;l.reset();l.scale(dpr,dpr);l.font=c.font;
      const shine=l.createLinearGradient(x,top,x+width,bottom);for(const [at,alpha] of [[0,0],[.42,0],[.5,.35],[.58,0],[1,0]]) shine.addColorStop(at!,`rgba(255,255,255,${alpha})`);
      l.fillStyle=shine;l.fillText(text,x,y);c.drawImage(this.layer,0,0,image.width/dpr,image.height/dpr);
    }
    const result={image,width:width+pad*2,height:height+pad*2,pad};
    if(this.tiles.size>=512) this.tiles.delete(this.tiles.keys().next().value!);
    this.tiles.set(key,result);return result;
  }
  clear(): void {this.tiles.clear();this.epoch += 1;}
}

export const wordInkCache = new WordInkCache();
/** The same cached glyph raster is used in the live word, preview and departing snapshot. */
export function drawWordInk(canvas: HTMLCanvasElement, text: string, style: WordStyleSetting, size: number, state: InkState = "dorm"): boolean {
  const tile = wordInkCache.get(text,style,size,state), c=canvas.getContext("2d");
  if(!tile || !c) return false;
  wordInkCache.get(text,style,size,"lit");wordInkCache.get(text,style,size,"done");
  canvas.width=tile.image.width;canvas.height=tile.image.height;c.drawImage(tile.image,0,0);
  canvas.style.width=tile.width+"px";canvas.style.height=tile.height+"px";
  canvas.style.left=-tile.pad+"px";canvas.style.top=-tile.pad+"px";
  return true;
}
export function createWordPreview(doc: Document, style: WordStyleSetting): HTMLElement {
  const word=doc.createElement("span");word.className="ic-word-preview";word.dataset.wordStyle=style;word.setAttribute("aria-hidden","true");
  for(const text of "blade"){
    const glyph=doc.createElement("span");glyph.className="ic-bq__letter";glyph.textContent=text;
    const canvas=doc.createElement("canvas");canvas.className="ic-word-ink";
    if(drawWordInk(canvas,text,style,23,"lit")) {glyph.classList.add("has-word-ink");glyph.append(canvas);}
    word.append(glyph);
  }
  return word;
}
export { WORD_STYLES };
