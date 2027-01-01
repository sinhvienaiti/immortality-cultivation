# Lãng khách mũ rơm · 01/01/2027

Mở `tmp/shots/scripture/kiem-khach/go-thu.html` trực tiếp. Gõ một dòng hoặc chọn 45, 80, 130 WPM. Thử **Mistake** giữa đòn, **¼ speed** để soi tay kiếm, **Night** để xem viền. Esc dừng tự gõ.

Giữ năm tờ gốc của mẫu A1, tách thành 22 mảnh đen xám trong `manh/atlas.png`. Khớp và chiều dài xương ở `manh/atlas.json`. Trang thử nhúng cả hai. WebGL dùng một ảnh và một lượt vẽ. Chưa ghép vào game.

## Bốn vòng soi bằng Node

Xem các bảng trong `soi/`, bản cuối mang tiền tố `4-`. Hai bảng đòn xếp theo thứ tự trong `MOVES`, mỗi hàng gồm lấy đà, chạm, đà dư.

1. Chân khuỵu, áo che chân ngồi, mặt choáng sớm. Dời khớp hông, đổi lớp chân, chờ giấy chạm mũ ở 90 ms.
2. Kiếm hạ thấp cong như móc, thế chờ che mắt. Sửa hình chiếu lưỡi và hạ tay khi lấy đà đâm.
3. Dải 24 khung cách nhau 16 ms ở 80 WPM lộ đoạn mực đứt. Chia nhỏ cung theo góc quanh chắn kiếm.
4. Khi xoay, thân bị ép mỏng. Giữ bề ngang, cho áo quét qua vai. Sửa lớp chân lúc đứng dậy. Khi xem chậm vẫn thấy hai dáng chân chồng nhau trong lúc chuyển 120 ms.

## Kết quả

`scripts/scripture/swordsman/check.mjs` chạy chung phép kiểm với Vitest. Node đạt 12 tổ hợp 40/80/130/200 WPM × 4/16/40 ms. Ở 80 WPM, trễ chạm tối đa lần lượt 52/64/80 ms. Ở 130 WPM, tụt tối đa 1,227 nhịp. Bước lớn nhất bằng 1,56 lần hoặc thấp hơn so với đường chuẩn. Sai lệch tư thế dưới 0,001%. Không gặp NaN hay đòn lặp liền nhau. Thiền sau 5,6 giây.

Liên kết Vitest không đọc được trên Windows. Đã mô phỏng nút và bàn phím bằng Node. Chưa xem trong Chrome, chưa kiểm GPU, độ mượt thực tế hay chấm mù.
