import { describe, expect, it } from "vitest"
// @ts-ignore Mô-đun vẽ viết bằng JS.
import { castOf, foeKit, trapKit, folkKit, stuff, peopled } from "../../src/scripture/swordsman/world/things.js"
// @ts-ignore
import { Props } from "../../src/scripture/swordsman/world/props.js"
// @ts-ignore
import { Folk } from "../../src/scripture/swordsman/world/folk.js"
// @ts-ignore
import { materials } from "../../src/scripture/swordsman/world/burst.js"
import { PLACES } from "../../src/scripture/store"

type Kit = { id: string; by?: string; m?: string; puff?: string }
type Snare = { set?: string; hidden?: string; sprung: string; burst: string[] }
const base = ["crow", "moth", "bee", "spirit", "log", "vine", "grass", "bush", "fern", "mushroom", "branch", "saplingProp"]
const cell = { x: 0, y: 0, w: 60, h: 60, foot: 1, lip: 0 }
const drawn = (place: string): string[] =>
  castOf(place).flatMap(([, ...rows]: string[]) => rows.flatMap(row => row.split(" "))).filter((id: string) => id !== "-")
const cellsOf = (place: string) => Object.fromEntries([...base, ...drawn(place)].map(id => [id, { ...cell }]))
const places: string[] = [...PLACES]
const streets = ["city", "town", "rice"]

describe("vật cản và người của từng màn", () => {
  it.each(places)("%s: mỗi hình chỉ có một tên", place => {
    const names = drawn(place)
    expect(new Set(names).size).toBe(names.length)
  })

  it.each(places)("%s: đủ vật cản, kẻ cướp có từ hai trò trở lên", place => {
    const kit = foeKit(place, cellsOf(place)) as Kit[]
    expect(kit.length).toBeGreaterThanOrEqual(5)
    expect(new Set(kit.map(s => s.by)).size).toBeGreaterThanOrEqual(2)
  })

  it("vật cản của hai màn bất kỳ phần lớn khác nhau", () => {
    for (const a of places) for (const b of places) {
      if (a >= b) continue
      const ids = new Set((foeKit(a, cellsOf(a)) as Kit[]).map(s => s.id))
      const both = (foeKit(b, cellsOf(b)) as Kit[]).filter(s => ids.has(s.id))
      expect(both.length, `${a} và ${b}`).toBeLessThanOrEqual(3)
    }
  })

  it("vật nào vỡ cũng có mảnh đúng chất liệu", () => {
    const known = new Set<string>()
    for (const place of places) {
      const cells = cellsOf(place)
      for (const s of foeKit(place, cells) as Kit[]) { if (s.m) known.add(s.m); if (s.puff) known.add(s.puff) }
      for (const hidden of [false, true]) for (const t of trapKit(place, hidden, cells) as Snare[]) t.burst.forEach(m => known.add(m))
    }
    for (const s of Object.values(stuff) as Kit[]) known.add(s.m!)
    for (const m of known) expect(materials[m], m).toBeTruthy()
  })

  it.each(places)("%s: ba vật cản liền nhau luôn khác nhau", place => {
    const props = new Props(cellsOf(place), undefined, 5)
    props.settle(place)
    const met: string[] = []
    for (let id = 1; id <= 60; id += 1) {
      props.guide(true, { id, roll: (id * 0.618034) % 1, left: 9 })
      met.push(props.foe.sort.id)
    }
    for (let i = 2; i < met.length; i += 1) expect(new Set(met.slice(i - 2, i + 1)).size).toBe(3)
    expect(new Set(met).size).toBe((foeKit(place, cellsOf(place)) as Kit[]).length)
  })
})

describe("người hai bên đường", () => {
  it("chỉ thành, trấn và thôn có người", () => {
    expect(places.filter(p => peopled(p)).sort()).toEqual([...streets].sort())
  })

  it.each(streets)("%s: không ai gặp lại khi vừa đi qua, và luôn có người trong khung", place => {
    const cells = cellsOf(place), folk = new Folk(cells, 11), seen: string[] = []
    folk.settle(place, 0)
    const add = folk.add.bind(folk)
    folk.add = (at: number) => { add(at); seen.push(folk.crowd.at(-1).who.id) }
    for (let d = 0; d < 60000; d += 10) {
      folk.step(d, 16, d * 1.6, undefined)
      const shown = folk.crowd.filter((p: { at: number }) => p.at - d > -800 && p.at - d < 860)
      expect(shown.length).toBeGreaterThan(0)
      expect(folk.crowd.length).toBeLessThan(24)
    }
    for (let i = 1; i < seen.length; i += 1) expect(seen.slice(Math.max(0, i - 3), i)).not.toContain(seen[i])
    expect(new Set(seen).size).toBe(folkKit(place, cells).who.length)
  })

  it("giật mình khi kẻ cướp lướt qua, rồi trở lại việc", () => {
    const folk = new Folk(cellsOf("city"), 3)
    folk.settle("city", 0)
    folk.step(0, 16, 0, undefined)
    const someone = folk.crowd.find((p: { who: { v?: number } }) => !p.who.v)
    folk.step(0, 16, 100, someone.at - 50)
    expect(someone.mood).toBe(5)
    for (let now = 200; now < 6000; now += 16) folk.step(0, 16, now, undefined)
    expect(someone.mood).toBe(0)
  })
})
