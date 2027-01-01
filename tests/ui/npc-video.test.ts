import { afterEach, expect, it, vi } from "vitest";
import { playReel } from "../../src/ui/npc-video";
import type { Reel } from "../../src/ui/npc-layout";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// Exercise the real two-decoder controller without a browser or media clock.
function mount(queued = false) {
  vi.useFakeTimers();
  vi.spyOn(Math,"random").mockReturnValue(331 / 2**32);
  const gl = new Proxy({}, { get: (_,key) => () => key==="getExtension" ? null : true });
  const canvas = Object.assign(new EventTarget(), { getContext:()=>gl, remove:vi.fn() });
  const doc = Object.assign(new EventTarget(), {
    hidden:false, defaultView:globalThis,
    createElement(tag: string) {
      if (tag==="canvas") return canvas;
      const video = {
        src:"", currentTime:0, readyState:2, videoWidth:20, videoHeight:40,
        play:vi.fn(async () => { active=video; }), pause:vi.fn(), load:vi.fn(),
        removeAttribute() { video.src=""; },
        requestVideoFrameCallback:()=>1, cancelVideoFrameCallback:vi.fn(),
      } as unknown as HTMLVideoElement;
      videos.push(video);
      return video;
    },
  });
  let active: HTMLVideoElement;
  const videos: HTMLVideoElement[] = [];
  const layer = { ownerDocument:doc, isConnected:true, append:vi.fn(), dataset:{} } as unknown as HTMLElement;
  const reel: Reel = { width:20, height:20, bounds:[0,0,20,20], clips:["a","b","c","vui","o1","o2","o3","o4"] };
  const player = playReel(layer,reel,"/",queued,"F1");
  const end = () => active.onended!.call(active,new Event("ended"));
  const key = () => layer.dataset.playing;
  const visibility = (hidden: boolean) => {
    doc.hidden=hidden;
    doc.dispatchEvent(new Event("visibilitychange"));
  };
  function hold() {
    for (let i=0; i<40 && key()!=="o4"; i++) end();
    expect(key()).toBe("o4");
    end();
    expect(key()).toBe("o4");
  }
  return { ...player, key, end, hold, visibility, videos };
}

it("coalesces purchases at a join, frees the discarded preview and recovers to a breath", () => {
  const p = mount();
  const before = p.key();
  p.react();
  p.react();
  expect(p.key()).toBe(before);
  expect(p.videos[1]!.src).toBe("");
  expect(p.videos).toHaveLength(3);
  p.end();
  expect(p.key()).toBe("vui");
  p.react();
  p.end();
  expect(["a","c"]).toContain(p.key());
  p.close();
  expect(p.videos.every(v=>!v.src)).toBe(true);
});

it("pauses the common pose when hidden and cancels a pending hold on close", () => {
  const p = mount(true);
  expect(p.key()).toBe("vui");
  p.end();
  p.hold();
  p.visibility(true);
  vi.advanceTimersByTime(2000);
  expect(p.key()).toBe("o4");
  p.visibility(false);
  expect(p.key()).toBe("o4");
  vi.advanceTimersByTime(1500);
  expect(p.key()).not.toBe("o4");
  p.hold();
  p.close();
  vi.advanceTimersByTime(2000);
  expect(p.key()).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});

it("uses the current join immediately for a purchase during a hold", () => {
  const p = mount();
  p.hold();
  p.react();
  expect(p.key()).toBe("vui");
  vi.advanceTimersByTime(1500);
  expect(p.key()).toBe("vui");
  p.close();
});
