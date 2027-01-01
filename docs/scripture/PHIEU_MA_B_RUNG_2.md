# Làn B · Rừng dựng từ mảnh, chạy mãi không lặp

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Bảng pha: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Phân tích tham chiếu: docs/work/tasks/hoi-kiem-v17-light-sword.md
Bảng thành phần: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Skill VFX: `.agents/skills/game-vfx-layered/SKILL.md` (game-vfx-layered), `.agents/skills/game-vfx-production/SKILL.md` (game-vfx-production)
Pha bay: mảnh vật bay có vỏ sáng ở mép cắt, vệt đuôi ngắn, lọn gió cuốn theo, hạt bụi và hạt giống, bóng lướt trên đất, chớp lúc rời lưỡi kiếm

Chủ dự án, 01/01/2027: "cảnh vật trôi qua dù liên tục nhưng không có cảm giác lặp đi lặp lại". `world/scroll.js` hiện lặp một ảnh rộng một màn hình, **phải thay**. Đọc mục "Chạy lâu mà không thấy lặp" trong [RUNG_CHAY_CHEM.md](RUNG_CHAY_CHEM.md) và làm đủ sáu lớp. **Một khu rừng thông duy nhất**, nhiều loài cây mọc xen nhau, một bảng màu, một ánh sáng. Hai cây cạnh nhau không cùng loài quá 2 lần liền. Giữ `props`, `cut`, `burst` của lượt trước (bị cắt lúc 22:33 vì hết hạn mức; mã sạch kiểu, 179 kiểm đạt). Vật cản và mảnh vỡ đang được vẽ: `rung/vat-a/{vat-1,vat-2,manh-vo}.png`, nền xanh, tách theo vùng liền nhau.

Tệp của bạn: như [PHIEU_MA_B_RUNG.md](PHIEU_MA_B_RUNG.md). Làn A giữ `frames.js`, `motion.js`, `pace.js`, `ui/`; chỉ đọc.

1. `world/forest.js`: thuần, không GL. Hạt giống, quãng đường vào; danh sách mảnh đang thấy ra (mảnh, lớp, x, y, cỡ, lật, nghiêng, sắc). Mỗi lớp một dãy ngẫu nhiên riêng. Sinh trước khung nhìn một màn hình, bỏ sau khi ra khỏi màn hình. Nhảy tới quãng đường bất kỳ cho cùng kết quả.
2. Mảnh và quãng là **dữ liệu**: thêm một cây hay một quãng chỉ thêm dòng. Quãng chỉ là bảng tỉ lệ chọn mảnh.
3. Đóng gói `tmp/shots/scripture/rung/{manh-a,manh-b}/*.png` (đang được vẽ, hiện dần; nền xanh): tách từng mảnh theo vùng liền nhau, khử viền xanh, đo chân mảnh. Cả rừng tối đa hai tấm 4096×4096, nạp xong trước khi bắt đầu gõ.
4. Đất: ba dải nối bất kỳ, hoà 96 đơn vị ở mối nối, đặt bụi hoặc đá che thêm.
5. Chiều sâu bằng màu: mảnh càng xa càng ngả xanh đêm và bớt tương phản. Sau vùng chữ: tối và ít tương phản, chữ trắng đạt tỉ lệ ≥ 7:1, chữ chưa gõ ≥ 4,5:1 tại mọi lúc. Quầng sương sáng đi theo người.
6. Đổi tỉ lệ mảnh êm khi sang quãng khác; trời, sương, đom đóm, mưa bụi; sự kiện 20–40 giây. Sự kiện thiếu tranh thì tắt.
7. Vật cản (`props`) thuộc rừng thông: cỏ, dương xỉ, nấm, bụi, cành khô, rêu rủ, quạ, mộc yêu. Bỏ tre.
8. Chạy phép đo trong thiết kế, in số. Dải 24 màn hình liên tiếp ở `#strip` của lab. Khung ≤ 8,3 ms, CPU cả cảnh ≤ 2 ms, ≤ 16 lệnh vẽ.
9. Sửa nhỏ: mép trước lưỡi kiếm khí trắng gắt hơn; cung đá nâng lên ngang bàn chân.

Chưa có mảnh thì thử bằng bất kỳ ảnh nào trong `vat/`, không vẽ cây bằng mã. Để mã chạy được sau mỗi mục. Báo cáo dưới 300 từ trong `BAO_CAO_RUNG.md`, nói rõ gì chưa kiểm.
