// Same unlocked context and effects level as Soundscape. Never replace music.
type Cue = "fish" | "chime";
type Port = { start: () => void; cue: (name: Cue) => void; stop: () => void };
export const lotusPorts = new WeakMap<Window,Port>();

export function lotusSound(win: Window, signal: AbortSignal, bed: (on:boolean) => void) {
  let ctx: AudioContext | undefined, level = 0, opened = false;
  let channel: GainNode | undefined;
  const clips = new Map<string,AudioBuffer>();
  const sources = new Set<AudioBufferSourceNode>();
  const focus = () => {
    if (ctx && channel) channel.gain.setTargetAtTime(
      !win.document.hidden && win.document.hasFocus() ? level : 0, ctx.currentTime, .04);
  };
  function play(name: string) {
    const clip = clips.get(name);
    if (!clip || !ctx || !channel) return;
    const node = ctx.createBufferSource();
    node.buffer = clip;
    node.loop = name === "pool";
    node.connect(channel);
    sources.add(node);
    node.onended = () => { sources.delete(node); node.disconnect(); };
    node.start();
  }
  function attach() {
    if (!opened || !ctx || channel || signal.aborted) return;
    const target = channel = ctx.createGain();
    channel.gain.value = 0;
    channel.connect(ctx.destination);
    focus();
    for (const name of ["pool","fish","chime"]) {
      const file = import.meta.env.BASE_URL + "assets/immortality-cultivation/ui/lotus/" + name + ".ogg";
      void fetch(file,{ signal }).then(r => r.arrayBuffer()).then(data => ctx!.decodeAudioData(data))
        .then(buffer => {
          if (channel !== target) return;
          clips.set(name,buffer);
          if (name === "pool") { bed(true); play(name); }
        }).catch(() => {});
    }
  }
  const stop = () => {
    if (!opened) return;
    opened = false;
    channel?.disconnect();
    channel = undefined;
    for (const node of sources) node.stop();
    sources.clear();
    clips.clear();
    if (!signal.aborted) bed(false);
  };
  lotusPorts.set(win,{ start() { opened = true; attach(); }, cue:play, stop });
  for (const event of ["focus","blur"]) win.addEventListener(event,focus,{signal});
  win.document?.addEventListener("visibilitychange",focus,{signal});
  signal.addEventListener("abort",() => { stop(); lotusPorts.delete(win); });
  return {
    unlock(context:AudioContext) { ctx = context; attach(); },
    volume(v:number) { level = v; focus(); },
  };
}
