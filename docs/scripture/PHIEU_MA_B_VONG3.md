# Làn B · vòng 3 · Bốn dạng vệt còn lại đạt bằng chém chéo

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Bảng pha: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Phân tích tham chiếu: docs/work/tasks/hoi-kiem-v17-light-sword.md
Bảng thành phần: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Skill VFX: `.agents/skills/game-vfx-layered/SKILL.md` (game-vfx-layered), `.agents/skills/game-vfx-production/SKILL.md` (game-vfx-production)
Pha bay: vỏ lửa quanh đầu lửa, vệt đuôi dài mềm, lọn gió xoắn, hạt tàn rơi lại, vũng sáng trên đất, chớp phóng lúc thoát

Ảnh kèm 1: năm dạng ở 12, 32, 78, 137 ms trên GPU thật, hàng từ trên: chéo, đâm, thấp, hất, xoay. Ảnh kèm 2: hai tờ nhảy chém và đòn kết vừa vẽ. Chém chéo (hàng 1) **đạt, không đổi**; các dạng khác phải ngang nó. Chỉ sửa tệp của làn B; làn A đang chạy, chỉ đọc tệp của họ.

1. **Vệt phải dính lưỡi kiếm.** Ở mọi thời điểm trước lúc chạm, đầu nhọn của vệt trùng mũi kiếm đang vẽ (sai ≤ 6 đơn vị). Hiện hàng thấp và xoay: kiếm ở một chỗ, vệt ở chỗ khác, rồi vệt tụt xuống sau khi chạm. Sau chạm, vệt đứng yên rồi tan, không trôi.
2. **Hất (hàng 4)** bị gãy góc ở giữa. Làm cung trơn liên tục từ thấp trước gối lên quá nón, không có góc.
3. **Xoay (hàng 5)**: quét ngang dẹt ngang tầm tay, nửa sau đi khuất sau lưng người, nửa trước đi trước ngực; không nằm chéo qua ống chân.
4. **Đâm (hàng 2)** quá nhỏ: mũi xuyên dài gấp đôi lưỡi kiếm, lao quá mũi kiếm, lõi trắng, hai vòng gió xoắn bung ngược lại. Phải ngang sức với chém chéo.
5. **Thấp (hàng 3)**: lưỡi lửa dài sát đất vượt ra trước mũi kiếm, cày tia và bụi trên đất, không nằm trên chân người.
6. Thêm dáng vệt cho `nhay` (bổ dọc từ trên cao, dài nhất, đập đất có vòng bụi) và `ket` (lớn nhất).
7. Kiểm tự động: khoảng cách đầu vệt tới mũi kiếm ở mọi dạng, và độ gãy góc của cung.

Ba vòng xem dải phóng to cả năm dạng cộng hai dạng mới, nền sáng và đêm. Viết tiếp `BAO_CAO_VFX.md`, thay phần cũ không còn đúng, tổng dưới 300 từ.
