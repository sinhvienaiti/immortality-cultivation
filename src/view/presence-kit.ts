// Source: games/.wt-ic-lab-all/src/lab/presence-kit.ts @22/11/2026 (adapted: no halo, game signals, smoothing, reduced motion and owned resources).
import * as THREE from "three";
import type { Element } from "../content/types";

/** Public media follows Vite's deployment base, including relative and subpath hosts. */
export function presenceKitBaseUrl(base = import.meta.env.BASE_URL): string {
  return (base.endsWith("/") ? base : base + "/") + "assets/immortality-cultivation/fx/presence-kit/";
}

export interface PresenceState {
  readonly typing01: number;
  /** A one-frame release signal; a held true value does not retrigger it. */
  readonly release: boolean;
  readonly element: Element | null;
  readonly reduced?: boolean;
  /** Open survival arena; omitted/false keeps the original heart kit. */
  readonly arena?: boolean;
  /** Item rarity can supply a linear tint without changing the hero palette. */
  readonly tint?: readonly [number, number, number];
}

/** Linear rim colours, not HDR cores. Kiếm's metal rim matches line-volley-fx. */
const RIMS: Readonly<Record<Element, readonly [number, number, number]>> = {
  kim: [0.12, 0.62, 0.9], moc: [0.16, 0.9, 0.46], thuy: [0.15, 0.55, 0.9],
  hoa: [0.9, 0.28, 0.08], tho: [0.9, 0.66, 0.24],
};
const DEFAULT_RIM = [0.9, 0.828, 0.702] as const;
const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Camera-facing armside cards, independent of the player's facing. */
const WISP_VERT = /* glsl */ `
uniform float uSide; uniform float uHeight;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 centre = modelViewMatrix * vec4(0.0, uHeight * 0.5, 0.0, 1.0);
  centre.xy += vec2(uSide * uHeight * 0.4 + position.x * uSide * uHeight * 0.48, position.y * uHeight * 1.05);
  gl_Position = projectionMatrix * centre;
}`;

/** 4×4 atlas, top row first; rotation only transforms the painted sigil. */
const FLIP = /* glsl */ `
vec2 flip(vec2 uv, float f) { float c = mod(f, 4.0); float r = floor(f / 4.0); return (vec2(c, 3.0 - r) + clamp(uv, 0.002, 0.998)) / 4.0; }
vec2 rot(vec2 uv, float a) { vec2 p = uv - 0.5; float s = sin(a), c = cos(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5; }`;

const SIGIL_FRAG = /* glsl */ `
uniform sampler2D map; uniform float uAmt; uniform float uRot; uniform vec3 uTint; uniform float uFlare;
varying vec2 vUv;
${FLIP}
void main() {
  vec2 uv = rot(vUv, uRot);
  float r = length(vUv - 0.5) * 2.0;
  vec3 crisp = texture2D(map, uv).rgb;
  vec3 soft = texture2D(map, uv, 4.0).rgb;           // mip bias: the glow bleeding into the stone
  float pool = (1.0 - smoothstep(0.0, 0.95, r)) * 0.10; // faint warm light under the ring
  vec3 glow = min(soft * 0.55 + pool * uTint, vec3(0.9));
  vec3 lines = crisp * (1.0 + 0.35 * uFlare);          // thin cores: the only HDR part, at release
  // Thin cores may go HDR at release; the halo stays at or under 0.9 a channel.
  vec3 col = min(lines, vec3(0.9 + 0.3 * uFlare)) * uTint * uAmt + min(glow * 0.6 * uTint * uAmt, vec3(0.9));
  col *= 1.0 - smoothstep(0.92, 1.0, r);
  gl_FragColor = vec4(col, 1.0);
}`;

const WISP_FRAG = /* glsl */ `
uniform sampler2D map; uniform float uAmt; uniform float uFrame; uniform vec3 uTint;
varying vec2 vUv;
${FLIP}
void main() {
  float f = floor(uFrame);
  // Crossfade the lab's 8 fps source instead of stepping its brightness.
  float l = mix(texture2D(map, flip(vUv, f)).r, texture2D(map, flip(vUv, mod(f + 1.0, 16.0))).r, fract(uFrame));
  float a = smoothstep(0.18, 0.75, l);
  float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x) * smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
  gl_FragColor = vec4(min(uTint * a * edge * uAmt, vec3(0.9)), 1.0);
}`;

function additive(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, vertexShader = VERT): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false,
  });
}

const BACKING_FRAG = /* glsl */ `
uniform float uAlpha; varying vec2 vUv;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  gl_FragColor = vec4(0.04, 0.035, 0.05, uAlpha * (1.0 - smoothstep(0.55, 1.0, r)));
}`;

function ease(value: number, goal: number, dt: number, half: number): number {
  return goal + (value - goal) * Math.pow(2, -dt / half);
}

const SIGIL_SCALE = 2.88; // owner 23/11 "Hiệu ứng to và sáng hơn": 2× the 1.44 pass, readable at the play camera
const ARENA_SIGIL_SCALE = 2;
const ARENA_BREATH_S = 3.6;
const ARENA_ATTACK_S = 0.06;
const ARENA_DECAY_S = 0.56;

// All arena shapes come from the same approved paintings; only grading and masks differ.
const ARENA_SIGIL_FRAG = /* glsl */ `
uniform sampler2D map; uniform float uAmt; uniform float uRot; uniform vec3 uTint; uniform float uFlare; uniform float uRarity;
varying vec2 vUv;
${FLIP}
void main() {
  vec2 uv = rot(vUv, uRot);
  vec4 crisp = texture2D(map, uv);
  vec4 soft = texture2D(map, uv, 4.0);
  crisp.rgb = mix(crisp.rgb, vec3(dot(crisp.rgb, vec3(0.2126, 0.7152, 0.0722))), uRarity);
  soft.rgb = mix(soft.rgb, vec3(dot(soft.rgb, vec3(0.2126, 0.7152, 0.0722))), uRarity);
  float energy = uRarity > 0.5 ? min(uAmt, 2.5) : min(uAmt, 0.9);
  vec3 body = (crisp.rgb * crisp.a + soft.rgb * soft.a * 0.35) * uTint * energy;
  float core = smoothstep(0.6, 0.95, max(crisp.r, max(crisp.g, crisp.b)) * crisp.a);
  // The painted highlights alone go HDR. Body and halo share one 0.9 cap.
  gl_FragColor = vec4(min(body, vec3(0.9)) + core * uTint * 4.0 * uFlare, 1.0);
}`;

const ARENA_BACKING_FRAG = /* glsl */ `
uniform sampler2D map; uniform float uAlpha; uniform float uRot;
varying vec2 vUv;
${FLIP}
void main() {
  vec2 uv = rot(vUv, uRot);
  vec2 texSize = vec2(textureSize(map, 0));
  vec2 dx = dFdx(uv) * texSize, dy = dFdy(uv) * texSize;
  float lod = 0.5 * log2(max(dot(dx, dx), dot(dy, dy)));
  // Coarser than 8x8, the biased mip fills the transparent border at 720p.
  // Keep the original bias wherever its footprint already preserves that border.
  float maxLod = log2(min(texSize.x, texSize.y) / 8.0);
  vec4 ink = texture2D(map, uv, min(5.0, maxLod - lod));
  float coverage = smoothstep(0.002, 0.08, max(ink.r, max(ink.g, ink.b)) * ink.a);
  // Apply after sampling: every mip has zero alpha within 2% UV of the quad edge.
  float edge = 1.0 - smoothstep(0.88, 0.96, length(vUv - 0.5) * 2.0);
  gl_FragColor = vec4(0.018, 0.022, 0.032, uAlpha * coverage * edge);
}`;

const ARENA_WISP_FRAG = /* glsl */ `
uniform sampler2D map; uniform float uAmt; uniform float uFrame; uniform vec3 uTint;
varying vec2 vUv;
${FLIP}
float clean(vec4 ink) { return smoothstep(0.26, 0.78, max(ink.r, max(ink.g, ink.b)) * ink.a); }
void main() {
  float f = floor(uFrame);
  // Clean each frame before crossfading, including the last-to-first seam.
  float a = mix(clean(texture2D(map, flip(vUv, f))), clean(texture2D(map, flip(vUv, mod(f + 1.0, 16.0)))), fract(uFrame));
  float edge = smoothstep(0.0, 0.2, vUv.x) * (1.0 - smoothstep(0.8, 1.0, vUv.x)) * smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
  // Coverage is premultiplied into RGB for clean additive light, never a grey card.
  gl_FragColor = vec4(min(uTint * a * edge * uAmt, vec3(0.9)), 1.0);
}`;

type KitMaterials = readonly [THREE.ShaderMaterial, THREE.ShaderMaterial, ...THREE.ShaderMaterial[]];

function smooth01(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export class PresenceKit {
  readonly group = new THREE.Group();
  private readonly plane = new THREE.PlaneGeometry(1, 1);
  private readonly sigil: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Soft dark disc under the sigil so the gold reads on the pale node disc. */
  private readonly backing: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly wisps: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private readonly textures: THREE.Texture[];
  private readonly rim = new THREE.PointLight(new THREE.Color(0.55, 0.72, 0.9), 0.18, 3, 2);
  private readonly tint = new THREE.Color(...DEFAULT_RIM);
  private readonly heartMaterials: KitMaterials;
  private arenaMaterials: KitMaterials | null = null;
  private arena = false;
  private tinted = false;
  private arenaBaseAmount = 0;
  private time = 0;
  private fade = 0;
  private ready = 0;
  private pulse = 0;
  private pulseGoal = 0;
  private previousTyping = 0;
  private previousRelease = false;
  private releaseAge = Infinity;
  private flare = 0;
  private amount = 0;
  private wispAmount = 0;
  private disposed = false;

  constructor(private readonly parent: THREE.Object3D, baseUrl: string, private readonly height = 1.8) {
    const loader = new THREE.TextureLoader();
    const load = (name: string): THREE.Texture => {
      const texture = loader.load(baseUrl + name);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.generateMipmaps = true;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      return texture;
    };
    const sigilTexture = load("sigil-formation.png");
    const wispTexture = load("wisps-qi-rise.atlas.png");
    this.textures = [sigilTexture, wispTexture];
    this.sigil = new THREE.Mesh(this.plane, additive(SIGIL_FRAG, {
      map: { value: sigilTexture }, uAmt: { value: 0 }, uRot: { value: 0 },
      uTint: { value: new THREE.Color(1, 0.92, 0.78) }, uFlare: { value: 0 },
    }));
    this.sigil.rotation.x = -Math.PI / 2;
    this.sigil.position.y = 0.06; // above the opaque node disc (0.035) and rings (0.04) the hero spawns on
    this.sigil.scale.set(height * SIGIL_SCALE, height * SIGIL_SCALE, 1);
    this.sigil.renderOrder = 3;
    this.backing = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: BACKING_FRAG, uniforms: { uAlpha: { value: 0 } },
      transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
    }));
    this.backing.rotation.x = -Math.PI / 2;
    this.backing.position.y = 0.055;
    this.backing.renderOrder = 2;
    this.backing.name = "presence-kit-backing";
    this.sigil.name = "presence-kit-sigil";
    for (let i = 0; i < 2; i += 1) {
      const wisp = new THREE.Mesh(this.plane, additive(WISP_FRAG, {
        map: { value: wispTexture }, uAmt: { value: 0 }, uFrame: { value: i * 7 },
        uTint: { value: this.tint }, uSide: { value: i === 0 ? -1 : 1 }, uHeight: { value: height },
      }, WISP_VERT));
      wisp.name = "presence-kit-wisp";
      wisp.renderOrder = 5;
      // The vertex shader offsets the card beyond the shared plane's CPU bounds.
      wisp.frustumCulled = false;
      wisp.visible = false;
      this.wisps.push(wisp);
    }
    this.heartMaterials = [this.backing.material, this.sigil.material, ...this.wisps.map(wisp => wisp.material)];
    // Short range limits spill; Three's lit lights cannot be scoped to one object by layers.
    this.rim.name = "presence-kit-rim";
    this.rim.position.set(-0.45, height * 1.05, -0.8);
    this.rim.castShadow = false;
    this.group.name = "fx-presence-kit";
    this.group.add(this.backing, this.sigil, ...this.wisps, this.rim);
    parent.add(this.group);
  }

  get sigilAmount(): number { return this.amount; }
  get sigilFlare(): number { return this.flare; }
  get wispTint(): Readonly<THREE.Color> { return this.tint; }

  /** No frame allocations; only transforms, uniforms and the existing light change. */
  update(dt: number, state: PresenceState): void {
    if (this.disposed) return;
    this.tinted = !!state.tint;
    dt = Math.max(0, dt);
    this.setArena(state.arena === true);
    if (this.arena) {
      this.updateArena(dt, state);
      return;
    }
    const reduced = state.reduced === true;
    if (!reduced) this.time += dt;
    this.fade = Math.min(1, this.fade + dt / 0.4);
    const typing = Math.max(0, Math.min(1, state.typing01));
    if (typing > this.previousTyping && !reduced) this.pulseGoal = 1;
    this.previousTyping = typing;
    if (state.release && !this.previousRelease) this.releaseAge = 0;
    this.previousRelease = state.release;
    this.releaseAge += dt;
    // A smooth attack and a tail still present at 0.4 s, below 0.01 after 1 s.
    const flareGoal = Math.pow(2, -Math.max(0, this.releaseAge - 0.06) / 0.1);
    this.flare = ease(this.flare, flareGoal, dt, 0.025);
    this.ready = ease(this.ready, typing, dt, 0.08);
    this.pulseGoal = ease(this.pulseGoal, 0, dt, 0.07);
    this.pulse = ease(this.pulse, reduced ? 0 : this.pulseGoal, dt, 0.06);
    const breathe = reduced ? 0 : 0.02 * (0.5 + 0.5 * Math.sin(this.time * Math.PI * 2 / 3.2));
    const want = this.fade * (0.45 + breathe + 0.25 * this.ready + (reduced ? 0 : 0.15 * this.pulse) + 1.6 * this.flare);
    this.amount = ease(this.amount, want, dt, 0.06);
    // Ground orientation stays independent of the hero's turn, as in the lab.
    this.parent.getWorldQuaternion(this.group.quaternion);
    this.group.quaternion.invert();
    const size = this.height * SIGIL_SCALE * (reduced ? 1 : 1 + 0.04 * this.ready + 0.08 * this.flare);
    this.sigil.scale.set(size, size, 1);
    this.backing.scale.set(size * 1.05, size * 1.05, 1);
    this.backing.material.uniforms.uAlpha!.value = 0.4 * this.fade;
    const u = this.sigil.material.uniforms;
    u.uRot!.value = this.time * 0.12;
    u.uAmt!.value = this.amount * (state.tint ? 1.5 : 1);
    u.uFlare!.value = this.flare;

    const rgb = state.tint ?? (state.element === null ? DEFAULT_RIM : RIMS[state.element]);
    const max = Math.max(rgb[0], rgb[1], rgb[2], 1e-3);
    const k = 1 - Math.pow(2, -dt / 0.08);
    this.tint.r += (rgb[0] / max * 0.9 - this.tint.r) * k;
    this.tint.g += (rgb[1] / max * 0.9 - this.tint.g) * k;
    this.tint.b += (rgb[2] / max * 0.9 - this.tint.b) * k;
    if (state.tint) u.uTint!.value.copy(this.tint);
    this.wispAmount = ease(this.wispAmount, this.fade * 0.8 * this.ready * (1 - 0.4 * this.flare), dt, 0.08);
    for (let i = 0; i < this.wisps.length; i += 1) {
      const wisp = this.wisps[i]!;
      wisp.visible = this.wispAmount > 0.001;
      wisp.material.uniforms.uAmt!.value = this.wispAmount;
      wisp.material.uniforms.uFrame!.value = (this.time * 8 + i * 7) % 16;
    }
    this.rim.intensity = ease(this.rim.intensity, 0.18 + 0.12 * this.flare, dt, 0.08);
  }

  /** Material creation happens once on entering survival, never on ordinary frames. */
  private setArena(arena: boolean): void {
    if (arena === this.arena) return;
    if (arena && this.arenaMaterials === null) {
      const sigil = additive(ARENA_SIGIL_FRAG, {
        map: { value: this.textures[0]! }, uAmt: { value: 0 }, uRot: { value: 0 },
        uTint: { value: new THREE.Color(...DEFAULT_RIM) }, uFlare: { value: 0 }, uRarity: { value: 0 },
      });
      const backing = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: ARENA_BACKING_FRAG,
        uniforms: { map: { value: this.textures[0]! }, uAlpha: { value: 0 }, uRot: { value: 0 } },
        transparent: true, blending: THREE.NormalBlending, depthWrite: false, depthTest: true, toneMapped: false,
      });
      for (const material of [sigil, backing]) {
        material.polygonOffset = true;
        material.polygonOffsetFactor = -1;
        material.polygonOffsetUnits = -1;
      }
      this.arenaMaterials = [backing, sigil, ...this.wisps.map((wisp) => additive(ARENA_WISP_FRAG, {
        ...wisp.material.uniforms, uAmt: { value: 0 }, uFrame: { value: 0 },
      }, WISP_VERT))];
    }
    const materials = arena ? this.arenaMaterials! : this.heartMaterials;
    this.backing.material = materials[0];
    this.sigil.material = materials[1];
    for (let i = 0; i < this.wisps.length; i += 1) this.wisps[i]!.material = materials[i + 2]!;
    this.backing.position.y = arena ? 0.022 : 0.055;
    this.sigil.position.y = arena ? 0.028 : 0.06;
    if (!arena) this.rim.color.setRGB(0.55, 0.72, 0.9);
    this.arena = arena;
  }

  private updateArena(dt: number, state: PresenceState): void {
    const reduced = state.reduced === true;
    if (!reduced) this.time += dt;
    this.fade = Math.min(1, this.fade + dt / 0.4);
    const typing = Math.max(0, Math.min(1, state.typing01));
    this.ready = ease(this.ready, typing, dt, 0.08);
    if (state.release && !this.previousRelease) this.releaseAge = 0;
    this.previousRelease = state.release;
    this.releaseAge += dt;
    // An elapsed-time envelope: 60 ms attack, 560 ms eased decay, one held signal = one flare.
    this.flare = this.releaseAge < ARENA_ATTACK_S
      ? smooth01(this.releaseAge / ARENA_ATTACK_S)
      : 1 - smooth01((this.releaseAge - ARENA_ATTACK_S) / ARENA_DECAY_S);
    const breathe = reduced ? 0 : 0.04 * Math.sin(this.time * Math.PI * 2 / ARENA_BREATH_S);
    this.arenaBaseAmount = ease(this.arenaBaseAmount, this.fade * (0.72 + breathe + 0.16 * this.ready), dt, 0.12);
    this.amount = this.arenaBaseAmount + 0.6 * this.flare;
    // The group is a child of the drawn player root: translation follows exactly, without smoothing.
    this.parent.getWorldQuaternion(this.group.quaternion);
    this.group.quaternion.invert();
    const size = this.height * SIGIL_SCALE * ARENA_SIGIL_SCALE * (reduced ? 1 : 1 + 0.04 * this.ready + 0.08 * this.flare);
    this.sigil.scale.set(size, size, 1);
    this.backing.scale.set(size * 1.05, size * 1.05, 1);
    const u = this.sigil.material.uniforms;
    u.uRarity!.value = state.tint ? 1 : 0;
    u.uAmt!.value = this.amount * (state.tint ? 1.5 : 1);
    u.uRot!.value = this.time * 0.12;
    u.uFlare!.value = this.flare;
    this.backing.material.uniforms.uAlpha!.value = 0.58 * this.fade;
    this.backing.material.uniforms.uRot!.value = u.uRot!.value;

    const rgb = state.tint ?? (state.element === null ? DEFAULT_RIM : RIMS[state.element]);
    const max = Math.max(rgb[0], rgb[1], rgb[2], 1e-3);
    const k = 1 - Math.pow(2, -dt / 0.08);
    this.tint.r += (rgb[0] / max * 0.9 - this.tint.r) * k;
    this.tint.g += (rgb[1] / max * 0.9 - this.tint.g) * k;
    this.tint.b += (rgb[2] / max * 0.9 - this.tint.b) * k;
    if (state.tint) u.uTint!.value.copy(this.tint);
    this.wispAmount = ease(this.wispAmount, this.fade * 0.5 * this.ready * (1 - 0.25 * this.flare), dt, 0.08);
    for (let i = 0; i < this.wisps.length; i += 1) {
      const wisp = this.wisps[i]!;
      wisp.visible = this.wispAmount > 0.001;
      wisp.material.uniforms.uAmt!.value = this.wispAmount;
      wisp.material.uniforms.uFrame!.value = (this.time * 8 + i * 7) % 16;
    }
    this.rim.color.copy(this.tint);
    this.rim.intensity = ease(this.rim.intensity, 0.55 + 0.1 * this.ready, dt, 0.08);
  }

  /** Results stop presenter frames, so settle immediately without releasing resources. */
  settle(): void {
    if (this.disposed) return;
    this.ready = this.flare = this.pulse = this.pulseGoal = this.wispAmount = this.previousTyping = 0;
    this.previousRelease = false;
    this.releaseAge = Infinity;
    for (const wisp of this.wisps) {
      wisp.visible = false;
      wisp.material.uniforms.uAmt!.value = 0;
    }
    if (this.arena) {
      this.arenaBaseAmount = this.fade * 0.72;
      this.amount = this.arenaBaseAmount;
    } else {
      this.amount = this.fade * 0.45;
    }
    const size = this.height * SIGIL_SCALE * (this.arena ? ARENA_SIGIL_SCALE : 1);
    this.sigil.scale.set(size, size, 1);
    this.backing.scale.set(size * 1.05, size * 1.05, 1);
    this.rim.intensity = this.arena ? 0.55 : 0.18;
    this.sigil.material.uniforms.uFlare!.value = 0;
    this.sigil.material.uniforms.uAmt!.value = this.amount * (this.tinted ? 1.5 : 1);
  }

  debugWispCounts(): { live: number; capacity: number; kind: "visible" } {
    let live = 0;
    for (const wisp of this.wisps) if (wisp.visible) live++;
    return { live, capacity: 2, kind: "visible" };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    for (const material of this.heartMaterials) material.dispose();
    if (this.arenaMaterials !== null) for (const material of this.arenaMaterials) material.dispose();
    this.plane.dispose();
    for (const texture of this.textures) texture.dispose();
    this.rim.dispose();
    this.group.clear();
  }
}
