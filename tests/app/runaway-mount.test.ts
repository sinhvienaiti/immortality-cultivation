import { expect, it, vi } from "vitest";
import { startApp } from "../../src/app/app";
import { meanings } from "../../src/app/runaway-learning";

const test = vi.hoisted(() => ({
  played:vi.fn(), sent:vi.fn(), save:vi.fn(() => true), message:vi.fn(), draw:vi.fn(), title:"",
  actions:new Map<string,()=>void>(), line:{ textContent:"" }, lines:[] as string[],
}));
vi.mock("../../src/ui/runaway-dev",() => ({
  runawayView:() => ({
    host:{clientWidth:1280,clientHeight:720},draw:test.draw,message:test.message,
    dialog:{hidden:true,querySelector:() => test.line},close(){},dispose(){},
    modal(title:string,lines:string[],actions:[string,()=>void][]) {
      test.title=title; test.lines=lines; test.actions=new Map(actions);
    },
  }),
}));
vi.mock("../../src/ui/skin",async original => ({
  ...await original<typeof import("../../src/ui/skin")>(),applySkin(){},watchMotion:() => ({ reduced:true,dispose(){} }),
}));
vi.mock("../../src/app/garden-book",async original => ({
  ...await original<typeof import("../../src/app/garden-book")>(),rememberBook:test.save,
}));
vi.mock("../../src/app/learning",async original => ({
  ...await original<typeof import("../../src/app/learning")>(),bridgeSender:() => ({send:test.sent,dispose(){}}),
}));
vi.mock("../../src/audio/hooks",async original => ({
  ...await original<typeof import("../../src/audio/hooks")>(),
  RecordedCardAudio:class { preload(){} setLevels(){} setBusMuted(){} play=test.played; dispose(){} },
}));

it("starts the dev URL and routes IME, edits, pause, results, review, replay, retry and exit",async () => {
  const listeners = new Map<string,(event:unknown)=>void>();
  let raf: FrameRequestCallback = () => {}, now = 1;
  const win = {
    performance:{now:() => now},location:{ search:"?mode=runaway-words&seed=11&wpm=70",href:"https://example.test/?mode=runaway-words",assign:vi.fn() },
    addEventListener:(name:string,fn:(e:unknown)=>void) => listeners.set(name,fn),
    removeEventListener:(name:string) => listeners.delete(name),
    requestAnimationFrame:(fn:FrameRequestCallback) => { raf=fn; return 1; },cancelAnimationFrame:vi.fn(),
  };
  const frame = (ms=18) => raf(now+=ms);
  const key = (letter:string,extra={}) => listeners.get("keydown")!({key:letter,code:letter.length === 1 ? "Key"+letter.toUpperCase() : letter,
    preventDefault(){},...extra});
  vi.stubGlobal("HTMLButtonElement",class {});
  try {
    const hasFocus = vi.fn(() => true);
    const app = startApp({defaultView:win,hasFocus} as unknown as Document);
    const game = (await app.runaway)!;
    const s = game.run.state;
    expect(s.header).toMatchObject({kind:"living",seed:11,activity:{wpm:70}});
    frame();
    const word = s.runners[0]!.word;
    key(word[0]!,{isComposing:true}); key("ố"); key(word[0]!,{repeat:true}); frame();
    expect(s.typed).toBe("");
    expect(test.message).toHaveBeenCalledWith(expect.stringContaining("English"),true);
    key(word[0]!); key("z"); frame(40);
    expect(s.typed).toBe(word[0]);
    key(word[1]!); frame(); key("Backspace"); frame();
    expect(s.typed).toBe(word[0]);
    key("Escape"); frame();
    expect(s.lock).toBe(-1);
    key("Escape");
    expect(test.title).toBe("Paused");
    expect(test.played.mock.calls.filter(([card]) => card.id === "ui-panel-open")).toHaveLength(1);
    const tick=s.tick;
    key("a"); frame(500);
    expect(s.tick).toBe(tick);
    key("Escape"); frame();
    for (const letter of word) { key(letter); frame(); }
    expect(s.completed).toBe(1);
    expect(test.message).toHaveBeenCalledWith(expect.stringContaining(word+" · "+meanings[word]));
    while (s.result === "playing") frame(250);
    expect(test.title).toBe("Gate lost");
    expect(test.lines.join(" ")).toContain(word+" · "+meanings[word]);
    expect(test.save).toHaveBeenCalledOnce();
    const before = test.sent.mock.calls.length;
    test.actions.get("Replay")!();
    while (game.run.state.result === "playing") frame(250);
    expect(game.run.state).toEqual(s);
    expect(test.sent).toHaveBeenCalledTimes(before);
    test.actions.get("Review 3 now")!();
    for (let i=0;i<3;i++) {
      const word = Object.keys(meanings).find(w => test.lines.includes(meanings[w]!))!;
      for (const c of word) key(c);
      key("Enter");
    }
    expect(test.sent).toHaveBeenCalledTimes(before+3);
    test.actions.get("Play again")!();
    expect(game.run.state.tick).toBe(0);
    hasFocus.mockReturnValue(false);
    test.played.mockClear();
    listeners.get("blur")!({});
    expect(game.run.paused).toBe(true);
    expect(test.played).not.toHaveBeenCalled();
    test.actions.get("Exit")!();
    expect(win.location.assign).toHaveBeenCalledWith("https://example.test/");
    app.dispose();
    await Promise.resolve();
    expect(listeners.size).toBe(0);
  } finally { vi.unstubAllGlobals(); }
});
