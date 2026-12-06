import { describe, expect, it } from "vitest";
import { IceMeteorRainAudio, ICE_AUDIO_LAYERS } from "../../src/view/skills/ice-meteor-rain-audio";
import { ICE_METEOR } from "../../src/view/skills/ice-meteor-rain-fx";

describe("ice meteor lab sound edges", () => {
  it("places all six flights, contacts and aftermaths on their visible frame, once", () => {
    const audio = new IceMeteorRainAudio(); audio.record(); audio.begin();
    for (let frame = 1; frame <= 480; frame++) {
      const time = frame / 60; audio.advance(1 / 60); audio.update(time);
      for (let i = 0; i < 6; i++) if (time >= ICE_METEOR.charge + ICE_METEOR.flight + i * ICE_METEOR.stagger) audio.impact(i, 0);
      audio.update(time);
    }
    const takes = audio.takes();
    expect(takes.filter(t => t.role === "gather")).toHaveLength(1);
    for (const role of ["release", "releaseBody", "releaseLow", "travel", "head", "body", "low", "tail", "sweetener"]) expect(takes.filter(t => t.role === role)).toHaveLength(6);
    const launches = takes.filter(t => t.role === "release");
    for (const [role, offset, source] of [["releaseBody", .003, "body"], ["releaseLow", .006, "low"]] as const) {
      takes.filter(t => t.role === role).forEach((t, i) => {
        expect(t.at - launches[i]!.at).toBeCloseTo(offset, 8);
        expect(t.url).toMatch(new RegExp("/" + source + "-[123]\\.ogg$"));
      });
    }
    takes.filter(t => t.role === "head").forEach((t, i) => {
      const expected = ICE_METEOR.charge + ICE_METEOR.flight + i * ICE_METEOR.stagger;
      expect(t.at - expected).toBeGreaterThanOrEqual(-1e-6);
      expect(t.at - expected).toBeLessThanOrEqual(1 / 60 + 1e-6);
    });
    for (const t of takes) expect(t.rate).toBeGreaterThanOrEqual(2 ** (-1.5 / 12));
    for (const t of takes) expect(t.rate).toBeLessThanOrEqual(2 ** (1.5 / 12));
  });
  it("avoids adjacent identical takes and caps two overlapping baked tails", () => {
    const audio = new IceMeteorRainAudio(); audio.record();
    for (let cast = 0; cast < 4; cast++) {
      audio.begin();
      for (let i = 0; i < 6; i++) { audio.advance(.36); audio.impact(i, 0); }
    }
    for (const role of Object.keys(ICE_AUDIO_LAYERS)) {
      const takes = audio.takes().filter(t => t.role === role);
      for (let i = 1; i < takes.length; i++) expect(takes[i]!.url).not.toBe(takes[i - 1]!.url);
    }
    expect(audio.takes().filter(t => t.role === "tail" && t.stopAt !== undefined).length).toBeGreaterThan(0);
  });
  it("coalesces 38 ms hits, replaces a dense burst once, and gives the final P0", () => {
    const audio = new IceMeteorRainAudio(); audio.record(); audio.begin();
    audio.impact(0, 0); audio.advance(.01); audio.impact(1, 0);
    expect(audio.takes().filter(t => t.role === "head")).toHaveLength(1);
    for (const i of [2, 3, 4, 5, 6, 7, 8]) { audio.advance(.005); audio.impact(i, 0); }
    const heads = audio.takes().filter(t => t.role === "head");
    expect(heads).toHaveLength(3); // first, final P0, one mass replacement
    expect(heads.filter(t => t.priority === "P0")).toHaveLength(2);
    expect(heads.at(-1)!.gain).toBeGreaterThan(heads.at(-2)!.gain);
    audio.clear(); const n = audio.takes().length; audio.impact(9, 0);
    expect(audio.takes()).toHaveLength(n);
  });
  it("keeps short contact layers, a 60 ms charge gap, and bounded source jitter", () => {
    const audio = new IceMeteorRainAudio(); audio.record(); audio.begin();
    for (let i = 0; i < 6; i++) { audio.advance(.04); audio.impact(i, 0); }
    expect(ICE_AUDIO_LAYERS.gather.duration).toBeCloseTo(1.09);
    expect(ICE_AUDIO_LAYERS.head.duration).toBeLessThanOrEqual(.04);
    expect(ICE_AUDIO_LAYERS.body.duration).toBeLessThanOrEqual(.25);
    expect(ICE_AUDIO_LAYERS.low.duration).toBeLessThanOrEqual(.22);
    for (const t of audio.takes()) { expect(t.sourceOffset).toBeGreaterThanOrEqual(0); expect(t.sourceOffset).toBeLessThanOrEqual(.015); }
    const bodies = audio.takes().filter(t => t.role === "body");
    const time = bodies.at(-1)!.at + .011;
    expect(bodies.filter(t => (t.stopAt ?? t.at + t.duration) > time)).toHaveLength(3);
  });
  it("clears pending phase edges and does not replay them after pause or mute", () => {
    const audio = new IceMeteorRainAudio(); audio.record(); audio.begin(); audio.clear();
    const n = audio.takes().length;
    audio.advance(5); audio.update(5); audio.impact(0, 0);
    expect(audio.takes()).toHaveLength(n);
    audio.enabled = false; audio.begin(); audio.update(5); audio.impact(0, 0);
    expect(audio.takes()).toHaveLength(n);
  });
});
