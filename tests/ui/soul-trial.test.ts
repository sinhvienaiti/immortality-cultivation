import { SoulStrip } from "../../src/ui/soul-film";
import { placeFrontCamera } from "../../src/view/renderer";
import { expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { soulPose, soulWidth, SoulProjection, soulLayout, intersects } from "../../src/ui/soul-layout";
import { goldenLayout } from "../../src/ui/golden-soul";
import { SoulEvents } from "../../src/ui/soul-events";
import { soulPrice, soulCooldown } from "../../src/ui/soul-strip";
import { showSouls } from "../../src/ui/soul-bar";
import { HUD_INK, textContrast } from "../../src/ui/hud-legibility";
import type { SoulBubble } from "../../src/content/types";
import { heroZone } from "../../src/ui/screen-zones";

const words=["air","wind","river","school","morning","mountain","sun","word","water","wisdom","welcome","woodland"];
// Kaisei Decol Bold Latin, cmap + hmtx, unitsPerEm = 1000.
const advances=[544,610,540,606,545,390,552,636,344,380,592,346,920,632,620,608,608,444,446,372,628,574,852,572,594,480];
const width=(s:string)=>soulWidth([...s].reduce((a,c)=>a+advances[c.charCodeAt(0)-97]!/1000+.05,0),1);
const bubble=(word:number,text="wind"):SoulBubble=>({word,id:word+1,text,from:"ground",typed:0,born:0,until:540});
function view(w:number,h:number) {
  const cam=new PerspectiveCamera(28,w/h,1,400), a=42*Math.PI/180;
  cam.position.set(0,52.8*Math.sin(a),52.8*Math.cos(a)-7.55);
  cam.lookAt(0,0,-7.55); cam.updateMatrixWorld();
  return cam;
}

it.each([[1280,720],[1920,1080],[2560,1080]])("places 1,000 sets of six at %i × %i", (w,h)=>{
  const cam=view(w,h),c=new SoulProjection().set(cam,w,h);
  const pt=new Vector3();
  const hard=[heroZone((x,y,z,out)=>{
    pt.set(x,y,z).project(cam);out.x=(pt.x+1)*w/2;out.y=(1-pt.y)*h/2;out.visible=true;return out;
  },{x:0,z:0}),{x:0,y:0,w,h:h*.11},{x:.84*w,y:0,w:.16*w,h:.2*h}];
  let pairs=0,cover=0,near=0,close=0,n=0,wide=0,miss=0;
  for(let seed=1;seed<=1000;seed++) {
    let r=seed;
    const random=()=>((r=Math.imul(1664525,r)+1013904223)>>>0)/4294967296;
    const list=Array.from({length:6},(_,i)=>bubble(i,words[Math.floor(random()*words.length)]));
    const poses=list.map((b,i)=>{
      const p=soulPose();p.emWidth=width(b.text);
      p.wide=seed%5===0 && i===0;
      if (p.wide) p.source.set(0,0,-17);
      else if(seed%10===1) p.source.set((random()-.5)*3,0,-10+3*(random()-.5));
      else p.source.set((random()-.5)*30,0,-18+random()*15);
      return p;
    });
    for(const tick of [0,27,48,96,180]){
      soulLayout(seed,tick,list,poses,c,hard,null,1/60);
      for(const [i,p] of poses.entries()){
        if(!tick){
          if(p.wide){wide++; if(p.y<h*.16||p.y>h*.24)miss++;continue;}
          pt.copy(p.source).project(cam);
          if(Math.abs(pt.x)<=.76 && pt.y>=-.24 && pt.y<=.64){
            const d=Math.hypot(p.source.x-p.rest.x,p.source.z-p.rest.z);
            n++;if(d<=6.00001)near++;if(d<=4.00001)close++;
          }
          continue;
        }
        if(hard.some(a=>intersects(p.x,p.y,p.w/2,p.h/2,a)))cover++;
        for(let j=0;j<i;j++){
          const q=poses[j]!;
          if(Math.abs(p.x-q.x)<(p.w+q.w)/2 && Math.abs(p.y-q.y)<(p.h+q.h)/2)pairs++;
        }
      }
    }
  }
  console.log({w,h,pairs,cover,wide,miss,n,near:near/n,close:close/n});
  expect({pairs,cover,miss}).toEqual({pairs:0,cover:0,miss:0});
  expect(near/n).toBeGreaterThanOrEqual(.8);
  expect(close/n).toBeGreaterThanOrEqual(.5);
});
it("uses the rendering lens and keeps a lock in metres",()=>{
  const cam=view(1920,1080), c=new SoulProjection().set(cam,1920,1080);
  const p=soulPose(),b=bubble(0);
  p.emWidth=width(b.text);p.source.set(-5,0,-10);
  soulLayout(9,120,[b],[p],c,[],null,.016);
  const at=p.centre.clone(); b.typed=1;
  cam.position.x+=.35;cam.rotateY(.07);cam.fov=23;cam.updateProjectionMatrix();cam.updateMatrixWorld();
  c.set(cam,1920,1080);
  soulLayout(9,150,[b],[p],c,[],null,.016);
  expect(p.centre).toEqual(at);
  at.project(cam);
  expect(Math.hypot(p.x-(at.x+1)*960,p.y-(1-at.y)*540)).toBeLessThan(1);
  expect(new Set(words.map(width)).size).toBe(words.length);
  expect(textContrast("#e9fbf6",HUD_INK)).toBeGreaterThan(7);
});
it("isolates seats, releases, reused indexes and rejected shortcuts",()=>{
  const bus=new SoulEvents(1), b=bubble(3);
  bus.remember([b]);bus.attempts.push(2);
  bus.read([{type:"word-progress",seat:0,word:3,tick:4,result:"wrong",typed:1,letter:2},
    {type:"word-progress",seat:1,word:3,tick:4,result:"lock",typed:1,letter:22},
    {type:"rejected",tick:4,command:"soul-cast",reason:"cooldown"}]);
  expect(bus.pending.map(s=>s.key)).toEqual(["soul-1-4"]);
  expect(bus.rejected).toEqual([2]);bus.clear();
  bus.remember([{...b,id:9}]);
  bus.read([{type:"word-progress",seat:1,word:3,tick:5,result:"back",typed:0,letter:22}]);
  expect(bus.pending[0]).toMatchObject({key:"soul-1-9",kind:"back"});
});
it("gates play and computes the store and shared sweep",()=>{
  expect([showSouls(true,false,false),showSouls(true,true,false),showSouls(false,false,false),showSouls(true,false,true)]).toEqual([true,false,false,false]);
  expect([soulPrice(3,8),soulPrice(8,8),soulCooldown(145,100)]).toEqual(["3/8","8",.5]);
});
const fieldOf=async(place?:(camera:unknown)=>void)=>{
  const {Scene,TextureLoader,Texture}=await import("three");
  const {vi}=await import("vitest");
  const {SoulField}=await import("../../src/view/souls/field");
  const mock=vi.spyOn(TextureLoader.prototype,"load").mockImplementation(()=>new Texture());
  const {FlameField6}=await import("../../src/view/souls/hoa6-field");
  const scene=new Scene(), stage=place ? new FlameField6(scene,place) : new SoulField(scene,()=>{});
  return {scene,stage,done(){stage.dispose();mock.mockRestore();}};
};
it("shows energy first and its word after, from a beast and from the sky; an early key hurries it",async()=>{
  const {stage,scene,done}=await fieldOf();
  try {
    const cam=view(1920,1080), c=stage.projection.set(cam,1920,1080);
    const p=soulPose(), q=soulPose(), r=soulPose(), poses=[p,q,r];
    p.source.set(5,0,-8);r.source.set(-6,0,-9);p.emWidth=width("morning");q.emWidth=width("ice");r.emWidth=width("wind");
    const bubbles=[bubble(0,"morning"),{...bubble(1,"ice"),from:"sky" as const},bubble(2)];
    const whole=[0,0,0]; let most=0;
    for(let t=0;t<=150;t++) {
      if(t===30) bubbles[2]!.typed=1;
      soulLayout(12,t,bubbles,poses,c,[],null,1/60);
      stage.begin();for(const [i,o] of poses.entries()) stage.orb(o,i===1,1,false,1,i+1,undefined,!!bubbles[i]!.typed);stage.end();
      for(let i=0;i<3;i++) {
        const shown=stage.formed(i+1), row=stage.qi.rows.find(k=>k.id===i+1)!;
        if(shown>.05) expect(t/60).toBeGreaterThanOrEqual(i===2?.5:.9);
        if(shown===1 && !whole[i]) whole[i]=t/60;
        if(t>75) expect(Math.hypot(row.head[0]!-poses[i]!.centre.x,row.head[1]!-poses[i]!.centre.y,row.head[2]!-poses[i]!.centre.z)).toBeLessThan(.02);
      }
      most=Math.max(most,stage.qi.rows.filter(k=>k.id>=0).length);
    }
    expect(most).toBe(3);
    expect(whole[0]).toBeCloseTo(1,1);expect(whole[1]).toBeCloseTo(1,1);
    // Half a second in, a key: whole within a tenth of a second or so.
    expect(whole[2]).toBeLessThan(.64);
  } finally {done();}
  expect(scene.children).toHaveLength(0);
});
it("goes home in the same row and gives it back",async()=>{
  const {stage,done}=await fieldOf(), {soulBurst}=await import("../../src/view/souls/field");
  try {
    stage.projection.set(view(1920,1080),1920,1080);
    const bursts=[0,1,2,3].map(i=>Object.assign(soulBurst(),{id:i+1,start:i*150,w:2,h:1,drops:7}));
    for(const [i,b] of bursts.entries()) b.at.set(i*4-6,2,-8);
    for(let f=0;f<130;f++) {
      stage.begin(1/60);for(const b of bursts) stage.burst(b,f*1000/60,{x:0,z:0},1);stage.end();
      expect(stage.qi.rows.filter(k=>k.id>=0).length).toBeLessThanOrEqual(4);
    }
    expect(stage.qi.rows.every(k=>k.id<0)).toBe(true);
  } finally {done();}
});
it("retains a visible word under a new warning, stays still when reduced",()=>{
  const c=new SoulProjection().set(view(1920,1080),1920,1080);
  const p=soulPose(), b=bubble(0);
  p.emWidth=width(b.text);p.source.set(-5,0,-10);
  soulLayout(9,120,[b],[p],c,[],null,.016,true);
  const before=p.centre.clone();
  soulLayout(9,130,[b],[p],c,[],null,.016,true);
  expect(p.centre.equals(before)).toBe(true);
  soulLayout(9,131,[b],[p],c,[{x:p.x-20,y:p.y-20,w:40,h:40}],null,.016);
  expect(p.blocked).toBe(true);expect(p.rest.distanceTo(before)).toBeLessThanOrEqual(.08001);
});

it("holds a word where it was locked and lets it float again on Backspace",()=>{
  const c=new SoulProjection().set(view(1920,1080),1920,1080);
  const p=soulPose(), b=bubble(0);
  p.emWidth=width(b.text); p.source.set(6,.08,-10);
  const tick=(t:number)=>soulLayout(22,t,[b],[p],c,[],null,1/60);
  tick(0);tick(30);
  const start=p.centre.clone();
  b.typed=1;tick(31);tick(181);
  expect(p.centre).toEqual(start);
  b.typed=0;tick(182);
  expect(p.centre.distanceTo(start)).toBeLessThan(.15);
  tick(230);
  expect(p.centre.y).not.toBe(start.y);
});
it("places the words with the last camera of the frame",async()=>{
  const seen:unknown[]=[], {stage,scene,done}=await fieldOf(lens=>seen.push(lens));
  try {
    const cam=view(1920,1080), mesh=scene.getObjectByName("souls-fire") as import("three").Mesh;
    stage.projection.set(cam,1920,1080);
    stage.begin();stage.end();
    // Also with no soul left: meanings and strikes still follow the camera.
    expect(mesh.visible).toBe(true);
    mesh.onBeforeRender(null as never,scene,cam,mesh.geometry,mesh.material as never,null as never);
    expect(seen).toEqual([cam]);
  } finally {done();}
});

it.each([[1280,720],[1920,1080],[2560,1080]])("separates simultaneous ascents and descents through the whole approach at %i × %i",(w,h)=>{
  const cam=view(w,h),c=new SoulProjection().set(cam,w,h),pt=new Vector3();
  const hard=[heroZone((x,y,z,out)=>{
    pt.set(x,y,z).project(cam);out.x=(pt.x+1)*w/2;out.y=(1-pt.y)*h/2;out.visible=true;return out;
  },{x:0,z:0}),{x:0,y:0,w,h:h*.11}];
  let pairs=0,cover=0,behindHud=0;
  for(let seed=1;seed<=1000;seed++) {
    let r=seed;
    const random=()=>((r=Math.imul(1664525,r)+1013904223)>>>0)/4294967296;
    const list=Array.from({length:6},(_,i):SoulBubble=>({...bubble(i),from:i%3===1?"sky":"ground"}));
    const poses=list.map(()=>{
      const p=soulPose();
      p.emWidth=2.6+4.5*random();
      p.source.set((random()-.5)*6,0,-10+5*(random()-.5));
      return p;
    });
    for(let tick=0;tick<=180;tick+=3){
      soulLayout(seed,tick,list,poses,c,hard,null,.05);
      for(let i=0;i<poses.length;i++) {
        const p=poses[i]!;
        if(!tick && list[i]!.from==="sky" && p.y<h*.12)behindHud++;
        if(tick<27) continue;
        if(hard.some(a=>intersects(p.x,p.y,p.w/2,p.h/2,a)))cover++;
        for(let j=0;j<i;j++) {
          const q=poses[j]!;
          if(Math.abs(p.x-q.x)<(p.w+q.w)/2 && Math.abs(p.y-q.y)<(p.h+q.h)/2)pairs++;
        }
      }
    }
  }
  expect({pairs,cover,behindHud}).toEqual({pairs:0,cover:0,behindHud:0});
});

it.each([[1280,720],[1920,1080],[2560,1080]])("reserves the complete golden sprite against six souls, hero and HUD at %i × %i",(w,h)=>{
  const cam=view(w,h), c=new SoulProjection().set(cam,w,h), pt=new Vector3();
  const hard=[heroZone((x,y,z,out)=>{
    pt.set(x,y,z).project(cam);out.x=(pt.x+1)*w/2;out.y=(1-pt.y)*h/2;out.visible=true;return out;
  },{x:0,z:0}),{x:0,y:0,w,h:.12*h},{x:.84*w,y:0,w:.16*w,h:.2*h},{x:0,y:.91*h,w,h:.09*h}];
  const posture={x:0,y:0,w:Math.min(.34*w,490)+Math.min(.0166*w,32),h:145};
  const compact=goldenLayout(w,h,1.5,26,posture.h>h*.14?posture.w:0).art;
  expect(intersects(compact.x+compact.w/2,compact.y+compact.h/2,compact.w/2,compact.h/2,posture)).toBe(false);
  let overlaps=0;
  for(let seed=1;seed<=200;seed++) {
    let r=seed;
    const random=()=>((r=Math.imul(1664525,r)+1013904223)>>>0)/4294967296;
    const list=Array.from({length:6},(_,i):SoulBubble=>({...bubble(i,words[Math.floor(random()*words.length)]),from:i%3===1?"sky":"ground"}));
    const poses=list.map(b=>{
      const p=soulPose();
      p.emWidth=width(b.text);p.source.set((random()-.5)*30,.08,-18+random()*15);
      return p;
    });
    // Extremes cover the widest possible body of each aspect, including the tail.
    const layouts=[goldenLayout(w,h,1,12.62),goldenLayout(w,h,1.5,26)];
    expect(layouts.map(l=>l.aspect)).toEqual([6,9]);
    for(const {art:a,w:body} of layouts) {
      expect(body).toBeLessThanOrEqual(Math.min(.46*w,.82*h));
      expect(hard.some(rect=>intersects(a.x+a.w/2,a.y+a.h/2,a.w/2,a.h/2,rect))).toBe(false);
    }
    for(let tick=0;tick<=180;tick+=3){
      soulLayout(seed,tick,list,poses,c,hard,null,.05);
      for(const p of poses) {
        c.project(p,p.centre.x,p.centre.y,p.centre.z);
        if(layouts.some(l=>intersects(p.x,p.y,p.w/2,p.h/2,l.art))) overlaps++;
      }
    }
  }
  expect(overlaps).toBe(0);
});

it.each([1440,1920,2520])("carries locked and loose landings through movement and the film strip at width %i", w=>{
  const h=1080, cam=view(w,h), c=new SoulProjection(), strip=new SoulStrip();
  const list=[bubble(0,"mountain"),bubble(1),{...bubble(2),from:"sky" as const}];
  const poses=list.map((b,i)=>{
    const p=soulPose();
    p.emWidth=width(b.text);
    p.source.set(i ? 80 : -80,.08,-30);
    return p;
  });
  const held=poses[0]!, source=held.source.clone(), screen=new Vector3();
  let edge=Infinity, error=0, homeX=0, homeY=0;
  for(let i=0;i<=360;i++) {
    const hero={x:i*5/60,z:-18+i*5/60};
    placeFrontCamera(cam,hero); c.set(cam,w,h);
    const film=i>=90 && i<240;
    strip.begin(film,cam,hero);
    for(const p of poses) strip.reserve(p);
    if(i===1) list[0]!.typed=2;
    soulLayout(1,120+i,list,poses,c,[],null,1/60,false,cam.position);
    for(const p of poses) {
      strip.place(p,c,cam,1/60,false);
      screen.copy(p.draw).project(cam);
      error=Math.max(error,Math.abs((1+screen.x)*w/2-p.x),Math.abs((1-screen.y)*h/2-p.y));
      edge=Math.min(edge,p.x-p.w/2,w-p.x-p.w/2,p.y-p.h/2,h-p.y-p.h/2);
    }
    if(!i) { homeX=held.x; homeY=held.y; }
    if(i===150) expect(held.y/h).toBeCloseTo(.625,8);
    if(!film && !held.slide) error=Math.max(error,Math.hypot(held.x-homeX,held.y-homeY));
  }
  expect(held.locked).toBe(true);
  expect(held.source).toEqual(source);
  expect(edge).toBeGreaterThan(0);
  expect(error).toBeLessThan(.001);
});
