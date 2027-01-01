// Source: games/.wt-ic-lab-bell/src/lab/heaven-bell-forms.ts sha256 234a60c00176 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise; in the game: only the two shader pieces round 14 uses).
/** Of the lab's heaven-bell-forms.ts only the two shader pieces round 14 uses, letter for letter. */
/** Gold as a jeweller lights it: a dark room, a wide soft window above, two narrow lamps, one of them walking. `L` is only how much light comes back; the colour
 * follows from it, umber to amber to gold to white gold, so that it is never tan and never one flat yellow. */
export const GOLD = /* glsl */ `
  vec3 gild(float L) { L = max(L, 0.); vec3 c = mix(vec3(.050, .012, .0020), vec3(.46, .118, .0085), smoothstep(0., .20, L)); c = mix(c, vec3(1.18, .50, .055), smoothstep(.15, .46, L)); c = mix(c, vec3(1.62, 1.02, .27), smoothstep(.42, .86, L)); return mix(c, vec3(1.95, 1.72, 1.08), smoothstep(.84, 1.7, L)); }
  /* light is solid, shade is clear amber: the hollows let the eye through */
  float solid(float L) { return mix(.40, .97, smoothstep(.06, .50, L)); }
  float room(vec3 r) {
    float a = atan(r.z, r.x), walk = uTime * .95; float v = .035 + .16 * smoothstep(-.1, 1., r.y);
    v += 1.05 * smoothstep(.62, .97, dot(r, normalize(vec3(-.62, .60, .10)))); /* window, upper left */
    v += .50 * smoothstep(.70, .98, dot(r, normalize(vec3(.80, .42, -.20)))); /* its answer, right */
    v += 1.7 * pow(max(0., dot(r, normalize(vec3(.75 * cos(walk), .70, .75 * sin(walk))))), 34.); /* the lamp that walks */
    v += .42 * exp(-pow((r.y - .06 - .05 * sin(a * 3. + uTime * .3)) / .085, 2.)); /* horizon */
    return v; }
  /* a broad gleam that walks round the bell once in three seconds and leans as it goes, a narrower one that follows it: gold is alive when its light moves */
  float gleam(vec3 p, float s) { float a = atan(p.z + @LEAN * p.y, p.x) + s * .16, t = uTime * 2.1, one = pow(.5 + .5 * cos(a - t), 24.), two = pow(.5 + .5 * cos(a - t + .95), 90.), front = pow(.5 + .5 * sin(a - s * .16), 14.); return .80 + (1.25 * one + .70 * two) * (1. - .86 * front) * (.62 + .38 * smoothstep(.35, .55, s)); }
  /* n the carved normal, v to the eye, occ 0 deep hollow … 1 open, inside: the glow he gives off within the bell */
  float shine(vec3 n, vec3 v, float occ, vec3 p) { vec3 r = reflect(-v, n); float f = pow(1. - clamp(dot(n, v), 0., 1.), 4.), key = max(0., dot(n, normalize(vec3(-.48, .80, .36)))); float L = (room(r) * (.62 + .8 * f) + .26 * key * key) * occ; return L * (.37 + 1.16 * L); }`;

/** Everything a wall needs before it is given a material: the carving at this place, the frame of directions, the distance to the cut. */
export const READ = /* glsl */ `
  uniform sampler2D uRelA, uRelB, uRelC; uniform float uGain, uShow; varying vec3 vP, vN, vT, vV, vK;
  const float LONG = @LONG; const float PI2 = 6.2831853;
  float cutAt(vec2 q, float lod) { return (textureLod(uRelC, vec2(q.x, q.y / LONG), lod).r - .5) * .4; }
  /* the carving as seen from here: fine slopes are averaged, not left to sparkle */
  vec3 slopes(vec2 uv) { return texture2D(uRelA, uv, .55).rgb; }
  float ink_(float d, float w) { float px = max(length(vec2(dFdx(d), dFdy(d))), 1e-4), ww = max(w, px * 1.1); return exp(-d * d / (ww * ww)) * w / ww; }
  float outline(float face) { return clamp(face / max(fwidth(face), 1e-4), 0., 1.); }
  uniform vec2 uCap; /* how far the crown reaches out, how dark it leaves the dome under it */
  float feet(vec3 p) { return mix(1., uCap.y, smoothstep(uCap.x + .30, uCap.x - .25, vK.z) * smoothstep(6.4, 6.7, p.y)); }
  float fromFront(float x) { return abs(mod(x * 360. - 90. + 540., 360.) - 180.); }
  /* metres from the middle of the open panel */
  vec2 onPanel(float x, float s) { return vec2((mod(x * 360. - 90. + 540., 360.) - 180.) / 360. * PI2 * vK.z, s - @PANEL); }`;
