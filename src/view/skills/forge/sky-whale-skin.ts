// Source: captures/tu-tien/kunpeng-water/r3-steady-src/sky-whale-skin.ts sha256 eaa9de41b1c2 @24/12/2026
/** The Sky Whale's material: one shader for all of it (sapphire back, pearl belly, constellations and old script that light with the heart, jade rims,
 * a little gold), and the vertex work that bends the form along the swimming spine, beats the fins and moves the jaw. Solid, not see-through. */
import * as THREE from "three";
import { ARM, BALEEN, CORAL, EYE, FIN, FLUKE, GILT, HIDE, HINGE, JAW, JEWEL, LID, LONG, MAIN, PLATE, SECOND, THIRD, UNDER, VEIL } from "./sky-whale-form";

/** Stations of the spine: 80 steps to the tail, the rest hang on the way it has come. */
export const STEPS = 80, STATIONS = 116;
const is = (k: number) => `abs(kind-${k}.)<.5`;

export const VERT = /* glsl */`
  attribute vec4 aKind, aFin; // kind, u, v, aux · across, back, thickness, how it moves
  uniform sampler2D uSpine; uniform float uTime, uScale, uReach, uFold, uJaw, uStyle, uSeed, uBack; uniform vec4 uFlap; uniform vec2 uFlick, uLook; uniform vec3 uSway; // uFlap: phase, strength, lift, lag of the roll
  varying vec3 vN, vE, vR; varying vec4 vK;
  vec3 row(float z, int r) { float i = clamp(z / ${LONG.toFixed(1)} * ${STEPS}., 0., ${STATIONS - 1}.001 - .01); int a = int(i); return mix(texelFetch(uSpine, ivec2(a, r), 0).xyz, texelFetch(uSpine, ivec2(a + 1, r), 0).xyz, i - float(a)); }
  void main() {
    vec3 q = position, n = normal, p, S, U, F; float kind = aKind.x, set = aFin.w, z = position.z, sc = uScale;
    if (set > .5) {
      // ── Fins: rays laid out flat, then bent in an arc; the beat starts in the shoulder and runs out to the tips. ──
      float side = sign(position.x + .0001), b = aKind.y, great = step(set, 2.5), under = step(1.5, set) * step(set, 2.5), rest = set - 2.; if (set > 4.5) side = sign(aKind.w);
      p = row(z, 0); S = normalize(row(great > .5 ? 6.0 : z, 1)); U = normalize(row(great > .5 ? 6.0 : z, 2)); F = normalize(row(great > .5 ? 6.0 : z, 3));
      p += (normalize(row(z, 1)) * q.x + normalize(row(z, 2)) * q.y) * sc; vec3 O = S * side, B = -F;
      if (set > ${FLUKE - .5}) {
        // Flukes: the stem leads, the blade follows, the tips last.
        float psi = .42 * uFlick.x + .60 * uFlick.y * (.35 + .65 * b) + .30 * uFlick.y * b * b; vec3 Bk = normalize(B * cos(psi) + U * sin(psi)); p += (O * aFin.x + Bk * aFin.y + U * (-.05 * aFin.x - .16 * b * b * uFlick.x)) * sc;
        n = normalize(U * cos(psi) - B * sin(psi) + O * .10 * b);
      } else {
        float lag = great > .5 ? under * .22 : .75 + .55 * rest, amp = uFlap.y * (great > .5 ? 1. - .15 * under : .62), lift = great > .5 ? uFlap.z + uFlap.w * side : -.22 + uFlap.w * .4 * side, fold = uFold * (great > .5 ? 1. : .55), k0 = great > .5 ? uReach * mix(1., mix(1., .80, uStyle), under) : sc;
        float l = aFin.x * cos(fold) - aFin.y * sin(fold), k = aFin.y * cos(fold) + aFin.x * sin(fold); l = max(l, aFin.x * .12); float x = 0., y = 0., phi = 0.;
        for (int m = 0; m < 6; m++) { float t = (float(m) + .5) / 6. * b; phi = lift + amp * sin(uFlap.x - lag - 1.75 * t) * (.32 + .68 * t) - .10 * t; x += cos(phi) * l / 6.; y += sin(phi) * l / 6.; }
        phi = lift + amp * sin(uFlap.x - lag - 1.75 * b) * (.32 + .68 * b) - .10 * b;
        // The hind edge is soft: it comes after, and the sail fills with the wind.
        float a = kind < ${FIN}.5 ? aKind.z : 0., late = cos(uFlap.x - lag - 1.75 * b - .5) * amp, slack = b * a; y += -k * late * .55 * b + .075 * sin(3.14159 * a) * b * (.55 - late) + .016 * sin(uTime * 5.2 + a * 9. + b * 5. + uSeed) * slack;
        vec3 N = normalize(U * cos(phi) - O * sin(phi) + B * late * .5 * b); p += (O * x + U * y + B * k) * k0 + U * under * mix(-.22 - 1.25 * b, .12 + .5 * b, uStyle) * sc; n = N;
        if (kind > ${ARM}. - .5) { p += (B * (normal.x + normal.z) + N * normal.y) * sc * (1. - .45 * uFold * b); float sn = sign(normal.y) * sqrt(max(0., 1. - aKind.z * aKind.z)); n = normalize(B * aKind.z * mix(.42, .9, min(1., b * 3.)) * (aKind.z > 0. ? .35 : 1.) + N * sn); }
      }
    } else {
      // The mouth: the jaw falls on its hinge and pulls the grooved throat with it, the head lifts a little.
      float head = 1. - smoothstep(3.6, 6.2, z), an = set < -.5 && set > -1.5 ? uJaw * aFin.x : -.24 * uJaw * head; if (kind > ${VEIL}. - .5 && kind < ${VEIL}.5 && aKind.w < 1.9) an = -.24 * uJaw * head;
      if (abs(an) > .001) { vec2 h = q.yz - vec2(${HINGE[0].toFixed(2)}, ${HINGE[1].toFixed(2)}); float c = cos(an), s = sin(an); q.yz = vec2(h.x * c + h.y * s, h.y * c - h.x * s) + vec2(${HINGE[0].toFixed(2)}, ${HINGE[1].toFixed(2)}); n.yz = vec2(n.y * c + n.z * s, n.z * c - n.y * s); }
      // A breath, and the head that looks into the turn before the body goes.
      q.xy *= 1. + .022 * sin(uTime * 1.7 + uSeed - z * .3) * smoothstep(4., 6.5, z) * smoothstep(12., 8., z); float arm = max(0., 5.0 - q.z) * head; q.x += uLook.x * arm; q.y += uLook.y * arm;
      if (set < -1.5) { float w = uTime * 2.7 + aFin.y * 2. - aKind.y * 4.2 + uSeed; q.x += aFin.x * .46 * sin(w); q.y += aFin.x * .34 * cos(w * .83 + 1.); }
      z = q.z; p = row(z, 0); S = normalize(row(z, 1)); U = normalize(row(z, 2)); F = normalize(row(z, 3));
      // The skull is one bone.
      float hard = .8 * smoothstep(5.4, 3.6, z); if (hard > 0. || z < 0.) { vec3 c4 = row(4.6, 0), f4 = normalize(row(4.6, 3)); p = mix(p + F * max(0., -z) * sc, c4 + f4 * (4.6 - z) * sc, hard); F = normalize(mix(F, f4, hard)); S = normalize(mix(S, normalize(row(4.6, 1)), hard)); U = normalize(mix(U, normalize(row(4.6, 2)), hard)); }
      p += (S * q.x + U * q.y) * sc; if (set < -1.5) p += uSway * aFin.x * aFin.x * sc; n = S * n.x + U * n.y - F * n.z;
    }
    vec4 e = modelViewMatrix * vec4(p, 1.); vN = normalMatrix * n; vE = -e.xyz; vR = position; vK = aKind; gl_Position = projectionMatrix * e;
    // The great one passes in front of the young ones, they never come through its fins.
    if (uBack > 0.) { e.z += uBack; vec4 b = projectionMatrix * e; gl_Position.z = b.z / b.w * gl_Position.w; }
  }`;

export const FRAG = /* glsl */`
  uniform sampler2D uNoise, uMarks; uniform vec3 uRamp[5]; uniform vec3 uJade, uGold, uPearl, uIris, uSilk, uBlush, uFluke, uCoral; uniform float uTime, uGain, uCool, uEmerge, uSink, uStyle, uRays, uSeed, uJaw, uPx; uniform vec2 uLook;
  varying vec3 vN, vE, vR; varying vec4 vK;
  vec3 qi(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
  float bell(float x) { return exp(-x * x); }
  float hash(float x) { return fract(sin(311.7 + x * 127.1) * 43758.5453); }
  // The heart: two beats, and a wave of light that leaves it for the nose, the fins and the tail.
  float pulse(float far) { float t = fract(uTime * .62 + uSeed * .13 - far * .055); return bell((t - .10) / .075) + .62 * bell((t - .27) / .085); }
  void main() {
    float kind = vK.x, u = vK.y, v = vK.z, aux = vK.w, z = vR.z, av = abs(v);
    vec3 X = dFdx(vE), Y = dFdy(vE), N0 = normalize(vN), e = normalize(vE); bool back = dot(N0, e) < 0.; if (back) N0 = -N0;
    float h = 0., ridge = 0., edge0 = 0., lim = 1., q = 0., far = abs(z - 5.2), stem = 0., vane = 0.; vec3 g = texture2D(uNoise, vec2(z * .085 + uSeed, v * .52)).rgb, fine = texture2D(uNoise, vec2(z * .31, v * 1.9 + uSeed)).rgb;
    bool hide = ${is(HIDE)}, jaw = ${is(JAW)}, fin = ${is(FIN)};
    // ── Relief ──
    if (hide || jaw) h = (.007 * (fine.r - .5) + .022 * (g.r - .5) + .006 * fine.b * smoothstep(.62, .40, av)) * smoothstep(.0, .9, z) + (.011 * (texture2D(uNoise, vec2(z * .50, v * 6.5 + uSeed)).r - .5) + .006 * (texture2D(uNoise, vec2(z * 1.9, v * 8.)).b - .5)) * smoothstep(.2, 1.6, z) - (jaw ? 0. : .020 * smoothstep(.72, .9, g.g) * smoothstep(.55, .3, av));
    else if (fin) {
      float set = abs(aux), b = u, a = v, great = step(set, 2.5); far = 1. + b * (great > .5 ? 9. : 4.) + (great > .5 ? 0. : z - 5.); float n = set > ${FLUKE - .5} ? 9. : great > .5 ? uRays * (set > 1.5 ? .72 : 1.) : 6.;
      vec3 w = texture2D(uNoise, vec2(a * 2.6 + set * .3, b * .55 - uTime * .035 + uSeed)).rgb, t = texture2D(uNoise, vec2(a * 6.5 + aux, b * 1.6 + uSeed)).rgb;
      if (uStyle < .5 || set > ${FLUKE - .5}) {
        // Sail: bone rays, skin between them, a torn hem with the rays running out of it.
        float r = a * n; q = abs(fract(r + .5) - .5); float wr = set > ${FLUKE - .5} ? .15 : .085 / (.22 + b); ridge = bell(q / wr) * smoothstep(1.15, .7, b); stem = bell(q / (wr * .42));
        lim = set > ${FLUKE - .5} ? 1.2 : mix(1.11 - .05 * hash(floor(r + .5) + set), .87, smoothstep(.02, .30, q)) + .15 * (t.r - .5) + .05 * (w.b - .5); if (b > lim) discard; if (t.b < (b - .70) * .80 * step(.10, q) && set < ${FLUKE - .5}) discard;
        edge0 = smoothstep(lim - .045, lim - .004, b) + .42 * smoothstep(lim - .20, lim, b) * smoothstep(.42, .70, t.g * .6 + w.b * .5); if (set > ${FLUKE - .5}) edge0 = max(smoothstep(.90, 1., a + .05 * (t.r - .5)), .8 * smoothstep(.08, .0, a)) * .9 + smoothstep(.86, 1., b) * .5; h = ridge * .085 - .05 * sin(3.14159 * fract(r)) * b + .020 * (w.r - .5) + .018 * sin(r * 31.4) * b * (1. - ridge);
      } else {
        // Feathered rays: closed coverts over the arm, then long blades that part and come to points.
        float r = a * n * 1.35, id = floor(r), f = fract(r) - .5, start = .20 + .05 * hash(id), top = 1.10 - .10 * hash(id * 3.1 + set), k = clamp((b - start) / (top - start), 0., 1.); if (b > top) discard; f += .10 * sin(k * 3.) ; float hw = .60 * pow(max(0., 1. - pow(k, 2.6)), .62) + .004; if (abs(f) > hw && b > start) discard;
        vane = f / max(hw, .02); stem = bell(f / (.055 + .03 * (1. - k))); edge0 = smoothstep(.62, 1., abs(vane)) * smoothstep(.02, .25, k) + smoothstep(.86, 1., k); ridge = stem; float barb = sin((b * 150. - abs(f) * 34.)); h = .055 * (1. - vane * vane) + .06 * stem + .006 * barb + .07 * f; q = abs(f); lim = top;
        if (b < start + .02) edge0 = .25 * smoothstep(start - .05, start, b);
      }
    } else if (${is(CORAL)}) h = v * .03; else if (${is(ARM)}) h = .020 * (fine.r - .5) + .012 * sin(u * 120.) * smoothstep(.2, .5, u); else if (${is(PLATE)}) h = .02 * sin(av * 22.);
    // Stands the surface up by that height, from its own slope on the screen.
    float k0 = smoothstep(.10, .02, length(X) ); { vec3 a = cross(Y, N0), b = cross(N0, X); float det = dot(X, a); vec3 gr = (det < 0. ? -1. : 1.) * (dFdx(h) * a + dFdy(h) * b); if (!(${is(EYE)}) && !(${is(JEWEL)})) N0 = normalize(abs(det) * N0 + clamp(.55 + .45 * k0, 0., 1.) * gr); }
    vec3 n = N0; float face = clamp(dot(n, e), 0., 1.), rim = pow(1. - face, 2.7), key = clamp(dot(n, vec3(-.421, .661, .621)) * .64 + .36, 0., 1.), form = key * key * (3. - 2. * key), hv = clamp(dot(n, normalize(vec3(-.421, .661, .621) + e)), 0., 1.), beat = pulse(far);
    // Light from the water under it.
    float bounce = clamp(-n.y * .55 - n.z * .30 + .25, 0., 1.); vec3 c = vec3(0.), glow = vec3(0.); float shine = 0., alpha = 1., halo = .45, body = .020 + .345 * form * (.55 + .45 * form);
    if (hide || jaw) {
      vec4 m = texture2D(uMarks, vec2(z / ${LONG.toFixed(1)}, v * .5 + .5)); if (jaw) m = vec4(0., 0., 0., m.a * step(.55, av)); float belly = smoothstep(.50, .70, av + .16 * (g.r - .5) + .05 * (fine.r - .5)) * smoothstep(-.2, 1.4, z), cloud = g.r * .7 + fine.r * .3;
      float l = .020 + .345 * form * (.55 + .45 * form) + .12 * (cloud - .5) * (.3 + form) + (hide ? clamp(u * .055, -.10, .10) : 0.); c = qi(l) * mix(vec3(1.), vec3(.70, 1.5, 1.05), .30 * smoothstep(.55, .8, g.b)); c += uJade * .035 * form * smoothstep(.28, .50, av);
      // Pale freckles in rows, thick where the back turns into the belly.
      c = mix(c, uPearl * (.18 + .62 * form), m.a * (.42 + .40 * smoothstep(.2, .5, av)) * (1. - belly)); vec3 pearl = uPearl * (.10 + .80 * form) + vec3(.02, .16, .24) * bounce + uJade * .10 * (1. - form); c = mix(c, pearl, belly * .92);
      if (jaw) { c *= mix(1., .30 + .70 * smoothstep(-.95, .25, u), smoothstep(.56, .66, av)); if (av < .455) { float deep = smoothstep(.2, 3.4, z); c = mix(vec3(.05, .012, .040) * (.4 + .6 * form), vec3(.0, .004, .012), deep) + uJade * .55 * deep * deep * uJaw * (.6 + .4 * beat); rim *= .1; } }
      if (hide && z < 6.) {
        float edge = .215 * smoothstep(-.1, .7, z) * (1. - .62 * smoothstep(2.5, 4.5, z)) + .022 * sin(z * 4.6 + .4) * smoothstep(.6, 1.4, z), in0 = edge * smoothstep(5.0, 4.4, z) - av + .010 * (fine.r - .5), brow = .034 * smoothstep(2.5, 3.2, z) * smoothstep(5.9, 4.4, z) - abs(av - .243 - .014 * sin(z * 2.)), on1 = max(smoothstep(-.004, .008, in0) * step(z, 5.), smoothstep(-.004, .008, brow));
        vec3 moon = mix(vec3(.10, .34, .62) * (.10 + .5 * form), mix(uPearl, vec3(1.08, .98, .84), .55 * form) * (.92 + .20 * (fine.r - .5)), clamp(.08 + 1.06 * form * (.84 + .26 * g.r) + .16 * (fine.b - .5) * form, 0., 1.)) * (.34 + .70 * form); c = mix(c, moon, on1 * .93); c = mix(c, uGold * (.12 + .80 * form), .85 * max(bell(in0 / .0065) * step(z, 4.9) * smoothstep(.10, .5, z), .7 * bell(brow / .005) * step(.02, on1 + bell(brow / .01)))); m.r *= 1. - on1; m.g *= 1. - .6 * on1;
      }
      // Old scars, thin and pale.
      { float s0 = texture2D(uNoise, vec2(z * .23 + v * .9 + uSeed, v * .8 - z * .11)).g; c = mix(c, c * 1.5 + uPearl * .035, smoothstep(.90, .97, s0) * smoothstep(1.2, 2.4, z) * .7); }
      // The mouth line and the folds round it.
      float lip = z < 4.6 ? bell((av - (jaw ? .490 : .508)) / .016) * smoothstep(4.6, 4.0, z) : 0.; c *= 1. - .88 * lip; float gild = (jaw ? bell((av - .545) / .0075) * smoothstep(4.3, 3.4, z) : 0.) * smoothstep(.02, .3, z); c = mix(c, uGold * (.18 + .75 * form), gild * .8);
      if (hide) { vec2 o = vec2((z - 3.60) / .62, (av - .345) / .090); c *= 1. - .62 * exp(-dot(o, o) * 1.1); c *= 1. - .5 * smoothstep(-.35, -1.1, u) * step(z, 3.7) * step(av, .09); }
      float on = (.30 + 1.5 * beat) * (1. - .55 * belly); glow = vec3(.22, .95, 1.25) * m.r * on * .85 + vec3(.75, 1.5, 1.75) * m.g * (.45 + 1.7 * beat) + uGold * 1.15 * m.b * (.32 + 1.15 * beat);
      shine = .55 * smoothstep(.38, .72, fine.b * .6 + g.r * .4); halo = .30;
      // Wet: a film of light that slides back over the hide.
      vec3 s1 = texture2D(uNoise, vec2(z * .16 - uTime * .22, v * .9 + uTime * .03)).rgb; float net = smoothstep(.055, .0, abs(s1.g * .6 + fine.b * .4 - .5)); c += vec3(.03, .13, .34) * net * form * .20 * (1. - .5 * belly) * (jaw ? step(.5, av) : 1.); float slide = clamp(dot(n, normalize(vec3(-.30 + .5 * (s1.r - .5), .52, .80 + .4 * (s1.b - .5)))), 0., 1.); c += vec3(.55, .90, 1.1) * pow(slide, 60.) * .34 * smoothstep(.35, .65, fine.r);
    } else if (fin) {
      float b = u, set = abs(aux), under = step(1.5, set) * step(set, 2.5), hem = edge0, thin = smoothstep(.12, .95, b); vec3 w = texture2D(uNoise, vec2(v * 3.4 + aux, b * .42 - uTime * .05 + uSeed)).rgb;
      if (set > ${FLUKE - .5}) thin = .55 * smoothstep(.1, 1., b) + .35 * v;
      float fib = texture2D(uNoise, vec2(v * 15. + aux, b * .8 + uSeed)).b, turnK = fract(face * .75 + b * .9 + .55 * w.r + uTime * .02), grown = smoothstep(.05, .36, b + .10 * (w.r - .5)); vec3 deep = qi(body + .05 * w.r);
      // Great fins: silk of mother-of-pearl on gold bones, dawn at the hem.
      vec3 iris = mix(mix(uSilk, uBlush * .80 + .12, smoothstep(.15, .45, turnK)), mix(uGold * .62 + .20, uSilk, smoothstep(.62, .95, turnK)), smoothstep(.45, .62, turnK)), silk = mix(uSilk, iris, .22); float lit = (.060 + 1.02 * form) * (.66 + .46 * w.r) * (.76 + .48 * fib);
      float dawn = smoothstep(.50, 1.02, b + .16 * (w.b - .5)); silk = mix(silk, vec3(1.10, .94, .80), .85 * smoothstep(.28, .64, b + .14 * (w.b - .5))); silk = mix(silk, uBlush, dawn * .90) * lit; silk = mix(silk, silk * vec3(.62, .52, .80), under * .75); c = mix(deep, silk, grown);
      // Skin of the sail with the light behind it; the rays are bone, pale at the ridge.
      c *= 1. - .55 * smoothstep(.30, .0, abs(ridge - .34)); c = mix(c, uGold * (.10 + .78 * form) * mix(1., .75, thin) + uPearl * .10 * form, stem * .88);
      if (uStyle > .5 && set < ${FLUKE - .5}) c *= .62 + .55 * smoothstep(-1., .6, vane);
      glow += (uBlush * .55 + uGold * .40 * hem) * hem * (.45 + .5 * w.b + .35 * beat); if (uStyle < .5 || set > ${FLUKE - .5}) { float n1 = uRays * (under > .5 ? .72 : 1.), id = floor(v * n1 + .5), at = .30 + .55 * hash(id * 1.7 + set), at2 = .62 + .30 * hash(id * 2.9 + set); glow += vec3(.8, 1.6, 1.8) * stem * (bell((b - at) / .011) + bell((b - at2) / .009)) * (.6 + 1.6 * beat); }
      glow += uGold * stem * smoothstep(.30, .05, b) * .30 * step(set, 2.5); halo = .16;
      // The flukes are hide, not sail: dark and broad, with a lit hem.
      if (set > 4.5) { vec3 d = mix(qi(body), uFluke * (.05 + .70 * form) * (.65 + .6 * w.r), smoothstep(.06, .34, b)); d = mix(d, uBlush * (.08 + .72 * form), .75 * smoothstep(.66, 1.02, max(b, v * .92) + .14 * (w.b - .5))); d *= .80 + .40 * fib; c = mix(d, uGold * (.10 + .75 * form), .45 * stem * smoothstep(.85, .3, b)); }
      shine = .28; alpha = 1. - .25 * hem * smoothstep(.9, 1.1, b);
    } else if (${is(ARM)}) {
      float l = .020 + .345 * form * (.55 + .45 * form) + .10 * (g.r - .5); c = mix(qi(l), uSilk * (.06 + .70 * form), smoothstep(.16, .55, u + .1 * (g.r - .5))); c *= 1. - .35 * smoothstep(.3, 1., v); c = mix(c, uPearl * (.12 + .6 * form), .5 * smoothstep(.55, .8, fine.b) * smoothstep(.35, .1, u)); float under = smoothstep(.0, .5, -vN.z * .0 + (vR.y > 9. ? 1. : 0.)); c = mix(c, uPearl * (.2 + .7 * form), smoothstep(.55, 1., -v) * smoothstep(.12, .3, u) * .62 + under); glow = uBlush * .4 * smoothstep(.80, 1., u); shine = .5; halo = .22;
    } else if (${is(CORAL)}) {
      // Coral: rose-white with old gold at the points, dark between the ribs.
      float r = clamp(v * 2.4 + .5, 0., 1.), l = form * (.55 + .55 * r); c = mix(uCoral * vec3(.10, .06, .10), uCoral * .62, smoothstep(.04, .5, l)); c = mix(c, uCoral * vec3(1.0, 1.35, 1.35) + .10, smoothstep(.45, 1.05, l)); c = mix(c, c * .55, .5 * smoothstep(.55, .75, texture2D(uNoise, vec2(u * 3., v * .6 + aux)).b)); c = mix(c, uGold * (.22 + .9 * form), smoothstep(.55, 1., u)); glow = uGold * smoothstep(.86, 1., u) * (.4 + .9 * beat); shine = 1.;
    } else if (${is(JEWEL)}) {
      // Glass over a small fire: dark rim, lit from within on the side away from the light.
      vec3 a = aux > 1.5 ? vec3(.10, .95, 1.10) : aux > .5 ? uGold : uPearl * .8; float r = length(vec2(u, v)), inner = clamp(dot(n, normalize(vec3(.45, -.55, .45))), 0., 1.); c = a * (.10 + .55 * form * (aux > 1.5 ? .4 : 1.) + 1.05 * inner * inner); if (aux > 1.5) { vec3 f = texture2D(uNoise, vec2(u, v) * .35 + uTime * .06).rgb; c += vec3(.6, 1.5, 1.6) * smoothstep(.45, .75, f.r * .6 + f.b * .5) * (.35 + 1.2 * beat) * (1. - r * .6); } shine = 2.2; rim *= 1.3;
    } else if (${is(EYE)}) {
      // An old, calm eye: a deep amber ring, a level pupil, wet; it looks where the way turns.
      vec2 o = vec2(u * 1.10, v) - vec2(-.10 - uLook.x * aux * 2.2, -.04 + uLook.y * 1.5) - .035 * vec2(sin(floor(uTime * .8 + uSeed) * 12.9), sin(floor(uTime * .8 + uSeed) * 7.3)); float r = length(o), w = atan(o.y, o.x), fib = texture2D(uNoise, vec2(w * .95, r * .30 + .2)).b;
      vec3 ir = mix(uIris * vec3(1.25, 1.15, 1.0), uIris * vec3(.30, .15, .10), smoothstep(.30, .82, r + .26 * (fib - .5))) * (.40 + .95 * fib); ir *= .35 + 1.0 * smoothstep(.45, -.60, o.y); c = mix(vec3(.008, .012, .022) + uPearl * .05 * form, ir, smoothstep(.86, .80, r)); c *= 1. - .92 * smoothstep(.66, .80, r) * smoothstep(.96, .84, r); c *= 1. - .985 * smoothstep(1.08, .84, length(o / vec2(.44, .30))); c += uJade * .22 * smoothstep(.30, .85, r) * smoothstep(-.1, -.8, o.y); 
      float bl = fract(uTime * .21 + uSeed * .37), shut = smoothstep(.030, .010, abs(bl - .5)), top = mix(.44 - .20 * u - .12 * u * u, -.8, shut), lid = smoothstep(top - .05, top + .04, v); c *= 1. - .70 * smoothstep(top - .50, top, v); c = mix(c, qi(.10 + .30 * form), lid);
      vec2 s = o - vec2(-.20, .20); glow = (vec3(2.4, 2.6, 2.8) * smoothstep(.150, .085, length(s)) + vec3(.7, 1.1, 1.3) * smoothstep(.10, .03, length(s - vec2(.34, -.40)))) * (1. - lid); shine = .5 * (1. - lid); rim *= .3;
    } else if (${is(LID)}) { float l = .020 + .345 * form * (.55 + .45 * form) + .10 * (fine.r - .5); c = qi(l) * mix(.42, 1., smoothstep(.0, .55, u)); c = mix(c, uGold * (.20 + .85 * form), .85 * smoothstep(.115, .02, u)); c *= 1. - .30 * bell((u - .22) / .05); shine = .8; 
    } else if (${is(PLATE)}) {
      c = mix(qi(body), uPearl * (.07 + .68 * form), smoothstep(.10, .75, u)); c *= .82 + .3 * fine.r; float w = smoothstep(.62, 1., av); glow = uGold * .62 * max(w * smoothstep(.1, .5, u), smoothstep(.84, 1., u)) * (.45 + .55 * form + .6 * beat); c *= 1. - .45 * smoothstep(.25, .0, u); shine = .7;
    } else if (${is(VEIL)}) {
      if (aux < 1.9) { float s = texture2D(uNoise, vec2(v * .5 + aux, u * .4)).b; c = mix(uPearl * .30, uPearl * 1.02, form * .8 + .2 * s) * mix(vec3(.55, .80, 1.), vec3(1.), .4 + .6 * u); glow = uJade * .35 * smoothstep(.5, 1., u); alpha = 1. - .5 * smoothstep(.75, 1., u); shine = .5; }
      else if (aux < 2.95) { vec3 s = texture2D(uNoise, vec2(v * .35 + aux * 3., u * 1.1 - uTime * .30)).rgb; if (s.r * .6 + s.b * .4 < .34 + .42 * (u - .55) * step(.55, u) || (s.g < (u - .35) * .5 && av > .5)) discard; c = mix(uFluke * (.05 + .60 * form), mix(uSilk, uBlush, smoothstep(.35, .9, u)) * (.07 + .66 * form), smoothstep(.08, .5, u)) * (.7 + .6 * s.b); halo = .12; glow = (uBlush * .55 + uGold * .15) * (smoothstep(.66, 1., av) * .55 + .8 * smoothstep(.72, .85, s.g + .1 * u)) * (1. - .35 * u); alpha = (1. - smoothstep(.45, 1., u)) * .95; }
      else { c = mix(uPearl * (.08 + .6 * form), uGold * (.2 + .7 * form), smoothstep(.45, 1., u)); glow = uGold * .8 * (.22 + .8 * smoothstep(.85, 1., u)) ; shine = .7; }
    } else if (${is(BALEEN)}) { float comb = fract(v * 46.), cut = texture2D(uNoise, vec2(v * 9., .3)).r; if (u > .55 + .55 * cut || (u > .25 && abs(comb - .5) > .5 - .28 * u)) discard; c = mix(uPearl * .9, uGold * .8, .35 * u) * (.10 + .75 * form) * (.55 + .45 * smoothstep(.5, .1, abs(comb - .5))); shine = .4; rim = 0.;
    } else { c = uGold * (.10 + .95 * form); shine = 2.0; }
    // One hard light for wet things, a jade rim on every turned edge, a little gold in it on the head.
    c += (vec3(.75, .95, 1.05) * pow(hv, 90.) * .95 + vec3(.10, .24, .34) * pow(hv, 14.) * .16) * shine; c += (uJade * .75 + vec3(.06, .14, .26)) * rim * halo * (.35 + .9 * form) + vec3(.005, .018, .075) * bounce;
    c += glow; 
    // Comes out of the water nose first; goes back into it burning away along the noise.
    float eat = fine.r * .5 + g.b * .5; if (uEmerge < 1.) { float s = uEmerge * 1.25 - clamp(z / 16., 0., 1.) + .10 * (eat - .5); if (s < 0.) discard; c += vec3(.4, 1.3, 1.5) * smoothstep(.06, .0, s) * .8; } if (uSink > 0.) { float s = z - uSink + 1.1 * (eat - .5); if (s < 0.) discard; c += vec3(.7, 1.5, 1.7) * smoothstep(.9, .0, s); } if (uCool > 0.) { float s = eat + .25 * (1. - clamp(z / 15., 0., 1.)) - uCool * 1.3; if (s < 0.) discard; c += vec3(.25, .95, 1.2) * smoothstep(.09, .0, s); }
    gl_FragColor = vec4(min(c, vec3(3.6)), alpha * uGain);
    // Only the direct canvas needs display conversion. Keep the deep texture and composer linear.
    #ifdef TONE_MAPPING
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    #endif
  }`;

const tint = (c: readonly (readonly number[])[]) => c.map(q => new THREE.Vector3(q[0], q[1], q[2]));
/** Great one sapphire, the young ones amethyst and sea green. */
export const COATS = [
  { ramp: [[.003, .002, .026], [.014, .008, .160], [.042, .030, .56], [.12, .22, 1.24], [.85, 1.60, 2.5]], jade: [.10, .92, .80], gold: [1.15, .70, .20], pearl: [.80, .95, 1.02], iris: [1.15, .62, .12], silk: [.60, .84, 1.0], blush: [1.12, .50, .50], fluke: [.36, .24, .86], coral: [1.02, .20, .12] },
  { ramp: [[.006, .003, .024], [.028, .018, .150], [.105, .070, .50], [.42, .36, 1.18], [1.35, 1.40, 2.4]], jade: [.42, .55, 1.15], gold: [1.12, .66, .28], pearl: [.92, .90, 1.06], iris: [1.05, .60, .20], silk: [.88, .80, 1.06], blush: [1.15, .62, .34], fluke: [.90, .34, .62], coral: [1.05, .48, .14] },
  { ramp: [[.001, .008, .018], [.002, .048, .088], [.004, .185, .27], [.045, .66, .74], [.80, 1.85, 1.85]], jade: [.18, 1.10, .72], gold: [1.10, .78, .26], pearl: [.84, 1.02, .98], iris: [1.10, .70, .16], silk: [.74, 1.02, .88], blush: [1.12, .78, .30], fluke: [.14, .56, .86], coral: [1.05, .32, .24] },
] as const;

export function whaleUniforms(coat: number, seed: number, noise: { value: THREE.Texture | null }, marks: { value: THREE.Texture | null }, spine: THREE.Texture | null) {
  const k = COATS[coat]!, v = (q: readonly number[]) => ({ value: new THREE.Vector3(q[0], q[1], q[2]) });
  return {
    uNoise: noise, uMarks: marks, uSpine: { value: spine }, uRamp: { value: tint(k.ramp) }, uJade: v(k.jade), uGold: v(k.gold), uPearl: v(k.pearl), uIris: v(k.iris), uSilk: v(k.silk), uBlush: v(k.blush), uFluke: v(k.fluke), uCoral: v(k.coral), uSink: { value: 0 }, uBack: { value: coat ? 0 : 6 }, uTime: { value: 0 }, uScale: { value: 1 }, uReach: { value: 12 }, uFold: { value: 0 }, uJaw: { value: 0 }, uStyle: { value: 0 }, uSeed: { value: seed },
    uFlap: { value: new THREE.Vector4(0, .4, .1, 0) }, uFlick: { value: new THREE.Vector2() }, uLook: { value: new THREE.Vector2() }, uSway: { value: new THREE.Vector3() }, uGain: { value: 1 }, uCool: { value: 0 }, uEmerge: { value: 1 }, uRays: { value: coat ? 8 : 12 }, uPx: { value: 1 },
  };
}

/** What is written on the hide: r lines between stars, g stars, b old script, a rows of freckles. x: nose to tail, y: round the body, the back in the middle. */
export function whaleMarks(): THREE.DataTexture {
  const W = 1024, H = 512, px = new Uint8Array(W * H * 4), R = 1.62, X = W / LONG, Y = H / (2 * Math.PI * R);
  /** Distances in metres; `z` along, `s` round from the middle of the back. */
  const seg = (z0: number, s0: number, z1: number, s1: number, half: number, soft: number, ch: number, gain = 1) => {
    const x0 = Math.floor((Math.min(z0, z1) - half - soft) * X), x1 = Math.ceil((Math.max(z0, z1) + half + soft) * X), y0 = Math.floor((Math.min(s0, s1) - half - soft) * Y + H / 2), y1 = Math.ceil((Math.max(s0, s1) + half + soft) * Y + H / 2), dz = z1 - z0, ds = s1 - s0, l2 = dz * dz + ds * ds || 1e-6;
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) { const z = (x + .5) / X, s = (y + .5 - H / 2) / Y, t = Math.max(0, Math.min(1, ((z - z0) * dz + (s - s0) * ds) / l2)), d = Math.hypot(z - z0 - dz * t, s - s0 - ds * t), a = Math.max(0, Math.min(1, 1 - (d - half) / soft)), i = (y * W + x) * 4 + ch; px[i] = Math.max(px[i]!, Math.round(255 * gain * a * a * (3 - 2 * a))); }
  };
  const star = (z: number, s: number, r: number) => { seg(z, s, z, s, r * .55, r * .5, 1); seg(z, s, z, s, 0, r * 2.6, 1, .42); seg(z - r * 2.1, s, z + r * 2.1, s, .006, .022, 1, .75); seg(z, s - r * 2.1, z, s + r * 2.1, .006, .022, 1, .75); };
  const sky = (pts: readonly (readonly [number, number, number])[], lines: readonly (readonly [number, number])[], side: number) => { for (const [a, b] of lines) { const p = pts[a]!, q = pts[b]!; seg(p[0], p[1] * side, q[0], q[1] * side, .010, .030, 0); } for (const [z, s, r] of pts) star(z, s * side, r); };
  // The Northern Dipper on one flank, the hunter's belt on the other, small ones over the rostrum.
  sky([[5.75, .62, .080], [5.95, 1.32, .066], [7.05, 1.40, .070], [7.20, .74, .062], [8.15, .66, .085], [9.05, .80, .074], [9.95, .52, .092]], [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]], 1);
  sky([[5.6, 1.25, .07], [6.2, .60, .085], [7.05, .98, .06], [7.35, 1.02, .066], [7.65, 1.08, .06], [8.5, .55, .072], [8.75, 1.22, .09], [9.7, .72, .055]], [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 7], [6, 7]], -1);
  sky([[.75, .28, .045], [1.25, .52, .055], [1.9, .42, .042], [2.6, .72, .050]], [[0, 1], [1, 2], [2, 3]], 1); sky([[.95, .34, .050], [1.55, .30, .040], [2.0, .66, .055], [2.75, .55, .042]], [[0, 1], [1, 2], [2, 3]], -1);
  sky([[10.9, .34, .05], [11.6, .46, .042], [12.4, .26, .05]], [[0, 1], [1, 2]], 1); sky([[10.6, .42, .045], [11.9, .36, .05]], [[0, 1]], -1);
  // Old signs: water, sun, moon, mountain, rain, river, star, fish, sky, cloud. Strokes in a unit box.
  const arc = (cx: number, cy: number, r: number, a: number, b: number, n = 9) => Array.from({ length: n + 1 }, (_, i) => { const w = a + (b - a) * i / n; return [cx + r * Math.cos(w), cy + r * Math.sin(w)] as const; }), P = Math.PI;
  const signs: (readonly (readonly [number, number])[])[][] = [
    [[[.5, 0], [.4, .25], [.6, .5], [.4, .75], [.5, 1]], [[.14, .18], [.2, .38]], [[.2, .62], [.14, .82]], [[.86, .18], [.8, .38]], [[.8, .62], [.86, .82]]], [arc(.5, .5, .40, 0, 2 * P, 14), [[.5, .46], [.5, .54]]], [arc(.55, .5, .44, .5 * P, 1.5 * P), arc(.80, .5, .50, .62 * P, 1.38 * P)],
    [[[.05, .9], [.2, .45], [.33, .8], [.5, .05], [.67, .8], [.8, .45], [.95, .9]], [[.05, .92], [.95, .92]]], [[[.05, .12], [.95, .12]], [[.2, .3], [.2, .5]], [[.5, .3], [.5, .5]], [[.8, .3], [.8, .5]], [[.35, .65], [.35, .9]], [[.65, .65], [.65, .9]]], [[[.2, 0], [.1, .35], [.28, .65], [.16, 1]], [[.5, 0], [.42, .35], [.58, .65], [.5, 1]], [[.8, 0], [.72, .35], [.9, .65], [.82, 1]]],
    [arc(.5, .18, .14, 0, 2 * P), arc(.22, .42, .14, 0, 2 * P), arc(.78, .42, .14, 0, 2 * P), [[.5, .32], [.5, 1]], [[.25, .74], [.75, .74]]], [[[.5, 0], [.2, .35], [.35, .7], [.8, 1]], [[.5, 0], [.8, .35], [.65, .7], [.2, 1]], [[.33, .3], [.67, .3]], [[.36, .5], [.64, .5]]], [[[.08, .08], [.92, .08]], [[.15, .42], [.85, .42]], [[.5, .08], [.5, .45], [.12, 1]], [[.5, .45], [.88, 1]]], [[[.15, .1], [.85, .1]], [[.05, .32], [.95, .32]], arc(.5, .66, .28, -.5 * P, 1.1 * P, 12)],
  ];
  for (const side of [-1, 1]) for (let i = 0, z = 5.45; z < 12.2; i++) { const size = .40 * (1 - .035 * (z - 5.4)), s0 = 1.62 - .085 * (z - 5.4), g = signs[(i * 3 + (side > 0 ? 4 : 0)) % signs.length]!; for (const line of g) for (let j = 1; j < line.length; j++) { const a = line[j - 1]!, b = line[j]!; seg(z + a[1] * size * .8, side * (s0 + (1 - a[0]) * size), z + b[1] * size * .8, side * (s0 + (1 - b[0]) * size), .008, .026, 2); } z += size * .8 + .20; }
  for (const side of [-1, 1]) for (const o of [-.10, .56]) for (let z = 5.35; z < 12.2; z += .12) { const s = 1.62 - .085 * (z - 5.4) + o * (1 - .035 * (z - 5.4)); seg(z, side * s, z + .12, side * (s - .0102), .008, .022, 2, .8); }
  // Lucky clouds in gold round the breath-holes, on the bare crown of the head.
  for (const side of [-1, 1]) { const curl = (z: number, s: number, r: number, turns: number, from: number, way: number) => { let q: [number, number] | null = null; for (let i = 0; i <= 26; i++) { const k = i / 26, w = from + way * turns * 2 * P * k, d = r * (1 - .82 * k), p: [number, number] = [z + Math.cos(w) * d, side * (s + Math.sin(w) * d)]; if (q) seg(q[0], q[1], p[0], p[1], .007 * (1 - .5 * k), .022, 2, .85); q = p; } }; curl(2.72, .34, .20, 1.35, -.5 * P, 1); curl(3.30, .50, .22, 1.35, .9 * P, -1); curl(3.72, .26, .15, 1.3, 0, 1); seg(2.72, side * .14, 3.10, side * .50, .006, .02, 2, .8); seg(3.08, side * .50, 3.86, side * .26, .006, .02, 2, .7); }
  // Freckles in loose rows.
  const rnd = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
  for (let r = 0, k = 0; r < 12; r++) for (let z = 3.9 + .2 * rnd(r); z < 13.6; z += .30 + .16 * rnd(k)) { k++; const s = .34 + r * .20 + .07 * (rnd(k * 1.7) - .5), size = (.018 + .040 * rnd(k * 2.3) ** 2) * (1 + .45 * Math.max(0, r - 6) / 5); for (const side of [-1, 1]) seg(z + .1 * side * rnd(k), side * s, z + .1 * side * rnd(k), side * s, size, .02, 3, .5 + .5 * rnd(k * 3.1)); }
  const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat); t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
