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
    varying ${precision} vec2 tex, ink;
    void main() {
      gl_Position=vec4(point.x/480., (point.y+16.)/340.-1., 0., 1.);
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
  // Older builds ship a tightly packed, non-power-of-two sheet. Keep the
  // original UVs and supersample those builds to avoid mip bleed. Upload
  // ImageBitmaps via canvas because WebGL ignores UNPACK_PREMULTIPLY on them.
  const pot=n=>n>0 && !(n&(n-1));
  const mip=pot(image.width) && pot(image.height);
  if(typeof ImageBitmap!=="undefined" && image instanceof ImageBitmap) {
    const copy=document.createElement("canvas");
    copy.width=image.width; copy.height=image.height;
    copy.getContext("2d").drawImage(image,0,0);
    image=copy;
  }
  gl.uniform2f(gl.getUniformLocation(program,"size"),image.width,image.height);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  if(mip) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  ["point","uv","style"].forEach((name,i)=>{
    const attr=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(attr); gl.vertexAttribPointer(attr,2,gl.FLOAT,false,24,i*8);
  });
  let data=new Float32Array(0);
  return vertices=>{
    const ratio=mip ? Math.min(2,window.devicePixelRatio || 1) : 2;
    const w=Math.round(canvas.clientWidth*ratio), h=Math.round(canvas.clientHeight*ratio);
    if (canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
    gl.viewport(0,0,w,h); gl.clear(gl.COLOR_BUFFER_BIT);
    if (data.length<vertices.length) data=new Float32Array(vertices.length*2);
    data.set(vertices);
    gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,vertices.length),gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);
  };
}
