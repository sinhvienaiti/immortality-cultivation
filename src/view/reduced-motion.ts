/** View-only policy: gameplay clocks, silhouettes and warning beats always keep their timing. */
export type ReducedAction = "keep" | "soften" | "drop";
const policy = () => ({
  mainShape: "keep", damageArea: "keep", warningBeat: "keep",
  particles: "soften", debris: "soften",
  screenShake: "drop", fullFrameFlash: "drop", motionBlur: "drop",
} as const satisfies Record<string, ReducedAction>);

export const REDUCED_VFX = {
  /** Ice Meteor Rain v13: its own `reduced` look (gain 0.6, 280 flakes); no shake, zoom or dimming, one short stop. */
  iceMeteor: policy(),
  /** Sword Ward v17 and Myriad Swords v13: their own `reduced` look (soft dimming kept, no shake, blur, refraction or camera move; stops <= 30 ms). */
  swordGuard: policy(), vanKiem: policy(),
  frostLance: policy(), formation: policy(), heroFormation: policy(), xiangliu: policy(),
  groundTalisman: policy(), hudPouch: policy(), snow: policy(),
} as const;
export type ReducedVfxSystem = keyof typeof REDUCED_VFX;

export function reducedVfx(system: ReducedVfxSystem, reduced: boolean) {
  const rules = REDUCED_VFX[system];
  return {
    rules, count: reduced ? 0.5 : 1, speed: reduced ? 0.6 : 1,
    screenShake: !reduced, fullFrameFlash: !reduced, motionBlur: !reduced,
  } as const;
}

export function reducedParticleCount(count: number, reduced: boolean): number {
  return Math.floor(count * (reduced ? 0.5 : 1));
}
