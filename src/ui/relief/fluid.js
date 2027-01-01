// Giải áp suất trên lưới vận tốc.
// Mỗi texel vận tốc dùng đơn vị chiều cao/giây để hai cỡ lưới có cùng tốc độ.
const quad=`#version 300 es
out vec2 p;
void main(){
  p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`
const header=`#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 p;
out vec4 result;
uniform sampler2D velocity,wind,divCurl,pressure;
uniform vec2 pixel,aim;
uniform vec4 mouse;
uniform float dt;
const vec2 metric=vec2(1.7777778,1.);
float bell(vec2 d){return exp2(-dot(d,d));}
`
const shaders={
  stir:`vec2 v=texture(velocity,p).xy;
    vec2 back=p-.5*dt*v/metric;
    v=texture(velocity,p-dt*texture(velocity,back).xy/metric).xy;
    float reach=texture(wind,vec2(p.x,.5)).w;
    vec2 m=(p-mouse.xy)*metric;
    vec2 force=bell(m/.096)*mouse.zw*2.8;
    force+=reach*vec2(.17,.074*sin(10.*(p.y-aim.y)));
    result=vec4(mix(v,force,1.-exp(-dt*3.25)),0.,1.);`,
  divergence:`vec2 l=texture(velocity,p-vec2(pixel.x,0.)).xy,r=texture(velocity,p+vec2(pixel.x,0.)).xy;
    vec2 u=texture(velocity,p-vec2(0.,pixel.y)).xy,b=texture(velocity,p+vec2(0.,pixel.y)).xy;
    result=vec4(.5*vec2(r.x-l.x+b.y-u.y,r.y-l.y-b.x+u.x),0.,1.);`,
  solve:`vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
    float sum=texture(pressure,p-x).r+texture(pressure,p+x).r+texture(pressure,p-y).r+texture(pressure,p+y).r;
    result=vec4(.247*(sum-texture(divCurl,p).r),0.,0.,1.);`,
  project:`vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
    vec2 v=texture(velocity,p).xy;
    v-=.5*vec2(texture(pressure,p+x).x-texture(pressure,p-x).x,texture(pressure,p+y).x-texture(pressure,p-y).x);
    vec2 n=vec2(abs(texture(divCurl,p+x).y)-abs(texture(divCurl,p-x).y),
                abs(texture(divCurl,p+y).y)-abs(texture(divCurl,p-y).y));
    v+=dt*17.*vec2(n.y,-n.x)*inversesqrt(dot(n,n)+.0000001)*texture(divCurl,p).y;
    result=vec4(v/max(1.,length(v)*3.2),0.,1.);`,
}
export function solver(gl,link,small){
  const names={velocity:9,divCurl:11,pressure:12,wind:8}
  const passes={}
  for(const [key,body] of Object.entries(shaders)){
    const pass=passes[key]=link(gl,quad,header+'void main(){'+body+'}')
    gl.useProgram(pass.program)
    for(const [k,i] of Object.entries(names))if(pass[k])gl.uniform1i(pass[k],i)
  }
  const bind=(unit,tex)=>{
    gl.activeTexture(gl.TEXTURE0+unit)
    gl.bindTexture(gl.TEXTURE_2D,tex)
  }
  function target(w,h,format){
    const tex=gl.createTexture(),fb=gl.createFramebuffer()
    bind(13,tex)
    gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h)
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('fluid buffer')
    return {tex,fb,w,h}
  }
  let v,intermediate,dc,pr,tmp,targets=[]
  function resize(low){
    const w=low?128:256,h=low?72:144
    const rg=()=>target(w,h,gl.RG16F),r=(s=1)=>target(w*s,h*s,gl.R16F)
    const old=targets
    targets=[rg(),rg(),rg(),r(),r()]
    if(old.length){
      const source=v
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,source.fb)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,targets[0].fb)
      gl.blitFramebuffer(0,0,source.w,source.h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.LINEAR)
    }
    for(const a of old){gl.deleteTexture(a.tex);gl.deleteFramebuffer(a.fb)}
    ;[v,intermediate,dc,pr,tmp]=targets
    for(const pass of Object.values(passes))if(pass.pixel){
      gl.useProgram(pass.program)
      gl.uniform2f(pass.pixel,1/w,1/h)
    }
    bind(9,v.tex);bind(11,dc.tex);bind(12,pr.tex)
  }
  let settling=0
  resize(small)
  function draw(pass,to,unit){
    gl.bindFramebuffer(gl.FRAMEBUFFER,to.fb)
    gl.viewport(0,0,to.w,to.h)
    gl.useProgram(pass.program)
    gl.drawArrays(gl.TRIANGLES,0,3)
    if(unit)bind(unit,to.tex)
  }
  return {
    shrink:()=>resize(true),
    step(dt,air,mouse){
        if(Math.abs(mouse[2])+Math.abs(mouse[3])>.0001||air.data.some((x,i)=>i%4===3&&x>.001))settling=2.5
        else if(!settling)return
        else if((settling=Math.max(0,settling-dt))===0){
          for(const f of [v,pr]){gl.bindFramebuffer(gl.FRAMEBUFFER,f.fb);gl.clear(gl.COLOR_BUFFER_BIT)}
          return
        }
      for(const pass of [passes.stir,passes.project]){
        gl.useProgram(pass.program)
        gl.uniform1f(pass.dt,dt)
      }
      const a=passes.stir
      gl.useProgram(a.program)
      gl.uniform4fv(a.mouse,mouse)
      air.aim(a)
      draw(a,intermediate,9)
      draw(passes.divergence,dc)
      for(let i=0;i<4;i++){
        draw(passes.solve,tmp,12)
        const prev=pr;pr=tmp;tmp=prev
      }
      draw(passes.project,v,9)
    }
  }
}
