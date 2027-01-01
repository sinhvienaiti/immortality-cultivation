import * as THREE from "three";
import type { World } from "../content/types";
import { uToM } from "../sim/fixed";
import type { ActorsView } from "./actors";
import type { WordLayout } from "./damage-numbers";
import type { Renderer3D } from "./renderer";
import plan from "./mep-san.json";

const { foePaddingPx, wordPaddingPx, hudPaddingPx } = plan.scatter.screenGuard;
type Rect = { x: number; y: number; w: number; h: number };
export interface EdgeSubjects {
  hero?: THREE.Vector3;
  locate?: ActorsView["locate"];
  words?: () => WordLayout | null;
}

/** Screen rectangles in CSS pixels, using the final camera and interpolated
 * actor poses. Reuse the typing layout instead of forcing DOM layout per prop. */
export class EdgeGuard {
  private readonly zones: Rect[] = [];
  private size = 0;
  private width = 0;
  private height = 0;
  private readonly projected = new THREE.Box3();
  private readonly body = new THREE.Box3();
  private readonly top = new THREE.Vector3();
  private readonly base = new THREE.Vector3();
  private readonly vp = new THREE.Matrix4();

  private add(x: number, y: number, w: number, h: number, padding: number) {
    const zone = this.zones[this.size] ??= { x:0, y:0, w:0, h:0 };
    this.size++;
    zone.x = x - padding; zone.y = y - padding;
    zone.w = w + 2*padding; zone.h = h + 2*padding;
  }

  private project(box: THREE.Box3) {
    const b = this.projected.copy(box).applyMatrix4(this.vp);
    const y = b.max.y;
    b.min.x = (1+b.min.x)*this.width/2; b.max.x = (1+b.max.x)*this.width/2;
    b.max.y = (1-b.min.y)*this.height/2; b.min.y = (1-y)*this.height/2;
    return b;
  }

  private actor(base: THREE.Vector3, top: THREE.Vector3, radius: number) {
    this.body.set(base, base).expandByPoint(top);
    this.body.min.x -= radius; this.body.min.z -= radius;
    this.body.max.x += radius; this.body.max.z += radius;
    const {min,max} = this.project(this.body);
    if (min.z > 1 || max.z < -1 || min.x > this.width || min.y > this.height || max.x < 0 || max.y < 0) return;
    // Include the name/badge above the head.
    this.add(min.x, min.y-wordPaddingPx, max.x-min.x, max.y-min.y+wordPaddingPx, foePaddingPx);
  }

  begin(view: Renderer3D, vp: THREE.Matrix4, width: number, height: number,
        world: World | null, subjects: EdgeSubjects) {
    this.vp.copy(vp);
    this.size = 0;
    const layout = subjects.words?.();
    this.width = width; this.height = height;
    // Collect once for the frame, only when the camera can see the rim.
    const doc = view.canvas?.ownerDocument;
    if (doc) for (const el of doc.querySelectorAll<HTMLElement>("[data-keepout], .ic-bq:not(.ic-hud-wings), .kit-learning-frame")) {
      if (layout && el.matches(".ic-wing-slot,.ic-pouch-cell,.ic-bq")) continue;
      const b = el.getBoundingClientRect();
      if (b.width && b.height && b.height < height * 0.9) this.add(b.left,b.top,b.width,b.height,hudPaddingPx);
    }
    if (layout) {
      for (const list of [layout.slots, layout.extras, layout.pouch])
        for (const r of list) this.add(r.x,r.y,r.w,r.h,wordPaddingPx);
    } else if (view.viewInsets?.bottom) {
      this.add(0,height-view.viewInsets.bottom,width,view.viewInsets.bottom,wordPaddingPx);
    }
    if (view.viewInsets?.top) this.add(0,0,width,view.viewInsets.top,hudPaddingPx);
    if (subjects.hero) {
      this.top.copy(subjects.hero); this.top.y += 3;
      this.actor(subjects.hero, this.top, 1.1);
    }
    if (!world) return;
    for (const hero of world.heroes ?? []) {
      this.base.set(uToM(hero.x),0,uToM(hero.z));
      this.actor(this.base, this.top.set(this.base.x,3,this.base.z), 1.1);
    }
    for (const b of world.beasts.list) {
      if (!b.alive || b.freed) continue;
      if (!subjects.locate?.(b.slot,b.serial,"base",this.base) || !subjects.locate(b.slot,b.serial,"top",this.top)) {
        this.base.set(uToM(b.x),0,uToM(b.z));
        this.top.set(this.base.x, uToM(b.y) + 3, this.base.z);
      }
      this.actor(this.base, this.top, b.boss ? Math.max(4,this.top.y) : b.general ? 2.5 : 1.6);
    }
  }

  blocked(box: THREE.Box3, hidden: boolean) {
    const {min,max} = this.project(box);
    const extra = hidden ? 12 : 0;
    for (let i = 0; i < this.size; i++) {
      const r = this.zones[i]!;
      if (max.x >= r.x-extra && min.x <= r.x+r.w+extra && max.y >= r.y-extra && min.y <= r.y+r.h+extra) return true;
    }
    return false;
  }
}

/** Existing field props can also stand between a southbound player and the
 * camera. Mask their cards independently, leaving the instance order and
 * transforms intact for the skills that read or move them. */
export function protectFieldProps(ground: THREE.Object3D) {
  const cards: { mesh: THREE.InstancedMesh; mask: THREE.InstancedBufferAttribute }[] = [];
  const shape = new THREE.Box3(new THREE.Vector3(-.5,0,0), new THREE.Vector3(.5,1,0));
  const matrix = new THREE.Matrix4(), bounds = new THREE.Box3();
  for (const mesh of ground.getObjectByName("open-scatter")?.children ?? []) {
    if (!(mesh instanceof THREE.InstancedMesh) || !(mesh.material instanceof THREE.MeshBasicMaterial)) continue;
    const mask = new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count).fill(-1), 1);
    mesh.geometry.setAttribute("edgeHidden", mask);
    const mat = mesh.material, sway = mat.onBeforeCompile;
    mat.customProgramCacheKey = () => "open-scatter-touch-xa314";
    mat.onBeforeCompile = (shader, renderer) => {
      sway.call(mat, shader, renderer);
      shader.vertexShader = "attribute float edgeHidden; varying float edgeFade;\n" +
        shader.vertexShader.replace("#include <project_vertex>", `
          #include <project_vertex>
          float foot = -(modelViewMatrix * instanceMatrix[3]).z;
          edgeFade = edgeHidden < 0. ? 1. : (1. - edgeHidden) * smoothstep(31., 46., foot);`);
      shader.fragmentShader = "varying float edgeFade;\n" +
        shader.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.a *= edgeFade;");
    };
    cards.push({ mesh, mask });
  }
  return (guard?: EdgeGuard, frustum?: THREE.Frustum) => {
    for (const {mesh, mask} of cards) {
      let changed = false;
      for (let i = 0; i < mesh.count; i++) {
        const old = mask.getX(i);
        let hidden = -1;
        if (guard && frustum) {
          hidden = 0;
          mesh.getMatrixAt(i,matrix);
          bounds.copy(shape).applyMatrix4(matrix);
          if (frustum.intersectsBox(bounds) && guard.blocked(bounds,old === 1)) hidden = 1;
        }
        if (old !== hidden) { mask.setX(i,hidden); changed = true; }
      }
      if (changed) mask.needsUpdate = true;
    }
  };
}
