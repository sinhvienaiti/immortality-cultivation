/** Painted profile and dorsal ridge for the xa151b ribbon. No change to the chase clock. */
import * as T from "three";

// Flank, fins and belly are all in the same strip of the straight dragon painting.
// Keep the pale line under the scales and the negative space between the spines.
export const crestedBody = /* glsl */ `
  float width=(.90+.32*bell(s-.275,.085)+.19*bell(s-.56,.1)-.045*bell(s-.17,.052))
      *(1.-.82*smoothstep(.56,.855,s))*(1.+.035*sin(w));
  v=y/max(.12,width);
  // Leave room between the painted dorsal teeth. Preserve the belly UVs.
  v-=.19*smoothstep(.92,1.86,v);
  vec2 uv=vec2((610.+s*576.)/1584.,1.-(349.-v*43.+s*9.)/672.);
  vec2 shift=vec2(192./1584.,-3./672.);
  vec3 paint=mix(texture2D(flank,uv).rgb,texture2D(flank,uv-shift).rgb,smoothstep(.31,.37,s));
  paint=mix(paint,texture2D(flank,uv-2.*shift).rgb,smoothstep(.635,.7,s));
  float f=paint.g;
  float body=smoothstep(.21,.52,f)*smoothstep(.074,.143,s)*(1.-smoothstep(.73,.84,s));
  body*=1.-smoothstep(1.9,2.12,abs(v));
  float turn=.16*sin(w*.66)+bank*.19;
  float value=clamp((f-.49)*2.97+.12*bell(v-.25-turn,.35)-.25*bell(v+.56,.38),0.,1.);
  vec3 c=mix(deep,mid,value);
  float rim=smoothstep(.86,1.,abs(v))*(1.-.78*smoothstep(1.04,1.22,v));
  c=mix(c,hot,smoothstep(.69,.98,f)*.82);
  c+=vec3(.96,.86,.66)*smoothstep(.62,.94,paint.b)*.28;
  c*=1.-.32*smoothstep(1.07,1.24,v);
  c+=mix(hot,vec3(1.5,1.38,.91),.44)*rim*f*.96;
  float flow=mask(plume,vec2(s*1.23,.5+(v-.12*sin(w))*.36));
  c+=mid*flow*.21;
  float crest=mask(fringe,vec2((s-.066)/.46,.43+(y-width*1.03-.17*sin(w))*.34));
  crest*=smoothstep(.065,.16,s)*(1.-smoothstep(.33,.48,s));
  float t=mask(tuft,vec2(.031+.954*clamp((s-.684)/.316,0.,1.),.5+(y-.31*sin(w))*.26));
  t*=smoothstep(.682,.75,s);
  float energy=max(crest*.91,t*1.12);
  vec3 fire=mix(mid*.59,hot,smoothstep(.33,1.,energy))*min(1.14,energy*1.8);
  c=mix(c,fire,clamp(energy*1.65,0.,1.));
  float alpha=max(body,smoothstep(.036,.44,energy));
  gl_FragColor=vec4(min(c+hot*(1.-front)*.65,vec3(5.)),alpha*front*fade);
`;

// Read the profile in its own tangent frame. The nose stays at the leading
// sample, even when a turn would fold the horns on the inside of the ribbon.
export function createCrown(group: T.Group, face: T.Texture, mid: T.Color, hot: T.Color, deep: T.Color) {
  const direction = new T.Vector2();
  const size = { value: 0 };
  const alpha = { value: 0 };
  const mat = new T.ShaderMaterial({
    uniforms: {
      face: { value: face }, mid: { value: mid }, hot: { value: hot }, deep: { value: deep },
      direction: { value: direction }, size, alpha,
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform vec2 direction;
      uniform float size;
      varying vec2 local;
      void main() {
        local=vec2(uv.x-.9,uv.y-.5);
        vec4 tip=modelViewMatrix*vec4(0.,0.,0.,1.);
        tip.xy+=size*(direction*local.x+vec2(-direction.y,direction.x)*local.y);
        gl_Position=projectionMatrix*tip;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 local;
      uniform sampler2D face;
      uniform vec3 mid,hot,deep;
      uniform vec2 direction;
      uniform float alpha;
      float ink(vec2 p,vec2 cell) {
        return texture2D(face,(cell+clamp(p,.005,.995))*vec2(.25,.5)).r;
      }
      void main(){
        float y=local.y*sign(direction.x);
        vec2 profile=vec2(.89+local.x,.466+y+.12*local.x);
        float side=ink(profile,vec2(0.,1.))*smoothstep(.24,.49,profile.x);
        bool down=direction.y<0.;
        vec2 front=vec2(.5+local.y,.255-local.x);
        vec2 back=vec2(.5-local.y,.88+local.x);
        float axial=down ? ink(front,vec2(2.,1.)) : ink(back,vec2(2.,0.))*smoothstep(.24,.56,back.y);
        float weight=smoothstep(.17,.73,abs(direction.x));
        // Preserve thin whiskers and horns through the change of view.
        float f=sqrt(max(0.,mix(axial*axial,side*side,weight)));
        vec3 c=mix(deep,mid,smoothstep(.15,.79,f));
        c=mix(c,hot,smoothstep(.65,.99,f));
        c+=hot*smoothstep(.94,1.,f)*.84;
        c+=mix(mid,hot,.48)*f*(1.-smoothstep(.38,.65,profile.x))*.57;
        c+=vec3(.88,.81,.65)*smoothstep(.83,1.,f)*.34;
        gl_FragColor=vec4(c,alpha*smoothstep(.04,.33,f));
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7.5;
  group.add(mesh);
  const a = new T.Vector3(), b = new T.Vector3();
  function pose(tip: T.Vector3, neck: T.Vector3, camera: T.Camera, distance: number, fade: number, exit: number) {
    mesh.position.copy(tip);
    a.copy(tip).project(camera);
    b.copy(neck).project(camera);
    const m = camera.projectionMatrix.elements;
    direction.set((a.x - b.x) / m[0]!, (a.y - b.y) / m[5]!).normalize();
    // Centre the rear of the painted mane over the throat as the head banks.
    direction.y -= 0.10 * Math.abs(direction.x);
    direction.normalize();
    size.value = 9.5 * T.MathUtils.smoothstep(distance, 0, 6.4) * (1 - 0.36 * exit);
    alpha.value = fade * (1 - 0.48 * exit);
  }
  return { mesh, pose };
}
