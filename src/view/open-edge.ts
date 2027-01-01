import * as THREE from "three";
import type { Quality, World } from "../content/types";
import { gameImages, gameModels, sharePixels } from "./game-assets";
import { disposeTree } from "./dispose-tree";
import { EdgeGuard, protectFieldProps, type EdgeSubjects } from "./open-edge-guard";
import { edgeLayout } from "./open-rim";
import type { Renderer3D } from "./renderer";
import plan from "./mep-san.json";

const root = "/assets/immortality-cultivation/ground/arena-edge/";
const url = (path: string) => path.slice(path.indexOf("/assets/immortality-cultivation/"));
type Item = ReturnType<typeof edgeLayout>[number];
type Batch = { mesh: THREE.InstancedMesh; local: THREE.Matrix4 };
type Cell = { box: THREE.Box3; items: Item[] };

function cellsOf(items: Item[]) {
  const cells = new Map<string, Cell>();
  for (const item of items) {
    const e = item.matrix.elements;
    const key = Math.floor(e[12]/12) + "/" + Math.floor(e[14]/12) + "/" + (item.group === "xa");
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = { box: new THREE.Box3(), items: [] });
    cell.items.push(item);
    cell.box.union(item.bounds);
  }
  return [...cells.values()];
}

function cutout(map: THREE.Texture) {
  const mat = new THREE.MeshBasicMaterial({ map, transparent:true, depthWrite:false, side:THREE.DoubleSide });
  mat.forceSinglePass = true;
  mat.customProgramCacheKey = () => "xa314-cutout";
  mat.onBeforeCompile = shader => {
    shader.vertexShader = "varying float edgeFade;\n" + shader.vertexShader.replace("#include <project_vertex>", `
      #include <project_vertex>
      // Fade the entire card by foot depth, never shear the crown off a pine.
      float foot = -(modelViewMatrix * instanceMatrix[3]).z;
      edgeFade = smoothstep(31., 46., foot);`);
    shader.fragmentShader = "varying float edgeFade;\n" + shader.fragmentShader.replace("#include <map_fragment>", `
      #include <map_fragment>
      vec3 muted = mix(vec3(dot(diffuseColor.rgb,vec3(.21,.72,.07))), diffuseColor.rgb, .77);
      diffuseColor.rgb = .61 * mix(muted,vec3(.14,.17,.19),.12);
      diffuseColor.a *= edgeFade;`);
  };
  return mat;
}

// xa314's ridge() bakes six rocks per summit. Keep the lead and selected
// shoulders, leaving occasional entire saddles clear between the groups.
const ridges = {
  N: ["013", "023", "", "01", "02", "0", "03", "01", "024", "0", "03", "012", "03", "014", "0", "02"],
  E: ["03", "", "012", "03", "014", "", "023", "0", "02", "0", "01"],
  W: ["01", "", "034", "02", "013", "", "012", "0", "01", "02", "0"],
  S: [],
};
const seaLevel = -28;

function visibleLayout() {
  const next = { N:0, E:0, W:0, S:0 };
  return edgeLayout().filter(item => {
    if (item.group !== "xa") return true;
    const index = next[item.side]++;
    if (!ridges[item.side][Math.floor(index/6)]?.includes(String(index%6))) return false;
    // The opaque sea hides long tails which would otherwise keep whole
    // ridges in the frustum after their last visible summit has left it.
    item.bounds.min.y = Math.max(item.bounds.min.y, seaLevel);
    return item.bounds.max.y > seaLevel;
  });
}

// Both the seafloor and submerged stone sample the same drifting panorama.
// A second bank fills the gaps in the original transparent cloud strip.
const bank = `
  vec3 cloudBank(sampler2D sea, vec2 uv) {
    vec4 front = texture2D(sea, uv);
    vec4 back = texture2D(sea, vec2(uv.x * .79 + .36, uv.y + .5));
    vec3 depths = mix(vec3(.055,.104,.142), back.rgb * vec3(.39,.50,.60), back.a * .84);
    return mix(depths, front.rgb * vec3(.50,.59,.68), front.a * .94);
  }
`;

function haze(mat: THREE.MeshStandardMaterial, clouds: THREE.Texture) {
  mat.transparent = false;
  mat.depthWrite = true;
  mat.fog = false; // A second scene fog pass would separate rock and sea again.
  mat.customProgramCacheKey = () => "xg52-rock";
  mat.onBeforeCompile = shader => {
    shader.uniforms.edgeSea = { value: clouds };
    shader.uniforms.seaRepeat = { value: clouds.repeat };
    shader.uniforms.seaOffset = { value: clouds.offset };
    shader.vertexShader = "varying vec3 edgePoint;\n" + shader.vertexShader.replace("#include <project_vertex>", `
      #include <project_vertex>
      edgePoint = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;`);
    shader.fragmentShader = bank + `
      varying vec3 edgePoint;
      uniform sampler2D edgeSea;
      uniform vec2 seaRepeat, seaOffset;
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec3 ray = edgePoint - cameraPosition;
      vec2 hit = cameraPosition.xz + ray.xz * ((${seaLevel}. - cameraPosition.y) / min(ray.y,-.01));
      vec2 uvSea = .5 + (hit - vec2(0.,-18.)) / vec2(440.,-360.);
      vec3 mist = cloudBank(edgeSea, uvSea * seaRepeat + seaOffset);
      float farBank = smoothstep(56., 112., length(ray));
      float depth = -edgePoint.y;
      float air = smoothstep(1., 9., depth) * (.14 + .42 * farBank);
      float cover = smoothstep(7., 26., depth + 9. * (mist.g - .14));
      vec3 stone = mix(outgoingLight, outgoingLight * vec3(.72,.91,1.08), smoothstep(1.,6.,depth));
      outgoingLight = mix(mix(stone, vec3(.14,.23,.30), air), mist, cover);
      #include <opaque_fragment>`);
  };
}

export function edgeTier(quality: Quality, distance: number) {
  if (quality === "low") return distance > 40 ? "low" : "medium";
  return quality === "medium" ? "medium" : "ultra";
}

export function createOpenEdge(parent: THREE.Object3D, view: Renderer3D, subjects: EdgeSubjects,
                               models = gameModels, images = gameImages) {
  const group = new THREE.Group();
  group.name = "open-edge-xa314";
  group.visible = false;
  parent.add(group);
  const protectProps = protectFieldProps(parent);
  group.userData.warmInSlices = true;
  const items = visibleLayout(), cells = cellsOf(items);
  const ceiling = Math.ceil(Math.max(...items.map(p => p.bounds.max.y)));
  const batches = new Map<string,Batch>();
  const clouds: { map: THREE.Texture; speed: number }[] = [];
  const guard = new EdgeGuard(), vp = new THREE.Matrix4(), frustum = new THREE.Frustum();
  const ray = new THREE.Vector3(), matrix = new THREE.Matrix4();
  let closed = false, complete = false, drift = 0;
  function batch(key: string, id: string, geometry: THREE.BufferGeometry, material: THREE.Material, local = new THREE.Matrix4()) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.filter(p => p.id === id).length);
    mesh.name = "edge-" + key;
    mesh.frustumCulled = false; // Exact cell + instance culling below, before compaction.
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Give the hidden loading draw a real decoded pose at camera focus.
    // Live compaction overwrites it before the first visible instance.
    mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0,id.startsWith("vach-") ? -8 : 0,-18).multiply(local));
    mesh.count = 0;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    batches.set(key, {mesh,local});
    group.add(mesh);
  }
  async function sea() {
    const texture = await images.loadAsync(url(plan.ground.cloud));
    if (closed) { texture.dispose(); return; }
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    const geometry = new THREE.PlaneGeometry(440,360).rotateX(-Math.PI/2);
    for (const i of [1,4]) {
      const [y, span, phase, opacity] = plan.ground.cloudLayers[i]!;
      const map = i === 1 ? texture : texture.clone();
      map.repeat.set(440/span!,360/(span!*plan.ground.cloudSpanZFactor));
      map.offset.x = phase!;
      const material = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(.49,.56,.64),
        transparent:i !== 1, opacity:i === 1 ? 1 : opacity! * .72, depthWrite:i === 1, fog:false });
      if (i === 1) {
        material.customProgramCacheKey = () => "xg52-sea";
        material.onBeforeCompile = shader => {
          shader.fragmentShader = bank + shader.fragmentShader.replace("#include <map_fragment>",
            "diffuseColor.rgb = cloudBank(map, vMapUv);");
        };
      }
      const layer = new THREE.Mesh(geometry,material);
      layer.name = "edge-cloud-" + i;
      layer.position.set(0,i === 1 ? seaLevel : y!,-18);
      layer.renderOrder = i === 1 ? 1 : i-6;
      group.add(layer);
      clouds.push({map, speed:(i === 1 ? .22 : -.13)/span!});
    }
  }
  async function card(id: string, path: string) {
    const map = await images.loadAsync(url(path));
    if (closed) { map.dispose(); return; }
    map.colorSpace = THREE.SRGBColorSpace;
    batch(id,id,new THREE.PlaneGeometry(1,1).translate(0,.5,0),cutout(map));
  }
  async function model(id: string, tier: string, file: string) {
    const {scene} = await models.loadAsync(root + file);
    if (closed) { disposeTree([scene]); return; }
    // xa314 GLBs have one quantized primitive. Preserve its decode transform.
    scene.updateMatrixWorld(true);
    const node = scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!node?.isMesh || !node.material.isMeshStandardMaterial) {
      disposeTree([scene]);
      throw Error("Unexpected arena edge model " + file);
    }
    const mat = node.material;
    // The rock kit embeds identical Rock030 images. Share pixels, not samplers.
    if (id !== "bac-them") for (const slot of ["map","normalMap","roughnessMap","metalnessMap"] as const) {
      const t = mat[slot];
      if (t) sharePixels(t, "xa314/rock/" + (slot === "metalnessMap" ? "roughnessMap" : slot));
    }
    batch(tier + "/" + id,id,node.geometry,mat,node.matrixWorld);
  }

  // Hold the match's existing load watcher through dynamic loader imports and
  // meshopt decode. Every LOD participates in its texture upload/compile pass.
  const manager = THREE.DefaultLoadingManager;
  // A late completion from a retired arena must not settle the new one.
  const ticket = root + "#" + group.uuid;
  manager.itemStart(ticket);
  const ready = Promise.allSettled([
    sea(), ...Object.entries(plan.cards).map(([id,path]) => card(id,path)),
    ...plan.assets.flatMap(a => (["ultra","medium","low"] as const).map(tier => model(a.id,tier,a.lod[tier].file))),
  ]).then(results => {
    if (closed) return;
    for (const r of results) if (r.status === "rejected") console.warn("Arena edge asset failed",r.reason);
    if (clouds.length) for (const {mesh} of batches.values()) {
      if (mesh.material instanceof THREE.MeshStandardMaterial) haze(mesh.material,clouds[0]!.map);
    }
    complete = true;
  }).finally(() => manager.itemEnd(ticket));

  // If all four rays hit the safe interior, the ground occludes the entire
  // lower world. Leave room for the highest cutout under oblique views.
  function interior(camera: THREE.PerspectiveCamera) {
    const eye = camera.position;
    if (eye.y <= ceiling) return false;
    const [left,north,right,south] = plan.playXZ;
    for (let i=0; i<4; i++) {
      ray.set(i&1 ? 1 : -1,i&2 ? 1 : -1,0).unproject(camera).sub(eye);
      if (ray.y >= 0) return false;
      for (let y=0; y<=ceiling; y+=ceiling) {
        const t = (y-eye.y)/ray.y;
        const x = eye.x + ray.x*t, z = eye.z + ray.z*t;
        if (x <= left! || x >= right! || z <= north! || z >= south!) return false;
      }
    }
    return true;
  }

  function draw(width: number, height: number, world: World | null) {
    if (closed || !complete) return;
    const camera = view.camera;
    camera.updateMatrixWorld();
    if (interior(camera)) {
      if (group.visible) protectProps();
      group.visible = false;
      return;
    }
    group.visible = true;
    for (const [i,c] of clouds.entries()) c.map.offset.x = plan.ground.cloudLayers[i ? 4 : 1]![2]! + drift*c.speed;
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(vp);
    guard.begin(view,vp,width,height,world,subjects);
    protectProps(guard,frustum);
    for (const {mesh} of batches.values()) mesh.count = 0;
    for (const cell of cells) {
      if (!frustum.intersectsBox(cell.box)) continue;
      for (const item of cell.items) {
        if (!frustum.intersectsBox(item.bounds)) continue;
        if (item.bounds.max.y > 0) {
          item.hidden = guard.blocked(item.bounds,item.hidden);
          if (item.hidden) continue;
        }
        // Keep full detail on the broken lip, steps and rubble. The vertical
        // walls and spires share the medium rock kit on High.
        const quality = view.quality === "high" && item.id.startsWith("vach-") ? "medium" : view.quality;
        const tier = edgeTier(quality,item.bounds.distanceToPoint(camera.position));
        const part = item.group === "moc" ? batches.get(item.id) :
          batches.get(tier+"/"+item.id) ?? batches.get("medium/"+item.id) ?? batches.get("ultra/"+item.id) ?? batches.get("low/"+item.id);
        if (part) part.mesh.setMatrixAt(part.mesh.count++,matrix.multiplyMatrices(item.matrix,part.local));
      }
    }
    for (const {mesh} of batches.values()) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
  return {
    group, ready, draw,
    advance(dt: number) { drift += dt; },
    dispose() {
      if (closed) return;
      closed = true;
      group.removeFromParent();
      disposeTree([group]);
      group.clear();
      batches.clear();
      clouds.length = 0;
    },
  };
}
