export const REALM_Z = 170;
export const CUTIN_Z = 180;
export const REALM_OVERLAY_CSS = `
body[data-realm="open"] .ic-hud,
body[data-realm="open"] .ic-hud-wings,
body[data-realm="open"] .ic-quyet,
body[data-realm="cutin"] .ic-hud,
body[data-realm="cutin"] .ic-hud-wings,
body[data-realm="cutin"] .ic-quyet {
  opacity: 0 !important; visibility: hidden !important; pointer-events: none !important;
}
.ic-realm[hidden], [data-role="cutin"][hidden] { display: none !important; }
`;
export function installRealmOverlayCss(doc: Document): void {
  if (doc.getElementById("ic-realm-overlay-style")) return;
  const style = doc.createElement("style"); style.id = "ic-realm-overlay-style";
  style.textContent = REALM_OVERLAY_CSS; doc.head.append(style);
}
