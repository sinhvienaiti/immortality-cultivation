// Source: games/.wt-ic-lab-void/src/lab/blood-moon-load.ts sha256 128c08cf40a5 @25/12/2026 (r4).
/** What a wet surface sees: a broad pale window high on the left, a small one behind, the red of the hall, else dark. `r` in the world. */
export const ENV = /* glsl */ `
vec3 env(vec3 r) { float box = smoothstep(.86, .985, dot(r, normalize(vec3(-.42, .80, .30)))), low = smoothstep(.84, .97, dot(r, normalize(vec3(.62, .62, -.46)))); return vec3(.62, .40, .39) * box + vec3(.26, .11, .12) * low + vec3(.030, .0045, .0070) * smoothstep(-.2, .7, r.y); }`;
