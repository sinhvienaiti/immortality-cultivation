import { expect,it } from "vitest";
import { bone } from "../../src/ui/portrait/body";
// @ts-expect-error The relief worker is plain JavaScript outside the TypeScript graph.
import { boneCount, point, pose } from "../../src/ui/relief/lakeside-rig.js";
import { expression, PlayerBody, weights } from "../../src/ui/portrait/players";

it("joins the registered takes to rest without sampling a neighbouring take",()=>{
  const starts:number[]=[];
  let live=false;
  for(let n=0;n<60*90;n++){
    const [frame,opacity]=expression(n/60,8.22);
    expect(frame%60).toBeLessThan(59);
    if(!live&&opacity>0)starts.push(n);
    live=opacity>0;
  }
  expect(new Set(starts.slice(1).map((s,i)=>s-starts[i]!)).size).toBeGreaterThan(5);
});

it.each(["f5","f8"] as const)("keeps %s planted, moving both hands throughout a phrase",id=>{
  const actor=new PlayerBody(id,8.22);
  const hands=actor.rig.arms.map(arm=>arm[2]);
  const paths=[0,0];
  const last=hands.map(()=>[0,0]);
  for(let n=0;n<840;n++){
    actor.advance(n/60);
    expect(actor.dx(bone.foot,500,1050)).toBe(0);
    expect(actor.dy(bone.foot,500,1050)).toBe(0);
    hands.forEach(([x,y],i)=>{
      const joint=i?bone.handR:bone.handL;
      const dx=actor.dx(joint,x,y),dy=actor.dy(joint,x,y);
      const dist=Math.hypot(dx-last[i]![0]!,dy-last[i]![1]!);
      if(n){
        expect(dist).toBeLessThan(2);
        paths[i]=paths[i]!+dist;
      }
      last[i]=[dx,dy];
      if(n%180===179){
        expect(paths[i]).toBeGreaterThan(7);
        paths[i]=0;
      }
    });
  }
  expect(weights(id,"prop",0,0)[0]).toBe(id==="f8"?bone.handR:bone.finger);
});

it("keeps the lakeside player seated with both hands and lips on the flute through a phrase",()=>{
  const joints=new Float32Array(6*boneCount);
  const anchors=[[4,1505,340],[12,1253,401],[16,1414,405]] as const;
  const travel=[0,0,0];
  let slip=0;
  for(let n=0;n<720;n++){
    const time=34+n/60;
    pose(joints,time,time);
    expect(point(joints,0,1430,606)).toEqual([1430,606]);
    anchors.forEach(([bone,x,y],i)=>{
      const [u,v]=point(joints,bone,x,y);
      const [a,b]=point(joints,5,x,y);
      slip=Math.max(slip,Math.hypot(u-a,v-b));
      travel[i]=Math.max(travel[i]!,Math.hypot(u-x,v-y));
    });
  }
  expect(slip).toBeLessThan(.001);
  expect(Math.min(...travel)).toBeGreaterThan(1);
});
