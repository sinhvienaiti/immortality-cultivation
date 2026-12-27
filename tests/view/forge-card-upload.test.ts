import { BufferAttribute, Group, Texture, Vector3 } from "three";
import { expect, it } from "vitest";
import { StarInst } from "../../src/view/skills/forge/star-ult-cards";

it("streams only packed cards and does not touch GPU versions while empty", () => {
  const cards = new StarInst(new Group(), "test", 512, "normal", [1, 1, 1]);
  const map = new Texture({ width: 1, height: 1 } as HTMLCanvasElement);
  cards.attach(map, { cols: 1, rows: 1, frames: 1, fps: 0 });
  const { instanceMatrix, geometry } = cards.mesh;
  const attrs = [instanceMatrix, geometry.attributes.iData!, geometry.attributes.iTint!] as BufferAttribute[];
  for (const n of [0, 1, 41, 0, 2]) {
    const versions = attrs.map(a => a.version);
    cards.begin();
    cards.ground(new Vector3(), 1, 0);
    for (let j = 0; j < n; j++) cards.ground(new Vector3(j, 0, 1), 1, .5);
    cards.end();
    expect(cards.mesh.count).toBe(n);
    attrs.forEach((a, i) => {
      expect(a.count).toBe(512);
      expect(a.version).toBe(versions[i]! + Number(n > 0));
      expect(a.updateRanges).toEqual(n ? [{ start: 0, count: n * a.itemSize }] : []);
      a.clearUpdateRanges();
    });
  }
  cards.dispose();
  map.dispose();
});
