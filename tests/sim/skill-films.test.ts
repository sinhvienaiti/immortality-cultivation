import { survivalHeader } from "../../scripts/balance/survival-bot";
import { groundSouls } from "../../src/sim/souls";
import { stepCasts } from "../../src/sim/cast";
import { stepWords } from "../../src/sim/words";
import { expect, it } from "vitest";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { SKILL_FILMS } from "../../src/content/data/skill-films";
import { SKILL_REGISTRY } from "../../src/content/data/skill-registry";
import type { EventOf, SkillId } from "../../src/content/types";
import { onCardWordLocal } from "../../src/local/cards";
import { createLocal } from "../../src/local/player";
import { damagePlayer, strikePlayer } from "../../src/local/zones";
import { stepBoss } from "../../src/sim/boss";
import { stepFoes } from "../../src/sim/foes";
import { mToU } from "../../src/sim/fixed";
import { cancelForge, resolveForge } from "../../src/sim/forge";
import { beginFilm, cancelFilm, filmAt, filmSafe, stepFilms } from "../../src/sim/skill-films";
import { nearestHero } from "../../src/sim/survival-seek";
import { survivalTelegraphDef } from "../../src/sim/survival-strike";
import { chargeTicks, telegraph, telegraphKPm } from "../../src/sim/telegraph";
import { applyCommand, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";
import { castOf } from "./combat-fixture";
import { setup, beastAt } from "./survival-seek-fixture";

function siege() {
  const w = setup();
  const l = createLocal(0,stage,w.gPm,"survival");
  l.autoNext = 1_000_000;
  l.x = 0; l.z = mToU(-8);
  Object.assign(w.heroes![0]!, {x:l.x,z:l.z});
  const boss = beastAt(w,"tuong-lieu",0,-12);
  w.phase="boss"; w.phaseEndsAt=-1; w.waves.bossStarted=true;
  stepBoss(w);
  const wolf = beastAt(w,"phong-lang",1.4,0), general = beastAt(w,"lang-dau-dan",-3,0);
  const bird = beastAt(w,"hoa-nha",0,-4);
  expect(boss.boss && general.general).toBe(true);
  return { w,l,wolf,general,bird,boss };
}

it("only the casting seat is safe, through the thirtieth tick, then starts are staggered",()=>{
  const seat = testHeader().seats[0]!;
  const w=setup(testHeader({mode:"survival",seats:[seat,{...seat,seat:1}]}));
  const a=beastAt(w,"hoa-nha",0,0), b=beastAt(w,"hoa-nha",0,0);
  const locals=[0,1].map(i=>createLocal(i,stage,w.gPm,"survival"));
  beginFilm(w,0,1,"nhu-lai");
  expect(nearestHero(w,a)).toBe(0);
  expect(nearestHero(w,a,true)).toBe(1);
  for(const l of locals) damagePlayer(l,30,w);
  expect(locals.map(l=>l.hpMax-l.hp)).toEqual([0,30]);
  expect(filmSafe(w,0,876)).toBe(true);
  expect(filmSafe(w,0,877)).toBe(false);
  expect(filmSafe(w,0,877,a)).not.toEqual(filmSafe(w,0,877,b));
});

it("unions casts independently, includes the fixed way home, clears immediately on defeat",()=>{
  const w=setup();
  beginFilm(w,0,1,"van-kiem"); w.tick=100;
  beginFilm(w,0,2,"van-phong-van");
  w.tick=300; cancelFilm(w,2);
  expect(filmAt(w,0,534)).toBe(true);
  expect(filmAt(w,0,535)).toBe(false);
  expect(filmSafe(w,0,564)).toBe(true);
  expect(filmSafe(w,0,565)).toBe(false);
  cancelFilm(w,1);
  expect(filmAt(w,0,534)).toBe(true);
  w.phase="defeat"; stepFilms(w);
  expect(w.films).toBeUndefined();
});

it("a mirror cannot open a window, a cut returns to play",()=>{
  const w=setup(), def=SKILL_REGISTRY.find(s=>s.id==="van-phong-van")!.def;
  const cast=castOf(w,5,{aim:{x:0,z:mToU(-7)}});
  resolveForge(w,{...cast,echo:{i:0,dx:1,dz:0}},def);
  expect(w.films).toBeUndefined();
  resolveForge(w,cast,def);
  w.tick=150; cancelForge(w);
  expect(filmAt(w,0,384)).toBe(true);
  expect(filmAt(w,0,385)).toBe(false);
});

it("a committed ram lands on schedule without HP loss or displacement, attacks resume with full warning",()=>{
  const {w,l,bird,boss}=siege();
  const def=survivalTelegraphDef("thiet-giap-tru-ram");
  const boar=beastAt(w,"thiet-giap-tru",0,-3);
  const t=telegraph(w,def,boar,boar,{x:l.x,z:l.z+mToU(3)});
  boar.telegraph=t.id;
  const due=t.strikeTick;
  const before=[l.hp,l.x,l.z];
  beginFilm(w,0,1,"nhu-lai");
  const starts: EventOf<"telegraph">[]=[];
  const strikes: number[]=[];
  for(let i=0;i<=876+1;i++) {
    stepMatch(w,l,[],[]);
    for(const e of w.events.lastTick()) if(e.type==="telegraph") {
      if(e.stage==="start" && e.id!==t.id && e.tick<=876) starts.push(e);
      if(e.stage==="strike" && e.id===t.id) strikes.push(e.tick);
    }
    expect([l.hp,l.x,l.z]).toEqual(before);
  }
  expect(starts).toEqual([]);
  expect(strikes).toEqual([due]);
  expect(t.strikeTick).toBe(due);
  for(let i=0;i<300;i++) {
    stepMatch(w,l,[],[]);
    for(const e of w.events.lastTick()) if(e.type==="telegraph" && e.stage==="start") starts.push(e);
  }
  const resumed = [bird,boss].map(b=>starts.find(e=>e.source?.serial===b.serial)!);
  expect(new Set(resumed.map(e=>e.tick)).size).toBe(2);
  for(const e of resumed) expect(e.strikeTick-e.tick).toBe(chargeTicks(survivalTelegraphDef(e.def),w.preset,telegraphKPm(w)));
  expect(l.hp).toBeLessThan(before[0]!);
});

it("blocks pull, ground, spit and melee, but Blood Ink still costs HP",()=>{
  const {w,l}=siege();
  beginFilm(w,0,1,"mua-kiem");
  const at=[l.x,l.z,l.hp];
  for(const [i,def] of ["taotie-pull-tick","taotie-wave-1","tuong-lieu-doc-cau","vuong-thiet-boi-xung"].entries()) {
    strikePlayer(l,w,[{type:"telegraph",tick:i+1,id:i+1,stage:"strike",source:null,def,shape:"circle",x:1,z:-8,toX:1,toZ:-8,reachM:8,widthM:16,strikeTick:i+1,answers:[]}]);
  }
  damagePlayer(l,100,w);
  expect([l.x,l.z,l.hp]).toEqual(at);
  w.cards!.owned.push("blood-ink");
  onCardWordLocal(l,w,{seat:0,slot:1,grade:"good"} as EventOf<"word-complete">);
  expect(l.hp).toBeLessThan(at[2]!);
});

for(const s of SKILL_REGISTRY) it("classifies "+s.id+" and covers the full authored clock",()=>{
  expect(Object.hasOwn(SKILL_FILMS,s.id)).toBe(true);
  const film=SKILL_FILMS[s.id as SkillId];
  if (!film) return;
  const e=s.def.effect;
  expect(["forge","van-kiem"]).toContain(e.kind);
  expect(film.first).toBe(0);
  expect([film.first,film.last,film.home].every(Number.isSafeInteger)).toBe(true);
  if(e.kind==="forge" || e.kind==="van-kiem") expect(film.last).toBe(e.endTick);
});

it.each(["mua-kiem","nhu-lai","tuong-lieu"] as const)("accepts four complete words across %s and keeps a partial word",id=>{
  const souls=id!=="nhu-lai";
  const w=setup(survivalHeader({bot:"standard",preset:"balanced",policy:"stand",arena:"open",
    seed:7,wpm:60,skills:["nguyet-nhan-lien-hoan","hoi-kiem-ho-than","frost-lance",id==="tuong-lieu"?"van-kiem":id],
    ...(souls ? {souls:1 as const} : {})}));
  w.phase="wave";
  const hero=w.heroes![0]!;
  const foe=beastAt(w,"phong-lang",3,0);
  stepWords(w);
  if(souls) for(let i=0;i<6;i++) groundSouls(w,foe);
  const send=(ch:string)=>applyCommand(w,{type:"key",seat:0,letter:ch.charCodeAt(0)-97,ms:w.tick*16,origin:hero,aim:null});
  const advance=()=>{ stepCasts(w); w.tick++; stepWords(w); };
  const word=()=>w.words.live.find(e=>e.state==="ready" && e.text.length && e.kind==="slot" && (souls || e.slot!==5));
  const first=word()!;
  send(first.text[0]!);
  expect(first.typed).toBe(1);
  if(id==="tuong-lieu") telegraph(w,survivalTelegraphDef("tuong-lieu-doc-cau"),null,hero,hero);
  else {
    const def=SKILL_REGISTRY.find(s=>s.id===id)!.def;
    expect(resolveForge(w,castOf(w,5,{origin:hero,aim:foe}),def)).toBe(true);
  }
  expect(first.typed).toBe(1);
  for(let i=0;i<4;i++) {
    while(i && !word() && w.tick<700) advance();
    const target=i ? word()! : first;
    expect(target).toBeDefined();
    for(const ch of target.text.slice(target.typed)) {
      advance(); send(ch);
    }
    for(let j=0;j<12;j++) advance();
  }
  expect(w.events.drain().filter(e=>e.type==="word-complete")).toHaveLength(4);
  expect(filmSafe(w,0)).toBe(id!=="tuong-lieu");
  expect(w.tick).toBeLessThan(souls ? 192 : 846);
});

it("a carrier spawned under the film gets a fresh warning after the grace period",()=>{
  const w=setup(testHeader({mode:"survival",arena:"open",foes:2}));
  beginFilm(w,0,1,"nhu-lai");
  const bird=beastAt(w,"hoa-nha",0,-3);
  w.tick=876; stepFoes(w);
  expect(bird.foeTells).toBeUndefined();
  w.tick++; stepFoes(w);
  const warning=bird.foeTells![0]!;
  expect(warning.due-w.tick).toBeGreaterThanOrEqual(300);
  w.tick++; stepFoes(w);
  expect(bird.foeTells).toEqual([warning]);
});
