import { behind, over, rows, LakeWind, type Tail } from "./wind";
import { Body, bone, bodyMesh } from "../portrait/body";
import { hero } from "./hero";
import { LakeCamera } from "./camera";
import { plateVertex, plateFragment } from "./plates";
import { silkVertex, silkFragment, grainVertex, grainFragment } from "./flow";

type GL = WebGL2RenderingContext;
const files = ["sky","mountain","shore","reeds","hero","silk","gold","mote","star","relief","petal","blink","tails"] as const;
type Art = typeof files[number];

async function upload(gl: GL, url: string, file: Art) {
  const response = await fetch(url + (file==="hero"?"hero-pose":file) + ".webp");
  if (!response.ok) throw Error(file);
  const bitmap = await createImageBitmap(await response.blob(), {premultiplyAlpha:file==="hero" || file==="tails" ? "premultiply":"none"});
  try {
    const texture = gl.createTexture();
    if (!texture) throw Error(file);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,file==="silk" ? gl.REPEAT : gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
    return texture;
  } finally { bitmap.close(); }
}

async function shader(gl: GL, vertex: string, fragment: string) {
  const program = gl.createProgram()!;
  function attach(kind: number, text: string) {
    const source = gl.createShader(kind)!;
    gl.shaderSource(source,"#version 300 es\nprecision highp float;\nprecision highp int;\n"+text);
    gl.compileShader(source);
    gl.attachShader(program,source);
    gl.deleteShader(source);
  }
  attach(gl.VERTEX_SHADER,vertex);
  attach(gl.FRAGMENT_SHADER,fragment);
  const asyncCompile = gl.getExtension("KHR_parallel_shader_compile");
  gl.linkProgram(program);
  while (asyncCompile && !gl.getProgramParameter(program,asyncCompile.COMPLETION_STATUS_KHR)) {
    await new Promise(resolve => setTimeout(resolve,4));
  }
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? "lake");
  const loc = (name: string) => gl.getUniformLocation(program,name);
  const t=loc("t"), age=loc("age"), hit=loc("hit"), eye=loc("eye"), focus=loc("focus"), leaving=loc("leaving");
  const lag=loc("lag");
  return {
    edges:loc("edges[0]"), guides:loc("guides"), bounds:loc("bounds"), crop:loc("crop"), tile:loc("tile"), axis:loc("axis"), joints:loc("joints[0]"),
    relief:loc("relief"), pose:loc("pose[0]"), mount:loc("mount"), inhale:loc("inhale"),
    sternumX:loc("sternumX"), face:loc("face"), blink:loc("blink"), layer:loc("layer"), box:loc("box"), family:loc("family"), band:loc("band"), reflection:loc("reflection"), seed:loc("seed"),
    use() {
      gl.useProgram(program);
      gl.uniform1f(t,time+offset);
      gl.uniform1f(age,time);
      gl.uniform1f(hit,pulse);
      gl.uniform1f(focus,inspect);
      gl.uniform1f(lag,camera.speed);
      gl.uniform2f(eye,x,y);
      gl.uniform1f(leaving,fade);
    },
  };
}

const camera=new LakeCamera();
const offset = Math.random()*71;
let time=0, last=0, hitAt=-1, pulse=0, fade=0, inspect=0;
let x=0, y=0, targetX=0, targetY=0;
let hidden=false, reading=false, leaving=false, firstFrame=true;
let draw: (()=>void) | undefined, raf=0;
function frame(now: number) {
  raf=0;
  if (!draw || hidden) return;
  const dt = last ? Math.min(.06,(now-last)*.001) : 0;
  last=now;
  time+=dt;
  if (leaving) fade=Math.min(1,fade+4*dt);
  const ease=1-Math.exp(-dt*6);
  x+=(targetX-x)*ease;
  y+=(targetY-y)*ease;
  inspect=camera.advance(time,reading);
  pulse=Math.sin(Math.PI*Math.min(1,(time-hitAt)/.58));
  draw();
  if (firstFrame) { firstFrame=false; postMessage("ready"); }
  raf=requestAnimationFrame(frame);
}

async function open(surface: OffscreenCanvas, folder: string) {
  const context=surface.getContext("webgl2",{alpha:false, depth:false, stencil:false, antialias:false});
  if (!context) throw Error("WebGL2");
  const gl=context;
  surface.addEventListener("webglcontextlost",()=>postMessage("lost"));
  const textures = {} as Record<Art,WebGLTexture>;
  // Keep at most two decoded planes alive during upload. The worker owns
  // this context and its entire texture set for one visit to the sheet.
  const waiting=files.values();
  async function load() {
    for (const file of waiting) textures[file]=await upload(gl,folder,file);
  }
  const [plate,silk,grain]=await Promise.all([
    shader(gl,plateVertex,plateFragment), shader(gl,silkVertex,silkFragment),
    shader(gl,grainVertex,grainFragment), load(), load(),
  ]);
  plate.use();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,textures.relief);
  gl.uniform1i(plate.relief,1);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D,textures.blink);
  gl.uniform1i(plate.blink,3);
  gl.activeTexture(gl.TEXTURE0);
  grain.use();
  gl.uniform1ui(grain.seed,Math.random()*4294967296);
  const bind = (file: Art) => gl.bindTexture(gl.TEXTURE_2D,textures[file]);
  function paint(file: Art, id: number, x: number, y: number, w: number, h: number) {
    bind(file);
    gl.uniform1i(plate.layer,id);
    gl.uniform4f(plate.box,x,y,w,h);
    if(id===5){
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
      gl.bindVertexArray(null);
    } else gl.drawArrays(gl.TRIANGLES,0,id===2 || id===3 ? 96*24*6 : 6);
  }
  const mesh=bodyMesh(gl,hero,470,1042,80,160);
  const body=new Body(hero,offset);
  const wind=new LakeWind();
  plate.use();
  gl.uniform1f(plate.sternumX,hero.sternum[0]);
  function cloth(parts:Tail[]) {
    bind("tails");
    gl.uniform1i(plate.layer,9);
    gl.uniform4f(plate.box,452,116,400,887);
    for (const part of parts) {
      gl.uniform4fv(plate.bounds,part.bounds);
      gl.uniform4fv(plate.crop,part.crop);
      gl.uniform2fv(plate.tile,part.atlas);
      gl.uniform4fv(plate.axis,part.spine);
      const id=bone[hero.mounts[part.name]!];
      gl.uniform1i(plate.mount,id);
      gl.uniform4fv(plate.joints,wind.bend(part,time,1,body.rotation(id)));
      gl.uniform1i(plate.guides,part.guides??1);
      if(part.guides) gl.uniform4fv(plate.edges,wind.edges);
      gl.drawArrays(gl.TRIANGLES,0,8*rows*6);
    }
  }
  function particles(file: Art, kind: number, count: number) {
    bind(file);
    gl.uniform1f(grain.family,kind);
    gl.drawArrays(gl.POINTS,0,count);
  }
  // One blend state for all layers. Let Metal initialise the three pipelines
  // on separate frames during the fade, before the silk becomes visible.
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  draw=()=>{
    plate.use();
    paint("sky",0,0,0,1920,1080);
    paint("mountain",1,0,348,1920,233);
    if (time >= .2) {
      silk.use();
      bind("silk");
      for (let k=0;k<5;k++) {
        gl.uniform1f(silk.band,k);
        gl.uniform1f(silk.reflection,0);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,482);
        if (k<2) {
          gl.uniform1f(silk.reflection,1);
          gl.drawArrays(gl.TRIANGLE_STRIP,0,482);
        }
      }
    }
    if (time >= .08) {
      grain.use();
      particles("gold",0,3280);
      particles("star",1,296);
      particles("star",2,118);
    }
    plate.use();
    paint("shore",2,30,519,1240,587);
    paint("mote",6,151,697,250,244);
    paint("mote",6,895,697,250,244);
    paint("hero",8,452,938,400,58);
    paint("hero",7,452,972,400,44);
    paint("mote",4,426,950,425,67);
    paint("mote",4,507,979,139,21);
    paint("mote",4,633,966,139,21);
    body.advance(time);
    gl.uniform4fv(plate.pose,body.pose);
    gl.uniform3f(plate.face,body.blink,body.sunlight,body.smile);
    gl.uniform1f(plate.inhale,body.inhale);
    wind.advance(time,offset);
    cloth(behind);
    paint("hero",5,452,116,400,887);
    cloth(over);
    paint("reeds",3,0,763,1920,317);
    if (time >= .08) {
      grain.use();
      particles("mote",3,50);
      particles("gold",4,65);
      particles("petal",5,6);
    }
  };
  if (!hidden) raf=requestAnimationFrame(frame);
}

self.onmessage = ({data}) => {
  if (data.surface) {
    hidden=data.hidden;
    void open(data.surface,data.folder).catch(error=>{ console.warn(error); postMessage("fallback"); });
  } else if (data.hidden !== undefined) {
    hidden=data.hidden;
    if (raf) cancelAnimationFrame(raf);
    raf=0;
    last=0;
    if (!hidden && draw) raf=requestAnimationFrame(frame);
  } else if (data.reading !== undefined) {
    reading=data.reading;
    if (reading) hitAt=time;
  } else if (data.leaving) leaving=true;
  else {
    const radius=10*data.scale/Math.max(1,Math.hypot(data.x,data.y));
    targetX=data.x*radius;
    targetY=data.y*radius;
  }
};
