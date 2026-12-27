import { CanvasTexture, InstancedBufferAttribute, LinearFilter, RedFormat, type Mesh, type InstancedBufferGeometry, type Scene, type ShaderMaterial } from "three";
import { instanced, type Qi, type QiRow } from "./qi";
import { GRAINS, ROWS, STATE } from "./qi-shader";

/** A word as the page draws it: letters and the middle of each, ems from the middle of the word. */
export interface SoulWord { readonly text: string; readonly offsets: ArrayLike<number>; readonly font: string }

/** With a fire that runs along the word: how much of the word is still hot behind it. */
export const INK_COOL = .45;
const COLUMNS = 2, CELL_W = 448, CELL_H = 64, EM = 46;
const INK_VERTEX = STATE + /* glsl */ `
in float row;
uniform vec4 lens;
out vec2 vUv, vEm;
out vec3 vState;   // how far it has become letters, 1 going home, its clock
flat out float vHalf, vSeed;
#ifdef RUN
flat out vec4 vRun;   // where the fire came to the word, ems; how far it runs on and back from there; how far it has run (1: the ends)
#endif
void main() {
  int r = int(row + .5);
  vec4 r0 = cell(0, r), r1 = cell(1, r), r2 = cell(2, r), r3 = cell(3, r);
  bool home = r0.y > .5;
  gl_Position = vec4(2., 2., 2., 1.);
  vUv = vEm = vec2(0.); vState = vec3(0.); vHalf = 1.; vSeed = r0.x;
  if (r3.x <= 0. || (home ? r2.z > .20 : r2.x <= 0. || r2.x >= 1.)) return;
  vec4 view = viewMatrix * vec4(r1.xyz, 1.);
  vec2 cell_ = vec2(mod(float(r), ${COLUMNS}.), floor(float(r) / ${COLUMNS}.));
  vEm = position.xy * vec2(${(CELL_W / EM).toFixed(4)}, ${(CELL_H / EM).toFixed(4)});
  vUv = (cell_ + position.xy + .5) / vec2(${COLUMNS}., ${(ROWS / COLUMNS).toFixed(1)});
  vState = vec3(home ? r2.z : r2.x, home ? 1. : 0., r3.x);
  vHalf = max(.6, r0.z / r1.w);
#ifdef RUN
  vRun = cell(4, r);
#endif
  view.xy += vEm * r1.w;
  gl_Position = projectionMatrix * view;
  gl_Position.z = -gl_Position.w * .98;
}`;
const INK_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D letters;
uniform float time, heat;
uniform vec3 tBody, tFold, tCore;
in vec2 vUv, vEm;
in vec3 vState;
flat in float vHalf, vSeed;
#ifdef RUN
flat in vec4 vRun;
#endif
out vec4 ink;
float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(grain(p), grain(p + vec2(1., 0.)), f.x), mix(grain(p + vec2(0., 1.)), grain(p + 1.), f.x), f.y);
}
void main() {
  float fill = texture(letters, vUv).r;
  // The light round a stroke: the same letter, soft.
  float soft = (textureLod(letters, vUv, 2.).r * 2. + textureLod(letters, vUv, 3.).r * 2. + textureLod(letters, vUv, 4.).r) / 5.;
  float x = min(1., abs(vEm.x) / vHalf), n = cloud(vEm * 5.5 + vSeed * 60. + vec2(0., time * 1.5)) * .65 + cloud(vEm * 13. - vec2(time * 2., vSeed * 9.)) * .35;
  float show, hot, glow;
  vec3 tone;
  if (vState.y < .5) {
    // Out of the energy: the middle first, each stroke breaking through white hot, then cooling to ivory.
    float mine = clamp(vState.x * 1.75 - .75 * x, 0., 1.);
#ifdef RUN
    // The fire runs along the word: each stroke catches as it passes, and cools behind it.
    float from = vEm.x - vRun.x;
    mine = clamp((vRun.w - abs(from) / max(.2, from * vRun.y > 0. ? abs(vRun.y) : vRun.z)) / RUN, 0., 1.);
#endif
    show = smoothstep(n * .72, n * .72 + .20, mine * 1.05);
    hot = 1. - smoothstep(.50, 1., mine);
    glow = smoothstep(.02, .35, mine) * (.25 + .75 * hot);
    tone = mix(vec3(1., .947, .807), tCore * heat, hot);
  } else {
    // And back: the gold of a finished word flares, and its strokes come apart from the ends inward.
    float mine = clamp(vState.x / .135 * 1.6 - .6 * (1. - x), 0., 1.);
    show = 1. - smoothstep(n * .75, n * .75 + .22, mine);
    hot = smoothstep(0., .3, mine);
    glow = (1. - smoothstep(.45, 1., mine)) * (.4 + .6 * hot);
    tone = mix(vec3(1., .77, .35), tCore * heat, hot);
  }
#ifdef RUN
  // The page's own letters have a dark rim: it is there as soon as a stroke has cooled, and until the fire has taken it again, so the word never changes in one frame.
  float rim = vState.y < .5 ? 1. - smoothstep(0., .5, hot) : 1. - smoothstep(0., .062, vState.x);
  glow *= 1. - rim;
#endif
  // A line of light where a stroke is being made or unmade.
  float a = fill * show, g = soft * glow * .85;
  // A thin dark hem while it is hot keeps the letters off a pale stone.
  float hem = clamp(textureLod(letters, vUv, 1.5).r * 2.2, 0., 1.) * show * (1. - hot);
#ifdef RUN
  hem = max(hem, smoothstep(.02, .17, textureLod(letters, vUv, 2.1).r) * rim * show * 1.12);
#endif
  vec3 light = linearToOutputTexel(vec4(tone, 1.)).rgb, halo = linearToOutputTexel(vec4(mix(tBody, tFold, .6 + .4 * hot), 1.)).rgb;
  ink = vec4(light * a + halo * g * (1. - a), max(a, max(g * .55, hem * .85))) * vState.z;
}`;

/**
 * Letters being made of energy, or coming apart into it. The page draws a word while it can be typed; for the quarter
 * second on either side the same strokes are drawn here, inside the smoke. The same canvas tells the grains where to go.
 */
export class SoulInk {
  private readonly canvas = typeof document === "undefined" ? null : document.createElement("canvas");
  private readonly g: CanvasRenderingContext2D | null;
  private readonly map: CanvasTexture | null = null;
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial> | null = null;
  private readonly spelt = new Array<string>(ROWS).fill("");
  private dirty = false;
  /** `run`: the letters catch along the way of a fire (QiRow.hero and core say how far it is), not from the middle out. */
  constructor(scene: Scene, private readonly qi: Qi, hot = 1.22, run = false) {
    if (this.canvas) { this.canvas.width = COLUMNS * CELL_W; this.canvas.height = ROWS / COLUMNS * CELL_H; }
    this.g = this.canvas?.getContext("2d", { willReadFrequently: true }) ?? null;
    if (!this.g) return;
    this.map = new CanvasTexture(this.canvas!);
    this.map.format = RedFormat; this.map.magFilter = LinearFilter; this.map.generateMipmaps = true;
    const geo = instanced(ROWS), row = new Float32Array(ROWS).map((_, i) => i);
    geo.setAttribute("row", new InstancedBufferAttribute(row, 1));
    this.mesh = qi.mesh("souls-ink", geo, 9999, INK_VERTEX, INK_FRAGMENT, run ? { RUN: INK_COOL.toFixed(2) } : {}, { letters: { value: this.map }, heat: { value: hot } });
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** Writes a row's word once, and scatters its grains over the strokes. */
  spell(row: QiRow, word: SoulWord) {
    const g = this.g, key = word.text;
    if (!g || this.spelt[row.index] === key + row.id) return;
    this.spelt[row.index] = key + row.id;
    const x0 = row.index % COLUMNS * CELL_W, y0 = Math.floor(row.index / COLUMNS) * CELL_H;
    // The canvas hangs upside down against the texture (flipY): rows count from its foot.
    const top = this.canvas!.height - y0 - CELL_H;
    g.fillStyle = "#000"; g.fillRect(x0, top, CELL_W, CELL_H);
    g.save(); g.beginPath(); g.rect(x0, top, CELL_W, CELL_H); g.clip();
    g.font = word.font.replace("%", EM + "px"); g.textAlign = "center"; g.fillStyle = "#fff";
    // The page centres a line box: its baseline lies half of (ascent - descent) under the middle.
    const m = g.measureText("x"), foot = Number.isFinite(m.fontBoundingBoxAscent) ? (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 : EM * .36;
    for (let i = 0; i < word.text.length; i++) g.fillText(word.text[i]!, x0 + CELL_W / 2 + word.offsets[i]! * EM, top + CELL_H / 2 + foot);
    g.restore();
    const data = g.getImageData(x0, top, CELL_W, CELL_H).data, at: number[] = [];
    for (let y = 0; y < CELL_H; y += 2) for (let x = y / 2 % 2; x < CELL_W; x += 2) if (data[(y * CELL_W + x) * 4]! > 140) at.push(x, y);
    const out = this.qi.ink, n = at.length / 2, from = row.index * GRAINS * 2;
    for (let i = 0; i < GRAINS; i++) {
      const k = n ? Math.floor((i * .6180339887 % 1) * n) * 2 : 0;
      out[from + i * 2] = n ? (at[k]! - CELL_W / 2) / EM : 0;
      out[from + i * 2 + 1] = n ? (CELL_H / 2 - at[k + 1]!) / EM : 0;
    }
    this.qi.inked(); this.dirty = true;
  }
  end(any: boolean) {
    if (!this.mesh) return;
    this.mesh.visible = any;
    if (this.dirty) { this.map!.needsUpdate = true; this.dirty = false; }
  }
  dispose() {
    if (!this.mesh) return;
    this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.map!.dispose();
  }
}
