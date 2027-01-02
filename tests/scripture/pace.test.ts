import { expect, it } from "vitest";
import { advancePace, gait, pace, press, speedAt } from "../../src/scripture/swordsman/pace.js";
import { Frames } from "../../src/scripture/swordsman/frames.js";
import { attacks, type Atlas } from "../../src/scripture/swordsman/motion.js";
import { running } from "../../src/scripture/swordsman/strings.js";
// @ts-ignore The Node practice lab uses plain ES modules.
import { fixture, atlas, simulate } from "../../scripts/scripture/swordsman/check.mjs";

const full: Atlas = fixture([...attacks,"thien","choang","di","chay",...Object.keys(running),"nga","bat"]);

it("maps net WPM to ground speed and integrates ramps through the reading pause", () => {
  expect([0,1,20,35,50,90,140,160].map(speedAt)).toEqual([0,120,120,370,480,820,1100,1100]);
  expect([0,120,260,820,821].map(gait)).toEqual(["idle","walk","run","run","sprint"]);
  const start = press(pace());
  expect(advancePace(start,200).speed).toBe(60);
  expect(advancePace(start,400)).toMatchObject({ speed:120, distance:24 });
  expect(advancePace(start,1199).speed).toBe(120);
  expect(advancePace(start,1650).speed).toBe(60);
  expect(advancePace(start,2100)).toMatchObject({speed:0,distance:174});
  expect(start.clock).toBe(0);
});

it("uses only correct keys in three seconds and the median of the last five intervals", () => {
  let p=press(pace());
  for(const gap of [500,380,115,100,160,900]) p=press(advancePace(p,gap),gap!==115);
  expect(p).toMatchObject({wpm:24,eta:160});
  expect(press(advancePace(p,900)).wpm).toBe(24);
});

it("integrates the same input across arbitrary render intervals, including repeated falls", () => {
  function sample(frame: number) {
    let p=pace();
    for(let i=0;i<120;i++) {
      p=press(p,i%13>1);
      for(let left=i%19===18?2460:137;left>0;left-=frame) p=advancePace(p,Math.min(left,frame));
    }
    return p;
  }
  const whole=sample(5000);
  for(const dt of [1000/30,1000/60,1000/144,7]) {
    const p=sample(dt);
    expect(p.speed).toBeCloseTo(whole.speed,7);
    expect(p.distance).toBeCloseTo(whole.distance,7);
  }
});

it.each([60,100])("alternates opening feet and groups hits by distance at %i WPM", wpm => {
  const actor=new Frames(full);
  const m=actor.m;
  const sheets=new Set<string>();
  let right=true, step=-1, together=0;
  for(let i=0;i<110;i++) {
    actor.key(false);
    if(running[m.move]) {
      if(m.beat===0) {
        expect(["cca","ccc"].includes(m.move)).toBe(right);
        right=!right;
      }
      if(m.pace.target===876 && m.beat%2===1 && i>35) {
        expect(m.stride).toBe(step);
        together++;
      }
      sheets.add(m.move);
      step=m.stride;
    }
    actor.advance(0);
    actor.advance(12000/wpm);
  }
  expect(sheets.size).toBe(4);
  if(wpm>90) expect(together).toBeGreaterThan(12);
});

it("sends predicted lanes, travel and exactly one fall and leap for a run of mistakes", () => {
  const actor=new Frames(full);
  let px=0, falls=0, leaps=0, eta=0;
  let lane="", kind="";
  actor.attach({
    run:()=>{}, travel:d=>{px+=d;}, fall:()=>{falls++;}, leap:b=>{
      leaps++;
      expect(b).toMatchObject({move:"bat",kind:"slam",contact:110});
    },
    aim:(_hit,_big,_left,p)=>{({lane,kind,eta}=p);},
    strike:()=>{}, miss:()=>{}, rest:()=>{}, energy:()=>{}, step:()=>{}, back:()=>{}, front:()=>{}, hold:0,
  });
  for(const gap of [100,110,180,140,150,400]) {
    actor.key(false);
    actor.advance(0);
    actor.advance(gap);
  }
  expect(eta).toBe(140);
  expect([lane,kind]).toEqual([actor.m.peek().lane,actor.m.peek().kind]);
  expect(px).toBeCloseTo(actor.m.pace.distance);
  actor.miss();
  actor.advance(240);
  actor.miss();
  actor.key(false);
  expect([falls,leaps]).toEqual([1,1]);
});

it.each([30,60,100])("runs on one line with the sole on the ground at %i WPM", wpm => {
  const art: Atlas=atlas?.moves.includes("chay") ? atlas : full;
  const actor=new Frames(art);
  const m=actor.m;
  let pairs=0, sole=0, low=Infinity, high=-Infinity, left=Infinity, right=-Infinity;
  for(let i=0;i<60;i++) {
    actor.key(false);
    actor.advance(0);
    for(let left=12000/wpm;left>0;left-=10) {
      actor.advance(Math.min(left,10));
      const id=m.pose(), cell=art.cells[id]!;
      if(!/^(chay|cc[a-d])\d$/.test(id)) continue;
      const v=actor.draw().at(-1)!.vertices.slice(-36);
      const at=([x,y]:readonly [number,number],i:number)=>v[i]!*(1-x/cell.w-y/cell.h)+v[i+6]!*x/cell.w+v[i+12]!*y/cell.h;
      if(!cell.air) sole=Math.max(sole,Math.abs(at(cell.foot,1)));
      left=Math.min(left,at(cell.hip,0)); right=Math.max(right,at(cell.hip,0));
      if(id.startsWith("chay")) { low=Math.min(low,at(cell.hip,1)); high=Math.max(high,at(cell.hip,1)); }
      pairs++;
    }
  }
  expect(pairs).toBeGreaterThan(50);
  expect(sole).toBeLessThanOrEqual(1);
  expect(right-left).toBeLessThanOrEqual(12);
  expect(high-low).toBeLessThanOrEqual(8);
});

it("lands, slides to a stop, stays down and immediately springs into a cancellable slam", () => {
  const actor=new Frames(full), m=actor.m;
  for(let i=0;i<24;i++) { actor.key(false); actor.advance(0); actor.advance(150); }
  actor.miss();
  actor.advance(250);
  expect(m.pose()).toBe("nga3");
  const x=m.pace.distance;
  actor.miss();
  actor.advance(170);
  expect(m.pace.speed).toBe(0);
  expect(m.pace.distance).toBeGreaterThan(x);
  actor.advance(6000);
  expect(m.pose()).toBe("nga4");
  actor.key(false);
  expect(m.pose()).toBe("bat1");
  actor.advance(16);
  expect(m.pose()).toBe("bat1");
  actor.advance(54);
  expect(m.pose()).toBe("bat3");
  actor.advance(40);
  expect(m.pose()).toBe("bat4");
  actor.key(false);
  expect(m.pose()).toBe(m.stroke.hit);
  expect(m.leaping).toBe(false);
});

it("runs 5,000 keys with exactly 8% mistakes on full and published sheets", () => {
  for(const data of [full,atlas ?? fixture([...attacks,"choang"])]) {
    const actor=new Frames(data,104);
    let errors=0, slides=0, cards=0, leaps=0;
    const m=actor.m;
    for(let i=0;i<5000;i++) {
      const left=11-i%11;
      actor.word(left);
      if((i*37)%100<8) { actor.miss(); errors++; }
      else {
        const down=m.pace.fallen;
        const moving=m.pace.target>120;
        actor.key(left===1);
        if(down) {
          leaps++;
          if(!m.leaping || m.pose()!==m.move+"1") throw Error("Delayed rebound "+i);
        } else {
          if(m.pose()!==m.stroke.hit) throw Error("Blocked key "+i);
          if(!m.beat && moving) { cards++; slides+=Number(m.sliding); }
        }
      }
      actor.advance(16);
      if(!actor.draw().at(-1)!.vertices.every(Number.isFinite)) throw Error("Bad pose "+i);
      actor.advance(80+i%115);
    }
    expect(errors).toBe(400);
    expect(leaps).toBe(400);
    expect(slides*3).toBeLessThanOrEqual(cards);
    actor.advance(6000);
    expect(m.mode).toBe("sit");
  }
});

it.each([30,60,100])("keeps the six-hit cooldown across short words at %i WPM", wpm => {
  expect(simulate(full,1904,wpm)).toMatchObject({keys:5000,repeat:0,openRepeat:0,substitutes:0});
});

it.each(Object.keys(running))("keeps using %s between other moves while its partner is missing", sheet => {
  const art = fixture([...attacks, "chay", sheet]);
  const actor = new Frames(art, 104);
  const recent: string[] = [];
  let completed = 0, step = -1, paired = 0;
  for (let i = 0; i < 180; i++) {
    actor.key(false);
    const { move, stroke, beat } = actor.m;
    expect(recent.slice(-6)).not.toContain(stroke.hit);
    recent.push(stroke.hit);
    if (move === sheet && i > 35) {
      if (beat === 0) step = actor.m.stride;
      if (beat === 1) {
        expect(actor.m.stride).toBe(step);
        paired++;
      }
    }
    if (move === sheet && beat === 2) completed++;
    actor.advance(0);
    actor.advance(120);
  }
  expect(completed).toBeGreaterThan(3);
  expect(paired).toBeGreaterThan(3);
});
