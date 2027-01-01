// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-pit.ts sha256 a848f5503643 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The shaft the rock left (Claude, 24/12/2026, r11: "a dark blurred flat hole"). One looks down it: walls of broken rock with ledges, far below a floor of melt that rises, boils, lights the walls,
 * and sinks again. Marched inside the mouth of the bowl that `Holes` digs, whose rim and lip stay as they are. */
import * as THREE from "three";
import { LIB, type Kit } from "./element-gather-kit";
import { STONE, type Mineral } from "./meteor-fall-stone";

export class Well {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly u: Record<string, THREE.IUniform>;
  constructor(parent: THREE.Object3D, kit: Kit, rock: Mineral, order: number) {
    this.u = { uRamp: { value: kit.tone.ramp }, uNoise: kit.tone.grain, uVol: kit.vol, uTime: kit.tone.time, uRock: rock, uDay: { value: 1 }, uC: { value: new THREE.Vector3() }, uR: { value: 3.6 }, uSd: { value: 0 }, uLevel: { value: -7 }, uHot: { value: 0 }, uBoil: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: "uniform vec3 uC; uniform float uR; varying vec3 vW; void main() { vW = vec3(uC.x + position.x * uR * 1.35, .10, uC.z + position.z * uR * 1.35); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }",
      fragmentShader: LIB + STONE + /* glsl */ `uniform mat4 projectionMatrix; uniform vec3 uC; uniform float uR, uSd, uLevel, uHot, uBoil; varying vec3 vW;
      float mouth(vec2 o) { vec2 d = normalize(o + 1e-4); float n = textureLod(uNoise, d * .19 + uSd, 1.).r - .5, m = textureLod(uNoise, d * .62 + uSd * 2.1, 1.).g - .5; return uR * (1. + .30 * n + .16 * m); }
      /** Metres of free air to the rock, inside the shaft. */
      float air1(vec3 p) {
        // Quarry walls: the rock has broken in blocks, sector by sector and course by course, each standing out more or less, with dark joints between.
        float r = length(p.xz), down = max(0., -p.y); vec2 d = p.xz / max(r, .01); float bend = textureLod(uNoise, d * .23 + uSd, 2.).r - .5, sec = (atan(d.y, d.x) / 6.2831853 + .5) * 13. + 1.5 * bend, id = floor(sec), fs = sec - id, tall = 1.25 + .7 * h11(id * 3.1 + uSd), lay = down / tall + h11(id * 5.7) + .10 * (fs - .5), ly = floor(lay), fl = lay - ly;
        float out1 = .10 + 1.05 * h11(id * 7.13 + ly * 3.37 + uSd) + .34 * (h11(id * 2.7 + ly * 9.1) - .5) * (fs - .5) * 2., joint = max(smoothstep(.075, .0, min(fs, 1. - fs)), smoothstep(.070, .0, min(fl, 1. - fl))), chip = textureLod(uVol, p * .42 + uSd, 0.).g - .45;
        float R = mix(mouth(p.xz), uR * .96, smoothstep(.1, 1.5, down)) * (1.01 - .012 * down) + .55 * (textureLod(uVol, p * .15 + uSd * 2., 0.).b - .5) * smoothstep(.2, 1.2, down); return (R - r - smoothstep(.05, .7, down) * (out1 - .42 * joint) - .24 * chip) * .55; }
      /** Heat of the melt at (x, z): dark skin torn into rafts, bright between them, bubbles that swell and burst. */
      float melt(vec2 q, out float dome) {
        vec2 d = vec2(textureLod(uNoise, q * .060 + uTime * .021, 0.).r, textureLod(uNoise, q * .060 + .5 - uTime * .017, 0.).g) - .5, p = q + d * 2.6; float a = textureLod(uVol, vec3(p * .16, uTime * .07), 0.).g, b = textureLod(uVol, vec3(p * .47 + a * .2, uTime * .13), 0.).g, seam = 1. - smoothstep(.0, .10, abs(a * .6 + b * .4 - .47)), T = .20 + .62 * smoothstep(.62, .34, a) + .34 * seam + .22 * (b - .5); dome = 0.;
        for (int k = 0; k < 2; k++) { float w = k == 0 ? 1.55 : .95; vec2 g = q / w + float(k) * 7.3, c0 = floor(g); for (int i = 0; i < 4; i++) { vec2 c = c0 + vec2(float(i % 2), float(i / 2)) - step(fract(g), vec2(.5)); float id = dot(c, vec2(12.7, 31.1)) + float(k) * 50., span = mix(1.1, .50, uBoil) * (.8 + .5 * h11(id * 1.3)), clock = uTime / span + h11(id * 2.1), n = floor(clock), u = clock - n; vec2 at = c + .5 + .55 * (vec2(h11(id + n * 3.7), h11(id * 1.9 + n * 5.1)) - .5); if (h11(id * .77 + n * 1.7) > .30 + .60 * uBoil) continue; float r = length(g - at + (vec2(a, b) - .45) * .55) * w, R = w * .40 * smoothstep(0., .72, u) + .02, ring = exp(-pow((r - R * .82) / (w * .13), 2.)) * smoothstep(.30, .62, b + .3 * (h11(id + n) - .5)); T += (u < .74 ? .30 * ring + .20 * smoothstep(R, R * .2, r) : .62 * smoothstep(R * 1.5, 0., r) * (1. - (u - .74) / .26)) * (.4 + .6 * uBoil); if (u < .74) dome = max(dome, smoothstep(R, 0., r) * u); } }
        return T; }
      void main() {
        vec3 rd = normalize(vW - cameraPosition), o = vW - uC; float open = air1(vec3(o.x, 0., o.z)), al = smoothstep(.0, .16, open); if (al < .02) discard; vec3 p = o; float t = 0., d = 1.; bool wet = false; float floor1 = (uLevel - o.y) / rd.y;
        for (int i = 0; i < 52; i++) { if (uHot < .06 && i > 17) break; p = o + rd * t; if (p.y < uLevel) { wet = true; break; } d = air1(p); if (d < .025 && t > .02) break; t += clamp(d, uHot < .06 ? .16 : .035, uHot < .06 ? 1.6 : .9); } if (wet) { t = floor1; p = o + rd * t; } else for (int i = 0; i < 4; i++) { t += air1(p) * .8; p = o + rd * t; } // onto the rock itself: stopping short of it draws contour lines
        float dome = 0., T = wet && uHot > .06 ? melt(p.xz, dome) : .25, breath = .90 + .10 * sin(uTime * 5.3) * sin(uTime * 3.1), high = p.y - uLevel; vec3 c;
        if (wet) { float side = air1(p) / .62; T = T * (.52 + .50 * uHot) * mix(.50, 1., smoothstep(.0, .55, side)) + .10 * smoothstep(.34, .02, side) * uHot; T = .94 * (1. - exp(-1.15 * T * T - .25 * T)); c = heat(T) * smoothstep(.10, .50, T) * (.30 + .95 * T) * mix(.05, 1., smoothstep(0., .45, uHot)) + vec3(.012, .009, .008); }
        else {
          vec2 e = vec2(.085, 0.); vec3 N = -normalize(vec3(air1(p + e.xyy) - air1(p - e.xyy), air1(p + e.yxy) - air1(p - e.yxy), air1(p + e.yyx) - air1(p - e.yyx))); N = -N; vec4 s1 = textureLod(uVol, p * .62 + uSd, 0.), s2 = textureLod(uVol, p * 1.9 + uSd * 3., 0.); float g = .20 + 1.05 * (s1.g - .22), f = .30 + .9 * s2.r; N = normalize(N + .75 * (s1.rgb - .5) + .55 * (s2.rgb - .5));
          vec3 rock = mix(vec3(.026, .023, .024), vec3(.150, .140, .140), smoothstep(.10, .85, g)) * (.70 + .45 * f), up = normalize(vec3(-p.x * .9, -high * .55 - .5, -p.z * .9)); float lamp = (pow(max(0., dot(N, up)), 1.4) * 1.5 + .035) * exp(-high * mix(.95, .52, clamp(uHot * .8, 0., 1.))), crack = smoothstep(.055, .0, abs(textureLod(uVol, p * .30 + uSd * 2., 0.).g - .47)) * exp(-high * .55);
          c = rock * (vec3(1.0, .31, .065) * lamp * 17. * uHot * breath + vec3(.94, .84, .76) * (.20 + .95 * max(0., dot(N, KEY))) * exp(p.y * .34) * uDay * .9); float T2 = crack * (.30 + .34 * uHot) + .34 * smoothstep(.55, .0, high) * uHot; c += heat(T2) * smoothstep(.12, .5, T2) * (.3 + T2); }
        c += heat(.40) * uHot * .018 * (1. - exp(-t * .28)) * exp(-max(0., high) * .22); // hot air in the shaft
        gl_FragColor = vec4(c, 1.) * al; vec3 r2 = vW - cameraPosition, h = cameraPosition + r2 * ((.215 - cameraPosition.y) / r2.y); vec4 z = projectionMatrix * viewMatrix * vec4(h, 1.); gl_FragDepth = .5 + .5 * z.z / z.w;
      }` })); this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-well"; parent.add(this.mesh);
  }
  hide() { this.mesh.visible = false; }
  /** Over the bowl of radius `r` whose seed (as given to `Holes.add`) is `seed`. */
  place(c: THREE.Vector3, r: number, seed: number) { (this.u.uC!.value as THREE.Vector3).set(c.x, 0, c.z); this.u.uR!.value = r; this.u.uSd!.value = seed * .173 % 5; }
  show(level: number, hot: number, boil: number, day: number) { this.u.uLevel!.value = level; this.u.uHot!.value = hot; this.u.uBoil!.value = boil; this.u.uDay!.value = day; this.mesh.visible = true; }
}
