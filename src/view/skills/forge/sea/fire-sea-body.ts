// Source: captures/tu-tien/fire-sea-r10/r10-src/fire-sea-body.ts sha256 c8368f0e899e @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The colours every fire of this skill shares. Its grain is the game's one volume noise (skills/volume-noise.ts). */
export const FIRE = /* glsl */ `
  // soot, deep red, red, orange, gold; pale only in the very heart. Red never climbs far past the screen's
  // white: brightness comes from the green, or the tone curve washes orange out to pink.
  vec3 fire(float h) {
    vec3 c=mix(vec3(.004,.003,.003),vec3(.16,.006,.001),smoothstep(.06,.30,h));
    c=mix(c,vec3(.92,.030,.001),smoothstep(.27,.50,h));
    c=mix(c,vec3(1.46,.20,.003),smoothstep(.46,.68,h));
    c=mix(c,vec3(1.80,.62,.012),smoothstep(.64,.86,h));
    c=mix(c,vec3(2.15,1.28,.07),smoothstep(.83,1.06,h));
    return mix(c,vec3(3.5,2.9,.95),smoothstep(1.06,1.36,h));
  }
`;
