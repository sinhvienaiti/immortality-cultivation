import { expect, it } from "vitest"
// @ts-ignore Mô-đun vẽ viết bằng JS.
import { Props } from "../../src/scripture/swordsman/world/props.js"
// @ts-ignore Dùng chung với trình kiểm tra chạy trực tiếp bằng Node.
import { pineSample, palettes, checkScenes } from "../../scripts/scripture/swordsman/world/check-scenes.mjs"

it("giữ nguyên mẫu băm rừng thông", pineSample)
it("đủ tương phản cho chữ trắng và trở về rừng thông khi màn hỏng", palettes)
it("chạy năm phút mỗi màn ở 100 WPM, kể cả khi chỉ còn năm mảnh thấp", checkScenes)

it("vật trên đường thuộc về màn đang chạy", () => {
  const names = ["grass", "bush", "fern", "mushroom", "branch", "saplingProp", "crow", "moth", "vine", "spirit", "lamp", "big"]
  const cells = Object.fromEntries(names.map(name => [name, { x: 0, y: 0, w: 60, h: 60, foot: 1, lip: 0 }]))
  const met = (place: string) => {
    const props = new Props(cells, undefined, 7)
    props.guide(true, null)
    props.settle(place)
    const kinds = new Set<string>()
    for (let at = 0; at < 60000; at += 400) {
      props.travel(at)
      for (const item of props.items as { kind: string }[]) kinds.add(item.kind)
    }
    return kinds
  }
  expect([...met("palace")].sort()).toEqual(["bush", "lantern", "saplingProp"])
  expect(met("wisteria").has("lantern")).toBe(true)
  expect(met("pine").has("lantern")).toBe(false)
  expect(met("pine").has("vine")).toBe(true)
})
