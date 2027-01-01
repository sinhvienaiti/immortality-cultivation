import { bone, bodyMesh } from "./body";
import { height, lidSize } from "./rig";
import { blinkFunction, LakeWind, piece, rows } from "./motion";
import { SeatedBody, type Seat } from "./seat-body";

type GL = WebGL2RenderingContext;
type Uniforms = Record<"paint"|"face"|"lips"|"box"|"pose"|"inhale"|"sternumX"|"drift"|
  "eyes"|"slope",WebGLUniformLocation> & {program:WebGLProgram};

const common = `#version 300 es
precision highp float;
precision highp int;
`;
const atlas=height+2*lidSize;
const samples=rows/2+1;
function vertex(rig:Seat) {
  const stride=rig.width/6+1, lines=rig.height/6+1;
  return common + `
layout(location=0) in vec4 joints;
uniform vec4 pose[16];
uniform float inhale,sternumX;
layout(location=1) in vec4 weights;
uniform vec4 box;
uniform vec2 drift[${samples*rig.fibres.length}];
out vec2 point;
out vec2 ink;
vec2 trail(vec2 v) {
  int j=int(v.x);
  return mix(drift[j],drift[j+1],fract(v.x))*v.y;
}
void main() {
  point=6.*vec2(gl_VertexID%${stride},(gl_VertexID/${stride})%${lines});
  bool hand=gl_VertexID>=${stride*lines};
  ink=point+vec2(0.,hand ? ${atlas+4}. : 0.);
  vec2 travel=trail(weights.xy)+trail(weights.zw);
  vec4 m=vec4(0.);
  for(int i=0;i<4;i++){
    int j=int(joints[i]);
    float w=2.*fract(joints[i]);
    m+=pose[j]*w;
    if(j==${bone.ribs}) travel.x+=w*inhale*clamp((point.x-sternumX)/55.,-1.,1.);
  }
  // Weld the diagonal cut through the working wrist to the forearm.
  if(hand) m=mix(m,pose[${bone.handL}],smoothstep(-45.,6.,point.x-point.y));
  vec2 q=point+travel;
  vec2 moved=q+m.zw+mat2(m.x,m.y,-m.y,m.x)*q;
  vec2 screen=box.xy+moved*box.zw;
  gl_Position=vec4(screen,0.,1.);
}
`;
}

const fragment=common+`
uniform sampler2D paint;
uniform vec4 lips;
uniform vec4 eyes[2];
uniform vec2 slope;
uniform vec3 timing;
in vec2 point;
in vec2 ink;
out vec4 color;
${blinkFunction}
void main() {
  vec2 scale=1./vec2(textureSize(paint,0));
  color=texture(paint,ink*scale);
  if(ink.y>285.)return;
  float lift=lipLift(point,lips);
  if(lift>0.)color.rgb=texture(paint,(ink+vec2(0.,lift))*scale).rgb;
  for(int i=0;i<2;i++){
    vec2 q=point-eyes[i].xy;
    vec2 local=vec2(q.x,q.y-slope[i]*q.x)/eyes[i].zw;
    float r=length(local);
    color.rgb=smileLid(paint,color.rgb,ink,scale,local,eyes[i].w);
    if(r>=1.2)continue;
    vec2 lid=q+vec2(float(i*${lidSize}),${height}.)+${lidSize/2}.;
    color.rgb=exposeLid(catchlight(color.rgb,local),
      texture(paint,lid*scale).rgb, texture(paint,(lid+vec2(0.,${lidSize}.))*scale).rgb,
      1.-smoothstep(.83,1.2,r));
  }
}
`;

// The seated elbows fold back over the knees. Blend through the cloth at
// three-way junctions instead of switching abruptly to a new second bone.
// Integer part = bone index, fractional part = half its normalized weight.
function foldWeights(ids:Float32Array,cols:number,lines:number) {
  const owners=new Uint8Array(cols*lines);
  for(let i=0;i<owners.length;i++)owners[i]=ids[4*i]!;
  const votes=new Float32Array(16);
  const kernel=[1,4,8,12,14,12,8,4,1];
  for(let i=0;i<owners.length;i++){
    const x=i%cols,y=Math.floor(i/cols);
    votes.fill(0);
    for(let v=-4;v<=4;v++){
      const row=cols*Math.min(lines-1,Math.max(0,y+v));
      for(let u=-4;u<=4;u++){
        const id=owners[row+Math.min(cols-1,Math.max(0,x+u))]!;
        votes[id]=votes[id]!+kernel[u+4]!*kernel[v+4]!;
      }
    }
    let total=0;
    for(let j=0;j<4;j++){
      let k=0;
      for(let a=1;a<16;a++)if(votes[a]!>votes[k]!)k=a;
      ids[4*i+j]=k;
      total+=votes[k]!;
      votes[k]=-votes[k]!;
    }
    for(let j=0;j<4;j++){
      const id=ids[4*i+j]!;
      ids[4*i+j]=id-votes[id]!/(2*total);
    }
  }
  if(ids.length>4*owners.length) ids.copyWithin(4*owners.length,0,4*owners.length);
}

// Bake the two strongest fibre influences once. The guides share the same
// vertices as the robe, so there is no separate edge to open under a gust.
function bindFibres(gl:GL,rig:Seat) {
  const w=rig.width/6+1,h=rig.height/6+1;
  const weights=new Float32Array(4*w*h*(rig.body.layers.length+1));
  const chains=rig.fibres.map(([joint,x,y,tx,ty,radius,reach,mass],i)=>{
    const length=Math.hypot(tx-x,ty-y),u=(tx-x)/length,v=(ty-y)/length;
    const part=piece(joint,[x,y,0,0],0,0,[x,y,tx,ty],reach,.06+.29*mass,.22+.24*mass,1.67*i,0);
    part.bounds=[0,0,0,length];
    for(let j=0;j<w*h;j++){
      const a=(j%w)*6-x,b=Math.floor(j/w)*6-y, along=a*u+b*v;
      if(along<=0) continue;
      // A wind guide may cross a lens. Pin all vertices of both sockets.
      if(rig.eyes.some(([ex,ey,w])=>Math.abs(x+a-ex)<w+7 && Math.abs(y+b-ey)<16))continue;
      const distance=Math.hypot(a*v-b*u,Math.max(0,along-length))/radius;
      if(distance>=1) continue;
      const weight=1-distance*distance*(3-2*distance);
      const at=4*j, index=i*samples+Math.min(samples-1.001,(samples-1)*along/length);
      if(weight>weights[at+1]!){
        weights[at+2]=weights[at]!;
        weights[at+3]=weights[at+1]!;
        weights[at]=index;
        weights[at+1]=weight;
      }else if(weight>weights[at+3]!){
        weights[at+2]=index;
        weights[at+3]=weight;
      }
    }
    return {id:bone[joint],part};
  });
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,weights,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1,4,gl.FLOAT,false,0,0);
  const wind=new LakeWind(), drift=new Float32Array(2*samples*chains.length);
  return (t:number,offset:number,body:SeatedBody)=>{
    wind.advance(t,offset);
    let at=0;
    for(const {id,part} of chains){
      const q=wind.bend(part,t,rig.gain,body.rotation(id));
      for(let j=0;j<=rows;j+=2){
        drift[at++]=q[4*j]!;
        drift[at++]=q[4*j+1]!;
      }
    }
    return drift;
  };
}

export async function seated(gl:GL,link:(gl:GL,v:string,f:string)=>Uniforms,ui:string,rig:Seat) {
  const p=link(gl,vertex(rig),fragment);
  const response=await fetch(ui+"cast/"+rig.id+".webp");
  if(!response.ok) throw Error(rig.id);
  const image=await createImageBitmap(await response.blob(),{premultiplyAlpha:"premultiply"});
  try {
    if(image.width!==rig.width || image.height!==atlas+(rig.body.depth?rig.body.depth+4:0)) throw Error("Seat atlas");
    const tex=gl.TEXTURE_2D;
    gl.activeTexture(gl.TEXTURE0+15);
    gl.bindTexture(tex,gl.createTexture());
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  } finally { image.close(); }
  gl.useProgram(p.program);
  gl.uniform1i(p.paint,15);
  gl.uniform4fv(p.eyes,rig.eyes.flatMap(e=>e.slice(0,4)));
  gl.uniform2fv(p.slope,rig.eyes.map(e=>e[4]!));
  gl.uniform4fv(p.lips,rig.lips);
  gl.uniform1f(p.sternumX,rig.body.sternum[0]);
  const mesh=bodyMesh(gl,rig.body,rig.width,rig.height,rig.width/6,rig.height/6,
    ids=>foldWeights(ids,rig.width/6+1,rig.height/6+1));
  gl.bindVertexArray(mesh.vao);
  const wind=bindFibres(gl,rig);
  gl.bindVertexArray(null);
  const offset=Math.random()*113;
  const body=new SeatedBody(rig,offset);
  return (age:number,box:number[])=>{
    if(!box[2])return;
    body.advance(age);
    gl.useProgram(p.program);
    gl.uniform4fv(p.box,box);
    gl.uniform3f(p.face,body.blink,body.sunlight,body.smile);
    gl.uniform1f(p.inhale,body.inhale);
    gl.uniform4fv(p.pose,body.pose);
    gl.uniform2fv(p.drift,wind(age*rig.speed,offset,body));
    gl.bindVertexArray(mesh.vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };
}
