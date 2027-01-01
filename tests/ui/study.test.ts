import { expect, it } from "vitest";
import { bone } from "../../src/ui/portrait/body";
import { PlayerBody, weights } from "../../src/ui/portrait/players";
import { scholar } from "../../src/ui/portrait/scholar";

it("keeps the scholar planted through the full study sequence",()=>{
  const actor=new PlayerBody("real-f7",8.22);
  const anchors=[...scholar.knees,...scholar.ankles,[494,1456],[579,1482]] as const;
  let slip=0, smile=0, book=0, hinge=0, wrist=0;
  for(let i=0;i<1200;i++){
    actor.advance(i/60);
    for(const [x,y] of anchors){
      const [a,b,f]=weights("real-f7","body",x!,y!) as [number,number,number];
      const dx=actor.dx(a,x!,y!)*(1-f)+actor.dx(b,x!,y!)*f;
      const dy=actor.dy(a,x!,y!)*(1-f)+actor.dy(b,x!,y!)*f;
      slip=Math.max(slip,Math.hypot(dx,dy));
    }
    smile=Math.max(smile,actor.smile);
    book=Math.max(book,Math.abs(actor.dy(bone.handL,585,460)-actor.dy(bone.ribs,585,460)));
    wrist=Math.max(wrist,Math.abs(actor.rotation(bone.handR)-actor.rotation(bone.head)));
    const diff=(i:number)=>[actor.dx(i,561,129),actor.dy(i,561,129)] as const;
    const [x,y]=diff(bone.finger), [u,v]=diff(bone.head);
    hinge=Math.max(hinge,Math.hypot(x-u,y-v));
  }
  expect(slip).toBe(0);
  expect(smile).toBe(.5);
  expect(book).toBeGreaterThan(6);
  expect(wrist).toBeGreaterThan(.025);
  expect(hinge).toBeLessThan(2.6);
});

it("keeps both irises rigid in the head frame for a minute with one soft blink per cycle",()=>{
  for(const seed of [0,8.22,21.54,51.6]){
    const actor=new PlayerBody("real-f7",seed);
    let start=-1,previous=-1,cycles=0,drift=0;
    for(let frame=0;frame<3600;frame++){
      actor.advance(frame/60);
      for(const [x,y,w,slope] of [[491.5,135.5,11,-.17],[531.5,130.5,7,-.33]] as const){
        const point=(u:number)=>{
          const v=y+slope*(u-x);
          const [a,b,k]=weights("real-f7","body",u,v) as [number,number,number];
          return [u+actor.dx(a,u,v)*(1-k)+actor.dx(b,u,v)*k,
                  v+actor.dy(a,u,v)*(1-k)+actor.dy(b,u,v)*k] as const;
        };
        const [cx,cy]=point(x);
        for(const corner of [x-w,x+w]){
          const [px,py]=point(corner);
          drift=Math.max(drift,Math.abs(Math.hypot(px-cx,py-cy)-w*Math.hypot(1,slope)));
        }
      }
      if(actor.blink>0 && start<0){
        start=frame;
        if(previous>=0){
          expect(start-previous).toBeGreaterThanOrEqual(420);
          expect(start-previous).toBeLessThanOrEqual(720);
        }
        previous=start;
      }
      if(actor.blink===0 && start>=0){
        expect((frame-start)/60).toBeGreaterThanOrEqual(.26);
        expect((frame-start)/60).toBeLessThanOrEqual(.34);
        cycles++;
        start=-1;
      }
    }
    expect(cycles).toBeGreaterThanOrEqual(5);
    expect(drift).toBeLessThan(.3);
  }
});
