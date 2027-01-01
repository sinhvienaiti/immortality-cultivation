import { expect, it } from "vitest";
import { Body, bone } from "../../src/ui/portrait/body";
import { hero } from "../../src/ui/moon-lake/hero";
import { f3 } from "../../src/ui/portrait/f3";
import { f9 } from "../../src/ui/portrait/f9";
import { behind, over } from "../../src/ui/moon-lake/wind";
import { LakeWind, rows } from "../../src/ui/portrait/motion";
import { layout } from "../../src/ui/portrait/rig";

for(const rig of [hero,f3.body,f9.body]){
  it("keeps feet planted and moves both arms and knees in each 3s window "+rig.seed,()=>{
    const b=new Body(rig,8.22);
    const tracks=[
      [bone.hip,rig.pelvis],[bone.shinL,rig.knees[0]],[bone.shinR,rig.knees[1]],
      [bone.handL,rig.arms[0][2]],[bone.handR,rig.arms[1][2]]
    ] as const;
    const paths=tracks.map(()=>[0]);
    const point=(id:number,p:[number,number])=>[b.dx(id,...p),b.dy(id,...p)] as const;
    b.advance(0);
    let prev=tracks.map(([id,p])=>point(id,p));
    let slip=0, gap=0;
    for(let i=1;i<=840;i++){
      b.advance(i/60);
      const current=tracks.map(([id,p])=>point(id,p));
      current.forEach(([x,y],j)=>{
        const [u,v]=prev[j]!, path=paths[j]!;
        path.push(path[i-1]!+rig.scale*Math.hypot(x-u,y-v));
      });
      prev=current;
      for(let j=0;j<2;j++){
        slip=Math.max(slip,Math.hypot(...point(bone.shinL+j,rig.ankles[j]!)));
        const [x,y]=point(bone.thighL+j,rig.knees[j]!);
        const [u,v]=point(bone.shinL+j,rig.knees[j]!);
        gap=Math.max(gap,Math.hypot(x-u,y-v));
      }
    }
    expect(slip).toBeLessThan(.001);
    expect(gap).toBeLessThan(.001);
    for(const path of paths) expect(Math.min(...path.slice(180).map((n,i)=>n-path[i]!))).toBeGreaterThan(1);
    const pose=b.pose.slice();
    b.advance(0);
    b.advance(14);
    expect(b.pose).toEqual(pose);
  });
}

it("keeps the loose hair, shoulder fur and leather in their own gust ranges at 1080p",()=>{
  for(const hunter of [false,true]){
    const rig=hunter?f9.body:hero;
    const parts=hunter?layout(f9).parts:[...behind,...over];
    const body=new Body(rig,8.22);
    const wind=new LakeWind();
    const peak=new Map<string,number>();
    for(let i=0;i<=840;i++){
      const t=i/60;
      body.advance(t);
      wind.advance(t,8.22);
      for(const part of parts){
        const mount=rig.mounts[part.name]!;
        const v=wind.bend(part,t,hunter?f9.gain:1,body.rotation(bone[mount]));
        const [x,y,u,w]=part.spine;
        const end=(Math.hypot(u-x,w-y)-part.bounds[1])/part.bounds[3];
        const sample=Math.max(0,Math.min(rows,end*rows));
        const j=Math.min(rows-1,Math.floor(sample));
        const at=(k:number)=>v[k]!+(sample-j)*(v[k+4]!-v[k]!);
        const px=rig.scale*Math.hypot(at(4*j),at(4*j+1));
        peak.set(part.name,Math.max(px,peak.get(part.name)??0));
      }
    }
    function check(names:string[],lo:number,hi:number){
      for(const name of names){
        expect(peak.get(name),name).toBeGreaterThanOrEqual(lo);
        expect(peak.get(name),name).toBeLessThanOrEqual(hi);
      }
    }
    if(hunter){
      check(["braid","temple","plait"],22,32);
      check(["feathers","fur"],4,7);
      check(["leather"],12,18);
    } else check(["hair1","hair2","hair3","hair4","wisp"],40,50);
  }
});
