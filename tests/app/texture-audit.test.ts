import { expect, it } from "vitest";
import { DataTexture, HalfFloatType, Mesh, MeshBasicMaterial, Scene, ShaderMaterial, Texture } from "three";
import { textureAudit } from "../../src/app/debug";

it("counts shared sources once and estimates mipmapped maps and half-float uniforms", () => {
  const scene = new Scene();
  const map = new Texture();
  map.image = { width: 12, height: 8, src: "/shared.png" };
  const field = new DataTexture(null, 8, 4);
  field.type = HalfFloatType;
  const first = new Mesh(undefined, new MeshBasicMaterial({ map }));
  first.name = "hero";
  scene.add(first, new Mesh(undefined, [
    new MeshBasicMaterial({ map: map.clone() }),
    new ShaderMaterial({ uniforms: { field: { value: field } } }),
  ]));
  const rows = textureAudit(scene);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ module: "hero", kind: "map", url: "/shared.png", bytes: 512 });
  expect(rows[1]).toMatchObject({ name: "field", kind: "uniform", mipmaps: false, bytes: 256 });
});
