# Lãng khách mũ rơm · 01/01/2027

Làn 1 · Codex · Phiếu ghi `gpt-6.3-astra` high. Mở `tmp/shots/scripture/kiem-khach/go-thu.html`, thử **Mistake**, **¼ speed**, **Night**. Trong `soi/`, xem `lan1-5-bong.png` và `lan1-5-{45,80,130}.png` (24 khung cách 16 ms).

Theo [bảng mẫu](NHAN_VAT_DANG.md), tách chân như [Shadow Fight 2](https://minireview.io/fighting/shadow-fight-2-special-edition), giữ mảng áo như [Nine Sols](https://news.gamebase.com.tw/news/detail/99397162), nhấn nhịp chạm như [Sekiro](https://www.gcores.com/articles/167891). Lượt này chỉ đọc mô tả ảnh ngoài.

## Mười điểm

1. Đã sửa. Hông dẫn vai, đầu trễ, mũ theo quán tính. Chém xuống đổi độ nghiêng thân từ −21° đến 38°.
2. Đã sửa. Đâm tiến, hất kiếm rút về. Hai chân cách 235 đơn vị khi đâm. Hông lệch tối đa 66/110 rồi về giữa. Đo mỗi 1 ms, chân trụ trượt dưới 0,04 đơn vị (ngưỡng 2), không miễn đòn nào.
3. Đã sửa. Tay sau duỗi thấp từ vai trong ba thế bị chê.
4. Đã dựng mười bóng. Xoay quét áo sang phải, nhảy co chân cao 123 và 176, đá duỗi chân.
5. Đã sửa. Giữ 40–48 ms. Gõ chậm có nhún, thở, rung kiếm. Gõ nhanh rút ngắn lấy đà.
6. Đã sửa. Vệt bám mũi, vuốt đuôi, giới hạn 145°, tan trong 110 ms.
7. Đã nắn lưỡi theo trục tranh, tăng bề dày khoảng 17%.
8. Đã bật mipmap cho ảnh gom 2048², đệm 32 px mỗi bên. Ảnh cũ trong game dùng lấy mẫu gấp đôi.
9. Đã sửa. Giọt rơi tan sau 410 ms, chân loạng choạng, mũ bật lệch rồi tay chỉnh.
10. Đã rút chuyển chân còn 50 ms.

## Năm vòng soi

1. Áo xoè đôi, chân trượt khi choáng → sửa lớp áo và tách chân khỏi quán tính.
2. Kiếm che mặt khi kết → hạ tay.
3. Đổi chân hụt trụ → đặt chân trước khi nhấc chân kia.
4. Còn bóng chân → thu khoảng chồng, nội suy giữa vệt theo quãng đường.
5. Xem lại đứng dậy, bóng và 130 WPM. Không còn bóng chân trong dải.

`check.mjs` đạt 12/12, giữ ngưỡng. Trễ tối đa 80 ms ở 80 WPM. Tụt tối đa 1,257 nhịp ở 130 WPM. Node mô phỏng HTML 500 khung bằng WebGL giả lập. Chưa kiểm Chrome, GPU 1×, Vitest hay chấm mù.

## Cần tranh

Không cần. Dùng lại 22 mảnh A1.
