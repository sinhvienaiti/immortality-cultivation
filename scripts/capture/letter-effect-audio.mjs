// xa59: native CDP keys; actual file-backed Web Audio graph, rendered offline.
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCapture, clockSource, closeProcess, key, run, sleep } from "./lib/capture-core.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../..");
const review = resolve(repo, "../typing-game-review");
const work = join(review, "captures/tu-tien/letter-effect-audio");
const out = join(review, "owner-review/2026-12-02/tu-tien/letter-effect-audio");
const effects = ["fly-up", "fade", "ember-burn", "star-burst", "butterflies", "petals"];
const names = ["Fly Up", "Fade", "Ember Burn", "Star Burst", "Butterflies", "Petals"];
const errors = [], networkErrors = [], segments = [];
const capture = createCapture({ root, reviewRoot: review, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", autoplay: true, exceptions: errors, networkErrors });
const send = (...args) => capture.send(...args), evaluate = (...args) => capture.evaluate(...args);
let vite, frameDir, frame = 0;

// Six channels: real master L/R, key stem L/R, letter stem L/R. The stem taps
// carry the same .94 master trim, with no normalization or gain boost in export.
const audioSource = `(() => {
  const Native = OfflineAudioContext; window.__takes=[];window.__departures=[];window.__audio=[];window.__playing=null;
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(target,...args){
    const result=connect.call(this,target,...args), p=window.__playing;
    if(p && this instanceof GainNode && target===p.audio.buses.get('typing') && p.card.bus==='typing' && p.cue?.tag!=='letter') connect.call(this,this.context.__keyTap);
    return result;
  };
  window.AudioContext=function(){
    const ctx=new Native(6,180*48000,48000), destination=ctx.destination;
    const merger=ctx.createChannelMerger(6);connect.call(merger,destination);
    const tap=(base,trim=1)=>{const g=ctx.createGain(),s=ctx.createChannelSplitter(2);g.channelCount=2;g.gain.value=trim;connect.call(g,s);connect.call(s,merger,0,base);connect.call(s,merger,1,base+1);return g;};
    const main=tap(0);ctx.__keyTap=tap(2,.94);ctx.__letterTap=tap(4,.94);
    Object.defineProperty(ctx,'destination',{value:main});
    Object.defineProperty(ctx,'state',{get:()=> 'running'});
    Object.defineProperty(ctx,'currentTime',{get:()=>performance.now()/1000});
    ctx.resume=()=>Promise.resolve();ctx.close=()=>Promise.resolve();
    for(const name of ['createGain','createWaveShaper','createDelay','createBiquadFilter','createConvolver','createBufferSource']){
      const make=ctx[name].bind(ctx);ctx[name]=(...args)=>{const n=make(...args);n.disconnect=()=>{};
        if(name==='createBufferSource'){const stop=n.stop.bind(n);n.stop=when=>stop(when??performance.now()/1000);}return n;};
    }
    window.__audio.push(ctx);return ctx;
  };
})();`;
async function tick(count = 1, filming = false) {
  for (let n = 0; n < count; n++) {
    await evaluate("(()=>{const h=window.__ic?.local();if(h)h.hp=h.hpMax;const w=window.__ic?.world();if(w?.formation)w.formation.heart=w.formation.heartMax;})()");
    await capture.step(19000);
    if (filming && n % 2 === 1) await capture.shot(join(frameDir, String(frame++).padStart(6, "0") + ".jpg"), { quality: 79 });
  }
}
async function until(expression, max = 900) {
  for (let i = 0; i < max; i++) { if (await evaluate(expression)) return; await tick(); await sleep(20); }
  throw Error("Timeout " + expression + ": " + JSON.stringify(await evaluate("window.__ic?.state()")));
}
async function choose(effect) {
  await key(send, "F1"); await until("__ic.state().menu", 30);
  await evaluate(`document.querySelector('[data-choice="${effect}"]').click()`);
  await tick(90); // Let the Settings preview finish outside the demonstration.
  await key(send, "Escape"); await until("!__ic.state().paused && !__ic.state().countdown");
  await tick(20);
}
try {
  for (const folder of [work,out]) await mkdir(folder,{recursive:true});
  const about="purpose: Clip nghe và số đo sáu hiệu ứng chữ xa59\nmade-by: Codex, làn A\ndoc: docs/codex-queue/xa59-report.md\ndelete-when: Chủ dự án đã nghe và lưu số đo cần thiết\n";
  // Preserve the owner's recipe table when re-running a capture.
  try { await readFile(join(out,"ABOUT.md")); } catch { await writeFile(join(out,"ABOUT.md"),about); }
  let log="";vite=spawn(process.execPath,[join(root,"node_modules/vite/bin/vite.js"),"--host","127.0.0.1","--port","3027","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
  vite.stdout.on("data",b=>log+=b);vite.stderr.on("data",b=>log+=b);
  for(let n=0;n<100&&!log.includes("http://127.0.0.1:3027");n++){if(vite.exitCode!==null)throw Error(log);await sleep(100);}
  if(!log.includes("http://127.0.0.1:3027"))throw Error(log);
  await capture.start();
  await send("Page.addScriptToEvaluateOnNewDocument",{source:clockSource+audioSource});
  await send("Page.navigate",{url:"http://127.0.0.1:3027/?mode=survival&debug=1&seed=55"});
  for(let n=0;n<300&&!await evaluate("!!window.__ic");n++)await sleep(100);
  await evaluate(`(async()=>{
    const {RecordedCardAudio}=await import('/src/audio/hooks.ts'), play=RecordedCardAudio.prototype.play;
    RecordedCardAudio.prototype.play=function(card,cue={}){
      this.onTake=t=>__takes.push({...t,id:card.id,tag:cue.tag,offset:cue.offset,page:performance.now()/1000});
      window.__playing={audio:this,card,cue};let result;try{result=play.call(this,card,cue);}finally{window.__playing=null;}
      if(this.letterBus&&!this.__tapped){this.letterBus.connect(this.context.__letterTap);this.__tapped=true;}return result;
    };
  })()`);
  // WordDeparture is frozen; track accepted visual births by identity in a WeakSet.
  await evaluate(`(async()=>{const{LETTER_EFFECT_MODULES}=await import('/src/ui/word-fx-effect.ts');const seen=new WeakSet();
    for(const [id,fx]of Object.entries(LETTER_EFFECT_MODULES)){const glyph=fx.glyph;fx.glyph=(clock,...args)=>{if(!seen.has(clock)){seen.add(clock);__departures.push({id,at:clock.startedAt/1000});}return glyph(clock,...args);};}
  })()`);
  await until("(document.querySelector('.ic-pace__row[data-wpm=\"35\"]')?.click(),__ic.state().ready)");
  await key(send,"Shift");await until("!__ic.state().paused");await key(send,"Enter");
  await until("__ic.state().phase==='wave'&&!__ic.state().paused&&!__ic.state().countdown");
  await evaluate(`(async()=>{const{spawnBeast}=await import('/src/sim/spawn.ts');const w=__ic.world(),p=__ic.local();w.waves.groupsTotal=999;
    for(let i=0;i<6;i++){const b=spawnBeast(w,'phong-lang','A',{wave:-1,x:p.x+(i%3-1)*30000,z:p.z-180000-i*1000,elite:null,cluster:-1});if(b)b.hp=b.hpMax=100000;}
  })()`);
  await sleep(5000);await tick(20);await evaluate("document.fonts.ready");
  frameDir=await capture.createFrames(work,".frames-xa59-");
  const label=await evaluate(`(()=>{const n=document.createElement('div');n.id='xa59-label';n.style.cssText='position:fixed;right:28px;top:24px;padding:10px 18px;background:#101624e8;color:#f5e7c8;font:24px Arial;z-index:99999;pointer-events:none';document.body.append(n);return true;})()`);
  for(const [index,effect]of effects.entries()){
    await choose(effect);await evaluate(`document.getElementById('xa59-label').textContent=${JSON.stringify(names[index])}`);
    const start=await evaluate("performance.now()/1000"), before=await evaluate("({takes:__takes.length,keys:__ic.world().stats.keys})"), firstFrame=frame;
    for(let f=0;f<200;f++){
      if(Math.floor(f*8/60)>Math.floor((f-1)*8/60)){
        const letter=await evaluate("(()=>{const s=__ic.words().slots[0];return s.text[s.typed]??s.text[0];})()");
        await key(send,letter);
      }
      await tick(1);if(f%2===1)await capture.shot(join(frameDir,String(frame++).padStart(6,"0")+".jpg"),{quality:79});
    }
    const end=await evaluate("performance.now()/1000"),after=await evaluate("({takes:__takes.length,keys:__ic.world().stats.keys})");
    segments.push({effect,name:names[index],start,end,firstFrame,frames:frame-firstFrame,keys:after.keys-before.keys});
    console.log(effect,segments.at(-1));
  }
  await capture.shot(join(out,"petals-1080.jpg"));
  // Test live mute in the same browser, after all recorded segments.
  await key(send,"F1");await until("__ic.state().menu");
  await evaluate("[...document.querySelectorAll('.ic-menu__item')].find(n=>n.textContent.startsWith('Key sounds')).click()");
  await key(send,"Escape");await until("!__ic.state().paused&&!__ic.state().countdown");await tick(30);
  const mutedStart=await evaluate("__takes.length");
  for(let n=0;n<8;n++){const c=await evaluate("(()=>{const s=__ic.words().slots[0];return s.text[s.typed]??s.text[0]})()");await key(send,c);await tick(8);}
  const mutedTakes=await evaluate(`__takes.slice(${mutedStart}).filter(t=>t.bus==='typing')`);
  if(mutedTakes.length)throw Error("Typing audible with Key sounds Off");
  const trace=await evaluate("({takes:__takes,departures:__departures,state:__ic.state()})");
  await writeFile(join(out,"trace.json"),JSON.stringify({segments,mutedTakes,errors,networkErrors,...trace},null,2));
  await evaluate(`(async()=>{if(__audio.length!==1)throw Error('Expected one audio context');window.__rendered=await __audio[0].startRendering();})()`,120000);
  const files=[];
  for(const [index,segment]of segments.entries()){
    const base=join(work,segment.effect), duration=segment.frames/30;
    for(const [stem,channels]of [["mix",[0,1]],["keys",[2,3]],["effect",[4,5]]]){
      const size=await evaluate(`(()=>{const b=__rendered,start=Math.round(${segment.start}*48000),n=${segment.frames}*1600,a=new Float32Array(n*2),l=b.getChannelData(${channels[0]}),r=b.getChannelData(${channels[1]});for(let i=0;i<n;i++){a[i*2]=l[start+i]??0;a[i*2+1]=r[start+i]??0;}window.__pcm=new Uint8Array(a.buffer);return __pcm.length;})()`);
      const chunks=[];for(let n=0;n<size;n+=512000)chunks.push(Buffer.from(await evaluate(`(()=>{const b=__pcm.subarray(${n},${Math.min(n+512000,size)});let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);})()`),"base64"));
      await writeFile(base+"-"+stem+".f32",Buffer.concat(chunks));
      await run("ffmpeg",["-y","-v","error","-f","f32le","-ar","48000","-ac","2","-i",base+"-"+stem+".f32","-c:a","pcm_s24le",base+"-"+stem+".wav"]);
      await rm(base+"-"+stem+".f32");
    }
    const movie=base+".mp4";files.push(movie);
    await run("ffmpeg",["-y","-v","error","-framerate","30","-start_number",String(segment.firstFrame),"-i",join(frameDir,"%06d.jpg"),"-i",base+"-mix.wav","-t",String(duration),"-c:v","libx264","-preset","fast","-crf","25","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-movflags","+faststart","-threads","4",movie]);
  }
  const concat=join(work,"concat.txt");await writeFile(concat,files.map(file=>"file '"+file+"'").join("\n")+"\n");
  await run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",concat,"-c","copy","-movflags","+faststart",join(out,"letter-effect-audio-20s.mp4")]);
  const typingFiles=[];
  for(const effect of effects){
    const file=join(work,effect+"-typing.wav");typingFiles.push(file);
    await run("ffmpeg",["-y","-v","error","-i",join(work,effect+"-keys.wav"),"-i",join(work,effect+"-effect.wav"),"-filter_complex","[0:a][1:a]amix=inputs=2:normalize=0","-c:a","pcm_s24le",file]);
  }
  const typingConcat=join(work,"typing-concat.txt");await writeFile(typingConcat,typingFiles.map(file=>"file '"+file+"'").join("\n")+"\n");
  await run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",typingConcat,"-c","copy",join(work,"typing-20s.wav")]);
  const main=join(out,"letter-effect-audio-20s.mp4"),full=join(out,"letter-effect-audio-game-mix-20s.mp4");
  await run("ffmpeg",["-y","-v","error","-i",main,"-c","copy",full]);
  await run("ffmpeg",["-y","-v","error","-i",full,"-i",join(work,"typing-20s.wav"),"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","192k","-t","20","-movflags","+faststart",main]);
  if(errors.length||networkErrors.length)throw Error("Browser errors: "+JSON.stringify({errors,networkErrors}));
} finally { await writeFile(join(work,"browser-errors.json"),JSON.stringify({errors,networkErrors},null,2));await capture.cleanup();await closeProcess(vite); }
