# Phiếu mã: trò hề trên đường

Chạy `gpt-6.3-astra`, `high`. Một phiếu, xong thì dừng. Tối đa 35 lần gọi công cụ. Không dùng WSL, không chạy tsc, vitest hay git: điều phối chạy.

## Luật
JS thuần như các tệp trong `world/`, chú thích ngắn tiếng Việt như ở đó, không thư viện mới, không vẽ hình bằng mã: chỉ dùng ô tranh sẵn có trong atlas. Đọc `docs/scripture/HAI_HUOC.md` trước.

## Chỉ được sửa
Tạo `src/scripture/swordsman/world/gags.js`, `tests/scripture/gags.test.ts`. Sửa ít nhất: `src/scripture/swordsman/world/{chase,props,folk}.js`, `src/scripture/swordsman/{stage.js,stage.d.ts,index.ts}`. Không đụng `ui/`, `sim/`, `data/`, `things.js`.

## Việc
Lớp `Gags` giữ một trò một lúc, hẹn giờ theo seed: trò đầu sau 12 tới 20 giây chạy, rồi cách nhau 18 tới 32 giây; không bao giờ lặp trò vừa rồi khi còn trò khác. Không bắt đầu khi có vật cản, bẫy hay quà đang tới trong 700 px, khi kẻ cướp ngoài khung, đang ném, đang bị trúng, đang cảnh kết, hay khi người chơi là kẻ cướp (`flee`). Kiếm khách đang ngã hoặc đứng thì hoãn. Chỉ là hình: không đổi `metres`. Giảm chuyển động (`reduced`) thì không có.

1. `bonk`: khi một vật bị ném (`by:"hurl"`) vừa bị chém và tới lượt có trò, một nửa của chính vật đó bay vòng cung ngược lên, rơi trúng đầu kẻ cướp trong khoảng 600 ms, gọi `chase.struck(now)`. Dùng đúng ô tranh và cách cắt nửa đang có.
2. `bees`: ở màn có ô `beeGo1…` hoặc `bee`: ba con ong bay lượn đuổi theo đầu hắn 2,6 giây, hắn dùng bộ hình `thiefLook` và guồng chân nhanh, rồi ong bay lên mất.
3. `angry`: ở màn có người đi đường (`who.v`): một người mới quay mặt theo chiều chạy, đuổi sau hắn bằng chính sáu hình bước với nhịp nhanh gấp ba trong 2,4 giây, chậm dần rồi đứng nhảy tại chỗ hai cái, trôi lại phía sau.
4. `skid`: ngay sau một tràng cười, hắn trượt bằng hình `thiefSkid` 420 ms rồi chạy tiếp như không.
5. `hen`: khi atlas có `general1…general6` (chạy), `generalPeck1`, `generalPeck2`, `generalProud`: gà chạy từ mép trái, vượt kiếm khách, tới sau chân kẻ cướp, mổ một cái (hắn nhảy cẫng 34 px, hình `thiefSkid`), rồi chạy vọt ra mép phải. Chưa có ô tranh thì trò này không có trong túi. Cao 78 px.

Vẽ gà, người đuổi và ong ở lớp giữa dân và hai nhân vật chính, hoặc trước chân nếu cần thấy. Mỗi trò bắt đầu thì báo qua một hàm `onGag(name)` mà `index.ts` cho gắn vào (không bắt buộc), để phần lời thoại nói theo.

Kiểm tra: nhịp và seed, không chồng trò, hoãn khi có từ màu, mỗi trò có lúc kết thúc, thiếu ô tranh thì không vỡ, `flee` không có trò.

## Báo cáo
Dưới 150 từ tiếng Việt: đã làm gì, cách gọi thử từng trò, chỗ cần xem bằng mắt.
