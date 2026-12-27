import { FIRE, FIRE_ATLAS } from "./hoa-book";

/** Colour by heat (owner's brief, 27/12): white, bright jade, deep jade, black jade. Linear; only the heart is above 1 and blooms. */
const RAMP = /* glsl */ `
const vec3 INK = vec3(.0026, .0242, .0331), DEEP = vec3(.0044, .1590, .1878), JADE = vec3(.0612, .7454, .6240), PALE = vec3(.584, 1., .905);
vec3 heatTone(float h) {
  vec3 c = mix(INK, DEEP, smoothstep(.02, .26, h));
  c = mix(c, JADE * 1.05, smoothstep(.22, .53, h));
  c = mix(c, PALE * 1.45, smoothstep(.52, .80, h));
  return mix(c, vec3(2.3, 2.9, 2.8), smoothstep(.76, .97, h));
}`;

const clips = Object.values(FIRE);
const list = (f: (c: typeof clips[number]) => readonly number[]) => clips.map(c => "vec4(" + f(c).map(n => n.toFixed(4)).join(", ") + ")").join(", ");
/** Pieces of a card along its length: enough for a tail to bend with its way. */
export const PIECES = 10;

export const FIRE_VERTEX = /* glsl */ `
precision highp float;
in vec4 place;   // xyz, roll
in vec4 shape;   // scale along and across the picture, clip, frame
in vec4 light;   // strength, heat, smoke, halo
in vec4 twist;   // bend a metre of tail, how far it is eaten away, 0 jade smoke 1 dust, mirror
out vec2 vAt;
flat out vec4 vCell;   // the two pictures' corners in the atlas, texels
flat out vec4 vSize;   // cell in texels, how far between them, eaten
out vec4 vLight;
flat out float vDust;
#ifdef BEHIND
out float vFoot;
#endif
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
  vLight = light; vDust = twist.z;
  // Metres from the heart; the tail runs back (a flight) or up (a flame) and bends evenly.
  vec2 p = (vAt - body.zw) * body.xy * shape.xy;
  if (reel.w > .5) p.y *= twist.w; else p.x *= twist.w;
  float d = reel.w > .5 ? max(0., -p.x) : max(0., p.y), a = twist.x * d, r = abs(a) < 1e-3 ? 0. : 1.;
  vec2 along = r > 0. ? vec2(sin(a), 1. - cos(a)) / twist.x : vec2(d, 0.);
  if (d > 0.) p = reel.w > .5 ? vec2(-along.x, along.y) + vec2(sin(a), cos(a)) * p.y : vec2(along.y, along.x) + vec2(cos(a), -sin(a)) * p.x;
  float c = cos(place.w), s = sin(place.w);
  vec4 view = viewMatrix * vec4(place.xyz, 1.);
  float far = view.z;
  view.xy += mat2(c, s, -s, c) * p;
  gl_Position = light.x <= .003 ? vec4(2., 2., 2., 1.) : projectionMatrix * view;
#ifdef BEHIND
  // All of the card lies this far behind its heart: the body standing there is seen before the fire.
  vec4 flat_ = projectionMatrix * vec4(0., 0., far - BEHIND, 1.);
  gl_Position.z = flat_.z / flat_.w * gl_Position.w;
  vFoot = p.y;
#endif
}`;

export const FIRE_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D heatMap, flowMap;
in vec2 vAt;
flat in vec4 vCell, vSize;
in vec4 vLight;
flat in float vDust;
#ifdef BEHIND
in float vFoot;
#endif
out vec4 ink;
${RAMP}
const vec2 ATLAS = vec2(${FIRE_ATLAS.wide}., ${FIRE_ATLAS.tall}.);
vec2 spot(vec2 cell, vec2 at) { return (cell + clamp(at * vSize.xy, vec2(.5), vSize.xy - .5)) / ATLAS; }
vec2 wide(vec2 cell, vec2 at) { return (cell + clamp(at * vSize.xy, vec2(2.), vSize.xy - 2.)) / ATLAS; }
void main() {
  float k = vSize.z;
  vec4 fa = texture(flowMap, wide(vCell.xy, vAt)), fb = texture(flowMap, wide(vCell.zw, vAt));
  vec2 da = (fa.rg - 128. / 255.) * 2. * ${FIRE_ATLAS.flow.toFixed(3)}, db = (fb.rg - 128. / 255.) * 2. * ${FIRE_ATLAS.flow.toFixed(3)};
  // Each picture is carried by its own flow to the moment between them.
  vec2 a = texture(heatMap, spot(vCell.xy, vAt - da * k)).rg, b = texture(heatMap, spot(vCell.zw, vAt + db * (1. - k))).rg;
  vec2 m = mix(a, b, k);
  float eaten = vSize.w, heat = max(0., m.r - eaten * .55) * vLight.y, glow = mix(fa.b, fb.b, k) * (1. - .7 * min(1., eaten));
  float left = m.r - eaten * .55, cover = smoothstep(.018, .15, left) * (.62 + .38 * smoothstep(.10, .36, left));
  // Smoke of the same hue: lit from inside by the fire, black jade where it is far from it.
  float s = m.g, thick = s * sqrt(s) * vLight.z;
  vec3 smoke = mix(INK * .8, DEEP * 1.15, clamp(glow * 1.9 + .10 + .26 * (1. - s), 0., 1.));
  smoke = mix(smoke, vec3(.42, .46, .43), vDust);
  thick = min(.86, thick);
  vec3 c = smoke * thick + JADE * min(.85, glow * vLight.w * (.4 + .6 * step(eaten, .99) + .6 * s));
  c = mix(c, heatTone(clamp(heat, 0., 1.)), cover);
  float o = mix(thick, 1., cover);
  // Straight to the canvas (Low) light is written in sRGB: only a whole colour may be converted, never a faint share of one.
  float whole = max(max(o, 1e-4), max(c.r, max(c.g, c.b)));
  ink = vec4(linearToOutputTexel(vec4(c / whole, 1.)).rgb * whole, o) * vLight.x;
#ifdef BEHIND
  // It thins out towards the stones, where they would cut it straight.
  ink *= smoothstep(-.80, -.38, vFoot);
#endif
}`;

/** Sparks: short streaks along their way, and the library's needle burst as rays or, drawn tall, as one upright star. */
export const SPARK_VERTEX = /* glsl */ `
precision highp float;
in vec4 spot;    // xyz, kind: 0 ember, 1 and 2 the two bursts
in vec4 stretch; // half length, half width (m), roll, heat
in float fire;   // strength
out vec2 vUv;
flat out vec3 vKind;
void main() {
  vUv = position.xy * 2.; vKind = vec3(spot.w, stretch.w, fire);
  float c = cos(stretch.z), s = sin(stretch.z);
  vec4 view = viewMatrix * vec4(spot.xyz, 1.);
  view.xy += mat2(c, s, -s, c) * (vUv * stretch.xy);
  gl_Position = fire <= .003 ? vec4(2., 2., 2., 1.) : projectionMatrix * view;
}`;
export const SPARK_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D rayMap;
in vec2 vUv;
flat in vec3 vKind;
out vec4 ink;
${RAMP}
void main() {
  float a;
  if (vKind.x < .5) { float t = vUv.x * .5 + .5; a = exp(-7. * vUv.y * vUv.y) * smoothstep(0., .75, t) * (1. - smoothstep(.86, 1., t)); }
  else { a = texture(rayMap, vec2((vUv.x * .5 + .5 + vKind.x - 1.) * .5, vUv.y * .5 + .5)).r; a *= 1. - smoothstep(.8, 1., max(abs(vUv.x), abs(vUv.y))); }
  a *= vKind.z;
  ink = linearToOutputTexel(vec4(heatTone(clamp(vKind.y * (.45 + .75 * a), 0., 1.)), 1.));
  ink = vec4(ink.rgb * a, a * .35);
}`;

/** Jade light on the stones: it multiplies what is there, so the joints and the grain stay. */
export const POOL_VERTEX = /* glsl */ `
in vec4 pool;   // x, z, half width, half depth
in float power;
out vec2 vUv;
flat out float vPower;
void main() {
  vUv = position.xy * 2.; vPower = power;
  gl_Position = projectionMatrix * viewMatrix * vec4(pool.x + vUv.x * pool.z, .05, pool.y + vUv.y * pool.w, 1.);
}`;
export const POOL_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
flat in float vPower;
out vec4 ink;
void main() {
  float d = dot(vUv, vUv), a = max(0., 1. - d);
  a = (a * a * .55 + exp(-9. * d) * a) * vPower;
  vec3 more = vec3(.30, 1.55, 1.36) * a;
  ink = vec4(linearToOutputTexel(vec4(.5)).r > .6 ? pow(1. + more, vec3(.4545)) - 1. : more, 0.);
}`;

/** The world goes dark round a soul going home. Words are on the page above and keep their light. */
export const DUSK_VERTEX = /* glsl */ `
out vec2 vUv;
void main() { vUv = position.xy * 2.; gl_Position = vec4(vUv, .5, 1.); }`;
export const DUSK_FRAGMENT = /* glsl */ `
precision highp float;
uniform vec4 dusk;   // middle on the screen (-1..1), half height in screen halves, how dark
uniform float aspect;
in vec2 vUv;
out vec4 ink;
void main() {
  vec2 p = (vUv - dusk.xy) * vec2(aspect, 1.) / dusk.z;
  float a = dusk.w * (.30 + .70 * exp(-dot(p, p) * 1.1));
  vec3 less = mix(vec3(1.), vec3(.34, .52, .56), a);
  ink = vec4(linearToOutputTexel(vec4(.5)).r > .6 ? pow(less, vec3(.4545)) : less, 1.);
}`;
