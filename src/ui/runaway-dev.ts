// Temporary dev presentation only. Replace after xm201 art approval.
import type { SettingsV1 } from "../app/storage";
import { CLIP, createCrowd, TINT } from "../view/crowd";
import { createRenderer } from "../view/renderer";
import { createStageView } from "../view/stage";
import { wordParts } from "./ban-quyet";
import { installWordStyles, loadWordFace } from "./word-style";
import { LABEL, type RunawayModel } from "./runaway-model";

const CSS = `
.rw-dev { --ink:#f3eefa; --sub:#c9bee6; --danger:#ffa3b4; --learn:#86e0e0; --paper:#141c3a;
  position:absolute;inset:0;color:var(--ink);font:500 18px/1.3 var(--kit-font-battle);font-variant-numeric:tabular-nums }
.rw-dev .runner {position:absolute;width:${LABEL.width}px;height:${LABEL.height}px;box-sizing:border-box;
  text-align:center;background:var(--paper);border-radius:8px;color:var(--sub);font-size:16px;overflow:hidden}
.rw-dev .runner strong {display:block;width:max-content;margin-inline:auto;font-size:${LABEL.font}px;line-height:36px;color:var(--ink);white-space:nowrap}
.rw-dev .runner b,.rw-dev .rw-status b {color:var(--learn);text-decoration:underline}
.rw-dev .runner[data-urgent=true] {color:var(--danger);font-weight:700}
.rw-dev .runner[data-locked=true] {box-shadow:inset 0 0 0 2px var(--learn)}
.rw-dev .rw-status {position:absolute;bottom:0;width:100%;height:92px;display:grid;place-content:center;text-align:center;background:var(--paper)}
.rw-dev .rw-status strong {font:bold 26px/1.25 serif}
.rw-dev button {pointer-events:auto;font:inherit;color:var(--ink);background:var(--paper);border:1px solid var(--sub);padding:6px 14px;margin:5px}
.rw-dev button:focus-visible,.rw-dev button:hover {outline:2px solid var(--learn)}
.rw-dev .rw-dialog {pointer-events:auto;background:var(--paper);text-align:center;padding:24px;
  position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%);width:min(680px,85%);max-height:80%;overflow:auto}
.rw-dev h2 {font:bold 34px serif;margin:0;color:var(--learn)}
.rw-dev .rw-alert {color:var(--danger);font-weight:700}
`;

export function runawayView(doc: Document, settings: SettingsV1, reduced: () => boolean, pause: () => void) {
  const host = doc.getElementById("ic-canvas")!;
  const renderer = createRenderer(host,settings.quality ?? "low");
  const stage = createStageView(renderer,undefined,{ reduced });
  const crowd = createCrowd(renderer,"procedural",{ capacity:8, reduced });
  const nodes = new Map<number,HTMLElement>();
  const root = doc.createElement("section");
  root.className = "rw-dev";
  root.setAttribute("aria-label","Runaway Words • Dev preview");
  doc.getElementById("ic-overlay")!.append(root);
  const style = doc.createElement("style");
  style.textContent = CSS;
  installWordStyles(doc);
  void loadWordFace(doc,settings.wordStyle)?.then(() => {
    for (const node of nodes.values()) delete node.dataset.key;
  });
  const field = doc.createElement("div"), bar = doc.createElement("div"), dialog = doc.createElement("section");
  const status = doc.createElement("strong"), hint = doc.createElement("div"), feedback = doc.createElement("span");
  feedback.setAttribute("role","status");
  bar.className = "rw-status";
  dialog.className = "rw-dialog";
  dialog.setAttribute("role","dialog");
  dialog.setAttribute("aria-modal","true");
  dialog.hidden = true;
  root.append(style,field,bar,dialog);
  function button(text: string, action: () => void) {
    const b = doc.createElement("button");
    b.textContent = text;
    b.onclick = action;
    return b;
  }
  const row = doc.createElement("div");
  row.append(status,button("Pause",pause));
  bar.append(row,hint,feedback);
  function modal(title: string, lines: string[], actions: [string,()=>void][]) {
    const head = doc.createElement("h2");
    head.textContent = title;
    dialog.replaceChildren(head);
    dialog.setAttribute("aria-label",title);
    for (const line of lines) {
      const p = doc.createElement("p");
      p.textContent = line;
      dialog.append(p);
    }
    for (const [label,fn] of actions) dialog.append(button(label,fn));
    const response = dialog.querySelector("p:last-of-type");
    response?.setAttribute("aria-live","polite");
    dialog.hidden = false;
    field.hidden = bar.hidden = true;
    dialog.querySelector("button")?.focus();
  }
  function message(text: string, warning = false) {
    if (!dialog.hidden && warning) {
      const warningLine = dialog.querySelector(".rw-alert") ?? doc.createElement("p");
      warningLine.setAttribute("role","alert");
      warningLine.className = "rw-alert";
      warningLine.textContent = text;
      dialog.prepend(warningLine);
      return;
    }
    feedback.className = warning ? "rw-alert" : "";
    feedback.textContent = text;
  }
  function draw(m: RunawayModel, playback: boolean, dt: number) {
    for (const [id,node] of nodes) if (!m.runners.some(r => r.id === id)) {
      node.remove();
      nodes.delete(id);
      if (crowd.has(id)) crowd.remove(id);
    }
    for (const r of m.runners) {
      let node = nodes.get(r.id);
      if (!node) {
        node = doc.createElement("div");
        node.className = "runner";
        field.append(node);
        nodes.set(r.id,node);
      }
      node.hidden = r.hidden;
      if (r.hidden) {
        if (crowd.has(r.id)) crowd.remove(r.id);
        continue;
      }
      if (!crowd.has(r.id)) crowd.add(r.id,"thach-thu");
      crowd.set(r.id,{ x:r.x,y:0,z:r.z,heading:0,clip:reduced()?CLIP.idle:CLIP.move,
        clipTime:m.tick/60,flash:0,squash:1,dissolve:0,tint:r.typed ? TINT.held : TINT.none,size:1 });
      node.style.transform = "translate("+r.label.left+"px,"+r.label.top+"px)";
      const key = [r.word,r.typed,r.urgent].join("/");
      if (node.dataset.key !== key) {
        node.dataset.key = key;
        node.dataset.locked = String(!!r.typed);
        node.dataset.urgent = String(r.urgent);
        const word = doc.createElement("strong"), prefix = doc.createElement("b"), first = doc.createElement("u");
        word.className = "ic-bq__word";
        word.dataset.wordStyle = settings.wordStyle;
        const parts = wordParts(r.word,r.typed);
        prefix.textContent = parts.done;
        first.textContent = parts.first;
        word.append(prefix,first,parts.rest);
        node.replaceChildren(word,(r.urgent ? "Gate! " : "")+r.group);
        // Keep the full face height even for a wide player-selected font.
        const width = word.scrollWidth;
        if (width > LABEL.width-6) {
          word.style.transformOrigin = "left center";
          word.style.transform = "translateX(3px) scaleX("+((LABEL.width-6)/width)+")";
        }
      }
    }
    const seconds = Math.ceil(m.ticksLeft/60);
    const time = seconds ? Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0") : "Last runners";
    const summary = (playback ? "Replay" : "Dev preview")+" · Gate "+m.gate+" · "+time+" · "+(m.group ?? "Chain")+" "+m.streak+"/3";
    if (status.textContent !== summary) status.textContent = summary;
    const lock = m.runners.find(r => r.typed);
    const help = lock ? "Typing "+lock.word.slice(0,lock.typed)+" · Backspace to erase · Esc to release" :
      "Type a word to catch it. Match three in one group to sweep nearby runners. Esc pauses.";
    if (hint.textContent !== help) hint.textContent = help;
    crowd.update(dt);
    renderer.render(dt);
  }
  return { draw, modal, message, host, dialog,
    close() { dialog.hidden = true; field.hidden = bar.hidden = false; },
    dispose() { root.remove(); crowd.dispose(); stage.dispose(); renderer.dispose(); },
  };
}
