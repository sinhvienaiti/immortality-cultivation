import { readdirSync, readFileSync } from "node:fs";
import { PerspectiveCamera, Quaternion, Vector3 } from "three";
import { expect, it } from "vitest";
import { SKILL_FILMS } from "../../src/content/data/skill-films";
import { SKILL_REGISTRY } from "../../src/content/data/skill-registry";
import type { SkillId } from "../../src/content/types";
import { SkillCamera } from "../../src/view/skill-camera";
import { CUTD, RATE, Sutra12wFilm } from "../../src/view/skills/forge/buddha/sutra12w";
import { HOLD17, KH17 } from "../../src/view/skills/forge/buddha/low26";
import { OneThought } from "../../src/view/skills/forge/thought/one-thought";
import { HOME, shotOf } from "../../src/view/skills/forge/palms/shot";
import { SwordGalaxyV6 } from "../../src/view/skills/forge/sword-galaxy-v6";
import { GalaxyCast } from "../../src/view/skills/van-kiem-v13/galaxy";
import { HOME_S } from "../../src/view/skills/van-kiem-v13";
import { SoulProjection, soulPose } from "../../src/ui/soul-layout";
import { SoulStrip } from "../../src/ui/soul-film";

const play = new PerspectiveCamera(28,16/9,.1,400);
play.position.set(0,22,25); play.lookAt(0,0,0); play.updateMatrixWorld();
const eye = play.clone();
const covers = (id: SkillId, t: number) => {
  const f = SKILL_FILMS[id];
  if (!f || t < f.first || t > f.last) throw Error(id+" outside film at "+t);
};

it("requires a clock probe for every camera entry point, including new views",()=>{
  const root="src/view/skills/";
  const hooks=readdirSync(root,{recursive:true,encoding:"utf8"}).filter(name=>name.endsWith(".ts") &&
    /\bcameraLift\s*\(|\bshot\.begin\(|\bframeCamera\s*\(/.test(readFileSync(root+name,"utf8")));
  expect(hooks.sort()).toEqual(["forge/buddha/sutra12w.ts","forge/palms/gale6.ts","forge/sword-galaxy-v6.ts",
    "forge/thought/one-thought.ts","forge/view.ts","skill-views.ts","van-kiem-v13.ts"]);
  expect(SKILL_REGISTRY.filter(s=>SKILL_FILMS[s.id]?.kind==="camera").map(s=>s.id).sort())
    .toEqual(["nhat-niem","nhu-lai","thien-ha-tinh-ha","van-kiem","van-phong-van"]);
  expect(SKILL_REGISTRY.filter(s=>SKILL_FILMS[s.id]?.kind==="screen").map(s=>s.id).sort())
    .toEqual(["hoa-hai","hoa-tu-quyet","kiem-khong","kiem-thuy","mua-kiem","thien-thach","tram-huyet-nguyet"]);
});

it("samples every lift, including the palm's nonlinear clock and 120-tick hold",()=>{
  // The real lift methods only need vector scratch and clocks. No GPU or art in this test.
  const thought=Object.assign(Object.create(OneThought.prototype),{
    p:new Vector3(),q:new Vector3(),t:new Vector3(),d:new Vector3(),dq:new Quaternion(),reduced:false
  });
  const palm=Object.assign(Object.create(Sutra12wFilm.prototype),{
    home:{at:new Vector3(),look:new Vector3(),fov:28},hero:new Vector3(0,0,3),active:true,f:0
  });
  const stars=Object.assign(Object.create(SwordGalaxyV6.prototype),{active:true,kicks:[],tiltCamera:false});
  let held=0, turns=0;
  for(let t=0;t<=1200;t++) {
    if(t) {
      if(palm.f>=CUTD+KH17 && held<HOLD17) held++;
      else {
        const next=palm.f+RATE(palm.f);
        palm.f=palm.f<CUTD && next>=CUTD ? CUTD+2.92 : next;
      }
    }
    for(const [id,view] of [["nhu-lai",palm],["nhat-niem",thought],["thien-ha-tinh-ha",stars]] as const) {
      eye.copy(play); view.clock=t/60; view.cameraLift(eye);
      if(!eye.position.equals(play.position)||!eye.quaternion.equals(play.quaternion)||eye.fov!==play.fov) {
        covers(id,t); turns++;
      }
    }
    if(GalaxyCast.lowAt(t/60)>0) covers("van-kiem",t);
  }
  expect(turns).toBeGreaterThan(120); expect(held).toBe(120);
  expect(SKILL_FILMS["van-kiem"]!.home).toBe(Math.ceil(HOME_S*60));
});

it.each([null,1,220,575])("tracks the Tempest path and its real-time return, cut at %s",cut=>{
  const camera = new SkillCamera(eye,0,()=>false);
  const film=SKILL_FILMS["van-phong-van"]!;
  expect(film.home).toBe(234); expect(HOME*60).toBe(film.home);
  expect(camera.begin(shotOf(play),{seat:0,castTick:0,returnSeconds:HOME})).toBeGreaterThan(0);
  for(let t=0;t<=1100;t++) {
    eye.copy(play);
    if(cut===t) camera.cancel();
    camera.frame(t,1/60,false,0,0,null);
    if(camera.showing) { covers("van-phong-van",t); if(cut!==null) expect(t).toBeLessThanOrEqual(cut+film.home); }
    camera.restore();
  }
  expect(camera.busy).toBe(false); camera.dispose();
});

it.each([[1366,768],[1920,1080],[2560,1080]])("holds six words above the bar at %i x %i",(W,H)=>{
  const band=new SoulStrip(), c=new SoulProjection().set(play,W,H);
  const poses=Array.from({length:6},()=>Object.assign(soulPose(),{emWidth:8}));
  const hero=new Vector3(.23,-.25,.99).unproject(play);
  band.begin(true,play,hero);
  for(const p of poses) band.place(p,c,play,1/60,false);
  for(const a of poses) {
    expect(a.slide).toBe(1); expect(a.y/H).toBeGreaterThan(.6);
    expect(a.y+a.h/2).toBeLessThan(.81*H);
    expect(a.x-a.w/2).toBeGreaterThan(0); expect(a.x+a.w/2).toBeLessThan(W);
    for (const b of poses) if(a!==b)
      expect(Math.abs(a.x-b.x)>=(a.w+b.w)/2 || Math.abs(a.y-b.y)>=(a.h+b.h)/2).toBe(true);
  }
  const held=poses[1]!, {x,y}=held;
  held.locked=true;
  band.begin(true,play,hero); band.reserve(held); band.place(held,c,play,1/60,false);
  expect([held.x,held.y]).toEqual([x,y]);
  band.begin(false,play,hero); band.place(held,c,play,1/8,false);
  expect(held.slide).toBeCloseTo(.5);
  band.place(held,c,play,1/60,true); expect(held.slide).toBe(0);
});

it("keeps the boss aftermath readable without creating a player window",async()=>{
  const { FilmClock }=await import("../../src/ui/soul-film");
  const { setup }=await import("../sim/survival-seek-fixture");
  const { telegraph, telegraphDef }=await import("../../src/sim/telegraph");
  const w=setup(), clock=new FilmClock(), at={x:0,z:0};
  for(const [id,duration] of [["taotie-van-phe",300],["taotie-phe-hon",324],["taotie-dong-dien-tran",382],["tuong-lieu-doc-cau",0]] as const){
    const start=w.tick, tell=telegraph(w,telegraphDef(id),null,at,at);
    w.tick++;
    clock.read(w.events.drain(),w,0);
    expect(clock.showing).toBe(true);
    expect(w.films).toBeUndefined();
    w.tick=duration ? start+duration : tell.strikeTick+61;
    clock.read([],w,0); expect(clock.showing).toBe(true);
    w.tick++; clock.read([],w,0); expect(clock.showing).toBe(false);
  }
});
