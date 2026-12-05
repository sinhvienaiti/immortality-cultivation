// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
/** 602b: open-frame geometry and opt-in invariants; pins never read art-src. */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { BEASTS } from "../../src/content/data/beasts";
import { BOSSES } from "../../src/content/data/boss";
import { stepBoss } from "../../src/sim/boss";
import { stepBeastAttacks } from "../../src/sim/pressure";
import { telegraph, telegraphDef } from "../../src/sim/telegraph";
import { cleanseNode } from "../../src/sim/formation";
import { OPEN_ARENA as OPEN } from "../../src/content/open-arena";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { SURVIVAL } from "../../src/content/rules";
import type { ReplayHeader } from "../../src/content/types";
import { arenaSpawnPoints, clampToArena, insideArena } from "../../src/sim/arena";
import { createField, blockedCells, cellAt, cellCenterX, cellCenterZ } from "../../src/sim/field";
import { dist, dist2, mmToU as u } from "../../src/sim/fixed";
import { HASH_SKIP, hashLocalHex, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { createWorld, runLog, step } from "../../src/sim/world";
import { spawnBeast } from "../../src/sim/spawn";
import { clampToPlayfield, selectSurvivalSpawn } from "../../src/sim/survival-spawn";
import { createMatchRunner, rebuild, stageOf } from "../../src/app/match";
import { createReplayHeader, loadMatch, matchRulesHash, optionsFromUrl, type MatchRequest } from "../../src/app/app";
import { createLocal, moveBody, resolveBody, startDash, stepMove } from "../../src/local/player";
import { createNavGrid, findPath } from "../../src/local/nav";
import * as THREE from "three";
import { placeOpenArenaCamera } from "../../src/view/renderer";
import { sampleRoute, buildCastGeometry } from "../../src/sim/twin-pearl";
import { groundPoint, onField } from "../../src/sim/skills";
import { survivalHeader, runSurvival, rebuildSurvival } from "../../scripts/balance/survival-bot";
import { castOf } from "./combat-fixture";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";
const header = (extra: Partial<ReplayHeader> = {}) => testHeader({ mode: "survival", arena: "open", deck: coldDeck(), ...extra });
const setup = (h = header()) => createWorld(stage, h.seed, h);
const inside = (x: number, z: number) => insideArena(x, z, "open");
const group = { species: "phong-lang", gate: "A", count: 7, cluster: true } as const;
const sha = (v: string | Uint8Array) => createHash("sha256").update(v).digest("hex");
const request: MatchRequest = { seed: 1, mode: "survival", arena: "open", stage, preset: "balanced", pacing: true, loadout: { guard: "ward", tamPhap: "kiem-tam" }, profile: { e: 35, a: 950, cv: 250 }, records: [], level: 2, dueCount: 0, nowMs: 0 };

describe("602b open arena", () => {
  // Let worker RPC drain between CPU-bound grid and replay cases.
  afterEach(() => new Promise<void>(resolve => setImmediate(resolve)));
  it("647h changes the footprint while preserving expanded play 2.5× around hero start with a 500 mm body margin", () => {
    expect(OPEN.frame).toEqual([[-28354,-44175],[28354,-44175],[19925,-11023],[-19925,-11023]].map(([xMm,zMm])=>({xMm,zMm})));
    expect(OPEN.play.shrinkMm).toBe(0); expect(OPEN.play.insetMm).toBe(500);
    expect([OPEN.play.widthMm, OPEN.play.depthMm]).toEqual([161830,106540]);
    expect(OPEN.play.vertices).toEqual([[-80915,-71270],[80915,-71270],[80915,35270],[-80915,35270]].map(([xMm,zMm])=>({xMm,zMm})));
    expect(OPEN.play.inset).toEqual([[-80415,-70770],[80415,-70770],[80415,34770],[-80415,34770]].map(([xMm,zMm])=>({xMm,zMm})));
    expect((OPEN.play.vertices[0].zMm + OPEN.play.vertices[2].zMm) / 2).toBe(OPEN.hero.zMm);
  });
  it("includes the boundary and clamps all quadrants to integer rectangle coordinates", () => {
    for (const p of OPEN.play.inset) expect(inside(u(p.xMm),u(p.zMm))).toBe(true);
    for (const [x,z,yes] of [[0,-18000,true],[80000,-70000,true],[80416,-4000,false],[0,-70771,false],[0,34771,false],[25000,-40000,true]] as const) expect(inside(u(x),u(z))).toBe(yes);
    for(let x=-60000;x<=60000;x+=1753) for(let z=-65000;z<=20000;z+=3187) {
      const p=clampToArena(u(x),u(z),undefined,"open");
      expect(inside(p.x,p.z)).toBe(true); expect(clampToArena(p.x,p.z,undefined,"open")).toEqual(p);
      expect(Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.z)).toBe(true);
    }
  });
  it("pins 10 + 6 + 6 evenly spaced edge entries without duplicate corners", () => {
    const p=arenaSpawnPoints("open");
    expect([p.arc.length,p.left.length,p.right.length]).toEqual([10,6,6]);
    const all=[...p.arc,...p.left,...p.right]; expect(new Set(all.map(p=>`${p.x},${p.z}`)).size).toBe(22);
    for(const q of all) expect(inside(q.x,q.z)).toBe(true);
    const v=OPEN.play.inset;
    p.arc.forEach((q,i)=> {
      expect(q.z).toBe(u(v[0].zMm));
      expect(q.x).toBe(u(Math.round(v[0].xMm+(v[1].xMm-v[0].xMm)*i/9)));
    });
    // Full top edge, including both corners; each side excludes its duplicated top corner.
    for(const [side,a,b] of [[p.left,v[0],v[3]],[p.right,v[1],v[2]]] as const) side.forEach((q,i)=> {
      expect(q.z).toBe(u(Math.round(a.zMm+(b.zMm-a.zMm)*(i+1)/6)));
      const x=a.xMm+(b.xMm-a.xMm)*(q.z/u(1)-a.zMm)/(b.zMm-a.zMm);
      expect(Math.abs(q.x/u(1)-x)).toBeLessThan(1);
    });
    all.forEach((q,i)=> {
      expect(Math.hypot(q.x/u(1),q.z/u(1)+18000)).toBeGreaterThan(52000);
      const distances=v.map((a,j)=> {
        const b=v[(j+1)%4]!;
        return ((b.xMm-a.xMm)*(q.z/u(1)-a.zMm)-(b.zMm-a.zMm)*(q.x/u(1)-a.xMm))/Math.hypot(b.xMm-a.xMm,b.zMm-a.zMm);
      });
      expect(Math.min(...distances)).toBeLessThan(1);
      expect(Math.min(...distances)).toBeGreaterThanOrEqual(0);
      all.slice(i+1).forEach(r=>expect(dist(q.x,q.z,r.x,r.z)).toBeGreaterThanOrEqual(u(2000)));
    });
    expect(OPEN.spawnWeight).toEqual({top:2,left:1,right:1});
  });
  it("covers the bounding box, leaves intersecting cells open and ignores authored obstacles", () => {
    const s=stageOf(header()), f=createField(s), nav=createNavGrid(s);
    expect([f.cols,f.rows,f.minXU,f.minZU]).toEqual([322,212,u(-80500),u(-71000)]);
    expect(nav.blocked).toEqual(f.blocked);
    for(let cell=0;cell<f.blocked.length;cell++) if(inside(cellCenterX(f,cell),cellCenterZ(f,cell))) expect(f.blocked[cell]).toBe(0);
    for(const p of [...arenaSpawnPoints("open").arc,...arenaSpawnPoints("open").left,...arenaSpawnPoints("open").right]) expect(f.blocked[cellAt(f,p.x,p.z)]).toBe(0);
    expect(f.blocked.every(n => n === 0)).toBe(true);
    // Baseline bytes before skipping redundant line-of-sight checks on this empty grid.
    const flow = f.flows.A;
    const bytes = Buffer.concat([f.blocked, flow.steps, flow.waypoint, flow.pathU].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)));
    expect(sha(bytes)).toBe("331e0d5ba83dea427aff3c42b89c97060b4f1c4b81bc197709d8b6037fa02a4e");
    const dirty={...s,field:{...s.field,blocked:[{from:{xMm:-32000,zMm:-45000},to:{xMm:32000,zMm:0}}],pillars:[{...s.field.pillars[0]!,at:{xMm:0,zMm:-18000},radiusMm:99999}]}};
    expect(blockedCells(dirty,400,{lane:true,pillars:true,arena:"open"})).toEqual(f.blocked);
    const out={x:0,z:0}; resolveBody(dirty,0,u(-18000),out); expect(out).toEqual({x:0,z:u(-18000)});
  });
  it("selects deterministically with 2:1:1 edge weights, preserving group count", () => {
    const a=setup(header({spawn:"ring"})),b=setup(header({spawn:"ring"})), counts={top:0,left:0,right:0};
    for(let i=0;i<2000;i++) {
      const p=selectSurvivalSpawn(a,group); expect(selectSurvivalSpawn(b,group)).toEqual(p);
      expect(p.points).toHaveLength(group.count); p.points.forEach(q=>expect(inside(q.x,q.z)).toBe(true));
      counts[p.source as keyof typeof counts]++;
    }
    expect(counts.top).toBeGreaterThan(900); expect(counts.top).toBeLessThan(1100);
    for(const n of [counts.left,counts.right]) {expect(n).toBeGreaterThan(420); expect(n).toBeLessThan(580);}
    expect(hashedFloats(a,HASH_SKIP)).toEqual([]);
  });
  it("filters every member against all heroes for ground, sky and flying spawns", () => {
    const w=setup(); w.heroes!.push({x:u(15000),z:u(-30000)});
    for(let i=0;i<200;i++) {
      const p=selectSurvivalSpawn(w,{...group,gate:i%2?"sky":"B",species:i%2?"hoa-nha":"phong-lang"});
      for(const q of p.points) for(const h of w.heroes!) expect(dist2(q.x,q.z,h.x,h.z)).toBeGreaterThanOrEqual(u(SURVIVAL.spawn.minDistMm)*u(SURVIVAL.spawn.minDistMm));
    }
  });
  it("uses a finite farthest-top fallback when every entry is occupied", () => {
    const w=setup(header({spawn:"ring"})), p=arenaSpawnPoints("open"); w.heroes!.splice(0,1,...p.arc,...p.left,...p.right);
    const q=selectSurvivalSpawn(w,group); expect(q.fallback).toBe(true); expect(q.source).toBe("top"); expect(q.points).toHaveLength(7);
    q.points.forEach(p=>expect(inside(p.x,p.z)).toBe(true));
    const topOnly=setup(header({spawn:"ring"})); topOnly.heroes!.splice(0,1,...p.arc);
    for(let i=0;i<50;i++) expect(selectSurvivalSpawn(topOnly,{...group,count:1}).source).not.toBe("top");
  });
  it("moves at least 1 m by tick 120 from all 22 entries and keeps seeking inside for 600 ticks", () => {
    const p=arenaSpawnPoints("open");
    for(const q of [...p.arc,...p.left,...p.right]) {
      const w=setup(),b=spawnBeast(w,"phong-lang","A",{wave:1,x:q.x,z:q.z}),h=w.heroes![0]!;
      expect([b.x,b.z]).toEqual([q.x,q.z]);
      const before=dist(b.x,b.z,h.x,h.z);
      for(let i=0;i<600;i++) {step(w);expect(inside(b.x,b.z)).toBe(true);if(i===119)expect(before-dist(b.x,b.z,h.x,h.z)).toBeGreaterThanOrEqual(u(1000));}
      expect(dist(b.x,b.z,h.x,h.z)).toBeLessThan(before-u(1000));

    }
  });
  it("647 reaches within 2 m from the expanded perimeter in 2400 ticks without speed changes", () => {
    const p=arenaSpawnPoints("open");
    for(const q of [...p.arc,...p.left,...p.right]) {
      const w=setup(), b=spawnBeast(w,"phong-lang","A",{wave:1,x:q.x,z:q.z}), h=w.heroes![0]!;
      let reached=false;
      for(let tick=1;tick<=2400;tick++) {
        step(w);
        expect(inside(b.x,b.z)).toBe(true);
        if(dist(b.x,b.z,h.x,h.z)<=u(2000)) {reached=true;break;}
      }
      expect(reached,`entry ${q.x/u(1)}, ${q.z/u(1)}`).toBe(true);
    }
  });
  it("bounds hero walking, dash, pushes, paths and loot on every side", () => {
    const w=setup(),s=w.stage,l=createLocal(0,s,w.gPm,"survival"); expect([l.x,l.z]).toEqual([0,u(-18000)]);
    for(const mask of [1,8,4,2]) {l.arrows=mask;for(let i=0;i<1000;i++){l.tick++;stepMove(l,s);expect(inside(l.x,l.z)).toBe(true);}}
    for(const p of [{x:u(-70000),z:u(-70000)},{x:u(70000),z:u(70000)}]) {
      moveBody(l,s,p.x,p.z); expect(inside(l.x,l.z)).toBe(true);l.facingX=1000;l.facingZ=1000;startDash(l);
      for(let i=0;i<30;i++){l.tick++;stepMove(l,s);expect(inside(l.x,l.z)).toBe(true);}
      for(const q of findPath(createNavGrid(s),l,p)) expect(inside(q.x,q.z)).toBe(true);
      const q=clampToPlayfield(w,p.x,p.z);expect(inside(q.x,q.z)).toBe(true);
    }
  });
  it("bounds flying, retreating, elite, general and boss bodies for 600 ticks", () => {
    const w=setup(),p=arenaSpawnPoints("open");
    const species=["thach-thu","phong-lang","hoa-nha","nham-vien","thiet-giap-tru","lang-dau-dan","thiet-boi-lang-vuong"] as const;
    species.forEach((s,i)=>{const q=[...p.arc,...p.left,...p.right][i*3]!;spawnBeast(w,s,i%2?"sky":"A",{wave:1,x:q.x,z:q.z,elite:"cuong",general:s==="lang-dau-dan"});});
    for(let i=0;i<600;i++){step(w);for(const b of w.beasts.list)if(b.alive)expect(inside(b.x,b.z)).toBe(true);}
    expect(hashedFloats(w,HASH_SKIP)).toEqual([]);
  });
  it("clamps ram, boss strike and formation pushes using the expanded bounds", () => {
    for(const species of ["thiet-giap-tru","thiet-boi-lang-vuong"] as const) {
      const w=setup(),b=spawnBeast(w,species,"A",{wave:1,x:u(30000),z:u(-43000)});
      const id=species==="thiet-giap-tru"?BEASTS[species].act!.heartAttack!:BOSSES[species].bossAct!.charge;
      const t=telegraph(w,telegraphDef(id),{slot:b.slot,serial:b.serial},b,{x:u(70000),z:u(-60000)});
      b.telegraph=t.id;w.tick=t.strikeTick;
      if(b.boss){w.boss.beast={slot:b.slot,serial:b.serial};w.boss.phase=2;stepBoss(w);}else stepBeastAttacks(w);
      expect(inside(b.x,b.z)).toBe(true);
    }
    const w=setup(),node=w.formation.nodes[0]!;expect(inside(node.at.x,node.at.z)).toBe(true);
    const b=spawnBeast(w,"phong-lang","A",{wave:1,x:u(30000),z:u(-43000)});
    node.on=false;node.capturedBy={slot:b.slot,serial:b.serial};expect(cleanseNode(w,node.id)).toBe(true);
    expect(inside(b.x,b.z)).toBe(true);
  });
  it.each([undefined,"talisman"] as const)("replays live/runLog/rebuild for %s", skillMode => {
    const h=header({skillMode}), live=createMatchRunner(h);live.send({type:"start"});
    for(let i=0;i<1200;i++){if(i%100===0)live.input({type:"arrows",mask:[1,8,4,2][Math.floor(i/100)%4]!});live.tick();}
    const replay=runLog(h,live.log,1200),copy=rebuild(h,live.log,1200,false);
    expect(copy.hashes()).toEqual(live.hashes());expect({world:hashWorldHex(replay.world),local:hashLocalHex(replay.local)}).toEqual(live.hashes());
    expect(live.world.arena).toBe("open");expect(hashedFloats(live.world,HASH_SKIP)).toEqual([]);
  });
  it.each([undefined,"talisman"] as const)("replays a full open match with generals/boss/formation for %s", skillMode => {
    let general=false,boss=false,formation=false,pearl=false;
    // 647p's longer approach changes loot timing; seed 2 still exercises Formation in talisman mode.
    const run=runSurvival({seed:skillMode === "talisman" ? 2 : 10,preset:"balanced",bot:"fast",policy:"stand",arena:"open",skillMode,recordLog:true,...(skillMode === undefined ? {swordKey2:"twin-pearl" as const} : {})},w=> {
      general ||= w.beasts.list.some(b=>b.general); boss ||= w.beasts.list.some(b=>b.boss);
      formation ||= w.skills.zones.length>0; pearl ||= (w.skills.twinPearl?.casts.length??0)>0;
      return false;
    });
    expect(general).toBe(true);expect(boss).toBe(true);expect(formation).toBe(true);
    if(skillMode===undefined)expect(pearl).toBe(true);
    const expected={world:run.checkpoints.at(-1)!.world,local:run.checkpoints.at(-1)!.local};
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
    const replay=runLog(run.header,run.log!,run.endTick);
    expect({world:hashWorldHex(replay.world),local:hashLocalHex(replay.local)}).toEqual(expected);
    expect(rebuild(run.header,run.log!,run.endTick,false).hashes()).toEqual(expected);
    expect(hashedFloats(replay.world,HASH_SKIP)).toEqual([]);
  },60000);
  it("keeps ground aims and the complete pearl recipe inside the open rectangle", () => {
    const w=setup(), h=w.heroes![0]!;
    const outside={x:u(70000),z:u(70000)};expect(onField(w,outside)).toBe(false);
    const p=groundPoint(w,outside,h,u(30000),u(2000))!;expect(inside(p.x,p.z)).toBe(true);
    const route=sampleRoute([u(-70000),u(-80000),u(70000),u(10000)],1,stage.field,"open");
    route.sx.forEach((x,i)=>expect(inside(x,route.sz[i]!)).toBe(true));
    h.x=u(30000);h.z=u(-43000);
    const geo=buildCastGeometry(w,castOf(w,2,{origin:h}));
    expect(inside(geo.px,geo.pz)).toBe(true);
    for(const d of geo.dragons) {for(let i=0;i<d.nodes.length;i+=2)expect(inside(d.nodes[i]!,d.nodes[i+1]!)).toBe(true);d.sx.forEach((x,i)=>expect(inside(x,d.sz[i]!)).toBe(true));}
  });
  it("locks the record camera after any previous follow position", () => {
    const camera=new THREE.PerspectiveCamera(90,16/9,1,400);
    for(const [x,z] of [[-100,80],[90,-90],[0,-18]]) {
      camera.position.set(x!,20,z!);placeOpenArenaCamera(camera);
      expect(camera.position.x).toBe(0);expect(camera.position.y).toBeCloseTo(61.63299981230373,10);expect(camera.position.z).toBeCloseTo(15.601266071052709,10);expect(camera.fov).toBe(28);
      const hero=new THREE.Vector3(0,0,-18).project(camera);expect(hero.x).toBeCloseTo(0,10);expect((1-hero.y)/2).toBeGreaterThanOrEqual(.70);expect((1-hero.y)/2).toBeLessThanOrEqual(.75);
    }
  });
  it("rejects non-survival at every entry and accepts the production survival URL", () => {
    const bad=header({mode:"heart"}),error="match: arena open needs survival";
    for(const fn of [()=>stageOf(bad),()=>createWorld(stage,bad.seed,bad),()=>createMatchRunner(bad,stage),()=>loadMatch({...request,mode:"heart"}),()=>createReplayHeader({...request,mode:undefined},[],0,1000,"hash")])expect(fn).toThrow(error);
    expect(optionsFromUrl("?mode=survival&arena=open&skills=talisman",true)).toMatchObject({arena:"open",skillMode:"talisman"});
    expect(optionsFromUrl("?mode=survival&arena=open",false)).toMatchObject({arena:"open",spawn:"front"});expect(optionsFromUrl("?arena=open",true).arena).toBeUndefined();
    expect(createReplayHeader(request,[],0,1000,"hash").arena).toBe("open");
    expect(matchRulesHash(stage,{mode:"survival",arena:"open"})).not.toBe(matchRulesHash(stage,{mode:"survival"}));
  });
  it("pins xa90 headers while preserving blocked cells and flow hashes", () => {
    const pins=[
      [undefined,"4e51b6fe0bc5e42791c9599cfc1cf2ea02fe8dbe5df53694fdd2a5cfa4fd6f5c","ddf50ac0e0613e541ab3e963d613842fe735a1c242e95e7ea6d5a577df7b89dc","5285d5ce68ef5b93fb29044b88dae365146edb3ba82e404366d344eb3372f9df"],
      ["fan","54fd4de617cde89eb14b2c9b5a773c4405e3dc6cd76fecc76ba9f3bee923de77","55c16c893b3a2543443b0d1d040c198858e75df9da5c0892df548e1a781c3cb0","81bcea113da5af122423aea39106396eebe6f2a9f6a26c4b7b942ea50fcc1bde"],
    ] as const;
    for(const [arena,hpin,bpin,fpin] of pins) {const h=survivalHeader({seed:1,preset:"balanced",bot:"standard",policy:"stand",arena}),f=createField(stageOf(h));expect(sha(JSON.stringify(h))).toBe(hpin);expect(sha(f.blocked)).toBe(bpin);expect(sha(JSON.stringify(f.flows))).toBe(fpin);}
  });
  it("pins FIELD boundary use in sim/local so new bounds require arena review", () => {
    const found:string[]=[];
    for(const folder of ["sim","local"]) for(const file of readdirSync(new URL(`../../src/${folder}/`,import.meta.url))) if(file.endsWith(".ts")) {
      const lines=readFileSync(new URL(`../../src/${folder}/${file}`,import.meta.url),"utf8").split("\n");
      for(const line of lines) if(/FIELD\.(?:min[ZX]Mm|max[ZX]Mm|heartEdgeMm)/.test(line)) found.push(`${folder}/${file}:${line.trim()}`);
    }
    expect(found).toEqual([
      "sim/director.ts:const left = heartDistance(world, beast) - mmToU(FIELD.heartEdgeMm);",
      "sim/field.ts:const heartEdgeU = (): number => mmToU(FIELD.heartEdgeMm);",
    ]);
  });
});
