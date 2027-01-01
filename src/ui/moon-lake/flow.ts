// In painting pixels, y down. Both the woven strip and its gilded grains
// sample this centreline, so even the tight bends stay registered.
export const common = `
uniform sampler2D art;
uniform float t, age, hit, leaving, focus;
uniform vec2 eye;
uniform float lag;
// Single camera, with the plinth as the unit of travel (depth .62).
// The lens approaches the wood slightly as it pans across the lake.
vec2 view(vec2 p, float depth) {
  vec2 anchor = vec2(650.,615.);
  return p + depth * eye + (focus * depth / .62) * ((p-anchor)*.038 - vec2(174.,0.));
}
float breeze(float x, float delay) {
  float wave = 2.53*(age-delay)-.0046*x;
  return .76*sin(wave)+.36*sin(1.62*wave+.4*sin(t*.84))
         +.29*sin(3.14*t-.011*x-2.1*delay)+.36;
}
vec4 project(vec2 p, float depth) {
  return vec4((view(p,depth) - vec2(960,540)) / vec2(960,-540),0,1);
}
float lightUp() { return smoothstep(0.,.4,age); }
`;

const current = `
float bend(float x, float k) {
  return x * (.0038 + k*.00031) + k*2.31 + .164*sin(t*.56+k*1.71-x*.0018);
}
vec2 course(float s, float k) {
  float x = s*2180.-130.;
  float angle = bend(x,k);
  float y = 310. + k*147. + (126.-k*19.) * sin(angle)
    + (55.-k*8.)*sin(angle*1.84 + k*.72 + .21*sin(t*.82+k+x*.0022));
  if (k==4.) y = 419.+41.*sin(x*.007+t*.72)+17.*sin(x*.013-t*1.12);
  return vec2(x,y);
}
float reveal(vec2 p) {
  float start = .36+.28*clamp((560.-p.y)/430.,0.,1.);
  return smoothstep(start,start+.26,age);
}
`;

export const silkVertex = common + current + `
uniform float band, reflection;
out vec2 uv;
out vec3 tint;
void main() {
  float s = float(gl_VertexID/2)/240., side = float(gl_VertexID&1);
  float k = band;
  vec2 p = course(s,k);
  vec2 d = course(s+.001,k) - course(s-.001,k);
  float fold = .5+.5*sin(s*15.+k*1.91+.35*sin(t*.85+s*4.));
  float width = (k==0.?157.:k==1.?94.:k==2.?73.:k==3.?45.:39.)*(.26+.74*fold);
  p += normalize(vec2(-d.y,d.x)) * width*(side-.5);
  // Unequal speeds in the two veils keep the folds from marching in step.
  float drift = .021*sin(s*17.+k+.58*t) + .014*sin(s*9.-.82*t);
  uv = vec2(s*(1.45+.19*k)+k*.32-t*(.053+.0068*k)+drift,side);
  vec3 color = k==1. || k==3. ? vec3(1.,.82,.49) : vec3(.5,.83,1.);
  // Phase modulation varies the crest interval without discontinuities at wrap.
  float clock = t/5.42+.083*sin(t*.47)+k*.273;
  float crest = 1.-smoothstep(.012,.16,abs(fract(clock)*1.48-.24-s));
  float tail = k==4. ? smoothstep(.10,.24,s)*(1.-smoothstep(.48,.64,s))
                     : smoothstep(0.,.095,min(s,1.-s));
  tint = color * reveal(p) * (1.-leaving) * (.56+.31*fold+.59*crest)*tail;
  if (reflection>0.) {
    p.y = 569.+(560.-p.y)*.59;
    tint *= .55*smoothstep(565.,603.,p.y);
  }
  gl_Position = project(p,.39+.052*k);
}`;

export const silkFragment = common + `
in vec2 uv;
in vec3 tint;
uniform float reflection;
out vec4 pixel;
void main() {
  vec2 q = uv;
  float gain = 1.;
  if (reflection>0.) {
    vec2 p = gl_FragCoord.xy;
    float ripple = sin(p.y*.6+p.x*.025+t*1.46) + .67*sin(p.y*.29-t*1.63+p.x*.012);
    q.y += ripple*.185;
    gain *= .54+.45*sin(p.y*1.32+ripple+t*.82);
  }
  float edge = smoothstep(0.,.15,min(q.y,1.-q.y));
  vec3 fiber = texture(art,q).rgb;
  vec3 veil = texture(art,vec2(q.x*.77-t*.022,.96-q.y*.91)).rgb;
  float core = 1.-smoothstep(.02,.32,abs(q.y-.5));
  vec3 silk = (fiber*(1.+.32*core)+.35*veil)*tint*edge*gain;
  pixel = vec4(silk/(1.+.46*silk),0.);
}`;

export const grainVertex = common + current + `
uniform float family;
uniform highp uint seed;
out vec3 light;
float random(inout uint n) {
  n = 1664525u*n+1013904223u;
  uint m = ((n >> ((n >> 28u)+4u)) ^ n) * 277803737u;
  return float((m>>22u)^m) / 4294967296.;
}
void main() {
  uint n = uint(gl_VertexID) + seed + uint(family)*7919u;
  float a=random(n), b=random(n), c=random(n), d=random(n), e=random(n);
  float phase = a*6.283;
  float twinkle = .5+.26*sin(t*(1.1+1.72*b)+phase)+.24*sin(phase*3.+t*(2.35+c*1.83));
  vec2 p;
  float size, gain, depth;
  if (family<1.5) {
    float k = floor(d*5.);
    float s = fract(a+t*(.028+.039*b));
    // Compress the spacing around each crest, with the wrap outside the frame.
    s += .0235*sin(2.*bend(s*2180.-130.,k));
    p = course(s,k);
    float cluster = abs(sin(bend(p.x,k)));
    float scatter = (c-.5)*(18.+116.*e*e);
    float eddy = phase+t*(1.7+b);
    p += vec2(cos(eddy)*18.,sin(eddy)*13.)*cluster*cluster*e;
    p.y += scatter + 6.*sin(t*(.5+b)+phase) - leaving*e*43.;
    gain = reveal(p)*(.25+.75*twinkle)*(.47+.81*cluster*cluster)*(1.+.8*leaving);
    size = family==0. ? (e<.56?4.6:e<.87?7.3:11.8) : 8.+15.*e;
    gain *= smoothstep(.01,.1,min(s,1.-s))*(.76+.46*twinkle);
    if (k==4.) gain *= smoothstep(.1,.2,s)*(1.-smoothstep(.49,.65,s));
    if (family==1.) gain *= 1.48*pow(twinkle,3.);
    depth = .39+.052*k;
  } else if (family==2.) {
    p = vec2(a*1920.,b*494.);
    size = 9.+44.*pow(d,4.);
    gain = (.085+1.22*pow(twinkle,5.))*lightUp();
    depth = .14;
  } else if (family==4.) {
    // Small groups cross the cloth at different heights, ahead of the silhouette.
    float group = float(gl_VertexID/13);
    float u = fract(.23*group+age*(.143+.012*sin(group))+.04);
    p = vec2(185.+u*990.+(b-.5)*139.,441.+63.*group+48.*sin(u*8.+group)+(c-.5)*62.);
    size = e<.57 ? 5. : e<.87 ? 8. : 13.;
    gain = smoothstep(.01,.22,min(u,1.-u))*(.33+twinkle)*lightUp();
    depth = .72;
  } else if (family==5.) {
    float u = fract(age*.136+floor(float(gl_VertexID)/3.)*.5+.05-.061*c);
    p = vec2(90.+u*1430.,934.-(128.+165.*a)*sin(u*3.14)+39.*sin(u*12.+phase));
    size = 14.+13.*b;
    gain = smoothstep(0.,.14,u)*(1.-smoothstep(.54,.77,u))*lightUp();
    depth = .85;
  } else {
    float y = fract(c+t*(.009+.011*e));
    p = vec2(646.+(a-.5)*860.+48.*sin(t*(.23+.16*d)+phase),975.-825.*y);
    size = 22.+102.*pow(b,4.);
    gain = (.32+.68*twinkle)*(.55+.24*d+hit*.68)*smoothstep(0.,.17,min(y,1.-y))*lightUp();
    vec2 centre = vec2(652.,235.);
    gain *= smoothstep(75.,162.,length((p-centre)*vec2(1.,.73)));
    gain *= .42+.58*smoothstep(68.,175.,abs(p.x-centre.x));
    depth = .75+.25*b;
  }
  vec3 shade = family==2. ? vec3(.8,.93,1.) : mix(vec3(1.,.77,.38),vec3(1.,.95,.79),e);
  vec2 screen = view(p,depth);
  if (family>=3.) {
    vec2 face = view(vec2(662.,226.),.62);
    gain *= smoothstep(106.,176.,length((screen-face)*vec2(1.,.85)));
    gain *= 1.-focus*smoothstep(455.,611.,screen.x);
  }
  if (family==5.) shade = vec3(.83,.94,1.);
  float clear = smoothstep(144.,277.,screen.x)*(1.-smoothstep(965.,1156.,screen.x));
  light = shade * gain * (family>=3. ? clear : .14+.86*clear);
  gl_PointSize = size;
  gl_Position = project(p,depth);
}`;

export const grainFragment = common + `
uniform float family;
in vec3 light;
out vec4 pixel;
void main() {
  vec2 q = gl_PointCoord;
  if (family==5.) {
    float a = 3.2*t+gl_FragCoord.x*.007;
    q = mat2(cos(a),-sin(a),sin(a),cos(a))*(q-.5)*vec2(1.5,1.6+.84*sin(a))+.5;
    if (any(greaterThan(abs(q-.5),vec2(.5)))) discard;
  }
  vec4 sampleColor = texture(art,q);
  pixel = vec4(light*sampleColor.rgb*sampleColor.a,0.);
}`;
