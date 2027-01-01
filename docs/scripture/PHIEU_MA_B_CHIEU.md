# Làn B · Vệt cho mọi loại nhát, có kiếm khí

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Bảng pha: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Phân tích tham chiếu: docs/work/tasks/hoi-kiem-v17-light-sword.md
Bảng thành phần: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Skill VFX: `.agents/skills/game-vfx-layered/SKILL.md` (game-vfx-layered), `.agents/skills/game-vfx-production/SKILL.md` (game-vfx-production)
Pha bay: kiếm khí có vỏ lửa ngoài, vệt đuôi dài, lọn gió xoắn ở hai đầu lưỡi, hạt tàn rơi lại, vũng sáng lướt trên đất, chớp phóng lúc rời kiếm

Bảy dáng vệt hiện có **đạt, giữ nguyên hình**. Chủ dự án nay muốn nhiều chiêu liên hoàn, ngẫu nhiên: đọc [CHIEU_LIEN_HOAN.md](CHIEU_LIEN_HOAN.md), nhất là "Vệt theo loại" và "Hợp đồng thêm". Tệp của bạn: như [PHIEU_MA_B_VFX.md](PHIEU_MA_B_VFX.md); làn A chạy cùng lúc, chỉ đọc tệp của họ.

1. Bỏ phụ thuộc tên đòn: dáng vệt suy từ `kind` và `path`, chạy với **bất kỳ** đường kiếm nào. Cung luôn trơn, đầu vệt trùng mũi kiếm ≤ 6 đơn vị, không che mặt người quá 60 ms.
2. `wave`, quan trọng nhất: vệt chém bung theo tay, rồi **lưỡi kiếm khí** tách ra, hình trăng khuyết dày ở giữa, mép trước trắng gắt, thân lửa chảy, đuôi xé thành sợi; bay 420 đơn vị trong khoảng 220 ms, lớn dần 1 → 1,35 rồi tan từ đuôi. Ngang, dọc, hất là ba hướng khác nhau. Hai kiếm khí liền nhau cùng bay được.
3. `ring`: vòng lửa quanh người, nửa sau khuất sau lưng; nhát sau nối vòng trước thành xoắn ốc đi lên.
4. `plunge`: cột lửa dọc theo lưỡi, nứt đất sáng, tia bắn ngược lên. `slam`: như nhảy chém hiện nay. `dash`: vệt dài ngang sau lưng, ba sợi gió. `kick`: cung gió trắng ngắn, ít lửa.
5. Trong một chiêu, `beat` sau lớn hơn beat trước 8 %; `last` có chớp mảnh và thêm tàn lửa. Màu, hoa văn, độ dày mỗi nhát lệch nhẹ theo hạt giống để không nhát nào giống hệt nhát trước.
6. Chém dồn 130 WPM: tối đa ba vệt cùng sống, vệt cũ nhường vệt mới.
7. Kiểm với 200 đường kiếm sinh ngẫu nhiên cho mỗi loại: không gãy góc, không vượt vùng vẽ, không phụ thuộc tốc độ khung. CPU ≤ 1,5 ms.
8. Lab: ô chọn `kind`, dải `#sheet` cho tám loại, nền sáng và đêm.

Để mã chạy được sau mỗi mục. Ba vòng xem dải phóng to, tự chấm từng loại. `BAO_CAO_VFX.md` viết lại gọn dưới 300 từ, nói rõ gì chưa kiểm.
