# Làn 1 · Codex · Động tác và hình của kiếm khách đẹp hơn

01/01/2027, `gpt-6.3-astra` high. Làm trọn, không dừng hỏi. G là `games/immortality-cultivation`.

## Ranh giới tệp
- ĐƯỢC ghi: `G/src/scripture/swordsman/{motion,figure,stage}.{js,d.ts}`, `G/scripts/scripture/swordsman/`, `G/tests/scripture/swordsman.test.ts`, `G/tmp/shots/scripture/kiem-khach/`, `G/docs/scripture/BAO_CAO_CHUYEN_DONG.md`.
- CẤM: `G/src/scripture/swordsman/index.ts` (hợp đồng chung, giữ nguyên chữ ký nó đang gọi) và mọi tệp khác. Làn 2 đang chạy cùng lúc ở `G/src/scripture/ui`, `store.ts`. Không git. Không thêm thư viện.
- Cần tranh mới: KHÔNG tự tạo ảnh. Ghi vào báo cáo mục "Cần tranh": mảnh nào, góc nào, vì sao. Người điều phối mở làn ảnh riêng.
- Node: `D:\_tools\node-v24.11.0-win-x64\node.exe`. Chrome và WSL không chạy được trong hộp cát; soi bằng `soi.mjs`.

## Chủ dự án muốn
"tôi cần chuyển động mượt mà… xử lý animation thật tốt chứ k thể chỉ làm mấy độc tác cứng đơ". Nhân vật lém, ngầu, toàn đen xám, không rối.

## Người điều phối đã xem bản trước trong Chrome thật (240 khung/giây, không rớt khung). Sửa hết các điểm sau
Ảnh: `G/tmp/shots/scripture/kiem-khach/chrome/go-130.png`, `go-45.png`, `miss.png`, `night.png`. Mở xem trước.
1. **Thân còn ít vung.** Ngực, đầu, mũ gần như đứng yên, chỉ tay quay. Mỗi đòn cần một đường lực rõ từ gót chân sau tới mũi kiếm: hông dồn trước, vai xoay theo, đầu theo sau. Nhìn bóng đen của từng thế phải đọc ra ngay là đòn gì.
2. **Chân hẹp.** Hai bàn chân chỉ cách nhau khoảng một bàn chân trong gần hết các đòn, trông như đứng yên vẫy kiếm. Mở rộng thế tấn, bước và lướt thật, có đòn trườn tới, có đòn rút về. Người lệch tâm tối đa 110 đơn vị rồi luôn trôi về giữa.
3. **Bàn tay kia lơ lửng sau đầu** ở thế chạm của chém xuống, đâm, chém thấp: chỉ thấy bàn tay, không thấy cánh tay. Đưa tay ra sau thấp và xa thân, hoặc nắm chuôi, hoặc ép vỏ kiếm; luôn thấy tay nối với vai.
4. **Các đòn giống nhau.** Mười đòn cần mười bóng người khác nhau. Xoay người phải thấy lưng hoặc thấy áo choàng quét vòng; nhảy phải rời đất rõ, co chân; đá phải duỗi hết chân.
5. **Nhịp.** Chạm đòn nhanh, rồi dừng một chút ở cuối đòn (40–70 ms gần như lặng) trước khi trôi sang lấy đà. 45 WPM hiện đứng chờ lâu ở một thế gần như bất động: cho thở, gồng, kiếm rung nhẹ, chân nhún. 130 WPM: bỏ bớt lấy đà, nối đòn thành dòng.
6. **Vệt chém.** Đầu và đuôi bị cắt vuông; gãy góc nhọn khi kiếm quét sát đất; cả cung tròn gần kín nhìn như cái vòng. Cần: đầu vệt dính vào mũi kiếm, đuôi vuốt nhọn dần, cung tối đa khoảng 150 độ, không góc gãy, tan trong 110 ms.
7. **Kiếm cong như liềm.** Chỉ cong nhẹ như katana thật, lưỡi dày hơn một chút cho dễ thấy ở cỡ nhỏ.
8. **Viền răng cưa ở màn 1x.** Ảnh gom lớn gấp gần 3 lần cỡ vẽ: thêm mipmap (ảnh cạnh luỹ thừa 2, mép trong suốt đủ rộng để không lem) hoặc cách tương đương.
9. **Choáng.** Giọt mực treo đứng tại chỗ sau khi trúng giấy: cho rơi và tan. Người lảo đảo mạnh hơn, chân loạng choạng bước, mũ bật lên rồi rơi lệch, tay chỉnh lại mũ.
10. Lúc đứng dậy từ thiền, hai dáng chân chồng nhau 120 ms: che bằng vạt áo choàng quét qua, hoặc rút còn 50 ms.

## Cách làm
Mỗi vòng dựng `soi.mjs` rồi TỰ MỞ XEM, ít nhất bốn vòng, ghi thấy gì và sửa gì. Thêm bảng "bóng đen" (tô đen cả người) của mười đòn để chấm điểm 1 và 4, và bảng khung liền nhau ở 45, 80, 130 WPM. `check.mjs` phải đạt: giữ mọi ngưỡng cũ; chỉ được đổi ngưỡng khi điểm 5 buộc phải đổi, và nói rõ. Thêm phép kiểm: bàn chân đang chạm đất không trượt quá 2 đơn vị, trừ đòn lướt có chủ ý.

## Nộp
Chạy lại `build.mjs` ra `go-thu.html`. Cập nhật `BAO_CAO_CHUYEN_DONG.md` (dưới 400 từ): từng điểm 1–10 xong hay chưa, số đo, "Cần tranh", việc chưa kiểm được.
