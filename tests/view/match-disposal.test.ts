import "../ui/card-manifest-fetch";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { World } from "../../src/content/types";
import { createHud } from "../../src/ui/hud";
import { createResults } from "../../src/ui/results";
import { MirrorView } from "../../src/view/skills/forge/mirror-view";
import type { SkillViewHost } from "../../src/view/skills/skill-views";
import { TestDocument, TestNode } from "../ui/word-fx-dom";

it("releases mirror bone textures and materials once without disposing the hero's assets", () => {
  const layer = new THREE.Group(), body = new THREE.Group();
  const map = new THREE.Texture(), geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshStandardMaterial({ map });
  const skeleton = new THREE.Skeleton([new THREE.Bone()]);
  skeleton.computeBoneTexture();
  const shared = vi.fn();
  for (const item of [map, geometry, material, skeleton.boneTexture!]) item.addEventListener("dispose", shared);
  for (let i = 0; i < 2; i++) {
    const hero = new THREE.SkinnedMesh(geometry, material);
    hero.bind(skeleton);
    body.add(hero);
  }
  const view = new MirrorView({
    layer, camera: new THREE.PerspectiveCamera(), hero: () => body, reduced: () => false,
    stage: { mount() {}, unmount() {}, dim: { drop() {} } }, warm: async () => {},
  } as unknown as SkillViewHost);
  view.frame({} as World, {} as FrameInfo);
  const clones = layer.getObjectByName("mirror-bodies")!.children as THREE.SkinnedMesh[];
  const materials = new Set(clones.map(m => m.material as THREE.ShaderMaterial));
  const bones = clones.map(m => m.skeleton.boneTexture!);
  expect(bones.length).toBeGreaterThan(0);
  expect(materials.size * 2).toBe(bones.length);
  const released = [...materials, ...bones].map(item => {
    const onDispose = vi.fn();
    item.addEventListener("dispose", onDispose);
    return onDispose;
  });
  view.clear();
  expect(released.every(fn => !fn.mock.calls.length)).toBe(true);
  view.dispose();
  view.dispose();
  expect(shared).not.toHaveBeenCalled();
  expect(released.map(fn => fn.mock.calls.length)).toEqual(released.map(() => 1));
});

class NodeWithReplace extends TestNode {
  replaceWith(node: TestNode): void {
    const parent = this.parent!;
    this.remove();
    parent.append(node);
  }
}

class MatchDocument extends TestDocument {
  readonly body = new TestNode(this, "body");
  readonly images: TestNode[] = [];
  override createElement(tag: string): TestNode {
    const node = new NodeWithReplace(this, tag);
    if (tag === "img") this.images.push(node);
    return node;
  }
}

it("removes only the disposed HUD's health vignette from the document", () => {
  const doc = new MatchDocument();
  const mount = () => createHud(new TestNode(doc, "main") as unknown as HTMLElement, 0);
  const first = mount(), next = mount();
  const vignettes = () => doc.body.all(n => n.className.includes("ic-hpfire-vignette"));
  expect(vignettes()).toHaveLength(2);
  const current = vignettes()[1];
  first.dispose();
  expect(vignettes()).toEqual([current]);
  next.dispose();
  expect(vignettes()).toHaveLength(0);
});

it("leaves no rank image behind when the player never wins", () => {
  const doc = new MatchDocument();
  const host = new TestNode(doc, "main");
  const results = createResults(host as unknown as HTMLElement);
  // Rank marks are ink spans mounted on a win; a loss must leave no detached image behind.
  expect(doc.images.filter(node => node.className.includes("lotus"))).toHaveLength(0);
  expect(host.children.length).toBeGreaterThan(0);
  results.dispose();
  expect(host.children).toHaveLength(0);
});
