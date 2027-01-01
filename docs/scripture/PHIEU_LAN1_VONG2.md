# Làn 1, vòng 2 · Codex · Sửa bốn điểm sau khi xem trong Chrome

01/01/2027, `gpt-6.3-astra` high. Ranh giới tệp, cách chạy, cách nộp: y như [PHIEU_LAN1_DONG_TAC.md](PHIEU_LAN1_DONG_TAC.md) (đọc lại mục "Ranh giới tệp"). Làn 2 đang chạy cùng lúc. Không đổi mười thế tấn và bước chân: chúng đã tốt, người điều phối đã duyệt.

Xem trước: `G/tmp/shots/scripture/kiem-khach/chrome/go-130.png` và `soi/lan1-5-80.png`.

1. **Kiếm với vệt chém nhìn như cái liềm.** Vệt đang phình to rồi chụm vào đúng mũi kiếm, thành lưỡi liềm gắn đầu gậy. Đúng ra: ở đầu vệt, bề ngang phủ dọc theo lưỡi, từ khoảng 45 % chiều dài lưỡi tới mũi, rộng nhất và đậm nhất ngay tại lưỡi kiếm; từ đó vuốt nhọn và nhạt dần về đuôi. Mép ngoài chạy theo đường mũi kiếm, mép trong thu dần vào mép ngoài. Bỏ nét mảnh đen viền quanh vệt (nhìn như khung dây). Lúc kiếm đã dừng, vệt tan nhanh, không còn bám hình ở thế chạm quá 50 ms.
2. **Lưỡi kiếm lượn sóng, dẹt như gậy.** Phải là katana: sống và lưỡi là hai đường cong trơn nhẹ, một chiều, bề ngang đều rồi vát ở mũi; lưỡi sáng hơn sống, nhìn ra ngay là kim loại ở cỡ nhỏ. Nắn theo trục tranh đang gây gợn: khớp trục bằng đường cong bậc hai, không theo từng hàng điểm ảnh. Tranh gốc ở `manh/ao-kiem.png`. Tranh không đủ tốt thì ghi "Cần tranh", không tự vẽ.
3. **Mặt bị che.** Thế lấy đà của `kesa`, `low`, `drop`, `finish`: ống tay trùm kín mặt. Đưa khuỷu tay ra sau và lên trên vành mũ, hoặc vẽ tay cầm kiếm sau đầu ở thế đó (đổi lớp lúc tay đã khuất, không nhảy). Thế `spin`: áo choàng như lá cờ dán lên mặt; khi xoay phải đọc ra là thấy LƯNG: không thấy mặt, tóc đuôi ngựa và áo choàng ở phía người xem, áo quét vòng từ vai này qua vai kia rồi mặt hiện lại.
4. **Mượt.** Chủ dự án cần "chuyển động mượt mà". Ở 80 WPM người đổi cả thế trong 1–2 khung 16 ms rồi gần như đứng im 4–5 khung, thành giật cục. Giữ cú chém nhanh, nhưng:
   - sau khi chạm, thân không dừng hẳn: trôi tiếp theo quán tính, chậm dần (mũi kiếm còn đi 12–25 đơn vị trong quãng giữ);
   - từ quãng giữ sang lấy đà chiếm ít nhất 55 ms ở 80 WPM, 40 ms ở 130 WPM, vào êm, ra êm; cả người không đổi thế trong một khung;
   - hông, vai, tay, kiếm không bắt đầu và kết thúc cùng lúc: lệch nhau 15–35 ms;
   - áo, tóc, mũ, dây đai luôn còn động khi người đã chậm lại.
   Thêm phép kiểm trong `check.mjs`: ngoài cú chém (từ lúc bung tới lúc chạm), bàn tay không đi quá 34 đơn vị và hông không quá 12 đơn vị trong 16 ms ở 80 WPM; trong quãng giữ, tốc độ mũi kiếm không về 0. Số nào không thể đạt cùng lúc với độ trễ chạm dưới 90 ms thì nêu rõ và chọn số gần nhất.

Ít nhất ba vòng tự xem: dải 24 khung 8 ms ở 80 và 130 WPM, dải xoay, bảng mười đòn. Tiền tố ảnh `v2-`. Chạy lại `build.mjs`. Cập nhật `BAO_CAO_CHUYEN_DONG.md`.
