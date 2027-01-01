# Làn logic · Nhiều màn cho cuộc đuổi, phần 1

02/01/2027, 2h48. `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Không dựng VFX: chỉ mở phần dựng cảnh từ một khu rừng thành nhiều màn, dùng tranh tĩnh.

## Luật tiết kiệm hạn mức
- Tối đa 35 lần gọi công cụ. Gộp đọc và sửa. Mỗi lần in dưới 80 dòng. Không đọc lại tệp vừa sửa.
- **Không gọi WSL, không xin quyền ngoài sandbox, không commit.** Node Windows: `D:\_tools\node-v24.11.0-win-x64\node.exe`. Kiểu, Vitest, Chrome do điều phối chạy sau.
- Xong các mục dưới thì dừng. Báo cáo dưới 120 từ.

## Chỉ được sửa
`src/scripture/swordsman/world/{forest,layers,scroll}.js`, tệp mới `src/scripture/swordsman/world/scenes.js`, `scripts/scripture/swordsman/world/{pack,build}.mjs`, tệp mới `scripts/scripture/swordsman/world/check-scenes.mjs`, `tests/scripture/scenes.test.ts`.
Điều phối đang sửa các tệp khác cùng lúc (`frames, props, chase, show, index.ts, engine, ui`): **không đụng**.

## Hiện trạng
`Forest(seed, cells)` rải mảnh theo `tracks`, lấy mảnh từ `forestParts` (`layers.js`). `Scroll(gl, images, {cells, seed, inset})` vẽ; màu sương, nền, lúc mờ sau chữ đang viết cứng. `pack.mjs` gói vật của đường chạy và mảnh rừng vào `world.json`, `world.png`, `world-2.png`.

## Việc
1. `scenes.js`: `export const scenes=[{id, sheets, borrow, stretches, seam, look, weather}]`, cùng `sceneOf(id)` (id lạ thì trả màn đầu).
   - `pine` là rừng hiện tại. Kết quả của nó phải **y hệt từng số** so với trước.
   - Ba màn mới, tờ tranh ở `canh/<id>/<tờ>` (cùng gốc `tmp/shots/scripture/rung/`), tên mảnh / loài như dưới. `borrow` là mảnh của `pine` dùng lại.
   - `wisteria`, mộng mơ: `cao-1` `wist1/wisteria wist2/wisteria plum1/plum plum2/plum`; `cao-2` `maple/maple willowP/willow pagoda/tower lampTree/wisteria`; `thap` hai hàng năm: `peony/flower azalea/flower irisP/flower lotusP/flower lanternP/lamp` rồi `rockery/rock bonsai/rock basin/rock bambooFence/root mossRock/log`; `tan` `droop1 droop2 droop3 droop4` (nhóm crown); `dat` ba dải; `rieng` `moonGate moonBridge` rồi `pavilion koiPond`. Borrow: `birch boulder blades curls low stones`.
   - `palace`, sang trọng: `cao-1` `pillar1/pillar pillar2/pillar tower1/tower gateP/tower`; `cao-2` `magnolia/tree goldPine/tree screenTall/silk bannerTall/silk`; `thap` `vase/rich peonyPot/rich crane/rich censer/rich stoneLamp/lamp` rồi `balustrade/rock lionStone/rock drum/rock coral/root chest/log`; `tan` `eave1 eave2 silkTop lanternRow`; `dat`; `rieng` `throneHall dragonWall` rồi `lotusPond palanquin`. Không borrow.
   - `ghost`, u ám: `cao-1` `hut1/house hut2/house deadWillow/dead hangTree/dead`; `cao-2` `gateSpirit/gate watchTower/house bentPine/pine coffinTree/dead`; `thap` `graveLean/grave talisman/grave urns/grave boneLamp/lamp reedsG/leaf` rồi `wellG/rock cartG/rock fenceG/root stumpG/log mudRock/rock`; `tan` `web1 cloth1 roots1 talismans1`; `dat`; `rieng` `shrineG wreckBoat` rồi `wellYard bridgeG`. Borrow: `snag struck willow dead thorn graves pool web`.
   - Chiều cao theo nhóm như `forestParts` (cây 1080, tán 270, cảnh riêng 310, đất 172, thấp 122), cho phép khai riêng từng mảnh.
2. `new Forest(seed, cells, scene)`, mặc định `pine`. Luật vá mối nối đất (`seam`) theo màn: màn chỉ có 5–10 mảnh thấp vẫn che đủ mọi mối nối và hàng thấp vẫn có cây, không để trống quá một màn hình. Màn ít mảnh thì được lặp lại sớm hơn, nhưng hai màn hình cách nhau dưới 30 giây không quá 45 % mảnh giống nhau.
3. `look`: `clear, fog, glint, wash, calm` (màu) và `moon, mist, tint`; đưa vào `Scroll` bằng uniform, `pine` giữ đúng số cũ. Gợi ý: `wisteria` tím lam và hồng khói; `palace` lam đêm với ánh vàng ấm; `ghost` lục xám lạnh, sương dày. Chữ trắng trên vùng `calm` phải ≥ 7:1 ở mọi màn: viết hàm tính và kiểm.
4. `weather` theo màn: tỉ lệ đom đóm, mưa, và một thứ rơi (`petal` cho wisteria, `leaf` cho pine, `ember` cho palace, không có cho ghost) chỉ dùng ô tranh có trong `cells`; thiếu thì thôi.
5. `pack.mjs` thêm `packScene(dir, map, scene)`; `build.mjs --public` ghi thêm `scene-<id>.json` (`{layout:{cells}, images:{sheet0, sheet1?}}`) và `scene-<id>.png`, `-2.png` cho màn đủ tranh. Màn thiếu bất kỳ tờ `cao-1`, `thap` hay `dat` thì bỏ cả màn và in tên. Tối đa hai trang 4096 một màn. Mỗi trang màn mới phải có đủ ô chung mà `Scroll` dùng (`sky, mist, moon, ember, spark, leaf, crow, crow2`): chép từ `vfx.png` như màn đầu.
   `world.json` thêm `scenes: [id đã gói]`.
6. `check-scenes.mjs` (chạy được bằng Node) và `scenes.test.ts`: `pine` không đổi so với mẫu băm ghi trước khi sửa; mỗi màn mới với ô giả chạy 5 phút ở 100 WPM không hở nền, đúng mức lặp, cùng hạt giống ra cùng cảnh; màn hỏng rơi về `pine`.

Mã theo kiểu sẵn có: gọn, chú thích tiếng Việt ngắn, không thêm thư viện.
