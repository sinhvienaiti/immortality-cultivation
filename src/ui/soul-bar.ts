import { soulBindings } from "../app/input-router";
import { createChainHud } from "./chain-hud";
import { REWARD_SLOTS } from "./chain-feedback";
import { CHAIN_CSS } from "./styles/chain";
import { SoulStrip } from "./soul-film";
import { type Camera, Scene, type WebGLRenderer } from "three";
import { soulBurst } from "../view/souls/field";
import { FlameField6 } from "../view/souls/hoa6-field";
import { SoulVessel } from "../view/souls/vessel";
import { soulDrops, soulHit, soulsReceived } from "../view/souls/absorb-times";
import type { GhostSource } from "../view/souls/ghost";
import type { Projector } from "../app/contracts";
import type { ActorsView } from "../view/actors";
import type { Quality, SoulBubble, World } from "../content/types";
import type { createBanQuyet, BanQuyetPresenter } from "./ban-quyet";
import { SOULS } from "../content/data/souls";
import { uToM } from "../sim/fixed";
import { CROWD_LOOKS } from "../view/crowd";
import { gameStorage, loadKey } from "../app/storage";
import { SAVE } from "../content/rules";
import { isBanQuyetLive } from "../sim/words";
import { visibleSouls } from "../sim/souls";
import { el, keyCap, motionReduced } from "./skin";
import { type Rect } from "./screen-zones";
import { createGoldenSoul } from "./golden-soul";
import { SoulEvents, soulCentres } from "./soul-events";
import { soulLayout, soulPose, soulWidth, intersects, SOUL_HEIGHT } from "./soul-layout";
import { createSoulStrip } from "./soul-strip";
import { SOUL_CSS } from "./styles/souls";
import { loadWordFace, wordInkCache } from "./word-style";
import { SOUL_FACE, face, createStrikes } from "./soul-strike";
import { type Element, strikes as timings } from "../view/souls/element";
import { createLivingBar, LivingWord, poseCss, lightCss, type LivingFrame } from "./living-text";
import { letterRole, refuse, soulOpacity } from "./soul-motion";

export interface SoulOptions {
  element?: Element;
  wordChain?: boolean;
  waveShown?(): boolean;
  mixer?: Pick<import("../audio/hooks").SilentMixer, "play">;
  inFilm?(): boolean;
  play?: Camera; overlay?(layer: import("../view/renderer").Overlay): () => void;
  scene: Scene; camera: Camera; project: Projector;
  locate: ActorsView["locate"];
  hero(): {x:number; z:number};
  /** Carries the energy's grains; without it (tests) only the paths run. */
  gl?: WebGLRenderer;
  quality?: Quality;
  /** The dying beast's own body, for the shade its soul leaves in. */
  body?: GhostSource;
  blocked(): boolean;
}
type Options = NonNullable<Parameters<typeof createBanQuyet>[2]>;
export const showSouls = (active:boolean, paused:boolean, blocked:boolean) => active && !paused && !blocked;
const size = (node:HTMLElement, w:number, h:number) => {
  node.style.width = w+"px"; node.style.height = h+"px";
};
export function createSoulBar(host:HTMLElement, seat:number, view:SoulOptions, options:Options):BanQuyetPresenter {
  // Retain only the match options while the graphics context is absent.
  let current: BanQuyetPresenter | undefined = mountSoulBar(host, seat, view, options);
  const release = () => { current?.dispose(); current = undefined; };
  return {
    view: null,
    get soulReady() { return current?.soulReady; },
    attempt(slot) { current?.attempt?.(slot); },
    onEvents(batch, world) { current?.onEvents(batch, world); },
    frame(world, info) { current?.frame(world, info); },
    releaseSouls: release,
    restoreSouls() {
      current ??= mountSoulBar(host, seat, view, options);
      return current.soulReady;
    },
    dispose: release,
  };
}

function mountSoulBar(host:HTMLElement, seat:number, view:SoulOptions, options:Options):BanQuyetPresenter {
  const element = view.element ?? "jade", timing = timings[element];
  const doc = host.ownerDocument, win = doc.defaultView!;
  const style = el(doc,"style"); style.textContent = view.wordChain ? SOUL_CSS + CHAIN_CSS : SOUL_CSS; doc.head.append(style);
  const field = el(doc,"div","soul-field");
  if(timing) field.classList.add("he","he-"+element);
  host.parentElement!.insertBefore(field,doc.getElementById("ic-overlay"));
  // One introduction per profile, independent of the old DEV hint bits.
  const key = SAVE.prefix + "classic-souls-intro";
  let introduced = gameStorage.readJson(key) === true;
  let completed = introduced ? 7 : 0;
  const guide = el(doc, "div", "soul-guide");
  const returning = !introduced && loadKey("save").from !== "default";
  const heading = el(doc, "strong", "", returning ? "Classic has changed" : "How to play Classic");
  const skip = el(doc, "button", "soul-skip", "Skip");
  skip.type = "button";
  skip.onclick = () => teach(7);
  let guideMap: Readonly<Record<string,string>> | undefined;
  const tips = ["1. Type a floating word to attack.", "2. Collect souls from words.", ""].map(t => el(doc, "div", "", t));
  guide.append(heading, skip, ...tips);
  field.append(guide);
  function teach(bits: number) {
    completed |= bits;
    heading.hidden = skip.hidden = guide.hidden = completed === 7;
    for (let i = 0; i < tips.length; i++) tips[i]!.hidden = !!(completed & (1 << i));
  }
  teach(0);
  const strip = createSoulStrip(host,seat,import.meta.env.DEV ? options.testSkill : undefined,view.wordChain);
  if(timing) strip.root.classList.add("he","he-"+element);
  const events = new SoulEvents(seat), strikes = createStrikes(field, element);
  const golden=createGoldenSoul(field,guide,seat,strikes.pool);
  const soulReady = Promise.all([loadWordFace(doc,SOUL_FACE),strikes.ready]).then(()=>{});
  const bar = createLivingBar();
  const frame: LivingFrame = {kind:"still", effects:"full", reduced:false, key:"", text:"", typed:0, active:true, clock:0, now:0};
  const ink = {element,font:"",em:0,base:0,spacing:0,epoch:0};
  const measure = el(doc,"canvas").getContext("2d")!;
  const pool = Array.from({length:Math.max(...SOULS.caps)}, () => {
    const root = el(doc,"div","soul-orb");
    const label = el(doc,"span","soul-meaning"), meaning = doc.createTextNode("");
    // This trial owns a fixed run. The classic drawCell / flight lifecycle
    // removes consumed glyphs, which would also move the strike target.
    const word=el(doc,"span","soul-type");
    word.style.fontFamily=face.family+",serif"; word.style.fontWeight=String(face.weight);
    const letters=Array.from({length:SOULS.stream.maxLen},()=>{
      const node=el(doc,"span","ic-bq__letter"), text=doc.createTextNode("");
      node.append(text); word.append(node);
      return {node,text,offset:0,striking:false,reduced:false};
    });
    label.append(meaning); root.append(word,label); field.append(root);
    root.hidden=true;
    return {living:new LivingWord(),root,word,letters,label,meaning,pose:soulPose(),centre:{id:-1,x:0,y:0,z:0},
      spell:{text:"",offsets:new Float32Array(SOULS.stream.maxLen),font:face.weight+' % "'+face.family+'"'},sky:false,rim:1,wordId:"",dirty:true,typed:-1,shake:-Infinity};
  });
  // Pass the projected word rectangles to the current damage-number presenter.
  const boxes=pool.map(()=>({x:0,y:0,w:0,h:0}));
  const bottom={x:0,y:0,w:0,h:0};
  const layout={slots:[] as Rect[],extras:[] as Rect[],pouch:[bottom]};
  const poses = pool.map(o=>o.pose), ordered = pool.slice();
  poses.length = ordered.length = 0;
  const centres = new Map([[seat,pool.map(o => o.centre)]]);
  const bursts = Array.from({length:8}, () => {
    const root = el(doc,"div","soul-burst");
    const label = el(doc,"span","soul-meaning"), text = doc.createTextNode("");
    label.append(text); root.append(label); root.hidden=true; field.append(root);
    return {root,label,text,...soulBurst()};
  });
  const band = new SoulStrip(), front = new Scene();
  const play = view.play ?? view.camera;
  const first = view.scene.children.length;
  const stage=new FlameField6(view.scene,placeText,view.body,view.gl,view.quality,view.wordChain ? REWARD_SLOTS : 0, element);
  // The gourd over the counter takes the souls; the hero no longer does.
  const vessel = timing ? new SoulVessel(view.scene, element) : undefined, holder = strip.root.querySelector<HTMLElement>(".soul-store")!;
  let centreX = 0, width = 0, height = 0;
  // Only a layout change can move the store. Polling after the DOM writes forces synchronous layout.
  const resize = vessel && win.ResizeObserver ? new win.ResizeObserver(() => { width = 0; }) : undefined;
  resize?.observe(strip.root);
  resize?.observe(holder);
  if (vessel) { stage.vessel = vessel.mouth; stage.swallowed = p => { if (!reduced) vessel.take(p); }; }
  // Only the meshes made by this field. Keep the original scene's hero answer
  // and the same fire, ink and particles, including across a camera cut.
  const meshes = view.scene.children.slice(first);
  let film = false, following = false;
  const remove = view.overlay?.({draw(gl) {
    if (!film) return;
    const clear = gl.autoClear;
    gl.autoClear = false;
    try { gl.clearDepth(); gl.render(front,play); }
    finally { gl.autoClear = clear; }
  }});
  const hud = view.wordChain ? createChainHud(field, view) : undefined;
  const camera=stage.projection;
  const box={x:0,y:0,w:200,h:40};
  let em=44, reduced=false, off=false, alpha=0;
  // Called by the film mesh after all camera punches, including a changed FOV.
  function placeText(cam:Camera) {
    camera.set(cam,camera.W,camera.H,camera.scale);
    for (const o of ordered) {
      const p=o.pose, {x,y,z}=p.draw;
      if (!film && !p.slide) camera.project(p,x,y,z);
      if (film || p.slide || (following && p.locked)) for (const hit of strikes.pool.hits) if (hit.id===o.centre.id) {
        hit.screen=true; hit.em=p.em; hit.x=p.x+hit.offset*p.em; hit.y=p.y;
      }
      const scale=p.em/em;
      o.root.style.transform="translate3d("+(p.x+p.shake)+"px,"+p.y+"px,0) translate(-50%,-50%) scale("+scale+")";
    }
    strikes.render(cam,camera,time,reduced,off);
    golden.paint(reduced);
    // Hand just the struck glyph to the lower canvas while it is enlarged.
    // Keep its advance, and never show two copies of the same letter.
    for(const o of ordered) for(let i=0;i<o.letters.length;i++) {
      const l=o.letters[i]!;
      if(i>=o.typed && !l.striking) continue;
      const hit=strikes.pool.at(o.centre.id,i);
      const striking=!!hit && (reduced || hit.pose.scale!==1 || hit.pose.flash>0);
      if(striking!==l.striking || (striking && l.reduced!==reduced)) {
        l.striking=striking; l.reduced=reduced;
        l.node.style.opacity=striking&&!reduced?"0":"";
        l.node.style.color=striking&&reduced?"var(--s-flash,#fff)":"";
      }
    }
    // A meaning sits below its word (1.2 line height + .2 padding each side).
    const hintRow=1.6*Math.max(16,camera.H*.017);
    for(const b of bursts) if(!b.root.hidden) {
      const v=head3.copy(b.at).project(cam);
      const x=(1+v.x)*camera.W*.5, y=(1-v.y)*camera.H*.5;
      box.x=x-100; box.y=y-20;
      b.root.style.transform="translate3d("+x+"px,"+y+"px,0)";
      b.label.hidden=!b.text.data || poses.some(p=>{
        // Even an idle word without a hint can seem to own this old meaning.
        // Extend only downwards by two hint rows, scaling up with large letters.
        const half=Math.max(hintRow,.8*p.em);
        return intersects(p.x+p.shake,p.y+half,p.w*.56,p.h*.56+half,box);
      });
    }
  }
  const head3=bursts[0]!.at.clone();
  const point = {x:0,y:0,visible:false}, head = {x:0,y:0,z:0};
  const boss = {x:0,y:0,w:0,h:0};
  const emptyMap = {}, obstacles: Rect[] = [];
  let lastStyle = "", cursor = 0, time = 0;
  // A golden sentence resets the sim streak, but the r6 flight clock counts
  // consecutive clean words across that boundary. Preserve each hit in a batch.
  let chain = 0, landing = -Infinity;
  const chains: number[] = [];
  function project(b: SoulBubble, p:typeof poses[number]) {
    if (b.from === "ground" && b.at && !p.placed) {
      p.source.set(uToM(b.at.x),.08,uToM(b.at.z));
    } else if (b.beast) {
      if (view.locate(b.beast.slot,b.beast.serial,"top",head)) p.source.set(head.x,head.y+1.4,head.z);
      else if (!p.placed) p.source.copy(camera.focus).setY(3.2);
    }
  }
  function bossBox(world:World, height:number) {
    for (const b of world.beasts.list) if (b.alive && b.boss && view.locate(b.slot,b.serial,"top",head)) {
      view.project(head.x,head.y,head.z,point);
      boss.x = point.x-height*.09; boss.y = point.y-height*.06; boss.w = height*.18; boss.h = height*.16;
      return boss;
    }
    return null;
  }

  return {
    view:null,soulReady,
    attempt(slot) { events.attempts.push(slot); },
    onEvents(batch) {
      events.read(batch, hud?.feedback, time); golden.read(batch);
      for (const e of batch) {
        if (e.type === "word-complete" && e.seat === seat) chain = e.errors ? 0 : chain + 1;
        if (e.type === "soul-word" && e.seat === seat) chains.push(chain);
      }
      for(const e of batch) if(e.type==="death") {
        const size=CROWD_LOOKS[e.species].sizeM;
        stage.fallen(e.beast.serial,e.x,e.z,Math.max(size[0],size[2])*.62,size[1]*1.3);
      }
    },
    frame(world,info) {
      const state = world.souls![seat]!, bubbles = visibleSouls(world,seat);
      reduced = motionReduced(doc.documentElement);
      following = world.arena === "open";
      const next = !!view.inFilm?.();
      if (next !== film) {
        film = next;
        field.classList.toggle("in-film",film);
        if (remove) (film ? front : view.scene).add(...meshes);
      }
      const live = showSouls(isBanQuyetLive(world,seat), !!info.paused, view.blocked() || !!options.hintsPaused?.());
      alpha=Math.max(0,Math.min(1,alpha+(live?1:-1)*info.dt/.15));
      field.classList.toggle("is-live",live); field.classList.toggle("still",reduced);
      if (live && !introduced) {
        introduced = true;
        gameStorage.writeJson(key, true);
      }
      if (!skip.hidden) skip.disabled = !live;
      if (live) time += info.dt*1000;
      const fx=options.typingFx?.() ?? "full";
      off=fx==="off";
      field.classList.toggle("ink-off",off);
      const calm=reduced||off?0:fx==="soft"?.5:1;
      const keymap=options.keymap?.() ?? emptyMap;
      if (guideMap !== keymap) {
        guideMap = keymap;
        const keys = soulBindings(keymap);
        const caps = (["soul-1","soul-2","soul-3","soul-4"] as const).map(id => keyCap(keys[id])).join(", ");
        tips[2]!.textContent = "3. Press " + (caps === "1, 2, 3, 4" ? "1–4" : caps) + " to spend souls on skills.";
      }
      for(const e of events.pending) {
        const o=pool.find(q=>q.centre.id===e.generation);
        if(!o) continue;
        if(e.kind==="back") {
          strikes.pool.cancel(e.generation,e.typed); o.shake=-Infinity;
        } else if(e.kind==="wrong") o.shake=time;
        else if(e.kind==="correct") {
          o.shake=-Infinity;
          if(off || !e.text || e.typed>=e.text.length) continue;
          const letter=o.letters[e.typed-1];
          if(letter) strikes.pool.trigger(e.generation,e.typed-1,letter.text.data,letter.offset,o.pose.draw);
        }
      }
      for (const e of events.done) {
        const orb = pool.find(o => o.centre.id === e.id);
        const burst = bursts[cursor++ % bursts.length]!;
        burst.start = time; burst.gain = e.gain; burst.id = e.id; burst.last = -1;
        burst.hit = soulHit(chains.shift() ?? state.streak,time-landing,!!timing); landing = time+burst.hit.hit;
        if (!orb) { burst.root.hidden = true; continue; }
        const last=orb.word.getAttribute("aria-label")!;
        if(!off) {
          const hit=strikes.pool.trigger(e.id,last.length-1,last.slice(-1),timing?orb.letters[last.length-1]!.offset:0,orb.pose.draw,true);
          hit.wide=orb.pose.w/orb.pose.em; hit.word=last;
          for(let i=0;i<last.length;i++) hit.offsets[i]=orb.letters[i]!.offset;
        }
        burst.at.copy(orb.pose.draw); burst.w=orb.pose.w/orb.pose.ppm; burst.h=orb.pose.h/orb.pose.ppm; burst.em=orb.pose.em/orb.pose.ppm;
        burst.drops=soulDrops(last.length); burst.power=Math.min(1.3,1+state.streak*.04);
        burst.text.data = options.gloss?.(e.wordId)?.vi ?? "";

        burst.root.hidden = false;
      }
      const W = win.innerWidth, H = win.innerHeight;
      const wave = world.phase === "prep" || world.phase === "break" || world.phase === "lull" || !!view.waveShown?.();
      let withheld = hud && state.chain ? hud.frame(state.chain, time, W, H, live, wave, reduced) : 0;
      for (const b of bursts) withheld += b.gain-soulsReceived(time-b.start,b.gain,b.hit);
      if(completed!==7) {
        const bits=(events.done.length?1:0) | ((completed&1) && !withheld?2:0) | (events.spent?4:0);
        if(bits) teach(bits);
      }
      const received = reduced && vessel ? state.balance : Math.max(0,state.balance-withheld);
      strip.frame(world,keymap,received,events,reduced,hud?.feedback.landed);
      const scale=Number(doc.documentElement.style.getPropertyValue("--ic-text-scale")) || 1;
      const goldenLocked=golden.frame(world,live,time,scale,reduced,off,calm);
      guide.hidden=completed===7 && golden.tip.hidden;
      if (vessel) {
        if (W !== width || H !== height) {
          width = W; height = H;
          const r = holder.getBoundingClientRect();
          centreX = r.x + r.width / 2;
        }
        vessel.place(film ? play : view.camera, W, H, centreX, H * .992, H * .222,
          received / SOULS.limit, Math.min(.05, info.dt), alpha, reduced);
      }
      if (!live) {
        options.onWordLayout?.(null);
        stage.begin(info.dt);
        if(alpha) for(const o of ordered) stage.orb(o.pose,o.sky,alpha,reduced,o.rim,o.centre.id,o.spell,o.typed>0,Math.max(0,o.typed));
        stage.end(); events.clear(); return;
      }
      const lens=film ? play : view.camera;
      camera.set(lens,W,H,scale);
      band.begin(film,view.camera,view.hero());
      em=camera.max*camera.scale;
      const metrics=em+":"+wordInkCache.epoch;
      if (lastStyle !== metrics) {
        lastStyle=metrics;
        measure.font=face.weight+' '+em+'px "'+face.family+'"';
        const metricsX=measure.measureText("x");
        ink.font=measure.font; ink.em=em; ink.spacing=face.spacing*em; ink.epoch=wordInkCache.epoch;
        ink.base=metricsX.fontBoundingBoxAscent ? (metricsX.fontBoundingBoxAscent-metricsX.fontBoundingBoxDescent)/2 : em*.36;
        for (const o of pool) o.dirty = true;
      }
      const learn = options.learnMeaning?.();
      const owner=bubbles.find(b=>b.typed>0);
      const locked = goldenLocked || !!owner;
      bar.typing=goldenLocked?"golden":owner?String(owner.id):"";
      frame.kind=timing?timing.living:options.livingText?.() ?? "breath"; frame.effects=fx;
      frame.reduced=reduced || doc.documentElement.dataset.wordContrast==="high";
      frame.now=frame.clock=time;
      poses.length = ordered.length = 0;
      for (const o of pool) if (o.centre.id >= 0 && !bubbles.some(b => b.id === o.centre.id)) {
        if(timing && !events.done.some(e=>e.id===o.centre.id)) strikes.pool.cancel(o.centre.id,0);
        o.root.hidden = true; o.centre.id = -1;
      }
      for (const b of bubbles) {
        const o = pool.find(q => q.centre.id === b.id) ?? pool.find(q => q.centre.id < 0)!;
        const p = o.pose;
        if (o.centre.id !== b.id) {
          o.centre.id = b.id; o.dirty = true; o.shake = -Infinity;
          p.cell=-1; p.slide=0; p.displayed=false;
          p.placed=false; p.elapsed=0; p.locked=false; o.sky=b.from==="sky";
          o.typed=-1; o.wordId=world.words.live[b.word]!.wordId;
          o.word.setAttribute("aria-label",b.text);
          o.root.dataset.id = String(b.id);
        }
        // The phase can reopen before stepSouls wakes normal input. Keep partial words in place.
        const waiting = !world.words.awake[seat] && b.typed === 0;
        if (o.root.hidden !== waiting) o.root.hidden = waiting;
        if (o.dirty) {
          let advance=0;
          for(let i=0;i<o.letters.length;i++) {
            const l=o.letters[i]!, ch=b.text[i] ?? "";
            l.text.data=ch; l.node.dataset.letter=ch; l.node.hidden=!ch;
            if(!ch) continue;
            const width=measure.measureText(ch).width/em+face.spacing;
            l.node.style.width=width+"em";
            l.offset=advance+width*.5; advance+=width;
          }
          for(let i=0;i<o.letters.length;i++) o.spell.offsets[i]=o.letters[i]!.offset-=advance*.5;
          o.spell.text=b.text;
          p.emWidth=soulWidth(advance,1);
          o.word.style.fontSize=em+"px"; size(o.root,p.emWidth*em,SOUL_HEIGHT*em);
          o.dirty=false;
        }
        project(b,p); band.reserve(p); poses.push(p); ordered.push(o);
        // A new word stands still where its energy drew it, then starts to breathe.
        frame.key=String(b.id); frame.text=b.text; frame.typed=b.typed;
        frame.active=p.elapsed>=1;
        if (o.typed!==b.typed) {
          for(let i=0;i<b.text.length;i++) {
            const node=o.letters[i]!.node;
            node.classList.remove("is-next","is-done");
            const role=letterRole(i,b.typed);
            if(role) node.classList.add(role);
          }
        }
        o.living.sample(frame,bar);
        o.living.paintInk(o.word,frame,ink);
        for(let i=0;i<b.text.length;i++) {
          const l=o.letters[i]!.node, pose=o.living.letters[i]!;
          l.classList.toggle("is-error",i===b.typed && time-o.shake<120);
          o.living.paintTransform(l,i,i<=b.typed?"none":poseCss(pose)||"none");
          l.style.filter=i<=b.typed?"":lightCss(pose);
        }
        o.typed=b.typed;
        const gloss = learn || (b.typed && world.words.live[b.word]?.hint) ? options.gloss?.(o.wordId)?.vi ?? "" : "";
        if (o.meaning.data !== gloss) o.meaning.data = gloss;
        if (o.label.hidden !== !gloss) o.label.hidden = !gloss;
      }

      obstacles.length = 0;
      if (options.keepouts) obstacles.push(...options.keepouts(world));
      if (hud) obstacles.push(hud.feedback.bounds);
      soulLayout(world.seed,state.clock,bubbles,poses,camera,obstacles,bossBox(world,H),info.dt,reduced,
        following ? play.position : undefined);
      layout.slots.length=layout.extras.length=0;
      if (hud) layout.extras.push(hud.feedback.bounds);
      if (golden.bounds) layout.extras.push(golden.bounds);
      bottom.y=H*.90; bottom.w=W; bottom.h=H*.10;
      stage.begin(info.dt);
      for (let i = 0; i < ordered.length; i++) {
        const o = ordered[i]!, p = o.pose, b = bubbles[i]!;
        band.place(p,camera,lens,info.dt,reduced);
        p.shake=reduced||off?0:refuse(time-o.shake)*p.em;
        const rect=boxes[i]!;
        rect.x=p.x+p.shake-p.w/2; rect.y=p.y-p.h/2; rect.w=p.w; rect.h=p.h;
        layout.slots.push(rect);
        o.centre.x=p.centre.x; o.centre.y=p.centre.y; o.centre.z=p.centre.z;
        const opacity=soulOpacity(b.typed,locked);
        o.rim=opacity.rim;
        o.word.style.setProperty("--letter-alpha",String(opacity.letters));
        const anchor=p.centre;
        p.centre=p.draw;
        stage.orb(p,o.sky,alpha,reduced,o.rim,o.centre.id,o.spell,b.typed>0,b.typed);
        p.centre=anchor;
        // No letter before its energy: the page shows the word as the energy becomes it.
        o.root.style.opacity=String(p.fade*stage.formed(o.centre.id));
      }
      options.onWordLayout?.(layout);
      soulCentres.set(world,centres);
      const typing=poses.find(p=>p.locked)?.draw;
      for (const b of bursts) {
        if (b.root.hidden) continue;
        const age=time-b.start;
        if(age>=1600) { b.root.hidden=true; continue; }
        if (!reduced || !vessel) stage.burst(b,time,view.hero(),alpha,reduced,typing);
        // The meaning waits until the letters have gone.
        b.label.style.opacity=String(Math.max(0,Math.min(1,(timing ? 1420-age : 1240-age)/180,(age-(timing && !reduced ? timing.told : 110))/110)));
      }
      hud?.feedback.paint(stage,lens,view.hero(),time,reduced,typing);
      stage.end();
      // No film mesh callback when only the sentence remains.
      if(film || !ordered.length) placeText(lens);
      events.remember(bubbles); events.clear();
    },
    dispose() {
      hud?.dispose(); remove?.(); options.onWordLayout?.(null);
      doc.documentElement.style.removeProperty("--ic-quyet-top");
      resize?.disconnect();
      strikes.dispose(); vessel?.dispose(); stage.dispose(); strip.dispose();
      field.remove(); style.remove();
    }
  };
}
