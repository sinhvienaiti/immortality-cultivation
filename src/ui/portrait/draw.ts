import { LakeWind, rows, fibreVertex, blinkFunction } from "./motion";
import { Body, bone, bodyMesh, skin } from "./body";
import { height, layout, lidSize, windLevel, type Rig } from "./rig";

const header = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D paint;
uniform vec4 crop;
uniform bool freeEnd;
`;

const vertex = header + `
${skin}
uniform vec3 seam;
uniform vec4 axis, bounds, edges[${rows+1}], joints[${rows+1}];
uniform vec2 tile, size, fit;
uniform vec2 armOffset;
uniform float centre, facing, insetY;
out vec2 ink;
out vec2 point;
out float weave;
void main() {
  int stride=freeEnd ? 9 : 81;
  int row=(gl_VertexID/stride)%145;
  vec2 uv=vec2(gl_VertexID%stride,row)/vec2(stride-1,freeEnd ? ${rows} : 144);
  vec2 travel=vec2(0.);
  weave=0.;
  point=uv*size;
  // The shelf occupies the unused space beside the two lid exposures.
  bool shelf=!freeEnd && crop.y>0.;
  if(shelf) {
    vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
    point=vec2(corner.x*size.x,976.+corner.y*164.);
    ink=tile+corner*crop.zw;
  }
  if(freeEnd) {
    ${fibreVertex("row")}
    if(seam.z!=0.) {
      float along=clamp((local.y-axis.y)/(axis.w-axis.y),0.,1.);
      float x=mix(seam.x,seam.y,along);
      travel*=smoothstep(0.,1.,(local.x-x)/seam.z);
    }
    point=local;
  }
  if(!shelf) ink=tile+point-crop.xy;
  if(!shelf && !freeEnd) ink.y+=segment.w>0. ? armOffset.x+(segment.w-1.)*armOffset.y : 0.;
  vec2 p=point;
  if(!shelf) p+=deform(point,travel,freeEnd)+vec2(0.,insetY);
  p=vec2(centre,79.)+(p-vec2(.5*size.x,0.))*vec2(facing,1.)*.88;
  gl_Position=vec4((p-vec2(960.,540.))/vec2(960.,-540.)*fit,0.,1.);
}`;

const fragment = header + `
in vec2 ink;
in vec2 point;
in float weave;
uniform vec4 eyes[2];
uniform vec2 slope;
uniform vec4 lips;
uniform bool victory;
out vec4 color;
${blinkFunction}
void main() {
  vec2 d=point-crop.xy;
  if(freeEnd && (any(lessThan(d,vec2(0.)))||any(greaterThan(d,crop.zw))))discard;
  if(!freeEnd && crop.y==0. && point.y>1108.)discard;
  vec2 scale=1./vec2(textureSize(paint,0));
  vec4 c=texture(paint,ink*scale);

  if(!freeEnd && ink.y<215. && c.a>.999) {
    float lift=lipLift(point,lips);
    if(lift>0.) c.rgb=texture(paint,(ink+vec2(0.,lift))*scale).rgb;
    for(int i=0;i<2;i++){
      vec2 q=point-eyes[i].xy;
      vec2 local=vec2(q.x,q.y-slope[i]*q.x)/eyes[i].zw;
      float radius=length(local);
      c.rgb=smileLid(paint,c.rgb,ink,scale,local,eyes[i].w);
      if(radius<1.24) {
        c.rgb=catchlight(c.rgb,local);
        vec2 pos=q+vec2(float(i*${lidSize}),${height}.)+${lidSize/2}.;
        vec3 halfLid=texture(paint,pos*scale).rgb;
        vec3 shut=texture(paint,(pos+vec2(0.,${lidSize}.))*scale).rgb;
        c.rgb=exposeLid(c.rgb,halfLid,shut,1.-smoothstep(.88,1.24,radius));
      }
    }
  }
  if(victory) {
    // Retain the Character palette in shadow. A slight warm reflection
    // on highlights keeps the silk and skin distinct from the parchment.
    float y=dot(c.rgb,vec3(.2126,.7152,.0722));
    vec3 ink=mix(vec3(y),c.rgb,1.12);
    ink=ink*1.065-.032*c.a;
    ink+=vec3(.012,0.,.002)*y;
    c.rgb=clamp(ink*(1.+weave),vec3(0.),vec3(c.a));
  } else {
    c.rgb=c.rgb*vec3(.992,.983,.961)*(1.+weave)+vec3(.032,.027,.024)*(c.a-c.rgb);
  }
  color=c;
}`;

type GL = WebGL2RenderingContext;
type Key = "victory" | "insetY" | "armOffset" | "face" | "lips" | "pose" | "mount" | "inhale" | "sternumX" | "edges" | "guides"
  | "seam" | "paint" | "size" | "centre" | "facing"
  | "eyes" | "slope" | "fit" | "freeEnd" | "bounds" | "crop" | "tile" | "axis" | "joints";
type Program = Record<Key,WebGLUniformLocation> & {program:WebGLProgram};
export async function portrait(gl:GL, link:(gl:GL,v:string,f:string)=>Program, ui:string, rig:Rig) {
  const {parts,height:atlasHeight}=layout(rig);
  const p=link(gl,vertex,fragment);
  const response=await fetch(ui+"cast/"+rig.id+"-pose.webp");
  if(!response.ok) throw Error(rig.id);
  const image=await createImageBitmap(await response.blob(),{premultiplyAlpha:"premultiply"});
  const tex=gl.TEXTURE_2D;
  gl.activeTexture(gl.TEXTURE0+14);
  gl.bindTexture(tex,gl.createTexture());
  try {
    if(image.width!==rig.width || image.height!==atlasHeight+3*(rig.body.depth+8)) throw Error("Portrait atlas");
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  } finally { image.close(); }
  gl.useProgram(p.program);
  gl.uniform1i(p.paint,14);
  gl.uniform2f(p.armOffset,atlasHeight+4,rig.body.depth+8);
  gl.uniform2f(p.size,rig.width,height);
  gl.uniform1f(p.sternumX,rig.body.sternum[0]);
  gl.uniform4fv(p.lips,rig.lips);
  const cropped=gl.drawingBufferWidth!==1920;
  gl.uniform1f(p.centre,cropped ? 960 : rig.centre);
  gl.uniform1f(p.insetY,rig.insetY??0);
  gl.uniform1f(p.facing,rig.mirror?-1:1);
  gl.uniform1i(p.victory,rig.id==="victory"?1:0);
  gl.uniform4fv(p.eyes,rig.eyes.flatMap(e=>e.slice(0,4)));
  gl.uniform2fv(p.slope,rig.eyes.map(e=>e[4]));
  const mesh=bodyMesh(gl,rig.body,rig.width,height,80,144);
  const cloth=gl.createVertexArray();
  gl.bindVertexArray(cloth);
  const indices=new Uint16Array(8*rows*6);
  for(let y=0,n=0;y<rows;y++) for(let x=0;x<8;x++){
    const i=y*9+x;
    indices[n++]=i; indices[n++]=i+1; indices[n++]=i+9;
    indices[n++]=i+1; indices[n++]=i+10; indices[n++]=i+9;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const free=[0,0,0];
  const wind=new LakeWind(), offset=Math.random()*57;
  const body=new Body(rig.body,offset);
  return function draw(age:number, aspect=16/9) {
    const time=age*rig.speed;
    wind.advance(time,offset);
    gl.useProgram(p.program);
    body.advance(age);
    gl.uniform4fv(p.pose,body.pose);
    gl.uniform1f(p.inhale,body.inhale);
    gl.uniform3f(p.face,body.blink,body.sunlight,body.smile);
    gl.uniform2f(p.fit,cropped ? 1920/gl.drawingBufferWidth : Math.min(1,16/9/aspect),Math.min(1,aspect*9/16));
    gl.bindVertexArray(cloth);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    function loose(front:boolean) {
      gl.bindVertexArray(cloth);
      gl.uniform1i(p.freeEnd,1);
      for (const [i,part] of parts.entries()) {
        if(!!rig.panels[i]!.front!==front) continue;
        gl.uniform3fv(p.seam,rig.panels[i]!.seam??free);
        gl.uniform4fv(p.bounds,part.bounds);
        gl.uniform4fv(p.crop,part.crop);
        gl.uniform2fv(p.tile,part.atlas);
        gl.uniform4fv(p.axis,part.spine);
        const id=bone[rig.body.mounts[part.name]!];
        gl.uniform1i(p.mount,id);
        gl.uniform4fv(p.joints,wind.bend(part,time,windLevel*rig.gain,body.rotation(id)));
        gl.uniform1i(p.guides,part.guides??1);
        if(part.guides) gl.uniform4fv(p.edges,wind.edges);
        gl.drawElements(gl.TRIANGLES,8*rows*6,gl.UNSIGNED_SHORT,0);
      }
    }
    gl.uniform1i(p.freeEnd,0);
    gl.uniform2f(p.tile,102,height+2);
    gl.uniform4f(p.crop,0,976,rig.width-104,92);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    loose(false);
    gl.uniform1i(p.freeEnd,0);
    gl.uniform2f(p.tile,0,0);
    gl.uniform4f(p.crop,0,0,rig.width,height);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
    loose(true);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };
}
