# Làn B · Cảnh trôi, vật cản và mảnh vỡ

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Bảng pha: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Phân tích tham chiếu: docs/work/tasks/hoi-kiem-v17-light-sword.md
Bảng thành phần: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Skill VFX: `.agents/skills/game-vfx-layered/SKILL.md` (game-vfx-layered), `.agents/skills/game-vfx-production/SKILL.md` (game-vfx-production)
Pha bay: mảnh vật bay có vỏ sáng ở mép cắt, vệt đuôi ngắn, lọn gió cuốn theo, hạt bụi và hạt giống, bóng lướt trên đất, chớp lúc rời lưỡi kiếm

Đọc [RUNG_CHAY_CHEM.md](RUNG_CHAY_CHEM.md): mục Bổ sung, Lớp cảnh, Trúng đòn theo chất liệu, Hợp đồng. Vệt của lượt trước **đạt kiểm**, giữ nguyên; viết nốt `BAO_CAO_VFX.md` cho phần đó.

Tệp của bạn: `src/scripture/swordsman/vfx/**`, `src/scripture/swordsman/world/**` (mới), `scripts/scripture/swordsman/vfx/**`, `scripts/scripture/swordsman/world/**`, `tests/scripture/{vfx,world}.test.ts`, `docs/scripture/{BAO_CAO_VFX,BAO_CAO_RUNG}.md`. Làn A chạy cùng lúc trên `frames.js`, `motion.js`, `ui/`; chỉ đọc.

Cảnh rừng đang được vẽ và **chủ dự án chưa chọn**, nên lượt này làm máy chạy với ảnh bất kỳ. Không vẽ cây, đất, cỏ bằng mã. Thử bằng `tmp/shots/scripture/kiem-khach/vat/{co,den}.png` và, khi có, `tmp/shots/scripture/rung/rung-*.png`.

1. `world/scroll`: các lớp lặp vô tận theo `travel(px)`, mối nối không lộ, tỉ lệ trôi như bảng; đổi lớp bằng một tệp dữ liệu. Vùng chữ: dao động sáng ≤ 2 % mỗi giây.
2. `world/props`: hàng vật cản. Nhận `aim{kind,lane,eta}`, đặt vật đúng tầng sao cho tới lưỡi kiếm đúng lúc phím tới. Phím sớm hoặc muộn thì bù bằng cách chỉnh êm tốc độ riêng của vật ±25 %, không bao giờ nhảy vị trí; quá xa thì vệt với tới. Hết từ: vật lớn. Vật không bị chém thì cỏ rạp, bụi rung khi người chạy qua.
3. `world/cut`: chẻ **bất kỳ** ảnh nào theo đường kiếm thật (điểm chạm và góc), hai mảnh rời nhau theo pháp tuyến cộng đà của kiếm, xoay, rơi, nảy một lần, nằm lại và trôi về sau. Mép cắt sáng trắng rồi cháy tàn 180 ms. Cắt được lần hai. Tối đa 24 mảnh.
4. `world/burst`: tám chất liệu trong bảng, mỗi loại là một dòng dữ liệu (ảnh hạt, số lượng, hướng, sức cản không khí, trọng lực, xoay, lực gió theo tốc độ chạy). Cỏ: 14–22 lá tung lên theo hướng kiếm rồi chao xuống. Ảnh hạt nào chưa có thì ghi vào `BAO_CAO_RUNG.md`, loại đó tắt, không vẽ thay.
5. `run`: lá và bụi cuốn theo sau, vệt gió từ 90 WPM. `fall`: bụi đất bắn, trượt để lại vệt. `leap`: vòng bụi lúc bật, nứt đất lúc bổ.
6. Lửa vẫn bay về bình. `vfx/target.js` thành một loại vật trong `props`.
7. Cùng hạt giống thì cùng cảnh; không phụ thuộc tốc độ khung; CPU ≤ 2 ms cả vệt lẫn cảnh, khung ≤ 8,3 ms, ≤ 12 lệnh vẽ.
8. Lab riêng `tmp/shots/scripture/rung/rung-thu.html`: thanh WPM, nút ngã, bật, chọn vật, chậm 0,25×, và `#sheet` bốn thời điểm của mỗi chất liệu.

Để mã chạy được sau mỗi mục. Ba vòng tự xem ảnh phóng to, tự chấm. Báo cáo dưới 300 từ, kèm **danh sách ảnh cần vẽ** (tên, cỡ, số biến thể) và nói rõ gì chưa kiểm.
