export function stage(canvas, image) {
  const gl = canvas.getContext("webgl", {alpha:true, antialias:true, premultipliedAlpha:true});
  if (!gl) throw Error("WebGL is unavailable. Enable hardware acceleration and reload.");
  const program=gl.createProgram();
  function shader(type,code) {
    const s=gl.createShader(type);
    gl.shaderSource(s,code); gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  const precision=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision ? "highp" : "mediump";
  shader(gl.VERTEX_SHADER,`
    attribute vec2 point, uv, style;
    uniform vec2 size;
    uniform float wide;
    varying ${precision} vec2 tex, ink;
    void main() {
      gl_Position=vec4(point.x/(800.*wide), (point.y+16.)/340.-1., 0., 1.);
      tex=uv/size;
      ink=style;
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    uniform sampler2D atlas;
    varying ${precision} vec2 tex, ink;
    void main() {
      vec4 c=texture2D(atlas,tex);
      vec3 color=ink.y<0. ? min(c.a*vec3(1.),-ink.y*c.rgb) : mix(c.rgb,vec3(.655*c.a),ink.y);
      gl_FragColor=vec4(color,c.a)*ink.x;
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const size=gl.getUniformLocation(program,"size"), span=gl.getUniformLocation(program,"wide");
  const buffer=gl.createBuffer();
  const attrs=["point","uv","style"].map(name=>gl.getAttribLocation(program,name));
  const textures=(Array.isArray(image)?image:[image]).map(source=>{
    // WebGL ignores UNPACK_PREMULTIPLY for ImageBitmap.
    if(typeof ImageBitmap!=="undefined" && source instanceof ImageBitmap) {
      const copy=document.createElement("canvas");
      copy.width=source.width; copy.height=source.height;
      copy.getContext("2d").drawImage(source,0,0);
      source=copy;
    }
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    return {texture,width:source.width,height:source.height};
  });
  let data=new Float32Array(0);
  function paint(actor,night,still=false,scene) {
    const ratio=Math.min(2,window.devicePixelRatio || 1);
    const w=Math.round(canvas.clientWidth*ratio), h=Math.round(canvas.clientHeight*ratio);
    if (canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
    gl.viewport(0,0,w,h);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    let wide=1, broad=w, left=0;
    if(scene && w && h) {
      // The panorama fills the page. Weapons and body share the original
      // 1600x680 camera, scaled uniformly around the hip line and floor.
      const guard=actor.m.atlas.cells[actor.m.guard];
      const unit=.54*(guard.scale ?? 1);
      const scale=h*.24/((guard.foot[1]-4)*unit);
      const hip=-112+(guard.hip[0]-guard.foot[0])*unit;
      const id=still ? actor.m.guard : actor.m.pose();
      const [x,y]=actor.m.transform(id).point(actor.m.atlas.cells[id].hip);
      // A narrow page sees only the part of the scenery around the runner, in its true shape.
      const anchor=actor.anchor ?? .36;
      broad=Math.max(w,Math.round(h*1.6));
      left=Math.round(anchor*(w-broad));
      scene.hero=[1600*anchor+(x-hip)*scale*1600/broad,840-y*scale*1000/h];
      scene.distance=(actor.m.pace.distance+(actor.slip ?? 0))*scale*1600/broad;
      gl.viewport(left,0,broad,h);
      scene.paint(false);
      // Widen the view to both page edges: GL clips shapes at the viewport.
      const middle=w*(actor.anchor ?? .36)-hip*scale;
      wide=Math.max(1,Math.max(middle,w-middle)/(800*scale));
      gl.viewport(Math.round(middle-800*scale*wide),Math.round(h*.16-16*scale),
        Math.round(1600*scale*wide),Math.round(680*scale));
      actor.view={middle:middle/ratio,scale:scale/ratio,ground:h*.84/ratio};
      actor.show?.span?.(wide,middle/scale,(w-middle)/scale,true);
    } else actor.show?.span?.(1,800,800);
    if(!still) actor.send("back",night);
    gl.useProgram(program);
    gl.uniform1f(span,wide);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    attrs.forEach((attr,i)=>{
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr,2,gl.FLOAT,false,24,i*8);
    });
    for(const {page,vertices} of actor.draw(night,still)) {
      const {texture,width,height}=textures[page];
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.uniform2f(size,width,height);
      if(data.length<vertices.length) data=new Float32Array(vertices.length*2);
      data.set(vertices);
      gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,vertices.length),gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);
    }
    if(!still) actor.send("front",night);
    if(scene) {
      gl.viewport(left,0,broad,h);
      scene.paint(true);
    }
  }
  return {gl,paint};
}
