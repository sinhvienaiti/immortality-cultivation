// Source: captures/tu-tien/sword-storm/r6-src/storm-forge.ts sha256 59bd52d9292c (25/12/2026).
/** A drop becomes a sword (Claude, 25/12/2026, Sword Rain r4; owner on r3: "phần xử lý hiển thị giọt nước biến thành kiếm cần đẹp hơn, những giọt nước đằng xa nhìn như cái tăm ấy"). Nothing ever sticks out of a drop.
 * Near and middle: the drop is caught, trembles, draws itself out over its whole length, takes the outline of the very sword that will stand there (point, straight edges, guard, pommel, all of clear water); then the steel sets
 * inside it from the point to the hilt and the skin of water tears off backwards in sheets and beads. Far: plain rain, one glint, a sword. The outlines are baked from the sword models themselves. */
import * as THREE from "three";
import { LIT, PRE } from "./storm-held";

type U = Record<string, THREE.IUniform>;
/** What a hanging sword does before it goes (iD.w). 0: it comes from beyond the picture. */
export const ROLE = { near: 1, middle: 2, flash: 3 } as const;
/** Seconds from the catch: it draws out from · to, takes its outline from · to, the steel sets from · to. */
export const NEAR = [.20, .52, .17, .46, .60, .94] as const, MIDDLE = [.08, .32, .06, .25, .38, .60] as const;
const f = (n: number) => n.toFixed(3), W = 160, H = 420, WIDE = .42, LOW = -.05, TALL = 1.10;

/** For every pass that draws them: how far each has come. gSteel here runs along the sword, 0 at the point, 1 at the pommel. */
export const FORGE = /* glsl */ `
float gHold, gAge, gBig, gSet0, gSetT, gStretch, gShape; // seconds since it was caught (or flashed), how much larger than it will fall, when the steel begins and how long it takes, drawn out 0…1, sword-shaped 0…1
void forge() { bool near = iD.w < 1.5; gAge = uTime - iT.z; gSet0 = near ? ${f(NEAR[4])} : ${f(MIDDLE[4])}; gSetT = near ? ${f(NEAR[5] - NEAR[4])} : ${f(MIDDLE[5] - MIDDLE[4])};
  gStretch = near ? mild((gAge - ${f(NEAR[0])}) / ${f(NEAR[1] - NEAR[0])}) : mild((gAge - ${f(MIDDLE[0])}) / ${f(MIDDLE[1] - MIDDLE[0])}); gShape = near ? mild((gAge - ${f(NEAR[2])}) / ${f(NEAR[3] - NEAR[2])}) : mild((gAge - ${f(MIDDLE[2])}) / ${f(MIDDLE[3] - MIDDLE[2])});
  float more = iD.w > 2.5 ? iQ.w - 1. : iD.w > 1.5 ? .28 : 0.; gHold = 1. - mild(iG.w > 1.5 ? (uTime - 2.78) / .45 : (uTime - iT.x) / .30); gBig = 1. + more * gHold; }
`;
/** The body of water: the drop, the long body, the sword, all as one distance. p: across, along (0 the point, 1 the pommel), in lengths. */
const BODY = /* glsl */ `
precision highp sampler2DArray; uniform sampler2DArray uSheath; varying vec4 vP, vQ, vF, vR; varying vec2 vC; // across, along, seed, seconds · drawn out, sword-shaped, falling, model · side and forwards on the picture · when steel begins, how long, breadth seen, fatness
float body(vec2 p, out float w) {
  float S = vQ.x, M = vQ.y, F = vQ.z, fat = vR.w, front = mix(.375, -.004, S), tail = mix(.60, 1.0, S) + .22 * F, r1 = mix(.078 * fat, .046, sqrt(S)) * (1. - .55 * F), r2 = mix(.022 * fat, .040, S) * (1. - .75 * F), h = tail - r2 - front - r1, live = (1. - S) * (1. - F);
  float sway = .010 * live * smoothstep(.0, .12, vP.w) * sin(p.y * 13. - vP.w * 38. + vP.z); vec2 q = vec2(abs(p.x + sway), p.y - front - r1); r1 *= 1. + .10 * live * sin(vP.w * 44.) * exp(-vP.w * 5.); 
  float b = (r1 - r2) / h, a = sqrt(max(1. - b * b, 0.)), k = dot(q, vec2(-b, a)), d = k < 0. ? length(q) - r1 : k > a * h ? length(q - vec2(0., h)) - r2 : dot(q, vec2(a, b)) - r1; w = mix(r1, r2, clamp(q.y / h, 0., 1.));
  d += .007 * S * (1. - M) * sin(p.y * 34. - vP.w * 22. + vP.z); // it runs along it in waves while it is drawn
  if (M > 0.) { float s = texture(uSheath, vec3(p.x / vR.z / ${f(WIDE)} + .5, ((p.y - front) / (tail - front) - ${f(LOW)}) / ${f(TALL)}, vQ.w)).r - .0105; d = mix(d, s, M); w = mix(w, .040, M); }
  return d; }
`;
const VERT = (path: string, front: boolean) => path + FORGE + /* glsl */ `
  uniform float uBroad; varying vec4 vP, vQ, vF, vR; varying vec2 vC;
  void main() { path(); forge(); float s = iT.w, S = iH.w * gBig, late = gAge - gSet0, top = ${front ? "late > 0. ? 1.95 : 1.06" : "mix(1.06, 1.24, gFall)"}, x = position.x * ${front ? ".21" : "mix(.12, .21, step(.001, gShape))"}, L = mix(-.055, top, position.y * .5 + .5); vec3 to = normalize(cameraPosition - gMid), side = normalize(cross(gDir, to));
    vec4 v = viewMatrix * vec4(gMid + (gDir * (.5 - L) + side * x) * S, 1.), c = projectionMatrix * viewMatrix * vec4(gMid, 1.); vP = vec4(x, L, s, max(gAge, 0.)); vQ = vec4(gStretch, gShape, gFall, iQ.w); vC = c.xy / c.w * .5 + .5; vF = vec4((viewMatrix * vec4(side, 0.)).xy, (viewMatrix * vec4(gDir, 0.)).xy); vR = vec4(gSet0, gSetT, cos(iB.y) * uBroad, .82 + .42 * h1(s + 4.));
    gl_Position = projectionMatrix * v; if (iD.w < .5 || iD.w > 2.5 || uTime < .06 + .40 * h1(s + 2.) || ${front ? "late < -.02 || late > gSetT + .62" : "late > gSetT"} || gLand > 0.) gl_Position = vec4(2., 2., 2., 1.); }`;
const make = (own: U, held: U, vertexShader: string, fragmentShader: string, broad: number) => new THREE.ShaderMaterial({ ...PRE, uniforms: { ...own, ...held, uBroad: { value: broad } }, vertexShader, fragmentShader });

/** Clear water with the court bent in it: a thick clear rim towards the light, dark inside it, lights gathered in it. */
export const clear = (path: string, own: U, held: U, broad: number) => make(own, held, VERT(path, false), `${BODY} uniform sampler2D tBase; ${LIT}
  void main() { behind(.3); vec2 p = vP.xy; float w, w1, d = body(p, w), px = max(length(vec2(dFdx(p.x), dFdy(p.x))), 1e-5), cover = clamp(.5 - d / px, 0., 1.); if (cover <= 0.) discard; if (p.y < (vP.w - vR.x) / vR.y) discard;
    float S = vQ.x, M = vQ.y, F = vQ.z, s = vP.z; vec2 g = vec2(body(p + vec2(.004, 0.), w1), body(p + vec2(0., .004), w1)) - d; g = normalize(g + 1e-7); float r = clamp(1. + d / w, 0., 1.), small = smoothstep(.030, .008, px / w * .12); vec2 way = normalize(g.x * vF.xy - g.y * vF.zw + 1e-6);
    vec2 uv = gl_FragCoord.xy / vec2(textureSize(tBase, 0) * 2); float l = .50 + .85 * reach(uv), turn = dot(way, SUNWAY); vec2 m = way * pow(r, 1.35); vec2 lap = vec2(texture2D(uNoise, vec2(p.x * 1.9 + s, p.y * .55 + uTime * .05)).r, texture2D(uNoise, vec2(p.x * 1.9 + s, p.y * .55 - uTime * .04) + .4).g) - .5; m += lap * mix(.26, .42, M) * (1. - r * .6);
    // The court in it: in the drop upside down, small and whole; in the sword pushed aside along its edges.
    vec2 at = mix(mix(vC, vec2(.5, .62), .55) - m * (.45 + .55 * r * r) * vec2(.40, .66), uv - m * vec2(.10, .17), S), e = m * .010; vec3 seen = vec3(texture2D(tBase, clamp(at + e, .004, .996)).r, texture2D(tBase, clamp(at, .004, .996)).g, texture2D(tBase, clamp(at - e, .004, .996)).b);
    vec3 c = seen * mix(2.3, 1.55, S) + vec3(.006, .010, .015); c += vec3(.15, .23, .31) * smoothstep(.2, -.95, dot(m, SUNWAY)) * smoothstep(1., .55, r) * l; c *= mix(1., .13, smoothstep(.42, .80, r)); // dark where it bends most
    float lit = smoothstep(-.35, .75, turn), rim = smoothstep(mix(.76, .84, S), mix(.92, .96, S), r) * (.05 + 1.05 * lit * lit) * mix(1., .45 + 1.1 * texture2D(uNoise, vec2(p.y * .9 + s, p.x * 2. + uTime * .03)).r, S), foot = smoothstep(.40, .66, r) * smoothstep(.86, .70, r) * smoothstep(.25, .95, -turn), line = exp(-pow((r - .56) / .07, 2.)) * smoothstep(-.1, .8, turn) * .42 * mix(.6, 1., S);
    float grain = texture2D(uNoise, vec2(p.x * 3.1 + s * .7, p.y * .8 - uTime * .09)).r * .6 + texture2D(uNoise, vec2(p.x * 7.3 - s, p.y * 2.1 + uTime * .06)).g * .4, inside = smoothstep(.60, .74, grain) * smoothstep(.75, .30, r);
    float spot = (1. - S) * smoothstep(.20, .06, length((way * r - SUNWAY * .62) * mat2(.907, -.42, .42, .907) * vec2(.55, 1.6)));
    c += (vec3(1.02, 1.26, 1.44) * rim + vec3(.80, 1.04, 1.24) * foot * (.5 + .8 * grain) + vec3(.55, .74, .90) * line + vec3(.62, .84, 1.0) * inside * .60 + vec3(1.7, 1.9, 2.05) * spot) * l * mix(1., .72, F);
    // The ridge the blade will have, and light standing in the water just before the steel comes.
    float to = p.y - (vP.w - vR.x) / vR.y, near1 = .7 * M * exp(-max(to, 0.) * 9.) * smoothstep(-.10, .0, vP.w - vR.x) * smoothstep(1., .72, (vP.w - vR.x) / vR.y); c += vec3(.55, .75, .92) * M * smoothstep(.26, .0, r) * .22 * l + vec3(.60, .82, 1.0) * near1 * (.35 + .8 * r * r) * l;
    gl_FragColor = vec4(c, 1.) * cover * mix(1., .80, F); }`, broad);

/** The skin of water once the steel has set under it: the seam that runs to the hilt, behind it sheets that lift, tear along the way they are drawn, and end as beads. */
export const skin = (path: string, own: U, held: U, broad: number) => make(own, held, VERT(path, true), `${BODY} uniform sampler2D tBase; ${LIT}
  float strands(vec2 p, float e, float s) { float y = p.y - 1.55 * e; return texture2D(uNoise, vec2(p.x * 2.7 + s, y * .80)).r * .52 + texture2D(uNoise, vec2(p.x * 7.1 - s, y * 2.1 + .3)).g * .32 + texture2D(uNoise, vec2(p.x * 15. + s, y * 5.3)).r * .16; }
  void main() { behind(.3); vec2 p = vP.xy; float e = vP.w - vR.x, s = vP.z, w, past = max(p.y - 1., 0.), px = max(length(vec2(dFdx(p.x), dFdy(p.x))), 1e-5), age = e - vR.y * min(p.y, 1.) - past * .34, d = body(vec2(p.x, min(p.y, 1.02)), w); if (past > 0.) d = mix(d, abs(p.x) - .040 - .05 * past, smoothstep(0., .10, past));
    vec2 uv = gl_FragCoord.xy / vec2(textureSize(tBase, 0) * 2); float l = .50 + .85 * reach(uv); vec3 c = vec3(0.); float a = 0.;
    // The seam.
    float thin1 = vR.y * .012 + .002, seam = exp(-pow(age / thin1, 2.)) * step(p.y, .99) * smoothstep(px, -px, d), glow = exp(-abs(age) / (vR.y * .05)) * exp(-max(d, 0.) / .010) * step(p.y, 1.) * step(vP.w, vR.x + vR.y); c += (vec3(1.5, 1.75, 1.95) * seam + vec3(.20, .29, .38) * glow) * l; a = max(a, seam * .8);
    if (age > 0.) { float n = strands(p, e, s), out1 = .003 + age * (.10 + .16 * n) * (1. - .5 * past), th = .27 + 1.30 * age + .16 * past, k = smoothstep(out1 + px, out1 - .012, d) * smoothstep(1.95, 1.5, p.y), sheet = smoothstep(th, th + .05, n) * k, lip = smoothstep(th - .012, th + .012, n) * smoothstep(th + .075, th + .02, n) * k, wide = smoothstep(out1 - .020, out1 - .002, d) * sheet;
      float n1 = strands(p + vec2(.006, 0.), e, s) - n; vec2 m = vF.xy * clamp(n1 * 26., -1., 1.); vec3 seen = texture2D(tBase, clamp(uv - m * vec2(.05, .08), .004, .996)).rgb * 1.6; float t = smoothstep(-.5, .6, dot(m, SUNWAY)), over = mix(.16, .62, smoothstep(-.004, .010, d)) * smoothstep(.0, .03, age); // thin over the steel, so the steel shows
      c += seen * sheet * over + (vec3(.80, 1.02, 1.18) * lip * (.35 + .65 * t) + vec3(.62, .82, .98) * wide * .6 + vec3(.20, .28, .35) * sheet * t * .5) * l * smoothstep(.0, .02, age); a = max(a, sheet * over);
      // Beads: what is left of a sheet, drawn back along the blade, each a small lens.
      vec2 cell = vec2(.028, .060), z = vec2(p.x + .3, p.y - 1.25 * e) / cell, id = floor(z); float h = fract(sin(dot(id, vec2(127.1, 311.7)) + s * 7.) * 43758.5), h2 = fract(h * 57.3), rr = .0095 * (.35 + h2) * smoothstep(.02, .10, age) * smoothstep(.62, .25, age); vec2 o = (fract(z) - .5 - (vec2(h2, fract(h * 91.7)) - .5) * .5) * cell; float b = length(o * vec2(1., .62)), on = step(.52, h) * smoothstep(out1 + .055 * h2 + .02, out1 * .5, d);
      float bead = smoothstep(rr + px * .6, rr - px * .6, b) * on * step(px * 1.5, rr); if (bead > 0.) { vec2 q = o / max(rr, 1e-5); vec2 mm = q.x * vF.xy - q.y * vF.zw * .62; float tt = dot(mm, SUNWAY); c = mix(c, texture2D(tBase, clamp(uv - mm * vec2(.05, .08), .004, .996)).rgb * 1.5 * (1. - .7 * smoothstep(.4, .9, length(q))) + (vec3(1.0, 1.25, 1.42) * smoothstep(.25, .75, tt) + vec3(.35, .48, .60) * smoothstep(-.3, -.8, tt)) * l, bead); a = max(a, bead * .9); } }
    if (a <= .002 && dot(c, vec3(1.)) < .003) discard; gl_FragColor = vec4(c, a); }`, broad);

/** One glint: where a far drop turns into a sword; at the point as the steel begins, at the guard as it is done. The light of a painted glint, never larger than a finger's breadth. */
export const glint = (path: string, own: U, held: U) => new THREE.ShaderMaterial({ ...PRE, uniforms: { ...own, ...held }, vertexShader: path + FORGE + /* glsl */ `
  varying vec4 vG; void main() { path(); forge(); bool flash = iD.w > 2.5; float end = gSet0 + gSetT, e = flash ? gAge : gAge > end - .12 ? gAge - end : gAge - gSet0, k = flash ? smoothstep(-.07, -.02, e) * exp(-max(e + .02, 0.) * 30.) : smoothstep(-.035, .0, e) * exp(-max(e, 0.) * 9.), L = flash ? .5 : gAge > end - .12 ? .82 : .02, S = iH.w * gBig; vec4 v = viewMatrix * vec4(gMid + gDir * (.5 - L) * S, 1.); float px = -v.z / (540. * projectionMatrix[1][1]), r = (flash ? (iQ.w > 1.1 ? 30. : 13.) : iD.w < 1.5 ? 58. : 20.) * (.55 + .75 * k) * px, a = .5 * h1(iT.w + 8.) + .25; vec2 q = position.xy; q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
    v.xy += q * r; vG = vec4(position.xy * .5 + .5, k, (projectionMatrix * v).w); gl_Position = projectionMatrix * v; if (iD.w < .5 || k < .02 || uTime > iT.y) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader: `varying vec4 vG; uniform sampler2D uGlint; ${LIT}
  void main() { behind(.3); float g = texture2D(uGlint, vG.xy).r * smoothstep(1., .45, length(vG.xy * 2. - 1.)); vec3 c = vec3(g * g * (.25 + .75 * g)) * vG.z * vec3(1.1, 1.32, 1.5) * (.6 + .7 * reach(gl_FragCoord.xy / vec2(1920., 1080.))); gl_FragColor = vec4(c, 0.); }` });

/** The outlines of the swords, seen from their flat side, as distances in lengths; one leaf each. */
export class Sheaths {
  private readonly data = new Uint16Array(W * H * 9); readonly texture = new THREE.DataArrayTexture(this.data, W, H, 9);
  copy(data: Uint16Array) { this.data.set(data); this.texture.needsUpdate = true; }
  constructor() { const t = this.texture; t.format = THREE.RedFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; }
  /** `slim`: how much broader the blade hangs than it is (a very narrow one would read as a needle). */
  bake(g: THREE.BufferGeometry, leaf: number, slim = 1) {
    const hilt = g.getAttribute("aBlade");
    const w = W * 2, h = H * 2, c = typeof document === "undefined" ? new OffscreenCanvas(w, h) : document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true })!, p = g.getAttribute("position"), ix = g.index!, X = (i: number) => (p.getZ(i) * (hilt.getX(i) > .5 ? 1 : slim) / WIDE + .5) * w, Y = (i: number) => (p.getY(i) + .5 - LOW) / TALL * h; x.fillStyle = "#fff"; x.beginPath();
    // fill closes each subpath implicitly. Keep one moveTo per triangle and
    // the same winding, without closing the growing path on every iteration.
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i); let b = ix.getX(i + 1), d = ix.getX(i + 2);
      if ((X(b) - X(a)) * (Y(d) - Y(a)) - (Y(b) - Y(a)) * (X(d) - X(a)) < 0) [b, d] = [d, b];
      x.moveTo(X(a), Y(a)); x.lineTo(X(b), Y(b)); x.lineTo(X(d), Y(d));
    }
    x.fill("nonzero");
    const px = x.getImageData(0, 0, w, h).data, one = WIDE / w, far = (inside: boolean) => { const D = new Float32Array(w * h); for (let i = 0; i < D.length; i++) D[i] = (px[i * 4]! > 127) === inside ? 0 : 1e9; const n = Math.max(w, h), v = new Int32Array(n), z = new Float32Array(n + 1), q = new Float32Array(n);
      const pass = (from: number, step: number, count: number) => { for (let i = 0; i < count; i++) q[i] = D[from + i * step]!; let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let i = 1; i < count; i++) { let s = 0; for (;;) { const u = v[k]!; s = (q[i]! + i * i - q[u]! - u * u) / (2 * i - 2 * u); if (s > z[k]! || k === 0) break; k--; } if (s <= z[k]!) { v[0] = i; k = 0; z[1] = 1e20; continue; } k++; v[k] = i; z[k] = s; z[k + 1] = 1e20; } for (let i = 0, j = 0; i < count; i++) { while (z[j + 1]! < i) j++; const u = v[j]!; D[from + i * step] = (i - u) ** 2 + q[u]!; } };
      for (let i = 0; i < w; i++) pass(i, w, h); for (let j = 0; j < h; j++) pass(j * w, 1, w); return D; };
    const toIn = far(true), toOut = far(false); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) { const q = (j * 2 + b) * w + i * 2 + a; s += Math.sqrt(toIn[q]!) - Math.sqrt(toOut[q]!); } this.data[leaf * W * H + j * W + i] = THREE.DataUtils.toHalfFloat(s * .25 * one); } this.texture.needsUpdate = true;
  }
}
