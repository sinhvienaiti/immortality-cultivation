// Source: games/.wt-ic-lab-void/src/lab/blood9-matter.ts sha256 69ef0c19b1f2 @25/12/2026 (r4).
/** The matter of blood that every body of the blood sword r9 shares (Claude, 24/12/2026), taken out of the flower the judges liked: matte black-red with folds, wet light only where it ends, red where light comes through a thin
 * place, gold-white close to the heart. `strand` 0…1 the running grain · `thin` 0 thick … 1 a skin · `edge` 0…1 where it ends · n, v unit vectors · `glow` light of the heart here · `near` 0…1 how close to the heart. */
export const BLOOD = /* glsl */ `
vec3 blood(float strand, float thin, float edge, vec3 n, vec3 v, float glow, float near) {
  vec3 key = normalize(vec3(-.42, .80, .36)), hv = normalize(key + v); float back = smoothstep(.38, .64, strand), face = max(0., dot(n, key)), lamb = .10 + 1.0 * face * face * face, nv = max(0., dot(n, v));
  vec3 c = mix(vec3(.0022, .0004, .0009), vec3(.105, .0050, .0052), back * back) * lamb + vec3(.030, .012, .040) * pow(1. - nv, 3.) * (.15 + back) + vec3(.16, .055, .055) * pow(max(0., dot(n, hv)), 30.) * back * back * .5;
  c += glow * (mix(vec3(.24, .0080, .0085), vec3(1.35, .60, .19), near * near) * thin * thin * (.02 + 1.25 * back * back * back) + vec3(1.6, .62, .17) * pow(nv, 2.) * near * near * near * (.03 + 1.2 * back * back));
  return c + edge * (vec3(1.0, .74, .70) * pow(max(0., dot(n, hv)), 26.) * .75 + vec3(.20, .010, .013) * (.35 + pow(1. - nv, 3.)) * (.3 + back));
}
vec3 bump(vec3 p, vec3 n, float h) { vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) + n * 1e-6); }`;
