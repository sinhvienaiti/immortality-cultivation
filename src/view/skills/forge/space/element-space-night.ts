// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-night.ts sha256 c5919a20e6bc @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, the night behind space (Claude, 24/12/2026, round 15; owner on the wound: "nhìn k có độ sâu, nhìn như vũng nước bùn"). Mostly black. Three sheets of stars at three depths, small and sharp, that slide past each other;
 * one far nebula, small, dark, sharp in its filaments. No haze, nothing that lies level with the opening. */
export const NIGHT = /* glsl */ `
vec4 hash4(vec2 p) { return fract(sin(vec4(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)), dot(p, vec2(71.7, 97.3)))) * 43758.5453); }
/** One sheet of stars: q metres on it, px the metres one pixel covers there. Most are faint, a few are bright. */
vec3 starsOf(vec2 q, float cell, float px, float seed) { vec2 g = q / cell, i = floor(g); vec4 h = hash4(i + seed); float mag = pow(h.z, 7.), r = length((g - i - .14 - .72 * h.xy) * cell) / px, lit = step(.20, h.w) * (exp(-r * r / (.75 + 1.8 * mag)) * (.55 + 8.0 * mag) + .45 * mag * exp(-r / 3.6)); return mix(vec3(.62, .68, 1.25), vec3(1.45, 1.15, .82), step(.84, fract(h.w * 7.3))) * lit; }
/** w metres in the opening, a the slope of the ray behind it, px the metres a pixel covers at the three depths, s1 to s3 how far each sheet has slid, n0 where the nebula stands (metres on its own sheet). */
vec3 night(sampler2D noise, sampler2D clouds, vec2 w, vec2 a, vec3 px, vec2 s1, vec2 s2, vec2 s3, vec2 n0) {
  vec3 c = vec3(.0010, .0008, .0040) + starsOf(w + a * 34. + s1, 1.9, px.x, 3.) + starsOf(w + a * 90. + s2, 2.9, px.y, 17.) * .75 + starsOf(w + a * 240. + s3, 4.6, px.z, 41.) * .55 + starsOf(w.yx + a.yx * 240. + s3.yx, 3.3, px.z, 67.) * .30;
  vec2 q = w + a * 150. + s3 - n0; float t1 = textureLod(noise, q * .008, 0.).r - .5; q = vec2(q.x * .454 + q.y * .891, -q.x * .891 + q.y * .454) + t1 * 9.; float in0 = smoothstep(1., .10, length(q / vec2(30., 11.))); if (in0 > .002) { vec3 t = textureLod(clouds, q * .021 + .37, 0.).rgb; float l = sqrt(dot(t, vec3(.34, .33, .33))), f = pow(clamp(l * 1.25, 0., 1.3), 4.5), dust = smoothstep(.62, .40, textureLod(noise, q * .030 + .2, 0.).g); c += mix(vec3(.10, .035, .34), vec3(.95, .42, .55), clamp(f, 0., 1.)) * f * in0 * in0 * mix(.25, 1., dust) * 1.5; }
  return c; }
`;
/** Metres a pixel covers at the three depths, seen from the play camera (45 m from the opening, 28 degrees, 1080 lines). */
export const PX = [.037, .062, .130] as const;
