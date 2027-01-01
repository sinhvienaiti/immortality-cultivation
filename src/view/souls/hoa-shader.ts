import { FIRE, FIRE_ATLAS } from "./hoa-book";
import { tones, type Element } from "./element";

/** Colour by heat (owner's brief, 27/12): white, bright jade, deep jade, black jade. Linear; only the heart is above 1 and blooms. */
const ramp = (element: Element) => /* glsl */ `
const vec3 INK = ${tones[element].ink}, DEEP = ${tones[element].deep}, JADE = ${tones[element].body}, PALE = ${tones[element].pale};
vec3 heatTone(float h) {
  vec3 c = mix(INK, DEEP, smoothstep(.02, .26, h));
  c = mix(c, JADE * 1.05, smoothstep(.22, .53, h));
  c = mix(c, PALE * 1.45, smoothstep(.52, .80, h));
  return mix(c, ${tones[element].core}, smoothstep(.76, .97, h));
}`;

/** The clip's numbers by branches: a constant array read with a changing index gives rubbish now and then on Metal, and a whole sheet of pictures shows in one card. */
export const CLIP_TABLE = /* glsl */ `
void clip_(int k, out vec4 rect, out vec4 body, out vec4 reel) {
  ${Object.values(FIRE).map((c, i, all) => { const v = (n: readonly number[]) => "vec4(" + n.map(x => x.toFixed(4)).join(", ") + ")"; return (i ? "else " : "") + (i < all.length - 1 ? `if (k == ${i}) ` : "") + `{ rect = ${v([c.x, c.y, c.w, c.h])}; body = ${v([c.size[0], c.size[1], c.head[0], c.head[1]])}; reel = ${v([c.cols, c.frames, c.loop ? 1 : 0, c.w > c.h * 1.8 && c.head[0] > .6 ? 1 : 0])}; }`; }).join("\n  ")}
}`;
/** Pieces of a card along its length: enough for a tail to bend with its way. */
export const PIECES = 10;

export const FIRE_VERTEX = /* glsl */ `
precision highp float;
in vec4 place;   // xyz, roll
in vec4 shape;   // scale along and across the picture, clip, frame
in vec4 light;   // strength, heat, smoke, halo
in vec4 twist;   // bend a metre of tail, how far it is eaten away, 0 jade smoke 1 dust, mirror
out vec2 vAt;
out vec4 vCell;   // the two pictures' corners in the atlas, texels
out vec4 vSize;   // cell in texels, how far between them, eaten
out vec4 vLight;
out float vDust;
#ifdef BEHIND
out float vFoot;
#endif
${CLIP_TABLE}
void main() {
  int k = int(shape.z + .5);
  vec4 rect, body, reel; clip_(k, rect, body, reel);
  vAt = position.xy + .5;
  // The picture after the last is the first. No mod(): on Metal mod(22., 22.) is now and then 22, a cell of the sheet that does not exist.
  float f = min(floor(shape.w + 1e-3), reel.y - 1.), g = f + 1.5 > reel.y ? (reel.z > .5 ? 0. : f) : f + 1., fr = floor(f / reel.x + 1e-3), gr = floor(g / reel.x + 1e-3);
  vCell = vec4(rect.xy + vec2(f - fr * reel.x, fr) * rect.zw, rect.xy + vec2(g - gr * reel.x, gr) * rect.zw);
  vSize = vec4(rect.zw, clamp(shape.w - f, 0., 1.), twist.y);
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

/** What the soul is made of, beyond its colour. Ice: the same fire caught in plates, with bright seams, and it does not flicker so much as click. Thunder: a dim body with current leaping through it, never the same two pictures running. */
const OWN = /* glsl */ `
float seed_(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soft_(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(seed_(i), seed_(i + vec2(1, 0)), f.x), mix(seed_(i + vec2(0, 1)), seed_(i + 1.), f.x), f.y); }
vec3 plate_(vec2 p) { vec2 i = floor(p), f = fract(p), w = vec2(0.); float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = vec2(x, y), q = o + vec2(seed_(i + o), seed_(i + o + 31.)) - f; float d = dot(q, q); if (d < a) { b = a; a = d; w = i + o; } else b = min(b, d); } return vec3(sqrt(b) - sqrt(a), seed_(w + 5.), 0.); }`;
export const FIRE_FRAGMENT = (element: Element) => /* glsl */ `
precision highp float;
uniform sampler2D heatMap, flowMap;
in vec2 vAt;
in vec4 vCell, vSize;
in vec4 vLight;
in float vDust;
#ifdef BEHIND
in float vFoot;
#endif
out vec4 ink;
${ramp(element)}
${element === "ice" || element === "thunder" ? OWN : ""}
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
${element !== "jade" ? `  vec2 rim_ = min(vAt, 1. - vAt); glow *= smoothstep(0., .20, min(rim_.x, rim_.y));` : ""}
  float left = m.r - eaten * .55, cover = smoothstep(.018, .15, left) * (.62 + .38 * smoothstep(.10, .36, left));
  ${element === "ice" ? `
  { vec3 q = plate_(vAt * vSize.xy / vec2(17.) + floor(vCell.x / vSize.x * .34) * 3.7); float body_ = smoothstep(.10, .42, left);
    heat = mix(heat, clamp(heat * (.52 + .85 * q.y), 0., 1.), .85 * body_); heat = max(heat, body_ * (.50 + .48 * heat) * smoothstep(.13, .02, q.x)); cover = mix(cover, smoothstep(.10, .16, left), .75); }` : element === "thunder" ? `
  { float beat = floor(vCell.x / vSize.x + vCell.y / vSize.y * 7.); vec2 q = vAt * vec2(5.2, 5.2 * vSize.y / vSize.x) + beat * 2.3; float bend = soft_(q * 1.9 + 9.);
    float vein = pow(1. - abs(soft_(q + bend * .9) * 2. - 1.), 15.) + .8 * pow(1. - abs(soft_(q * 1.7 - bend + 20.) * 2. - 1.), 19.); float near_ = smoothstep(.02, .22, m.r + glow * .55);
    heat = heat * .74 + vein * near_ * (.55 + .5 * seed_(vec2(beat, 3.))); cover = max(cover * .92, clamp(vein * 1.5, 0., 1.) * near_); }` : ""}
  // Smoke of the same hue: lit from inside by the fire, black jade where it is far from it.
  float s = m.g, thick = s * sqrt(s) * vLight.z;
  vec3 smoke = mix(INK * .8, DEEP * 1.15, clamp(glow * 1.9 + .10 + .26 * (1. - s), 0., 1.));
  smoke = mix(smoke, vec3(.42, .46, .43), vDust);
  thick = min(.86, thick);
  vec3 c = smoke * thick + ${element !== "jade" ? "mix(JADE, PALE, .22)" : "JADE"} * min(.85, glow * vLight.w * (.4 + .6 * step(eaten, .99) + .6 * s));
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
out vec3 vKind;
void main() {
  vUv = position.xy * 2.; vKind = vec3(spot.w, stretch.w, fire);
  float c = cos(stretch.z), s = sin(stretch.z);
  vec4 view = viewMatrix * vec4(spot.xyz, 1.);
  view.xy += mat2(c, s, -s, c) * (vUv * stretch.xy);
  gl_Position = fire <= .003 ? vec4(2., 2., 2., 1.) : projectionMatrix * view;
}`;
export const SPARK_FRAGMENT = (element: Element) => /* glsl */ `
precision highp float;
uniform sampler2D rayMap;
in vec2 vUv;
in vec3 vKind;
out vec4 ink;
${ramp(element)}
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
out float vPower;
void main() {
  vUv = position.xy * 2.; vPower = power;
  gl_Position = projectionMatrix * viewMatrix * vec4(pool.x + vUv.x * pool.z, .05, pool.y + vUv.y * pool.w, 1.);
}`;
export const POOL_FRAGMENT = (element: Element) => /* glsl */ `
precision highp float;
in vec2 vUv;
in float vPower;
out vec4 ink;
void main() {
  float d = dot(vUv, vUv), a = max(0., 1. - d);
  a = (a * a * .55 + exp(-9. * d) * a) * vPower;
  vec3 more = ${tones[element].pool} * a;
  ink = vec4(linearToOutputTexel(vec4(.5)).r > .6 ? pow(1. + more, vec3(.4545)) - 1. : more, 0.);
}`;

/** The world goes dark round a soul going home. Words are on the page above and keep their light. */
export const DUSK_VERTEX = /* glsl */ `
out vec2 vUv;
void main() { vUv = position.xy * 2.; gl_Position = vec4(vUv, .5, 1.); }`;
export const DUSK_FRAGMENT = (element: Element) => /* glsl */ `
precision highp float;
uniform vec4 dusk;   // middle on the screen (-1..1), half height in screen halves, how dark
uniform float aspect;
in vec2 vUv;
out vec4 ink;
void main() {
  vec2 p = (vUv - dusk.xy) * vec2(aspect, 1.) / dusk.z;
  float a = dusk.w * (.30 + .70 * exp(-dot(p, p) * 1.1));
  vec3 less = mix(vec3(1.), ${tones[element].dusk}, a);
  ink = vec4(linearToOutputTexel(vec4(.5)).r > .6 ? pow(less, vec3(.4545)) : less, 1.);
}`;
