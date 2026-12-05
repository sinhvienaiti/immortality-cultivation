/** Swordfall components (owner kept r22 on 06/12: "Giữ vòng 22"): the default in the browser; ?swordComp=0 turns them
 * off. Headless unit tests (no location) keep the plain path their fixtures were written for. */
export const SWORD_COMPONENTS = typeof location !== "undefined" && new URLSearchParams(location.search).get("swordComp") !== "0";
