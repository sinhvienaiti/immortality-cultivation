# Làn B · vòng 2 · Vệt chém sắc hơn, cảnh bớt rối

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Bảng pha: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Phân tích tham chiếu: docs/work/tasks/hoi-kiem-v17-light-sword.md
Bảng thành phần: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Skill VFX: `.agents/skills/game-vfx-layered/SKILL.md` (game-vfx-layered), `.agents/skills/game-vfx-production/SKILL.md` (game-vfx-production)
Pha bay: vỏ lửa quanh đầu lửa, vệt đuôi dài mềm, lọn gió xoắn, hạt tàn rơi lại, vũng sáng trên đất, chớp phóng lúc thoát đèn

Vòng 1 dừng giữa chừng vì hết hạn mức; mã đã lưu, chạy được trong màn gõ thật. Giữ danh sách tệp và yêu cầu của [PHIEU_MA_B_VFX.md](PHIEU_MA_B_VFX.md). Làn A chạy cùng lúc, không đụng tệp của họ.

Ảnh kèm là dải khung màn gõ thật ở 80 WPM, và một đòn lẻ trong lab. Đạt: đèn, lửa trong đèn, lửa bay vào bình, mực lửa dâng, không che chữ.

## Ưu tiên
Chủ dự án, 01/01/2027 tối: "chúng ta chỉ cần làm phần hình ảnh animation các dạng chém, còn phần chém gì, hoặc vật chém như nào thì sau làm thêm… sau tôi đổi loại vật chém khác thì phải như nào". Vậy phần I và II là việc chính. Đèn lồng chỉ là vật tạm; phần III làm sau cùng, không trau chuốt đèn.

## I. Vệt chém
1. **Chưa sắc, hình chính phải hơn hẳn.** Hai đầu đang bị cắt vuông như dải băng; đầu phải nhọn theo mũi kiếm, đuôi tan thành sợi. Mép cắt trắng nóng gần như không thấy: phải là nét sáng nhất khung hình. Thân rộng hơn khoảng một nửa, hoa văn cọ 1 đủ độ nét, không thành vụn nâu như vỏ cây.
2. **Lưu quá lâu thành mảng nâu đen** che người. Sau 90 ms phần còn lại phải mảnh dần, thành tàn sáng và sợi khói mực nhẹ, hết ở 220 ms; vệt của đòn trước không được đè đòn sau.
3. Vệt hất và chém thấp đang ngắn, cụt: kiểm cung theo `path`, kéo đủ từ thế 2 tới thế 5. Mỗi dạng chém có dáng vệt riêng, nhận ra được: chéo bổ xuống, hất dựng lên, xoay quét ngang dẹt, thấp là lưỡi sát đất, đâm là mũi xuyên.

## II. Vật chém thay được
4. Mọi thứ riêng của đèn nằm trong một tệp dữ liệu `vfx/target.js`: tên ô tranh nhỏ và lớn, cỡ, chỗ đặt lửa bên trong, màu nhuộm, độ dập dềnh, màu mép vỡ, loại vụn. Phần còn lại không nhắc tới đèn. Đổi vật mới = một tờ tranh cùng bố cục và sửa tệp này.
5. Giá trị `target: null` tắt hẳn vật chém: vẫn có vệt chém, và một ngọn lửa sinh từ điểm chém bay về bình. Lab có ô chọn `Lantern / None`. Bài kiểm có cả hai.
6. `vfx.test.ts` hỏng khi chưa có `vfx.json`: thiếu tranh thì bỏ qua đúng phần cần tranh.

## III. Nếu còn hạn mức
7. Nửa vật vỡ không bay vào vùng người; vật kế tiếp không đè lên vật vừa vỡ; bốn ngọn lửa của đòn kết tỏa hình quạt; hạt trong bình bớt đều; hàng chờ lửa không đầy ở 130 WPM.

Ba vòng xem dải phóng to, nền sáng và nền đêm, tự chấm từng pha. Viết tiếp `BAO_CAO_VFX.md` dưới 250 từ, nói rõ gì chưa kiểm.
