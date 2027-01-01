import type { CharacterData } from "../app/character";
import type { Attribute } from "../app/attributes";
import type { KeyAction } from "../content/rules";
import { CARDS } from "../content/data/cards";
import { skillById } from "../content/data/skill-registry";
import { TICK_HZ } from "../sim/fixed";
import { skillAuraStyle } from "./slot-aura";
import { skillDescription } from "./skill-book";
import { paperSheet, type PaperRoute } from "./paper-ink";
import { el } from "./skin";

const ui = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/";
const number = new Intl.NumberFormat("en-US", {maximumFractionDigits:2});
const singular: Record<string,string> = { keys:"key", words:"word", points:"point", souls:"soul" };
const sources: Record<string,string> = {
  base:"Base", stage:"Battle realm", local:"Current health", formation:"Formation damage bonus", profile:"Starting profile",
  chain:"Word chain", meter:"Timed words", session:"This run", souls:"Soul mode", survival:"Survival",
  wallet:"Run wallet", save:"Saved progress", shop:"Shop", "tich-kiem":"Stored swords", "phi-kiem":"Flying Sword",
};
function source(id: string) {
  return sources[id] ?? CARDS[id as keyof typeof CARDS]?.name ?? skillById(id)?.shortName ?? id.replaceAll("-", " ");
}
function format(n: number, unit: string) {
  if (unit === "‰") return number.format(n / 10) + "%";
  if (unit === "%") return number.format(n) + "%";
  if (unit === "ticks") return number.format(n / TICK_HZ) + " s";
  if (unit === "ms") return number.format(n / 1000) + " s";
  if (unit === "mm" || unit === "mm/s") return number.format(n / 1000) + (unit === "mm" ? " m" : " m/s");
  if (unit === "gold") return number.format(n) + " Gold";
  if (Math.abs(n) === 1) unit = singular[unit] ?? unit;
  return number.format(n) + (unit ? " " + unit : "");
}
const value = (a?: Attribute) => a ? format(a.total, a.unit) : "No data";

export function createCharacter(host: HTMLElement, route: PaperRoute, back: () => void) {
  const doc = host.ownerDocument;
  const root = el(doc, "section", "ic-character");
  root.hidden = true;
  root.tabIndex = -1;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Character");
  host.append(root);
  const sheet = paperSheet(root, "character", route);
  let inspect: (id: string) => void = () => {};
  let toggle = () => {};
  let expanded = false, pinned = "";
  const panel = el(doc, "article", "ch-info");
  panel.tabIndex = 0;
  panel.setAttribute("aria-live", "polite");
  panel.setAttribute("aria-label", "Breakdown");
  const text = (s: string, cls = "") => el(doc, "span", cls, s);
  function image(url: string) {
    const img = el(doc, "img");
    img.alt = "";
    img.src = url;
    return img;
  }
  function button(cls: string, label: string, run: () => void) {
    const b = el(doc, "button", cls, label);
    b.type = "button";
    b.dataset.tier = "quiet";
    b.onclick = run;
    return b;
  }
  function line(label: string, amount: string, cls = "") {
    const row = el(doc, "div", "ch-line");
    row.append(text(label), el(doc, "strong", cls, amount));
    panel.append(row);
  }
  function parts(a: Attribute) {
    for (const [i,p] of a.parts.entries()) {
      line(source(p.source), (i && p.value > 0 ? "+" : "") + format(p.value,a.unit));
    }
  }
  function heading(group: string, name: string, src?: string) {
    if (src) panel.append(image(src));
    panel.append(text(group,"ch-label"),el(doc,"h2","",name));
  }
  function note(s: string) { panel.append(el(doc,"p","",s)); }

  function open(data: CharacterData) {
    const { stats:s, typing:t, saved:r, slots } = data.current;
    const body = el(doc, "div", "ch-body");
    const skills = el(doc, "div", "ch-skills");
    const summary = el(doc, "div", "ch-summary");
    const list = el(doc, "div", "ch-stats");
    const actions = el(doc, "div", "ch-actions");
    const footer = el(doc, "footer");
    const views = new Map<string, () => void>();
    let active = "";
    pinned = "";
    expanded = false;
    root.hidden = false;
    root.append(body);
    body.append(skills,summary,panel,footer);
    sheet.open();
    panel.hidden = true;
    inspect = id => {
      if (id === active) return;
      active = id;
      panel.hidden = !id;
      root.classList.toggle("ch-reading", !!id);
      root.dispatchEvent(new doc.defaultView!.Event("character-inspect"));
      for (const b of body.querySelectorAll<HTMLElement>("[data-show]"))
        b.setAttribute("aria-pressed", String(b.dataset.show === id));
      panel.replaceChildren();
      views.get(id)?.();
      panel.scrollTop = 0;
    };
    function target(id: string, cls: string, show: () => void) {
      views.set(id,show);
      const b = button(cls,"",() => inspect(pinned = id));
      b.dataset.show = id;
      b.onpointerenter = b.onfocus = () => inspect(id);
      b.onpointerleave = () => inspect(pinned);
      return b;
    }
    const realm = target("realm","ch-realm",() => {
      heading("Saved progress", r.realm?.name ?? "No data");
      line("Cultivation",value(r.tuVi));
      line("Realm progress",value(r.progress));
      if (r.complete?.total) note("Final realm reached.");
      else line("Realm goal",value(r.cost));
      note("Saved cultivation and battle strength are separate.");
    });
    const stamp = text("","ch-stamp");
    const percent = r.complete?.total ? "Max" : r.progress && r.cost?.total
      ? Math.floor(100*r.progress.total/r.cost.total)+"%" : "—";
    stamp.append(image(ui+"slots/slot-round.v1-a.png"),text(percent));
    const rank = text("");
    rank.append(text(r.progress ? r.progress.name+" stage" : "Saved progress","ch-label"),
      text(r.realm?.name ?? "No data","ch-name"));
    if ((r.realm?.name.length ?? 0) > 14) rank.classList.add("ch-long");
    realm.append(stamp,rank);
    summary.append(realm,list,actions);
    skills.append(text("Equipped","ch-label"));
    for (const slot of slots) {
      const icon = skillAuraStyle(slot.id).icon;
      const b = target("slot"+slot.slot,"ch-slot",() => {
        const entry = skillById(slot.id);
        heading("Slot "+slot.slot+" · "+(slot.open ? slot.role : "Locked"), slot.name, icon);
        if (entry) note(entry.role === "basic" ? (s.sword ? "A completed word sends a sword toward a nearby beast." : entry.blurb) : skillDescription(entry));
        const q = slot.rows;
        if (q.cost) line(q.cost.name,value(q.cost));
        for (const cooldown of [q.baseCooldown,q.shared,q.guard])
          if (cooldown) line(cooldown.name,cooldown.total === 0 ? "No cooldown" : value(cooldown));
        const bonus = q.goodBonus ?? q.bonus;
        if (bonus) {
          line(bonus.name,value(bonus));
          parts(bonus);
        }
        if (slot.slot === 1 && s.sword) line("Soul sword scale",value(s.sword));
      });
      b.setAttribute("aria-label","Slot "+slot.slot+" · "+slot.name+(slot.open ? "" : " · Locked"));
      b.append(text(String(slot.slot)),image(icon),text(slot.name,"ch-item"));
      if (!slot.open) b.append(text("Locked","ch-lock"));
      skills.append(b);
    }

    function typing() {
      line("Finished words",value(t.measured));
      line("Error-free words",value(t.clean));
      line("Best chain",value(t.longest));
      line("Wrong keys",value(t.errors));
      line("No matching word",value(t.strays));
      note("Recent speed · five timed words per reading");
      if (!data.trend.length) return line("Recent speed","No data");
      const history = el(doc,"div","ch-trend");
      for (const speed of data.trend) history.append(text(number.format(speed)));
      panel.append(history);
    }
    function group(name: string) { list.append(el(doc,"h3","ch-label",name)); }
    function stat(name: string, row: Attribute | undefined, description: string, type = false) {
      const b = target(name,"ch-stat",() => {
        heading(type ? "Typing · This run" : "This run",name);
        note(description);
        line("Total",value(row));
        if (row && !type) parts(row);
        if (type) typing();
      });
      const amount = el(doc,"strong",row ? "" : "ch-empty");
      const [n,...unit] = value(row).split(" ");
      amount.append(row ? n! : "No data");
      if (row && unit.length) amount.append(el(doc,"small",""," "+unit.join(" ")));
      b.append(text(name),amount);
      list.append(b);
    }
    const details = button("pi-primary","Details",() => toggle());
    const glass = ui+"cards/glass-meridian.webp";
    const compare = target("compare","ch-compare",() => {
      heading("Rare card · Preview","Glass Meridian",glass);
      if (data.card === "owned") return note("Already equipped. This card cannot stack.");
      if (data.card === "unavailable") return note("No card comparison in this mode. Glass Meridian requires a survival run with cards.");
      note("Trade maximum health for skill damage. Preview only.");
      for (const {name,old,next} of data.differences) {
        const diff = next.total-old.total;
        line(name, value(old)+" → "+value(next)+(diff>0 ? " ↑ +" : " ↓ ")+format(diff,next.unit),diff>0?"ch-up":"ch-down");
      }
      note("Skill values show damage bonuses before target effects.");
    });
    compare.append(text("Compare"));
    actions.append(details,compare);
    function draw() {
      details.textContent = expanded ? "Overview" : "Details";
      details.setAttribute("aria-expanded",String(expanded));
      list.replaceChildren();
      list.scrollTop = 0;
      group("Survive");
      if (!expanded) {
        stat("Max health",s.hpMax,"The most health you can recover.");
        stat("Damage reduction",s.ironSkin,"Iron Skin reduces damage before shields absorb it.");
        group("Strike");
        stat("Word power",s.word,"Good word damage before volley splitting or Soul Sword scaling.");
        stat("Skill bonus",slots[1]!.rows.bonus,"Damage bonus for "+slots[1]!.name+" before target effects.");
        group("Type");
        stat("Speed",t.wpm,"Speed from first to last key in completed words. Finish a timed word to measure it.",true);
        stat("Accuracy",t.accuracy,"Correct keys divided by all keys. A key with no matching word counts as a mistake.",true);
      } else {
        stat("Health",s.hp,"At zero health you fall.");
        stat("Shield",s.shield,"Absorbs damage before health.");
        stat("Walk speed",s.speed,"Movement on open ground.");
        group("Strike");
        if (s.souls) stat("Souls",s.souls,"Spend souls to cast equipped skills.");
        stat("Auto range",s.autoRange,"Your flying sword finds a target inside this range.");
        stat("Auto interval",s.autoInterval,"Time between automatic attacks.");
        stat("Base auto hit",s.autoBase,"One hit before double strikes and armor.");
        group("Type");
        stat("Words",t.words,"Words completed during this run.",true);
        stat("Error-free words",t.clean,"Words completed without errors.",true);
        stat("Best chain",t.longest,"Longest chain in this run. Only measured with word chains enabled.",true);
        if (t.chain) stat("Current chain",t.chain,"Keep the chain going to earn rewards.",true);
        stat("Starting speed",t.profileWpm,"The typing profile used to start this run.",true);
        group("Rewards");
        stat("Gold",s.linhSa,"Spend Gold in the shop during this run.");
      }
    }
    toggle = () => {
      expanded = !expanded;
      draw();
      inspect(pinned = expanded ? "Words" : "");
    };
    draw();
    for (const [key,label] of [["↑ ↓","Inspect"],["D","Details"],["C","Compare"],["Hold H","Battle"]] as const)
      footer.append(el(doc,"kbd","",key),text(label));
    const exit = button("ch-back","Back",back);
    exit.prepend(el(doc,"kbd","","Esc"));
    footer.append(exit);
    root.focus({preventScroll:true});
  }

  function close() {
    if (root.hidden) return;
    root.hidden = true;
    sheet.close();
    panel.replaceChildren();
    panel.remove();
    root.replaceChildren();
    root.classList.remove("ch-reading");
    inspect = toggle = () => {};
  }
  function key(event: KeyboardEvent, action: KeyAction | null, letter: string | null) {
    if (event.repeat && !action?.startsWith("arrow-")) return;
    const focused = doc.activeElement;
    if (action === "escape") {
      if (expanded) toggle();
      else if (!panel.hidden) inspect(pinned = "");
      else back();
    } else if (letter === "d") toggle();
    else if (letter === "c" || /^Digit[1-5]$/.test(event.code)) {
      const id = letter === "c" ? "compare" : "slot"+event.code.slice(-1);
      const target = root.querySelector<HTMLButtonElement>('[data-show="'+id+'"]');
      target?.focus({preventScroll:true});
      target?.click();
    } else if (event.code === "PageDown" || event.code === "PageUp")
      panel.scrollBy(0,panel.clientHeight*(event.code === "PageDown" ? .8 : -.8));
    else if (action === "enter" || event.code === "Space") {
      if (focused?.tagName === "BUTTON" && root.contains(focused)) (focused as HTMLButtonElement).click();
    } else if (action?.startsWith("arrow-") || event.code === "Tab") {
      const tab = event.code === "Tab";
      const items = [...root.querySelectorAll<HTMLButtonElement>(tab ? ".ch-body button" : "[data-show]")];
      const step = tab ? (event.shiftKey ? -1 : 1) : (action === "arrow-up" || action === "arrow-left" ? -1 : 1);
      const index = items.findIndex(b => b === focused);
      const target = items[index < 0 ? (tab ? 0 : 6) : (index+step+items.length)%items.length]!;
      target.focus({preventScroll:true});
      if (target.closest(".ch-stats")) target.scrollIntoView({block:"nearest"});
    }
  }
  return { root, open, close, key, get isOpen(){ return !root.hidden; },
    handleLetter: () => true, handleAction: () => true };
}
