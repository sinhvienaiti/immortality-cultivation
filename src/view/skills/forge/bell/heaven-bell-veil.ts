// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell-veil.ts sha256 eb411461ce0f @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise; in the game: the light on the stones has no front edge and keeps the metres of the skill; the depth step grows with the size).
/** The body of the great bell since round 10 (Claude, 24/12/2026): the owner's choice C, "màn vàng nóng chảy", made to live. A breath of gold skin, closed all round;
 * molten light falls from the crown in uneven sheets and the carving (clouds, waves, script, four great characters) stands out of it where it passes.
 * It floats and it turns: carving, lobes, falling gold and wounds go round with it (uTurn), while its oval and its lean are made for the eye and stay.
 * It builds itself: the gold runs down from the pearl and what it has passed is bell (uBuild). It dents and ripples under a blow, keeps the cracks of light, is
 * squeezed by a claw, pressed from above (uHit, uGrip, uPress, uWound). Its light can run back up into the pearl (uDrain). When it bursts, heaven-bell-shards.ts
 * takes over: the same wall, cut into solid pieces.
 * Bell metres; comments inside the shaders are written between stars only. */
import { finish } from "../finish";
import * as THREE from "three";
import { gameImages } from "../../../game-assets";
import { LIB, type Kit } from "../meteor/element-gather-kit";
import { ease, TAU } from "../light-skill-kit";
import { CRACK_GLSL } from "./heaven-bell-cracks";
import { SIGN } from "./heaven-bell-kit";
import { GOLD, READ } from "./heaven-bell-forms";
import { deep, LEAN, LIP, lobe, LOBES, PANEL, Side, TALL, WAVE } from "./heaven-bell-forms-shape";

export const BLOWS = 4, NAILS = 5;
const CARVING = ["heaven-bell/bell-closed-a.png", "heaven-bell/bell-closed-b.png", "heaven-bell/bell-closed-c.png"] as const;
/** A place on the wall as it was cast: round, upright, not yet turned. */
export const cast = (P: Side, a: number, s: number, h: number, out: THREE.Vector3) => { const n = P.n(s), y0 = P.Y(s), r = P.R(s) + n[0] * h; return out.set(Math.cos(a) * r, y0 + n[1] * h + WAVE * lobe(y0) * (.5 - .5 * Math.cos(LOBES * (a - Math.PI / 2))), Math.sin(a) * r); };
/** The same place as it stands: turned, drawn into the oval, leaned back. */
export const stand = (p: THREE.Vector3, turn: number) => { const c = Math.cos(turn), s = Math.sin(turn), x = c * p.x - s * p.z, z = s * p.x + c * p.z; return p.set(x, p.y, z * deep(p.y) - LEAN * p.y); };
/** The wall. aK: bearing 0…1, metres up the side, radius there. */
export function* veilWall(P: Side) {
  const N = 240, rows: number[] = []; for (let s = 0; s < P.long - .06; s += s < 1.2 ? .042 : s > 6.2 && s < 7.6 ? .050 : .080) rows.push(s); rows.push(P.long - .05);
  const pos: number[] = [], nor: number[] = [], tan: number[] = [], k: number[] = [], tri: number[] = [], p = new THREE.Vector3(), q = new THREE.Vector3(), o = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(), roll = (s: number) => s < .34 ? .12 * Math.sqrt(Math.max(0, 1 - ((s - .15) / .19) ** 2)) : 0;
  for (const s of rows) {
    yield;
    for (let i = 0; i <= N; i++) { const a = i / N * TAU, s1 = Math.min(P.long, s + .03), s0 = Math.max(0, s - .03); cast(P, a, s, roll(s), p); cast(P, a + .012, s, roll(s), q); cast(P, a - .012, s, roll(s), o); q.sub(o).normalize(); cast(P, a, s1, roll(s1), up); cast(P, a, s0, roll(s0), o); up.sub(o); n.crossVectors(up, q).normalize(); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); tan.push(q.x, q.y, q.z); k.push(i / N, s, P.R(s)); }
  }
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) { const v = j * (N + 1) + i, w = v + N + 1; tri.push(v, w, v + 1, v + 1, w, w + 1); }
  const g = new THREE.BufferGeometry(); for (const [name, src, size] of [["position", pos, 3], ["normal", nor, 3], ["aT", tan, 3], ["aK", k, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(src, size)); g.setIndex(tri); return g;
}

const VERT = /* glsl */ `
  precision highp sampler3D; attribute vec3 aT, aK; uniform vec2 uTip; /* thrown over: how far aside for every metre of height */ uniform float uTime, uGrip, uPress, uDrain, uTurn; /* how it has turned */ uniform vec4 uDent[${NAILS}]; /* where the nails of a hand press, as it stands; how deep */ uniform vec4 uHit[${BLOWS}]; uniform float uPow[${BLOWS}]; varying vec3 vP, vB, vN, vT, vV, vK;
  float oval(float y) { return 1. - (.08 + .18 * min(1., y / @TOP)); }
  mat3 turning() { float c = cos(uTurn), s = sin(uTurn); return mat3(c, 0., s, 0., 1., 0., -s, 0., c); }
  vec3 stand(vec3 p) { p = turning() * p; return vec3(p.x, p.y, p.z * oval(p.y) - @LEAN * p.y); }
  vec3 standN(vec3 n, vec3 p) { n = turning() * n; vec3 q = turning() * p; float d = oval(q.y); return vec3(n.x, n.y + (@LEAN + q.z * .18 / @TOP * step(q.y, @TOP)) / d * n.z, n.z / d); }
  void main() {
    vec3 p = position, n = normal, t = aT; vec3 out_ = normalize(vec3(normal.x, normal.y * .4, normal.z));
    for (int i = 0; i < ${BLOWS}; i++) { float age = uHit[i].w; if (age > 2.) continue; float d = distance(position, uHit[i].xyz), k = uPow[i], w = .8 + 1.4 * age, f = age * 12.; p += out_ * (k * .15 * sin((d - f) * 3.2) * exp(-pow((d - f) / w, 2.)) * exp(-age * 2.0) - k * 1.0 * exp(-d * d * .42) * exp(-age * 5.0) * cos(age * 21.)); }
    vec2 ax = p.xz; float a = atan(ax.y, ax.x) + uTurn; /* the claw stands still, the bell turns under it */
    if (uGrip > .002) { float at = exp(-pow((p.y - 5.5) / 1.5, 2.)), k = uGrip * at * .085; p.x -= ax.x * k; p.z -= ax.y * k; }
    p.y -= uPress * (.08 * p.y + .75 * smoothstep(4.8, 7.1, position.y)); p.xz += ax * uPress * (.05 + .09 * smoothstep(3., 0., p.y)) ; p.xz -= ax * uDrain * .035;
    n = standN(n, p); t = turning() * t; t.z = t.z * oval(p.y); p = stand(p); p.xz += uTip * p.y; vec3 heart = vec3(uTip.x * p.y, p.y, (uTip.y - @LEAN) * p.y), in_ = vec3(0.); for (int i = 0; i < ${NAILS}; i++) { float d = distance(p, uDent[i].xyz); in_ += (heart - p) * uDent[i].w * (exp(-d * d * 1.5) - .22 * exp(-pow((d - 1.35) / .45, 2.))); } p += in_ * .30;
    vec4 w = modelMatrix * vec4(p, 1.); vP = p; vB = position; vN = n; vT = t; vK = aK; vV = cameraPosition - w.xyz; vec4 v = viewMatrix * w; gl_Position = projectionMatrix * v; vec4 n4 = projectionMatrix * (v + vec4(0., 0., .9 * length(modelMatrix[0].xyz) / @SIZE, 0.)); gl_Position.z = n4.z / n4.w * gl_Position.w; }`;

const FRAG = CRACK_GLSL + /* glsl */ `
  varying vec3 vB;
  uniform float uFlow, uBuild, uDrain, uLit, uCrack, uBand; uniform vec4 uHit[${BLOWS}], uWound[3]; uniform float uCalm, uEdge; uniform float uPow[${BLOWS}];
  float soft4(vec2 p) { return textureLod(uNoise, p, 1.6).r; }
  /* A fall of golden light: sheets that thicken and thin round the bell, streaks drawn out along the fall, gusts that run down through them. */
  vec3 fall(vec2 p) {
    float T = uFlow, wob = .010 * sin(p.y * 1.7 + T * .7 + p.x * 25.13) + .004 * sin(p.y * 4.1 - T * 1.3 + p.x * 62.8), x = p.x + wob;
    float sheet = smoothstep(.40, .62, soft4(vec2(x * 5., p.y * .030 + T * .045)) * .62 + soft4(vec2(x * 11. + .4, p.y * .055 + T * .10)) * .38), high = smoothstep(4.6, 7.4, p.y); sheet = max(sheet, high * (.34 + .50 * smoothstep(.40, .58, soft4(vec2(x * 9. + .2, p.y * .04 + T * .06)))));
    float fine = soft4(vec2(x * 26., p.y * .10 + T * .34)), fine2 = textureLod(uNoise, vec2(x * 61. + .3, p.y * .16 + T * .62), .8).r, streak = smoothstep(.36, .74, fine * .60 + fine2 * .40), gust = smoothstep(.34, .72, soft4(vec2(x * 8. + .7, p.y * .17 + T * .38)));
    return vec3(sheet, streak, gust); }
  void main() {
    const float back = @BACK; vec3 V = normalize(vV), N = normalize(vN), T = normalize(vT), B = normalize(cross(T, N)); if (B.y < 0.) B = -B; vec3 Nf = dot(N, V) < 0. ? -N : N;
    float s = vK.y, x = vK.x, round_ = PI2 * vK.z; vec2 uv = vec2(x, s / LONG);
    /* ── how far it has been poured: tongues of gold run ahead, the wall fills behind them ── */
    float born = 1., hotFront = 0., carved = 1.; if (uBuild > -8.9) { float tongues = 1.5 * smoothstep(.36, .66, soft4(vec2(x * 7., .13))) + .8 * smoothstep(.38, .66, soft4(vec2(x * 17., .57))) + .10 * sin(x * 150.); tongues *= .30 + .70 * smoothstep(.2, 2.6, s); float g0 = s - uBuild + tongues - .6; if (g0 < 0.) discard; born = smoothstep(0., .10, g0) * mix(smoothstep(.36, .60, soft4(vec2(x * 17., .57)) + .10), 1., smoothstep(.2, 1.6, g0)); hotFront = exp(-g0 * 1.7) + .7 * exp(-g0 * .55); carved = smoothstep(.35, 2.1, g0); }
    vec3 ra = slopes(uv), rb = texture2D(uRelB, uv).rgb; float stay = cutAt(vec2(x, s), .5), raised = smoothstep(-.012, .014, stay) * carved;
    float face = clamp(dot(Nf, V), 0., 1.), edge = 1. - smoothstep(.05, .75, face);
    vec2 p = vec2(x + 1., s);
    vec3 w = fall(p); float mid_ = smoothstep(.55, 1., face) * smoothstep(5.6, 4.4, s) * (1. - back); /* thinnest where one looks straight through it: he shows as a shape within */
    w.x = max(w.x, clamp(hotFront, 0., 1.) * .9); float great = texture2D(uRelC, uv).g * smoothstep(1.75, 1.95, s) * smoothstep(5.4, 5.2, s) * carved; float body = w.x * mix(.55 + .75 * w.z, 1., .25), thin = w.x * w.y;
    vec2 sl = (ra.xy * 2. - 1.) * 1.05 * smoothstep(.34, .50, s) * carved; float ripple = (w.y - .5) * .5; vec3 n = normalize(T * (sl.x + ripple) + B * sl.y + Nf * sqrt(max(.05, 1. - min(.95, dot(sl, sl)))));
    float cav = mix(1., mix(.30, 1., smoothstep(.16, .60, rb.r)), carved), ridge = smoothstep(.56, .88, rb.r) * raised, rise = smoothstep(.08, .46, body);
    /* ── what wakes it: every blow sends a broad wave of light through it, brightest at its front ── */
    float wake = uLit, front = 0.; for (int i = 0; i < ${BLOWS}; i++) { float age = uHit[i].w; if (age < 2.2) { float d = distance(vB, uHit[i].xyz) + .7 * (soft4(vec2(x * 6., s * .15)) - .5), ro = age * 12., past = ro - d; wake += uPow[i] * smoothstep(0., 1.1, past) * exp(-max(0., past) / 3.6) * exp(-age * 1.1); front += uPow[i] * exp(-pow(past / (.38 + .5 * age), 2.)) * exp(-age * 3.6) + uPow[i] * exp(-d * d / (.7 + 8. * age)) * exp(-age * 9.) * 1.6; } }
    wake = min(wake, 1.3);
    /* ── its light runs back up into the pearl: dark below the line, a rush of it above ── */
    float line = uDrain * 13.5 - 2.2 + 1.4 * (soft4(vec2(x * 9., .31)) - .5), dark = smoothstep(line + .35, line - 1.1, s) * smoothstep(0., .06, uDrain), rush = (exp(-pow((s - line) / .75, 2.)) + .55 * smoothstep(line, line + 2., s)) * smoothstep(0., .22, uDrain);
    float L = (shine(n, V, cav, vP) * 1.15 + ridge * .42) * (.62 + .80 * w.z) + .15 + .70 * thin * thin * (.4 + w.z); L *= mix(1., .42, back) * feet(vP); L += .20 * raised * (1. - rise) + .34 * great * (1. - .5 * back); L += ridge * wake * .75 + front * (.35 + .5 * w.y + .4 * raised) + hotFront * (.75 - .25 * back) + rush * .55;
    float al = rise * mix(.05 + .46 * w.y * w.y, .92, max(raised * smoothstep(.12, .5, L), smoothstep(.45, .95, L))) * mix(1., mix(.50, .22, smoothstep(4.9, 6.2, s)), back) * outline(face); al *= mix(1., mix(.42, .92, raised), mid_); al = max(al, (.30 * raised + .42 * great) * mix(1., .42, back)); al = max(al, clamp(wake * raised * .55 + front * .55, 0., .85) * mix(1., .4, back));
    float mist = texture(uVol, vB * .24 + vec3(0., uFlow * .10, 0.)).r, rim = pow(edge, 2.2) * (.35 + 1.0 * smoothstep(.35, .65, mist)) * (.6 + .6 * w.y), asleep = ink_(stay, .017) * smoothstep(.45, .60, mist) * carved;
    vec3 veil = vec3(1.35, .56, .062) * .030 * (.5 + mist) + vec3(1.35, .56, .062) * w.x * w.y * (.10 + .16 * w.z + .25 * wake) * mix(1., .45, mid_) * mix(1., .4, back) + vec3(1.45, .62, .070) * rim * mix(.62, .16, back) * outline(face) * (1. + 1.1 * wake + .8 * front) + vec3(1.5, .70, .10) * asleep * (.09 + .5 * wake) * (1. - .6 * back);
    float lip = 1. - smoothstep(.31, .35, s); if (lip > 0.) { float run = soft4(vec2(x * 4. - uTime * .05, .31)) * .6 + soft4(vec2(x * 9. + uTime * .08, .77)) * .4; L = mix(L, shine(Nf, V, 1., vP) * 1.05 + .02 + .54 * smoothstep(.44, .64, run) + .5 * wake + .5 * front + hotFront * .6, lip); al = max(al, lip * .94); }
    /* behind each row of characters the carving steps back a little */ if (uBand > .01) { float y = vB.y + .42, band = 0.; @ROWS L *= 1. - .34 * min(1., band) * uBand * (1. - back) * (1. - front); }
    veil *= 1. - .93 * dark; L *= 1. - .86 * dark; al *= mix(1., .55, dark);
    vec3 c = gild(L) * al + veil * (1. - al); float cover = al + (1. - al) * clamp(veil.r * .42, 0., .5);
    /* ── cracks of light: they run out from where it was struck, and at last join up ── */
    vec4 split = vec4(0.); if (uCrack > .01) { float ran = 0.; vec3 jag = vB + .55 * (texture(uVol, vB * .41 + .2).rgb - .5) + .26 * (texture(uVol, vB * .97).gbr - .5); for (int i = 0; i < 3; i++) { vec4 q = uWound[i]; if (q.w > .01) ran = max(ran, smoothstep(q.w, q.w * .45, distance(vB, q.xyz) + 2.4 * (texture(uVol, vB * .09).r - .5))); }
      float k1 = abs(texture(uVol, jag * .115 + .13).r - .5), k2 = abs(texture(uVol, jag * .21 + .47).r - .5), big = smoothstep(.0145, .0025, k1), deep_ = max(big, .55 * smoothstep(.0095, .0020, k2)) * ran * mix(1., .45, back), halo = smoothstep(.050, .006, k1) * ran; vec3 lit = mix(vec3(1.9, .95, .20), vec3(2.4, 2.1, 1.35), big) * uCrack; split = vec4(lit, deep_); c = mix(c, lit, deep_ * .92); cover = max(cover, deep_ * .92); c += vec3(1.3, .50, .05) * halo * .16 * uCrack; }
    c *= born; cover *= born;
    vec3 o = c * uShow * uGain; cover *= uShow;
    /* While it only guards: no part of it outshines another, and its outline and its raised script stay drawn, as light on the edge of thin glass. */
    if (uCalm > .001) { o *= mix(1., min(1., .34 / max(o.r, .001)), uCalm); float brim = pow(edge, 1.5) * (.55 + .7 * mist) * outline(face) * mix(1., .26, back) * uCalm * born; o += (vec3(1.42, .80, .22) * .62 * brim + vec3(1.3, .72, .18) * .085 * raised * uCalm * born * mix(1., .3, back)) * uEdge; cover = max(cover, .42 * brim * uEdge); o = mix(o, split.rgb * .75, split.a * .9 * uCalm); cover = max(cover, split.a * .8 * uCalm); }
    /* ── round 15b: as it wears it cracks along the seams it will break on. A dark torn lip, one side of it catching the light, and the light of the inside between: brightest where it is widest ── */
    float px = .5 * length(fwidth(vB)); if (uRift > .001) { vec2 g1 = textureLod(uNoise, vec2(x * 7. + .3, s * .42), 0.).rg - .5, g2 = textureLod(uNoise, vec2(x * 29., s * 1.7 + .6), 0.).gr - .5, q = vec2(x + (g1.x * .26 + g2.x * .055) / max(round_, 1.), s + g1.y * .26 + g2.y * .055); vec3 rift = riftAt(q); if (rift.x > .001) {
      float d = rift.y, age = min(1., rift.z / 1.5), w = (.016 + .030 * age) * (.60 + .8 * textureLod(uNoise, vec2(x * 13. + .7, s * .8), 0.).b), core = rift.x * smoothstep(w + px, max(0., w - .6 * px), d) * min(1., .35 + w / px), lip = rift.x * smoothstep(w + .055 + .7 * px, w + .2 * px, d) * (1. - core);
      vec2 up = vec2(seamAt(q + vec2(.0016, 0.)) - seamAt(q - vec2(.0016, 0.)), seamAt(q + vec2(0., .026)) - seamAt(q - vec2(0., .026))); float lit = smoothstep(.1, .8, dot(up, vec2(-.45, .90)) / max(length(up), 1e-4)), k = mix(1., .40, back) * born, halo = rift.x * exp(-d / (.045 + .05 * age)) * (.10 + .16 * smoothstep(1., 2.2, uRift)) * uLeak, wide = smoothstep(.018, .040, w);
      o += vec3(1.25, .56, .10) * halo * k * mix(1.4, 1., uCalm) * (1. - .8 * dark); o = mix(o, vec3(.060, .030, .010), lip * k * mix(.62, .86, uCalm)); o += vec3(.62, .40, .13) * lip * lit * k * .45; cover = mix(cover, max(cover, .80), lip * k); float bright = smoothstep(.45, .95, uLeak); /* as it flickers it cools to amber, never to grey */ vec3 heart = mix(mix(vec3(.72, .30, .05), vec3(.88, .50, .13), bright), vec3(.90, .82, .56), wide * core * bright) * mix(1.5, 1., uCalm) * (.8 + .2 * uLeak) * (1. - .85 * dark); o = mix(o, heart, core * k); cover = max(cover, core * k * .92); } }
    gl_FragColor = vec4(o, cover);
  }`;

/** Under the floating lip: thin gold vapour that sinks from it and is gone before it reaches the court. aH: bearing, 0 at the lip … 1 below. */
function hem(P: Side): THREE.BufferGeometry { const N = 200, M = 6, pos: number[] = [], h: number[] = [], index: number[] = [], p = new THREE.Vector3(); for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { cast(P, i / N * TAU, .10, 0, p); const v = j / M; pos.push(p.x * (1 + .05 * v), p.y - v * 1.10, p.z * (1 + .05 * v)); h.push(i / N, v); } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, c = a + N + 1; index.push(a, c, a + 1, a + 1, c, c + 1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aH", new THREE.Float32BufferAttribute(h, 2)); g.setIndex(index); return g; }
const HEM_V = /* glsl */ `attribute vec2 aH; uniform float uTurn, uPress; varying vec2 vH; varying float vF; float oval(float y) { return 1. - (.08 + .18 * min(1., y / @TOP)); }
  void main() { float c = cos(uTurn), s = sin(uTurn); vec3 p = vec3(c * position.x - s * position.z, position.y, s * position.x + c * position.z); vec3 n = normalize(vec3(p.x, 0., p.z)); p.z = p.z * oval(max(0., p.y)) - @LEAN * p.y; vec4 w = modelMatrix * vec4(p, 1.); vH = aH; vF = dot(n, normalize(cameraPosition - w.xyz)); gl_Position = projectionMatrix * viewMatrix * w; }`;
const HEM_F = /* glsl */ `uniform float uHem, uGain, uShow; varying vec2 vH; varying float vF;
  void main() { float x = vH.x, v = vH.y, a = textureLod(uNoise, vec2(x * 5., v * .13 - uTime * .07), 3.).r * .62 + textureLod(uNoise, vec2(x * 13. + .4, v * .22 - uTime * .12), 2.).r * .38, veil = smoothstep(.36, .70, a), fall_ = pow(1. - v, 1.9) * smoothstep(0., .05, v); vec3 c = mix(vec3(1.35, .62, .10), vec3(1.5, 1.0, .40), veil * (1. - v)) * veil * fall_ * mix(.5, 1., smoothstep(-.4, .5, vF)) * .30; gl_FragColor = vec4(c * uHem * uGain * uShow, veil * fall_ * .06 * uHem * uShow); }`;
/** Its light on the stones: a soft glow under the lip that turns with the lobes, and the ring of light its toll sends out: broad, torn, with no edge. */
const FLOOR_F = /* glsl */ `uniform float uGlow, uRing, uRingK, uSoft, uTurn, uGain, uShow, uWarm; uniform vec2 uWarmAt; varying vec2 vQ;
  void main() { vec2 q = vQ; q.y /= .92; float r = length(q), a = atan(q.y, q.x), lobes = .5 + .5 * cos(8. * (a - uTurn - 1.5708)), n = texture2D(uNoise, vQ * .045 + .5).r, n2 = textureLod(uNoise, vec2((a - uTurn) / 6.2831853 * 3., r * .06), 2.).g, stone = .82 + .30 * texture2D(uNoise, vQ * .31).r;
    float edge_ = 4.42 + .16 * lobes, rim = exp(-pow((r - edge_) / (r < edge_ ? 1.3 : .75), 2.)) * (.5 + .7 * smoothstep(.35, .65, n2)) * .62 + exp(-pow((r - edge_) / .24, 2.)) * (.35 + .9 * lobes * smoothstep(.34, .60, n2)) * 1.15, in_ = exp(-r * r / 8.) * .22; /* the lip mirrored in the stones: that it floats is seen by the gap */ vec3 c = vec3(1.25, .58, .085) * (rim + in_) * uGlow * .44;
    /* the ring: a bright torn edge that wavers as it runs, a faint skirt behind it: light on stone, not paint */
    float w = r - uRing + 1.5 * (n2 - .5) + .8 * (n - .5), torn = smoothstep(.30, .62, n2 * .6 + n * .4), core = exp(-pow(w / (w > 0. ? .10 : .26), 2.)) * torn, skirt = w < 0. ? exp(w / 1.25) : exp(-w * w / .05); c += (vec3(2.6, 1.55, .46) * core * (1. - uSoft) + vec3(1.05, .36, .025) * skirt * (.35 + .65 * torn) * .42 * (1. - uSoft) + vec3(1.30, .80, .26) * uSoft * (w > 0. ? exp(-w * w / 1.1) : .72 * exp(w / 1.5) + .28 * exp(w / 5.)) * (.62 + .50 * torn)) * uRingK; /* uSoft: a broad breath of light with no edge, for the last beat */ vec2 g = vQ - uWarmAt; c += vec3(1.2, .55, .10) * (exp(-dot(g, g) / 14.) + .5 * exp(-dot(g, g) / 60.)) * (.7 + .5 * n) * uWarm;
    gl_FragColor = vec4(c * stone * uGain * uShow, 0.); }`;

/** Wall, vapour and light on the court. The pearl over it: heaven-bell-pearl.ts. */
export class Veil {
  readonly group = new THREE.Group(); readonly side = new Side(); readonly triangles: number;
  readonly hits = Array.from({ length: BLOWS }, () => new THREE.Vector4(0, 0, 0, 99)); readonly power = new Float32Array(BLOWS); readonly dents = Array.from({ length: NAILS }, () => new THREE.Vector4(0, 0, 0, 0)); readonly wounds = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0));
  readonly u: Record<string, THREE.IUniform>; private readonly walls: THREE.Mesh[]; private readonly hem: THREE.Mesh; readonly floor: THREE.Mesh;
  constructor(parent: THREE.Object3D, kit: Kit, marks: { value: THREE.Texture | null }, rows: readonly number[], prepared?: THREE.BufferGeometry) {
    const P = this.side, f = (x: number) => x.toFixed(4); this.group.name = "bell-veil"; this.group.visible = false; parent.add(this.group);
    this.u = { /* how much of the court the floor light covers: only its edge while the bell stands */ uReach: { value: 1 }, uCalm: { value: 0 }, uEdge: { value: 1 }, uRamp: { value: kit.tone.ramp }, uNoise: kit.tone.grain, uVol: kit.vol, uTime: kit.tone.time, uMarks: marks, uRelA: { value: null }, uRelB: { value: null }, uRelC: { value: null }, uGain: { value: 1 }, uShow: { value: 1 }, uHot: { value: 0 }, uCap: { value: new THREE.Vector2(1.55, .50) }, uTurn: { value: 0 }, uHem: { value: 0 }, uGlow: { value: 0 }, uRing: { value: 0 }, uRingK: { value: 0 }, uSoft: { value: 0 }, uBand: { value: 0 }, uWarm: { value: 0 }, uWarmAt: { value: new THREE.Vector2() },
      uFlow: { value: 0 }, uBuild: { value: -9 }, uDrain: { value: 0 }, uLit: { value: 0 }, uCrack: { value: 0 }, uSeam: { value: null }, uWhen: { value: null }, uRift: { value: 0 }, uLeak: { value: 1 }, uGrip: { value: 0 }, uPress: { value: 0 }, uTip: { value: new THREE.Vector2() }, uHit: { value: this.hits }, uPow: { value: this.power }, uWound: { value: this.wounds }, uDent: { value: this.dents } };
    const fill = (t: string) => t.replaceAll("@ROWS", rows.map(y => `band += exp(-pow((y - ${f(y)}) / .26, 2.));`).join(" ")).replaceAll("@LONG", f(P.long)).replaceAll("@PANEL", f(PANEL.s)).replaceAll("@LIP", f(LIP)).replaceAll("@TOP", f(TALL)).replaceAll("@LEAN", f(LEAN)).replaceAll("@SIZE", "1.16"), over = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: this.u } as const, g = prepared ?? finish(veilWall(P));
    this.walls = [THREE.BackSide, THREE.FrontSide].map((side, i) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...over, side, depthWrite: false, vertexShader: fill(VERT), fragmentShader: fill(LIB + SIGN + GOLD + READ + FRAG).replaceAll("@BACK", i ? "0." : "1.") })); m.renderOrder = i ? 10 : 7; m.name = "bell-veil-" + (i ? "front" : "back"); m.frustumCulled = false; this.group.add(m); return m; });
    this.hem = new THREE.Mesh(hem(P), new THREE.ShaderMaterial({ ...over, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, vertexShader: fill(HEM_V), fragmentShader: LIB + HEM_F })); this.hem.renderOrder = 9; this.hem.name = "bell-vapour"; this.hem.frustumCulled = false; this.group.add(this.hem);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(52, 50).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...over, depthWrite: false, depthTest: false, vertexShader: "uniform float uReach; varying vec2 vQ; void main() { vQ = position.xz * uReach; vec4 w = modelMatrix * vec4(vQ.x, position.y, vQ.y, 1.); gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: LIB + FLOOR_F })); this.floor.renderOrder = 3; this.floor.name = "bell-floor-light"; this.floor.frustumCulled = this.floor.visible = false; parent.add(this.floor);
    this.triangles = g.index!.count / 3;
  }
  async load(files: string, upload: (t: THREE.Texture) => void) { await Promise.all(CARVING.map((file, i) => gameImages.loadAsync(files + file).then(t => { t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; upload(t); this.u[["uRelA", "uRelB", "uRelC"][i]!]!.value = t; }))); }
  /** Radius of the wall at a height, world metres. */
  radius(y: number, size: number) { return this.side.R(this.side.at(Math.max(0, Math.min(TALL, y / size)))) * size; }
  /** The same place on the body as it was cast, whatever way it is turned now: wounds stay where they were made. */
  body(bearing: number, y: number, turn: number, out: THREE.Vector3 | THREE.Vector4) { const h = Math.max(0, Math.min(TALL, y)), r = this.side.R(this.side.at(h)), a = bearing - turn; out.x = Math.cos(a) * r; out.y = h; out.z = Math.sin(a) * r; return out; }
  /** A place on the wall in the bell's own metres. */
  spot(bearing: number, y: number, out: THREE.Vector3 | THREE.Vector4) { const h = Math.max(0, Math.min(TALL, y)), r = this.side.R(this.side.at(h)); out.x = Math.cos(bearing) * r; out.y = h; out.z = Math.sin(bearing) * r * deep(h) - LEAN * h; return out; }
  /** Bell metres, unleaned, to the world. */
  world(at: THREE.Vector3, size: number, x: number, y: number, z: number, out: THREE.Vector3) { return out.set(at.x + x * size, at.y + y * size, at.z + (z - LEAN * y) * size); }
  show(on: boolean, whole: boolean, at: THREE.Vector3, size: number) { this.group.visible = this.floor.visible = on; this.group.position.copy(at); this.group.scale.setScalar(size); this.floor.position.set(at.x, .045, at.z); const u = this.u; for (const m of this.walls) m.visible = on && whole && ((u.uBuild!.value as number) < 11.3); this.hem.visible = on && (u.uHem!.value as number) > .003; this.floor.visible = on && ((u.uGlow!.value as number) + (u.uRingK!.value as number) + (u.uWarm!.value as number)) > .003; }
  hide() { this.group.visible = this.floor.visible = false; void ease; }
}
