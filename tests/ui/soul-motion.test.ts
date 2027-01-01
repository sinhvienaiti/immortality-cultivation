import { it, expect } from "vitest";
import { Vector3 } from "three";
import { breath, letterRole, refuse, soulOpacity, strike, strikeShape } from "../../src/ui/soul-motion";
import { face, StrikePool } from "../../src/ui/soul-strike";
import { HUD_INK, textContrast } from "../../src/ui/hud-legibility";

it("dims only the secondary fill, keeping an opaque ink contour",()=>{
  expect([soulOpacity(2,true),soulOpacity(0,false),soulOpacity(0,true)]).toEqual([
    {rim:.80,letters:1},{rim:.65,letters:1},{rim:.40,letters:.75}]);
  for(const colour of ["#fff9e8","#ffe3a0","#bfbbae"]) expect(textContrast(colour,HUD_INK)).toBeGreaterThan(7);
});
it("keeps Kaisei glyphs at their original advances through typing and undo",()=>{
  expect(face.file).toBe("KaiseiDecol-Bold.ttf");
  expect(face.weight).toBe(700);
  const roles=(typed:number)=>[0,1,2].map(i=>letterRole(i,typed));
  expect(roles(2)).toEqual(["is-done","is-done","is-next"]);
  expect(roles(1)).toEqual(["is-done","is-next",""]);
  for(let t=0;t<5000;t+=17) {
    const next=breath(t,2,1,true),other=breath(t,3,1);
    expect(Math.abs(next.y)).toBeLessThanOrEqual(.03);
    expect(next.scale).toBe(1);
    expect(Math.abs(other.y)).toBeLessThanOrEqual(.08);
    expect(Math.abs(other.rot)).toBeLessThanOrEqual(2);
  }
});
it("uses twelve frames, exchanging inks, eroding the ring and scaling the finish",()=>{
  const a=Array.from({length:13},(_,i)=>strike(i*1000/60));
  expect(a.filter(p=>p.on)).toHaveLength(12);
  expect(a.slice(0,6).map(p=>p.flip)).toEqual([0,1,0,1,0,0]);
  expect(a[0]!.scale).toBe(3); expect(a[3]!.scale).toBe(1);
  expect(a[6]!.scale).toBeCloseTo(1.12); expect(a[6]!.spikes).toBe(0);
  expect(a[9]!.ringCut).toBeCloseTo(.5); expect(a[12]!.ringCut).toBe(1);
  expect(strike(0,1.35).scale).toBeCloseTo(3.7);
  expect(strike(50,1,true)).toMatchObject({scale:1,spikes:0,ring:0,flip:0,on:true});
  expect(strike(120,1,true).on).toBe(false);
  expect(refuse(10)).toBeGreaterThan(0); expect(refuse(120)).toBeCloseTo(0);
  let last=-1;
  for(let i=0;i<100;i++) {
    const s=strikeShape(i,8,last); expect(s.shape).not.toBe(last); last=s.shape;
  }
});
it("starts on paint, cancels only undone letters and pins a finish beyond orb recycling",()=>{
  const pool=new StrikePool(), at=new Vector3(1,2,3);
  pool.trigger(1,0,"a",-.5,at);pool.trigger(1,1,"b",0,at);
  pool.trigger(2,3,"c",0,at,true);
  at.set(0,0,0); pool.cancel(1,1); pool.advance(1000,false,false);
  expect(pool.hits[0]!.pose.scale).toBe(3);
  expect(pool.hits[1]!.id).toBe(-1);
  expect(pool.hits[2]!.at.toArray()).toEqual([1,2,3]);
  pool.advance(1100,false,true);
  expect(pool.hits.every(h=>h.id===-1)).toBe(true);
});
it("does not lose strikes at 15 keys/s",()=>{
  const pool=new StrikePool(), at=new Vector3(), originals=new Set(pool.hits);
  expect(originals.size).toBe(12);
  for(let frame=0;frame<600;frame++){
    if(frame%4===0) pool.trigger(frame,0,"a",0,at);
    pool.advance(frame*1000/60,false,false);
    const active=pool.hits.filter(h=>h.id!==-1);
    expect(active).toHaveLength(Math.min(3,1+Math.floor(frame/4)));
    expect(active.every(h=>originals.has(h))).toBe(true);
  }
});
