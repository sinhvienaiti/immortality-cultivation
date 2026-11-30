/** The 597i manifest owns filenames and nine-slice metadata. */
export interface RealmSlice { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }
export interface RealmManifest { readonly components: readonly { readonly name: string; readonly nine_slice: RealmSlice | null }[] }
export interface RealmAssets { url(id: string): string; slices(id: string): RealmSlice | null }
export const REALM_ASSET_ROOT = "/assets/immortality-cultivation/ui/realm/";
export function buildRealmAssets(manifest: RealmManifest): RealmAssets {
  const entries = new Map(manifest.components.map(c => [c.name.replace(/\.png$/, ""), c]));
  const entry = (id: string) => { const c = entries.get(id); if (!c || !/^[a-z0-9-]+\.png$/.test(c.name)) throw Error(`realm: missing component ${id}`); return c; };
  return { url: id => REALM_ASSET_ROOT + entry(id).name, slices: id => entry(id).nine_slice };
}
export async function loadRealmAssets(): Promise<RealmAssets> {
  const response = await fetch(REALM_ASSET_ROOT + "manifest.json");
  if (!response.ok) throw Error("realm: component manifest unavailable");
  const assets = buildRealmAssets(await response.json() as RealmManifest);
  for (const id of ["shell", "title-band", "field-jade", "stats-strip", "shell-strip", "scribe-medallion", "speech-bubble", "label-plaque", "timer-ring", "timer-ring-fill", "timer-bar", "timer-bar-fill", "slip-token", "slip-token-broken", "letter-tile", "answer-slot", "answer-slot-filled", "choice-plate", "choice-plate-selected", "blank-chip", "blank-slot", "progress-line", "caret-jade", "grade-badge", "backlash-rim", "slot-corona"]) assets.url(id);
  return assets;
}
export function dress(node: HTMLElement, assets: RealmAssets, id: string): void {
  const url = `url("${assets.url(id)}")`, slice = assets.slices(id);
  if (slice) {
    node.style.borderStyle = "solid";
    node.style.borderWidth = `${slice.top}px ${slice.right}px ${slice.bottom}px ${slice.left}px`;
    node.style.borderImageSource = url;
    node.style.borderImageSlice = `${slice.top} ${slice.right} ${slice.bottom} ${slice.left} fill`;
    node.style.borderImageWidth = "1";
  } else { node.style.backgroundImage = url; node.style.backgroundSize = "100% 100%"; node.style.backgroundRepeat = "no-repeat"; }
}
export function node(doc: Document, tag: string, role: string, text = ""): HTMLElement {
  const el = doc.createElement(tag); el.dataset.role = role; el.textContent = text; return el;
}
export function picture(doc: Document, assets: RealmAssets, id: string, role = id): HTMLImageElement {
  const el = node(doc, "img", role) as HTMLImageElement; el.setAttribute("src", assets.url(id)); el.alt = ""; return el;
}
