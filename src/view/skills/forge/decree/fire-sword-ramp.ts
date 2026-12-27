// Source: games/.wt-ic-lab-fire/src/lab/fire-sword-ramp.ts sha256 c0ef11c23aec @25/12/2026 (adapted for the game field and clock).
/** Colours of this fire: soot, crimson, red; orange is only a thin edge between red and gold; the hottest is cream, not yellow. */
export const BLAZE = /* glsl */ `
  vec3 fire(float h) {
    vec3 c=mix(vec3(.004,.003,.004),vec3(.095,.0035,.0015),smoothstep(.05,.29,h));
    c=mix(c,vec3(.66,.017,.002),smoothstep(.27,.52,h));
    c=mix(c,vec3(1.42,.135,.004),smoothstep(.50,.70,h));
    c=mix(c,vec3(1.95,.66,.030),smoothstep(.69,.83,h));
    c=mix(c,vec3(2.5,1.62,.30),smoothstep(.82,1.0,h));
    return mix(c,vec3(4.2,3.5,2.05),smoothstep(1.0,1.30,h));
  }
`;
