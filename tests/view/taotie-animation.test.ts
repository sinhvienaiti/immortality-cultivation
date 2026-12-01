import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BOSS_ASSETS } from "../../src/content/boss-assets";
import { BossAnimator } from "../../src/view/boss-model";

function fixture() {
  const root = new THREE.Group(), bone = new THREE.Object3D(); bone.name = "body"; root.add(bone);
  root.userData.anim = JSON.stringify({
    Attack_Pull: { events: { windup_end: 1.3, release: 1.5 } },
    Attack_Lob: { events: { windup_end: .9, release: 1.05, release_2: 1.35, release_3: 1.65 } },
    Attack_Beam: { events: { windup_end: .7, release: .82 } },
  });
  const clips = Object.entries({ Idle: 4, Attack_Pull: 4.2, Attack_Lob: 3.8, Attack_Beam: 3.6, Roar: 3.6, "Hit.front": 1.3, Death: 4.4 })
    .map(([name, duration]) => new THREE.AnimationClip(name, duration, [new THREE.NumberKeyframeTrack("body.position[y]", [0, duration], [0, duration])]));
  return { animator: new BossAnimator(root, clips, BOSS_ASSETS.taotie), bone };
}

describe("approved Taotie rig timing", () => {
  it.each([
    ["taotie-van-phe", "Attack_Pull", .357, 1.3, 1.5],
    ["taotie-dong-dien-tran", "Attack_Lob", .276, .9, 1.05],
    ["taotie-phe-hon", "Attack_Beam", .228, .7, .82],
  ] as const)("maps %s and holds the authored windup until the actual sim strike", (def, clip, fraction, windup, release) => {
    expect(BOSS_ASSETS.taotie.attacks?.[def]).toMatchObject({ clip, release: fraction });
    const { animator, bone } = fixture(); animator.attack(2.2, def);
    for (let i = 0; i < 240; i++) animator.update(1 / 60);
    expect(animator.clipName).toBe(clip); expect(animator.clipTime).toBeCloseTo(windup, 5);
    expect(bone.position.y).toBeCloseTo(windup, 5); expect(animator.waitingForStrike).toBe(true);
    expect(animator.takeMarkers()).toEqual([]);
    animator.release("unrelated"); expect(animator.waitingForStrike).toBe(true);
    animator.release(def); expect(animator.clipTime).toBeCloseTo(release, 5);
    expect(animator.takeMarkers()).toEqual(["release"]);
    animator.release(def); expect(animator.takeMarkers()).toEqual([]);
    animator.update(.1); expect(animator.clipTime).toBeCloseTo(release + .1, 5);
    animator.dispose();
  });

  it("emits each lob marker once, keeps a hit additive, and clamps Death permanently", () => {
    const { animator } = fixture(); animator.attack(2.2, "taotie-dong-dien-tran"); animator.update(1);
    animator.release("taotie-dong-dien-tran"); animator.takeMarkers(); animator.hit(); animator.update(.31);
    expect(animator.clipName).toBe("Attack_Lob"); expect(animator.takeMarkers()).toEqual(["release_2"]);
    animator.update(.3); expect(animator.takeMarkers()).toEqual(["release_3"]);
    animator.cancel(); animator.release(); expect(animator.takeMarkers()).toEqual([]);
    animator.roar(); expect(animator.clipName).toBe("Roar");
    animator.die(); for (let i = 0; i < 480; i++) animator.update(1 / 60);
    expect(animator.clipName).toBe("Death"); expect(animator.clipTime).toBeCloseTo(4.4, 5);
    animator.cancel(); animator.attack(1, "taotie-van-phe"); animator.roar(); animator.hit();
    expect(animator.clipName).toBe("Death"); animator.dispose();
  });
});
