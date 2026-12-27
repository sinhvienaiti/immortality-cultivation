import { WORD_STYLE_NAMES } from "../word-style";
import { LETTER_EFFECT_NAMES } from "../word-fx-effect";
import { LETTER_TATTOO_NAMES } from "../letter-tattoo";
import { PRESET_LABELS } from "../menu";
import { TEXT_SCALES } from "../../app/storage";

export const QUALITY_LABELS = { low: "Low", medium: "Medium", high: "High", ultra: "Ultra" } as const;
export const EFFECT_LABELS = { full: "Full", soft: "Soft", off: "Off" } as const;
export const TABS = {
  general: "General", typing: "Typing", display: "Display",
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
  relax: "Slower, weaker foes. Waves wait for Enter. Meanings always shown.",
  balanced: "The standard pace. 20 s break between waves. Meanings on recall.",
  challenge: "Tougher, faster foes and more Beast Cores. 15 s breaks. Meanings shown once.",
  learn: "Relax pace with meanings always shown, for learning new words.",
};
export const rows: Record<Tab, Row[]> = {
  general: [
    {section:"Run",id:"preset",label:"Difficulty",description:"",choices:PRESET_LABELS},
    {section:"Learning",id:"learnMeaning",label:"Vietnamese meaning",description:"Show the Vietnamese meaning of the word you are typing.",kind:"toggle"},
  ],
  typing: [
    {section:"Letters",id:"wordStyle",label:"Word style",description:"Choose the lettering for words in play.",choices:WORD_STYLE_NAMES},
    {id:"letterEffect",label:"Letter effect",description:"See how a correct letter leaves the word.",choices:LETTER_EFFECT_NAMES},
    {id:"letterTattoo",label:"Letter tattoo",description:"Choose a pattern for each letter.",choices:LETTER_TATTOO_NAMES},
    {id:"typingFx",label:"Effect strength",description:"Adjust the intensity of typing feedback.",choices:EFFECT_LABELS},
    {section:"Pace",id:"pace",label:"Typing speed",description:"Open the speed card to adjust your pace."},
  ],
  display: [
    {section:"Interface style",id:"skin",label:"Interface style",description:"Choose the look of menus and panels."},
    {section:"Graphics",id:"quality",label:"Quality",description:"Lower the graphics quality for smoother play. Ultra is the sharpest and may slow down in big fights.",choices:QUALITY_LABELS},
    {section:"HUD",id:"hud",label:"HUD layout",description:"Full shows every bar and number. Minimal keeps the bars and hides most text.",choices:{full:"Full",minimal:"Minimal"}},
    {id:"damageNumbers",label:"Damage numbers",description:"Show the numbers that pop up when foes are hit.",kind:"toggle"},
  ],
  audio: [
    {section:"Volume",id:"master",label:"Master",description:"Adjust all sounds together.",kind:"range"},
    {id:"muted",label:"Mute",description:"Silence the game without changing levels.",kind:"toggle"},
    {id:"music",label:"Music",description:"Set the background music level.",kind:"range"},
    {id:"effects",label:"Effects",description:"Adjust combat and skill sounds.",kind:"range"},
    {id:"keyboard",label:"Keyboard sound",description:"Choose the sound of a keystroke.",choices:{off:"Off",cultivation:"Cultivation"}},
    {id:"keyboardVolume",label:"Keyboard volume",description:"Set the volume of keystrokes.",kind:"range"},
    {id:"voice",label:"Voice",description:"Set the volume of spoken words.",kind:"range"},
    {id:"ui",label:"Interface",description:"Adjust menu and interface sounds.",kind:"range"},
  ],
  controls: [{section:"Key bindings",id:"keymap",label:"Key bindings",description:"Choose a command and press a new key. Letters are reserved for typing."}],
  accessibility: [
    {section:"Readability",id:"textScale",label:"Text size",description:"Scale the text in the interface.",choices:Object.fromEntries(TEXT_SCALES.map(n=>[n,n+"%"]))},
    {id:"highContrastWords",label:"High-contrast word strip",description:"Show bright letters on dark lacquer. Your word style returns when you turn this off.",kind:"toggle"},
    {id:"keyHints",label:"Key hints",description:"Show shortcuts in menus and in play. Key bindings stay available in Controls.",kind:"toggle"},
    {section:"Animation",id:"motion",label:"Motion",description:"Follow your system preference or choose how much motion to show.",choices:{system:"System",full:"Full",reduce:"Reduced"}},
  ],
};
export function cycle(row: Row, current: string, step: number) {
  const keys = Object.keys(row.choices!);
  const i = keys.indexOf(current);
  return keys[((i < 0 && step < 0 ? 0 : i) + step + keys.length) % keys.length]!;
}
