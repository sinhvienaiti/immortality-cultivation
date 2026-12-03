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
    for (const t of takes) expect(t.rate).toBeGreaterThanOrEqual(.97);
    for (const t of takes) expect(t.rate).toBeLessThanOrEqual(1.03);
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
  it("clears pending phase edges and does not replay them after pause or mute", () => {
    const audio = new IceMeteorRainAudio(); audio.record(); audio.begin(); audio.clear();
    const n = audio.takes().length;
    audio.advance(5); audio.update(5); audio.impact(0, 0);
    expect(audio.takes()).toHaveLength(n);
    audio.enabled = false; audio.begin(); audio.update(5); audio.impact(0, 0);
    expect(audio.takes()).toHaveLength(n);
  });
});
