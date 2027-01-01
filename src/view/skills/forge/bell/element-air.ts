// Source: games/.wt-ic-lab-bell/src/lab/element-air.ts sha256 bcfea03c2a0e @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise; in the game: the window of warm light has soft edges).
/** The air of a skill: steam, smoke, dust or spores that roll out of it over the whole picture (Claude, 23/12/2026; owner: "có hiệu ứng hơi nước,
 * khói lửa ảnh hưởng tới màn hình hơn… hệ thổ và các hệ khác cũng cần có hiệu ứng tương tự"). It is written into the refraction pass that runs
 * anyway: no new draw, no new target. Thick at the rims of the picture and in the front that the blow drives, thin over the fight. */
import * as THREE from "three";

export type AirKind = "bell" | "steam" | "fire" | "dust" | "glint" | "spore" | "void" | "sand" | "gore" | "fume";
interface Air { kind: AirKind; dark: readonly number[]; body: readonly number[]; hot: readonly number[]; thick: number; bits: number; rise: number; wet: number; shimmer: number }
/** dark: the shaded side · body: lit · hot: near the light. thick 0…1, bits: specks in the air, rise: which way they go, wet: drops on the lens, shimmer: hot air. */
export const AIR: Record<string, Air> = {
  // The great bell: a blue night with gold dust in it.
  bell: { kind: "bell", dark: [.005, .010, .030], body: [.050, .085, .185], hot: [1.20, .82, .36], thick: .84, bits: 1, rise: -.10, wet: 0, shimmer: .3 },
  water: { kind: "steam", dark: [.020, .085, .115], body: [.20, .50, .58], hot: [.75, 1.25, 1.35], thick: .80, bits: .55, rise: -.55, wet: 1, shimmer: 0 },
  fire: { kind: "fire", dark: [.012, .006, .005], body: [.30, .065, .018], hot: [1.5, .46, .08], thick: .95, bits: 1, rise: .85, wet: 0, shimmer: 1 },
  earth: { kind: "dust", dark: [.040, .026, .014], body: [.38, .24, .11], hot: [1.05, .68, .30], thick: .95, bits: .7, rise: .12, wet: 0, shimmer: .15 },
  metal: { kind: "glint", dark: [.022, .024, .030], body: [.26, .27, .31], hot: [1.15, .95, .66], thick: .60, bits: 1, rise: .20, wet: 0, shimmer: .25 },
  wood: { kind: "spore", dark: [.008, .030, .014], body: [.09, .30, .11], hot: [.60, 1.05, .34], thick: .70, bits: .9, rise: .16, wet: 0, shimmer: 0 },
  space: { kind: "void", dark: [.010, .005, .030], body: [.15, .075, .42], hot: [.78, .62, 1.5], thick: .90, bits: 1, rise: 0, wet: 0, shimmer: .5 },
  time: { kind: "sand", dark: [.032, .022, .010], body: [.36, .24, .09], hot: [1.20, .88, .40], thick: .78, bits: 1, rise: -.22, wet: 0, shimmer: .3 },
  blood: { kind: "gore", dark: [.022, .001, .003], body: [.26, .012, .016], hot: [1.0, .11, .07], thick: .85, bits: .6, rise: .10, wet: .8, shimmer: 0 },
  poison: { kind: "fume", dark: [.012, .020, .012], body: [.13, .27, .035], hot: [.62, 1.05, .14], thick: .95, bits: .7, rise: .30, wet: .45, shimmer: .2 },
};
const v3 = (c: readonly number[]) => new THREE.Vector3(c[0], c[1], c[2]);

export class ElementAir {
  private readonly u: Record<string, THREE.IUniform>;
  private readonly at = new THREE.Vector3();
  private readonly look: Air;
  /** 0…1: what is dark and colourless goes night blue; light of any colour is left alone. */
  readonly night = { value: 0 }; /** Part of the picture whose warm light is left as it is: middle (uv), half width and half height (of the picture's height); z 0: none. */ readonly keep = new THREE.Vector4();
  constructor(material: THREE.ShaderMaterial, element: string, noise: { value: THREE.Texture }) {
    const a = this.look = AIR[element]!;
    this.u = { uAirNoise: noise, uAir: { value: new THREE.Vector4() }, uAirAt: { value: new THREE.Vector4(.5, .5, 0, 0) }, uAirDark: { value: v3(a.dark) }, uAirBody: { value: v3(a.body) }, uAirHot: { value: v3(a.hot) }, uAirHow: { value: new THREE.Vector4(a.bits, a.rise, a.wet, a.shimmer) }, uAirNight: this.night, uAirKeep: { value: this.keep } };
    Object.assign(material.uniforms, this.u);
    const main = "void main() {", end = "if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.);", bend = "vec2(1. / uAspect, 1.) : vec2(0.);";
    if (!material.fragmentShader.includes(end) || !material.fragmentShader.includes(bend)) throw new Error("element-air: the refraction shader moved");
    material.fragmentShader = material.fragmentShader.replace(main, /* glsl */`
      uniform float uAirNight; uniform vec4 uAirKeep; uniform sampler2D uAirNoise; uniform vec4 uAir, uAirAt, uAirHow; uniform vec3 uAirDark, uAirBody, uAirHot; // air: thickness, seconds, light, seed · at: place on the picture, front radius, front strength
      float airHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // Specks in the air: one to a cell, each with its own way and blink.
      float airBits(vec2 p, float cells, float t, float size, vec2 way) {
        p = p * cells - way * t * cells; vec2 id = floor(p), f = fract(p) - .5; float h = airHash(id), h2 = airHash(id + 7.3); vec2 o = vec2(sin(t * (1. + 2. * h) + h * 40.), cos(t * (.8 + 2. * h2) + h2 * 40.)) * .27; f -= o;
        vec2 along = normalize(way + vec2(.0001, .02)); float a = dot(f, along), b = dot(f, vec2(-along.y, along.x)), r = size * (.30 + 1.25 * h2 * h2 * h2); return step(.72, h) * smoothstep(r, r * .15, length(vec2(a * mix(1., .38, min(1., length(way) * 2.)), b))) * (.4 + .6 * sin(t * (3. + 7. * h) + h * 60.) * .5 + .3);
      }
      void main() {`).replace(bend, bend + /* glsl */`
          if (uAir.x > .004) {
            vec2 mid = vUv - .5; float rim = smoothstep(.26, .72, length(mid * vec2(1.05, .95)));
            if (uAirHow.w > 0.) { vec2 s = texture2D(uAirNoise, vUv * vec2(1.7, 1.1) - vec2(0., uAir.y * .55)).rg - .5, s2 = texture2D(uAirNoise, vUv * vec2(4.1, 2.6) - vec2(.1, uAir.y * 1.2)).gb - .5; w += (s * .7 + s2 * .3) * vec2(.0035, .0060) * uAirHow.w * uAir.x * (.35 + .65 * rim); }
            if (uAirHow.z > 0.) { // drops on the lens, near the rim, sliding a little
              for (int i = 0; i < 2; i++) { float n = i == 0 ? 7. : 13.; vec2 p = vUv * vec2(uAspect, 1.) * n; p.y += uAir.y * (.10 + .12 * airHash(vec2(floor(p.x), uAir.w))) * n * .35; vec2 id = floor(p), f = fract(p) - .5; float h = airHash(id + uAir.w); f -= (vec2(h, airHash(id + 3.1)) - .5) * .45; f.y *= .82; float r = .10 + .20 * h * h, d = length(f) / r;
                if (h > .50) w += -f * smoothstep(1., .55, d) * (.55 / n) * rim * uAirHow.z * min(1., uAir.x * 1.6) * vec2(1. / uAspect, 1.); }
            }
          }`  ).replace(end, /* glsl */`
          if (uAirNight > .004) { float top = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b)), lone = smoothstep(.22, .58, (top - low) / max(top, .004)) * smoothstep(.012, .05, top), l = dot(c, vec3(.2126, .7152, .0722)); vec3 blue = l * vec3(.62, .88, 1.52) + vec3(.0006, .0016, .0050); c = mix(c, blue, uAirNight * (1. - lone) * (1. - smoothstep(.16, .60, top))); /* foes are warm on a blue court: they are lifted out of the night */ /* …but not what shines inside the bell itself (keep: middle, half width, half height) */ float out_ = uAirKeep.z > 0. ? smoothstep(.98, 1.9, pow(pow(abs((vUv.x - uAirKeep.x) * uAspect) / uAirKeep.z, 4.) + pow(abs(vUv.y - uAirKeep.y) / uAirKeep.w, 4.), .25)) : 1.; /* in the game: no edge */ c *= 1. + out_ * .85 * uAirNight * lone * smoothstep(.0, .10, c.r - c.b) * smoothstep(.055, .13, top) * (1. - smoothstep(.40, .80, top)); }
          if (uAir.x > .004) {
            vec2 p = (vUv - uAirAt.xy) * vec2(uAspect, 1.), mid = vUv - .5; float r = length(p), t = uAir.y, rim = smoothstep(.20, .74, length(mid * vec2(1.05, 1.0)) + .10 * sin(vUv.x * 7. + uAir.w));
            // Blown outwards without ever being drawn into rings: two short pushes that fade into one another.
            vec2 way = p / max(r, .05), q = p * .50 + vec2(uAir.w, uAirHow.y * -t * .07); float ph = fract(t * .22), ph2 = fract(ph + .5), mixP = abs(ph * 2. - 1.); vec2 b = texture2D(uAirNoise, q * .8 + t * .012).rb - .5;
            float n1 = mix(texture2D(uAirNoise, q + b * .20 - way * ph * .20).g, texture2D(uAirNoise, q + .37 + b * .20 - way * ph2 * .20).g, mixP), n2 = texture2D(uAirNoise, q * 2.3 + b * .5 - vec2(t * .03, t * uAirHow.y * .16)).r, n3 = texture2D(uAirNoise, q * 5.1 - b * .6 - vec2(0., t * uAirHow.y * .3)).b, n = clamp((n1 * .60 + n2 * .28 + n3 * .12 - .5) * 1.75 + .5, 0., 1.);
            // The rims hold it; the front the blow drives sweeps it outwards; the middle keeps a veil only.
            float front = uAirAt.w * exp(-pow((r - uAirAt.z * (.86 + .30 * n1)) / (.10 + .16 * uAirAt.z), 2.)), mass = clamp((.20 + .85 * rim) * smoothstep(.16, .92, n + .30 * rim) + front * smoothstep(.22, .85, n), 0., 1.);
            float lightIn = uAir.z * exp(-r * 2.1) + .16, side = clamp(.5 + 2.4 * (mix(texture2D(uAirNoise, q - way * (.035 + ph * .20) + b * .20).g, texture2D(uAirNoise, q + .37 - way * (.035 + ph2 * .20) + b * .20).g, mixP) - n1), 0., 1.);
            vec3 cloud = mix(uAirDark, uAirBody, clamp(.15 + .55 * n + .7 * side * lightIn, 0., 1.)) * (.55 + 1.1 * lightIn) + uAirHot * (side * side * lightIn * .34 + front * .30 * n * n);
            float al = mass * uAir.x * .74 * (1. - .55 * smoothstep(.7, 1.8, peak)); c = mix(c, cloud, al);
            // Light of the element on everything near it.
            c += uAirHot * uAir.z * exp(-r * r * 9.) * .050 * (1. - smoothstep(.4, 1.3, peak));
            vec2 drift = vec2(.045, uAirHow.y); float bits = airBits(vUv * vec2(uAspect, 1.) + uAir.w, 13., t, .10, drift) + .8 * airBits(vUv * vec2(uAspect, 1.) + 3.7 + uAir.w, 22., t, .12, drift * 1.4);
            c += uAirHot * bits * uAirHow.x * uAir.x * (.22 + .78 * rim + .6 * front) * 1.9;
          }
          ` + end);
    material.needsUpdate = true;
  }
  /** t seconds; `thick` 0…1 of the element's own; `light` the glow in the middle; `front` 0…1 out to the corners, with its strength. */
  set(t: number, thick: number, light: number, at: THREE.Vector3, camera: THREE.Camera, front: number, push: number, seed: number) {
    this.at.copy(at).project(camera); (this.u.uAir!.value as THREE.Vector4).set(thick * this.look.thick, t, light, seed % 3.7); (this.u.uAirAt!.value as THREE.Vector4).set(.5 + .5 * this.at.x, .5 + .5 * this.at.y, front, push);
  }
  off() { (this.u.uAir!.value as THREE.Vector4).x = 0; }
}
