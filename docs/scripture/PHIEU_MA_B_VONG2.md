# Làn B · vòng 2 · Vệt chém sắc hơn, cảnh bớt rối

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Bảng pha: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Phân tích tham chiếu: docs/work/tasks/hoi-kiem-v17-light-sword.md
Bảng thành phần: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Skill VFX: `.agents/skills/game-vfx-layered/SKILL.md` (game-vfx-layered), `.agents/skills/game-vfx-production/SKILL.md` (game-vfx-production)
Pha bay: vỏ lửa quanh đầu lửa, vệt đuôi dài mềm, lọn gió xoắn, hạt tàn rơi lại, vũng sáng trên đất, chớp phóng lúc thoát đèn

Vòng 1 dừng giữa chừng vì hết hạn mức; mã đã lưu, chạy được trong màn gõ thật. Giữ danh sách tệp và yêu cầu của [PHIEU_MA_B_VFX.md](PHIEU_MA_B_VFX.md). Làn A chạy cùng lúc, không đụng tệp của họ.

Ảnh kèm là dải khung màn gõ thật ở 80 WPM, và một đòn lẻ trong lab. Đạt: đèn, lửa trong đèn, lửa bay vào bình, mực lửa dâng, không che chữ.

## Sửa, theo thứ tự
1. **Vệt chém chưa sắc, hình chính phải hơn hẳn.** Hai đầu đang bị cắt vuông như dải băng; đầu phải nhọn theo mũi kiếm, đuôi tan thành sợi. Mép cắt trắng nóng gần như không thấy: phải là nét sáng nhất khung hình. Thân rộng hơn khoảng một nửa, hoa văn cọ 1 đủ độ nét, không thành vụn nâu như vỏ cây.
2. **Lưu quá lâu thành mảng nâu đen** che đèn và người. Sau 90 ms phần còn lại phải mảnh dần, thành tàn sáng và sợi khói mực nhẹ, hết ở 220 ms; vệt của đòn trước không được đè đòn sau.
3. Vệt hất và chém thấp đang ngắn, cụt: kiểm cung theo `path`, kéo đủ từ thế 2 tới thế 5.
4. **Nửa đèn bay qua mặt kiếm khách.** Văng ra phía phải và xuống, không vào vùng người; vẽ sau lưng nếu phải đi ngang.
5. Đèn kế tiếp trôi vào đè lên đèn vừa vỡ. Chờ hai nửa tách xong mới vào chỗ, hoặc vào từ lệch trên, mà vẫn kịp phím kế.
6. Đòn kết: bốn ngọn lửa chồng nhau lúc mới thoát. Tỏa ra hình quạt rồi mới gom về bình.
7. Hạt trong bình xếp quá đều; hàng chờ lửa đầy ở 130 WPM (hai việc bạn đang làm dở).
8. `vfx.test.ts` hỏng khi chưa có `vfx.json`: thiếu tranh thì bỏ qua đúng phần cần tranh.

Ba vòng xem dải phóng to, nền sáng và nền đêm, tự chấm từng pha. Viết tiếp `BAO_CAO_VFX.md` dưới 250 từ, nói rõ gì chưa kiểm.
