import { it } from "vitest"
// @ts-ignore Dùng chung với trình kiểm tra chạy trực tiếp bằng Node.
import { pineSample, palettes, checkScenes } from "../../scripts/scripture/swordsman/world/check-scenes.mjs"

it("giữ nguyên mẫu băm rừng thông", pineSample)
it("đủ tương phản cho chữ trắng và trở về rừng thông khi màn hỏng", palettes)
it("chạy năm phút mỗi màn ở 100 WPM, kể cả khi chỉ còn năm mảnh thấp", checkScenes)
