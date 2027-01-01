/** scripture.html: the mode alone. The real game supplies its own host. */
import { mountScripture, type ScriptureHost } from "./contract";

const host: ScriptureHost = {
  onResult: (result) => console.log("scripture result", result),
  openSettings: () => console.log("scripture: open the game's settings"),
  exit: () => console.log("scripture: leave the mode"),
};

mountScripture(document.getElementById("scripture-app")!, host);
