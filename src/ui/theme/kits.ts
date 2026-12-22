import slices from "./slices.json";
import type { ThemeId } from "./tokens";

export interface ThemeKit {
  readonly id: ThemeId;
  readonly available: boolean;
  readonly label: string;
  readonly pieces: Readonly<Record<string, { url: string; slice: readonly number[]; content: readonly number[] }>>;
}

const base = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/";
const pieces: ThemeKit["pieces"] = Object.fromEntries(slices.map(({ file, slice, content }) => {
  const name = file.replace(/\.png$/, "");
  return [name, { url: base + "themes/lacquer/" + name + ".webp", slice, content }];
}));

export const KITS: Record<ThemeId, ThemeKit> = {
  lacquer: { id: "lacquer", label: "Lacquer & Gold", available: true, pieces },
  moon: { id: "moon", label: "Moon Silver", available: false, pieces: {} },
  scroll: { id: "scroll", label: "Ink Scroll", available: false, pieces: {} },
};

export function resolveTheme(id: ThemeId): ThemeId {
  return KITS[id]?.available ? id : "lacquer";
}

// Keep the original xu01 pieces in the manifest. xn34 supplies the live buttons.
export function themeArt(id: ThemeId) {
  const kit = KITS[resolveTheme(id)];
  const vars: Record<string, string> = {};
  for (const [name, piece] of Object.entries(kit.pieces)) {
    const button = kit.id === "lacquer" && (name === "btn-primary" || name === "btn-secondary");
    const url = button ? base + "action-buttons-a/" + name.slice(4) + "-A-normal.webp" : piece.url;
    vars["--th-" + name + "-img"] = 'url("' + url + '")';
    vars["--th-" + name + "-slice"] = button
      ? (name === "btn-primary" ? "60 156 60 156" : "49 129 49 129") : piece.slice.join(" ");
  }
  return vars;
}
