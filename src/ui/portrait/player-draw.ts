import { LakeWind, rows, blinkFunction } from "./motion";
import { expression, PlayerBody, strand, weights, type Box, type Player } from "./players";

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec4 source;
layout(location=1) in vec3 pair;
uniform vec4 pose[16], frame, axis, joints[${rows+1}];
uniform float loose, anchor;
uniform highp int mode;
uniform vec3 face;
uniform vec4 cloth;
float localWeight(vec2 d,vec2 radius) {
  return 1.-smoothstep(.15,1.,length(d/radius));
}
out vec2 uv, point;
void main(){
  point=source.xy;
  uv=source.zw;
  vec2 p=point;
  vec4 m=mix(pose[int(pair.x)],pose[int(pair.y)],pair.z);
  if(mode==9){
    float l=localWeight(p-vec2(499.,180.),vec2(18.,14.));
    float r=localWeight(p-vec2(534.,176.),vec2(14.,13.));
    // Only lift the corners. Never stretch the painted lip line sideways.
    p.y-=face.z*(l*1.55+r*1.25);
    // Drive only the hanging fabric. Pin the lining at each leg and the floor.
    float left=(1.-smoothstep(276.,423.,p.x))*smoothstep(480.,845.,p.y);
    float right=smoothstep(578.,660.,p.x)*smoothstep(831.,1190.,p.y);
    p+=(cloth.xy*left+cloth.zw*right)*(1.-smoothstep(1120.,1420.,p.y));
  }
  if(loose>0.){
    vec2 d=axis.zw-axis.xy;
    float u=clamp(dot(p-axis.xy,d)/dot(d,d),0.,1.)*float(${rows});
    int i=min(int(u),${rows-1});
    vec2 delta=mix(joints[i].xy,joints[i+1].xy,u-float(i));
    p+=delta*loose;
    if(anchor>0.)m=mix(m,pose[0],anchor*smoothstep(827.,1010.,point.y));
  }
  p+=m.zw+mat2(m.x,m.y,-m.y,m.x)*p;
  gl_Position=vec4(((p-frame.xy)/frame.zw-.5)*vec2(2.,-2.),0.,1.);
}`;

const fragment=`#version 300 es
precision highp float;
uniform sampler2D paint, faces, teeth;
uniform vec2 take;
uniform highp int mode;
in vec2 point,uv;
out vec4 color;
${blinkFunction}
vec3 closeUp(float n,vec2 q){
  vec2 tile=vec2(mod(n,10.),floor(n*.1));
  q=clamp(q,vec2(-39.5,-37.5),vec2(39.5,37.5));
  return texture(faces,(tile*vec2(80.,76.)+q+vec2(40.,38.))/vec2(800.,912.)).rgb;
}
void main(){
  vec2 pixel=1./vec2(textureSize(paint,0));
  vec4 c=texture(paint,uv*pixel);
  // Blue spill at the hair matte, including its separate loose strands.
  // Work in premultiplied colour to leave coverage at the edge unchanged.
  if((mode==1||mode==-1)&&point.y<623.&&point.x<743.
      && (point.x<601.||point.x>671.||point.y<450.||point.y>534.)){
    float spill=max(c.b-c.g,0.);
    c.b-=spill;
    if(spill>0.)c.r=min(c.a,max(c.r,c.g+min(.055*c.a,spill)));
  }
  if(mode==1 && point.y<528. && point.y>454.) {
    vec2 q=point-vec2(638.,491.);
    float row=q.y+.32*q.x;
    float r=length(vec2(q.x,row)/vec2(39.,34.));
    // Keep the filmed smile below the sockets. Frame 12 is a registered
    // closed exposure, sampled only on the common blink clock.
    float edge=smoothstep(4.,12.,row)*(1.-smoothstep(29.,36.,abs(q.y)));
    if(take.y>0. && r<1. && edge>0.) {
      float i=floor(take.x);
      vec3 a=mix(closeUp(i,q),closeUp(i+1.,q),fract(take.x));
      c.rgb=mix(c.rgb,a*c.a,take.y*edge*(1.-smoothstep(.8,1.,r)));
    }
    vec2 delta=q-(q.x<0.?vec2(-18.5,2.):vec2(14.,-11.));
    vec2 local=vec2(delta.x,delta.y+.36*delta.x)/vec2(12.,5.8);
    c.rgb=smileLid(paint,c.rgb,uv,pixel,local,5.8);
    float mask=1.-smoothstep(.82,1.33,length(local));
    if(mask>0.) {
      c.rgb=catchlight(c.rgb,local);
      if(face.x>0.) c.rgb=mix(c.rgb,closeUp(12.,q)*c.a,face.x*mask);
    }
  }
  if(mode==2&&point.y<192.){
    float lift=lipLift(point,vec4(567.,149.,585.,141.));
    if(lift>0.) c.rgb=texture(paint,(uv+vec2(0.,lift))*pixel).rgb;
    for(int i=0;i<2;i++){
      vec2 q=point-(i==0?vec2(541.,124.):vec2(573.5,113.5));
      float w=i==0?11.:7.;
      float slope=.32;
      float x=q.x/w, y=q.y+slope*q.x;
      c.rgb=smileLid(paint,c.rgb,uv,pixel,vec2(x,y/5.2),5.2);
      float mask=1.-smoothstep(.82,1.22,length(vec2(x,y/5.2)));
      if(mask>0.){
        c.rgb=catchlight(c.rgb,vec2(x,y/5.2));
        vec3 skin=texture(paint,(uv+vec2(0.,-y-6.))*pixel).rgb;
        vec3 lash=texture(paint,(uv+vec2(0.,-y-2.))*pixel).rgb;
        float lid=1.-smoothstep(.25,1.6,abs(y-2.3+2.5*x*x));
        c.rgb=mix(c.rgb,mix(skin,lash,lid),face.x*mask);
      }
    }
  }
  if(mode==9){
    // The approved 800 × 480 overlay covers 40 × 24 painting pixels.
    // Sample in the same head mesh as the lips, before projection to screen.
    vec2 st=(point-vec2(500.,168.))/vec2(40.,24.);
    vec2 dx=dFdx(st),dy=dFdy(st);
    if(all(lessThan(abs(st-.5),vec2(.5)))){
      vec4 enamel=textureGrad(teeth,st,dx,dy);
      c.rgb=c.rgb*(1.-enamel.a)+enamel.rgb*c.a;
    }
  }
  if(mode==9 && point.y<169. && point.y>118.){
    // Register both apertures inside the gold rims, in painting pixels.
    // Their slopes, widths and lid heights differ behind the lenses.
    bool far=point.x>514.;
    vec2 centre=far?vec2(534.,130.5):vec2(492.,136.);
    vec2 q=point-centre;
    float w=far?9.:12.5, h=far?4.8:4.6;
    float x=q.x/w, y=q.y+q.x*(far?.33:.17);
    float span=1.-smoothstep(.76,1.06,abs(x));
    if(span>0.){
      float arch=max(0.,1.-x*x);
      // Raise the cheek below the rim, and cover the bottom of the eye
      // with the lower lid. The open pigment never changes coordinates.
      float smile=face.z*1.55*arch;
      float cheek=smile*smoothstep(6.,9.,y)*(1.-smoothstep(12.,18.,y));
      if(cheek>0.)c.rgb=texture(paint,(uv+vec2(0.,cheek))*pixel).rgb;
      float mask=span*(1.-smoothstep(h+.25,h+2.,abs(y)));
      if(mask>0.){
        vec2 socket=uv-q;
        c.rgb=catchlight(c.rgb,(q+(far?vec2(2.5,0.):vec2(.5,.5)))/vec2(5.,4.));
        float bottom=4.3*arch-smile;
        float lower=smoothstep(bottom-.7,bottom+.7,y)*face.z;
        vec3 cheekInk=texture(paint,(socket+vec2(x*4.,6.))*pixel).rgb;
        c.rgb=mix(c.rgb,cheekInk,lower*mask);
        // Preserve the upper lash path across the pupil on both lenses.
        // Only the last part of closure follows the softer lower lid.
        float landing=3.-smile*(2.-smoothstep(.6,1.,face.x));
        float edge=mix(-h,landing,face.x)*arch;
        vec3 skin=cheekInk*(.89+.11*smoothstep(-5.,4.,y));
        // The far lens centre falls on a bright reflection. Pick the
        // dark lash separately in each eye to avoid a pale, open slit.
        vec2 lashInk=far?vec2(-2.5,-2.):vec2(1.5,-2.5);
        vec3 lash=texture(paint,(socket+lashInk)*pixel).rgb;
        float line=1.-smoothstep(.35,1.8,abs(y-edge));
        float cover=smoothstep(0.,.24,face.x)*(1.-smoothstep(edge+.65,edge+1.9,y));
        c.rgb=mix(c.rgb,mix(skin,lash,line),cover*mask);
      }
    }
  }
  color=c;
}`;

type GL=WebGL2RenderingContext;
type Program={program:WebGLProgram}&Record<"paint"|"faces"|"teeth"|"mode"|"frame"|"face"|"take"|"pose"|"joints"|"axis"|"loose"|"anchor"|"cloth",WebGLUniformLocation>;
type Tile=[string,...Box,...Box];
export async function playerDraw(gl:GL,link:(gl:GL,v:string,f:string)=>Program,ui:string,id:Player,wind=new LakeWind(),offset=Math.random()*57){
  const study=id==="real-f7";
  const folder=study?ui+"study/":ui+"cast/"+id;
  async function load(suffix:string) {
    const response=await fetch(folder+suffix);
    if(!response.ok)throw Error(id+suffix);
    return response;
  }
  const p=link(gl,vertex,fragment);
  gl.useProgram(p.program);
  async function texture(unit:number,suffix:string,mipmaps=false) {
    const image=await createImageBitmap(await (await load(suffix)).blob(),{premultiplyAlpha:"premultiply"});
    const target=gl.TEXTURE_2D;
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(target,gl.createTexture());
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    try { gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image); }
    finally { image.close(); }
    if(mipmaps){
      gl.generateMipmap(target);
      gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }
  }
  const {frame,list,bodyRows,spans}:{frame:Box;list:Tile[];bodyRows:number[];spans?:Record<string,number[]>}
    =await (await load(study?"rig.json":".json")).json();
  await texture(0,study?"parts.webp":"-parts.webp");
  if(id==="f5")await texture(1,"-faces.webp");
  // Units 1–3 belong to the study window, crane and leaves.
  if(study)await texture(4,"hoc-gia-lop-rang.png",true);
  gl.uniform1i(p.teeth,study?4:0);
  gl.uniform1i(p.paint,0);
  gl.uniform1i(p.faces,id==="f5"?1:0);
  // The study window starts at (920,20). Project the 1024 × 1536 source
  // without reflecting the hand, the glasses or the direction of the light.
  gl.uniform4fv(p.frame,study?[-287/.676,-18/.676,906/.676,1040/.676]:frame);
  const vertices:number[]=[],indices:number[]=[];
  const pieces=list.map(([name,l,t,w,h,u,v,sw,sh],n)=>{
    const fibre=strand(id,name,[l,t,w,h],n);
    const mount=fibre?.mount;
    const offset=indices.length,start=vertices.length/7;
    const fingers=name==="pluck";
    const flexible=fibre || name==="reach";
    const span=spans?.[name];
    const step=span?.[0]??(name==="body"?10:fingers?4:flexible?8:Infinity);
    const cols=Math.max(1,Math.ceil(w/step)),lines=Math.max(1,Math.ceil(h/step));
    let headEnd=0;
    for(let j=0;j<=lines;j++)for(let i=0;i<=cols;i++){
      const x=l+w*i/cols,y=t+h*j/lines;
      const pair=mount!==undefined?[mount,mount,0]:weights(id,name,x,y);
      vertices.push(x,y,u+sw*i/cols,v+sh*j/lines,...pair);
      if(i===cols||j===lines)continue;
      // The atlas records the first and exclusive last occupied 10px
      // cell on each body row, padded for bilinear filtering.
      if(span && (i<span[j*2+1]! || i>=span[j*2+2]!))continue;
      if(!study && name==="body" && (i<bodyRows[j*2]! || i>=bodyRows[j*2+1]!))continue;
      const a=start+j*(cols+1)+i,b=a+cols+1;
      indices.push(a,a+1,b,b,a+1,b+1);
      // Only the top of the body needs the filmed takes and matte cleanup.
      if(id==="f5" && name==="body" && y<623)headEnd=indices.length-offset;
    }
    if(fibre)fibre.tail.bounds=[0,0,w,Math.hypot(fibre.tail.spine[2]-fibre.tail.spine[0],fibre.tail.spine[3]-fibre.tail.spine[1])];
    return {name,fibre,offset,count:indices.length-offset,headEnd};
  });
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  for(let i=0;i<2;i++){
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,4-i,gl.FLOAT,false,28,i*16);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const fabric=study?["shawl","train"].map((name,i)=>strand(id,name,[0,0,1,1],i+6)!):[];
  for(const {tail} of fabric){
    tail.bounds[1]=0;
    tail.bounds[3]=Math.hypot(tail.spine[2]-tail.spine[0],tail.spine[3]-tail.spine[1]);
  }
  const cloth=new Float32Array(4);
  const body=new PlayerBody(id,offset);
  const faceMode={"real-f7":9,f5:1,f8:2}[id];
  return function draw(age:number){
    const time=age*.84;
    body.advance(age);
    wind.advance(time,offset);
    gl.uniform4fv(p.pose,body.pose);
    gl.uniform3f(p.face,body.blink,body.sunlight,body.smile);
    if(study){
      for(let i=0;i<fabric.length;i++){
        const {tail,mount}=fabric[i]!;
        const delta=wind.bend(tail,time,1,body.rotation(mount));
        cloth[i*2]=delta[rows*4]!;
        cloth[i*2+1]=delta[rows*4+1]!;
      }
      gl.uniform4fv(p.cloth,cloth);
    }
    if(id==="f5")gl.uniform2f(p.take,...expression(age,offset));
    for(const {name,fibre,offset:at,count,headEnd} of pieces){
      gl.uniform1i(p.mode,name==="body"?faceMode:id==="f5"&&fibre?-1:0);
      gl.uniform1f(p.loose,fibre?1:0);
      gl.uniform1f(p.anchor,name==="veil"?1:0);
      if(fibre){
        gl.uniform4fv(p.axis,fibre.tail.spine);
        gl.uniform4fv(p.joints,wind.bend(fibre.tail,time,1,body.rotation(fibre.mount)));
      }
      if(headEnd){
        gl.drawElements(gl.TRIANGLES,headEnd,gl.UNSIGNED_SHORT,at*2);
        gl.uniform1i(p.mode,0);
      }
      gl.drawElements(gl.TRIANGLES,count-headEnd,gl.UNSIGNED_SHORT,(at+headEnd)*2);
    }
  };
}
