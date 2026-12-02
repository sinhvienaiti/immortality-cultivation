/** Taotie art playback: Xiangliu atlas convention, straight alpha for ash, HDR for light.
 * Only samples, blends and grades library art; never constructs an effect silhouette.
 */
import * as THREE from "three";

export function taotieArt(texture: THREE.Texture, tint: THREE.Color, additive = true): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { map: { value: texture }, tint: { value: tint.clone() }, alpha: { value: 0 }, scroll: { value: 0 },
      grid: { value: new THREE.Vector2(1, 1) }, frame: { value: 0 }, frames: { value: 1 },
      rotate: { value: 0 }, keepColour: { value: 0 }, crop: { value: new THREE.Vector4(0, 0, 1, 1) }, rgba: { value: additive ? 0 : 2 }, band: { value: 0 }, vignette: { value: 0 }, cap: { value: additive ? 6 : 1 } },
    vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `uniform sampler2D map;uniform vec3 tint;uniform vec2 grid;
      uniform float alpha,scroll,frame,frames,rgba,band,cap,rotate,keepColour,vignette;uniform vec4 crop;varying vec2 vUv;
      vec4 cell(float f,vec2 uv){vec2 at=vec2(mod(f,grid.x),grid.y-1.-floor(f/grid.x));return texture2D(map,(at+uv)/grid);}
      void main(){if(alpha<.001)discard;
        vec2 artUv=crop.xy+mix(vUv,vec2(vUv.y,1.-vUv.x),rotate)*crop.zw;vec2 uv=vec2(fract(artUv.x+scroll),artUv.y);vec4 p;
        if(grid.x>1.){uv=mix(vec2(.022),vec2(.978),artUv);float f=min(frame,frames-1.);
          p=mix(cell(floor(f),uv),cell(min(floor(f)+1.,frames-1.),uv),fract(f));}
        else p=texture2D(map,uv);
        float l=max(p.r,max(p.g,p.b));vec3 rgb=mix(tint*l,p.rgb*tint,keepColour);
        float edge=mix(1.,smoothstep(0.,.08,vUv.y)*(1.-smoothstep(.92,1.,vUv.y)),band)*mix(1.,1.-smoothstep(.62,.98,length(vUv-.5)*2.),vignette);
        float peak=max(rgb.r,max(rgb.g,rgb.b));rgb*=min(1.,cap/max(.001,peak));
        if(rgba>.5){float a=p.a*alpha*edge*(rgba>1.5?smoothstep(.015,.15,l):1.);if(a<.002)discard;gl_FragColor=vec4(rgb,a);}
        else gl_FragColor=vec4(rgb*alpha*edge,p.a);
      }`,
  });
}

export function taotieAtlas(mat: THREE.ShaderMaterial, cols: number, rows: number, frames: number): void {
  mat.uniforms.grid!.value.set(cols, rows); mat.uniforms.frames!.value = frames;
}
