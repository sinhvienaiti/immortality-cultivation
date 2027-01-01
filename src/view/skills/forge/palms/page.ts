/** What the storm of palms asks of the page beyond the labs' (lab/host.ts): the canvas before the numbers, and the camera (docs/games/tu-tien/SKILL_CAMERA.md). */
import type * as THREE from "three";
import type { SkillCameraKey } from "../../../skill-camera";
import type { LabHost } from "../lab/host";

export interface Shot { /** 0: the camera is busy or the hero is not this machine's; the film plays in the play view. */ begin(path: readonly SkillCameraKey[], /** Metres the hero may walk from the cast before the camera goes with him. */ slack?: number): number; cancel(token: number): void }
export interface PalmHost extends LabHost { low(): boolean; overlay(o: { draw(r: THREE.WebGLRenderer): void }): () => void; readonly shot: Shot }
