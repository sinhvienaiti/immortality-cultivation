import * as THREE from "three";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEGACY_FROST_EFFECT, type LegacyFrostEvent } from "../../src/view/skills/frost-lance-legacy";
import { createFrostRain, rainCrown, rainHash, rainRingRadius, rainStartTick, rainVariant } from "../../src/view/skills/frost-lance-parts";
import { V } from "../../src/view/skills/frost-rain-parts";
import { FORMATION_ROOT } from "../../src/view/fx/formation";
import { FrostLance } from "../../src/view/skills/frost-lance";
import type { Renderer3D } from "../../src/view/renderer";
import type { World } from "../../src/content/types";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const fx=LEGACY_FROST_EFFECT;
type Event=LegacyFrostEvent;
const blocks=Array.from({length:5},(_,k)=>({x:-7+k*3.5,z:k%2?-8:-3,impactTick:54+k*20,radiusMm:5000}));
const charge=(id=7):Event=>({type:"skill-fx",tick:0,seat:0,skill:"frost-lance",stage:"frost-charge",x:2,z:4,toX:-7,toZ:-3,count:5,frost:{castId:id,castTick:0,launchTick:30,impactTick:54,radiusMm:5000,blocks}});
const event=(stage:Event["stage"],k:number,tick:number):Event=>({...charge(),stage,tick,frost:{...charge().frost!,block:k,blocks:undefined}});
const world=(tick:number)=>({tick,beasts:{list:[]}} as unknown as World);
function renderer(enabled=true,quality="high"):Renderer3D {
 const camera=new THREE.PerspectiveCamera(28,16/9,0.1,500);camera.position.set(0,36,25);camera.lookAt(0,0,-4);camera.updateMatrixWorld(true);
 const passes:unknown[]=[{}],scene=new THREE.Scene(),root=new THREE.Group();scene.add(root);
 return {quality,camera,layers:{fx:root},stage:{scene,bloom:{enabled,strength:0.37},size:{width:1920,height:1080},composer:{passes,insertPass:(p:unknown,i:number)=>passes.splice(i,0,p),removePass:(p:unknown)=>passes.splice(passes.indexOf(p),1)}}} as unknown as Renderer3D;
}
const urls:string[]=[];
beforeEach(()=>{
 urls.length=0;
 vi.spyOn(THREE.TextureLoader.prototype,"load").mockImplementation((url,onLoad)=>{urls.push(String(url));const t=new THREE.Texture();t.image={width:1,height:1};t.userData.url=String(url);queueMicrotask(()=>onLoad?.(t));return t;});
 // claude r4: the crystal GLBs stand in as a unit octahedron (base y 0, tip y 1) in tests
 vi.spyOn(GLTFLoader.prototype,"loadAsync").mockImplementation(async()=>{const g=new THREE.OctahedronGeometry(0.5,0);g.translate(0,0.5,0);const scene=new THREE.Group();scene.add(new THREE.Mesh(g));return {scene} as never;});
 vi.stubGlobal("fetch",vi.fn(async(url:string)=>({ok:true,json:async()=>JSON.parse(readFileSync(new URL("../../public"+url,import.meta.url),"utf8"))})));
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
function mesh(group:THREE.Group,name:string):THREE.Mesh {return group.getObjectByName(name) as THREE.Mesh;}

describe("Frost rain runtime xa4",()=>{
 it("reduced motion keeps every lance and damage ring on sim ticks, halves snow and disables the optical pass live",async()=>{
  let reduced=false;
  const r=renderer(),g=new THREE.Group(),p=createFrostRain(r,g,undefined,()=>reduced);
  const host=new FrostLance(r,undefined,()=>reduced);
  try{
   await p.ready;p.configure(charge().frost!,2,4);host.onEvent(charge(),world(0));
   p.evaluate(70);const ring=mesh(g,"frost-rain-ring-0"),radius=ring.scale.x;
   const crown=mesh(g,"frost-rain-crown-0"),crownSize=crown.scale.x;
   const count=(mesh(g,"frost-rain-snow") as THREE.InstancedMesh).count;
   p.evaluate(240);const tailCount=(mesh(g,"frost-rain-snow") as THREE.InstancedMesh).count;
   host.update(world(55),0,0);
   reduced=true;p.evaluate(70);host.update(world(55),0,0);
   expect(ring.scale.x).toBe(radius);expect(crown.scale.x).toBe(crownSize);
   expect((mesh(g,"frost-rain-snow") as THREE.InstancedMesh).count).toBe(Math.floor(count/2));
   p.evaluate(240);expect((mesh(g,"frost-rain-snow") as THREE.InstancedMesh).count).toBe(Math.floor(tailCount/2));
   expect(r.stage.bloom.strength).toBe(.37);
   for(const pass of r.stage.composer.passes.slice(0,-1))expect(pass.enabled).toBe(false);
   for(const b of blocks){const name=`frost-rain-meteor-${blocks.indexOf(b)}`;p.evaluate(b.impactTick-.001);expect(mesh(g,name).visible).toBe(true);p.evaluate(b.impactTick+4);expect(mesh(g,name).visible).toBe(true);p.evaluate(b.impactTick+10);expect(mesh(g,name).visible).toBe(false);}
   reduced=false;host.update(world(55),0,0);expect(r.stage.composer.passes.some(pass=>pass.enabled)).toBe(true);
  }finally{p.dispose();host.dispose();}
 });
 it("matches every ringMm tick and fractional front for each authoritative 5m block",async()=>{
  const r=renderer(),g=new THREE.Group(),p=createFrostRain(r,g);
  try{
   await p.ready;p.configure(charge().frost!,2,4);
   for(let k=0;k<blocks.length;k++)for(let age=0;age<=30;age++){
    p.evaluate(blocks[k]!.impactTick+age);
    const ring=mesh(g,`frost-rain-ring-${k}`);
    expect(ring.position.x).toBe(blocks[k]!.x);expect(ring.position.z).toBe(blocks[k]!.z);
    expect(ring.scale.x).toBeCloseTo(fx.ringMm[age]!/1000,10);expect(ring.scale.z).toBe(ring.scale.x);
    expect(ring.userData.radiusMm).toBe(5000);
    const cracks=mesh(g,`frost-rain-cracks-${k}`),mat=cracks.material as THREE.ShaderMaterial;
    expect(cracks.renderOrder).toBe(-1);expect(cracks.scale.x).toBe(10);
    expect(mat.uniforms.uR!.value).toBeCloseTo(ring.scale.x/5,8);
   }
   expect(rainRingRadius(18.5)).toBeCloseTo((fx.ringMm[18]!+fx.ringMm[19]!)/2000,10);
   expect(rainRingRadius(100)).toBe(5);
   // Radius comes from the individual block metadata, not a separate visual constant.
   p.configure({...charge().frost!,blocks:[{...blocks[0]!,radiusMm:3000}]},2,4);p.evaluate(84);
   expect(mesh(g,"frost-rain-ring-0").scale.x).toBe(3);
  }finally{p.dispose();}
 });
 it("claude r8: each 3D ice meteor bursts out of its sky rift 23 ticks before its hit, dives onto the exact impact point, drives in, then bursts",async()=>{
  const r=renderer(),g=new THREE.Group(),p=createFrostRain(r,g);
  try{
   await p.ready;p.configure(charge().frost!,2,4);
   for(let k=0;k<blocks.length;k++){
    const b=blocks[k]!,fly=fx.fallTicks+10,start=b.impactTick-fly,name=`frost-rain-meteor-${k}`;
    expect(rainStartTick(b.impactTick)).toBe(b.impactTick-fx.fallTicks-10);
    // r8: no hang high in the sky (judges r7): the rock is hidden until 3 ticks before its 20-tick dive
    p.evaluate(start-0.01);expect(mesh(g,name).visible).toBe(false);
    p.evaluate(b.impactTick-23.5);expect(mesh(g,name).visible).toBe(false);
    p.evaluate(b.impactTick-22);expect(mesh(g,name).visible).toBe(true);
    // r9: the flat rift card is retired (judges r8: a dandelion puff); the rock tears out of a storm cloud of library mist
    expect(mesh(g,`frost-rain-portal-${k}`).visible).toBe(false);
    // r9: the palm's riser card is retired (a capsule sticker); a glint spark climbs instead
    p.evaluate(b.impactTick-30);expect(mesh(g,`frost-rain-riser-${k}`).visible).toBe(false);
    p.evaluate(b.impactTick-0.0001);const meteor=mesh(g,name),dir=meteor.userData.dir as THREE.Vector3;
    // the rock's leading face (its centre plus 0.35 of its size along the fall) meets the impact point
    const lead=meteor.position.clone().addScaledVector(dir,meteor.scale.x*0.35);
    expect(lead.x).toBeCloseTo(b.x,2);expect(lead.y).toBeCloseTo(0,2);expect(lead.z).toBeCloseTo(b.z,2);
    // r9: the egg-shaped comet card is retired; a Fresnel rim on the rock and 3D-aligned tapered ribbons carry the tail
    expect(mesh(g,`frost-rain-comet-${k}`).visible).toBe(false);expect(mesh(g,`frost-rain-meteor-rim-${k}`).visible).toBe(true);
    p.evaluate(b.impactTick+3);expect(meteor.visible).toBe(true);expect(meteor.position.y).toBeLessThan(-0.3);
    p.evaluate(b.impactTick+10);expect(meteor.visible).toBe(false);expect(mesh(g,`frost-rain-comet-${k}`).visible).toBe(false);
    expect(mesh(g,`frost-rain-lance-${k}`).visible).toBe(false); // the lance crystal stays in the library, unused
    p.evaluate(b.impactTick);expect(mesh(g,`frost-rain-ring-${k}`).scale.x).toBeCloseTo(fx.ringMm[0]!/1000);
   }
  }finally{p.dispose();}
 });
 it("claude r8: 3D ice meteors (approved stills A/B on a crystal shell) dive 56-72 degrees on a slant, tumbling, entry sides alternating",async()=>{
  const r=renderer(),g=new THREE.Group(),p=createFrostRain(r,g);
  try{await p.ready;p.configure(charge().frost!,2,4);
   const right=new THREE.Vector3().setFromMatrixColumn(r.camera.matrixWorld,0),sides:number[]=[],tex=new Set<string>();
   for(const [k,b] of blocks.entries()){
    const meteor=mesh(g,`frost-rain-meteor-${k}`),start=(meteor.userData.start as THREE.Vector3).clone(),dir=meteor.userData.dir as THREE.Vector3;
    const elev=Math.asin(-dir.y)*180/Math.PI;expect(elev).toBeGreaterThanOrEqual(55.9);expect(elev).toBeLessThanOrEqual(72.1);
    expect(start.y).toBeGreaterThanOrEqual(8);expect(start.y).toBeLessThanOrEqual(18);
    const screen=start.clone().project(r.camera);expect(screen.y).toBeLessThanOrEqual(0.931);expect(Math.abs(screen.x)).toBeLessThanOrEqual(0.951);
    sides.push(Math.sign(start.clone().sub(new THREE.Vector3(b.x,0,b.z)).dot(right)));
    p.evaluate(b.impactTick-8);
    expect(meteor.visible).toBe(true);
    const m=meteor.material as THREE.ShaderMaterial;expect(m.depthTest).toBe(true);expect(m.depthWrite).toBe(true);expect(m.blending).toBe(THREE.NormalBlending);
    expect(meteor.geometry.getAttribute("position")).toBeDefined(); // a real 3D shell, not a card
    const url=(m.uniforms.uTex!.value as THREE.Texture).userData.url as string;tex.add(url);
    expect(url).toMatch(/ice\/stills-ice-meteor\/ice-meteor\.v1-try[AB]-alpha\.png$/);
    // a solid rock ~2-4.5 m across that grows as it nears and tumbles in 3D over the fall
    const s0=meteor.scale.x;expect(s0).toBeGreaterThan(2);const q=meteor.quaternion.clone();p.evaluate(b.impactTick-2);
    expect(meteor.quaternion.angleTo(q)).toBeGreaterThan(0.3);expect(meteor.scale.x).toBeGreaterThan(s0);
    const crown=mesh(g,`frost-rain-crown-${k}`).material as THREE.ShaderMaterial;
    expect((crown.uniforms.uHeroScr!.value as THREE.Vector4).z).toBeGreaterThan(0);
   }
   expect(new Set(sides).size).toBe(2);expect(tex.size).toBe(2);
   p.evaluate(blocks[0]!.impactTick+12);g.updateMatrixWorld(true);
   const erupt=mesh(g,"frost-rain-erupt-c") as THREE.InstancedMesh;expect(erupt.visible).toBe(true);expect(erupt.count).toBeGreaterThan(5);
   // r5: the spire leans back from the camera (~17 degrees) so its height reads at the 55-degree view, never flat
   const m4=new THREE.Matrix4(),up=new THREE.Vector3();erupt.getMatrixAt(0,m4);up.set(0,1,0).transformDirection(m4);expect(up.y).toBeGreaterThan(0.9);
   const fwd=r.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();expect(up.dot(fwd)).toBeGreaterThan(0.1);
  }finally{p.dispose();}
 });
 it.each([16/9,4/3,21/9,9/16])("claude r5: lays the array flat round the caster at aspect %s",async aspect=>{
  const r=renderer();r.camera.aspect=aspect;r.camera.updateProjectionMatrix();const g=new THREE.Group(),p=createFrostRain(r,g);
  try{await p.ready;p.configure(charge().frost!,2,4);p.evaluate(45);g.updateMatrixWorld(true);
   const array=g.getObjectByName("frost-rain-ground-array")!;
   expect(array.position.x).toBeCloseTo(2);expect(array.position.z).toBeCloseTo(4);
   const outer=mesh(g,"frost-rain-sky-outer"),normal=new THREE.Vector3(0,0,1).transformDirection(outer.matrixWorld);
   expect(Math.abs(normal.y)).toBeCloseTo(1);
   expect(outer.scale.x).toBeCloseTo(7.2*2);
   expect((outer.material as THREE.ShaderMaterial).uniforms.uAlpha!.value).toBeLessThanOrEqual(0.8);
  }finally{p.dispose();}
 });
 it("xa12: overlaps two flights and keeps snow through the aftermath",async()=>{
  const r=renderer(),g=new THREE.Group(),p=createFrostRain(r,g);
  try{await p.ready;p.configure(charge().frost!,2,4);p.evaluate(52);
   expect(blocks.filter((_,k)=>mesh(g,`frost-rain-meteor-${k}`).visible)).toHaveLength(2);
   p.evaluate(240);expect((mesh(g,"frost-rain-snow") as THREE.InstancedMesh).count).toBeGreaterThan(100);
   p.evaluate(300);expect((mesh(g,"frost-rain-field-shade").material as THREE.ShaderMaterial).uniforms.uI!.value).toBeGreaterThan(0);
  }finally{p.dispose();}
 });
 it("keeps six shared scene lights visible before, during and after casts across seats",()=>{
  const r=renderer(),f=new FrostLance(r);f.prepare([0,1]);
  const count=()=>{let n=0;r.stage.scene.traverseVisible(o=>{if((o as THREE.Light).isLight)n++;});return n;};
  try{
   const lights=r.layers.fx.getObjectByName("frost-lights")!;
   expect(lights.visible).toBe(true);expect(lights.children).toHaveLength(6);expect(count()).toBe(6);
   f.onEvent(charge(),world(0));f.update(world(45),0,0);expect(count()).toBe(6);
   f.onEvent({...charge(8),seat:1},world(45));f.update(world(90),0,0);expect(count()).toBe(6);
   f.update(world(435),0,0);expect(count()).toBe(6);expect(lights.children.every(o=>(o as THREE.Light).intensity===0)).toBe(true);
   f.clear();expect(count()).toBe(6);
  }finally{f.dispose();}
 });
 it("keeps the shared final strike light on the flying final lance",async()=>{
  const r=renderer(),g=new THREE.Group(),p=createFrostRain(r,g);
  try{await p.ready;p.configure(charge().frost!,2,4);p.evaluate(125);
   const light=r.layers.fx.getObjectByName("frost-lights")!.children[2] as THREE.PointLight;
   expect(light.intensity).toBeGreaterThan(0);expect(light.position.distanceTo(p.tip)).toBeLessThan(1e-8);
  }finally{p.dispose();}
 });
 it("lets only the newest channel write shared light positions and intensities",()=>{
  const r=renderer(),f=new FrostLance(r),reference=renderer(),single=new FrostLance(reference);
  f.prepare([1,0]);single.prepare([1]);
  try {
   f.onEvent(charge(),world(0));const newest={...charge(8),seat:1,x:-5,z:-7};
   f.onEvent(newest,world(0));single.onEvent(newest,world(0));
   f.update(world(43),0,0);single.update(world(43),0,0);
   const snapshot=(r:Renderer3D)=>r.layers.fx.getObjectByName("frost-lights")!.children.map(o=>[...o.position.toArray(),(o as THREE.Light).intensity]);
   expect(snapshot(r)).toEqual(snapshot(reference));
  }finally{f.dispose();single.dispose();}
 });
 it("awaits rain texture uploads and prepares the post pass before the battle scene warmup",async()=>{
  const r=renderer(),buffer=new THREE.WebGLRenderTarget(2,2);let active:THREE.WebGLRenderTarget|null=null;
  const compile=vi.fn(()=>expect(active).not.toBe(null)),initTexture=vi.fn(),render=vi.fn();
  Object.defineProperty(r.stage,"renderer",{value:{compile,render,initTexture,getRenderTarget:()=>active,setRenderTarget:(target:THREE.WebGLRenderTarget|null)=>{active=target;}}});
  Object.defineProperties(r.stage.composer,{readBuffer:{value:buffer},writeBuffer:{value:buffer}});
  const f=new FrostLance(r);f.prepare([0]);
  try {
   await f.ready();
   expect(compile).toHaveBeenCalledTimes(1);
   const uploaded=initTexture.mock.calls.map(([t])=>(t as THREE.Texture).userData.url as string);
   for(const suffix of ["ice-ult/cracked-surface.png","ice-ult/dust.png","ice/ice-vortex-loop.atlas.png","sigils/ice/ice-crack.png"])expect(uploaded).toContain(V+suffix);
   expect(r.layers.fx.getObjectByName("frost-rain")!.visible).toBe(false);
   f.prepare([0]);await f.ready();expect(compile).toHaveBeenCalledTimes(1);expect(render).not.toHaveBeenCalled();expect(active).toBe(null);
  }finally{f.dispose();buffer.dispose();}
 });
 it("does not restore an old camera callback when two views leave in attachment order",()=>{
  const r=renderer(),scene=r.stage.scene,before=scene.onBeforeRender,after=scene.onAfterRender;
  const a=new FrostLance(r),b=new FrostLance(r);
  for(const f of [a,b]){
   f.onEvent(charge(),world(0));f.update(world(blocks[0]!.impactTick+2),0,0);
  }
  a.dispose();b.dispose();
  expect(scene.onBeforeRender).toBe(before);expect(scene.onAfterRender).toBe(after);
 });
 it("claude r5: locks a frozen foe in solid crystals and punches the camera only for the render on each hit",async()=>{
  const r=renderer(),g=new THREE.Group(),p=createFrostRain(r,g);
  const f=new FrostLance(r),cam=r.camera,scene=r.stage.scene;
  try{
   await p.ready;p.configure(charge().frost!,2,4);
   p.evaluate(60,[{x:2,y:1.5,z:-3,size:2,age:0.3,remaining:1.2}]);
   const cage=mesh(g,"frost-rain-encase") as THREE.InstancedMesh;expect(cage.visible).toBe(true);expect(cage.count).toBeGreaterThanOrEqual(4);
   f.onEvent(charge(),world(0));f.update(world(blocks[0]!.impactTick+2),0,0);
   const pos=cam.position.clone(),fov=cam.fov,proj=cam.projectionMatrix.clone();
   scene.onBeforeRender(undefined as never,scene,cam,undefined as never,undefined as never,undefined as never);
   expect(cam.position.distanceTo(pos)+Math.abs(cam.fov-fov)).toBeGreaterThan(0.01);
   scene.onAfterRender(undefined as never,scene,cam,undefined as never,undefined as never,undefined as never);
   expect(cam.position.distanceTo(pos)).toBeLessThan(1e-9);expect(cam.fov).toBe(fov);expect(cam.projectionMatrix.equals(proj)).toBe(true);
  }finally{p.dispose();f.dispose();}
 });
 it("retains dead victims at their final position, pops a shell then shatters it",()=>{
  const r=renderer(),locate=vi.fn((_ref:unknown,out:THREE.Vector3)=>{out.set(3,1.6,-2);return true;}),f=new FrostLance(r,locate),w=world(54);
  w.beasts.list.push({slot:0,serial:99,alive:false,x:0,z:0} as World["beasts"]["list"][number]);f.onEvent(charge(),w);
  try {
   f.onEvent({...event("frost-hit",0,54),frost:{...event("frost-hit",0,54).frost!,beast:{slot:0,serial:99},holdTicks:0}},w);
   f.update({...w,tick:62},0,0);const shells=mesh(r.layers.fx,"frost-rain-shells") as THREE.InstancedMesh;
   expect(shells.count).toBe(1);expect(shells.geometry.getAttribute("iPos").getX(0)).toBe(3);
   w.beasts.list[0]={slot:0,serial:100,alive:true,x:600000,z:600000} as World["beasts"]["list"][number];
   f.update({...w,tick:80},0,0);expect(shells.count).toBe(1);expect(shells.geometry.getAttribute("iPos").getX(0)).toBe(3);
   // xa7: a killed foe stays frozen in its block for 1.6 s, then shatters
   f.update({...w,tick:54+90},0,0);expect(shells.count).toBe(1);
   f.update({...w,tick:54+100},0,0);expect(shells.count).toBe(0);
  }finally{f.dispose();}
 });
 it("selects lance and crown cells reproducibly from castId/block, with block 0 always try4",async()=>{
  const r=renderer(),g=new THREE.Group(),p=createFrostRain(r,g);
  try{
   await p.ready;
   for(const id of [7,8,7001]){
    p.configure(charge(id).frost!,2,4);
    expect(rainVariant(id,0)).toBe(3);
    for(let k=0;k<5;k++){
     p.evaluate(blocks[k]!.impactTick-1);
     const mat=mesh(g,`frost-rain-lance-${k}`).material as THREE.ShaderMaterial;
     expect((mat.uniforms.uCore!.value as THREE.Texture).userData.url).toBe(V+`ice-rain/rain-lance.v1-try${rainVariant(id,k)+1}.png`);
     const crown=mesh(g,`frost-rain-crown-${k}`).material as THREE.ShaderMaterial,cell=rainCrown(id,k);
     expect((crown.uniforms.uCell!.value as THREE.Vector4).toArray()).toEqual([cell%2/2,1-(Math.floor(cell/2)+1)/2,0.5,0.5]);
     expect(rainVariant(id,k)).toBe(rainVariant(id,k));expect(rainCrown(id,k)).toBe(rainCrown(id,k));
     expect(rainHash(id,k,2)).toBe(rainHash(id,k,2));
    }
   }
   expect(new Set([7,8,9,10,11].map(id=>rainVariant(id,1))).size).toBeGreaterThan(1);
  }finally{p.dispose();}
 });
 it("uses only shipped assets and metadata, no lab imports or private RNG, and stays under 300 draws",async()=>{
  const r=renderer(),g=new THREE.Group(),p=createFrostRain(r,g);
  try{
   await p.ready;p.configure(charge().frost!,2,4);
   const copy=readFileSync(new URL("../../scripts/copy-frost-lance-assets.mjs",import.meta.url),"utf8");
   expect(V).toBe("/assets/immortality-cultivation/fx/frost-lance/");
   for(const url of urls){expect(url.startsWith(V)||url.startsWith(FORMATION_ROOT)).toBe(true);expect(url).not.toContain("/art-src/");expect(readFileSync(new URL("../../public"+url,import.meta.url)).length).toBeGreaterThan(0);}
   expect(copy).toContain('"world/world-cloud-sea-loop"');expect(copy).toContain('"ice/ice-ground-mark"');expect(copy).toContain('f + ".json"');
   for(const file of ["frost-lance.ts","frost-lance-parts.ts","frost-rain-parts.ts"]){
    const text=readFileSync(new URL("../../src/view/skills/"+file,import.meta.url),"utf8");
    expect(text).not.toMatch(/from\s+["'][^"']*lab\//);expect(text).not.toContain('"/art-src/');expect(text).not.toContain("Math.random");
    expect(text).not.toMatch(/drawnLaunch|numberAt|\bdefer\(|\bfollow\(/);
   }
   let count=0;g.traverse(o=>{if((o as THREE.Mesh).isMesh)count++;});expect(count).toBeLessThanOrEqual(300);
   const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
   g.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh){geometries.add(m.geometry);for(const mat of Array.isArray(m.material)?m.material:[m.material])materials.add(mat);}});
   for(let tick=0;tick<=334;tick+=0.5){
    p.evaluate(tick,[{x:2,y:1.5,z:-3,size:2,age:tick/60,remaining:1.5-tick/60}]);
    g.traverse(o=>{expect([...o.position.toArray(),...o.scale.toArray(),...o.quaternion.toArray()].every(Number.isFinite)).toBe(true);
     const geo=(o as THREE.Mesh).geometry;if(geo)for(const name of ["position","iPos","iFx","iA","iB","iC"]){const a=geo.getAttribute(name);if(a)expect(Array.from(a.array).every(Number.isFinite)).toBe(true);}
    });
   }
   const afterG=new Set<THREE.BufferGeometry>(),afterM=new Set<THREE.Material>();g.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh){afterG.add(m.geometry);for(const mat of Array.isArray(m.material)?m.material:[m.material])afterM.add(mat);}});
   expect(afterG).toEqual(geometries);expect(afterM).toEqual(materials);
  }finally{p.dispose();}
 });
 it("keeps optics per block, uses world time, restores bloom, ignores the launch alias and retains the last tail",()=>{
  const r=renderer(),f=new FrostLance(r);f.prepare([0]);f.onEvent(charge(),world(0));
  try{
   f.update(world(18),0,999999);expect(r.stage.bloom.strength).toBeLessThan(0.37);
   f.onEvent(event("frost-launch",0,30),world(30));
   const pass=r.stage.composer.passes[0] as unknown as {enabled:boolean;uniforms:Record<string,{value:unknown}>};
   for(const [k,b] of blocks.entries()){
    f.onEvent(event("frost-impact",k,b.impactTick),world(b.impactTick));f.update(world(b.impactTick),0,0);
    expect(pass.enabled).toBe(true);expect(pass.uniforms.uImpactFrame!.value).toBe(0);
    expect(pass.uniforms.uRadialBlur!.value).toBeCloseTo(0.012*(k===4?1.2:k===0?1:0.88));
    const before=pass.uniforms.uFlash!.value;f.update(world(b.impactTick),0,900000);expect(pass.uniforms.uFlash!.value).toBe(before);
   }
   f.onEvent(event("frost-end",4,164),world(164));f.update(world(354),0,0);expect(r.layers.fx.getObjectByName("frost-rain")!.visible).toBe(true);
   f.update(world(435),0,0);expect(r.layers.fx.getObjectByName("frost-rain")!.visible).toBe(false);expect(r.stage.bloom.strength).toBe(0.37);
   f.clear();expect(r.stage.bloom.strength).toBe(0.37);
  }finally{f.dispose();}
  expect(r.stage.composer.passes).toHaveLength(1);
 });
 it.each(["low","medium"])("keeps post disabled on %s and restores bloom on tier/enable changes",quality=>{
  const r=renderer(true,quality),f=new FrostLance(r);f.prepare([0]);f.onEvent(charge(),world(0));
  try{
   f.update(world(18),0,0);expect(r.stage.composer.passes).toHaveLength(1);expect(r.stage.bloom.strength).toBeLessThan(0.37);
   f.update(world(54),0,0);expect(r.stage.composer.passes).toHaveLength(1);
   r.stage.bloom.enabled=false;f.update(world(55),0,0);expect(r.stage.bloom.strength).toBe(0.37);
   f.clear();expect(r.stage.bloom.strength).toBe(0.37);
  }finally{f.dispose();}
 });
 it("cools and restores the real formation while the cast is active",()=>{
  const r=renderer(),disc=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffffff}));disc.name="open-formation-disc";r.stage.scene.add(disc);
  const f=new FrostLance(r);f.onEvent(charge(),world(0));
  try{f.update(world(6),0,0);expect(disc.material.color.r).toBeLessThan(disc.material.color.b);expect(disc.material.emissive.r).toBeLessThan(1);const chargeRed=disc.material.color.r;f.update(world(54),0,0);expect(disc.material.color.r).toBeLessThan(chargeRed);f.clear();expect(disc.material.color.r).toBe(1);expect(disc.material.emissive.r).toBe(1);}
  finally{f.dispose();disc.geometry.dispose();disc.material.dispose();}
 });
 it("resolves actual victims each frame, uses holdTicks and never shortens an existing freeze",()=>{
  const r=renderer(),locate=vi.fn((_ref:unknown,out:THREE.Vector3)=>{out.set(3,1.6,-2);return true;}),f=new FrostLance(r,locate);
  const w=world(54);w.beasts.list.push({slot:0,serial:99,alive:true,x:0,z:0} as World["beasts"]["list"][number]);
  f.onEvent(charge(),w);
  try{
   const hit={...event("frost-hit",0,54),frost:{...event("frost-hit",0,54).frost!,beast:{slot:0,serial:99},holdTicks:90}};
   f.onEvent(hit,w);f.update(w,0,0);expect(locate).toHaveBeenCalled();
   f.onEvent({...hit,tick:74,frost:{...hit.frost,block:1,holdTicks:5}},w);
   f.update({...w,tick:130},0,0);
   let shells:THREE.InstancedMesh|undefined;r.layers.fx.traverse(o=>{const g=(o as THREE.Mesh).geometry;if(g?.getAttribute("iPos")&&g.getAttribute("iFx")&&(o as THREE.Mesh).material instanceof THREE.ShaderMaterial&&((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uMask)shells=o as THREE.InstancedMesh;});
   expect(shells?.count).toBe(1);expect(shells!.geometry.getAttribute("iPos").getX(0)).toBe(3);
   const size = shells!.geometry.getAttribute("iFx").getX(0);
   locate.mockImplementation((_ref:unknown,out:THREE.Vector3)=>{out.set(3,2.4,-2);return true;});
   f.update({...w,tick:131},0,0);expect(shells!.geometry.getAttribute("iFx").getX(0)).toBeCloseTo(size,5);
   f.update({...w,tick:145},0,0);expect(shells?.count).toBe(0);
   // r9 (judges r8: flat paper-cut shard cards): the broken block bursts into solid 3D chips
   const shardCount=()=>(mesh(r.layers.fx,"frost-rain-encase") as THREE.InstancedMesh).count;
   expect(shardCount()).toBeGreaterThan(0);
   f.update({...w,tick:220},0,0);expect(shells?.count).toBe(0);
  }finally{f.dispose();}
 });
});
