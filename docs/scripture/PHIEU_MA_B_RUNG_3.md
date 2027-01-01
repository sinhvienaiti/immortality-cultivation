# Làn B · Rừng dày hơn, vật cản thật, hết cắt mép

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Bảng pha: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Phân tích tham chiếu: docs/work/tasks/hoi-kiem-v17-light-sword.md
Bảng thành phần: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Skill VFX: `.agents/skills/game-vfx-layered/SKILL.md` (game-vfx-layered), `.agents/skills/game-vfx-production/SKILL.md` (game-vfx-production)
Pha bay: mảnh vật bay có vỏ sáng ở mép cắt, vệt đuôi ngắn, lọn gió cuốn theo, hạt bụi và hạt giống, bóng lướt trên đất, chớp lúc rời lưỡi kiếm

## Luật tiết kiệm hạn mức
Mỗi lần gọi công cụ là gửi lại toàn bộ hội thoại, nên **ít lần gọi, ít chữ in ra**.
- Tối đa 35 lần gọi công cụ. Gộp nhiều lệnh đọc, nhiều chỗ sửa vào một lần. Mỗi lần in dưới 80 dòng.
- Chỉ đọc tệp nêu trong phiếu. Không đọc lại tệp vừa sửa. Xem tối đa 3 ảnh, mỗi ảnh một lần.
- **Không gọi WSL, không xin quyền ngoài sandbox.** Node Windows: `D:\_tools\node-v24.11.0-win-x64\node.exe`. Kiểm kiểu, Vitest, Chrome và việc xem tranh do điều phối làm sau khi bạn xong.
- Xong đúng các mục dưới thì dừng. Báo cáo dưới 120 từ, chỉ trong lời cuối.

## Hiện trạng
`world/forest.js` xếp mảnh ngẫu nhiên, độ trùng cao nhất 22 %. Điều phối đã bỏ dải cây đứng yên đè lên người và lửa trong `scroll.js`; **không đưa lại**.

## Việc
1. Đèn và vật cản bị cắt dọc ở mép phải: `stage.js` đặt viewport hẹp hơn trang quanh người, GL cắt hình ngoài viewport. Cho hình vẽ tới hết mép trang mà không đổi cỡ, không lệch người.
2. Quãng thưa đang trống trơn: thêm một hàng cây rất xa, nhỏ, mờ, dày, trôi 0,05; khoảng hở chỉ thấy rừng xa và sương, không thấy nền phẳng. Hàng xa hiện giữ một nhóm cây tới 8 màn hình liền: tăng tốc trôi lên khoảng 0,16.
3. Gói `rung/vat-a/{vat-1,vat-2,manh-vo}.png` (nếu có) và dùng thay đèn; đèn chỉ còn là vật hiếm. Cỏ, bụi bung lên khi chém; quạ rơi lông, không có máu.
4. Thêm phép đo không thấy được bằng danh sách mảnh: hàm trong lab trả về độ giống của ảnh vẽ ra giữa hai quãng đường, tách vùng giữa và vùng dưới, để điều phối chạy trong Chrome.

Tệp được sửa: `src/scripture/swordsman/{stage.js,vfx/**,world/**}`, `scripts/scripture/swordsman/world/*`, `tests/scripture/world.test.ts`.
