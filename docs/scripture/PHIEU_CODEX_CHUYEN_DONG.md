# Phiếu giao Codex · Lãng khách mũ rơm ra đòn theo phím

Giao 01/01/2027, chạy `gpt-6.3-astra` mức high (chủ dự án: "nhớ giao cho codex mức astra 6.3 high để xử lý code và logic đấy"). Làm trọn từ đầu tới cuối, không dừng giữa chừng để hỏi. Thư mục làm việc: gốc worktree. Game: `games/immortality-cultivation` (viết tắt G).

## Chủ dự án muốn
- "tôi cần chuyển động mượt mà, cần vẽ 1 nhân vật 2d và xử lý animation thật tốt chứ k thể chỉ làm mấy độc tác cứng đơ như vậy"
- "bản a1 đi" (`G/tmp/shots/scripture/kiem-khach/ve-1/a1.png`), toàn đen xám. "bây giờ là phải xử lý làm sao animation đẹp và mượt"
- "khi gõ đúng thì kiếm khách thực hiện liên tục các combo, khi gõ sai, kiếm khách sẽ kiểu bị 1 cục gì đó ném vào đầu, làm choáng váng, khi dừng gõ, kiếm khách không thực hiện chém gì, dừng quá lâu, kiếm khách sẽ thực hiện thiền"
- Không rối, thoáng; không màu mè; không nghiêm trang, mà lém.

Đọc trước: `G/docs/scripture/NHAN_VAT_DANG.md`, `.agents/skills/game-character-animation/SKILL.md`.

## Được ghi ở đâu
Chỉ `G/scripts/scripture/swordsman/`, `G/tests/scripture/`, `G/docs/scripture/` và `G/tmp/shots/scripture/kiem-khach/`. Không sửa `src/kit`, không thêm thư viện, không git, không đưa ảnh vào thư mục có git theo dõi. Ghi chú trong mã bằng tiếng Anh, ngắn.
Node: `D:\_tools\node-v24.11.0-win-x64\node.exe`. Chrome và WSL KHÔNG chạy được trong hộp cát của bạn: đừng thử nhiều lần, hãy tự dựng ảnh bằng Node (việc 3).

## Việc 1 · Vẽ mảnh · ĐÃ XONG 01/01/2027
Năm tờ đã vẽ và đã xem từng tờ (5 trên 10 lượt). Không vẽ lại từ đầu; mở xem để đặt khớp. Chỉ vẽ lại một tờ khi có lỗi nặng làm hỏng chuyển động, tối đa 5 lượt còn lại.
Làm theo `G/docs/scripture/PHIEU_VE_MANH_ROI.md` (đã soát), nộp vào `G/tmp/shots/scripture/kiem-khach/manh/`. Mở xem từng tờ. Đủ 10 lượt thì dùng tờ tốt nhất.

## Việc 2 · Tách và gom ảnh
Viết `swordsman/atlas.mjs` (Node thuần, tự đọc và ghi PNG bằng `node:zlib`): tách nền xanh có mép mềm, khử ám xanh, cắt từng mảnh, thu nhỏ còn khoảng 640 px cho cả người, gom vào một ảnh `tmp/…/manh/atlas.png` và `atlas.json` (ô, khớp gắn, chiều dài xương). Khớp gắn đặt tay sau khi nhìn từng mảnh.

## Việc 3 · Bộ dựng hình
`swordsman/motion.js` đã viết sẵn nhưng CHƯA CHẠY LẦN NÀO: tìm và sửa lỗi của nó trước, giữ ý tưởng của nó. Ba lỗi lượt trước đã nghi: chọn combo bằng số ngẫu nhiên không gieo mầm nên không lặp lại được phép kiểm; góc kiếm lệch một vòng khi đổi trạng thái; việc thu kiếm phụ thuộc bước khung hình. Ý tưởng:
- Combo là một đường cong liền qua lấy đà, chạm, đà dư. Mỗi phím đẩy đích đi một nhịp, lò xo tắt dần tới hạn kéo đầu phát theo. Giữa hai phím, người nằm ở thế lấy đà của nhịp sau, nên bấm là bung ngay.
- Hông đi trước, rồi ngực, tay, lưỡi kiếm (`LEAD`). Đổi trạng thái thì phần lệch cũ tan dần, không cắt.
- `chain` trống phím cách thì ra `finish`; từ nghỉ ra đòn bằng `draw` (rút kiếm khỏi vỏ).

Viết tiếp `swordsman/figure.js`: từ một pose ra danh sách tam giác có toạ độ ảnh, KHÔNG phụ thuộc trình duyệt:
- Đơn vị: đầu 100, thân 120, đùi 74, cẳng chân 72, tay trên 74, cẳng tay 72, lưỡi kiếm 170, chuôi 45. Cả người cao khoảng 220 px trên màn.
- Tay, chân, thân, tóc, dây đai, áo choàng là dải lưới bám theo đường cong trơn qua khớp (khuỷu, gối, cột sống), ít nhất 10 đoạn, không gập góc. Gối và khuỷu luôn gập đúng chiều. Chân đặt xuống thì đứng yên; chân đổi chỗ thì nhấc theo cung.
- `f` xoay người: lật toàn thân quanh trục hông. `lg` 1: tay kia nắm thêm chuôi. `sh` 1: lưỡi nằm trong vỏ, chỉ thấy chuôi. `sit`: chân đổi sang mảnh ngồi khoanh chân khi hông xuống thấp, mờ chuyển 120 ms.
- Áo choàng, tóc, dây đai, mũ có quán tính riêng (bước cố định 120 Hz, Verlet có giới hạn góc), không xuyên đất, không nổ khi khung hình dài.
- Mặt: 0 cười nhếch, 1 cười dữ, 2 choáng, 3 nhắm mắt.
- Vệt chém: dải cong theo mũi kiếm trong 130 ms gần nhất, lấy mẫu dày 6 lần mỗi khung, phủ bằng nét cọ vẽ ở tờ 5; chỉ hiện khi kiếm đi nhanh. Không vòng tròn, không phát sáng.
- Cục giấy bay từ sau vào đầu trong 90 ms rồi nảy rơi xuống; mũ bật lên rồi rơi lại. Sai liền: choáng nặng thêm, không ném dồn.
- Viền xám mảnh 1–1,5 px quanh cả bóng người ở nền đêm, để người không chìm.

`swordsman/stage.js`: WebGL thuần, vẽ danh sách tam giác đó, một ảnh, một lượt vẽ. `swordsman/lab.html` cộng `swordsman/build.mjs`: gói ra MỘT tệp `tmp/shots/scripture/kiem-khach/go-thu.html` tự chứa (ảnh dạng data URI), mở thẳng bằng trình duyệt: một dòng chữ tiếng Anh để gõ, nút tự gõ 45, 80, 130 WPM, gõ sai, chậm 1/4, nền đêm. Phông và màu theo `G/src/scripture/ui/style.css`. Nhân vật đứng dưới dòng chữ, không che chữ. `prefers-reduced-motion`: đứng yên.

`swordsman/soi.mjs`: bộ vẽ tam giác bằng Node (lấy mẫu song tuyến, trộn alpha) ra bảng khung hình PNG để bạn TỰ MỞ XEM.

## Việc 4 · Nhìn rồi sửa, ít nhất ba vòng
Mỗi vòng dựng và mở xem: bảng các đòn (lấy đà, chạm, đà dư của từng đòn); dải 24 khung liền nhau 16 ms ở 80 WPM; dải choáng; dải nghỉ rồi thiền; dải rút kiếm. Tìm và sửa: tay dài ngắn bất thường, khớp gãy, tay rời chuôi, chân trượt hoặc xuyên đất, đầu rời cổ, mảnh hở, kiếm đi sai chiều, tư thế khó đọc ở 220 px, hai đòn trông giống nhau, người như rối giấy. Ghi mỗi vòng thấy gì, sửa gì.

## Việc 5 · Kiểm bằng số, `G/tests/scripture/swordsman.test.ts`
Chạy `motion.js` với dãy phím 40, 80, 130, 200 WPM có lỗi và quãng nghỉ, bước 4, 16 và 40 ms:
- không NaN; mọi kênh liên tục: không bước nhảy giữa hai khung 4 ms quá 3 lần bước lớn nhất của đường cong;
- phím tới lúc chạm: 80 WPM dưới 90 ms, 130 WPM đầu phát không tụt quá 1,3 nhịp;
- không đòn nào lặp hai lần liền; cùng dãy phím, khác bước khung thì pose cuối lệch dưới 2 %;
- đúng trạng thái: sai thì choáng, gõ đúng lại là đánh ngay, nghỉ thì thu kiếm, khoảng 5,6 giây thì thiền.
Vitest không chạy được trong hộp cát thì viết thêm `swordsman/check.mjs` chạy cùng các phép kiểm bằng Node, và chạy nó.

## Nộp
`go-thu.html`, các bảng ảnh ở `kiem-khach/soi/`, và `G/docs/scripture/BAO_CAO_CHUYEN_DONG.md` (tiếng Việt, dưới 400 từ): đã làm gì, số đo, lỗi còn lại, việc chưa kiểm được. Nói thật: chưa xem trong Chrome thì ghi là chưa xem.
