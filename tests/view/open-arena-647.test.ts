import * as THREE from "three";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OPEN_ARENA as OPEN } from "../../src/content/open-arena";
import { openArenaPanLimits, placeOpenArenaCamera } from "../../src/view/renderer";
import { EdgePan, panHome, resetPan, stepEdgePan, type PanInput } from "../../src/view/edge-pan";
import { OPEN_PROP_COUNT, openPropLayout, openSpawnLaneDistance, createOpenGround, updateOpenGround } from "../../src/view/open-ground";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { offscreenFoeDirections } from "../../src/view/offscreen-foe-arrows";
import { makeWorld } from "../sim/combat-fixture";
import { spawnBeast } from "../../src/sim/spawn";
import { mmToU } from "../../src/sim/fixed";

const input: PanInput = { pointer: { x: 1920, y: 500 }, viewport: { left: 0, right: 1920, top: 0, bottom: 1080 }, banQuyet: null,
  dt: 1/60, enabled: true, focused: true, zoom: 0, cutIn: false, reducedMotion: false };

describe("647 D66 open view", () => {
  it("pans from hero start to rectangle-minus-frustum limits and holds immediately on release", () => {
    const limits = openArenaPanLimits();
    expect(limits).toMatchObject({ homeX: 0, homeZ: -25.55, stopOnRelease: true });
    expect(limits.minX).toBeCloseTo(-48.549064); expect(limits.maxX).toBeCloseTo(48.549064);
    expect(limits.minZ).toBeCloseTo(-44.0618); expect(limits.maxZ).toBeCloseTo(19.862404);
    let state = panHome(limits);
    for (let i=0;i<600;i++) state = stepEdgePan(state, input, limits);
    expect(state.x).toBe(limits.maxX); expect(state.z).toBe(limits.homeZ);
    state = { ...state, vx: 12 };
    const stopped = stepEdgePan(state, { ...input, pointer: { x: 960, y: 500 } }, limits);
    expect([stopped.x, stopped.z, stopped.vx, stopped.vz]).toEqual([state.x,state.z,0,0]);
    let reset = resetPan(stopped, limits);
    for(let i=0;i<21;i++) reset=stepEdgePan(reset,{...input,pointer:null},limits);
    expect(reset.x).toBe(0); expect(reset.z).toBe(limits.homeZ);
    for (const pointer of [{x:0,y:500},{x:960,y:0},{x:960,y:1079}]) {
      let p=panHome(limits);
      for(let i=0;i<600;i++)p=stepEdgePan(p,{...input,pointer},limits);
      expect(pointer.x===0 ? p.x : p.z).toBe(pointer.x===0 ? limits.minX : pointer.y===0 ? limits.minZ : limits.maxZ);
    }
  });
  it("keeps typing independent of the DOM pointer adapter and uses open home on reset", () => {
    const doc = Object.assign(new EventTarget(), { documentElement: new EventTarget(), defaultView: null, hasFocus: () => true, querySelector: () => null, getElementById: () => null });
    const canvas = { ownerDocument: doc, getBoundingClientRect: () => input.viewport } as unknown as HTMLCanvasElement;
    const pan = new EdgePan(canvas), limits = openArenaPanLimits(); pan.home(limits);
    doc.dispatchEvent(Object.assign(new Event("pointermove"), { clientX: 1920, clientY: 500 }));
    for(let i=0;i<60;i++)pan.update(1/60,{enabled:true},limits);
    expect(pan.state.x).toBeGreaterThan(0);
    doc.dispatchEvent(Object.assign(new Event("pointermove"), { clientX: 960, clientY: 500 }));
    pan.update(1/60,{enabled:true},limits);const held=pan.state;
    doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "a" }));
    pan.update(1/60,{enabled:true},limits);expect(pan.state.x).toBe(held.x);expect(pan.state.z).toBe(held.z);
    pan.reset();for(let i=0;i<21;i++)pan.update(1/60,{enabled:true},limits);
    expect(pan.state.x).toBe(0);expect(pan.state.z).toBe(limits.homeZ);pan.dispose();
  });
  it("keeps all four actual camera ground rays in play at every pan corner and aspect", () => {
    for (const aspect of [16/9, 4/3, 9/16, 32/9]) {
      const camera=new THREE.PerspectiveCamera(28,aspect,1,400), limits=openArenaPanLimits(aspect);
      for(const x of [limits.minX,limits.maxX])for(const z of [limits.minZ,limits.maxZ]) {
        placeOpenArenaCamera(camera,{x,z:z-limits.homeZ});
        expect(camera.position.y).toBeCloseTo(Math.sin(42*Math.PI/180)*52.8,10); expect(camera.fov).toBe(28);
        for(const sx of [-1,1])for(const sy of [-1,1]) {
          const ray=new THREE.Vector3(sx,sy,.5).unproject(camera).sub(camera.position).normalize();
          const ground=camera.position.clone().addScaledVector(ray,-camera.position.y/ray.y);
          expect(ground.x).toBeGreaterThanOrEqual(OPEN.play.vertices[0].xMm/1000-.001);
          expect(ground.x).toBeLessThanOrEqual(OPEN.play.vertices[1].xMm/1000+.001);
          expect(ground.z).toBeGreaterThanOrEqual(OPEN.play.vertices[0].zMm/1000-.001);
          expect(ground.z).toBeLessThanOrEqual(OPEN.play.vertices[2].zMm/1000+.001);
        }
      }
    }
  });
  it("scatters the full density deterministically with whole-footprint clearances and no simulation obstacles", () => {
    expect(OPEN_PROP_COUNT).toBe(287);
    expect(openPropLayout(603)).toEqual(openPropLayout(603));
    expect(openPropLayout(603)).not.toEqual(openPropLayout(604));
    for(const seed of [0,1,2,603,0xffffffff]) {
      const props=openPropLayout(seed); expect(props).toHaveLength(287);
      for(const [i,p] of props.entries()) {
        expect(Math.hypot(p.x,p.z+18)-p.radius).toBeGreaterThanOrEqual(6);
        expect(openSpawnLaneDistance(p.x,p.z)-p.radius).toBeGreaterThanOrEqual(2);
        expect(p.x-p.radius).toBeGreaterThanOrEqual(-80.915);expect(p.x+p.radius).toBeLessThanOrEqual(80.915);
        expect(p.z-p.radius).toBeGreaterThanOrEqual(-71.27);expect(p.z+p.radius).toBeLessThanOrEqual(35.27);
        for(const q of props.slice(i+1)) expect(Math.hypot(p.x-q.x,p.z-q.z)).toBeGreaterThanOrEqual(p.radius+q.radius+.3);
      }
      expect(props.some(p=>p.x < -40)).toBe(true);expect(props.some(p=>p.x > 40)).toBe(true);
      expect(props.some(p=>p.z < -50)).toBe(true);expect(props.some(p=>p.z > 10)).toBe(true);
    }
    const ground=createOpenGround({...THANH_THACH_AI,arena:"open"});
    updateOpenGround(ground,0,false,603);
    const scatter=ground.getObjectByName("open-scatter")!;
    expect(scatter.userData.layout).toEqual(openPropLayout(603));
    const layout=scatter.userData.layout;
    updateOpenGround(ground,1,false,603);expect(scatter.userData.layout).toBe(layout);
    updateOpenGround(ground,2,false,604);expect(scatter.userData.layout).toEqual(openPropLayout(604));
    expect(scatter.children.reduce((n,c)=>n+(c as THREE.InstancedMesh).count,0)).toBe(287);
  });
  it("groups offscreen live foes within 8 m and prioritizes boss/elite clusters on the viewport ellipse", () => {
    const world={...makeWorld({mode:"survival"}).world,arena:"open" as const};world.heroes=[{x:0,z:mmToU(-18000)}];
    const normal=spawnBeast(world,"phong-lang","A",{wave:1,x:mmToU(5000),z:mmToU(-18000)});
    const far=spawnBeast(world,"phong-lang","A",{wave:1,x:mmToU(15000),z:mmToU(-18000)});
    const elite=spawnBeast(world,"phong-lang","A",{wave:1,x:mmToU(20000),z:mmToU(-18000),elite:"cuong"});
    const boss=spawnBeast(world,"thiet-boi-lang-vuong","A",{wave:1,x:mmToU(24000),z:mmToU(-18000)});
    const left=spawnBeast(world,"phong-lang","A",{wave:1,x:mmToU(-15000),z:mmToU(-18000)});
    const project=(x:number,_y:number,z:number,out:{x:number;y:number;visible:boolean})=>Object.assign(out,{x:960+x*100,y:540+z*100,visible:false});
    const dirs=offscreenFoeDirections(world,project,1920,1080,900);
    expect(dirs).toHaveLength(4);
    expect(dirs.map(p=>({serial:p.serial,kind:p.kind,count:p.count,worldX:p.worldX,worldZ:p.worldZ}))).toEqual([
      {serial:boss.serial,kind:"boss",count:1,worldX:24,worldZ:-18},
      {serial:far.serial,kind:"elite",count:2,worldX:17.5,worldZ:-18},
      {serial:normal.serial,kind:"normal",count:1,worldX:5,worldZ:-18},
      {serial:left.serial,kind:"normal",count:1,worldX:-15,worldZ:-18},
    ]);
    for(const [i,p] of dirs.entries()) {
      expect(((p.x-960)/888)**2+((p.y-540)/468)**2).toBeCloseTo(1,10);
      expect(p.y).toBeLessThan(540);
      expect(p.y+76*Math.SQRT2*.6+26).toBeLessThanOrEqual(900);
      expect(p.angle).toBeCloseTo(Math.atan2(p.worldZ,p.worldX)+Math.PI/2,10);
      for(const q of dirs.slice(i+1))expect(Math.hypot(p.x-q.x,p.y-q.y)).toBeGreaterThanOrEqual(60);
    }
    const visible=(_x:number,_y:number,_z:number,out:{x:number;y:number;visible:boolean})=>Object.assign(out,{x:960,y:540,visible:true});
    expect(offscreenFoeDirections(world,visible,1920,1080)).toEqual([]);
    expect(offscreenFoeDirections({...world,arena:undefined},project,1920,1080)).toEqual([]);
    boss.alive=false;elite.freed=true;
    expect(offscreenFoeDirections(world,project,1920,1080).map(p=>p.serial)).toEqual([normal.serial,far.serial,left.serial]);
  });
  it("supplies the survival follow point with the existing pause/shop/end guards", () => {
    const app=readFileSync("src/app/app.ts","utf8");
    expect(app).toContain('cameraStatus.arena = w.header.arena === "open" ? "open" : undefined;');
    expect(app).toContain('cameraStatus.follow = survival ? cameraFollow : null;');
    expect(app).toContain('cameraStatus.enabled = (!survival || cameraStatus.arena === "open") && !pausedNow(timing.now) && !m.shopMode.isOpen && !m.runner.finished');
  });
});
