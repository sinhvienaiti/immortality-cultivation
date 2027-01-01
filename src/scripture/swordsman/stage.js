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
  shader(gl.VERTEX_SHADER,`
    attribute vec2 point, uv, style;
    uniform vec2 size;
    varying mediump vec2 tex, ink;
    void main() {
      gl_Position=vec4(point.x/480., (point.y+16.)/340.-1., 0., 1.);
      tex=uv/size;
      ink=style;
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    uniform sampler2D atlas;
    varying mediump vec2 tex, ink;
    void main() {
      vec4 c=texture2D(atlas,tex);
      gl_FragColor=vec4(mix(c.rgb,vec3(.655*c.a),ink.y),c.a)*ink.x;
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.uniform2f(gl.getUniformLocation(program,"size"),image.width,image.height);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  ["point","uv","style"].forEach((name,i)=>{
    const attr=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(attr); gl.vertexAttribPointer(attr,2,gl.FLOAT,false,24,i*8);
  });
  let data=new Float32Array(0);
  return vertices=>{
    const ratio=Math.min(2,window.devicePixelRatio || 1);
    const w=Math.round(canvas.clientWidth*ratio), h=Math.round(canvas.clientHeight*ratio);
    if (canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
    gl.viewport(0,0,w,h); gl.clear(gl.COLOR_BUFFER_BIT);
    if (data.length<vertices.length) data=new Float32Array(vertices.length*2);
    data.set(vertices);
    gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,vertices.length),gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);
  };
}
