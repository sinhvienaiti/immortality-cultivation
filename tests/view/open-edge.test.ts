import { existsSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OPEN_ARENA } from "../../src/content/open-arena";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { Quality, World } from "../../src/content/types";
import { gameImages, gameModels } from "../../src/view/game-assets";
import plan from "../../src/view/mep-san.json";
import { edgeLayout, outline } from "../../src/view/open-rim";
import { createOpenEdge, edgeTier } from "../../src/view/open-edge";
import { createOpenGround } from "../../src/view/open-ground";
import { EdgeGuard, protectFieldProps } from "../../src/view/open-edge-guard";
import { placeFrontCamera, type Renderer3D } from "../../src/view/renderer";
import { createStageView } from "../../src/view/stage";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const camera = () => new THREE.PerspectiveCamera(28,16/9,1,400);
const images = { async loadAsync(url: string) {
  if (!existsSync("public"+url)) throw Error(url);
  return new THREE.Texture();
} };

describe("xa314 open edge", () => {
  it("replays the baked seed without randomness and keeps every raised footprint out of play", () => {
    expect(plan.seed).toBe(3141228);
    const v = OPEN_ARENA.play.vertices;
    expect(plan.playXZ).toEqual([v[0].xMm,v[0].zMm,v[2].xMm,v[2].zMm].map(mm => mm / 1000));
    const items = edgeLayout();
    expect(items).toHaveLength(1060);
    expect(items.filter(p => p.group === "moc")).toHaveLength(77);
    expect(edgeLayout().map(p => p.matrix.elements)).toEqual(items.map(p => p.matrix.elements));
    let gap = Infinity, raised = 0;
    for (const {side,group,bounds,matrix} of items) {
      if (matrix.determinant() <= 0) throw Error("Mirrored winding");
      const {min,max} = bounds;
      if (max.y <= 0) continue;
      raised++;
      const d = { N:-71.27-max.z, E:min.x-80.915, S:min.z-35.27, W:-80.915-max.x }[side];
      if (d < (group === "moc" ? .67 : .12) + (side === "S" ? .91*max.y : 0) - .002)
        throw Error("Forbidden edge placement " + matrix.elements);
      gap = Math.min(gap,d);
    }
    expect(raised).toBe(389);
    expect(gap).toBeCloseTo(.1298,4);
  });

  it("keeps the entire cut, including corner bevels, beyond the real inset", () => {
    expect(outline).toHaveLength(704);
    const walk = OPEN_ARENA.play.inset.map(p => new THREE.Vector3(p.xMm/1000,0,p.zMm/1000));
    const rect = new THREE.Box3().setFromPoints(walk);
    const nearest = new THREE.Vector3();
    let gap = Infinity;
    for (const [i,pt] of outline.entries()) {
      const next = outline[(i+1)%outline.length]!;
      const segment = new THREE.Line3(new THREE.Vector3(pt[0],0,pt[1]),new THREE.Vector3(next[0],0,next[1]));
      gap = Math.min(gap,rect.distanceToPoint(segment.start));
      for (const corner of walk) gap = Math.min(gap,segment.closestPointToPoint(corner,true,nearest).distanceTo(corner));
    }
    expect(gap).toBeCloseTo(.91,6);
  });

  it("decodes the 12 distributed GLBs, culls at centre and batches the eight follow views", async () => {
    // Use actual geometry, indices and node transforms. Stub only browser image decoding.
    vi.stubGlobal("self",globalThis);
    vi.stubGlobal("Image",class {
      height = 1;
      onload?: () => void;
      set src(_url: string) { queueMicrotask(() => this.onload?.()); }
    });
    vi.spyOn(THREE.TextureLoader.prototype,"load").mockImplementation((_url,done) => {
      const t = new THREE.Texture(); done?.(t); return t;
    });
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const models = { loadAsync: vi.fn(async (url: string) => {
      const bytes = readFileSync("public"+url);
      return loader.parseAsync(Uint8Array.from(bytes).buffer,"");
    }) };
    const host = new THREE.Group(), eye = camera();
    const view = { camera:eye, quality:"high" as Quality };
    const layout = {slots: [] as {x:number; y:number; w:number; h:number}[], extras:[], pouch:[]};
    const words = vi.fn(() => layout);
    const edge = createOpenEdge(host,view as Renderer3D,{words},models,images);
    expect(models.loadAsync).toHaveBeenCalledTimes(12);
    await edge.ready;
    const parts = edge.group.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
    expect(parts).toHaveLength(24);
    for (const {id,lod} of plan.assets) for (const tier of ["ultra","medium","low"] as const) {
      const m = parts.find(o => o.name === "edge-"+tier+"/"+id)!;
      expect(m.geometry.index!.count/3).toBe(lod[tier].triangles);
      const mat = m.material as THREE.MeshStandardMaterial;
      expect(mat.map).toBeTruthy();
      expect(mat.transparent).toBe(false);
      expect(mat.opacity).toBe(1);
      expect(mat.depthWrite).toBe(true);
      expect(mat.depthTest).toBe(true);
      if (id.startsWith("vach-")) expect(m.instanceMatrix.count).toBeLessThan(
        plan.positions.filter(row => row[2] === id).length);
    }
    expect(edge.group.userData.warmInSlices).toBe(true);
    const sea = edge.group.getObjectByName("edge-cloud-1") as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;
    expect(sea.material.depthWrite).toBe(true);
    expect(sea.material.transparent).toBe(false);
    const rock = parts.find(o => o.name === "edge-medium/vach-doc")!;
    const shader = { uniforms:{}, vertexShader:"#include <project_vertex>", fragmentShader:"#include <opaque_fragment>" };
    (rock.material as THREE.Material).onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(shader.uniforms).toMatchObject({ edgeSea: { value:sea.material.map }, seaOffset: { value:sea.material.map!.offset } });
    expect(shader.fragmentShader).toContain("cloudBank(edgeSea");
    expect(shader.fragmentShader).not.toContain("diffuseColor.a");
    for (const o of parts) {
      expect(o.count).toBe(0);
      expect(o.visible).toBe(false);
    }
    const draws = () => {
      let count = 0;
      edge.group.traverseVisible(o => {
        if (!(o instanceof THREE.Mesh)) return;
        if (o instanceof THREE.InstancedMesh) expect(o.count).toBeGreaterThan(0);
        expect(Array.isArray(o.material)).toBe(false);
        expect(o.material.side !== THREE.DoubleSide || o.material.forceSinglePass || !o.material.transparent).toBe(true);
        count++;
      });
      return count;
    };
    expect(edgeTier("low",40)).toBe("medium");
    expect(edgeTier("low",40.01)).toBe("low");
    const totals: Record<string, number[]> = {};
    for (const quality of ["low","medium","high","ultra"] as const) {
      view.quality = quality;
      placeFrontCamera(eye,{x:0,z:-18});
      words.mockClear();
      for (const width of [1280,1920,2520]) {
        eye.aspect = width/1080;
        eye.updateProjectionMatrix();
        edge.draw(width,1080,null);
        expect(draws()).toBe(0);
      }
      expect(words).not.toHaveBeenCalled();
      eye.aspect = 16/9;
      const counts: number[] = [];
      for (const [x,z] of Object.values(plan.camera.followXZ)) {
        placeFrontCamera(eye,{x:x!,z:z!});
        edge.draw(1920,1080,null);
        const n = draws();
        counts.push(n);
        expect(n).toBeLessThanOrEqual(14);
        const active = parts.filter(o => o.visible);
        expect(active.some(m => m.name.endsWith("/bac-them"))).toBe(true);
        expect(active.some(m => m.name.includes("/vach-"))).toBe(true);
        expect(active.some(m => m.name.includes("ultra/"))).toBe(quality==="high" || quality==="ultra");
        expect(active.reduce((a,m) => a+m.count,0)).toBeLessThan(350);
        if (quality === "high") {
          expect(active.filter(m => m.name.includes("/vach-")).every(m => m.name.startsWith("edge-medium/"))).toBe(true);
          expect(active.reduce((a,m) => a + m.count * (m.geometry.index!.count/3),0)).toBeLessThan(500_000);
        }
        for (const m of active) if (m.name.includes("/")) {
          const transform = new THREE.Matrix4();
          m.getMatrixAt(0,transform);
          expect(transform.determinant()).toBeGreaterThan(0);
        }
      }
      totals[quality] = counts;
    }
    console.info("xa314 main pass",totals);
    expect(totals.high).toEqual(totals.ultra);
    // The same batches must lose the raised landmarks under a word band.
    placeFrontCamera(eye,{x:0,z:34.67});
    edge.draw(1920,1080,null);
    const rails = parts.filter(m => m.name.startsWith("edge-lan-"));
    expect(rails.some(m => m.visible)).toBe(true);
    layout.slots.push({x:0, y:700, w:1920, h:380});
    edge.draw(1920,1080,null);
    expect(rails.some(m => m.visible)).toBe(false);
    layout.slots.length = 0;
    edge.draw(1920,1080,null);
    expect(rails.some(m => m.visible)).toBe(true);
    const layers = edge.group.children.filter(o => o.name.startsWith("edge-cloud-")) as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>[];
    const positions = () => layers.map(o => o.material.map!.offset.x);
    const before = positions();
    edge.advance(2); edge.draw(1920,1080,null);
    expect(positions()[0]).toBeGreaterThan(before[0]!);
    expect(positions()[1]).toBeLessThan(before[1]!);
    const freed = [parts[0]!,parts[0]!.geometry,parts[0]!.material as THREE.Material,layers[0]!.material.map!].map(o => vi.spyOn(o,"dispose"));
    edge.dispose(); edge.dispose();
    for (const spy of freed) expect(spy).toHaveBeenCalledOnce();
    expect(host.children).toHaveLength(0);
  });

  it("protects the south hero, a foe, words and the extra 12 px before reappearance", () => {
    const guard = new EdgeGuard(), eye = camera(), hero = new THREE.Vector3(0,0,34.67);
    placeFrontCamera(eye,hero);
    const vp = new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    const view = {camera:eye} as Renderer3D;
    const box = new THREE.Box3().setFromCenterAndSize(hero,new THREE.Vector3(.1,.1,.1));
    guard.begin(view,vp,1920,1080,null,{hero});
    expect(guard.blocked(box,false)).toBe(true);
    const foe = { beasts:{ list:[{alive:true,slot:1,serial:1}] } } as unknown as World;
    guard.begin(view,vp,1920,1080,foe,{ locate: (_slot,_serial,anchor,out) => {
      Object.assign(out,hero); out.y = anchor === "top" ? 2 : 0; return true;
    } });
    expect(guard.blocked(box,false)).toBe(true);
    const rect = {x:990,y:750,w:50,h:50};
    const subjects = {words: () => ({slots:[rect],extras:[],pouch:[]})};
    guard.begin(view,vp,1920,1080,null,subjects);
    expect(guard.blocked(box,false)).toBe(false);
    expect(guard.blocked(box,true)).toBe(true);
    rect.x = 980;
    guard.begin(view,vp,1920,1080,null,subjects);
    expect(guard.blocked(box,false)).toBe(true);
    rect.x = 1010;
    guard.begin(view,vp,1920,1080,null,subjects);
    expect(guard.blocked(box,true)).toBe(false);
  });

  it("also masks existing south props without changing their matrices or the centre view", () => {
    const ground = createOpenGround({...THANH_THACH_AI,arena:"open"});
    const protect = protectFieldProps(ground);
    const mesh = ground.getObjectByName("open-scatter-pine") as THREE.InstancedMesh;
    const pose = new THREE.Matrix4(), hero = new THREE.Vector3();
    for (let i=0; i<mesh.count; i++) {
      mesh.getMatrixAt(i,pose);
      if (pose.elements[14] > hero.z) hero.setFromMatrixPosition(pose);
    }
    const original = mesh.instanceMatrix.array.slice();
    const eye = camera(), guard = new EdgeGuard();
    placeFrontCamera(eye,hero);
    const vp = new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    guard.begin({camera:eye} as Renderer3D,vp,1920,1080,null,{hero});
    protect(guard,new THREE.Frustum().setFromProjectionMatrix(vp));
    const mask = mesh.geometry.getAttribute("edgeHidden");
    expect(mask.array).toContain(1);
    protect();
    expect(mask.array.every(v => v === -1)).toBe(true);
    expect(mesh.instanceMatrix.array).toEqual(original);
  });

  it("unhooks the old match and releases models/images that finish after disposal", async () => {
    const stop = vi.fn();
    const host = {layers:{ground:new THREE.Group()},beforeDraw:()=>stop} as unknown as Renderer3D;
    const imagesDone = vi.fn(), modelsDone = vi.fn();
    vi.spyOn(gameImages,"loadAsync").mockImplementation(async () => {
      const t = new THREE.Texture(); t.addEventListener("dispose",imagesDone); return t;
    });
    vi.spyOn(gameModels,"loadAsync").mockImplementation(async () => {
      const scene = new THREE.Group(), mesh = new THREE.Mesh();
      mesh.geometry.addEventListener("dispose",modelsDone); scene.add(mesh);
      return {scene} as Awaited<ReturnType<typeof gameModels.loadAsync>>;
    });
    const old = createStageView(host,{...THANH_THACH_AI,arena:"open"});
    expect(old.group.getObjectByName("open-edge-xa314")).toBeDefined();
    old.dispose();
    const next = createStageView(host,THANH_THACH_AI);
    await Promise.resolve();
    expect(stop).toHaveBeenCalledOnce();
    expect(imagesDone).toHaveBeenCalledTimes(13);
    expect(modelsDone).toHaveBeenCalledTimes(12);
    expect(next.group.getObjectByName("open-edge-xa314")).toBeUndefined();
    next.dispose();
  });
});
