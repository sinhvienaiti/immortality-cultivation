/** The original box stays in the half-size picture. Only its expensive march
 * moves to a separate target. The final composite and its depth test are unchanged. */
import * as THREE from "three";
import { hookScene } from "../../scene-hooks";

type Box = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

export class SplitVolume {
  private readonly bulk = new THREE.WebGLRenderTarget(8, 8, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(8, 8, THREE.UnsignedIntType),
  });
  private readonly unhook: () => void;

  constructor(scene: THREE.Scene, detail: Box, shader: string) {
    const { bulk } = this, inverseSize = new THREE.Vector2();
    const source = detail.material, volume = new THREE.Scene();
    const march = new THREE.Mesh(detail.geometry, source);
    march.frustumCulled = false;
    march.name = detail.name + "-march";
    source.defines.SPLIT_DISTANCE = 1;
    volume.add(march);
    // Keep both materials under apart for frame adoption and disposal. A
    // hidden child is never visited by the half pass, even during warm-up.
    volume.visible = false;
    detail.add(volume);
    detail.material = new THREE.ShaderMaterial({
      uniforms: { ...source.uniforms, bulk: { value: bulk.texture }, distanceMap: { value: bulk.depthTexture }, inverseSize: { value: inverseSize } },
      side: source.side, vertexShader: source.vertexShader, fragmentShader: shader,
      transparent: source.transparent, premultipliedAlpha: source.premultipliedAlpha,
      depthTest: source.depthTest, depthWrite: source.depthWrite,
      blending: source.blending, blendSrc: source.blendSrc, blendDst: source.blendDst,
    });
    // Colour-only pictures also need local distance for reconstruction.
    source.depthTest = source.depthWrite = true;
    this.unhook = hookScene(scene, "onBeforeRender", (r, _scene, camera) => {
      if (!detail.visible || !detail.material.visible) return;
      const half = r.getRenderTarget()!;
      inverseSize.set(1 / half.width, 1 / half.height);
      bulk.setSize(Math.ceil(half.width / 2), Math.ceil(half.height / 2));
      volume.visible = true;
      try {
        r.setRenderTarget(bulk);
        r.render(volume, camera);
      } finally {
        volume.visible = false;
        r.setRenderTarget(half);
      }
    });
  }

  dispose() {
    this.unhook();
    this.bulk.dispose();
  }
}

/** All distances are in local metres. Re-evaluate the field only at folds. */
export const folds = (field: string, direction: string, probe: string, distance: string | null = "surface") => /* glsl */ `${field}
  int bestTap(vec4 d) {
    int i=0;
    if(d.y<d.x) i=1;
    if(d.z<d[i]) i=2;
    if(d.w<d[i]) i=3;
    return i;
  }
  uniform highp sampler2D bulk, distanceMap;
  uniform vec2 inverseSize;

  void main() {
    vec2 uv=gl_FragCoord.xy*inverseSize;
    ivec2 size=textureSize(bulk,0);
    vec2 grid=uv*vec2(size)-.5, f=fract(grid);
    ivec2 base=ivec2(floor(grid));
    vec4 weights=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
    vec4 colour[4], depth, opacity;
    for(int i=0;i<4;i++){
      ivec2 p=clamp(base+ivec2(i&1,i>>1),ivec2(0),size-1);
      colour[i]=texelFetch(bulk,p,0);
      opacity[i]=colour[i].a;
      depth[i]=texelFetch(distanceMap,p,0).r*1024.;
    }
    float hi=max(max(opacity.x,opacity.y),max(opacity.z,opacity.w));
    if(hi<.003) discard;
    float lo=min(min(opacity.x,opacity.y),min(opacity.z,opacity.w));
    // Choose the best supported surface before interpolating. Do not probe
    // empty space between two overlapping curtains or a cleared texel.
    vec4 support=weights*opacity;
    float mass=dot(weights,opacity);
    if(mass<.002) discard;
    int j=bestTap(-support);
    vec4 dz=abs(depth-depth[j]);
    vec4 layer=1./(1.+dz*dz);
    float first=dot(depth,support*layer)/dot(support,layer);
    vec3 dir=normalize(${direction});
    vec4 sum=vec4(0.);
    for(int i=0;i<4;i++) sum+=weights[i]*colour[i];
    // Compensate for the extra bilinear footprint, bounded by the four
    // actual integrals so silhouettes cannot acquire a bright fringe.
    vec2 dx=vec2(1./float(size.x),0.), dy=vec2(0.,1./float(size.y));
    vec4 average=.25*(textureLod(bulk,uv-dx,0.)+textureLod(bulk,uv+dx,0.)
                     +textureLod(bulk,uv-dy,0.)+textureLod(bulk,uv+dy,0.));
    vec4 fine=.48*(sum-average);
    float spread=max(max(dz.x,dz.y),max(dz.z,dz.w));
    if(hi-lo>.045 || spread>.25){
${probe}
      // A dense local sample favours the front layer. Where it tears open
      // preserve the integral behind it, including translucent soot.
      float cover=smoothstep(.025,.36,nearFire.a);
      vec4 fit=mix(vec4(1.),layer,.30*cover);
      fit*=1.+.6*(cover-.5)*(opacity-sum.a);
      vec4 w=weights*fit/dot(weights,fit);
      sum=vec4(0.);
      for(int i=0;i<4;i++) sum+=w[i]*colour[i];
      sum.rgb+=.14*(nearFire.rgb*sum.a-nearFire.a*sum.rgb);
    }
    vec4 low=min(min(colour[0],colour[1]),min(colour[2],colour[3]));
    vec4 high=max(max(colour[0],colour[1]),max(colour[2],colour[3]));
    sum=clamp(sum+fine,low,high);
    if(sum.a<.003) discard;
    ${distance ? `// Match the final pass's alpha-weighted depth across occluders.
    float surface=dot(depth,support)/mass;
    vec3 q=cameraPosition+${distance}*dir;
    vec4 clip=projectionMatrix*viewMatrix*vec4(q,1.);
    gl_FragDepth=.5+.5*clip.z/clip.w;` : ""}
    gl_FragColor=sum;
  }
`;

/** Sea and Earth measure height from the bottom of the box. */
export const fireFolds = (field: string, body = "body", density = "1.75") =>
  folds(field, "local-(cameraPosition-origin)", /* glsl */ `
      fall=max(.2,-dir.y);
      vec4 nearFire=vec4(0.);
      for(int k=0;k<3;k++){
        vec3 p=cameraPosition-origin+dir*(first+(float(k)-1.)*stepSize), rgb;
        if(any(greaterThan(abs(p),halfBox))) continue;
        p.y+=halfBox.y;
        float s=${body}(p,rgb);
        if(s<0.) nearFire+=vec4(rgb,1.)*((1.-nearFire.a)*(1.-exp(${density}*s*stepSize)));
      }`);

/** Colour-only pictures use their own density field to choose the front
 * layer. Preserve the integrated light, including the original tint and gain. */
export function splitSmoke(scene: THREE.Scene, mesh: Box, stride: string, split: boolean) {
  if (!split) return;
  const shader = mesh.material.fragmentShader;
  const main = shader.lastIndexOf("void main()");
  if (main < 0) throw new Error("Missing volume entry point");
  const probe = /* glsl */ `
      float step1=${stride};
      vec3 p=cameraPosition+dir*first;
      float d=min(field(p),field(p+dir*step1));
      float density=smoothstep(.72,-1.6,d/step1);
      vec4 nearFire=vec4(sum.rgb/max(sum.a,.003),1.)*density;`;
  return new SplitVolume(scene, mesh, folds(shader.slice(0, main), "vW-cameraPosition", probe, null));
}
