import type { Reel } from "./npc-layout";
import { sequence, speedAt, type Actor, type Turn } from "./npc-sequence";

function compositor(canvas: HTMLCanvasElement, reel: Reel) {
  const gl = canvas.getContext("webgl",{alpha:true,antialias:false,depth:false,premultipliedAlpha:true});
  if (!gl) throw Error("WebGL");
  const program = gl.createProgram()!;
  for (const [type,src] of [
    [gl.VERTEX_SHADER, `attribute vec2 p;
      uniform vec4 crop;
      varying highp vec2 uv;
      void main() {
        gl_Position=vec4(p,0.,1.);
        uv=mix(crop.xy,crop.zw,vec2(.5+.5*p.x,.5-.5*p.y));
      }`],
    [gl.FRAGMENT_SHADER, `precision highp float;
      varying highp vec2 uv;
      uniform sampler2D film;
      void main() {
        float a=texture2D(film,uv+vec2(0.,.5)).r;
        a=a<=.02 ? 0. : a>=.98 ? 1. : a;
        gl_FragColor=vec4(min(texture2D(film,uv).rgb,vec3(a)),a);
      }`],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error("NPC shader");
  gl.useProgram(program);
  const [x,y,r,b] = reel.bounds;
  gl.uniform4f(gl.getUniformLocation(program,"crop"),x/reel.width,y/(2*reel.height),r/reel.width,b/(2*reel.height));
  const pos = gl.getAttribLocation(program,"p");
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  gl.enableVertexAttribArray(pos);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  for (const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
  return {
    draw(video: HTMLVideoElement) {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
    close() {
      gl.deleteTexture(tex);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

export function playReel(layer: HTMLElement, reel: Reel, url: string, queued: boolean, actor: Actor) {
  const doc = layer.ownerDocument, win = doc.defaultView!;
  const canvas = doc.createElement("canvas");
  const [x,y,r,b] = reel.bounds;
  canvas.width=r-x;
  canvas.height=b-y;
  const display = compositor(canvas,reel);
  layer.append(canvas);
  let closed = false, request = 0;
  function still() { delete layer.dataset.playing; }
  const schedule = sequence(actor,reel,Math.floor(Math.random()*0x100000000));
  function prepare(turn: Turn) {
    const video = doc.createElement("video");
    video.muted = video.playsInline = true;
    video.preload = "auto";
    video.src = url+turn.key+".mp4";
    video.load();
    return {turn,video};
  }
  function free(v: HTMLVideoElement) {
    v.onended = v.onerror = v.onwaiting = v.onplaying = null;
    v.pause();
    v.removeAttribute("src");
    v.load();
  }
  let current = prepare(schedule.pick(queued));
  schedule.start(current.turn);
  let next = prepare(schedule.pick());
  let holding = false, timer = 0, remaining = 0, deadline = 0;
  function cancel() {
    if (!request) return;
    if (current.video.cancelVideoFrameCallback) current.video.cancelVideoFrameCallback(request);
    else win.cancelAnimationFrame(request);
    request=0;
  }
  function advance() {
    if (closed || doc.hidden) return;
    win.clearTimeout(timer);
    const skipped = next.turn.kind==="vui" ? remaining : 0;
    holding=false;
    free(current.video);
    current=next;
    schedule.start(current.turn,skipped/1000);
    next=prepare(schedule.pick());
    if (current.video.readyState<2) still();
    start();
  }
  function resumeHold() {
    if (doc.hidden) return;
    if (remaining<=0 || next.turn.kind==="vui") return advance();
    deadline=win.performance.now()+remaining;
    timer=win.setTimeout(advance,remaining);
  }
  function start() {
    const {video,turn} = current;
    const {key} = turn;
    if (closed || doc.hidden || !layer.isConnected) return;
    video.playbackRate = speedAt(turn,video.currentTime);
    let previous = -1;
    function paint() {
      request=0;
      if (closed || current.video!==video || doc.hidden) return;
      if (video.readyState>=2 && previous!==video.currentTime) {
        if (video.videoWidth!==reel.width || video.videoHeight!==reel.height*2) return close();
        try { display.draw(video); } catch { return close(); }
        previous=video.currentTime;
        const speed = speedAt(turn,previous);
        if (Math.abs(video.playbackRate-speed)>.0001) video.playbackRate=speed;
        if (layer.dataset.playing!==key) layer.dataset.playing=key;
      }
      request=video.requestVideoFrameCallback?.(paint) ?? win.requestAnimationFrame(paint);
    }
    video.onwaiting=still;
    video.onerror=close;
    video.onended=() => {
      cancel();
      // Stay on the shared decoded endpoint. Never replay the ended video
      // on visibilitychange, and let a reaction take this join immediately.
      video.onended=null;
      if (turn.hold && video.readyState>=2) {
        try { display.draw(video); } catch { return close(); }
      }
      holding=true;
      remaining=turn.hold*1000;
      resumeHold();
    };
    if (video.error) return close();
    paint();
    if (closed) return;
    void video.play().catch(() => {
      if (current.video===video && !doc.hidden) close();
    });
  }
  function visibility() {
    cancel();
    if (holding) {
      if (!doc.hidden) return resumeHold();
      win.clearTimeout(timer);
      remaining=Math.max(0,deadline-win.performance.now());
    } else if (doc.hidden) current.video.pause();
    else start();
  }
  function close() {
    if (closed) return;
    closed=true;
    win.clearTimeout(timer);
    cancel();
    doc.removeEventListener("visibilitychange",visibility);
    canvas.removeEventListener("webglcontextlost",close);
    free(current.video);
    free(next.video);
    display.close();
    canvas.remove();
    still();
  }
  doc.addEventListener("visibilitychange",visibility);
  canvas.addEventListener("webglcontextlost",close);
  start();
  return { close, react() {
    if (closed || next.turn.kind==="vui" || current.turn.kind==="vui" || !reel.clips.includes("vui")) return;
    free(next.video);
    next=prepare(schedule.pick(true));
    if (holding && !doc.hidden) {
      remaining=Math.max(0,deadline-win.performance.now());
      advance();
    }
  } };
}
