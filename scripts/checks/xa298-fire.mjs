// node --import tsx scripts/checks/xa298-fire.mjs in the merge clone.
// Compare the draw inputs of the approved ?hon=hoa6 and the only live soul field.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ref = resolve("../.wt-ic-hon-hoa");
const locked = resolve("../../../typing-game-review/captures/tu-tien/linh-hon-hoa-DUYET-r6-src");
const loaded = root => file => import(pathToFileURL(resolve(root,file)));
const poseData = [[-3,-4,0,1.8,0],[3,-6,2,3,-1],[6,-3,-6,2,-2]];
async function walk(root, original, pos) {
  const load = loaded(root);
  const T = await load("node_modules/three/build/three.module.js");
  const { FlameField6 } = await load("src/view/souls/hoa6-field.ts");
  const { soulBurst } = await load("src/view/souls/field.ts");
  const { soulPose } = await load("src/ui/soul-layout.ts");
  const { soulHit } = await load("src/view/souls/absorb-times.ts");
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28,16/9,1,400);
  cam.position.set(0,35,31); cam.lookAt(0,0,-7.5); cam.updateMatrixWorld();
  const draws = [], textures = [], frames = [];
  const ctx = new Proxy({measureText:()=>({width:23}),getImageData:()=>({data:new Uint8Array(0)})},
    {get:(o,k)=>Reflect.get(o,k)??((...args)=>draws.push([k,...args]))});
  globalThis.document = {createElement:()=>({getContext:()=>ctx})};
  const loadTexture = T.TextureLoader.prototype.load;
  T.TextureLoader.prototype.load = path => {
    const tex = new T.Texture();
    tex.name = path;
    textures.push(path);
    assert.deepEqual(readFileSync(resolve(root,"public"+path)),readFileSync(resolve(locked,"anh-souls",path.split("/").pop())));
    return tex;
  };
  let callbacks=0;
  const place = c => {assert.equal(c,cam);callbacks++;};
  const gl={initTexture(){}};
  const field = original ? new FlameField6(scene,place,"hoa6",undefined,gl,"high") : new FlameField6(scene,place,undefined,gl,"high");
  try {
    assert.equal(textures.length,3);
    const [x,z,dx,y,dz]=pos, p=soulPose();
    field.projection.set(cam,1920,1080); field.qi.face(cam);
    p.source.set(x,0,z);p.rest.set(x+dx,y,z+dz);p.centre.copy(p.rest);
    p.emWidth=3.28;p.placed=true;field.projection.project(p,x+dx,y,z+dz);
    const word={text:"book",font:'700 % "IC Imperial Gold"',offsets:[-.84,-.28,.28,.84]};
    const b=Object.assign(soulBurst(),{id:7,start:0,w:3.4,h:1.8,em:p.em/p.ppm,drops:6,hit:soulHit(12)});
    b.at.copy(p.centre);
    field.fallen(7,x,z,.99,1.1);
    for(let i=0;i<180;i++) {
      field.begin(1/60);
      p.elapsed=i/60;
      if(i<120) field.orb(p,false,1,false,1,7,word,i>=100,i<100?0:i<110?1:3);
      else field.burst(b,(i-120)*1000/60,{x:1.5,z:3},1);
      field.end();
      const hash=createHash("sha256");
      const add=v=>hash.update(JSON.stringify(v));
      for(const mesh of scene.children) {
        const {geometry:g,material:m}=mesh;
        if(mesh.visible) mesh.onBeforeRender(gl,scene,cam,g,m,null);
        add([mesh.name,mesh.visible,mesh.renderOrder,g.instanceCount,g.drawRange,m.defines,m.blending,m.depthTest,m.depthWrite]);
        if (!i) add([m.vertexShader,m.fragmentShader]);
        for (const [key,a] of Object.entries({...g.attributes,index:g.index})) if(a) {
          add([key,a.itemSize,a.version,a.updateRanges]);hash.update(a.array);
        }
        for(const [key,{value:v}] of Object.entries(m.uniforms)) {
          add(key);
          if(v?.isTexture) {
            add([v.name,v.version,v.format,v.type,v.minFilter,v.magFilter]);
            if(v.image?.data) hash.update(v.image.data);
          } else add(v?.toArray?.()??v);
        }
      }
      add([field.formed(7),field.answer.glow.value.toArray(),field.answer.lift.value.toArray(),callbacks,draws.splice(0)]);
      frames.push(hash.digest("hex"));
    }
    assert.ok(callbacks>0);
    assert.equal(new Set(frames).size,180);
    return frames;
  } finally {
    field.dispose(); T.TextureLoader.prototype.load=loadTexture; delete globalThis.document;
    assert.equal(scene.children.length,0);
  }
}
for(const file of ["field","flight","ghost","hero-answer","absorb-times","ink","qi","qi-book","qi-shader","hoa-book","hoa-layer","hoa-shader","hoa5-field","hoa5-flame","hoa5-layer","hoa5-shader","hoa6-field","hoa6-flame"]){
  assert.deepEqual(readFileSync(resolve(ref,"src/view/souls",file+".ts")),readFileSync(resolve(locked,"souls",file+".ts")));
}
for(const pos of poseData) {
  const expected=await walk(ref,true,pos), actual=await walk(".",false,pos);
  for(let i=0;i<180;i++) assert.equal(actual[i],expected[i],JSON.stringify({pos,i}));
  console.log(JSON.stringify({pos,frames:actual.length,sha256:createHash("sha256").update(actual.join("")).digest("hex")}));
}
