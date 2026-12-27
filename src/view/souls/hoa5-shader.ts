import { FIRE } from "./hoa-book";

/** Round 5: round 4's fire (hoa-shader.ts FIRE_FRAGMENT, unchanged) on a line that lies where the fire has been. */
const clips = Object.values(FIRE);
const list = (f: (c: typeof clips[number]) => readonly number[]) => clips.map(c => "vec4(" + f(c).map(n => n.toFixed(4)).join(", ") + ")").join(", ");
export const ALONG = 20;
export const BODY_VERTEX = /* glsl */ `
precision highp float;
in vec4 place;   // xyz of the heart, how long the line is
in vec4 shape;   // scale across the fire, and along it at the heart; clip, frame
in vec4 light;   // strength, heat, smoke, halo
in vec4 twist;   // how much of the line this picture takes, metres; how far it is eaten away; how much it narrows to its end; mirror
in vec4 knotA, knotB, knotC, knotD;   // eight points of the line, metres right of and above the heart
out vec2 vAt;
flat out vec4 vCell;
flat out vec4 vSize;
out vec4 vLight;
flat out float vDust;
const vec4 RECT[${clips.length}] = vec4[${clips.length}](${list(c => [c.x, c.y, c.w, c.h])});
const vec4 BODY[${clips.length}] = vec4[${clips.length}](${list(c => [c.size[0], c.size[1], c.head[0], c.head[1]])});
const vec4 REEL[${clips.length}] = vec4[${clips.length}](${list(c => [c.cols, c.frames, c.loop ? 1 : 0, c.w > c.h * 1.8 && c.head[0] > .6 ? 1 : 0])});
void main() {
  int k = int(shape.z + .5);
  vec4 rect = RECT[k], body = BODY[k], reel = REEL[k];
  vAt = position.xy + .5;
  float f = floor(shape.w), g = reel.z > .5 ? mod(f + 1., reel.y) : min(f + 1., reel.y - 1.);
  f = min(f, reel.y - 1.);
  vCell = vec4(rect.xy + vec2(mod(f, reel.x), floor(f / reel.x)) * rect.zw, rect.xy + vec2(mod(g, reel.x), floor(g / reel.x)) * rect.zw);
  vSize = vec4(rect.zw, fract(shape.w), twist.y);
  vLight = light; vDust = 0.;
  // Metres of the picture behind the heart and to its side.
  bool flies = reel.w > .5;
  vec2 p = (vAt - body.zw) * body.xy;
  float back = flies ? -p.x : p.y, side = (flies ? p.y : p.x) * twist.w * shape.x, whole = flies ? body.x * body.z : body.y * (1. - body.w);
  vec2 K[9] = vec2[9](vec2(0.), knotA.xy, knotA.zw, knotB.xy, knotB.zw, knotC.xy, knotC.zw, knotD.xy, knotD.zw);
  // The heart keeps its own shape; what is behind it stretches more and more towards the end.
  float u = max(0., back) / whole; side *= 1. - twist.z * smoothstep(.12, 1., u);
  float near = min(1.8, shape.y * whole / twist.x), x = clamp(u * (near + (1. - near) * u) * twist.x / place.w, 0., 1.) * 8.;
  int i = min(int(x), 7);
  float t = x - float(i);
  vec2 b = K[i], c = K[i + 1], a = i > 0 ? K[i - 1] : 2. * b - c, d = i < 7 ? K[i + 2] : 2. * c - b;
  vec2 at = b + .5 * t * (c - a + t * (2. * a - 5. * b + 4. * c - d + t * (3. * (b - c) + d - a)));
  vec2 go = c - a + t * (2. * (2. * a - 5. * b + 4. * c - d) + t * 3. * (3. * (b - c) + d - a));
  go = normalize(go + vec2(0., 1e-6));
  at += vec2(go.y, -go.x) * side + go * min(0., back) * shape.y;
  vec4 view = viewMatrix * vec4(place.xyz, 1.);
  view.xy += at;
  gl_Position = light.x <= .003 ? vec4(2., 2., 2., 1.) : projectionMatrix * view;
}`;
