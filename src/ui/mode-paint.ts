import { route, type destinations } from "./mode-map";
import { sceneRoot } from "./theme/paintings";

type Choice = keyof typeof destinations;
const folder = sceneRoot + "mode-cards/v3/";
// Runtime URLs are stable across revisions of the source paintings.
const faces: Record<Choice, string> = {
  survival: "classic", "king-hunt": "king", "daily-trial": "daily", "word-garden": "garden",
  "twin-tide": "tide", "hidden-paths": "paths", heart: "defense",
};
export const artUrl = (id: Choice) => folder + faces[id] + ".webp";
const scenery = (id: Choice) => folder + faces[id] + "-nen.webp";

// Ellipses in the original paintings (top-left origin). The weight and its
// slope both reach zero at the boundary. Keep stems, poles and joints outside.
type Pin = [x: number, y: number, rx: number, ry: number, dx: number, dy: number, speed: number, phase: number];
const facePins: Record<Choice, Pin[]> = {
  survival: [[.19, .42, .145, .15, 4, 1, 2.1, 0], [.32, .55, .16, .075, -3, 2, 2.1, -1.6], [.83, .42, .17, .09, 1, 5, 1.6, 1]],
  "king-hunt": [[.25, .05, .15, .056, 2, 2, 2, 0], [.08, .146, .07, .06, 2, 1, 1.7, 1]],
  "daily-trial": [[.655, .252, .061, .049, 4, 0, .85, 0], [.842, .663, .111, .051, 4, 1, .85, 0], [.47, .93, .16, .065, 2, 3, 1.45, 1]],
  "word-garden": [[.19, .17, .16, .085, -1, 6, 2, 0], [.86, .19, .15, .09, 1, 6, 1.8, 2], [.77, .36, .13, .075, 2, 5, 1.9, 1]],
  "twin-tide": [[.409, .271, .055, .047, 1, -2, 2.6, 0], [.696, .36, .03, .033, 1, -1, 3.2, 2]],
  "hidden-paths": [[.858, .887, .132, .105, 3, -2, 1.8, 0]],
  heart: [[.843, .237, .061, .036, 1, 3, 2.6, 0], [.162, .069, .16, .065, 2, 2, 1.7, 1]],
};
const scenePins: Record<Choice, Pin[]> = {
  survival: [[.103, .17, .10, .21, 5, 2, 1.4, 0], [.91, .2, .087, .23, -5, 1, 1.5, 2], [.57, .19, .116, .062, 1, 4, 2, 0]],
  "king-hunt": [[.65, .084, .069, .06, 3, 2, 1.5, 0], [.975, .14, .042, .125, 2, 1, 1.6, 2]],
  "daily-trial": [[.24, .151, .045, .137, 5, 1, 2.2, 0], [.331, .19, .043, .14, 5, 0, 2, 1], [.73, .203, .042, .10, -4, 1, 2, 2]],
  "word-garden": [[.075, .325, .05, .115, 4, 1, 1.65, 0], [.177, .215, .045, .11, -5, 1, 1.84, 2], [.933, .18, .07, .11, 4, 1, 1.57, 1]],
  "twin-tide": [[.061, .486, .083, .089, 3, -2, 1.8, 0], [.958, .44, .065, .09, -3, 2, 1.8, 2]],
  "hidden-paths": [[.12, .244, .066, .09, 3, 1, 1.55, 0], [.676, .09, .069, .08, -2, 2, 1.74, 2]],
  heart: [[.186, .272, .054, .089, 2, 5, 2.5, 0], [.14, .235, .045, .072, 1, 3, 2.5, -1.6], [.73, .193, .038, .049, 1, 2, 1.7, 1]],
};

// A single strip per grid row, joined by degenerate triangles. Only UVs
// move. Outside the painted details the grid is rigid at its depth.
const columns = 64, rows = 56;
const strip = (columns + 1) * 2 + 2;
const vertex = `#version 300 es
uniform vec4 zone[3], wave[3];
uniform vec2 pointer, insetUV;
uniform float time, slide, strength;
out vec2 uv;
void main(){
  int row=gl_VertexID/${strip}, k=gl_VertexID%${strip};
  int i=clamp(k-1,0,${strip - 3});
  vec2 p=vec2(i/2,row+i%2)/vec2(${columns}.,${rows}.);
  gl_Position=vec4(p*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  float depth=smoothstep(.18,.88,max(p.y,abs(2.*p.x-1.)));
  uv=mix(insetUV,1.-insetUV,p)-pointer*mix(.24,1.,depth)-vec2(slide,0.);
  for(int j=0;j<3;j++){
    vec2 r=(uv-zone[j].xy)*zone[j].zw;
    float w=max(0.,1.-dot(r,r));
    uv-=strength*w*w*wave[j].xy*sin(time*wave[j].z+wave[j].w-r.y*.85);
  }
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D painting;
uniform float alpha, flip;
in vec2 uv;
out vec4 color;
void main(){color=vec4(texture(painting,vec2(uv.x,mix(uv.y,1.-uv.y,flip))).rgb,alpha);}`;

// Pins are authored against width x height; density only adds real pixels.
function surface(doc: Document, width: number, height: number, density = 1) {
  const canvas = doc.createElement("canvas");
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: false, depth: false, antialias: false });
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const loc = (name: string) => gl.getUniformLocation(program, name);
  const t = loc("time"), pos = loc("pointer"), margin = loc("insetUV"), pan = loc("slide");
  const area = loc("zone[0]"), motion = loc("wave[0]"), amount = loc("strength");
  const opacity = loc("alpha"), upside = loc("flip");
  const target = gl.TEXTURE_2D;
  const bind = (texture: WebGLTexture) => {
    gl.bindTexture(target, texture);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  const upload = (image: ImageBitmap, texture = gl.createTexture()!) => {
    bind(texture);
    gl.texImage2D(target, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    return texture;
  };
  const rigs = new Map<Pin[], { zones: Float32Array; waves: Float32Array }>();
  let shot: WebGLTexture | undefined;
  return {
    canvas, upload, lost: () => gl.isContextLost(),
    // Keeps the frame just drawn, so a new choice can fade in over exactly
    // what the player sees, even in the middle of another fade.
    snap() {
      shot ??= gl.createTexture()!;
      bind(shot);
      gl.copyTexImage2D(target, 0, gl.RGB, 0, 0, canvas.width, canvas.height, 0);
    },
    drawSnap(pins: Pin[]) { this.draw(shot!, pins, 0, 0, 0, 0, 0, 0, 1, 1); },
    draw(texture: WebGLTexture, pins: Pin[], time: number, strength: number, x = 0, y = 0, pad = 0, shift = 0, alpha = 1, flip = 0) {
      let rig = rigs.get(pins);
      if (!rig) {
        rig = { zones: new Float32Array(12), waves: new Float32Array(12) };
        pins.forEach(([cx, cy, rx, ry, dx, dy, hz, phase], i) => {
          rig!.zones.set([cx, cy, 1 / rx, 1 / ry], i * 4);
          rig!.waves.set([dx / width, dy / height, hz, phase], i * 4);
        });
        rigs.set(pins, rig);
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform4fv(area, rig.zones);
      gl.uniform4fv(motion, rig.waves);
      gl.uniform1f(t, time);
      gl.uniform1f(amount, strength);
      gl.uniform2f(pos, x, y);
      gl.uniform2f(margin, pad, pad);
      gl.uniform1f(pan, shift);
      gl.uniform1f(opacity, alpha);
      gl.uniform1f(upside, flip);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, strip * rows);
    },
    drop(texture?: WebGLTexture) { if (texture) gl.deleteTexture(texture); },
    dispose() {
      canvas.remove();
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

export function modePaint(root: HTMLElement, controls: HTMLElement, calm: () => boolean) {
  const doc = root.ownerDocument, win = doc.defaultView!;
  const layer = doc.createElement("div");
  layer.className = "mode-scene";
  layer.setAttribute("aria-hidden", "true");
  root.prepend(layer);
  const dpr = win.devicePixelRatio || 1;
  const scene = win.WebGL2RenderingContext && surface(doc, 1280, 720, Math.min(1.5, Math.max(1, win.innerWidth * dpr / 1280)));
  const card = scene && surface(doc, 480, 720, Math.min(2, Math.max(1, win.innerHeight * .69 * dpr / 720)));
  // Slides last 320 ms. Decoding is off-thread; uploads wait until they end.
  const settle = 360, fade = 240;
  type Entry = {
    abort: AbortController; failed?: boolean;
    bitmap?: ImageBitmap; texture?: WebGLTexture;
    faceBitmap?: ImageBitmap; face?: WebGLTexture;
  };
  const cache = new Map<Choice, Entry>();
  const url = (id: Choice) => 'url("' + scenery(id) + '")';
  let selected: Choice, resting: Choice | undefined;
  let direction = 0, start = 0, frame = 0;
  let shown = 0, snapped = false, cardStart = 0;
  let image: HTMLImageElement;
  let mx = 0, my = 0, x = 0, y = 0, disposed = false, leaving = false;

  function discard(item: Entry) {
    item.abort.abort();
    item.bitmap?.close();
    item.faceBitmap?.close();
    scene?.drop(item.texture);
    card?.drop(item.face);
  }

  function retain(id: Choice) {
    if (!scene) return;
    // Each step can go to either neighbour or switch tabs. Keep all three
    // destinations warm, including the return trip from Pass Defense.
    if (id === "heart" && cache.has(id)) return;
    const index = id === "heart" ? 0 : route.indexOf(id);
    const keep: Choice[] = [id, "heart", ...[0, -1, 1].map(i => route[(index + i + route.length) % route.length]!)];
    for (const [key, item] of cache) {
      if (keep.includes(key)) continue;
      discard(item);
      cache.delete(key);
    }
    for (const key of keep) {
      if (cache.has(key)) continue;
      const abort = new AbortController();
      const entry: Entry = { abort };
      cache.set(key, entry);
      void fetch(scenery(key), { signal: abort.signal }).then(async res => {
        if (!res.ok) throw Error("Mode scenery: " + key);
        const bitmap = await createImageBitmap(await res.blob());
        if (abort.signal.aborted) bitmap.close();
        else entry.bitmap = bitmap;
      }).catch(() => { entry.failed = true; });
      if (!card) continue;
      // Without its mesh a card simply stays the still below it.
      void fetch(artUrl(key), { signal: abort.signal }).then(async res => {
        if (!res.ok) return;
        const bitmap = await createImageBitmap(await res.blob());
        if (abort.signal.aborted) bitmap.close();
        else entry.faceBitmap = bitmap;
      }).catch(() => {});
    }
  }

  function point(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    const dx = 2 * e.clientX / win.innerWidth - 1, dy = 2 * e.clientY / win.innerHeight - 1;
    const amount = 8 / Math.max(1, Math.hypot(dx, dy));
    mx = dx * amount; my = dy * amount;
  }
  function reset() { mx = my = 0; }
  root.addEventListener("pointermove", point);
  root.addEventListener("pointerleave", reset);

  function tick(now: number) {
    if (!scene || disposed) return;
    frame = win.requestAnimationFrame(tick);
    const quiet = calm();
    if (!leaving && (root.inert || controls.inert)) return;
    const time = now / 1000;
    const settled = now - start > settle;
    load(settled);
    const face = cache.get(selected)?.face;
    if (quiet && card?.canvas.isConnected) card.canvas.remove();
    else if (!quiet && card && !card.lost() && face && !leaving && (settled || card.canvas.isConnected)) {
      if (!card.canvas.isConnected) cardStart = now;
      card.draw(face, facePins[selected], time, Math.min(1, (now - cardStart) / 600));
      if (!card.canvas.isConnected) image.after(card.canvas);
    }
    if (!quiet || resting !== selected) drawScene(now, quiet);
  }

  // One upload a frame: the chosen scene at once, its neighbours when still.
  function load(settled: boolean) {
    if (!scene || scene.lost()) return;
    const wanted = cache.get(selected);
    const order = settled ? [wanted, ...cache.values()] : [wanted];
    for (const entry of order) {
      if (entry?.bitmap) {
        entry.texture = scene.upload(entry.bitmap);
        entry.bitmap.close();
        entry.bitmap = undefined;
        return;
      }
      if (settled && card && !card.lost() && entry?.faceBitmap) {
        entry.face = card.upload(entry.faceBitmap);
        entry.faceBitmap.close();
        entry.faceBitmap = undefined;
        return;
      }
    }
  }

  function drawScene(now: number, quiet: boolean) {
    if (!scene || scene.lost()) return;
    const next = cache.get(selected);
    if (!next?.texture) {
      if (next?.failed || !snapped) {
        scene.canvas.remove();
        if (next?.failed) still();
      } else scene.drawSnap(scenePins[selected]);
      return;
    }
    shown ||= now;
    const width = Math.max(win.innerWidth, win.innerHeight * 16 / 9);
    const pad = Math.min(.06, 34 / (width + 68));
    const scale = (1 - 2 * pad) / width;
    x = quiet ? 0 : x + (mx - x) * .09;
    y = quiet ? 0 : y + (my - y) * .09;
    const ease = (span: number) => {
      const p = Math.min(1, Math.max(0, now - shown) / span);
      return p * p * (3 - 2 * p);
    };
    const shift = quiet ? 0 : direction * 24 * scale * (1 - ease(450));
    const alpha = snapped ? ease(quiet ? 120 : fade) : 1;
    if (alpha < 1) scene.drawSnap(scenePins[selected]);
    else snapped = false;
    scene.draw(next.texture, scenePins[selected], quiet ? 0 : now / 1000, quiet ? 0 : 1,
      x * scale, y * scale * 16 / 9, pad, shift, alpha);
    if (!scene.canvas.isConnected) layer.append(scene.canvas);
    resting = quiet && !snapped ? selected : undefined;
  }
  function still() {
    layer.style.backgroundImage = url(selected);
  }
  card?.canvas.addEventListener("webglcontextlost", () => card.canvas.remove());
  scene?.canvas.addEventListener("webglcontextlost", () => {
    if (disposed) return;
    win.cancelAnimationFrame(frame);
    scene.canvas.remove();
    card?.canvas.remove();
    still();
  });
  return {
    select(id: Choice, art: HTMLImageElement, step: number) {
      const now = win.performance.now();
      if (scene && !scene.lost() && scene.canvas.isConnected && selected !== id) {
        drawScene(now, calm());
        if (scene.canvas.isConnected) {
          scene.snap();
          snapped = true;
        }
      }
      selected = id;
      root.dataset.scene = id;
      root.dataset.tone = "day";
      image = art;
      card?.canvas.remove();
      if (!scene || scene.lost()) return still();
      layer.style.backgroundImage = "";
      direction = step;
      start = now;
      shown = 0;
      resting = undefined;
      retain(id);
      // The fade starts in the same turn as aria-pressed, even on queued steps.
      load(false);
      drawScene(start, calm());
      if (!frame) frame = win.requestAnimationFrame(tick);
    },
    launch() {
      leaving = true;
      reset();
      const poster = doc.createElement("img");
      poster.alt = "";
      poster.src = scenery(selected);
      void poster.decode?.().catch(() => poster.remove());
      return poster;
    },
    dispose() {
      disposed = true;
      win.cancelAnimationFrame?.(frame);
      root.removeEventListener("pointermove", point);
      root.removeEventListener("pointerleave", reset);
      for (const item of cache.values()) discard(item);
      cache.clear();
      card?.dispose();
      scene?.dispose();
    },
  };
}
