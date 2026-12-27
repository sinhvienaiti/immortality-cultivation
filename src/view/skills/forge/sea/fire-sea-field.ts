// Source: captures/tu-tien/fire-sea-r10/r10-src/fire-sea-field.ts sha256 c0d4953bfe01 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
import * as THREE from "three";
import { gameImages } from "../../../game-assets";
import { StarInst } from "../star-ult-cards";
import { ease, fade, hash } from "../light-skill-kit";

const FLAME = { name: "dragonhold-ground-fire", cols: 8, rows: 4, frames: 32, fps: 24 } as const;

const mixed = [0, 0, 0];
/** Cards copy their tint at once, so one array serves them all. */
const tinted = (r: number, g: number, b: number) => ((mixed[0] = r), (mixed[1] = g), (mixed[2] = b), mixed);

/** The burning tongues on plants and on foes. (The lab's cards of smoke and its trail behind the thrown sun belonged to rounds 1–7.) */
export class FireField {
  private flame: StarInst | null = null;
  private readonly p = new THREE.Vector3();
  constructor(private camera: THREE.Camera) {}
  async load(group: THREE.Group, base: string, upload: (t: THREE.Texture) => void) {
    const { name, cols, rows, frames, fps } = FLAME,
      pool = new StarInst(group, name, 170, "add", [1.6, 0.72, 0.28], 10, 2.7),
      map = await gameImages.loadAsync(base + "fire/" + name + ".atlas.png");
    map.colorSpace = THREE.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    upload(map);
    pool.attach(map, { cols, rows, frames, fps });
    // Blend adjacent atlas cells on the GPU, including the seam of each loop.
    const m = pool.mesh.material;
    m.forceSinglePass = true;
    m.vertexShader =
      "varying vec3 nextCell;\n" +
      m.vertexShader.replace(
        "vAlpha = iData.y;",
        `
        float next=mod(f+1.,${frames}.);
        vec2 offset=vec2(mod(next,uGrid.x),uGrid.y-1.-floor(next/uGrid.x))-tile;
        nextCell=vec3(vUv+offset/uGrid,fract(iData.x)); vAlpha=iData.y;`,
      );
    m.fragmentShader =
      "varying vec3 nextCell;\n" +
      m.fragmentShader
        .replace("texture2D(uMap, vUv)", "mix(texture2D(uMap,vUv),texture2D(uMap,nextCell.xy),nextCell.z)")
        // Standing flames on foes (told apart by their blue, .10) lose the pointed feet of the painting, so they grow out of the ground.
        .replace("* vAlpha;", "* vAlpha * mix(1., smoothstep(-.20,.06,dot(fract(vUv*vec2(8.,4.))-.5,vec2(-.78,.63))), step(.08,vTint.b));");
    this.flame = pool;
  }
  begin() {
    this.flame?.begin();
  }
  end() {
    this.flame?.end();
  }
  /** A tongue of flame standing on something that burns. */
  tongue(x: number, y: number, z: number, size: number, age: number, id: number) {
    const gain = 0.72 * ease(age / 0.1) * fade(age, 0.3, 0.32),
      h = hash(id * 3.3 + x);
    this.flame?.billboard(this.camera, this.p.set(x, y + size * 0.26, z + 0.1), size, gain, (age * 26 + 32 * h) % 32, -0.785 + 0.5 * (h - 0.5), tinted(1.3, 0.62, 0.05), false);
  }
  /** A foe that stands and burns. The flames stand on the ground just behind it, so its black shape stays whole in front. */
  burning(x: number, z: number, size: number, t: number, id: number, k: number) {
    for (let j = 0; j < 2; j++) {
      const h = hash(id * 3.3 + j * 7.1),
        s = size * (0.8 + 0.4 * h);
      this.flame?.billboard(this.camera, this.p.set(x + (j - 0.5) * 0.24 * size, 0.12 * s, z - 0.35 - 0.15 * j), s, 0.8 * k * (0.86 + 0.14 * Math.sin(t * 11 + id + j)), (t * 26 + 32 * h) % 32, -0.86 + 0.3 * (h - 0.5), tinted(1.05, 0.78, 0.1), false);
    }
  }
}
