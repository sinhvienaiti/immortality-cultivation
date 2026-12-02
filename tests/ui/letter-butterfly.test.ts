import { describe, expect, it, vi } from "vitest";
import { LETTER_EFFECT_MODULES, LETTER_EFFECT_NAMES } from "../../src/ui/word-fx-effect";
import { WordDeparture, createWordFlight } from "../../src/ui/word-flight";
import { SPIRIT_ART, letterImages, tintedLetterImage } from "../../src/ui/word-fx-images";
import { TestDocument } from "./word-fx-dom";
import type { LetterEffectSetting } from "../../src/app/storage";

const release = (actionId = 0) => ({ seat: 0, key: "letter-" + actionId, generation: 1, actionId, text: "a", letterIndex: 0, direction: "attack" as const });
const clock = (seed: number) => new WordDeparture(release(), 0, seed);

function fixture(effect: LetterEffectSetting) {
  const doc = new TestDocument(), create = doc.createElement.bind(doc);
  const ctx = { globalAlpha: 1, measureText: () => ({ width: 18 }), setTransform: vi.fn(), clearRect: vi.fn(),
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
    scale: vi.fn(), fillText: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn() };
  doc.createElement = tag => { const node = create(tag); if (tag === "canvas") node.getContext = () => ctx as unknown as null; return node; };
  const flight = createWordFlight(doc.createElement("main") as unknown as HTMLElement, () => "full", () => effect);
  for (const record of letterImages(doc as unknown as Document).values()) Object.assign(record, { ready: true, width: 128, height: 128 });
  const word = doc.createElement("span"), glyph = doc.createElement("span"); glyph.textContent = "a";
  const capture = (id = 0, reduced = false) => flight.capture(release(id), word as unknown as HTMLElement, [glyph as unknown as HTMLElement], 0, reduced);
  return { doc, ctx, flight, capture };
}

describe("xa58 layered spirit letter art", () => {
  it("preserves approved variants while wings decelerate continuously", () => {
    expect(LETTER_EFFECT_NAMES.butterflies).toBe("Butterflies"); expect(LETTER_EFFECT_NAMES.petals).toBe("Petals");
    const effect = LETTER_EFFECT_MODULES.butterflies;
    for (const [seed, sprite] of [[.05, "butterfly-A"], [.45, "butterfly-B"], [.95, "butterfly-C"]] as const) {
      const c = clock(seed), poses = Array.from({ length: 1251 }, (_, ms) => effect.mote(c, 0, ms, Infinity));
      expect(poses.every(p => p.sprite === sprite && p.alternate === "butterfly-half")).toBe(true);
      const peaks = poses.flatMap((p, i) => i > 0 && i < poses.length - 1 && p.scaleX! > poses[i-1]!.scaleX! && p.scaleX! >= poses[i+1]!.scaleX! ? [i] : []);
      expect(peaks.length).toBeGreaterThanOrEqual(3);
      expect(peaks[2]! - peaks[1]!).toBeGreaterThan(peaks[1]! - peaks[0]!);
      for (let i=1;i<poses.length;i++) expect(Math.abs(poses[i]!.scaleX!-poses[i-1]!.scaleX!)).toBeLessThan(.02);
    }
  });
  it.each(["butterflies", "petals"] as const)("crossfades %s at the glyph centre and grows from forty percent", name => {
    const effect=LETTER_EFFECT_MODULES[name],c=clock(.4);
    const first=effect.mote(c,0,0,Infinity),partial=effect.mote(c,0,80,Infinity),full=effect.mote(c,0,170,Infinity);
    expect(first.x).toBeCloseTo(0);expect(first.y).toBeCloseTo(0);expect(first.opacity).toBe(0);
    expect(first.scale/full.scale).toBeCloseTo(.4,1);
    expect(partial.opacity).toBeGreaterThan(0);expect(partial.opacity).toBeLessThan(full.opacity);
    expect(effect.glyph(c,0,80,Infinity).opacity).toBeGreaterThan(.3);
    expect(effect.glyph(c,0,160,Infinity).opacity).toBe(0);
    expect(effect.mote(c,0,effect.duration,Infinity).opacity).toBe(0);
    expect(effect.mote(c,0,effect.duration*.85,Infinity).opacity).toBeGreaterThan(0);
  });
  it("keeps cubic flights continuous, easing at both ends and inside the existing raster envelope", () => {
    for (const effect of [LETTER_EFFECT_MODULES.butterflies,LETTER_EFFECT_MODULES.petals]) for(const seed of [.01,.4,.99]) {
      const c=clock(seed),indices=effect.id==='petals'?[0,1,2,3,4]:[0];
      for(const index of indices){
        let previous=effect.mote(c,index,0,Infinity);
        for(let ms=1;ms<=effect.duration;ms++){
          const pose=effect.mote(c,index,ms,Infinity);
          expect(Math.hypot(pose.x-previous.x,pose.y-previous.y)).toBeLessThan(.4);
          expect(Math.abs(pose.turn-previous.turn)).toBeLessThan(1);
          expect(Math.abs(pose.x)).toBeLessThan(60);expect(pose.y).toBeGreaterThan(-114);expect(pose.y).toBeLessThan(80);
          previous=pose;
        }
        const start=effect.mote(c,index,1,Infinity),end=effect.mote(c,index,effect.duration-1,Infinity);
        expect(Math.hypot(start.x,start.y)).toBeLessThan(.01);
        expect(Math.hypot(end.x-previous.x,end.y-previous.y)).toBeLessThan(.01);
      }
    }
  });
  it("unfurls 3–5 D/E/F petals and tilts on both apparent axes", () => {
    const effect=LETTER_EFFECT_MODULES.petals,variants=new Set<string>();
    for(const [seed,count] of [[.01,3],[.5,4],[.99,5]]){
      const c=clock(seed!),poses=Array.from({length:5},(_,i)=>effect.mote(c,i,350,Infinity));
      expect(poses.filter(p=>p.opacity>0)).toHaveLength(count!);
      poses.forEach((pose,i)=>{
        variants.add(pose.sprite);const later=effect.mote(c,i,700,Infinity);
        expect(later.sprite).toBe(pose.sprite);expect(later.turn).not.toBe(pose.turn);
        expect(later.scale).not.toBe(pose.scale);expect(later.scaleX).not.toBe(pose.scaleX);
        expect(effect.mote(c,i,1100,Infinity).y).toBeGreaterThan(effect.mote(c,i,800,Infinity).y);
      });
    }
    expect([...variants].sort()).toEqual(["petal-D","petal-E","petal-F"]);
  });
  it("uses one core, one short ring, one silk and three shrinking wing droplets", () => {
    const effect=LETTER_EFFECT_MODULES.butterflies,c=clock(.25);
    const poses=Array.from({length:effect.count},(_,i)=>effect.mote(c,i,220,Infinity));
    expect(poses.filter(p=>p.sprite===SPIRIT_ART.core)).toHaveLength(1);
    expect(poses.filter(p=>p.sprite===SPIRIT_ART.silk)).toHaveLength(1);
    expect(poses.filter(p=>p.sprite===SPIRIT_ART.ring)).toHaveLength(1);
    expect(effect.mote(c,4,251,Infinity).opacity).toBeLessThan(1e-10);
    for(let i=8;i<11;i++){
      expect(effect.mote(c,i,350,Infinity).scale).toBeLessThan(effect.mote(c,i,220,Infinity).scale);
      expect(effect.mote(c,i,350,Infinity).y).toBeGreaterThan(effect.mote(c,i,220,Infinity).y);
    }
  });
  it.each(["butterflies", "petals"] as const)("clears the live letter row during %s emergence", name => {
    const effect=LETTER_EFFECT_MODULES[name],c=clock(.4);
    for(let age=160;age<effect.duration;age+=16) expect(effect.mote(c,0,age,Infinity).y).toBeLessThan(-22);
  });
  it("caps painted bodies and auxiliary RGB, leaving only the core eligible for a brighter accent", () => {
    const f=fixture("butterflies"),pixels=new Uint8ClampedArray([255,240,230,180]);
    Object.assign(f.ctx,{getImageData:()=>({data:pixels}),putImageData:vi.fn()});
    for(const sprite of [SPIRIT_ART.glow,SPIRIT_ART.silk,"butterfly-A"] as const){
      pixels.set([255,240,230,180]);
      tintedLetterImage(f.doc as unknown as Document,sprite,"sakura-dawn");
      expect([...pixels]).toEqual([229,229,229,180]);
    }
    pixels.set([255,240,230,180]);
    tintedLetterImage(f.doc as unknown as Document,SPIRIT_ART.core,"sakura-dawn");
    expect([...pixels]).toEqual([255,240,230,180]);
  });
  it.each(["butterflies", "petals"] as const)("retires old %s auxiliaries before bodies at eight keys per second", name=>{
    const effect=LETTER_EFFECT_MODULES[name],main=name==='butterflies'?1:5;
    const poses=Array.from({length:16},(_,i)=>{
      const c=new WordDeparture(release(i),i*125,.4);
      return {c,aux:effect.mote(c,main,1900,Infinity),body:effect.mote(c,0,1900,Infinity)};
    });
    expect(poses.filter(p=>p.aux.opacity>0)).toHaveLength(4);
    expect(poses.some(p=>p.aux.opacity===0&&p.body.opacity>0)).toBe(true);
    expect(effect.count).toBeLessThanOrEqual(12);
  });
  it.each(["butterflies", "petals"] as const)("uses the capped pool, painted sprites and stationary reduced fade for %s", effect => {
    const f = fixture(effect);
    for (let i = 0; i < 24; i++) f.capture(i);
    expect(f.flight.has("letter-7", 200)).toBe(false); expect(f.flight.has("letter-8", 200)).toBe(true);
    f.flight.paint(250, false, () => []);
    expect(f.ctx.drawImage).toHaveBeenCalled(); expect(f.ctx.rotate.mock.calls.some(call => call[0] !== 0)).toBe(true);
    const created = f.doc.created;
    f.flight.paint(260, false, () => []); expect(f.doc.created).toBe(created);
    f.flight.dispose();
    const reduced = fixture(effect); reduced.capture(0, true); reduced.flight.paint(60, true, () => []);
    expect(reduced.ctx.drawImage).not.toHaveBeenCalled(); expect(reduced.ctx.fillText).toHaveBeenCalledWith("a", 0, 0);
    expect(reduced.ctx.translate).toHaveBeenCalledWith(88, 616); expect(reduced.ctx.rotate).toHaveBeenCalledWith(0);
    expect(reduced.flight.has("letter-0", 119, true)).toBe(true); expect(reduced.flight.has("letter-0", 120, true)).toBe(false);
  });
});
