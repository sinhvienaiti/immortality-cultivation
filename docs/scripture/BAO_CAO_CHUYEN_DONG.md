# Lãng khách mũ rơm · 01/01/2027

Làn 1, vòng 4 · Codex · Phiếu ghi `gpt-6.3-astra` high. Đã dựng lại `tmp/shots/scripture/kiem-khach/go-thu.html`. Chrome 1280×800 đổi sáng → **Night** → sáng, nền khớp `.sa` từ trên xuống dưới.
Xoay đổi mặt và lưng khi thân hẹp nhất, không trộn mờ. Đã soi `soi/v4-xoay.png` và `soi/v4-xoay-130.png` ở 80 và 130 WPM.
`check.mjs` đạt 12/12 cả khi có và giả thiếu atlas. Khi thiếu, chỉ bỏ qua `checkTurnAndHem`, vẫn đo nhịp với số đo xương từ `atlas.mjs`.

Theo [bảng mẫu](NHAN_VAT_DANG.md), giữ bóng dễ đọc như Shadow Fight 2 và mảng áo rõ như Nine Sols. Lượt này xem ảnh A1 và dải Chrome cũ, chưa mở được ảnh game ngoài.

## Mười điểm

1. Giữ hông dẫn vai. Khi lấy đà, hông, vai, tay và kiếm khởi động lệch lần lượt 0, 5, 11, 17 ms.
2. Giữ bước chân. Chân trụ trượt tối đa 0,043/2 đơn vị, hông lệch 62/110.
3. Giữ tay sau nối vai, tay kiếm khuất sau đầu khi giơ cao.
4. Giữ mười thế. Xoay thấy lưng và đuôi tóc, áo quét qua rồi mặt hiện lại. Thế thấp gập vạt áo và dây đai ra sau.
5. Đã sửa nhịp. 80 WPM giữ 40–42 ms, lấy đà 60 ms. Riêng 130 WPM sau phím đầu, đổi ngưỡng giữ trong `cadence` vì 92,3 ms chỉ đủ chém 31,4, giữ 20,9 và lấy đà 40 ms. Giữ 40 ms sẽ ép cú chém vào 12,3 ms.
6. Đầu vệt phủ 22% từ mũi, nở nhẹ rồi thu, nhạt dần phía thân, tan trong 46 ms.
7. Giữ katana sáng, trục bậc hai, vát mũi.
8. Giữ mipmap 2048².
9. Giữ mũ bật lệch, giọt rơi tan.
10. Giữ chuyển chân thiền 50 ms.

## Bốn vòng tự soi

Mỗi vòng xem dải 24 khung cách 8 ms ở 80 và 130 WPM, xoay và mười đòn.

- `v2-2` hết mảng tam giác, áo còn bẹt.
- `v2-3` áo thoát đất, dây đai còn chạm.
- `v2-4` thấy lưng rõ, vệt thấp mất sớm khi thu tay.
- `v2-5` giữ cung lúc chạm, vệt tan đều.

80 WPM trễ tối đa 80 ms. Ngoài cú chém, mỗi 16 ms tay đi tối đa 31,24/34, hông 8,06/12. Mũi trôi 12,44–17,90 đơn vị, không dừng khi giữ.

## Cần tranh

Không cần. Dùng lại A1.

## Người điều phối kiểm · 01/01/2027, 20:00

Chrome thật, 45/80/130 WPM: trung vị 4,2 ms, khung chậm nhất 4,4 ms. Vitest 135/135, `tsc` sạch, vẫn đạt khi thiếu `atlas.json`. Trong màn gõ `companion.mjs` 18/18. Chưa chấm mù, chờ chủ dự án gõ thử.
