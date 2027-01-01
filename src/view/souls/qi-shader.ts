/**
 * Energy as smoke, not as a strip (owner 27/12: "rất thô và cứng"). Two layers share one look:
 * grains - soft specks carried by a real velocity field, with inertia: position and speed live in two float textures;
 * cards  - our own Mantaflow smoke (art-src/lab/vfx/soul-qi), frames blended along their motion vectors.
 * Lengths in metres, time in seconds. Colours are linear and named once in TONE, so coins, points and items can
 * fly the same way in another colour and grain.
 */
/** Rows of the state texture: one per word on the field or on its way home. */
export const ROWS = 16;
/** Grains in a row. */
export const GRAINS = 256;
/** Bodies one row can steer: one while a soul flies in, a drop each while it goes home. */
export const HEADS = 9;
/** Numbers per row: see QiRow in qi.ts. */
export const ROW = 5 + HEADS * 2;

/** Reading a row, and what each grain is for. */
export const STATE = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D rowMap;
uniform float time;
#define GRAINS ${GRAINS}
#define HEADS ${HEADS}
vec4 cell(int k, int row) { return texelFetch(rowMap, ivec2(k, row), 0); }
vec4 headAt(int i, int row) { return cell(5 + i, row); }
vec4 headSpeed(int i, int row) { return cell(5 + HEADS + i, row); }
float hash(float a, float b) { return fract(sin(a * 91.3458 + b * 47.853 + 11.7) * 47453.545); }
/** What a grain is for: core stays in the body, shed is left behind and dissolves, mote is a bright speck, dust comes off the floor. */
#define CORE 0
#define SHED 1
#define MOTE 2
#define DUST 3
int roleOf(int n, bool home) {
  if (home && n >= 234) return DUST;
  if (n % 32 == 7) return MOTE;
  return n % 16 < 7 ? CORE : SHED;
}
`;

export const SIM_VERTEX = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0., 1.); }`;
export const SIM_FRAGMENT = STATE + /* glsl */ `
uniform sampler2D posMap, velMap, inkMap;
uniform float dt;
uniform vec3 right, up;
layout(location = 0) out vec4 outPos;   // xyz, life 1..0; below 0: seconds to wait
layout(location = 1) out vec4 outVel;   // xyz, heat

// Divergence-free flow, two sizes of vortex that slide past each other: it curls, and never pinches.
vec3 abc(vec3 p) { return vec3(sin(p.z) + cos(p.y), sin(p.x) + cos(p.z), sin(p.y) + cos(p.x)); }
vec3 curl(vec3 p, float t) {
  vec3 a = abc(p * 2.1 + vec3(0., -t * .9, t * .5));
  vec3 b = abc(p.yzx * 5.3 + a * .7 + vec3(t * 1.7, 0., -t * 1.3));
  vec3 c = abc(p.zxy * 11.5 + b * .6 + vec3(-t * 2.9, t * 2.1, 0.));
  return a * .46 + b * .36 + c * .20;
}
void main() {
  ivec2 id = ivec2(gl_FragCoord.xy);
  int n = id.x, row = id.y;
  vec4 P = texelFetch(posMap, id, 0), V = texelFetch(velMap, id, 0);
  vec4 r0 = cell(0, row), r1 = cell(1, row), r2 = cell(2, row), r3 = cell(3, row), hero = cell(4, row);
  float seed = r0.x, alpha = r3.x;
  bool home = r0.y > .5, reset = r2.w > .5;
  int heads = max(1, int(r3.y + .5)), h = n % heads, role = roleOf(n, home);
  float a = hash(float(n), seed), b = hash(float(n) + 311., seed * 1.7), c = hash(float(n) + 71., seed * 2.9), clock = r2.z;
  vec4 H = headAt(h, row), Hv = headSpeed(h, row);
  vec3 ink = r1.xyz + (right * texelFetch(inkMap, id, 0).x + up * texelFetch(inkMap, id, 0).y) * r1.w;
  vec3 p = P.xyz, v = V.xyz;
  float life = P.w, heat = V.w, form = r2.x, hang = r2.y;
  if (alpha <= 0. && !reset) { outPos = vec4(p, -9.); outVel = vec4(0.); return; }
  if (reset) {
    v = vec3(0.); heat = 1.;
    if (home) {
      p = ink; life = 1.;
      if (role == DUST) {
        // Fine dust on the stones along the way home; the passing stream takes it along.
        float s = .12 + .8 * a;
        vec3 way = hero.xyz - r1.xyz;
        p = vec3(mix(r1.x, hero.x, s) + (b - .5) * 2.2, .07, mix(r1.z, hero.z, s) + (c - .5) * 2.2);
        heat = 0.;
      }
    } else { p = H.xyz; life = role == CORE ? -.12 * a : -.60 * a - .02; }
  }
  // Direction of flight, and where this grain sits in its body.
  float speed = length(Hv.xyz), R = r3.w * (home ? (.62 + .6 * hash(float(h), seed + 3.)) : 1.);
  vec3 fwd = speed > .3 ? Hv.xyz / speed : vec3(0., .94, .34);
  bool flying = H.w > .02;
  if (life < 0.) {
    life += dt;
    if (life >= 0.) {
      if (!home && hang > .5) {
        // A little air stays with the word: an open drift round it (a), or a soft flame behind and over it (b).
        float g = 6.2832 * fract(b + float(n) * .618);
        if (r3.z < .5) { p = r1.xyz + vec3(cos(g) * (r0.z + .20), .10 * sin(g * 3.), sin(g) * (r0.w + .34)); v = vec3(-sin(g), .1, cos(g)) * .5; }
        else { float x = (a * 2. - 1.); p = r1.xyz + right * x * r0.z * .72 * (1. - .3 * c) + vec3(0., -.30 - .25 * c, -.45); v = vec3(0., .5, 0.); }
        life = 1.; heat = .72;
      } else if (flying && !home && form < .02) {
        vec3 q = vec3(a, b, c) * 2. - 1.;
        q *= inversesqrt(max(.05, dot(q, q))) * pow(hash(a, c), .5);
        p = H.xyz + q * R * (role == CORE ? .95 : 1.05) - fwd * R * .35;
        v = Hv.xyz * (role == CORE ? .95 : .72) + q * .8;
        life = 1.; heat = role == CORE ? 1. : .55 + .4 * c;
      } else life = -.03 - .3 * a;
    }
    outPos = vec4(p, life); outVel = vec4(v, heat);
    return;
  }
  vec3 air = curl(p + seed * 31., time), rel = p - H.xyz, u;
  float drag, fade = 0.;
  if (role == DUST) {
    float near = exp(-dot(rel.xz, rel.xz) * .9) * step(.10, clock) * step(Hv.w, .5), kick = hang > 0. ? exp(-hang * 12.) : 0.;
    u = (Hv.xyz * .55 - rel * 1.5) * near + air * .25 * near;
    // The hit blows the floor clean round the feet.
    vec2 off_ = p.xz - hero.xz; float r_ = length(off_);
    u += vec3(off_.x, .22 * r_, off_.y) / max(.2, r_) * 8. * kick * exp(-r_ * .45);
    drag = .07; fade = clock > .16 + .25 * a ? .85 : 0.; heat = max(heat - dt * 2., max(near * .8, kick * exp(-r_ * .4)));
    v += (u - v) * (1. - exp(-dt / drag));
    p += v * dt; p.y = max(.05, p.y);
    life -= dt * fade;
    outPos = vec4(p, life); outVel = vec4(v, heat);
    return;
  }
  // The body churns: Hill's vortex round the axis of flight, and a slow turn about it.
  float ax = dot(rel, fwd); vec3 off = rel - fwd * ax; float rr = length(off) / R, zz = ax / R, all = exp(-.55 * (rr * rr + zz * zz));
  vec3 roll = (fwd * (1. - 2. * rr * rr - zz * zz) + off / R * zz) * (1.1 + .22 * speed) * all + cross(fwd, off) * (5.5 * (seed < .5 ? -1. : 1.)) * all;
  if (role == MOTE) { rel *= .75; roll *= 1.5; }
  bool core = role == CORE;
  // How far behind it has fallen: near the head it is carried, further back it slows, curls and thins.
  float behind = max(0., -ax), carried = core ? 1. : exp(-behind / (home ? 2.6 : 1.0)) * mix(home ? .92 : .62, .99, c);
  u = Hv.xyz * carried + roll + air * (core ? .55 + .10 * speed : 1.0 + .16 * speed);
  if (core) u -= rel * 7. * smoothstep(.75, 1.7, length(rel) / R);
  drag = core ? .030 : .055 + .07 * b;
  float pull = Hv.w;
  if (home) {
    // The letters come apart: each grain lets go in its own time, away from the hero, then finds its drop.
    float letGo = .010 + .055 * a, free = smoothstep(letGo, letGo + .05, clock), since = hang;
    if (clock < letGo) { outPos = vec4(ink, 1.); outVel = vec4(0., 0., 0., 1.); return; }
    vec3 out_ = r1.xyz - hero.xyz; out_.y = 0.; out_ = normalize(out_ + (ink - r1.xyz) * .9 + air * .8 + vec3(0., .9 * c, 0.));
    float burst = exp(-(clock - letGo) * 17.);
    u = mix(u - rel * 7. * smoothstep(.06, .18, clock), out_ * (5.5 + 4. * b), burst);
    drag = mix(core ? .026 : .030 + .040 * b, .020, burst);
    heat += ((core ? .9 : .5) - heat) * (1. - exp(-dt * 3.));
    if (!core && role != MOTE && clock > .25) fade = .4 + .5 * a;
    // Nothing wanders off from its stream.
    if (clock > .14) fade = max(fade, 13. * smoothstep(.8, 1.5, length(rel)));
    if (pull > .5) {
      // Its drop is in. What trails is drawn after it, packed tight and held for the breath before the hit.
      vec3 to = hero.xyz - p; float d = length(to);
      if (since < 0. || d > 1.3) {
        u = to / max(.05, d) * min(16., d * 24.) + cross(vec3(.2, .9, .3), to) * 2.5 * (seed < .5 ? -1. : 1.) + air * .3;
        // What is still on its way thins to nothing: no straight rays behind the stream.
        drag = .012; fade = d > .8 ? 18. : d < .40 && a > .70 ? 16. : 0.; heat = min(1., heat + dt * 6.);
      } else {
        // The hit: it breaks out of the body on that frame, slows at once, curls and sinks back.
        float kick = exp(-since * 13.), g = 6.2832 * b;
        vec3 way = normalize(vec3(cos(g), -.10 + .75 * c, sin(g)));
        u = way * (11. + 8. * a) * kick + air * 1.1 + vec3(0., .9 * c, 0.) + to * 2.2 * smoothstep(.16, .5, since);
        drag = mix(.075, .012, kick); fade = 1.5 + 1.5 * a; heat = max(.2, heat - dt * 1.6);
      }
    }
  } else if (hang > .5 || form >= 1.) {
    if (core || role == MOTE && n % 64 == 7 || a > .74) fade = 7.;
    else {
      vec3 w = p - r1.xyz;
      if (r3.z < .5) {
        // Round the word, slowly, never through it.
        vec2 e = w.xz / vec2(r0.z + .25, r0.w + .40); float d = length(e);
        u = vec3(-e.y * (r0.z + .25), 0., e.x * (r0.w + .40)) / max(.3, d) * .30 * (seed < .5 ? -1. : 1.) - vec3(w.x, w.y * 1.4, w.z) * .9 * (d - 1.) + air * .34;
      } else u = vec3(-w.x * .38 * smoothstep(-.2, 1.6, w.y), .75 + .5 * b, -.05) + air * (.22 + .28 * smoothstep(0., 1.6, w.y));
      drag = .22; fade = 1. / mix(1.5, 3.2, c);
    }
    heat += (.72 - heat) * (1. - exp(-dt * 6.));
  } else if (pull > 0.) {
    // It stops and is drawn in, turning, denser and brighter; then it runs into the strokes, the middle first.
    float inn = pull * pull;
    vec3 swirl = cross(vec3(0., .67, .74), rel) * (seed < .5 ? -7. : 7.);
    u = mix(u, -rel * (5. + 9. * inn) + swirl * exp(-dot(rel, rel) * .8) + air * (1. - .6 * inn), smoothstep(0., .35, pull));
    drag = mix(drag, .045, pull);
    heat += (1. - heat) * (1. - exp(-dt * 9. * pull));
    float mine = clamp(form * 1.75 - .75 * min(1., abs(texelFetch(inkMap, id, 0).x) * r1.w / max(.1, r0.z)), 0., 1.);
    if (form > 0.) {
      u = mix(u, (ink - p) * mix(9., 34., mine) + air * .8 * (1. - mine), smoothstep(0., .25, mine));
      drag = mix(drag, .018, mine);
      if (mine >= .98) heat = max(.4, heat - dt * 3.);
    }
  }
  if (!home && hang < .5 && form < .5) {
    // Behind the head a shed grain lives its short life; while the energy gathers nothing is lost.
    if (!core) fade = max(fade, (1. - pull) * (1.35 + 2.2 * a) * (.45 + min(1., behind)));
    if (role == SHED || role == MOTE) heat = max(.15, heat - dt * (1. - pull) * 1.2);
  }
  v += (u - v) * (1. - exp(-dt / drag));
  p += v * dt;
  if (home && p.y < .08) { p.y = .08; v.y = abs(v.y) * .3; }
  life -= dt * fade;
  if (life <= 0.) life = home || form > 0. && hang < .5 ? -9. : hang > .5 ? -.02 - 1.3 * hash(a, floor(time * 7.)) : -.02;
  outPos = vec4(p, life); outVel = vec4(v, heat);
}`;

/** Colours of one kind of energy, linear: thin edge, body, fold, core. */
export const TONES = {
  jade: { edge: [.085, .230, .270], body: [.190, .500, .440], fold: [.560, .820, .720], core: [1.04, 1.00, .88] },
  ice: { edge: [.012, .105, .360], body: [.090, .470, 1.0], fold: [.56, .88, 1.], core: [.94, 1.02, 1.08] },
  thunder: { edge: [.080, .019, .350], body: [.330, .115, 1.05], fold: [.74, .56, 1.], core: [1.0, .96, 1.10] },
  flame: { edge: [.300, .017, .005], body: [1.02, .180, .0135], fold: [1., .56, .125], core: [1.05, .90, .58] },
  fire: { edge: [.004, .159, .188], body: [.061, .745, .624], fold: [.36, .95, .82], core: [.92, 1.03, 1.0] },
} as const;

const near = (metres: number) => /* glsl */ `
  // Read nearer than it is, so neither the floor nor a beast standing under it cuts the smoke.
  vec4 near = projectionMatrix * vec4(view.xy, view.z + ${metres.toFixed(1)}, 1.);
  gl_Position = projectionMatrix * view;
  gl_Position.z = near.z / near.w * gl_Position.w;`;

export const GRAIN_VERTEX = STATE + /* glsl */ `
uniform sampler2D posMap, velMap;
uniform vec4 lens;   // half width and height in CSS px, focal length in px, grains drawn of a row
uniform vec3 tEdge, tBody, tFold, tCore;
out vec2 vUv;
out vec4 vTone;
out float vHard;
void main() {
  int id = gl_InstanceID, row = id / GRAINS, n = id % GRAINS;
  vec4 P = texelFetch(posMap, ivec2(n, row), 0), V = texelFetch(velMap, ivec2(n, row), 0);
  vec4 r0 = cell(0, row), r1 = cell(1, row), r2 = cell(2, row), r3 = cell(3, row);
  gl_Position = vec4(2., 2., 2., 1.);
  vUv = position.xy * 2.; vTone = vec4(0.); vHard = 0.;
  float life = P.w;
  if (life <= 0. || r3.x <= 0. || float(n) >= lens.w) return;
  bool home = r0.y > .5;
  int role = roleOf(n, home);
  float a = hash(float(n), r0.x + 5.), b = hash(float(n) + 19., r0.x), form = r2.x, hang = r2.y;
  vec4 view = viewMatrix * vec4(P.xyz, 1.);
  float ppm = lens.z / -view.z, size, alpha, heat = V.w;
  vec2 s = (mat3(viewMatrix) * V.xyz).xy;
  float go = length(s), many = float(GRAINS) / lens.w;
  vec2 along = go > .02 ? s / go : vec2(1., 0.);
  float stretch = 1. + min(home ? .9 : 2.4, go * .34);
  if (role == CORE) { size = mix(.075, .21, a * a); alpha = .050 * mix(1., .75, a) * mix(cell(4, row).w, 1., max(headSpeed(0, row).w, form)); }
  else if (role == SHED) { size = mix(.075, .16, a) * (1. + 1.5 * (1. - life)); alpha = .066 * smoothstep(0., .55, life) * (.5 + .5 * life); }
  else if (role == MOTE) { size = .040 + .026 * a; alpha = .52 * smoothstep(0., .3, life) * (.45 + .55 * sin(time * (7. + 6. * b) + a * 40.)); stretch = min(stretch, 2.2); vHard = 1.; }
  else { size = .060 + .075 * a; alpha = .62 * heat * smoothstep(0., .4, life); }
  if (home) alpha *= 1.35;
  if (!home && hang > .5) {
    if (role != MOTE) { size = mix(.11, .25, a); alpha = .092 * sin(3.1416 * clamp(life, 0., 1.)); stretch = 2.7; }
    else alpha *= .6 * sin(3.1416 * clamp(life, 0., 1.));
    // The letters stay clear.
    vec2 q = (view.xy - (viewMatrix * vec4(r1.xyz, 1.)).xy) / vec2(r0.z + .05, r1.w * .55);
    alpha *= 1. - .8 * exp(-pow(dot(q, q), 1.5));
  } else if (!home && form > 0.) {
    // Into the strokes: a grain becomes a fine bright point of a letter, then the letter itself takes over.
    size = mix(size, .055, smoothstep(0., .5, form)); alpha *= mix(1., 1.7, form) * (1. - smoothstep(.72, 1., form)); stretch = mix(stretch, 1., form);
  } else if (home && r2.z < .09) { float k = smoothstep(0., .09, r2.z); size = mix(.05, size, k); alpha *= mix(1.7, 1., k); }
  if (role == DUST) vTone.rgb = mix(vec3(.42, .38, .30), tFold, .35);
  else vTone.rgb = heat > .5 ? mix(tBody, tFold, heat * 2. - 1.) : mix(tEdge, tBody, .35 + heat * 1.3);
  if (role == MOTE) vTone.rgb = tCore;
  size = max(size, 1.15 / ppm);
  vTone.a = alpha * r3.x * (role == MOTE ? 1. : many * inversesqrt(stretch) * 1.12);
  view.xy += (along * position.x * stretch + vec2(-along.y, along.x) * position.y) * 2. * size;${near(2.4)}
}`;
export const GRAIN_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
in vec4 vTone;
in float vHard;
out vec4 ink;
void main() {
  float d = dot(vUv, vUv);
  if (d > 1.) discard;
  float g = exp(-3.6 * d) * (1. - d), a = mix(g, g * g, vHard) * vTone.a;
  ink = linearToOutputTexel(vec4(vTone.rgb, 1.));
  // Half covering, half adding: where grains lie thick the light climbs to white, where they thin the stone shows.
  ink = vec4(ink.rgb * a * 1.35, a * .72);
}`;

/** Kinds of card. Below 0 is a plain soft light. */
export const CARD_VERTEX = /* glsl */ `
in vec4 place;    // xyz, roll
in vec4 shape;    // half length, half height, first frame, frame
in vec4 light;    // alpha, heat, mirror, erosion
in float lean;    // metres nearer per metre along the card: a flight comes towards the eye or leaves it
out vec2 vUv;
out vec3 vLight;
out vec4 vFrame;
void main() {
  vec4 view = viewMatrix * vec4(place.xyz, 1.);
  float c = cos(place.w), s = sin(place.w);
  vec2 q = position.xy * 2. * shape.xy * vec2(1., light.z);
  view.xyz += vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.x * lean);
  vUv = position.xy * 2.;
  vLight = vec3(light.xy, light.w);
  vFrame = vec4(shape.z, shape.w, shape.xy);${near(3.2)}
}`;
export const cardFragment = (book: { cols: number; rows: number }) => /* glsl */ `
precision highp float;
uniform sampler2D smokeMap, flowMap;
uniform vec3 tEdge, tBody, tFold, tCore;
in vec2 vUv;
in vec3 vLight;
in vec4 vFrame;
out vec4 ink;
const vec2 GRID = vec2(${book.cols}., ${book.rows}.);
vec2 at(float f, vec2 uv) { return (vec2(mod(f, GRID.x), floor(f / GRID.x)) + clamp(uv, .012, .988)) / GRID; }
void main() {
  float a, thick;
  if (vFrame.x < 0.) {
    float d = dot(vUv, vUv);
    thick = exp(-4.2 * d) * max(0., 1. - d);
    a = thick * vLight.x;
    vec3 tone = mix(tBody, tCore, clamp(vLight.y * thick * 1.3, 0., 1.));
    ink = linearToOutputTexel(vec4(tone, 1.));
    ink = vec4(ink.rgb * a, a * .35);
    return;
  }
  // Two frames, each pushed along its own motion towards this moment: smoke flows, it never cross-fades.
  vec2 uv = vUv * .5 + .5;
  float f = vFrame.x + floor(vFrame.y), k = fract(vFrame.y);
  vec2 go = (texture(flowMap, at(f, uv)).rg - .50196) * 2. * FLOW_MAX;
  float now = texture(smokeMap, at(f, uv - go * k)).r, next = texture(smokeMap, at(f + 1., uv + go * (1. - k))).r;
  thick = mix(now, next, k);
  thick *= thick * TAU_MAX;
  // Thin places dissolve first.
  float body = 1. - exp(-thick * (4.2 + 4.6 * max(0., vLight.y - .5) + 14. * max(0., vLight.y - 1.))), gone = smoothstep(vLight.z, vLight.z + .30, body + .02);
  a = body * gone * vLight.x;
  float hot = clamp(vLight.y, 0., 1.);
  vec3 tone = mix(tEdge, tBody, smoothstep(.05, .45, body));
  tone = mix(tone, tFold, smoothstep(.40, .82 - .12 * hot, body));
  tone = mix(tone, tCore, smoothstep(.80 - .22 * hot, 1.0 - .08 * hot, body) * (.35 + .65 * hot));
  ink = linearToOutputTexel(vec4(tone, 1.));
  ink = vec4(ink.rgb * a, a * .84);
}`;
