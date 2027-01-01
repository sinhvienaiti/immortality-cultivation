import { expect, it } from "vitest";
import { attempt, m10 } from "../../src/ui/portrait/m10";
import { seatFor } from "../../src/ui/portrait/seat-frame";
import { SeatedBody } from "../../src/ui/portrait/seat-body";
import { bone } from "../../src/ui/portrait/body";
import { m9 } from "../../src/ui/portrait/m9";

it("uses the seated paintings only on their respective sheets",()=>{
  expect(seatFor("settings")?.id).toBe("m10");
  expect(seatFor("realm")?.id).toBe("m9");
  expect(seatFor("goals")).toBeUndefined();
});

it("settles the tool with distinct attempts and no jump over a minute",()=>{
  for(const seed of [0,1.5,21.54,72.8]){
    const out=new Float32Array(3);
    let last=0, jump=0, peak=0;
    const peaks=new Set<number>();
    for(let i=0;i<3600;i++){
      attempt(i/60,seed,out);
      const twist=out[0]!;
      jump=Math.max(jump,Math.abs(twist-last));
      peak=Math.max(peak,Math.abs(twist));
      if(i%402===401){
        peaks.add(Math.round(peak*100));
        peak=0;
        expect(out.every(v=>v===0)).toBe(true);
        expect(Math.abs(twist)).toBe(0);
      }
      last=twist;
    }
    expect(jump).toBeLessThan(.09);
    expect(peaks.size).toBeGreaterThan(4);
  }
});


for(const seat of [m9,m10]) {
  it(seat.id+" locks support and keeps both wrists joined over a minute",()=>{
    let separation=0, drift=0;
    for(const offset of [0,8.22,51.6,109.7]){
      const b=new SeatedBody(seat,offset);
      for(let n=0;n<3600;n++){
        b.advance(n/60);
        for(const side of [0,1]){
          const hand=bone.handL+3*side;
          const w=seat.body.arms[side]![2], ankle=seat.body.ankles[side]!;
          separation=Math.max(separation,Math.hypot(
            b.dx(hand,...w)-b.dx(hand-1,...w), b.dy(hand,...w)-b.dy(hand-1,...w)));
          drift=Math.max(drift,Math.abs(b.dx(bone.shinL+side,...ankle)),Math.abs(b.dy(bone.shinL+side,...ankle)));
        }
        if(seat.id==="m10"){
          const x=b.dx(bone.handL,547,336)-3.2-b.dx(bone.handR,547,336);
          const y=b.dy(bone.handL,547,336)-b.dy(bone.handR,547,336);
          separation=Math.max(separation,Math.hypot(x,y));
        }
      }
    }
    expect(separation).toBeLessThan(.001);
    expect(drift).toBeLessThan(.001);
  });
}
