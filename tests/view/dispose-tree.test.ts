import * as THREE from "three";
import { expect, test } from "vitest";
import { disposeTree } from "../../src/view/dispose-tree";

const freed = (t: THREE.EventDispatcher<{ dispose: object }>): (() => boolean) => { let gone = false; t.addEventListener("dispose", () => { gone = true; }); return () => gone; };

test("frees geometry, materials and the textures in maps, uniforms and uniform arrays, nested and hidden", () => {
  const [map, uniform, inArray] = [new THREE.Texture(), new THREE.Texture(), new THREE.Texture()];
  const plain = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map }));
  const shader = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { a: { value: uniform }, b: { value: [inArray] }, c: { value: null } } }));
  shader.visible = false; plain.add(shader);
  const gone = [map, uniform, inArray, plain.geometry, plain.material, shader.geometry, shader.material].map(one => freed(one as never));
  disposeTree([new THREE.Group().add(plain)]);
  expect(gone.map(f => f())).toEqual(Array(7).fill(true));
});

test("leaves the picture of a render target to its target", () => {
  const target = new THREE.WebGLRenderTarget(2, 2), gone = freed(target.texture as never);
  disposeTree([new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { t: { value: target.texture } } }))]);
  expect(gone()).toBe(false);
});

test("frees textures that onBeforeCompile gave a material, as the renderer recorded them", () => {
  const hidden = new THREE.Texture(), material = new THREE.MeshStandardMaterial(), gone = freed(hidden as never);
  disposeTree([new THREE.Mesh(new THREE.BufferGeometry(), material)], [], { get: m => m === material ? { uniforms: { mineral: { value: hidden } } } : undefined });
  expect(gone()).toBe(true);
});
