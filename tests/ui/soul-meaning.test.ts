import { createRequire } from "node:module";
import { Mesh, PerspectiveCamera, Scene, Texture, TextureLoader, type Group, type Material, type WebGLRenderer } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import type { FrameInfo } from "../../src/app/contracts";
import { recordsFrom } from "../../src/app/learning";
import { gameStorage } from "../../src/app/storage";
import { SOULS } from "../../src/content/data/souls";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { TRIAL_DECK_WORDS } from "../../src/content/data/trial-set";
import { collectSoul, removeBubble } from "../../src/sim/souls";
import { stepWords } from "../../src/sim/words";
import { createWorld } from "../../src/sim/world";
import { createSoulBar } from "../../src/ui/soul-bar";
import { SoulStrip } from "../../src/ui/soul-film";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const { gloss } = recordsFrom(TRIAL_DECK_WORDS.map((w,i)=>({...w,id:"trial-"+i})),new Map());
const job="công việc; nghề nghiệp", mother="mẹ, má", family="gia đình";
type Point = [number,number];
const high:Point=[775,489], low:Point=[1686,194];

afterEach(()=>vi.restoreAllMocks());

async function setup(start:Point, learn=false, scale=1, reduced=false, element?: "ice") {
  const {window}=new JSDOM('<div id="ic-overlay"></div><div id="ic-quyet"></div>');
  const doc:Document=window.document;
  window.innerWidth=1920; window.innerHeight=1080;
  doc.documentElement.dataset.motion=reduced?"reduce":"full";
  doc.documentElement.style.setProperty("--ic-text-scale",String(scale));
  window.HTMLImageElement.prototype.decode=async()=>{};
  window.HTMLCanvasElement.prototype.getContext=()=>new Proxy({
    createRadialGradient:()=>({addColorStop(){}}),
    measureText:(s:string)=>({width:s.length*24*scale}),
  },{get:(o,k)=>Reflect.get(o,k)??(()=>{})});
  vi.spyOn(TextureLoader.prototype,"load").mockImplementation(()=>new Texture());
  vi.spyOn(gameStorage,"readJson").mockReturnValue(true);
  const header=survivalHeader({arena:"open",preset:"balanced",policy:"stand",bot:"standard",skills:DEFAULT_SKILLS,seed:1,souls:1});
  const world=createWorld(THANH_THACH_AI,header.seed,header);
  world.phase="wave";
  for(let i=0;i<=SOULS.refillTicks;i++) stepWords(world);
  world.events.drain();
  const state=world.souls![0]!, slots=state.bubbles.map(b=>b.word);
  state.bubbles.length=0; state.clock=120;
  const scene=new Scene(), camera=new PerspectiveCamera(28,16/9,1,400);
  camera.position.set(0,35,31); camera.lookAt(0,0,-7.5); camera.updateMatrixWorld();
  // Pin the final film anchors only. Reproject the live and completed words through the same lens.
  const positions=new Map<number,Point>();
  let index=0;
  vi.spyOn(SoulStrip.prototype,"place").mockImplementation((p,c)=>{
    const [x,y]=positions.get(state.bubbles[index++]!.word)!;
    const depth=.85*c.focal/36;
    p.draw.set((x-960)*depth/c.focal,(540-y)*depth/c.focal,-depth).applyMatrix4(camera.matrixWorld);
    c.project(p,p.draw.x,p.draw.y,p.draw.z);
  });
  const node=(s:string)=>doc.querySelector<HTMLElement>(s)!;
  const bar=createSoulBar(node("#ic-quyet"),0,{element,scene,camera,locate:()=>false,blocked:()=>false,
    hero:()=>({x:0,z:0}),project:(_x,_y,_z,out)=>out},{learnMeaning:()=>learn,gloss:id=>gloss.get(id)??null});
  await bar.soulReady;
  const film=scene.getObjectByName("souls-fire") as Mesh;
  let now=0;
  function frame(ms:number) {
    index=0;
    bar.onEvents(world.events.drain(),world);
    bar.frame(world,{dt:(ms-now)/1000} as FrameInfo);
    now=ms;
    if(film.visible) film.onBeforeRender({} as WebGLRenderer,scene,camera,film.geometry,film.material as Material,null as unknown as Group);
    const old=Array.from(doc.querySelectorAll<HTMLElement>(".soul-burst:not([hidden]) .soul-meaning:not([hidden])"))
      .filter(n=>Number(n.style.opacity)>0).map(n=>n.textContent);
    const live=Array.from(doc.querySelectorAll<HTMLElement>(".soul-orb:not([hidden])")).map(o=>[
      o.querySelector(".soul-type")!.getAttribute("aria-label"),o.querySelector(".soul-meaning:not([hidden])")?.textContent??"",
    ]);
    return {old,live,balance:Number(node(".soul-store strong").textContent)};
  }
  function put(slot:number,text:string,point:Point,typed=0,hint=false) {
    const word=slots[slot]!;
    Object.assign(world.words.live[word]!,{wordId:text,text,hint,typed});
    state.bubbles.push({word,text,typed,id:state.nextId++,from:"sky",born:0,until:600});
    positions.set(word,point);
  }
  function finish(slot:number) {
    const entry=world.words.live[slots[slot]!]!;
    collectSoul(world,entry,0); removeBubble(world,entry);
  }
  put(0,"job",start,2,true);
  expect(frame(0).live).toEqual([["job",job]]);
  finish(0);
  return {frame,put,finish,state,bar,scene,
    level:()=> (scene.getObjectByName("souls-vessel-0") as Mesh<import("three").PlaneGeometry,import("three").ShaderMaterial>).material.uniforms.level!.value as number,
    opacity:()=>Number(node(".soul-burst .soul-meaning").style.opacity),
    move:(slot:number,point:Point)=>positions.set(slots[slot]!,point),
    close(){bar.dispose();window.close();}};
}

it.each([false,true])("keeps the active hint and clears the old meaning under an idle word (learn=%s)",async learn=>{
  const t=await setup(high,learn);
  try {
    // The slot changes before the completion event is painted. 'f' is locked, 'm' is still available.
    t.put(0,"mother",[778,384]); t.put(1,"family",[1653,198],1,true);
    t.frame(0);
    for(const ms of [110,111,220,439,440,1060,1239,1240]) {
      const {old,live,balance}=t.frame(ms);
      expect(live).toEqual([["mother",learn?mother:""],["family",family]]);
      expect(balance).toBe(ms<440?3:4);
      expect(old,"age "+ms).toEqual([]);
    }
  } finally { t.close(); }
});

it("keeps the full fade window when both other words are far away",async()=>{
  const t=await setup(low);
  try {
    t.put(0,"mother",[750,458]); t.put(1,"family",[1542,399],1,false);
    t.frame(0);
    for(const ms of [109,110,111,165,220,440,1060,1150,1239,1240,1600]) {
      const {old,live}=t.frame(ms);
      expect(live).toEqual([["mother",""],["family",""]]);
      expect(old,"age "+ms).toEqual(ms>110 && ms<1240?[job]:[]);
      if(ms===165 || ms===1150) expect(t.opacity()).toBeCloseTo(.5);
      if(ms===220 || ms===1060) expect(t.opacity()).toBe(1);
    }
  } finally { t.close(); }
});

it.each([[1,false],[1.5,true]] as const)("checks each old meaning again as a third word crosses it (%s, reduced=%s)",async(scale,reduced)=>{
  const t=await setup(high,false,scale,reduced);
  try {
    t.put(0,"mother",[1350,500],5,true); t.frame(0);
    expect(t.frame(180)).toEqual({old:[job],live:[["mother",mother]],balance:3});
    t.finish(0); t.put(0,"family",[370,480],1,true); t.frame(180);
    expect(t.frame(400).old).toEqual([job,mother]);
    t.move(0,[775,489-105*scale]);
    expect(t.frame(450)).toEqual({old:[mother],live:[["family",family]],balance:4});
    t.move(0,high);
    expect(t.frame(500).old).toEqual([mother]);
    t.move(0,[1350,500]);
    expect(t.frame(620)).toEqual({old:[job],live:[["family",family]],balance:6});
    t.move(0,[775,680]);
    expect(t.frame(800).old).toEqual([job,mother]);
    expect(t.frame(1240).old).toEqual([mother]);
    expect(t.frame(1420).old).toEqual([]);
  } finally { t.close(); }
});

it("the reduced vessel and counter reflect actual gains and spending immediately, including after restoration", async () => {
  const t = await setup(high, false, 1, true, "ice");
  try {
    for (const balance of [t.state.balance, 0, 7, SOULS.limit, 1]) {
      t.state.balance = balance;
      expect(t.frame(0).balance).toBe(balance);
      expect(t.level()).toBeCloseTo((balance / SOULS.limit) ** .62);
    }
    t.bar.releaseSouls!();
    expect(t.scene.children.filter(m => m.name.startsWith("souls-"))).toHaveLength(0);
    await t.bar.restoreSouls!();
    expect(t.frame(0).balance).toBe(1);
    expect(t.level()).toBeCloseTo((1 / SOULS.limit) ** .62);
  } finally { t.close(); }
});
