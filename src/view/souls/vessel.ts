import { CustomBlending, GLSL3, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3, type PerspectiveCamera, type Camera, type Scene } from "three";
import { tones, type Element } from "./element";

/**
 * The gourd that takes the souls (owner, 31/12/2026: "thay vì nhân vật hấp thụ, hãy cho cái thanh nộ hấp thụ… cảm giác nhìn 3d chút").
 * A glass gourd hangs over the soul counter, nearer to us than the field. Its back is drawn before the souls and its front after them,
 * so a soul grows as it comes, passes through the ring of its mouth and is seen inside. What stands in it is the store itself.
 */
const KIND = { jade: 0, fire: 1, ice: 2, thunder: 3 } as const;
const VERTEX = /* glsl */ `
precision highp float;
uniform vec4 frame;   // half width, half height in metres; lean; swallow
out vec2 vAt;
void main() {
  vAt = position.xy * vec2(1.0, 1.32);
  vec2 p = position.xy * 2. * frame.xy;
  float c = cos(frame.z), s = sin(frame.z);
  vec4 view = viewMatrix * vec4(modelMatrix[3].xyz, 1.);
  view.xy += mat2(c, s, -s, c) * p;
  gl_Position = projectionMatrix * view;
}`;
const FRAGMENT = (element: Element) => /* glsl */ `
precision highp float;
uniform float time, level, slosh, gulp, flash, seen;
in vec2 vAt;
out vec4 ink;
const vec3 INK = ${tones[element].ink}, DEEP = ${tones[element].deep}, BODY = ${tones[element].body}, PALE = ${tones[element].pale}, CORE = ${tones[element].core};
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { return cloud(p) * .52 + cloud(p * 2.1 + 7.) * .28 + cloud(p * 4.3 + 3.) * .20; }
float melt(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
// Two bulbs and a neck; a gulp runs down it as a ring of swelling.
float gourd(vec2 p) {
  float wave = gulp * .05 * exp(-pow((p.y - mix(.52, -.55, 1. - gulp)) / .13, 2.));
  float a = length((p - vec2(0., -.235)) * vec2(1., 1.02)) - .335, b = length(p - vec2(0., .215)) - .195, n = max(abs(p.x) - .072 - .035 * smoothstep(.44, .58, p.y), abs(p.y - .42) - .155);
  return melt(melt(a, b, .11), n, .10) - wave;
}
vec3 heat(float h) { vec3 c = mix(INK, DEEP, smoothstep(.02, .28, h)); c = mix(c, BODY, smoothstep(.24, .56, h)); c = mix(c, PALE * 1.25, smoothstep(.54, .82, h)); return mix(c, CORE * .8, smoothstep(.80, 1., h)); }
float cells(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = vec2(x, y), q = o + vec2(hash(i + o), hash(i + o + 31.)) - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else b = min(b, d); } return sqrt(b) - sqrt(a); }
void main() {
  vec2 p = vAt; float d = gourd(p), e = .004; vec2 g = vec2(gourd(p + vec2(e, 0.)) - gourd(p - vec2(e, 0.)), gourd(p + vec2(0., e)) - gourd(p - vec2(0., e))) / (2. * e);
  float in_ = 1. - smoothstep(-.004, .004, d), h = clamp(-d / .20, 0., 1.), nz = sqrt(h * (2. - h)); vec3 n = normalize(vec3(g * (1. - h), nz + .02));
  // Mouth: a ring seen a little from above. Far half behind the souls, near half in front.
  vec2 m = (p - vec2(0., .590)) / vec2(.118, .040); float r = length(m), ring = smoothstep(.30, .0, abs(r - 1.) - .06), hole = 1. - smoothstep(.80, .98, r);
  float turn = atan(m.y, m.x); vec3 metal = mix(vec3(.20, .24, .28), vec3(1.0, .98, .92), pow(.5 + .5 * sin(turn * 2. + 1.1), 2.2)) * (.75 + .5 * smoothstep(-1., 1., m.y));
  vec3 c = vec3(0.); float a = 0.;
#ifdef FRONT
  float rim = pow(1. - nz, 2.4), bright = max(BODY.r, max(BODY.g, BODY.b)); vec3 tint = mix(PALE, vec3(.92, .97, 1.), .55);
  // Glass: a cold edge, a long window on the left shoulder of each bulb, a small one low on the right, moonlight along the right side.
  float win = smoothstep(.62, .80, dot(n, normalize(vec3(-.52, .55, .66)))) * smoothstep(1.0, .93, dot(n, normalize(vec3(-.52, .55, .66)))), spot = smoothstep(.965, .992, dot(n, normalize(vec3(-.40, .52, .76)))), low = smoothstep(.90, .985, dot(n, normalize(vec3(.62, -.50, .60))));
  float side = rim * smoothstep(-.1, .9, n.x);
  c = tint * (rim * .55 + win * .16 + spot * 1.35 + low * .30 + side * .65) * in_ + BODY * rim * (.35 + .9 * flash) * in_;
  a = in_ * (rim * .42 + spot * .7 + win * .10);
  // Cord at the waist: two turns of silver thread.
  for (int i = 0; i < 2; i++) {
    float w = .158 + .010 * float(i), k = p.x / w, y = p.y - (.072 - float(i) * .034) + .030 * sqrt(max(0., 1. - k * k)), t = smoothstep(.0135, .0095, abs(y)) * step(abs(k), 1.) * in_, round_ = sqrt(max(0., 1. - pow(y / .0135, 2.)));
    float twist = .5 + .5 * sin(asin(clamp(k, -1., 1.)) * 34. + y * 230.); vec3 silk = mix(vec3(.34, .38, .45), vec3(.98, .97, .93), .35 + .5 * twist) * (.35 + .80 * round_) * (.55 + .55 * sqrt(max(0., 1. - k * k)));
    c = mix(c, silk, t); a = max(a, t);
  }
  float near = ring * step(m.y, .12); c = mix(c, metal * (1. + flash) + BODY * flash * .8, near); a = max(a, near);
  // A dark hair line keeps it off pale stone.
  float line = smoothstep(.016, .004, abs(d + .002)) * (1. - near); c = mix(c, INK * .6, line * .55); a = max(a, line * .75);
#else
  float R = 0.; float lv = mix(-.56, .36, level), tilt = slosh * p.x * .8, wob = .010 * sin(p.x * 17. + time * 3.1) + .007 * sin(p.x * 31. - time * 4.7), top = lv + tilt + wob;
  // Dark air behind the glass, so what glows inside glows.
  float haze = fbm(vec2(p.x * 5. + time * .12, p.y * 4. - time * .16)); c = mix(INK * 1.2, DEEP * .85, .30 + .55 * (1. - nz) + .35 * haze); a = in_ * (.50 + .22 * (1. - nz)); c = c * a + BODY * in_ * .10 * haze * (1. + 5. * flash);
  float wet = in_ * (1. - smoothstep(-.006, .006, p.y - top));
  // Turned round the axis of the glass: the current is seen to go about it.
  float wide = max(.05, sqrt(max(0., nz))) , ang = asin(clamp(p.x / .345, -1., 1.)); vec2 q = vec2(ang * 1.35 + time * .32, p.y * 2.1);
  float v;
#if KIND == 1
  v = fbm(q * vec2(2.6, 2.0) + vec2(0., -time * 1.35) + .7 * fbm(q * 3. - time * .5)); v = pow(v, 1.15) * (1.15 - .35 * smoothstep(-.5, .35, p.y - lv + .5));
#elif KIND == 2
  float k = cells(q * vec2(3.4, 4.2)), k2 = cells(q * vec2(6.5, 8.) + 4.); v = .34 + .20 * fbm(q * 2.) + .42 * smoothstep(.10, .0, k) + .20 * smoothstep(.07, .0, k2) + .14 * smoothstep(.55, .9, k);
#elif KIND == 3
  float w1 = fbm(q * 2.2 + floor(time * 14.) * .37), w2 = fbm(q * 3.1 - floor(time * 11.) * .53 + 9.); v = .22 + .26 * fbm(q * 1.7 + time * .4) + .75 * pow(1. - abs(w1 * 2. - 1.), 16.) + .60 * pow(1. - abs(w2 * 2. - 1.), 20.);
#else
  v = fbm(q * 2.6 + vec2(0., -time * .5) + .6 * fbm(q * 3. + time * .3));
#endif
  float deep = .30 + .70 * nz; vec3 fluid = heat(clamp(v * (.62 + .50 * deep) + .16 * nz + .35 * flash, 0., 1.)) * (.55 + .65 * deep);
  // Light settles in the middle of each bulb.
  fluid += BODY * .55 * exp(-dot(p - vec2(0., -.24), p - vec2(0., -.24)) / .035) * (1. + 1.8 * flash);
  c = mix(c, fluid, wet); a = max(a, wet * .96);
  // The surface: a disc seen from above, brighter at its edge.
  float half_ = sqrt(max(0., .335 * .335 - pow(lv + .235, 2.))); half_ = lv > .05 ? sqrt(max(0., .195 * .195 - pow(lv - .215, 2.))) : max(half_, .10); half_ = max(half_, .07) - .012;
  vec2 u = vec2(p.x / half_, (p.y - top) / (half_ * .27)); float disc = in_ * (1. - smoothstep(.93, 1.03, length(u))) * step(.012, level); vec3 skin = mix(BODY * .9, PALE * 1.15, smoothstep(.35, 1., length(u)) * .8 + .2 * cloud(p * 22. + time)) * (1. + flash);
  c = mix(c, skin, disc * .92); a = max(a, disc * .95);
  // Sparks that rise in it.
  for (int i = 0; i < 7; i++) { float s = float(i), t = fract(time * (.16 + .05 * hash(vec2(s, 1.))) + hash(vec2(s, 2.))); vec2 o = vec2((hash(vec2(s, 3.)) - .5) * .42 + .03 * sin(time * 2. + s), mix(-.54, top - .02, t)); float b = exp(-dot(p - o, p - o) / .00011) * wet * sin(t * 3.14); c += PALE * b * 1.6; }
  c = mix(c, vec3(.004), hole * .82 * step(.0, 1.)); a = max(a, hole * .9); c += BODY * hole * (.25 + 1.6 * flash);
  float far = ring * step(.0, m.y); c = mix(c, metal * .62 + BODY * (.10 + flash), far); a = max(a, far);
#endif
  // Breath of light round it.
#ifndef FRONT
  float out_ = (1. - in_) * exp(-max(0., d) / .055) * (.16 + .20 * level + .9 * flash); c += BODY * out_ * .8; a = max(a, out_ * .25);
#endif
  float whole = max(max(a, 1e-4), max(c.r, max(c.g, c.b)));
  ink = vec4(linearToOutputTexel(vec4(c / whole, 1.)).rgb * whole, a) * seen;
}`;

export class SoulVessel {
  /** Middle of its mouth, in the world: where souls go. */
  readonly mouth = new Vector3();
  /** Metres a screen pixel is there. */
  metre = .01;
  readonly meshes: Mesh<PlaneGeometry, ShaderMaterial>[];
  private readonly own = { time: { value: 0 }, level: { value: 0 }, slosh: { value: 0 }, gulp: { value: 0 }, flash: { value: 0 }, seen: { value: 0 }, frame: { value: [1, 1, 0, 0] } };
  private tilt = 0;
  private spin = 0;
  private dip = 0;
  private speed = 0;
  constructor(scene: Scene, element: Element) {
    this.meshes = [9990.5, 10001].map((order, i) => {
      const m = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT(element), defines: { KIND: KIND[element], ...(i ? { FRONT: 1 } : {}) }, uniforms: this.own, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
      m.name = "souls-vessel-" + i; m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m;
    });
  }
  /** One soul, or the last of a word, has gone in. */
  take(power: number) { const o = this.own; o.gulp.value = 1; o.flash.value = Math.max(o.flash.value, power); this.spin += .55 * power * (Math.random() < .5 ? 1 : -1); this.speed -= 2.4 * power; }
  /** x: its middle, bottom: its foot, high: how tall it is; all in page pixels. */
  place(camera: Camera, W: number, H: number, x: number, bottom: number, high: number, share: number, dt: number, alpha: number, reduced = false) {
    if (reduced) {
      this.spin = this.tilt = this.speed = this.dip = dt = 0;
      this.own.time.value = this.own.slosh.value = this.own.flash.value = this.own.gulp.value = 0;
      this.own.level.value = share ** .62;
    }
    const o = this.own, cam = camera as PerspectiveCamera, tan = 1 / cam.projectionMatrix.elements[5]!, depth = 13, per = 2 * depth * tan / H;
    this.metre = per; o.time.value += dt; o.seen.value = alpha; o.level.value += (share ** .62 - o.level.value) * (1 - Math.exp(-dt / .11));
    // It hangs: a push swings it, the liquid lags behind, and a gulp pulls it down a little and lets it spring back.
    this.spin += (-this.tilt * 90 - this.spin * 5.5) * dt; this.tilt += this.spin * dt; this.speed += (-this.dip * 420 - this.speed * 17) * dt; this.dip += this.speed * dt;
    o.slosh.value += (-this.spin * .30 - o.slosh.value) * (1 - Math.exp(-dt / .07)); o.gulp.value = Math.max(0, o.gulp.value - dt / .24); o.flash.value *= Math.exp(-dt / .16);
    const half = high * .5 * (1 + this.dip * .5), f = o.frame.value; f[0] = high / 1.32 * .5 * per * (1 - this.dip * .4); f[1] = half * per; f[2] = this.tilt * .22 + .02 * Math.sin(o.time.value * .9); f[3] = 0;
    const cx = (x - W / 2) * per, cy = (H / 2 - bottom + high * .5) * per;
    for (const m of this.meshes) {
      m.position.set(cx, cy, -depth).applyMatrix4(cam.matrixWorld);
      m.updateMatrixWorld();
    }
    this.mouth.set(cx - Math.sin(f[2]!) * high * .43 * per, cy + high * (.590 / 1.32) * per, -depth).applyMatrix4(cam.matrixWorld);
  }
  dispose() { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
