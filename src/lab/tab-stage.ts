import { camera, frameFor, tabs, type Tab } from "../ui/tab-frames";
import { createTabStage, positionBox, type Portrait, type StageOptions } from "../ui/tab-stage";
import { resolveReducedMotion, type MotionSetting } from "../ui/skin";
import type { Quality } from "../content/types";
import "./tab-stage.css";

interface LabPacks {
  relief?: StageOptions["relief"];
  portrait?(tab: Tab): Portrait | undefined;
}

// Dev only. No stand-in figures: inspect the blocking or drop in an authored still.
export function startStageLab(host: HTMLElement, settings: { quality: Quality | null; motion: MotionSetting },
  packs: LabPacks = {}) {
  const root = document.createElement("main");
  root.className = "stage-lab";
  root.innerHTML = `
    <nav aria-label="Stage controls">
      <label>Tab <select></select></label>
      <label>Try a local still <input type="file" accept="image/png,image/webp"></label>
      <label><input type="checkbox" name="low"> Low</label>
      <label><input type="checkbox" name="reduce"> Reduce motion</label>
      <button type="button">Close tab</button>
      <output aria-live="polite"></output>
    </nav>
    <section>
      <div class="art"></div>
      <aside><h1></h1><strong></strong><p></p><dl></dl></aside>
      <div class="guide" aria-hidden="true"><i></i><b></b></div>
    </section>`;
  host.append(root);
  const select = root.querySelector("select")!;
  const file = root.querySelector<HTMLInputElement>("[type=file]")!;
  const low = root.querySelector<HTMLInputElement>("[name=low]")!;
  const reduce = root.querySelector<HTMLInputElement>("[name=reduce]")!;
  const button = root.querySelector("button")!;
  const status = root.querySelector("output")!;
  const view = root.querySelector("section")!;
  view.style.width = camera.width + "px";
  view.style.height = camera.height + "px";
  const copy = root.querySelector("aside")!;
  positionBox(copy, { x: 96, y: 130, width: 1006, height: 854 });
  copy.style.overflow = "auto";
  const guide = root.querySelector<HTMLElement>(".guide")!;
  const stage = createTabStage(root.querySelector(".art")!);
  const query = new URLSearchParams(location.search);
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const system = () => resolveReducedMotion(settings.motion, media.matches, query.get("motion"));
  low.checked = settings.quality === "low";
  reduce.checked = system();
  for (const tab of tabs) select.add(new Option(frameFor(tab).label, tab, false, query.get("tab") === tab));

  function resize() {
    const top = root.querySelector("nav")!.offsetHeight;
    view.style.top = top + "px";
    const scale = Math.min(root.clientWidth / camera.width, (root.clientHeight - top) / camera.height);
    view.style.transform = "translateX(-50%) scale(" + Math.max(0, scale) + ")";
  }
  let url: string | undefined;
  function releaseFile() {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    file.value = "";
  }
  let serial = 0;
  async function show() {
    const request = ++serial;
    const tab = select.value as Tab;
    const f = frameFor(tab);
    view.hidden = false;
    button.textContent = "Close tab";
    status.textContent = "Loading";
    root.querySelector("h1")!.textContent = f.label;
    root.querySelector("strong")!.textContent = f.actor;
    root.querySelector("p")!.textContent = f.action;
    const details = root.querySelector("dl")!;
    details.replaceChildren();
    for (const [name, value] of [
      ["Framing", f.crop + " · head " + f.head + " px · horizon " + f.horizon + " px"],
      ["Gaze", f.gaze.join(" → ")], ["Light", f.light.key + " · " + f.light.rim],
      ["Behind", f.behind.join(", ")], ["Held", f.held.join(", ")], ["In front", f.front.join(", ")],
      ["Layers", f.layers.join(" · ")],
    ] as const) {
      if (!value) continue;
      const key = document.createElement("dt"), text = document.createElement("dd");
      key.textContent = name;
      text.textContent = value;
      details.append(key, text);
    }
    positionBox(guide, f.box);
    guide.querySelector("i")!.style.top = f.horizon - f.box.y + "px";
    const counter = guide.querySelector("b")!;
    counter.hidden = f.counterY === undefined;
    if (f.counterY) counter.style.top = f.counterY - f.box.y + "px";
    resize();
    try {
      const portrait = url ? { still: url } : packs.portrait?.(tab);
      if (await stage.open(tab, {
        quality: low.checked ? "low" : settings.quality === "low" ? "high" : settings.quality ?? "high",
        reduced: reduce.checked, relief: packs.relief, portrait,
      }) && request === serial) {
        status.textContent = portrait ? "Preview" : "Frame only";
        // The first value stands in for the selection at x = 726 in the design frame.
        if (f.gaze[0] === "selection") stage.target(details.querySelector("dd")!);
      }
    } catch {
      if (request === serial) { stage.close(); releaseFile(); status.textContent = "Could not load this tab"; }
    }
    resize();
  }
  function close() {
    serial++;
    stage.close();
    releaseFile();
    view.hidden = true;
    button.textContent = "Open tab";
    status.textContent = "Closed";
  }
  function followSystem() {
    reduce.checked = system();
    if (!view.hidden) void show();
  }
  select.onchange = () => { releaseFile(); void show(); };
  file.onchange = () => {
    const chosen = file.files?.[0];
    releaseFile();
    if (chosen) url = URL.createObjectURL(chosen);
    void show();
  };
  low.onchange = reduce.onchange = () => { if (!view.hidden) void show(); };
  button.onclick = () => view.hidden ? void show() : close();
  window.addEventListener("resize", resize);
  window.addEventListener("pagehide", close);
  media.addEventListener("change", followSystem);
  void show();
  return () => {
    close();
    window.removeEventListener("resize", resize);
    window.removeEventListener("pagehide", close);
    media.removeEventListener("change", followSystem);
    root.remove();
  };
}
