import { expect, it } from "vitest"
// @ts-ignore The same ES module runs standalone in Node.
import { check, checkArt, geometry, randomPaths, overlap, flurry, hasArt, host, pressure } from "../../scripts/scripture/swordsman/vfx/check.mjs"

it("keeps the blade, targets and fire deterministic at three frame rates", () => {
  expect(check()).toHaveLength(12)
})
it("keeps a single flame per hit without a target, including finishers", () => {
  expect(check(null)).toHaveLength(12)
})
it("leaves queue space at 130 WPM even with one-letter words", () => {
  expect(pressure()).toBeLessThan(32)
  for (const hz of [30, 60, 240]) expect(pressure(35 + 1000 / hz)).toBeLessThan(32)
})
it.skipIf(!hasArt("vfx"))("draws with the packed VFX map", checkArt)
it.skipIf(!hasArt("frames"))("follows the packed actor's contact timing", host)
it.skipIf(!hasArt("frames") || !hasArt("vfx"))("locks all seven tips to drawn poses and holds smooth arcs at impact", () => {
  const rows=geometry()
  expect(rows).toHaveLength(7)
  expect(rows.map(({name}: {name:string})=>name).sort()).toEqual(["chem-cheo","dam","hat","ket","nhay","thap","xoay"])
  expect(rows.sort((a:{length:number},b:{length:number})=>b.length-a.length)[0].name).toBe("nhay")
  expect(rows.sort((a:{width:number},b:{width:number})=>b.width-a.width)[0].name).toBe("ket")
})
it("orders delayed hits and melee at 130 WPM at three render rates", flurry)
it("keeps two waves flying and yields the oldest trail on the fourth strike", overlap)
it("checks 200 paths per kind at 30, 60 and 240 Hz", () => {
  expect(randomPaths()).toHaveLength(8)
}, 30000)
