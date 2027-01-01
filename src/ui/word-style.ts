import "@fontsource/be-vietnam-pro/500.css";
import { WORD_STYLES, type WordStyleSetting, type LetterTattooSetting } from "../app/storage";

import { loadLetterTattoos, engraveLetter, protectTattooContrast, tattooFaceColour } from "./letter-tattoo";
import { TYPING_PALETTE } from "./palette";

/** r2 glyph layers, in the source's order. Plates, smoke and large backdrop seals are omitted. */
export const WORD_STYLE_NAMES: Record<WordStyleSetting, string> = {
  classic: "Classic", "carved-jade": "Carved Jade", "imperial-gold": "Imperial Gold",
  "molten-gold": "Molten Gold", "lightning-runes": "Lightning Runes", "purple-qi": "Purple Qi",
  "dragon-pearl": "Dragon Pearl", "blood-moon": "Blood Moon", "sakura-dawn": "Sakura Dawn", "frost-crystal": "Frost Crystal",
};
export const lightInkStyle = (style: WordStyleSetting) => style === "dragon-pearl" || style === "sakura-dawn";
export type InkState = "dorm" | "lit" | "done";
type Stops = readonly (readonly [number, string])[];
interface Carve { shadow: string; shadowAlpha: number; dy: number; blur: number; highlight: string; highlightAlpha: number }
interface Ink { fill: Stops; rim: Stops; outer: string; outerW: number; rimW: number; glow?: readonly (readonly [string, number, number?])[]; carve?: Carve; tilt?: number; overlays?: readonly { fill: Stops; alpha: number; blend: GlobalCompositeOperation; tilt: number }[] }
interface Style { file: string; family: string; weight: number; spacing: number; dorm: Ink; lit: Ink; done: Ink; shadow: string; highlight: string; caret?: string; finish?: string }
const stops = (...colors: string[]): Stops => colors.map((c, i) => [i / (colors.length - 1), c]);
const goldRim = [[0, "#FFF1B8"], [.5, "#E2B04A"], [1, "#8A5A12"]] as const;
const ink = (fill: Stops, rim: Stops | string, outer: string, outerW = 4, rimW = 1.5, glow?: Ink["glow"]): Ink =>
  ({ fill, rim: typeof rim === "string" ? [[0, rim], [1, rim]] : rim, outer, outerW, rimW, glow });
const gold = [[0,"#FFF8D6"],[.3,"#F6D06A"],[.55,"#C98A1E"],[.56,"#FFE7A0"],[.62,"#FFE7A0"],[.66,"#D9A03A"],[1,"#8E5A10"]] as const;
const carve = (shadow: string, shadowAlpha: number, dy: number, blur: number, highlight: string, highlightAlpha: number): Carve => ({shadow,shadowAlpha,dy,blur,highlight,highlightAlpha});
const sweep = (colour: string, alpha: number) => ({fill: [[0,"#FFFFFF00"],[.44,"#FFFFFF00"],[.5,colour],[.56,"#FFFFFF00"],[1,"#FFFFFF00"]] as Stops, alpha, blend:"screen" as const, tilt:1.5});
const cream = [[0,"#FFFFFF"],[.33,"#FFFCF4"],[.34,"#FFFFFF"],[.38,"#FFF3DA"],[.65,"#FCE2B4"],[1,"#F0BE74"]] as const;
const facet = [[0,"#FFFFFF"],[.38,"#FFFFFF"],[.38,"#E4F9FF"],[.55,"#E4F9FF"],[.55,"#A8E6FF"],[.72,"#A8E6FF"],[.72,"#DDF6FF"],[1,"#C4EEFF"]] as const;
const pearl = [[0,"#FFFFFF"],[.45,"#FFF8FB"],[.8,"#F4E8F2"],[1,"#E2DCEE"]] as const;
const iridescence = {fill:stops("#FFC4DE","#FFF0C8","#C4FFE6","#C8DCFF","#FFC4DE"),alpha:.55,blend:"multiply" as const,tilt:1.5};
// Blood Moon's crimson corona shared the game's cinnabar error hue. Keep the moon face,
// but use vermilion-gold edges/light for correct departures, leaving wrong-key red untouched.
const moon = [[0,"#FFFFFF"],[.4,"#FFF4E0"],[.7,"#FFD6A0"],[1,"#FFAA68"]] as const;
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
  "dragon-pearl": {
    file:"PlayfairDisplay[wght].ttf",family:"IC Dragon Pearl",weight:800,spacing:.04,shadow:"#6A5A8A",highlight:"#FFFFFF",caret:"#FFDCED",finish:"#FFF0D6",
    dorm:{...ink([[0,"#46B8C8"],[.5,"#1F8696"],[1,"#0C5262"]],"#8EE6EE","#021C26",3,.7),carve:carve("#00121A",.55,2,1,"#C8FAFF",.75)},
    lit:{...ink(pearl,"#C49A3A","#141A2A",1.8,1.2,[["#7FE8FF",.35,10],["#FFD4EA",.7,4]]),carve:carve("#6A5A8A",.45,2.5,1.2,"#FFFFFF",1),overlays:[iridescence]},
    done:{...ink(pearl,"#C49A3A","#141A2A",1.8,1.2,[["#7FE8FF",.45,11],["#FFE0F0",.85,4]]),carve:carve("#6A5A8A",.45,2.5,1.2,"#FFFFFF",1),overlays:[iridescence,sweep("#FFFFFF",.95)]},
  },
  "blood-moon": {
    file:"RozhaOne-Regular.ttf",family:"IC Blood Moon",weight:400,spacing:.03,shadow:"#7A3014",highlight:"#FFFFFF",caret:"#FFD09A",finish:"#FFD698",
    dorm:{...ink([[0,"#CCC4D4"],[.5,"#A098AE"],[1,"#6E6680"]],"#DCD4E6","#1A0408",3,.6),carve:carve("#1A0A08",.5,2,1,"#F4E8E0",.6)},
    lit:{...ink(moon,"#D66B25","#1A0004",1.6,1.5,[["#BE5918",.6,11],["#FFC05A",.9,4]]),carve:carve("#7A3014",.55,2.5,1.1,"#FFFFFF",1)},
    done:{...ink(moon,"#D66B25","#1A0004",1.6,1.5,[["#CE6820",.75,12],["#FFD078",.9,4]]),carve:carve("#7A3014",.55,2.5,1.1,"#FFFFFF",1),overlays:[sweep("#FFF4DF",.85)]},
  },
  "sakura-dawn": {
    file:"YesevaOne-Regular.ttf",family:"IC Sakura Dawn",weight:400,spacing:.04,shadow:"#8A5A1C",highlight:"#FFFFFF",caret:"#FFABD0",finish:"#FFB89A",
    dorm:{...ink([[0,"#F06AA6"],[.45,"#D23A80"],[1,"#8E1652"]],"#FF9CC6","#2E0618",3,.7),carve:carve("#2A0716",.55,2,1,"#FFE0EC",.85)},
    lit:{...ink(cream,"#B07A2A","#2A1206",1.8,1.2,[["#FF7AB2",.5,11],["#FFC4DA",.85,5]]),carve:carve("#8A5A1C",.5,2.5,1.1,"#FFFFFF",1)},
    done:{...ink(cream,"#B07A2A","#2A1206",1.8,1.2,[["#FF7AB2",.65,12],["#FFD6E6",.9,5]]),carve:carve("#8A5A1C",.5,2.5,1.1,"#FFFFFF",1),overlays:[sweep("#FFF6FA",.9)]},
  },
  "frost-crystal": {
    file:"CormorantGaramond[wght].ttf",family:"IC Frost Crystal",weight:700,spacing:.05,shadow:"#1E6F9A",highlight:"#FFFFFF",caret:"#A8F2FF",finish:"#D8F6FF",
    // Lift the source's navy midtones off the blue-grey stone; retain its dark outer cut.
    dorm:{...ink([[0,"#C2D9FF"],[.5,"#8EADEA"],[1,"#587DCB"]],"#C8E2FF","#06102E",3.2,.7),carve:carve("#000614",.55,2,1,"#DDEEFF",.85)},
    lit:{...ink(facet,"#2380B4","#04102A",2,1.1,[["#4AB8FF",.4,8],["#A8F2FF",.6,3]]),tilt:.36,carve:carve("#1E6F9A",.6,2.5,1,"#FFFFFF",1)},
    done:{...ink(facet,"#2380B4","#04102A",2,1.1,[["#4AB8FF",.5,9],["#CFF8FF",.7,3]]),tilt:.36,carve:carve("#1E6F9A",.6,2.5,1,"#FFFFFF",1),overlays:[sweep("#F4FFFF",.9)]},
  },
};
export const WORD_FONT_ROOT = "/assets/immortality-cultivation/ui/word-style/fonts/";
export const WORD_STYLE_CSS = `
${Object.entries(WORD_STYLE_RECIPES).map(([id, r]) => `@font-face{font-family:"${r.family}";src:url("${WORD_FONT_ROOT}${r.file}") format("truetype");font-weight:${r.weight};font-display:swap}
[data-word-style="${id}"] {font-family:"${r.family}",serif!important;font-weight:${r.weight}!important;letter-spacing:${r.spacing}em!important}`).join("\n")}
.has-beat .ic-bq__letter:not(.is-lead,.is-next,.is-error,.is-done)::before,
.has-ember .ic-bq__letter:not(.is-lead,.is-next,.is-error,.is-done)::after {
  content:attr(data-letter); position:absolute; inset:0; pointer-events:none;
  -webkit-text-fill-color:transparent; text-shadow:none;
}
.has-beat .ic-bq__letter::before {
  z-index:-1; -webkit-text-stroke:.035em currentColor; transform:scale(var(--beat-scale)); opacity:var(--beat-alpha);
}
.has-ember .ic-bq__letter:not(.is-lead,.is-next,.is-error,.is-done)::after {
  z-index:1; -webkit-text-stroke:0;
  background-image:linear-gradient(var(--hud-ivory) 65%, var(--hud-ember) 73%);
  background-position:center var(--ember-pos);
  background-size:100% 116%;
  background-repeat:no-repeat;
  background-clip:text;
}
/* Keep the measured advance and the living transform. Thicken the face without changing font metrics. */
.ic-bq__letter:is(.is-next,.is-lead,.is-error) {
  --focus-ink:var(--typing-next,var(--hud-next));
  z-index:3; scale:1.07;
  color:var(--focus-ink) !important; -webkit-text-fill-color:currentColor !important;
  text-shadow:-.018em 0 currentColor,.018em 0 currentColor,0 0 .14em var(--typing-glow,var(--hud-next-glow)) !important;
}
.ic-bq__letter.is-error { --focus-ink:var(--typing-error,var(--hud-danger)); --typing-glow:currentColor }
.ic-bq__letter:is(.is-next,.is-lead,.is-error) > .ic-word-ink { display:none }
html[data-motion=reduce] .ic-bq__letter:is(.is-next,.is-lead,.is-error) { scale:none }

.ic-bq__letter.ic-lively {
  -webkit-text-fill-color:transparent!important; -webkit-text-stroke:0!important; text-shadow:none!important;
}
.ic-bq__letter.ic-lively > .ic-word-ink { display:none; }
.ic-bq__letter > .ic-lively-ink {
  position:absolute; translate:-50% -66%; pointer-events:none; max-width:none; max-height:none;
}
.ic-bq__letter > .ic-word-ink {position:absolute;pointer-events:none;max-width:none;}
.ic-bq__letter.has-word-ink:not(.is-next,.is-lead,.is-error) { -webkit-text-fill-color:transparent!important; -webkit-text-stroke:0!important; text-shadow:none!important; }
.ic-bq__word[data-letter-tattoo]:not([data-letter-tattoo="none"]) {font-size:calc(32px * var(--ic-text-scale, 1));}
.ic-bq__note {font-family:"Be Vietnam Pro",sans-serif;font-weight:500;}
.ic-menu.ic-panel {max-height:calc(100vh - 32px);overflow:auto;width:min(640px,calc(100vw - 32px));}
.ic-overlay:has(.ic-menu-veil:not([hidden])) {z-index:80;}
.ic-word-choices {display:flex;flex-wrap:wrap;gap:5px;padding:4px 0 8px;}
.ic-word-choice {display:grid;justify-items:center;gap:2px;min-width:90px;flex:1;padding:5px;font-size:11px;}

.ic-word-preview {position:relative;font-size:23px;line-height:1.5;white-space:nowrap;}
.ic-word-preview .ic-bq__letter {will-change:auto;}
${Object.entries(WORD_STYLE_RECIPES).filter(([,r])=>r.caret).map(([id,r])=>`
.ic-typing-idle--cursor[data-word-style="${id}"] {width:5px;height:24px;background-color:${r.caret};mask-image:url("/assets/immortality-cultivation/ui/word-style/caret.png");filter:drop-shadow(0 0 1px #050A18) drop-shadow(0 0 1px #050A18);}`).join("\n")}
`;

export function installWordStyles(doc: Document): void {
  void loadLetterTattoos(doc, () => wordInkCache.clear());
  if (doc.getElementById("ic-word-styles")) return;
  const style = doc.createElement("style"); style.id = "ic-word-styles"; style.textContent = WORD_STYLE_CSS; doc.head.append(style);
}

// OffscreenCanvas cannot signal a face swap. Invalidate glyphs and layout only for a requested face.
const faces = new WeakMap<Document, Map<WordStyleSetting, Promise<void>>>();
export function loadWordFace(doc: Document, style: WordStyleSetting): Promise<void> | undefined {
  if (style === "classic" || !doc.fonts?.load) return;
  let cache = faces.get(doc);
  if (!cache) faces.set(doc, cache = new Map());
  const r = WORD_STYLE_RECIPES[style];
  let job = cache.get(style);
  if (!job) {
    job = doc.fonts.load(`${r.weight} 30px "${r.family}"`).then(() => wordInkCache.clear(), () => { cache.delete(style); });
    cache.set(style, job);
  }
  return job;
}

export interface WordInk { readonly image: OffscreenCanvas; readonly width: number; readonly height: number; readonly pad: number }
/** Cached text only. No scenery, backplate, generated shape or full-frame raster. */
export class WordInkCache {
  epoch = 0;
  private readonly tiles = new Map<string, WordInk>();
  private readonly layer = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1,1);
  private readonly mask = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1,1);
  get(text: string, style: WordStyleSetting, size: number, state: InkState, tattoo: LetterTattooSetting = "none", index = 0, face?: string): WordInk | null {
    if ((style === "classic" && tattoo === "none") || !this.layer || !this.mask) return null;
    const key = `${face ?? ""}:${style}:${size}:${state}:${text}:${tattoo}:${tattoo === "none" ? 0 : index}`;
    const cached = this.tiles.get(key); if (cached) return cached;
    const classic: Style = { file: "", family: "Be Vietnam Pro", weight: 700, spacing: .02, shadow: TYPING_PALETTE.lacquer, highlight: TYPING_PALETTE["paper-ivory"],
      dorm: ink(stops(TYPING_PALETTE["paper-ivory"], TYPING_PALETTE["paper-ivory"]), TYPING_PALETTE.lacquer, TYPING_PALETTE.lacquer, 4, 0),
      lit: ink(stops(TYPING_PALETTE["paper-ivory"], TYPING_PALETTE["paper-ivory"]), TYPING_PALETTE.lacquer, TYPING_PALETTE.lacquer, 4, 0),
      done: ink(stops(TYPING_PALETTE["gold-imperial"], TYPING_PALETTE["gold-radiance"]), TYPING_PALETTE.lacquer, TYPING_PALETTE.lacquer, 4, 0) };
    const recipe = style === "classic" ? classic : WORD_STYLE_RECIPES[style];
    const skinInk = style === "classic" ? face : undefined;
    const r = skinInk ? { ...classic[state], fill: stops(skinInk, skinInk), outer: skinInk, rim: stops(skinInk, skinInk) } : recipe[state];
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
    const gradient = (st: Stops, tilt = 0) => {const g = c.createLinearGradient(x,top,x+width*tilt,Math.max(top+1,bottom));for(const [at,col] of st) g.addColorStop(at,!skinInk && tattoo !== "none" && st === r.fill ? tattooFaceColour(col) : col);return g;};
    // Keep every halo tight to ink (at most 6 px), rather than the study's large blurred plate.
    for (const [col,op,radius] of r.glow ?? []) {c.globalAlpha=op;c.shadowColor=col;c.shadowBlur=radius===undefined?6:Math.min(6,radius*scale);c.fillStyle=col;c.fillText(text,x,y);}
    c.globalAlpha=1;c.shadowBlur=0;
    // Preserve the gradient and its fine rim. Use the active kit ink only outside them.
    const outline = lightInkStyle(style) && face;
    c.strokeStyle=outline || r.outer;
    c.lineWidth=2 * (r.rimW * scale + (outline ? Math.max(1.25, r.outerW * scale) : r.outerW * scale));c.strokeText(text,x,y);
    c.strokeStyle=gradient(r.rim);c.lineWidth=r.rimW*2*scale;c.strokeText(text,x,y);
    c.fillStyle=gradient(r.fill,r.tilt);c.fillText(text,x,y);
    // Inner shadow and highlight: shifted alpha subtracted from the glyph mask, then clipped to ink.
    const bevel=r.carve;
    for(const [dy,col,op,blur] of [[(bevel?.dy??2.5)*scale,bevel?.shadow??(state==="dorm"?"#141820":recipe.shadow),bevel?.shadowAlpha??.65,(bevel?.blur??0)*scale],[-1.5*scale,bevel?.highlight??recipe.highlight,bevel?.highlightAlpha??.6,0]] as const){
      this.layer.width=this.mask.width=image.width;this.layer.height=this.mask.height=image.height;
      const m=this.mask.getContext("2d")!, l=this.layer.getContext("2d")!;
      m.scale(dpr,dpr);m.font=c.font;m.fillStyle=col;m.fillText(text,x,y);
      l.drawImage(this.mask,0,0);l.globalCompositeOperation="destination-out";l.filter=blur?`blur(${blur*dpr}px)`:"none";l.drawImage(this.mask,0,dy*dpr);
      c.save();c.globalAlpha=op;c.drawImage(this.layer,0,0,image.width/dpr,image.height/dpr);c.restore();
    }
    for(const overlay of r.overlays??[]){
      c.save();c.globalAlpha=overlay.alpha;c.globalCompositeOperation=overlay.blend;c.fillStyle=gradient(overlay.fill,overlay.tilt);c.fillText(text,x,y);c.restore();
    }
    // The source sheen is clipped to the letter, with no new image ingredients.
    if(state!=="dorm" && (style==="carved-jade" || style==="imperial-gold")){
      const l=this.layer.getContext("2d")!;l.reset();l.scale(dpr,dpr);l.font=c.font;
      const shine=l.createLinearGradient(x,top,x+width,bottom);for(const [at,alpha] of [[0,0],[.42,0],[.5,.35],[.58,0],[1,0]]) shine.addColorStop(at!,`rgba(255,255,255,${alpha})`);
      l.fillStyle=shine;l.fillText(text,x,y);c.drawImage(this.layer,0,0,image.width/dpr,image.height/dpr);
    }
    const result={image,width:width+pad*2,height:height+pad*2,pad};
    if (tattoo !== "none") {
      this.mask.width = image.width; this.mask.height = image.height;
      const m = this.mask.getContext("2d")!; m.scale(dpr, dpr); m.font = c.font; m.fillText(text, x, y);
      engraveLetter(c, this.mask, tattoo, text, index, { x: x - metrics.actualBoundingBoxLeft, top, width: metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight, height: bottom - top }, recipe.shadow, recipe.highlight, dpr);
      // The old lift assumes a dark background. Keep the engraving within the skin ink here.
      if (skinInk) {
        c.save();
        c.globalCompositeOperation = "source-atop";
        c.globalAlpha = .78;
        c.fillStyle = skinInk;
        c.fillRect(0, 0, result.width, result.height);
        c.restore();
      } else protectTattooContrast(c, this.mask);
    }
    if(this.tiles.size>=1024) this.tiles.delete(this.tiles.keys().next().value!);
    this.tiles.set(key,result);return result;
  }
  clear(): void {this.tiles.clear();this.epoch += 1;}
}

export const wordInkCache = new WordInkCache();
/** The same cached glyph raster is used in the live word, preview and departing snapshot. */
export function drawWordInk(canvas: HTMLCanvasElement, text: string, style: WordStyleSetting, size: number, state: InkState = "dorm", tattoo: LetterTattooSetting = "none", index = 0, face?: string): boolean {
  const tile = wordInkCache.get(text,style,size,state,tattoo,index,face), c=canvas.getContext("2d");
  if(!tile || !c) return false;
  wordInkCache.get(text,style,size,"lit",tattoo,index,face);wordInkCache.get(text,style,size,"done",tattoo,index,face);
  canvas.width=tile.image.width;canvas.height=tile.image.height;c.drawImage(tile.image,0,0);
  canvas.style.width=tile.width+"px";canvas.style.height=tile.height+"px";
  canvas.style.left=-tile.pad+"px";canvas.style.top=-tile.pad+"px";
  return true;
}
export function createWordPreview(doc: Document, style: WordStyleSetting, tattoo: LetterTattooSetting = "none", sample = "blade", size = 23): HTMLElement {
  const face = loadWordFace(doc, style);
  const ready = tattoo === "none" ? face : Promise.all([face, loadLetterTattoos(doc, () => wordInkCache.clear())]);
  const root = doc.documentElement;
  const previewInk = lightInkStyle(style) && root.dataset.family === "light" ? root.style.getPropertyValue("--ink") : undefined;
  const word=doc.createElement("span");word.className="ic-word-preview";word.dataset.wordStyle=style;word.setAttribute("aria-hidden","true");
  for(const [index, text] of [...sample].entries()){
    const glyph=doc.createElement("span");glyph.className="ic-bq__letter";glyph.textContent=text;glyph.dataset.letter=text;
    const canvas=doc.createElement("canvas");canvas.className="ic-word-ink";
    if(drawWordInk(canvas,text,style,size,"lit",tattoo,index,previewInk)) {glyph.classList.add("has-word-ink");glyph.append(canvas);}
    void ready?.then(() => { if (word.isConnected) drawWordInk(canvas,text,style,size,"lit",tattoo,index,previewInk); });
    word.append(glyph);
  }
  return word;
}
export { WORD_STYLES };
