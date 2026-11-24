import { describe, expect, it } from "vitest";
import type { Projector } from "../../src/app/contracts";
import { protectedFieldRects } from "../../src/ui/coverage";
import { chooseSpot, publishZones } from "../../src/ui/screen-zones";
import { makeWorld } from "../sim/combat-fixture";

const project: Projector = (x, _y, z, out) => { out.x = 400 + x * 10; out.y = 300 + z * 10; out.visible = true; return out; };

describe("survival screen zones", () => {
  it("publishes the hero's moving 3.5 m circle instead of static heart landmarks", () => {
    const { world } = makeWorld({ mode: "survival" });
    const root = {} as HTMLElement;
    const zones = publishZones(root, world.stage, project, { survival: true, hero: { x: 5, z: -6 } });
    expect(zones.lanes).toHaveLength(0);
    expect(zones.slots).toEqual([{ x: 415, y: 205, w: 70, h: 70 }]);
    const stamp = zones.stamp;
    publishZones(root, world.stage, project, { survival: true, hero: { x: 10, z: -6 } });
    expect(zones.stamp).toBe(stamp + 1);
    expect(zones.slots[0]!.x).toBe(465);
    const spots = [{ x: 470, y: 210, w: 40, h: 40 }, { x: 50, y: 50, w: 40, h: 40 }];
    expect(chooseSpot(spots, zones, [], { w: 1000, h: 700 }, 0)).toBe(1);
    expect(protectedFieldRects(world, project, { survival: true, hero: { x: 10, z: -6 } })).toEqual([{ name: "hero", x: 465, y: 205, w: 70, h: 70 }]);
  });

  it("preserves the previous geometry when the optional mode argument is absent", () => {
    const { world } = makeWorld();
    expect(publishZones({} as HTMLElement, world.stage, project).lanes.length).toBeGreaterThan(0);
    const names = protectedFieldRects(world, project).map(rect => rect.name);
    expect(names).toContain("core"); expect(names).toContain("slot-5"); expect(names).not.toContain("hero");
  });
});
