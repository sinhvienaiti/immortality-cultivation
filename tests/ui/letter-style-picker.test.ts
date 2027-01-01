import { cycle, rows } from "../../src/ui/settings/rows";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../src/sim/skills", () => ({ resolveCast: vi.fn(() => true) }));
vi.mock("../../src/sim/chan-nguyen", () => ({ addChanNguyen: vi.fn() }));
vi.mock("../../src/sim/posture", () => ({ postureHit: vi.fn() }));
import { resolveCast } from "../../src/sim/skills";
import { defaultValue, LETTER_EFFECTS, WORD_STYLES, loadKey, migrate, saveKey, type WordStyleSetting, type LetterEffectSetting } from "../../src/app/storage";
import { createBanQuyet } from "../../src/ui/ban-quyet";
import { stepWords, slotEntry, typeBackspace, typeKey } from "../../src/sim/words";
import { key, makeWorld } from "../typing/world-fixture";
import { TestDocument } from "./word-fx-dom";
import type { FrameInfo } from "../../src/app/contracts";
import { isStrike } from "../../src/ui/letter-strike";
import { LETTER_EFFECT_MODULES } from "../../src/ui/word-fx-effect";
import { WORD_STYLE_CSS, WORD_STYLE_RECIPES } from "../../src/ui/word-style";
import { WORD_FX_CSS } from "../../src/ui/styles/word-fx-css";
import { createWordFlight } from "../../src/ui/word-flight";
import { keyEmberPixels } from "../../src/ui/word-fx-images";


/** The six effects whose letter leaves the word; the strikes that keep it have tests/ui/letter-strike.test.ts. */
const FLIGHTS=LETTER_EFFECTS.filter(effect=>!isStrike(effect));
beforeEach(()=>vi.mocked(resolveCast).mockReset().mockReturnValue(true));
function fixture(){
  const {world}=makeWorld({phase:"wave"}); const doc=new TestDocument();
  const draws:string[]=[];
  const ctx={globalAlpha:1,measureText:(text:string)=>({width:text.length*16}),setTransform:vi.fn(),clearRect:vi.fn(),save:vi.fn(),restore:vi.fn(),beginPath:vi.fn(),rect:vi.fn(),clip:vi.fn(),translate:vi.fn(),rotate:vi.fn(),scale:vi.fn(),fillText:(text:string)=>draws.push(text)};
  const create=doc.createElement.bind(doc);doc.createElement=tag=>{const node=create(tag);if(tag==="canvas") node.getContext=()=>node.className==="ic-word-flight"?ctx as unknown as null:null;return node;};
  const host=doc.createElement("main");let style:WordStyleSetting="classic", effect:LetterEffectSetting="fly-up";
  const presenter=createBanQuyet(host as unknown as HTMLElement,0,{wordStyle:()=>style,letterEffect:()=>effect});
  const frame=(now:number)=>{draws.length=0;presenter.onEvents(world.events.drain(),world);presenter.frame(world,{now} as FrameInfo);};
  stepWords(world);frame(0);frame(300);
  const word=()=>host.find(n=>n.dataset.wordKey==="slot-1")!.find(n=>n.classList.contains("ic-bq__word"))!;
  return{world,doc,host,draws,frame,word,choose:(s:WordStyleSetting,e:LetterEffectSetting)=>{style=s;effect=e;}};
}

describe("xa55 letter handoff and choices",()=>{
  it("hides each correct glyph on its first frame, preserving widths and the next-letter caret",()=>{
    const f=fixture(),entry=slotEntry(f.world,0,1)!,letters=[...f.word().children],rects=letters.map(l=>l.getBoundingClientRect());
    for(let i=0;i<entry.text.length-1;i++){
      typeKey(f.world,key(f.world,entry.text[i]!));f.frame(400+i*125);
      expect(f.draws.at(-1)).toBe(entry.text[i]);
      expect(letters[i]!.style.getPropertyValue("visibility")).toBe("hidden");
      expect(letters[i]!.hidden).toBe(false);
      expect(letters[i+1]!.className).toContain("is-next");
      expect(letters.slice(i+1).map(l=>l.getBoundingClientRect())).toEqual(rects.slice(i+1));
    }
  });
  it("keeps wrong keys in place, cancels a restored letter's departure and allows retyping once",()=>{
    const f=fixture(),text=slotEntry(f.world,0,1)!.text;
    typeKey(f.world,key(f.world,text[0]!));f.frame(400);expect(f.draws).toEqual([text[0]]);
    typeBackspace(f.world,0);f.frame(420);expect(f.draws).toEqual([]);
    expect(f.word().children[0]!.style.getPropertyValue("visibility")).toBe("visible");
    typeKey(f.world,key(f.world,text[0]!));f.frame(440);expect(f.draws).toEqual([text[0]]);
    f.frame(1100);typeKey(f.world,key(f.world,text[1]==="z"?"x":"z"));f.frame(1110);
    expect(f.draws).toEqual([]);expect(f.word().children[1]!.style.getPropertyValue("visibility")).toBe("visible");
    expect(f.word().children[1]!.className).toContain("is-next");
  });
  it("flies just the final letter, replaces immediately, and accepts the next key without new DOM",()=>{
    const f=fixture(),text=slotEntry(f.world,0,1)!.text;
    for(let i=0;i<text.length-1;i++){typeKey(f.world,key(f.world,text[i]!));f.frame(400+i*700);}
    const created=f.doc.created,now=400+text.length*700;
    typeKey(f.world,key(f.world,text.at(-1)!));stepWords(f.world);f.frame(now);
    expect(f.draws).toEqual([text.at(-1)]);
    const next=slotEntry(f.world,0,1)!;expect(f.word().textContent).toBe(next.text);
    typeKey(f.world,key(f.world,next.text[0]!));f.frame(now+1);expect(next.typed).toBe(1);
    expect(f.doc.created).toBe(created);
  });
  it("changes all style/effect combinations immediately without losing the typed state or allocating DOM",()=>{
    const f=fixture(),entry=slotEntry(f.world,0,1)!;
    typeKey(f.world,key(f.world,entry.text[0]!));f.frame(400);
    const created=f.doc.created,letters=[...f.word().children];
    for(const style of WORD_STYLES) for(const effect of FLIGHTS){
      f.choose(style,effect);f.frame(420);
      expect(f.word().dataset.wordStyle).toBe(style);expect(entry.typed).toBe(1);
      expect(f.word().children).toEqual(letters);expect(letters[0]!.style.getPropertyValue("visibility")).toBe("hidden");
    }
    expect(f.doc.created).toBe(created);
  });
  it("round-trips every choice through storage and defaults old and unknown choices",()=>{
    const data=new Map<string,string>(),store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);return true;}};
    for(const wordStyle of WORD_STYLES)for(const letterEffect of LETTER_EFFECTS){
      const value={...defaultValue("settings"),wordStyle,letterEffect};expect(saveKey("settings",value,0,store)).toBe(true);
      expect(loadKey("settings",store).value).toEqual(value);
    }
    for(const raw of [{v:1},{v:1,wordStyle:"C",letterEffect:"unknown-butterflies"},{v:1,wordStyle:null,letterEffect:"unknown-petals"}]){
      expect(migrate("settings",JSON.stringify(raw))).toMatchObject({wordStyle:"classic",letterEffect:"fly-up"});
    }
  });
  it("cycles keyboard choices in both directions and exposes English names",()=>{
    for(const [id,values]of [["wordStyle",WORD_STYLES],["letterEffect",LETTER_EFFECTS]] as const){
      const row=rows.typing.find(r=>r.id===id)!;
      expect(cycle(row,values[0],-1)).toBe(values.at(-1));
      expect(cycle(row,values.at(-1)!,1)).toBe(values[0]);
      expect(row.choices![values[0]]).toBe(id==="wordStyle"?"Classic":"Fly up");
    }
  });
  it.each(FLIGHTS)("uses a stationary 120 ms fade in reduced motion for %s",effect=>{
    const f=fixture(),host=f.doc.createElement("main"),word=f.doc.createElement("span"),glyph=f.doc.createElement("span");glyph.textContent="a";
    const flight=createWordFlight(host as unknown as HTMLElement,()=>"full",()=>effect);
    flight.capture({seat:0,key:"letter",generation:1,actionId:1,text:"a",direction:"attack"},word as unknown as HTMLElement,[glyph as unknown as HTMLElement],0,true);
    expect(flight.has("letter",119,true)).toBe(true);expect(flight.has("letter",120,true)).toBe(false);
  });
  it("keys the RGB ember source once, removing black and retaining the source light",()=>{
    const pixels=new Uint8ClampedArray([0,0,0,255,200,80,10,255]);keyEmberPixels(pixels);
    expect(pixels[3]).toBe(0);expect(pixels[7]).toBe(200);
    for(let i=0;i<3;i++)expect(pixels[4+i]!*pixels[7]!/255).toBeCloseTo([200,80,10][i]!,0);
  });
  it("has only glyph layers, keeps the r2 fonts/stops, and never collapses a typed glyph",()=>{
    expect(WORD_STYLE_CSS).not.toMatch(/background\s*:|backdrop-filter|box-shadow/);
    expect(WORD_STYLE_CSS).not.toContain("Ink Plaque");
    expect(Object.values(WORD_STYLE_RECIPES).map(r=>r.file)).toEqual(["ShipporiMinchoB1-ExtraBold.ttf","KaiseiDecol-Bold.ttf","Almendra-Bold.ttf","UncialAntiqua-Regular.ttf","Philosopher-Bold.ttf","PlayfairDisplay[wght].ttf","RozhaOne-Regular.ttf","YesevaOne-Regular.ttf","CormorantGaramond[wght].ttf"]);
    expect(WORD_FX_CSS).not.toMatch(/\.is-done\s*\{[^}]*display:\s*none/);
    expect(LETTER_EFFECT_MODULES.fade.duration).toBe(300);
  });
});

describe("xa56 additional style persistence",()=>{
  it.each(["dragon-pearl","blood-moon","sakura-dawn","frost-crystal"] as const)("saves, reads and validates %s",wordStyle=>{
    const data=new Map<string,string>(),store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);return true;}};
    const value={...defaultValue("settings"),wordStyle};
    expect(saveKey("settings",value,0,store)).toBe(true);
    expect(loadKey("settings",store).value.wordStyle).toBe(wordStyle);
    expect(migrate("settings",JSON.stringify({...value,wordStyle:wordStyle+"-unknown"}))?.wordStyle).toBe("classic");
  });
  it.each(["dragon-pearl","blood-moon","sakura-dawn","frost-crystal"] as const)("hands each correct letter to every effect for %s",style=>{
    for(const effect of FLIGHTS){
      const f=fixture();f.choose(style,effect);f.frame(350);
      const entry=slotEntry(f.world,0,1)!,letters=[...f.word().children];
      typeKey(f.world,key(f.world,entry.text[0]!));f.frame(400);
      expect(f.draws).toEqual([entry.text[0]]);
      expect(letters[0]!.style.getPropertyValue("visibility")).toBe("hidden");
      expect(letters[1]!.className).toContain("is-next");
      expect(letters[1]!.style.getPropertyValue("visibility")).toBe("visible");
    }
  });
});
