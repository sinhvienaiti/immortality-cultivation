// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon-body.ts sha256 a4dce2d5c5cc @24/12/2026
/** The dragon on its flight (Claude, 23/12/2026): the form of coiling-dragon-form.ts bent along the line in the vertex shader, one material for
 * all of it. The jaw hangs on a hinge, the face changes with the mood, the limbs swing at the shoulder. */
import * as THREE from "three";
import { dragonGeometry, HINGE, LONG, SKULL } from "./coiling-dragon-form";
import { coat, four, steps, type Element } from "./coiling-dragon-elements";
import { MATTER } from "./coiling-dragon-sea";
import { CAP, LINES, STEP } from "./coiling-dragon-path";

export { LONG, SKULL };
type P3 = readonly [number, number, number];

/** GLSL: reads a flight at distance `d`. */
export const FLIGHT_GLSL = /* glsl */`
  uniform highp sampler2D uPath;
  void flight(int line, float d, out vec3 p, out vec3 t, out vec3 u) {
    float n = texelFetch(uPath, ivec2(0, line * 3), 0).w, x = clamp(d / ${STEP}, 0., n - 1.001); int i = int(x); float f = x - float(i); ivec2 a = ivec2(i, line * 3), b = a + ivec2(1, 0);
    p = mix(texelFetch(uPath, a, 0).xyz, texelFetch(uPath, b, 0).xyz, f); t = normalize(mix(texelFetch(uPath, a + ivec2(0, 1), 0).xyz, texelFetch(uPath, b + ivec2(0, 1), 0).xyz, f));
    u = mix(texelFetch(uPath, a + ivec2(0, 2), 0).xyz, texelFetch(uPath, b + ivec2(0, 2), 0).xyz, f); u = normalize(u - t * dot(u, t)); p += t * (d - x * ${STEP});
  }`;
void CAP; void LINES;

export interface DragonPose {
  line: number; /** Distance of the nose along the flight. */ d: number; scale: number; seed: number;
  /** The body shows between these two distances of the flight (out of the floor, into the floor). */ from: number; to: number;
  gain: number; /** 0 whole, 1 all dust. */ dust: number;
  /** Jaw, radians. */ jaw: number; /** Side the mane, whiskers and tail are thrown to, world metres. */ sway: THREE.Vector3;
  /** Turn of the head against the neck: to the side, up. */ look: readonly [number, number];
  /** 0 the azure one, 1 the gold ones. */ hue: number;
  /** 0 calm majesty, 1 fury: brow, lip, nostril, pupil. */ mood: number;
}

export class DragonMesh {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly triangles: number;
  private readonly rows: THREE.InstancedBufferAttribute[];
  private n = 0;
  constructor(parent: THREE.Object3D, path: THREE.Texture, noise: { value: THREE.Texture | null }, time: { value: number }, e: Element, full = 1, cap = LINES, body?: ReturnType<typeof dragonGeometry>) {
    const { geometry, triangles } = body ?? dragonGeometry(full); this.triangles = triangles;
    this.rows = ["iA", "iB", "iC", "iD"].map(name => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a; });
    geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uPath: { value: path }, uNoise: noise, uTime: time, uRamp: steps(e.body), uGold: steps(e.rim), uWarm: steps(e.kin), uCoat: coat(e.coat), uCoat2: coat(e.kinCoat), uMatter: steps(e.matter), uSkin: four(e.skin), uSkin2: four(e.skin2), uForm: four(e.form), uMask: { value: 0 } },
      vertexShader: /* glsl */`
      attribute vec3 aKind, aFlow; attribute vec4 aFace; attribute vec4 iA, iB, iC, iD; // line, nose, scale, seed · from, to, gain, dust · sway, jaw · look, hue, mood
      uniform float uTime; uniform vec4 uForm; varying vec3 vN, vW, vKind; varying vec4 vS, vB, vX; varying vec4 vFlow; varying float vUp, vCoat; // vX: hue, mood, gaze · vFlow: loose, phase, limb, seed
      ${FLIGHT_GLSL}
      void swing(inout vec2 v, float a) { float c = cos(a), s = sin(a); v = vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
      void main() {
        vec3 q = position, n = normal; float sc = iA.z, seed = iA.w, loose = max(0., aFlow.x), ph = aFlow.y * 2.4 + seed, limb = step(1.5, aFace.w);
        // Each element has its own build: the mane longer or lifted, the antlers thrown back or up, the saw on the back higher.
        if (aKind.x > 10.5) { q.z += loose * uForm.x * 2.4; q.y += loose * loose * uForm.y * 1.5 * step(2.6, position.z); }
        else if (abs(aKind.x - 2.) < .5 && limb < .5) { float h = max(0., q.y - .9); q.z += uForm.z * h * h * .16; q.y -= abs(uForm.z) * h * h * .025; }
        else if (abs(aKind.x - 5.) < .5 && aFlow.z < .5) q.y += aKind.y * uForm.w * .8 * step(6., position.z);
        if (aFace.w < -.5) { // the lower jaw, its teeth, tongue and beard on one hinge
          const vec2 H = vec2(${HINGE[0].toFixed(3)}, ${HINGE[1].toFixed(3)}); vec2 h = q.yz - H; swing(h, iC.w * (abs(aKind.x - 8.) < .5 ? .80 : 1.)); q.yz = h + H; swing(n.yz, iC.w);
          if (abs(aKind.x - 8.) < .5) { q.y += (.05 * sin(uTime * 2.3 + seed) + .16 * iC.w * sin(uTime * 9. + seed)) * aKind.y * aKind.y; q.z -= .22 * iC.w * aKind.y; }
        } else if (aFace.w > .5 && aFace.w < 1.5) q += aFace.xyz * iD.w;
        else if (limb > .5) { // a slow stroke from the shoulder that runs down to the claws a beat later, and lags in the turn
          float L = aFace.w - 2., k = uTime * 2.7 + aFlow.y * 0. + seed + aFace.x * 2.6 + aFace.z * .21, a = (.20 * sin(k)) * (.35 + .65 * L) + .34 * L * L * sin(k - 1.25) - .10;
          vec2 h = q.yz - aFace.yz; swing(h, a); q.yz = h + aFace.yz; swing(n.yz, a); q.x += .10 * L * L * sin(k * .5 + 1.) * sign(aFace.x);
        }
        // The head turns a little ahead of the neck.
        float hd = smoothstep(${(SKULL + 1.9).toFixed(1)}, ${(SKULL - 2.5).toFixed(1)}, position.z); vec2 lk = iD.xy * hd; float arm = ${(SKULL + .5).toFixed(1)} - q.z;
        q.x += lk.x * arm; q.y += lk.y * arm;
        // Breath; loose parts stream: a wave runs out to their tips.
        float back = q.z; float breath = 1. + .035 * sin(uTime * 2.1 + seed - back * .22) * step(aKind.x, .5) * smoothstep(5., 9., back) * (1. - limb); q.xy *= breath;
        float wv = uTime * 7.4 + ph - aKind.y * 3.1, len = loose * (abs(aKind.x - 6.) < .5 ? 1.0 : .52);
        if (aKind.x > 10.5) { float m1 = uTime * 3.5 - q.z * .46 + seed, m2 = uTime * 6.6 + ph - aKind.y * 4.2; q.x += loose * (.40 * sin(m1) + .17 * sin(m2)); q.y += loose * (.34 * sin(m1 * .87 + 1.2 + q.x * .3) + .15 * cos(m2 * .9)); }
        else { q.x += len * sin(wv) * .62; q.y += len * (cos(wv * .83 + ph) * .46); }
        // On the head the line is followed only in part, so the skull stays hard while the neck bends.
        float d = iA.y - back * sc, neck = iA.y - ${SKULL.toFixed(2)} * sc; vec3 p, t, u, p1, t1, u1; int line = int(iA.x + .5);
        float hard = smoothstep(${(SKULL + 1.6).toFixed(1)}, ${(SKULL - .8).toFixed(1)}, min(position.z, back));
        if (abs(aKind.x - 2.) < .5 && limb < .5) hard = 1.; // antlers belong to the skull, however far back they reach
        flight(line, d, p, t, u);
        if (hard > 0.) { flight(line, neck + .35 * max(0., d - neck), p1, t1, u1); vec3 pn, tn, un; flight(line, neck, pn, tn, un); p1 = pn + normalize(tn + t1) * (d - neck); float k = hard * (abs(aKind.x - 2.) < .5 ? 1. : .85); p = mix(p, p1, k); t = normalize(mix(t, t1, k)); u = normalize(mix(u, u1, k)); u = normalize(u - t * dot(u, t)); }
        // A slow swell travels down the body, stronger towards the tail; along the back, never side to side.
        float tail = smoothstep(5., ${LONG.toFixed(1)}, back), run = back * .36 - uTime * 3.1 + seed; p += u * (.32 * tail * sin(run)) * sc;
        vec3 side = cross(t, u); vec3 world = p + (side * q.x + u * q.y) * sc; float end = smoothstep(${(LONG - 12).toFixed(1)}, ${LONG.toFixed(1)}, back); world += iC.xyz * (loose * loose * (aKind.x > 10.5 ? .95 : .55) + .32 * end * end) * sc;
        vN = side * n.x + u * n.y - t * n.z; vW = world; vKind = aKind; vFlow = vec4(loose, aFlow.y, limb, seed); vS = vec4(position.xy, position.z, d); vB = iB; vX = vec4(iD.z, iD.w, iD.xy); vCoat = aFlow.z; vUp = normal.y * sign(dot(normal.xy, position.xy - vec2(0., abs(aKind.x - 4.) < .5 ? -.36 : .12)));
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
      fragmentShader: /* glsl */`
      uniform sampler2D uNoise; uniform float uTime; uniform vec3 uRamp[5], uGold[3], uWarm[5], uCoat[25], uCoat2[25]; uniform vec4 uSkin, uSkin2; uniform float uMask; varying vec3 vN, vW, vKind; varying vec4 vS, vB, vX; varying vec4 vFlow; varying float vUp, vCoat;
      vec3 hue(int i) { return mix(uRamp[i], uWarm[i], vX.x); }
      vec3 qi(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(hue(0), hue(1), clamp(h, 0., 1.)); c = mix(c, hue(2), clamp(h - 1., 0., 1.)); c = mix(c, hue(3), clamp(h - 2., 0., 1.)); return mix(c, hue(4), clamp(h - 3., 0., 1.)); }
      // The colours of a part: 1 mane, 2 horn, 3 face, 4 leg, 5 claw; 0 is the body.
      vec3 dye(int i) { return mix(uCoat[i], uCoat2[i], vX.x); }
      vec3 wear(float part, float h) { if (part < .5) return qi(h); int i = int(part - .5) * 5; h = clamp(h, 0., 1.) * 4.; vec3 c = mix(dye(i), dye(i + 1), clamp(h, 0., 1.)); c = mix(c, dye(i + 2), clamp(h - 1., 0., 1.)); c = mix(c, dye(i + 3), clamp(h - 2., 0., 1.)); return mix(c, dye(i + 4), clamp(h - 3., 0., 1.)); }
      ${MATTER}
      // A thread of the element that jumps from place to place: how much of it is here.
      float jag(vec2 p, float pace) { float z = floor(uTime * pace), a = texture2D(uNoise, p + vec2(fract(z * .37), fract(z * .61))).g - .5, b = texture2D(uNoise, p * 2.6 + vec2(fract(z * .73), fract(z * .29))).r - .5; return smoothstep(.034, .006, abs(a + b * .22)); }
      // Stands the surface up by a height, from its own slope on the screen.
      vec3 raise(vec3 n, float h, float k) { vec3 dx = dFdx(vW), dy = dFdy(vW), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a); vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(det) * n - clamp(k, 0., 1.) * g); }
      float bump(vec2 d) { return exp(-dot(d, d)); }
      const vec3 SUN = vec3(-.4495, .7992, .4196);
      void main() {
        float kind = vKind.x, u = vKind.y, v = vKind.z, s = vS.z, gain = vB.z, dust = vB.w, mood = vX.y, limb = vFlow.z;
        // Out of the floor and into it: the body starts and ends in a burning, torn edge.
        float tear = texture2D(uNoise, vec2(v * .35 + s * .07, s * .11 - uTime * .4)).g - .5, in0 = vS.w - vB.x + tear * 2.4, in1 = vB.y - vS.w + tear * 1.6, open = min(in0, in1); if (open < 0.) discard;
        float brand = smoothstep(1.15, 0., open);
        // Dust: eaten from the tail up along the noise.
        if (dust > 0.) { float e = texture2D(uNoise, vec2(v * .4 + s * .19, vFlow.x + s * .07)).r * .55 + texture2D(uNoise, vW.xz * .16 + vW.y * .11).g * .45 + (.5 - s / 72.) * .5; float g = dust * 1.25; if (e < g - .02) discard; brand = max(brand, smoothstep(g + .055, g, e)); }
        vec3 n = normalize(vN), e = normalize(cameraPosition - vW); if (dot(n, e) < 0.) { if (abs(kind - 6.) < .5) discard; n = -n; } // whiskers show one side only, or their two skins would band
        // Two streams of light run back through the body, one broad, one fine.
        float w1 = texture2D(uNoise, vec2(s * .045 + uTime * .16, v * .22)).r - .5;
        float flow = texture2D(uNoise, vec2(s * .075 + uTime * .42, v * .42 + w1 * .5)).b, fine = texture2D(uNoise, vec2(s * .20 + uTime * .95, v * .95 + w1)).b, stream = smoothstep(.50, .86, flow * .62 + fine * .42);
        float gleam = pow(.5 + .5 * sin(s * .42 - uTime * 5.2), 18.), s0 = s / 1.3, av = abs(v), px = length(fwidth(vS.xyz));
        bool jaw = abs(kind - 4.) < .5, hide = kind < .5 || jaw; float body = hide && !jaw ? smoothstep(4.0, 5.2, s0) : 0., lip = 0., pit = 0., f = 0., scaly = 0., belly = 0., plate = 0., cell = 0.;
        if (hide) {
          // Scales: overlapping rows, each dark at the root and lit at its lip; small ones on the brow and the cheeks, none on the nose.
          float small = jaw ? smoothstep(.9, 2.2, s0) : (1. - body) * smoothstep(.42, 1.7, s0);
          vec2 q = limb > .5 ? vec2(v * 3.5, u * 7.) : small > 0. && body < .5 ? vec2(v * 13., s0 / .185) : vec2(v * 9., s / .36); float row = floor(q.y), x = fract(q.x + .5 * mod(row, 2.)) - .5; f = q.y - row; cell = fract(sin(dot(vec2(row, floor(q.x + .5 * mod(row, 2.))), vec2(12.9, 78.2))) * 4375.5); float r = length(vec2(x * 1.75, f)); lip = smoothstep(.66, .93, r) * smoothstep(1.12, .97, r); pit = smoothstep(.98, 1.10, r);
          belly = limb > .5 ? 0. : jaw ? smoothstep(.55, .75, av) : smoothstep(.64, .80, av) * smoothstep(3.6, 4.9, s0); plate = abs(fract(s / (jaw ? .30 : .56)) - .5) * 2.;
          scaly = max(max(body, limb), small * .75) * (1. - belly);
          float relief = (f * .55 - pit * .55) * scaly + (1. - smoothstep(.70, .98, plate)) * .5 * belly; n = raise(n, relief * .055, smoothstep(.085, .02, px));
        } else if (abs(kind - 2.) < .5) n = raise(n, v * .035, smoothstep(.07, .02, px));
        float face = clamp(dot(n, e), 0., 1.), rim = pow(1. - face, 2.6);
        // One light over the shoulder, one low bounce: form first; and a hard highlight, for these are things one could touch.
        float key = clamp(dot(n, SUN) * .62 + .38, 0., 1.), under = clamp(-n.y, 0., 1.), form = key * key * (3. - 2. * key), hv = clamp(dot(n, normalize(SUN + e)), 0., 1.);
        vec3 c; float a = .96, edge = 0.;
        if (hide) {
          float h = .02 + .37 * form, sc = (f * .9 - .45) * .16 + lip * .20 - pit * .16; h += sc * scaly * (.30 + form);
          h = mix(h, .10 + .46 * form - .26 * smoothstep(.70, .96, plate) + .12 * (1. - plate), belly); h -= .10 * under * (1. - belly * .6);
          float kohl = 0., headed = jaw ? 1. : (1. - body) * (1. - limb);
          if (headed > 0.) {
            float hollow = jaw ? 0. : u; h += headed * (clamp(hollow * .20, -.20, .17) + .06 * smoothstep(1.5, .3, s0) * form);
            // Dark paint round the eye, running back from its corner, so the eye burns out of it.
            if (!jaw) { vec2 o = vec2((s0 - 2.02) / .54, (av - .292) / .080), tailo = vec2((s0 - 2.85) / .66, (av - .28 + .035 * (s0 - 2.6)) / .036); kohl = headed * max(.90 * max(bump(o), .85 * bump(tailo)), .96 * bump(vec2((s0 - .33) / .10, (av - .352) / .040))); h *= 1. - kohl; }
          }
          float masked = jaw ? 1. : (1. - smoothstep(3.3, 4.3, s0)) * (1. - limb);
          h += stream * (.34 + .26 * form) * (1. - .5 * belly) * mix(1., .30, headed) * (1. - .6 * limb); c = qi(min(h, .80));
          if (masked > 0.) c = mix(c, wear(3., clamp((h * 1.05 - .05 + .27 * form) * (1. - kohl) + (lip * .8 - pit * 1.2) * .13 * scaly, 0., .68)), masked); if (limb > .5) c = wear(4., clamp(h * 1.15 + .04 + .14 * form, 0., .82));
          c += hue(3) * lip * gleam * .60 * body * (.3 + form);
          edge = rim * (.85 + .7 * stream) * mix(1., .75, headed);
          c = mix(c, uGold[0] * (.25 + .75 * form), lip * form * .30 * scaly); c += uGold[0] * belly * (1. - plate) * form * mix(.10, .22, headed);
          c += mix(hue(3) * .70 + vec3(.10, .16, .20), wear(limb > .5 ? 4. : 3., .94) * .85, max(masked, limb)) * pow(hv, 34.) * (.35 + .65 * scaly) * .70 * (1. - .75 * uSkin2.x);
          // The element alive in the skin.
          if (uSkin.x > 0. && s0 > 3.2) { // light in the seams: it wanders along the body and breathes
            float m1 = texture2D(uNoise, vec2(s * .050 - uTime * .045 * uSkin2.y, v * .40)).g, m2 = texture2D(uNoise, vec2(s * .17 + uTime * .10 * uSkin2.y, v * 1.1)).r, on = smoothstep(.47, .68, m1 * .65 + m2 * .35 + .08 * sin(uTime * 2.2 * uSkin2.y - s * .5)) * smoothstep(3.2, 5.2, s0), seam = belly * smoothstep(.70, .97, plate);
            c = mix(c, matter(.38 + .60 * on), clamp(max(pit * pit * scaly, seam * .8) * (.10 + 1.1 * on), 0., 1.) * uSkin.x); c += matter(.34 + .20 * on) * (1. - f) * scaly * on * .26 * uSkin.x;
          }
          if (uSkin.y > 0.) { // threads that run and jump over the scales
            float beat1 = pow(.5 + .5 * sin(s * .30 - uTime * 7.), 5.), z = jag(vec2(s * .060, v * .52), 13.) * (.25 + beat1) + .6 * jag(vec2(s * .13 + 3.1, v * .95), 17.) * beat1; c += (matter(1.) * z + matter(.62) * smoothstep(.2, 0., abs(z - .5)) * .1) * 1.5 * uSkin.y * mix(1., .35, headed); c += matter(.55) * beat1 * .10 * uSkin.y;
          }
          if (uSkin.z > 0.) { // a wet film that slides back over it
            float w2 = texture2D(uNoise, vec2(s * .060 + uTime * .34 * uSkin2.y, v * .55 + w1 * .4)).b, w3 = texture2D(uNoise, vec2(s * .19 + uTime * .62 * uSkin2.y, v * 1.6 + w1)).b, sheet = smoothstep(.50, .74, w2 * .6 + w3 * .4); vec3 nw = raise(n, (w2 + .5 * w3) * .16, 1.); float gl = pow(clamp(dot(nw, normalize(SUN + e)), 0., 1.), 60.);
            c = mix(c, c * .72 + matter(.60 + .25 * form) * .30, sheet * .8 * uSkin.z); c += (vec3(1.5) * gl + matter(.95) * smoothstep(.66, .84, w2 * .5 + w3 * .5) * .55 * form) * uSkin.z;
          }
          if (uSkin.w > 0.) { // polished plates: they mirror a bright sky over a dark ground, and flash one by one
            vec3 m = reflect(-e, n); float sky = smoothstep(-.10, .16, m.y) * (.55 + .45 * smoothstep(1., .2, m.y)), flash = pow(.5 + .5 * sin(uTime * 1.3 + cell * 43. - s * .45), 26.) * (1. - pit) * smoothstep(.05, .5, f + .2);
            c = mix(c, qi(.08 + .56 * sky * (.35 + .75 * form)), .60 * uSkin.w * (1. - .6 * headed)); c += uGold[0] * (flash * .85 * scaly * (.2 + form)) * uSkin.w + uGold[1] * pow(hv, 70.) * .45 * uSkin.w;
          }
          c *= 1. - .30 * uSkin2.x * texture2D(uNoise, vec2(s * .31, v * 2.3)).r;
          // Gilding of the skull: the line over the brow, the lip, the edge of the jaw.
          if (limb < .5) { float gild = jaw ? smoothstep(.045, .015, abs(av - .43)) * smoothstep(3.3, 2.8, s0) : (smoothstep(.022, .007, abs(av - .128 - .030 * (s0 - 1.8))) * smoothstep(1.35, 1.7, s0) * smoothstep(3.7, 3.2, s0) + .9 * smoothstep(.026, .009, abs(av - .605)) * smoothstep(3.3, 2.8, s0) + .8 * smoothstep(.017, .005, abs(av - .315 - .155 * smoothstep(.5, 2., s0))) * smoothstep(.55, .85, s0) * smoothstep(2.9, 2.2, s0) + .75 * smoothstep(.22, .06, abs(length(vec2((s0 - .37) / .19, (av - .335) / .066)) - 1.))); c = mix(c, uGold[0] * (.28 + .85 * form + .7 * pow(hv, 20.)), clamp(gild, 0., 1.)); }
          // Inside the mouth: dark, ridged, and a glow far back that swells with the roar.
          float gum = s0 < 3.0 ? smoothstep(.30, .75, jaw ? vUp * smoothstep(-.42, -.24, vS.y) : -vUp * smoothstep(.02, -.12, vS.y)) : 0.; float throat = smoothstep(1.2, 3.1, s0); gum *= headed; edge *= 1. - .85 * gum; h = .5 + .5 * sin(s0 * 26.);
          c = mix(c, vec3(.075, .006, .012) * (.5 + h) + (uGold[0] * .8 + uGold[1] * throat) * throat * throat * (.10 + .9 * mood + .6 * stream), min(1., gum * 1.15));
          a = clamp(mix(1., .90, smoothstep(12., 36., s)) + .2 * form, 0., 1.);
        } else if (kind < 1.5) {
          // Locks and feathers: dark root, coloured blade with a ridge, light on the edge and the tip.
          float w = av, str = texture2D(uNoise, vec2(v * .30 + vFlow.y * .37 + w1, u * .50 - uTime * .62 + vFlow.y)).b, thread = smoothstep(.52, .85, str), h = .015 + .24 * form + .16 * u * u + .42 * thread * (.35 + .65 * u) - .10 * smoothstep(.45, .0, w) * (1. - u);
          c = wear(vCoat, vCoat > .5 ? h * 1.1 + .14 + .16 * form : h); edge = smoothstep(.70, 1., w) * (.12 + .95 * u) * .95 + .42 * rim * u + smoothstep(.66, 1., u) * .70 + thread * u * .30; c += hue(3) * pow(hv, 30.) * .35 * (1. - u);
          a = mix(1., .62, u * u * u);
          if (u > .74 && str < (u - .74) * 1.9) discard;
        } else if (kind < 2.5) {
          // Antler and claw: dark in the grooves, deep and slightly lit from within on the ridges, veined with gold, capped with it; a small hard shine.
          float g = clamp(v * .5 + .5, 0., 1.), age = texture2D(uNoise, vec2(v * .4, u * 1.7)).r, horn = 1. - smoothstep(4.4, 4.6, vCoat), l = form * (.50 + .55 * g) + .12 * (age - .5) + .10 * horn * (1. - face);
          c = wear(vCoat, clamp(.04 + .82 * l, 0., .80)) * mix(.55, 1., smoothstep(0., .30, u)); c = mix(c, wear(vCoat, .72 + .28 * form) * (.35 + .75 * form), smoothstep(.72, .96, u));
          float vein = smoothstep(.030, .008, abs(texture2D(uNoise, vec2(v * .55 + 3.1, u * 1.15 + v * .2)).g - .5)) * horn * (1. - smoothstep(.6, .8, u)); c = mix(c, uGold[0] * (.16 + .85 * form), vein * .85);
          c += mix(wear(vCoat, .86), vec3(1.), .4) * (pow(hv, 70.) * .95 + pow(hv, 9.) * .07); edge = rim * .62 + smoothstep(.93, 1., u) * .25; a = 1.; if (uSkin2.w > 0. && horn > .5) { float z = jag(vec2(u * .55 + 1.7, v * .6 + vFlow.y), 15.); c += matter(.80 + .25 * z) * (z * 1.3 + .22 * smoothstep(.35, .9, texture2D(uNoise, vec2(u * .8 - uTime * .25, v * .4)).g) * g) * uSkin2.w; }
        } else if (kind < 3.5) {
          // The eye. u, v: its own plane, back and up. It looks where the flight goes; the pupil is a slit that narrows in fury.
          vec2 p = vec2(u * 1.52, v), g = vec2(-.20 - sign(vFlow.y) * vX.z * 1.6, .06 + vX.w * 1.4) + .05 * vec2(sin(floor(uTime * 1.3 + vFlow.w) * 12.9), sin(floor(uTime * 1.3 + vFlow.w) * 7.3)); vec2 o = p - g; float r = length(o), w = atan(o.y, o.x);
          float fibre = texture2D(uNoise, vec2(w * .95, r * .35 + .2)).b, slit = smoothstep(.055, .0, abs(o.x) - mix(.135, .065, mood) * sqrt(max(0., 1. - o.y * o.y / .52)));
          vec3 iris = mix(vec3(1.30, .80, .13), vec3(.62, .115, .008), smoothstep(.12, .70, r + .34 * (fibre - .5))); iris = mix(iris, iris * vec3(1.20, .62, .40), .8 * mood) * (.78 + .78 * fibre) * (1. + .30 * mood); iris *= 1. - .35 * smoothstep(.1, -.6, o.y) + .35 * smoothstep(.2, -.55, o.y);
          c = mix(vec3(.045, .022, .015) + uGold[0] * .05 * form, iris, smoothstep(.76, .69, r)); c *= 1. - .85 * smoothstep(.58, .70, r) * smoothstep(.84, .74, r); c *= 1. - .985 * slit * step(r, .74);
          // Lids: heavy in calm, wide in fury, a blink now and then.
          float bl = fract(uTime * .23 + vFlow.w * .37), shut = smoothstep(.030, .012, abs(bl - .5)) * (1. - mood), top = mix(.56, .86, mood) - .34 * mood * smoothstep(.2, -1., u) - .10 * u * u; top = mix(top, -.75, shut);
          float lid = smoothstep(top - .05, top + .05, v); c *= 1. - .55 * smoothstep(top - .42, top, v); c = mix(c, qi(.07 + .22 * form) + uGold[0] * .5 * smoothstep(.07, .0, abs(v - top)), lid);
          vec2 star = p - g - vec2(-.20, .30); c += vec3(1.9, 2.0, 2.1) * (smoothstep(.135, .080, length(star * vec2(1., 1.25))) + .30 * smoothstep(.075, .03, length(star - vec2(.36, -.52)))) * (1. - lid); c += vec3(1.) * pow(hv, 130.) * .5 * (1. - lid); a = 1.;
        } else if (kind < 5.5) { // plates and spines: hard, lit along the ridge
          float w = av; { float h = .03 + .40 * form + .22 * u - .13 * (1. - smoothstep(0., .45, u)) - .06 * smoothstep(.35, 0., w) + .08 * stream; c = wear(vCoat, vCoat > .5 ? min(.72, h * 1.05 - .06 + .22 * form - .12 * (1. - smoothstep(0., .4, u))) : h); } if (vCoat < .5) c += matter(.62) * (1. - smoothstep(0., .5, u)) * .8 * max(uSkin.x, uSkin.y * .6) * (.4 + .6 * stream); edge = smoothstep(.40, 1., u) * .70 + smoothstep(.60, 1., w) * .34 + rim * .3; c += (vCoat > .5 ? wear(vCoat, .97) * .95 : hue(3) * .7 + vec3(.10, .16, .20)) * pow(hv, 40.) * .75; a = 1.;
        } else if (kind < 6.5) { float k = 1. - u; c = mix(hue(3) * vec3(1.5, 1.2, 1.), uGold[0] * 1.15, smoothstep(.40, .95, k)) * (.55 + .50 * k); a = k * sqrt(k) * (.65 + .35 * k); if (a < .22) discard; } // its faded end must not cut a slit into the hair behind it
        else if (kind < 7.5) { c = mix(vec3(.22, .10, .055), vec3(1.05, .97, .82), (.30 + .70 * form) * smoothstep(-.05, .30, u)) + vec3(1.) * pow(hv, 40.) * .8; edge = rim * .15; a = 1.; }
        else if (kind < 8.5) { float mid = smoothstep(.0, .22, av); c = mix(vec3(.13, .006, .012), vec3(.80, .070, .035), (.25 + .75 * form) * (.45 + .55 * mid)); c = mix(c, vec3(1.7, .55, .12), smoothstep(.55, 1., u) * .75) + vec3(1., .8, .6) * pow(hv, 26.) * .5; a = 1.; }
        else if (kind < 9.5) { c = uGold[0] * (.10 + .85 * form) + uGold[1] * pow(hv, 24.) * .9; edge = rim * .3; a = 1.; }
        else if (kind < 10.5) { float k = 1. - u, str = texture2D(uNoise, vec2(v * .4 + vFlow.y, u * .8 - uTime * 1.1)).b; c = mix(uGold[1] * .62, vec3(1.15, .30, .04), smoothstep(0., .55, u)) * (.60 + .75 * mood); a = k * sqrt(k) * smoothstep(u - .15, u + .25, str + .25) * (1. - .8 * av * av) * .85; }
        else {
          // Hair as living flame: its own shadow at the root and down the middle, colour through the length, light in the ends and along the keen
          // edge; streams of light run out through it from the skin. The edge is its own light, not the body's gold.
          float grp = texture2D(uNoise, vec2(v * .20 + vFlow.y * .37 + w1 * .5, u * .34 - uTime * .34 + vFlow.y * .11)).b, thread = smoothstep(.50, .84, grp), strand = .5 + .5 * sin(v * 9.5 + vFlow.y * 5. + (grp - .5) * 5.) * smoothstep(.09, .02, px * .5), run = .5 + .5 * sin(u * 4.6 - uTime * 3.2 + vFlow.y * 2.3 - s * .22);
          float keen = smoothstep(.80, .99, av), h = .02 + .40 * form + .26 * u * u + .30 * thread * (.35 + .65 * u) + .12 * (strand - .5) - .17 * (1. - smoothstep(0., .45, u)) - .14 * under * (1. - .5 * u) - .12 * (1. - smoothstep(0., .6, av)) * (1. - .6 * u);
          c = wear(1., clamp(h, 0., .86)); c += dye(3) * pow(hv, 18.) * (.06 + .20 * strand) * smoothstep(.06, .3, u);
          c = mix(c, dye(4) * (.50 + .55 * form), keen * smoothstep(.04, .40, u) * .88); c = mix(c, dye(4) * .72, pow(rim, 1.6) * .55 * smoothstep(.1, .5, u));
          c += dye(4) * (pow(run, 7.) * .24 * smoothstep(.05, .4, u) * (1. - av * av) + .16 * thread * u + .42 * pow(smoothstep(.55, 1., u), 1.6)); a = 1.;
        }
        if (kind > 10.5) edge = 0.;
        float gilded = smoothstep(.14, .58, edge); c = mix(c * (1. - .40 * smoothstep(.04, .22, edge)), mix(uGold[0], uGold[1], clamp(edge * .75 - .22, 0., 1.)) * (.55 + .70 * edge), gilded);
        c = mix(c, mix(uGold[1], uGold[2], brand), brand * .85); a = max(a, brand);
        if (uMask > .5) { gl_FragColor = vec4(0., .55, 0., 1.); return; } // for the measure of what covers the dragon
        gl_FragColor = vec4(c * a * gain, a * min(1., gain));
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; this.mesh.name = "coiling-dragon"; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(o: DragonPose) {
    const i = this.n++, [a, b, c, d] = this.rows as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    a.setXYZW(i, o.line, o.d, o.scale, o.seed); b.setXYZW(i, o.from, o.to, o.gain, o.dust); c.setXYZW(i, o.sway.x, o.sway.y, o.sway.z, o.jaw); d.setXYZW(i, o.look[0], o.look[1], o.hue, o.mood);
  }
  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const r of this.rows) r.needsUpdate = true; }
}
