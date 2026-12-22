/** Instanced artwork. UV rects are measured in cells from the upper left.
 * xa156b shares the atlas cache but bends the supports in world space. */
import * as THREE from "three";
import { uploadLivePrefix } from "../view/buffer-upload";

export type Tint = readonly [number, number, number];
type Mode = "ray" | "ribbon" | "plume" | "crest" | "freeze" | "core" | "light" | "mist" | "frost" | "wave" | "shard";
const LAB = "/art-src/lab/";
const MIST = "vfx/ice/mist-blender-xm36/atlas/";
const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const axis = new THREE.Vector3(0, 0, 1);

class Sheet {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly phase: THREE.InstancedBufferAttribute;
  private readonly pose = new THREE.Object3D();
  private readonly spin = new THREE.Quaternion();
  private count = 0;

  constructor(
    private camera: THREE.Camera,
    map: THREE.Texture,
    capacity: number,
    mode: Mode,
    order: number,
    cols = 1,
    rows = 1,
    mask?: THREE.Texture,
    detail?: THREE.Texture,
  ) {
    // A curved support for each painted layer. All drops share one draw per material.
    const plane = mode === "crest" ? new THREE.PlaneGeometry(1, 1, 64, 64)
      : mode === "ribbon" ? new THREE.PlaneGeometry(1, 1, 8, 28)
      : mode === "plume" ? new THREE.PlaneGeometry(1, 1, 10, 6)
      : mode === "core" ? new THREE.SphereGeometry(0.5, 32, 18)
      : new THREE.PlaneGeometry(1, 1);
    this.tone = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.phase = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(THREE.DynamicDrawUsage);
    plane.setAttribute("tone", this.tone);
    plane.setAttribute("phase", this.phase);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: mode === "ray" || mode === "ribbon" || mode === "crest" || mode === "plume" ? THREE.DoubleSide : THREE.FrontSide,
      forceSinglePass: true,
      blending: ["ray", "light", "wave", "crest", "ribbon", "core"].includes(mode) ? THREE.AdditiveBlending : THREE.NormalBlending,
      defines: { [mode.toUpperCase()]: 1, ...(cols > 1 ? { ATLAS: 1 } : {}) },
      uniforms: { detail: { value: detail }, art: { value: map }, mask: { value: mask }, grid: { value: new THREE.Vector2(cols, rows) } },
      vertexShader: `
        attribute vec4 tone;
        attribute vec2 phase;
        varying vec4 col;
        varying vec2 st, age;
        #if defined(PLUME) || defined(RIBBON)
          varying vec3 eye;
        #endif
        void main(){
          st=uv; col=tone; age=phase;
          vec3 p=position;
          #ifdef RAY
            p=vec3(p.x,0.,uv.y);
          #elif defined(RIBBON)
            // Z is the path back to the emission point. Bank across the width
            // as well as down the spine so even a grazing view has thickness.
            float u=uv.y, w=uv.x-.5;
            float turn=phase.y-4.25*u+1.36*w;
            float taper=1.-.88*u;
            float radius=tone.x*(1.+.14*sin(phase.y+7.*u)+.56*w)*taper;
            p=vec3(vec2(cos(turn),sin(turn))*radius,u);
          #elif defined(CREST)
            float d=(length(p.xy)-.384)*15.;
            p.z=max(0.,1.-d*d);
          #elif defined(PLUME)
            p.z=.19-.84*p.x*p.x;
          #elif defined(CORE)
            age.y=abs(normalize(normalMatrix*mat3(instanceMatrix)*normal+vec3(.00001)).z);
          #endif
          vec4 placed=instanceMatrix*vec4(p,1.);
          #ifdef PLUME
            age.y=placed.y;
            vec3 facing=normalize(mat3(modelViewMatrix*instanceMatrix)[2]+vec3(.00001));
            vec3 centre=(modelViewMatrix*instanceMatrix)[3].xyz;
            col.a*=smoothstep(.06,.46,abs(dot(facing,normalize(centre+vec3(.00001)))));
          #endif
          #if defined(PLUME) || defined(RIBBON)
            eye=(modelViewMatrix*placed).xyz;
            gl_Position=projectionMatrix*vec4(eye,1.);
          #elif defined(RAY) || defined(CREST)
            gl_Position=projectionMatrix*modelViewMatrix*placed;
          #else
            gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
          #endif
        }`,
      fragmentShader: `
        uniform sampler2D art, mask, detail;
        uniform vec2 grid;
        varying vec4 col;
        varying vec2 st, age;
        #if defined(PLUME) || defined(RIBBON)
          varying vec3 eye;
        #endif
        vec4 cell(float f){
          vec2 xy=vec2(mod(f, grid.x), grid.y-1.-floor(f/grid.x));
          vec2 coord=st;
          #ifdef RIBBON
            coord=vec2(1.-st.y,.5+(st.x-.5)*.55);
          #endif
          return texture2D(art,(xy+mix(vec2(.012),vec2(.988),coord))/grid);
        }
        void main(){
          #ifdef ATLAS
            float f=floor(age.x);
            vec4 t=mix(cell(f),cell(mod(f+1.,grid.x*grid.y)),fract(age.x));
          #else
            vec4 t=texture2D(art,st);
          #endif
          #ifdef RAY
            t=vec4(col.rgb,t.a*col.a*(1.-smoothstep(.44,.96,st.y)));
          #elif defined(RIBBON)
            // M2a runs along X with a narrow, turbulent centre. Sample the
            // spine of trace_06 along V for an unbroken filament inside it.
            vec2 q=vec2(.5+(st.x-.5)*.26,.49+.46*st.y);
            float line=texture2D(mask,q).a;
            float w=st.x-.5;
            float fade=(1.-smoothstep(.07,1.,st.y))*smoothstep(0.,.16,st.y);
            vec2 drift=vec2(.057*sin(age.y),.079*cos(age.y));
            vec3 frost=texture2D(detail,vec2(.22+.56*st.x,.14+.71*st.y)+drift).rgb;
            float ink=t.a*(.38+.62*t.b);
            float grit=clamp(.09+4.2*frost.r+.76*frost.b,.0,1.);
            vec3 light=vec3(.07,.43,.9)*(ink*2.18+.14*line);
            light+=vec3(1.4,2.5,3.6)*line*line*(.08+ink)*col.y;
            t=vec4(light,fade*col.a*grit*(1.-smoothstep(.09,.49,abs(w))));
          #elif defined(PLUME)
            t*=col;
            t.a*=smoothstep(.0,.48,age.y);
          #elif defined(CORE)
            float shell=1.-smoothstep(.0,.91,age.y);
            vec3 c=mix(col.rgb,vec3(.09,.56,.89),shell);
            t=vec4(c*(.51+.49*t.b),col.a*smoothstep(.0,.34,age.y));
          #elif defined(FREEZE)
            vec2 offset=texture2D(art,st.yx).rg;
            float cut=texture2D(mask,st+.12*(offset-.25)).a;
            float reach=length(st-.5)+.079*(.5-t.g)-.055*cut;
            float visible=(1.-smoothstep(age.x-.067,age.x,reach))*clamp(cut*1.88,0.,1.);
            float edge=smoothstep(.19,.62,t.r);
            float crevice=smoothstep(.13,.48,texture2D(art,st+vec2(.004,-.005)).r);
            vec3 bed=mix(t.rgb*vec3(.17,.47,.72),vec3(.001,.007,.025),crevice);
            t=vec4(bed+col.rgb*edge*(.56+age.y*2.45),visible*col.a);
          #elif defined(FROST)
            // Both the splintered perimeter and the vein network are paintings.
            // Offset the dark lip a few texels to give the open seams relief.
            float coverage=texture2D(mask,st).a;
            float vein=smoothstep(.23,.65,t.r);
            float lip=smoothstep(.21,.57,texture2D(art,st+vec2(.002,.004)).r);
            float a=clamp(coverage*2.8,0.,1.)*col.a;
            vec3 ice=mix(t.rgb*vec3(.18,.37,.63),vec3(.003,.014,.042),lip);
            t=vec4(ice+col.rgb*vein*(.54+age.y*3.2),a);
          #elif defined(WAVE) || defined(CREST)
            vec3 fracture=texture2D(mask,st).rgb;
            t=texture2D(art,st+.042*(fracture.rg-.35));
            t=vec4(col.rgb,t.a*col.a*clamp(fracture.r*2.8,.14,1.));
          #else
            t*=col;
          #endif
          #if defined(PLUME) || defined(RIBBON)
            // A strip seen edge-on must not form a bright upright crease.
            vec3 n=cross(dFdx(eye),dFdy(eye));
            float incidence=abs(dot(n,eye))/max(.000001,length(n)*length(eye));
            t.a*=smoothstep(.045,.38,incidence);
          #endif
          if(t.a<.002)discard;
          gl_FragColor=t;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(plane, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  begin(): void {
    this.count = 0;
  }

  put(
    ground: boolean,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    angle: number,
    tint: Tint,
    opacity: number,
    frame = 0,
    heat = 0,
    depth = 1,
    orientation?: THREE.Quaternion,
  ): void {
    if (opacity <= 0.002 || width <= 0 || height <= 0 || this.count >= this.tone.count) return;
    const i = this.count++,
      p = this.pose;
    p.position.set(x, y, z);
    if (orientation) p.quaternion.copy(orientation);
    else p.quaternion.copy(ground ? flat : this.camera.quaternion).multiply(this.spin.setFromAxisAngle(axis, angle));
    p.scale.set(width, height, depth);
    p.updateMatrix();
    this.mesh.setMatrixAt(i, p.matrix);
    this.tone.setXYZW(i, tint[0], tint[1], tint[2], Math.min(1, opacity));
    this.phase.setXY(i, frame, heat);
  }

  end(): void {
    this.mesh.visible = this.count > 0;
    this.mesh.count = this.count;
    uploadLivePrefix(this.mesh.instanceMatrix, this.count);
    uploadLivePrefix(this.tone, this.count);
    uploadLivePrefix(this.phase, this.count);
  }

  dispose(): void {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export function loadIceArt(parent: THREE.Group, camera: THREE.Camera, volume: boolean) {
  const loader = new THREE.TextureLoader(),
    textures = new Map<string, THREE.Texture>();
  const jobs: Promise<void>[] = [],
    sheets: Sheet[] = [];
  function texture(file: string, atlas = false): THREE.Texture {
    const cached = textures.get(file);
    if (cached) return cached;
    let map!: THREE.Texture;
    jobs.push(
      new Promise<void>((resolve, reject) => {
        map = loader.load(LAB + file, () => resolve(), undefined, reject);
        map.colorSpace = THREE.SRGBColorSpace;
        if (atlas) {
          map.generateMipmaps = false;
          map.minFilter = THREE.LinearFilter;
        }
      }),
    );
    textures.set(file, map);
    return map;
  }
  function sheet(file: string, count: number, mode: Mode, order: number, cols = 1, rows = 1, mask?: string, detail?: string) {
    const batch = new Sheet(camera, texture(file, cols > 1), count, mode, order, cols, rows, mask ? texture(mask) : undefined, detail ? texture(detail) : undefined);
    batch.mesh.name = "xa156/" + file;
    parent.add(batch.mesh);
    sheets.push(batch);
    return batch;
  }
  const cracks = "vfx/ice-ult/cracked-surface.png";
  const relief = volume ? {
    ribbons: sheet(MIST + "m2a_4x9.png", 32, "ribbon", 6, 4, 9, "tex/trace_06.png", cracks),
    jets: sheet("tex/trace_06.png", 96, "ray", 8),
    plume: sheet(MIST + "m1a_8x6.png", 72, "plume", 5, 8, 6),
    core: sheet(cracks, 8, "core", 7),
    crest: sheet("tex/circle_03.png", 12, "crest", 3, 1, 1, cracks),
    shade: sheet("tex/circle_05.png", 360, "mist", 2),
    underIce: sheet(cracks, 16, "freeze", 0, 1, 1, "tex/circle_05.png"),
    freeze: sheet(cracks, 24, "freeze", 1, 1, 1, "tex/scorch_01.png"),
  } : undefined;
  const layers = {
    relief,
    ice: sheet("vfx/ice-ult/cracked-surface.png", 30, "frost", 1, 1, 1, "tex/scorch_01.png"),
    glaze: sheet("vfx/ice-ult/cracked-surface.png", 16, "frost", 0, 1, 1, "tex/circle_05.png"),
    light: sheet("tex/circle_05.png", 70, "light", 2),
    wave: sheet("tex/circle_03.png", 16, "wave", 3, 1, 1, "vfx/ice-ult/cracked-surface.png"),
    spray: sheet("vfx/ice-ult/dust.png", 100, "light", 4),
    vapour: sheet(MIST + "m1a_8x6.png", 48, "mist", 5, 8, 6),
    drift: sheet(MIST + "m3a_6x6.png", 32, "mist", 5, 6, 6),
    wake: sheet(MIST + "m2a_4x9.png", 24, "mist", 6, 4, 9),
    flakes: sheet(MIST + "m4a_6x6.png", volume ? 40 : 12, "mist", 7, 6, 6),
    chips: [0, 1, 2].map((i) => sheet("vfx/ice-ult/shard-" + i + ".png", 160, "shard", 8)),
    star: sheet("tex/star_07.png", 640, "light", 9),
    flash: sheet("tex/flare_01.png", 16, "light", 10),
    rays: sheet("tex/scorch_01.png", 16, "light", 10),
  };
  return {
    ...layers,
    textures: [...textures.values()],
    ready: Promise.all(jobs),
    begin() {
      for (const b of sheets) b.begin();
    },
    end() {
      for (const b of sheets) b.end();
    },
    dispose() {
      for (const b of sheets) b.dispose();
      for (const t of textures.values()) t.dispose();
    },
  };
}
