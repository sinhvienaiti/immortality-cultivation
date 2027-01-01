import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { Mesh, PerspectiveCamera, Scene, Texture, TextureLoader, type WebGLRenderer } from "three";
import { optionsFromUrl, startApp, type IcHandle } from "../../src/app/app";
import type { LoopHooks } from "../../src/app/loop";
import { LIVELY, type LivingTextSetting } from "../../src/app/storage";
import { advanceChain } from "../../src/sim/word-chain";
import { stepWords } from "../../src/sim/words";
import { SoulField } from "../../src/view/souls/field";
import { FlameField6 } from "../../src/view/souls/hoa6-field";
import { waitForReady } from "../limits";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
const audit = vi.hoisted(() => ({
  items: new Map<object, {name:string; calls:number}>(),
  hooks: null as LoopHooks | null,
  scene: null as Scene | null,
  camera: null as PerspectiveCamera | null,
  living: "still" as LivingTextSetting,
  panel: () => ({ onEvents() {}, frame() {}, dispose() {}, isOpen:false, clear() {}, close() {}, open() {} }),
}));

// Observe construction, including transient geometry, the hidden simulation scene
// and both attachments of each target. Scene traversal alone misses all three.
vi.mock("three", async original => {
  const three = await original<typeof import("three")>();
  const exports: Record<string,unknown> = {...three};
  function observe(item: {dispose():void}, name:string) {
    if(audit.items.has(item)) throw Error("duplicate allocation");
    const entry = {name,calls:0}, dispose = item.dispose.bind(item);
    audit.items.set(item,entry);
    item.dispose=()=>{entry.calls++;dispose();};
  }
  for(const [name,C] of Object.entries(three)) {
    if(typeof C!=="function" || !C.prototype?.dispose ||
      !(C.prototype instanceof three.BufferGeometry || C===three.BufferGeometry ||
        C.prototype instanceof three.Material || C===three.Material ||
        C.prototype instanceof three.Texture || C===three.Texture ||
        C.prototype instanceof three.RenderTarget || C===three.RenderTarget)) continue;
    exports[name]=new Proxy(C as new (...args:never[])=>{dispose():void}, {
      construct(target,args) {
        const value=Reflect.construct(target,args);
        observe(value,name);
        if(value instanceof three.RenderTarget) for(const texture of value.textures) observe(texture,"attachment");
        return value;
      },
    });
  }
  return exports;
});
vi.mock("../../src/app/loop",()=>({createLoop:(hooks:LoopHooks)=>{
  audit.hooks=hooks; return { start(){}, stop(){}, setPaused(){}, paused:false, steps:0 };
}}));
vi.mock("../../src/view/prewarm",()=>({beginSceneWarmup:()=>null}));
vi.mock("../../src/view/boss-warmup",()=>({bossWarmup:()=>({urgent:false,promote:async()=>{},schedule(){},cancel(){}})}));
vi.mock("../../src/view/renderer",async original=>({
  ...await original<typeof import("../../src/view/renderer")>(),
  createRenderer:(_:unknown,quality:string)=>({
    quality, scene:audit.scene, camera:audit.camera, stage:{renderer:{initTexture(){}}}, layers:{actors:{}},
    info:()=>({gpu:"test"}), resetMatchResolution(){}, setViewInsets(){}, updateCamera(){}, dispose(){},
    project:(_x:number,_y:number,_z:number,out:object)=>Object.assign(out,{x:640,y:360,visible:true}),
    canvas:{getBoundingClientRect:()=>({left:0,top:0,width:1280,height:720})},
    render(){
      const mesh=audit.scene!.getObjectByName("souls-fire") as Mesh;
      if(mesh?.visible) mesh.onBeforeRender({} as WebGLRenderer,audit.scene!,audit.camera!,mesh.geometry,mesh.material as never,null as never);
    }
  })
}));
vi.mock("../../src/view/stage",()=>({createGreyBoxView:()=>({
  clear(){}, player:{position:{x:0,z:0}}, actors:{clearFx(){},setBossModel(){},locate(){},crowd:{bodyOf:()=>({
    species:"wolf", geometry:(audit.scene!.getObjectByName("souls-ghost") as Mesh).geometry,
    uniforms:{},pose:new Float32Array(24)
  })}},
  stage:{highlightSlot(){}},fx:{playingOut:false,releaseUnused(){}},presenters:[],dispose(){}
})}));
vi.mock("../../src/ui/ban-quyet",async original=>{
  const real=await original<typeof import("../../src/ui/ban-quyet")>();
  return {...real,createBanQuyet:(...args:Parameters<typeof real.createBanQuyet>)=>
    real.createBanQuyet(args[0],args[1],{...args[2],livingText:()=>audit.living})};
});
vi.mock("../../src/ui/skin",async original=>({...await original<typeof import("../../src/ui/skin")>(),applySkin(){}}));
vi.mock("../../src/app/learning",()=>({
  loadDeckSource:async()=>({records:["book","word","lake","light"].map(text=>({text,wordId:text,level:1,group:"known",mastery:90,recalls:3})),gloss:new Map(),dueCount:0,fallback:true}),
  createLearning:()=>({...audit.panel(),flush(){},wordBook:()=>[],matchWords:()=>[]})
}));
vi.mock("../../src/ui/realm-of-insight",()=>({loadRealmAssets:async()=>({}),createRealmOfInsight:()=>({...audit.panel(),reset(){}})}));
vi.mock("../../src/ui/ime-banner",()=>({createImeBanner:audit.panel}));
vi.mock("../../src/app/quick",()=>({createQuickSettings:()=>({blocking:false,panel:null,destroy(){}})}));
vi.mock("../../src/ui/hud",()=>({createHud:()=>({...audit.panel(),notify(){}})}));
vi.mock("../../src/ui/foe-badges",()=>({createFoeBadges:audit.panel}));
vi.mock("../../src/ui/wave-card",()=>({createWaveCard:audit.panel}));
vi.mock("../../src/ui/review-card",()=>({createReviewCard:audit.panel}));
vi.mock("../../src/ui/results",()=>({starsFor:()=>3,createResults:()=>({...audit.panel(),show(){},hide(){}})}));
vi.mock("../../src/audio/hooks",async original=>({...await original<typeof import("../../src/audio/hooks")>(),
  createUiAudio:()=>({...audit.panel(),mixer:{},screenAmbience(){},playUi(){},preview(){},setLevels(){},setKeySounds(){},pause(){},resume(){}}),
  createSoundHooks:()=>({...audit.panel(),playUi(){},playLetterEffect(){},setLevels(){}})
}));

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();audit.items.clear();});

it("enters and leaves ten Classic matches each way with the real word presenters",async()=>{
  const {window:win}=new JSDOM('<div id="ic-canvas"></div><div id="ic-overlay"></div><div id="ic-quyet"></div>',
    {url:"https://example.test/?wpm=35",pretendToBeVisual:true});
  const doc:Document=win.document;
  win.focus=()=>{}; doc.hasFocus=()=>true;
  win.HTMLImageElement.prototype.decode=async()=>{};
  win.HTMLCanvasElement.prototype.getContext=()=>new Proxy({
    createRadialGradient:()=>({addColorStop(){}}),
    measureText:()=>({width:22,fontBoundingBoxAscent:31,fontBoundingBoxDescent:9}),
    getImageData:()=>({data:new Uint8Array(0)}),createLinearGradient:()=>({addColorStop(){}})
  },{get:(o,k)=>Reflect.get(o,k)??(()=>{})});
  vi.stubGlobal("window",win);vi.stubGlobal("document",doc);vi.stubGlobal("localStorage",win.localStorage);vi.stubGlobal("Image",win.Image);
  vi.spyOn(TextureLoader.prototype,"load").mockImplementation(()=>new Texture());
  const dispose=vi.spyOn(SoulField.prototype,"dispose");
  const begin=vi.spyOn(SoulField.prototype,"begin");
  const scene=audit.scene=new Scene(), camera=audit.camera=new PerspectiveCamera(28,16/9,1,400);
  camera.position.set(0,35,31);camera.lookAt(0,0,-7.5);camera.updateMatrixWorld();
  const base="?mode=survival&arena=open";
  async function round(on:boolean,n:number) {
    const search=base+(on?"":"&souls=0");
    win.history.replaceState(null,"",search+"&wpm=35");
    const app=startApp(doc,{...optionsFromUrl(search,true),seed:7,debug:true,quality:n%2?"high":"low"});
    try {
      const handle=win.__ic as IcHandle;
      await waitForReady(()=>expect(handle.world()).not.toBeNull());
      const w=handle.world()!;
      expect(w.header.evenHits).toBe(1);
      expect(w.header.souls).toBe(on?1:undefined);
      expect(!!scene.getObjectByName("souls-fire")).toBe(on);
      expect(scene.children.filter(m=>m.name.startsWith("souls-vessel-"))).toHaveLength(2*+on);
      expect(!!doc.querySelector(".soul-chain")).toBe(on);
      expect(w.header.wordChain).toBe(on ? 1 : undefined);
      w.phase="wave";stepWords(w);
      const frame=(i:number)=>audit.hooks!.frame({now:100+i*16,dt:1/60,worldDt:1/60,alpha:0});
      if(on) {
        doc.documentElement.dataset.motion=n===9?"reduce":"full";
        audit.living=LIVELY[n%9]!;
        for(let i=0;i<85;i++) frame(i);
        // Include the species-specific mesh allocated lazily after a death.
        const field=begin.mock.contexts[0] as FlameField6;
        expect(field).toBeInstanceOf(FlameField6);
        expect(field["ghosts"].raise(12,field["chest"])).toBe(true);
        expect(scene.children.filter(c=>c.name==="souls-ghost")).toHaveLength(2);
        const word=doc.querySelector(".soul-orb:not([hidden]) .soul-type")!;
        const next=word.querySelector<HTMLElement>(".is-next")!;
        expect(next.style.transform).toBe("none");
        expect(next.querySelector("canvas")).toBeNull();
        expect(!!word.querySelector(".ic-lively-ink")).toBe(n!==9);
        const bubble=w.souls![0]!.bubbles[0]!;
        bubble.typed=1;frame(86);
        expect(word.children[1]!.classList.contains("is-next")).toBe(true);
        expect((word.children[1] as HTMLElement).style.transform).toBe("none");
        expect(word.children[1]!.querySelector("canvas")).toBeNull();
        if (n === 0 || n === 9) {
          const soul = w.souls![0]!, before = soul.balance;
          const store = () => Number(doc.querySelector(".soul-store strong")!.textContent);
          soul.chain!.count = 4;
          advanceChain(w,0,"word");
          frame(87);
          expect(doc.querySelector(".chain-bonus")!.textContent).toBe("+1 soul");
          expect(doc.querySelector(".chain-number")!.getAttribute("aria-label")).toBe("Chain 5, next 10");
          expect(store()).toBe(before + (n === 9 ? 1 : 0));
          for (let i=88; i<127; i++) frame(i);
          expect(store()).toBe(before + (n === 9 ? 1 : 0));
          frame(127);
          expect(store()).toBe(before+1);
        }
      } else frame(0);
    } finally { app.dispose(); }
  }
  // Once-per-page shared CSS, jsdom selectors and font cache.
  await round(false,0);
  const baseline=doc.querySelectorAll("*").length;
  const listeners:{node:EventTarget;type:string;cb:unknown;capture:boolean}[]=[];
  const proto=win.EventTarget.prototype;
  for(const method of ["addEventListener","removeEventListener"] as const){
    const orig=proto[method];
    proto[method]=function(this:EventTarget,type:string,cb:unknown,opts?:boolean|EventListenerOptions){
      const capture=typeof opts==="boolean"?opts:!!opts?.capture;
      const i=listeners.findIndex(l=>l.node===this && l.type===type && l.cb===cb && l.capture===capture);
      if(method==="addEventListener"&&i<0)listeners.push({node:this,type,cb,capture});
      if(method==="removeEventListener"&&i>=0)listeners.splice(i,1);
      return orig.call(this,type,cb,opts);
    };
  }
  try {
    for(let n=0;n<10;n++) for(const on of [true,false]){
      audit.items.clear();dispose.mockClear(); begin.mockClear();
      await round(on,n);
      expect(begin.mock.calls.length>0).toBe(on);
      expect(dispose).toHaveBeenCalledTimes(+on);
      if(on) expect(dispose.mock.instances[0]).toBeInstanceOf(FlameField6);
      const items=[...audit.items.values()];
      const count=(name:string)=>items.filter(v=>v.name===name).length;
      expect(count("WebGLRenderTarget")).toBe(2*+on);
      expect(count("attachment")).toBe(4*+on);
      expect(count("DataTexture")).toBe(2*+on);
      expect(count("CanvasTexture")).toBe(+on);
      // The chain overlay owns its own painted atlas, material and instanced quad.
      expect(count("Texture")).toBe(4*+on);
      // Both sides of the vessel have their own material and plane.
      expect(count("ShaderMaterial")).toBe(15*+on);
      expect(count("InstancedBufferGeometry")).toBe(11*+on);
      expect(count("BufferGeometry")).toBe(+on);
      expect(count("PlaneGeometry")).toBe(13*+on);
      expect(items.filter(v=>v.calls!==1)).toEqual([]);
      expect(scene.children).toHaveLength(0);
      expect(doc.querySelectorAll("*")).toHaveLength(baseline);
      expect(doc.querySelector(".soul-chain,.soul-field,.soul-bar,.ic-bq")).toBeNull();
      expect(listeners.filter(l=>l.node===win||l.node===doc||(l.node as Node).isConnected).map(l=>l.type)).toEqual([]);
    }
  } finally {win.close();}
});
