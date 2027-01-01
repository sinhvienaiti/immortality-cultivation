import type { AppOptions } from "./app";
import { studyVoice } from "../audio/study-voice";
import { loadSettings } from "./save";
import { loadSkill } from "./storage";
import { startingProfile } from "./typing-pace";

/** Open Word Garden without importing the renderer or the match controller. */
export function startStudy(doc: Document, options: Pick<AppOptions, "pace" | "speech">) {
  const search = doc.defaultView!.location.search;
  const profile = options.pace?.profile ?? startingProfile(search, loadSkill("adult", loadSettings().preset ?? "balanced"));
  const study = studyVoice(doc, loadSettings(), options.speech !== false, profile?.e ?? 25);
  const garden = import("./garden").then(m => m.openGarden(profile?.e ?? 25, 1, study));
  return { garden, trial: () => null, submitTrial: () => false, dispose: () => {
    study.dispose();
    void garden.then(g => g.dispose(), () => {});
  } };
}
