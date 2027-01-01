import { CLIP_TABLE } from "./hoa-shader";

/** Round 5: round 4's fire (hoa-shader.ts FIRE_FRAGMENT, unchanged) on a line that lies where the fire has been. */
export const ALONG = 20;
export const BODY_VERTEX = /* glsl */ `
precision highp float;
in vec4 place;   // xyz of the heart, how long the line is
in vec4 shape;   // scale across the fire, and along it at the heart; clip, frame
in vec4 light;   // strength, heat, smoke, halo
in vec4 twist;   // how much of the line this picture takes, metres; how far it is eaten away; how much it narrows to its end; mirror
in vec4 knotA, knotB, knotC, knotD;   // eight points of the line, metres right of and above the heart
out vec2 vAt;
out vec4 vCell;
out vec4 vSize;
out vec4 vLight;
out float vDust;
${CLIP_TABLE}
void main() {
  int k = int(shape.z + .5);
  vec4 rect, body, reel; clip_(k, rect, body, reel);
  vAt = position.xy + .5;
  // The picture after the last is the first. No mod(): on Metal mod(22., 22.) is now and then 22, a cell of the sheet that does not exist.
  float f = min(floor(shape.w + 1e-3), reel.y - 1.), g = f + 1.5 > reel.y ? (reel.z > .5 ? 0. : f) : f + 1., fr = floor(f / reel.x + 1e-3), gr = floor(g / reel.x + 1e-3);
  vCell = vec4(rect.xy + vec2(f - fr * reel.x, fr) * rect.zw, rect.xy + vec2(g - gr * reel.x, gr) * rect.zw);
  vSize = vec4(rect.zw, clamp(shape.w - f, 0., 1.), twist.y);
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
