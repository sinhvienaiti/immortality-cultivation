import { WORD_STYLE_NAMES } from "../word-style";
import { LETTER_EFFECT_NAMES } from "../word-fx-effect";
import { LIVING_TEXT_OPTIONS } from "../living-text";
import { LETTER_TATTOO_NAMES } from "../letter-tattoo";
import { PRESET_LABELS } from "../menu";
import { TEXT_SCALES, type WordElementSetting } from "../../app/storage";

export const QUALITY_LABELS = { low: "Low", medium: "Medium", high: "High", ultra: "Ultra" } as const;
export const ELEMENT_LABELS = { random: "Random", fire: "Fire", ice: "Ice", thunder: "Thunder" } satisfies Record<WordElementSetting, string>;
export const EFFECT_LABELS = { full: "Full", soft: "Soft", off: "Off" } as const;
export const TABS = {
  general: "General", typing: "Keyboard", display: "Display",
  audio: "Audio", controls: "Controls", accessibility: "Accessibility",
};
export type Tab = keyof typeof TABS;
export interface Row {
  id: string;
  label: string;
  section?: string;
  description: string;
  choices?: Readonly<Record<string,string>>;
  kind?: "toggle" | "range";
}
export const difficulty: Record<string,string> = {
  relax: "Slower, weaker beasts. Start each wave. Always see meanings.",
  balanced: "Rest 20 s between waves. Learn words to hide hints.",
  challenge: "Faster, tougher beasts. Earn more Beast Cores. Rest 15 s. New words get one hint.",
  learn: "Learn at the Relax pace. Always see word meanings.",
};
export const rows: Record<Tab, Row[]> = {
  general: [
    {section:"Run",id:"preset",label:"Difficulty",description:"",choices:PRESET_LABELS},
    {section:"Learning",id:"learnMeaning",label:"Vietnamese meaning",description:"Show the Vietnamese meaning of the word you are typing.",kind:"toggle"},
  ],
  typing: [
    {section:"Letters",id:"wordStyle",label:"Word style",description:"Choose how words look in battle.",choices:WORD_STYLE_NAMES},
    {id:"letterEffect",label:"Letter effect",description:"Pick an effect for typing a letter.",choices:LETTER_EFFECT_NAMES},
    {id:"wordElement",label:"Word element",description:"Choose the element of soul words in Classic.",choices:ELEMENT_LABELS},
    {id:"livingText",label:"Living text",description:"Choose how words move while they wait.",choices:LIVING_TEXT_OPTIONS},
    {id:"letterTattoo",label:"Letter tattoo",description:"Choose a pattern for each letter.",choices:LETTER_TATTOO_NAMES},
    {id:"typingFx",label:"Effect strength",description:"Change how strong typing effects look.",choices:EFFECT_LABELS},
    {section:"Pace",id:"pace",label:"Typing speed",description:"Set your typing speed."},
  ],
  display: [
    {section:"Interface style",id:"skin",label:"Interface style",description:"Choose the look of menus and panels."},
    {section:"Graphics",id:"quality",label:"Quality",description:"Lower the graphics quality for smoother play. Ultra is the sharpest and may slow down in big fights.",choices:QUALITY_LABELS},
    {section:"HUD",id:"hud",label:"HUD layout",description:"Full shows bars and numbers. Minimal hides most text.",choices:{full:"Full",minimal:"Minimal"}},
    {id:"damageNumbers",label:"Damage numbers",description:"Simple groups hits. Full shows critical hits, combos and totals.",choices:{off:"Off",simple:"Simple",full:"Full"}},
  ],
  audio: [
    {section:"Volume",id:"master",label:"Master",description:"Adjust all sounds together.",kind:"range"},
    {id:"muted",label:"Mute",description:"Silence the game without changing levels.",kind:"toggle"},
    {id:"music",label:"Music",description:"Set the background music level.",kind:"range"},
    {id:"effects",label:"Effects",description:"Adjust combat and skill sounds.",kind:"range"},
    {id:"keyboard",label:"Keyboard sound",description:"Choose a typing sound.",choices:{off:"Off",cultivation:"Cultivation"}},
    {id:"keyboardVolume",label:"Keyboard volume",description:"Adjust typing volume.",kind:"range"},
    {id:"voice",label:"Voice",description:"Set the volume of spoken words.",kind:"range"},
    {id:"pronunciation",label:"Word pronunciation",description:"Hear each completed word. Press / to listen again.",kind:"toggle"},
    {id:"ui",label:"Interface",description:"Adjust menu and interface sounds.",kind:"range"},
  ],
  controls: [{section:"Key bindings",id:"keymap",label:"Key bindings",description:"Pick an action and press a key. Letters are for typing."}],
  accessibility: [
    {section:"Readability",id:"textScale",label:"Text size",description:"Change the text size.",choices:Object.fromEntries(TEXT_SCALES.map(n=>[n,n+"%"]))},
    {id:"highContrastWords",label:"High contrast",description:"Show bright letters on a dark background. Turn it off to restore your style.",kind:"toggle"},
    {id:"keyHints",label:"Key hints",description:"Show shortcut keys. You can still change keys in Controls.",kind:"toggle"},
    {section:"Animation",id:"motion",label:"Motion",description:"Follow your system preference or choose how much motion to show.",choices:{system:"System",full:"Full",reduce:"Reduced"}},
  ],
};
export function cycle(row: Row, current: string, step: number) {
  const keys = Object.keys(row.choices!);
  const i = keys.indexOf(current);
  return keys[((i < 0 && step < 0 ? 0 : i) + step + keys.length) % keys.length]!;
}
