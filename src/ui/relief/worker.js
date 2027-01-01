import {moonCourt} from "./moon-court.js"
import {lotus} from "./lotus.js"
import {study} from "./study.js"
import {lakeside} from "./lakeside.js"
import {reeds} from "./reeds.js"
import {seated} from "../portrait/seated"
import {portrait} from "../portrait/draw"
import {playerDraw} from "../portrait/player-draw"
import {quad,dragon,makeDragon} from "./dragon.js"
import {weather,fabric} from "./wind.js"
import {solver} from "./fluid.js"
const dustVertex=`#version 300 es
precision highp float;
layout(location=0) in vec4 moteData;
uniform float margin;
uniform vec2 drift;
out float strength;
void main(){
  vec2 p=moteData.xy-drift;
  float k=moteData.z;
  strength=(.32+.68*k)*moteData.w*smoothstep(margin,margin+.05,p.x)*smoothstep(.14,.22,p.y)*(1.-smoothstep(.81,.88,p.y));
  gl_PointSize=5.+16.*k*k;
  gl_Position=vec4(2.*p.x-1.,1.-2.*p.y,0,1);
}`

const dustFragment = `#version 300 es
precision mediump float;
in float strength;
uniform sampler2D mote;
out vec4 color;
void main(){
  vec4 m=texture(mote,gl_PointCoord);
  color=vec4(m.rgb,m.a*strength);
}`

function link(gl,vs,fs){
  const program=gl.createProgram()
  for(const [stage,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const shader=gl.createShader(stage)
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  const uniforms={}
  for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
    const {name}=gl.getActiveUniform(program,i)
    uniforms[name.replace("[0]","")]=gl.getUniformLocation(program,name)
  }
  return {program,...uniforms}
}

// One worker per visible sheet. Termination cancels pending fetches, frames and GL.
self.onmessage = ({data}) => {
  const {canvas,id,ui,small,rig,seat}=data
  const illustrated=rig||seat||data.compact
  let box=data.box
  let aspect=data.aspect||16/9
  const mouse=new Float32Array([.5,.5,0,0])
  let elapsed=0, previous=0, paused=false, raf
  function fail(err){ postMessage({error:String(err)}) }
  canvas.addEventListener('webglcontextlost',()=>fail('context'))
  async function setup(){
    const gl=canvas.getContext('webgl2',{antialias:false,alpha:!id&&!data.lotus,depth:false,stencil:false,failIfMajorPerformanceCaveat:true})
    if(!gl)throw Error('WebGL2')
    if(data.court){
      const stage=await moonCourt(gl,ui)
      return animate(t=>stage.draw(t,data.court.reduced))
    }
    if(data.lotus){
      const stage=await lotus(gl,link,ui,cue=>postMessage({cue}))
      return animate(t=>stage.draw(t,data.lotus.reduced))
    }
    if(data.lakeside || data.reeds){
      const draw=await (data.lakeside ? lakeside : reeds)(gl,link,ui)
      elapsed=Math.max(0,(performance.timeOrigin+performance.now()-data.start)/1000)
      if(!data.lakeside)return animate(draw)
      let start=null
      return animate(t=>{
        const music=start===null?null:Math.max(0,(performance.timeOrigin+performance.now()-start)/1000)
        draw(t,music)
      },m=>{ if("musicStart" in m)start=m.musicStart })
    }
    if(data.study){
      const draw=await study(gl,link,ui)
      return animate(draw,m=>{
        if(!m.size)return
        ;[canvas.width,canvas.height]=m.size
        gl.viewport(0,0,canvas.width,canvas.height)
      })
    }
    if(data.player){
      const draw=await playerDraw(gl,link,ui,data.player)
      function playerFrame(t){
        gl.clear(gl.COLOR_BUFFER_BIT)
        draw(t)
      }
      return animate(playerFrame)
    }
    if(!id){
      const drawPortrait=await portrait(gl,link,ui,rig)
      function portraitFrame(t){
        gl.clear(gl.COLOR_BUFFER_BIT)
        drawPortrait(t)
      }
      return animate(portraitFrame)
    }
    if(!gl.getExtension('EXT_color_buffer_float'))throw Error('float')
    const fetchData=async (url,method)=>{
      const r=await fetch(url)
      if(!r.ok)throw Error(url+' '+r.status)
      return r[method]()
    }
    const folder=ui+'relief/nen-'+id+'/'
    const define='#define SCENE '+id+'\n'
    const defineScene=shader=>shader.replace('precision highp',define+'precision highp')
    // Paper lighting stays fixed while the portrait, fog and glints move.
    const paper=!!illustrated && id===6
    const cached=paper || (!!(seat||data.compact) && id===4)
    const inkPass=flag=>link(gl,quad,defineScene(dragon).replace('#define SCENE', '#define '+flag+'\n#define SCENE'))
    const pass=cached?inkPass('PORTRAIT_INK'):link(gl,quad,defineScene(dragon))
    const light=cached?inkPass('BAKE_INK'):pass
    // Compact backdrops have their own small surface. Bake lighting at
    // the resolution consumed by the final pass, including the ridge map.
    const inkWidth=data.compact?gl.drawingBufferWidth:1344
    const inkHeight=data.compact?gl.drawingBufferHeight:756
    const sources=[]
    const dust=id===4?null:link(gl,dustVertex,dustFragment)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
    const files={depthMap:folder+'z16.bin',baseMap:ui+'backdrops/nen-'+id+'-1920.webp',
      normalMap:folder+'phap_ao.webp'}
    if(id!==4)files.mote=ui+'review/mote.png'
    await Promise.all(Object.entries(files).map(async ([key,url],index)=>{
      const depth=key==='depthMap'
      const data=await fetchData(url,depth?'arrayBuffer':'blob')
      // Ink stays at display resolution. Normals only provide the broad light.
      const size=key==='mote'?[48,48]:key==='normalMap'?(data.compact?[448,252]:illustrated?[768,432]:[1280,720]):illustrated&&key==='baseMap'?[inkWidth,inkHeight]:null
      const bitmap=depth?null:await createImageBitmap(data,{colorSpaceConversion:'none',premultiplyAlpha:'none',
        ...(size?{resizeWidth:size[0],resizeHeight:size[1],resizeQuality:'high'}:{})})
      const program=key==='mote'?dust:light
      gl.useProgram(program.program)
      gl.uniform1i(program[key],index)
      gl.activeTexture(gl.TEXTURE0+index)
      const tex=gl.TEXTURE_2D
      const texture=gl.createTexture()
      if(cached && program===light)sources.push(texture)
      gl.bindTexture(tex,texture)
      gl.texParameteri(tex,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
      gl.texParameteri(tex,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
      const mip=key==='baseMap'
      gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR)
      if(depth){
        const width=641,height=361
        const raw=new Uint16Array(data),values=new Uint8Array(raw.length)
        for(let i=0;i<raw.length;i++)values[i]=raw[i]>>>8
        gl.texImage2D(tex,0,gl.R8,width,height,0,gl.RED,gl.UNSIGNED_BYTE,values)
      }else{
        // The detail shader samples level 3.2. Allocate through level 4 only.
        gl.texStorage2D(tex,mip?5:1,gl.RGBA8,bitmap.width,bitmap.height)
        gl.texSubImage2D(tex,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,bitmap)
        if(mip)gl.generateMipmap(tex)
        bitmap.close()
      }
      if(gl.getError()!==gl.NO_ERROR)throw Error('texture '+key)
    }))
    gl.useProgram(pass.program)
    if(cached){
      const tex=gl.TEXTURE_2D, fb=gl.createFramebuffer()
      gl.activeTexture(gl.TEXTURE0+4)
      const ink=gl.createTexture()
      gl.bindTexture(tex,ink)
      gl.texStorage2D(tex,1,gl.RGBA8,inkWidth,inkHeight)
      gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
      for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(tex,axis,gl.CLAMP_TO_EDGE)
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,tex,ink,0)
      gl.viewport(0,0,inkWidth,inkHeight)
      gl.useProgram(light.program)
      gl.drawArrays(gl.TRIANGLES,0,3)
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      gl.deleteFramebuffer(fb)
      gl.deleteProgram(light.program)
      for(const source of sources)gl.deleteTexture(source)
      gl.useProgram(pass.program)
      gl.uniform1i(pass.baseMap,4)
    }
    const edge=id===1?.625:.55
    if(pass.edgeX)gl.uniform1f(pass.edgeX,edge)
    if(dust){
      gl.useProgram(dust.program)
      gl.uniform1f(dust.margin,id===1?.59:.54)
    }
    const dustVAO=gl.createVertexArray()
    gl.bindVertexArray(dustVAO)
    const particleBuffer=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0)
    gl.bindVertexArray(null)
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(pass.program)
    const air=weather(gl,-5,data.compact && id===4)
    const fluid=solver(gl,link,small||!!illustrated)
    const carving=makeDragon(gl,link,pass,id,illustrated?384:768,cached)
    const cloth=id===4?fabric(gl,pass):null
    const actor=rig?await portrait(gl,link,ui,rig):null
    const sitter=seat?await seated(gl,link,ui,seat):null
    function advance(t,dt){
      air.update(t,dt)
      cloth?.(dt,air.data)
      fluid.step(dt,air,mouse)
      mouse[2]*=Math.exp(-dt*9);mouse[3]*=Math.exp(-dt*9)
    }
    // Before the first gust there is no injected velocity. Only silk has inertia.
    if(cloth)for(let k=1;k<=100;k++){
      air.update(k*.05-5,.05)
      cloth(.05,air.data,!data.compact || k===100)
    }
    air.update(0,0)
    function render(t){
      const dt=Math.max(0,t-elapsed)
      const steps=Math.ceil(dt/.022)
      for(let i=1;i<=steps;i++)advance(elapsed+dt*i/steps,dt/steps)
      const points=carving.draw(t,air)
      if(!points){sitter?.(t,box);return}
      gl.useProgram(dust.program)
      gl.uniform2f(dust.drift,0,0)
      gl.bindVertexArray(dustVAO)
      gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer)
      gl.bufferData(gl.ARRAY_BUFFER,points,gl.STREAM_DRAW)
      gl.enable(gl.BLEND)
      gl.drawArrays(gl.POINTS,0,points.length/4)
      gl.disable(gl.BLEND)
      gl.bindVertexArray(null)
      actor?.(t,aspect)
      sitter?.(t,box)
    }
    animate(render,m=>{
      if(m.focus)air.choose(elapsed,m.x,m.y)
      else{
        mouse[0]=m.x; mouse[1]=m.y
        mouse[2]=Math.max(-.36,Math.min(.36,mouse[2]+m.dx*.003))
        mouse[3]=Math.max(-.36,Math.min(.36,mouse[3]+m.dy*.003))
      }
    })
    function animate(draw,interact){
      function tick(stamp){
        if(paused)return
        const dt=previous?Math.min(.05,(stamp-previous)/1000):0
        previous=stamp
        // setup already submitted frame zero. Resuming only resets the clock.
        if(dt>0){
          draw(elapsed+dt)
          // Submit each independent canvas before its worker yields.
          if(data.compact||data.player)gl.flush()
          elapsed+=dt
        }
        raf=requestAnimationFrame(tick)
      }
      self.onmessage=({data:m})=>{
        if(m.box)box=m.box
        else if(m.aspect)aspect=m.aspect
        else if('hidden' in m){
          if(paused===m.hidden)return
          paused=m.hidden
          cancelAnimationFrame(raf)
          previous=0
          if(!paused)raf=requestAnimationFrame(tick)
        }else interact?.(m)
      }
      draw(elapsed)
      if(gl.getError()!==gl.NO_ERROR)throw Error('draw')
      raf=requestAnimationFrame(tick)
      postMessage({ready:true})
    }
  }
  setup().catch(fail)
}
