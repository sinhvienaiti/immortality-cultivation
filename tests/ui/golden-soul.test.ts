import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { Mesh, PerspectiveCamera, Scene, Texture, TextureLoader, type Group, type Material, type WebGLRenderer } from "three";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import type { FrameInfo } from "../../src/app/contracts";
import * as storage from "../../src/app/storage";
import { gameStorage } from "../../src/app/storage";
import { createSoundHooks, soundFor } from "../../src/audio/hooks";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { SAVE } from "../../src/content/rules";
import type { GoldenBubble, SimEvent, World } from "../../src/content/types";
import { maskedGolden } from "../../src/sim/golden";
import { stepWords } from "../../src/sim/words";
import { applyCommand, createWorld, step } from "../../src/sim/world";
import { createSoulBar } from "../../src/ui/soul-bar";
import { StrikePool } from "../../src/ui/soul-strike";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const key=SAVE.prefix+"golden-guide";
const cleanup:(()=>void)[]=[];
afterEach(()=>{ while(cleanup.length) cleanup.pop()!(); vi.restoreAllMocks(); });

async function setup(text="Could you check the bill?",hidden=[0],seen=false,keymap?:()=>Record<string,string>, introduced=false) {
  const {window}=new JSDOM('<body><div id="ic-overlay"></div><div id="ic-quyet"></div></body>');
  const doc:Document=window.document;
  window.innerWidth=1920; window.innerHeight=1080;
  window.HTMLImageElement.prototype.decode=async()=>{};
  const fill=vi.fn();
  const context=new Proxy({
    font:"",fillText:fill,measureText(ch:string) {
      return {width:parseFloat(this.font.split(" ")[1]!)*(ch===" "?.3:ch==="i"?.34:.6)};
    }
  },{get:(o,k)=>Reflect.get(o,k)??(()=>{})});
  window.HTMLCanvasElement.prototype.getContext=()=>context;
  vi.spyOn(TextureLoader.prototype,"load").mockImplementation(()=>new Texture());
  const read=vi.spyOn(gameStorage,"readJson").mockImplementation(k=>k===key?seen:k.endsWith("classic-souls-intro")?introduced:0);
  const write=vi.spyOn(gameStorage,"writeJson").mockReturnValue(true);
  const hit=vi.spyOn(StrikePool.prototype,"triggerScreen");
  const header=survivalHeader({arena:"open",preset:"balanced",policy:"stand",bot:"standard",skills:DEFAULT_SKILLS,seed:73,souls:1});
  const world=createWorld(THANH_THACH_AI,header.seed,header);
  world.phase="wave"; stepWords(world); world.events.drain();
  const state=world.souls![0]!, id=state.bubbles[0]!.id;
  const g:GoldenBubble={id,text,hidden,total:1200,until:1201,typed:0,misses:Array(text.length).fill(0),
    hiddenErrors:0,hiddenStart:-1,hiddenTicks:-1,lastKeyAt:1};
  state.golden=g;
  const scene=new Scene(), camera=new PerspectiveCamera(28,16/9,1,400);
  const a=42*Math.PI/180;
  camera.position.set(0,52.8*Math.sin(a),52.8*Math.cos(a)-7.55);
  camera.lookAt(0,0,-7.55);camera.updateMatrixWorld();
  const node=(s:string)=>doc.querySelector<HTMLElement>(s)!;
  const bar=createSoulBar(node("#ic-quyet"),0,{scene,camera,locate:()=>false,blocked:()=>false,
    hero:()=>({x:0,z:0}),project:(_x,_y,_z,out)=>out},{keymap});
  cleanup.push(()=>{bar.dispose();window.close();});
  await bar.soulReady;
  const film=scene.getObjectByName("souls-fire") as Mesh;
  const send=(...events:SimEvent[])=>bar.onEvents(events,world);
  const open:SimEvent={type:"golden-open",seat:0,tick:1,id,text,hidden,total:g.total,until:g.until};
  send(open);
  const frame=(ms=16,paused=false)=>{
    const batch=world.events.drain();
    send(...batch);
    bar.frame(world,{dt:ms/1000,paused} as FrameInfo);
    if(film.visible) film.onBeforeRender({} as WebGLRenderer,scene,camera,film.geometry,film.material as Material,null as unknown as Group);
    return batch;
  };
  function type(s:string) {
    for(const ch of s.toLowerCase()) applyCommand(world,ch===" "?{type:"golden-space",seat:0,ms:1}:
      {type:"key",seat:0,letter:ch.charCodeAt(0)-97,ms:1,origin:{x:0,z:0},aim:null});
  }
  function secret(answer:string) {
    expect(doc.body.textContent).not.toContain(answer);
    expect(doc.documentElement.outerHTML).not.toContain(answer);
    for(const n of doc.querySelectorAll("*")) for(const attr of n.attributes) expect(attr.value).not.toContain(answer);
  }
  const line=node(".golden-line"),root=node(".golden-soul"),timer=node(".golden-time"),result=node(".golden-result");
  const letter=(i:number)=>line.children[i] as HTMLElement;
  return {world,state,g,doc,frame,type,hit,fill,node,line,root,timer,result,letter,secret,read,write,send,open};
}

it("masks before the first paint, anchors Kaisei, and scales the single line inside the art",async()=>{
  const {g,doc,node,line,letter,secret,frame,type,read,write}=await setup();
  secret("Could"); frame(); secret("Could");
  expect(line.textContent).toBe(maskedGolden(g));
  expect(line.style.fontFamily).toContain("IC Imperial Gold");
  expect(line.style.fontSize).toBe("34px");
  expect(letter(1).style.width).toBe("0.55em");
  expect(letter(1).classList.contains("gap")).toBe(true);
  const art=node(".golden-art"), left=line.style.left;
  expect(art.getAttribute("src")).toMatch(/hon-vang-9.webp$/);
  expect(parseFloat(art.style.left)+parseFloat(art.style.width)*.4525).toBeCloseTo(960);
  expect(parseFloat(art.style.top)+parseFloat(art.style.height)*97.5/194).toBeCloseTo(205.2);
  expect(node(".soul-guide").firstElementChild?.textContent).toBe("Type the whole sentence, fill the gap");
  expect(read).toHaveBeenCalledWith(key);
  type("co");frame();secret("Could");
  expect(line.style.left).toBe(left);
  expect(letter(1).style.width).toBe("0.6em");
  expect(node(".golden-guide").hidden).toBe(true);
  expect(write).toHaveBeenCalledWith(key,true);
  expect(node(".soul-orb:not([hidden]) .soul-type").style.getPropertyValue("--letter-alpha")).toBe("0.75");
  doc.documentElement.style.setProperty("--ic-text-scale","1.5");frame();
  const em=parseFloat(line.style.fontSize);
  expect(em).toBeGreaterThan(34);expect(em).toBeLessThan(51);
  expect(Array.from(line.children).reduce((w,n)=>w+parseFloat((n as HTMLElement).style.width)*em,0)).toBeLessThanOrEqual(1920*.46*.72+.01);
});

it.each(["timer","continue"])("waits for the first accepted soul key after a break (%s)",async route=>{
  const {world,state,frame,doc,type}=await setup();
  state.golden=null;
  const bubble=state.bubbles[0]!, first=bubble.text[0]!;
  const next=()=>doc.querySelector(".soul-field.is-live .soul-orb:not([hidden]) .is-next");
  frame();
  expect(next()?.textContent).toBe(first);
  world.phase="break"; world.phaseEndsAt=world.tick+1;
  step(world); frame();
  if(route==="timer") step(world);
  else applyCommand(world,{type:"continue"});
  frame(0);
  expect(world.phase).toBe("warning");
  expect(next()?.textContent).toBeUndefined();
  type(first);
  expect(frame(0)).toContainEqual(expect.objectContaining({result:"asleep"}));
  step(world); frame();
  expect(bubble.typed).toBe(0);
  expect(next()?.textContent).toBe(first);
  type(first);
  expect(bubble.typed).toBe(1);
});

it("keeps the golden sentence and an unfinished word through the wake-up frame",async()=>{
  const {world,state,g,frame,root,doc,type}=await setup("May we come in now?",[2]);
  const bubble=state.bubbles[0]!;
  world.phase="break"; stepWords(world); frame();
  applyCommand(world,{type:"continue"}); frame(0);
  expect(root.hidden).toBe(false);
  expect(doc.querySelectorAll(".soul-orb:not([hidden])").length).toBe(0);
  type("m");
  expect(g.typed).toBe(1);
  applyCommand(world,{type:"release",seat:0});
  state.golden=null; stepWords(world);
  type(bubble.text[0]!);
  expect(bubble.typed).toBe(1);
  world.phase="break"; stepWords(world); frame();
  applyCommand(world,{type:"continue"}); frame(0);
  expect(doc.querySelector(".soul-field.is-live .soul-orb:not([hidden]) .is-done")?.textContent).toBe(bubble.text[0]);
});

it("keeps a miss on the next soul letter, including in reduced motion",async()=>{
  const {doc,frame,node,send,state}=await setup();
  doc.documentElement.dataset.motion="reduce";
  frame();
  const orb=node(".soul-orb:not([hidden])");
  const bubble=state.bubbles.find(b=>String(b.id)===orb.dataset.id)!;
  expect(orb.querySelector(".is-next")?.textContent).toBe(bubble.text[0]);
  bubble.typed=1;
  send({type:"word-progress",seat:0,word:bubble.word,typed:1,result:"wrong",letter:0,tick:1});
  frame();
  expect(orb.querySelector(".is-done")?.textContent).toBe(bubble.text[0]);
  expect(orb.querySelector(".is-next.is-error")?.textContent).toBe(bubble.text[1]);
  frame(140);
  expect(orb.querySelector(".is-error")).toBeNull();
});

it("shakes on misses, reveals only the third miss and masks again after edits",async()=>{
  const {g,world,frame,letter,type,line,secret,send,open}=await setup();
  frame(); type("cx");frame();frame(10);
  expect(letter(0).classList.contains("is-done")).toBe(true);
  expect(letter(1).classList.contains("is-next")).toBe(true);
  expect(letter(1).classList.contains("is-error")).toBe(true);
  expect(line.style.transform).not.toBe("translate(0em,-50%)");
  type("x");frame(); expect(line.textContent).toMatch(/^C····/);secret("Could");
  type("x");frame(); expect(line.textContent).toMatch(/^Co···/);secret("Could");
  expect(letter(1).classList.contains("hinted")).toBe(true);
  type("ou");frame(); expect(line.querySelector(".is-error")).toBeNull(); expect(line.textContent).toMatch(/^Cou··/);
  applyCommand(world,{type:"backspace",seat:0});frame();expect(line.textContent).toMatch(/^Co···/);
  applyCommand(world,{type:"release",seat:0});frame();
  expect(g.typed).toBe(0);expect(letter(0).classList.contains("is-next")).toBe(true);
  send({...open,seat:1,text:"Wrong person."},{type:"golden-gone",tick:2,id:99,seat:0});
  frame(); expect(line.textContent).toBe("Co··· you check the bill?");secret("Could");
});

it("uses screen strikes only on letters through spaces, joined words, apostrophes and commas",async()=>{
  const {g,state,frame,hit,fill,line,letter,type,node}=await setup("I'd like an egg, please.",[4],true);
  state.bubbles.length=0;
  frame(); expect(node(".golden-guide").hidden).toBe(true);
  type("i");frame();
  expect(g.typed).toBe(2);
  expect(hit.mock.calls[0]!.slice(0,3)).toEqual([-1-g.id,0,"I"]);
  expect(hit.mock.calls[0]![4]).toBeCloseTo(205.2);
  expect(hit.mock.calls[0]![5]).toBe(parseFloat(line.style.fontSize));
  expect(fill).toHaveBeenCalledWith("I",0,expect.any(Number));
  type("d ");frame(); expect(letter(4).classList.contains("is-next")).toBe(true);
  type("likean egg");frame();
  expect(hit.mock.calls.map(c=>c[2]).join("")).toBe("Idlikeanegg");
  frame(240); expect(letter(0).style.opacity).toBe("");
  expect(letter(0).classList.contains("is-done")).toBe(true);
  expect(line.textContent).toBe("I'd like an egg, p·····.");
});

it("waits for the normal lock, clips the clock, pulses only below 25% and freezes on breaks, cards and pause",async()=>{
  const {g,state,frame,timer,doc,root,world,line,type}=await setup();
  g.until=-1;frame(); expect(timer.style.clipPath).toBe("inset(0 0% 0 0)");
  g.until=330;state.clock=30;frame();
  expect(timer.classList.contains("low")).toBe(false);
  g.until=270;frame();expect(timer.style.clipPath).toBe("inset(0 80% 0 0)");
  expect(timer.classList.contains("low")).toBe(true); expect(+timer.style.opacity).toBeCloseTo(.6);
  state.clock=60;frame();expect(+timer.style.opacity).toBe(1);
  doc.documentElement.dataset.motion="reduce";state.clock=90;frame();expect(+timer.style.opacity).toBe(1);
  expect(timer.classList.contains("low")).toBe(true);
  type("co");frame();const shown=line.textContent;
  frame(2500,true);expect(root.hidden).toBe(true);
  world.phase="break";stepWords(world);frame();expect(root.hidden).toBe(true);
  world.phase="wave";world.cardOffer={seat:0} as World["cardOffer"];stepWords(world);frame();expect(root.hidden).toBe(true);
  delete world.cardOffer;frame();expect(root.hidden).toBe(false);
  expect(state.clock).toBe(90);expect(line.textContent).toBe(shown);
});

it("keeps soul-word silent",async()=>{
  const {world}=await setup();
  const hooks=createSoundHooks({audio:false});
  hooks.onEvents([{type:"soul-word",seat:0,tick:1,id:1,wordId:"book",gain:2}],world);
  hooks.frame(world,{now:100,dt:.016,alpha:0} as FrameInfo);
  expect(hooks.mixer.log).toEqual([]);hooks.dispose();
});

it.each([28,30])("finishes from the event snapshot, using actual gain at balance %i",async balance=>{
  const {state,g,frame,world,root,result,type,line,hit}=await setup();
  state.balance=balance;
  type("could you check the bill");
  expect(state.golden).toBeNull();
  const events=frame();
  expect(hit.mock.calls.at(-1)?.[2]).toBe("l");
  expect(root.classList.contains("solved")).toBe(true);expect(line.textContent).toBe(g.text);
  expect(result.textContent).toBe(balance===30?"Swift":"Swift +2");
  const hooks=createSoundHooks({audio:false});
  const done=events.filter(e=>e.type==="golden-done");
  expect(done).toHaveLength(1);
  hooks.onEvents(done,world);
  hooks.frame(world,{now:100,dt:.016,alpha:0} as FrameInfo);
  // The cue marks the sentence grade, including when the soul bank is full.
  expect(hooks.mixer.log).toEqual(["reward-star-award"]);hooks.dispose();
  expect(soundFor(done[0]!,1)).toBeNull();
  frame(799);expect(root.hidden).toBe(false);
  frame(1);expect(root.hidden).toBe(true);expect(result.hidden).toBe(false);
  frame(399);expect(result.hidden).toBe(false);
  frame(1);expect(result.hidden).toBe(true);expect(line.textContent).toBe("");
});

it("drops Clear on a lull and never replays the result",async()=>{
  const {g,frame,world,root,result,type}=await setup();
  frame();type("cxxxould you check the bill");
  const done=frame().find(e=>e.type==="golden-done")!;
  expect(soundFor(done,0)).toBe("reward-cultivation-fill");
  expect(soundFor(done,1)).toBeNull();
  expect(g.hiddenErrors).toBe(3);expect(result.textContent).toBe("Clear +8");
  world.phase="lull";frame();world.phase="wave";frame();
  expect(root.hidden && result.hidden).toBe(true);
});

it("shows the whole muted sentence for one live second on timeout",async()=>{
  const {state,g,frame,world,root,result,line,secret,type}=await setup();
  frame();type("c");frame();secret("Could");
  state.clock=g.until-1;stepWords(world);expect(state.golden).toBeNull();frame();
  expect(root.classList.contains("expired")).toBe(true);expect(line.textContent).toBe(g.text);
  expect(result.hidden).toBe(true);frame(2000,true);frame(999);expect(root.hidden).toBe(false);
  frame(1);expect(root.hidden).toBe(true);secret("Could");
});

it("maps only local typing events to the existing key recordings",()=>{
  for(const result of ["right","wrong","reveal","back"] as const) {
    const e={type:"golden-progress",id:1,tick:4,seat:0,typed:1,result} as const;
    expect(soundFor(e,0)).toBe(result==="right"?"key-letter":result==="back"?"trial-backspace":"key-wrong");
    expect(soundFor(e,1)).toBeNull();
  }
});

it("fits short six-to-one art, handles two gaps, and re-masks a fully typed answer on Escape",async()=>{
  const {world,g,frame,node,line,secret,type,doc}=await setup("Many birds sing well.",[0,2]);
  const posture=doc.createElement("div");
  posture.className="ic-hud__posture";posture.hidden=true;doc.body.append(posture);
  vi.spyOn(posture,"getBoundingClientRect").mockReturnValue({bottom:142,right:457} as DOMRect);
  frame();expect(node(".golden-art").getAttribute("src")).toMatch(/hon-vang-6.webp$/);
  expect(line.textContent).toBe("M··· birds s··· well.");
  secret("Many");secret("sing");
  type("many");frame();expect(line.textContent).toBe("Many birds s··· well.");
  applyCommand(world,{type:"release",seat:0});frame();secret("Many");
  expect(line.textContent).toBe(maskedGolden(g));
  Object.assign(doc.defaultView!,{innerWidth:1280,innerHeight:720});
  posture.hidden=false;frame();
  expect(parseFloat(node(".golden-art").style.left)).toBeGreaterThan(457);
});

it("keeps the cast guide in step with all four soul keycaps after a swap",async()=>{
  let map:Record<string,string>={};
  const {frame,node,doc}=await setup(undefined,undefined,false,()=>map);
  frame();
  const tip=node(".soul-guide").lastElementChild!;
  expect(tip.textContent).toContain("1–4");
  map={"soul-2":"Digit4","soul-1":"Digit9"};
  frame();
  const keys=[...doc.querySelectorAll(".soul-slot kbd")].slice(0,4).map(k=>k.textContent);
  expect(keys).toEqual(["9","4","3","2"]);
  expect(tip.textContent).toContain(keys.join(", "));
  map={}; frame();
  expect(tip.textContent).toContain("1–4");
});

it("shows three skippable instructions once, only recording the first live frame", async () => {
  const { state, node, frame, write } = await setup();
  state.golden = null;
  const key = SAVE.prefix + "classic-souls-intro";
  frame(16, true);
  expect(write).not.toHaveBeenCalledWith(key, true);
  frame();
  expect(node(".soul-guide strong").textContent).toBe("How to play Classic");
  expect(node(".soul-guide").querySelectorAll("div:not(.golden-guide)")).toHaveLength(3);
  expect(write).toHaveBeenCalledWith(key, true);
  node(".soul-skip").click();
  frame();
  expect(node(".soul-guide").hidden).toBe(true);
});

it("introduces the new Classic to returning players and keeps later runs clear", async () => {
  const saved = storage.loadKey("save");
  vi.spyOn(storage, "loadKey").mockReturnValue({ ...saved, from: "key" });
  const first = await setup();
  first.state.golden = null;
  first.frame();
  expect(first.node(".soul-guide strong").textContent).toBe("Classic has changed");
  const next = await setup(undefined, undefined, false, undefined, true);
  next.state.golden = null;
  next.frame();
  expect(next.node(".soul-guide").hidden).toBe(true);
});
