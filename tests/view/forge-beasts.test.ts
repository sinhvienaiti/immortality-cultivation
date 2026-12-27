import { describe, expect, it } from "vitest";
import { createFlights } from "../../src/view/skills/forge/kunpeng-flight";
import { filmSeed, SHIFT, whaleBlows, whaleRand } from "../../src/content/data/sky-whale-clock";
import { whaleStrikes } from "../../src/content/data/forge";
import { ForgeCues } from "../../src/audio/forge";
import { skillCard } from "../../src/audio/skill-sounds";
import { SKILL_VIEWS } from "../../src/view/skills/skill-views";

describe("approved films of 24 December", () => {
  it("keeps all 97 r3 flights, their centres, radii, sounds and rule ticks together", () => {
    const flights = createFlights(null, 1);
    for (let id = 0; id < 97; id++) {
      const seed = filmSeed(id), blows = whaleBlows(seed), strikes = whaleStrikes(id);
      for (let k = 0; k < 18; k++) {
        const v = Math.sin(seed * 73.13 + k * 21.91) * 19471.21;
        expect(whaleRand(seed, k)).toBeCloseTo(v - Math.floor(v), 8);
      }
      for (const f of flights) f.reset(seed);
      const sorted = [...flights].sort((a,b) => a.hit - b.hit);
      expect(strikes.map(s => s.radiusMm)).toEqual([14000, 5500, 5500]);
      expect(strikes[0]!.tick).toBe(456);
      strikes.forEach((s,i) => {
        const f = sorted[i]!;
        expect(s.tick).toBe(Math.ceil((SHIFT + f.hit) * 60 - 1e-6));
        expect(s.acrossMm).toBe(Math.round(f.landing.x * 1000));
        expect(s.alongMm).toBe(Math.round(-f.landing.y * 1000) || 0);
        if (i) {
          expect(s.tick - 456).toBeGreaterThanOrEqual(i === 1 ? 19 : 40);
          expect(s.tick - 456).toBeLessThanOrEqual(i === 1 ? 22 : 43);
          expect(s.w100).toBe(0);
        }
      });
      const audio = new ForgeCues("phi-kinh");
      audio.onEvent({stage:"forge-cast",castId:id,castTick:0,x:0,z:0,toX:0,toZ:-2100});
      for (const b of blows) {
        audio.advance(b.tick - 1);
        expect(audio.advance(b.tick).some(c => c.id === "forge-beasts:break")).toBe(true);
      }
    }
  }, 30000);

  it.each(["hoa-long","loi-long","thuy-long","doc-long","tho-long","phi-kinh"] as const)("%s resolves all sound cards and the great blow", id => {
    const audio = new ForgeCues(id);
    audio.onEvent({stage:"forge-cast",castId:1,castTick:10,x:0,z:0,toX:0,toZ:-9000});
    const hit = 10 + (id === "phi-kinh" ? 456 : 554);
    const before = audio.advance(hit - 1), blow = audio.advance(hit), after = audio.advance(1000);
    expect(before.some(c => c.major)).toBe(false);
    expect(blow.some(c => c.major)).toBe(true);
    expect(after.length).toBeGreaterThan(0);
    for (const cue of [...before,...blow,...after]) expect(skillCard(cue.id)?.files?.length, cue.id).toBeGreaterThan(0);
    expect(SKILL_VIEWS[id].backdropTicks).toBe(id === "phi-kinh" ? 852 : 908);
  });
});
