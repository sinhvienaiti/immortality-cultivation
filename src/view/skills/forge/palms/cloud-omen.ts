// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/cloud-omen.ts sha256 d203d723130b (26/12/2026, approved r6).
// const omen = new CloudOmen(parent, smokeVolume)  // tileable 3D noise
// omen.bake(renderer, geometry, localToContact, radiusM) once, before shader warmup
// omen.enabled = true, omen.intensity = 1. Include omen.mesh in the scene warmup.
// omen.start(contactMetres, tick, appearanceTick, hitTick) 24 ticks before appearance
// omen.update(tick, reduced) each frame at 60 Hz. clear() on cancel, dispose() on unload.
import * as THREE from "three";

export class CloudOmen {
  enabled = false;
  intensity = 1;
  private readonly shade = new THREE.WebGLRenderTarget(256, 256, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false,
  });
  private readonly shape = { value: 0 };
  private readonly weight = { value: 0 };
  private begin = Infinity;
  private appear = 0;
  private hit = 0;
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(parent: THREE.Object3D, volume: THREE.Data3DTexture) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      uniforms: { shadowMapInk: { value: this.shade.texture }, smoke: { value: volume }, weight: this.weight, shape: this.shape },
      vertexShader: `varying vec2 v; void main(){
        v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
        uniform sampler2D shadowMapInk;
        uniform highp sampler3D smoke;
        uniform float weight,shape;
        varying vec2 v;
        void main(){
          vec2 p=v-.5;
          vec3 n=texture(smoke,vec3(p*1.1,shape*.28)).rgb;
          vec2 q=p+(n.xy-.5)*(.18-.17*shape);
          float cloud=textureLod(shadowMapInk,.5+q*.60,5.6).r;
          float body=textureLod(shadowMapInk,.5+q,mix(5.,1.3,shape)).r;
          float cover=mix(1.12*cloud,.29*cloud+.85*body,shape);
          cover*=1.-smoothstep(.39,.5,max(abs(p.x),abs(p.y)));
          gl_FragColor=vec4(.003,.001,.009,weight*min(1.,cover));
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    this.mesh.renderOrder = 13.35;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }
  // Project the actual striking pose once. Mip levels provide the moving penumbra.
  bake(r: THREE.WebGLRenderer, geo: THREE.BufferGeometry, localToContact: THREE.Matrix4, radiusM: number) {
    const half = radiusM * 2.65, cam = new THREE.OrthographicCamera(-half, half, half, -half, .01, 8 * half);
    cam.position.y = 4 * half; cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthTest: false });
    const solid = new THREE.Mesh(geo, mat);
    solid.matrixAutoUpdate = false; solid.matrix.copy(localToContact); solid.updateMatrixWorld(true); solid.frustumCulled = false;
    const old = r.getRenderTarget(), clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    try {
      r.setRenderTarget(this.shade); r.setClearColor(0, 0); r.clear();
      r.render(solid, cam);
      this.mesh.scale.setScalar(half * 2);
    } finally { r.setRenderTarget(old); r.setClearColor(clear, alpha); mat.dispose(); }
  }
  start(contact: THREE.Vector3, tick: number, appearanceTick: number, hitTick: number) {
    this.mesh.position.copy(contact); this.mesh.position.y += .085;
    this.begin = tick; this.appear = appearanceTick; this.hit = hitTick;
  }
  update(tick: number, reduced = false) {
    const ease = THREE.MathUtils.smoothstep;
    if (tick < this.begin || tick >= this.hit + 18 || !this.enabled || !(this.intensity > 0)) {
      this.mesh.visible = false; return;
    }
    this.shape.value = ease(tick, this.appear - 6, this.hit);
    this.weight.value = .86 * Math.min(1, this.intensity) * ease(tick, this.begin, this.appear) *
      (1 - ease(tick, this.hit, this.hit + 18)) * (reduced ? .75 : 1);
    this.mesh.visible = this.weight.value > 0;
  }
  clear() { this.begin = Infinity; this.mesh.visible = false; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.shade.dispose(); }
}
