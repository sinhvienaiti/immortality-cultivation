# Làn B · Codex · VFX: vệt chém, đèn lồng vỡ, lửa bay về bình

01/01/2027, `gpt-6.3-astra` high. Thư mục game: `games/immortality-cultivation` (G). JS có kiểu kèm `.d.ts`, WebGL thuần, không thư viện mới.
Bảng pha: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Phân tích tham chiếu: docs/work/tasks/hoi-kiem-v17-light-sword.md
Bảng thành phần: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Skill VFX: đọc và làm theo `.agents/skills/game-vfx-layered/SKILL.md` (game-vfx-layered), `.agents/skills/game-vfx-production/SKILL.md` (game-vfx-production), `.agents/skills/game-vfx/SKILL.md`
Pha bay: vỏ lửa bao quanh đầu lửa, vệt đuôi lửa dài mềm, lọn gió xoắn, hạt tàn lửa rơi lại, vũng sáng lướt trên đất, chớp phóng lúc thoát khỏi đèn

Đọc `docs/games/OWNER_TASTE.md` mục vệt, kiếm khí, lửa. Lời chủ dự án hôm nay: "vệt chém cần đẹp hơn, nhìn vfx hơn… k thể để mỗi vệt mỏng như vậy… các vfx phải đẹp và đạt chuẩn mượt"; trước đó: vệt phải "được VUNG ra theo tay", "rực lửa", "đậm đặc", "SẮC: mép cắt sáng gắt"; "cong như lưỡi liềm nhìn rất xấu".

## Tệp của làn B (không đụng tệp nào khác của `src/scripture`)
`src/scripture/swordsman/vfx/**` (có `show.js`, `show.d.ts`), `scripts/scripture/swordsman/vfx/**` (`pack.mjs`, `lab.html`, `build.mjs`, `check.mjs`), `tests/scripture/vfx.test.ts`, `docs/scripture/BAO_CAO_VFX.md`; tranh gói ra `public/assets/scripture/swordsman/vfx.{png,json}`, trang thử ra `tmp/shots/scripture/kiem-khach/vfx-thu.html`. Hợp đồng `Show` trong bản thiết kế là cố định.

## Tranh
`G/tmp/shots/scripture/kiem-khach/vat/{den,lua,binh,co}.png`, nền xanh gần #00C040, vật thuần xám, đang được vẽ. Chưa có thì dựng phần vệt chém trước với nét `ink` ở `manh/atlas.{png,json}`, rồi kiểm lại thư mục; đến cuối vẫn thiếu thì nói rõ. Tách nền: `a = 1 − (g−r)/(G−R nền)`, màu = `r/a`. Để dựng thử một mình, trong lab phát `lien-1/chem-cheo.png` làm người và dùng đường mũi kiếm của `lien-1/go-thu-lien.html` (cung qua ba mũi kiếm đã đo).

## Dựng
1. **Vệt chém**, hình chính. Lưới quét giữa đường mũi kiếm và đường giữa lưỡi, lấy mẫu theo thời gian ≥ 240 Hz, lộ dần đúng theo kiếm, không hiện trước kiếm. Rộng nhất 30–40 % chiều dài lưỡi ở sau đầu vệt, vuốt nhọn về đuôi. Năm lớp, cùng một bảng màu theo flow:
   a. thân mực tối đậm đặc phía sau để nổi trên nền sáng;
   b. thân lửa: hoa văn cọ 1 trượt dọc nhanh, bẻ bằng nhiễu, lưỡi lửa mọc về phía trong;
   c. mép cắt ngoài mảnh, trắng nóng, sắc không răng cưa;
   d. 3–5 sợi gió từ hoa văn 2 và 3, lệch nhịp, dài hơn thân;
   e. tia lửa và tàn bắn theo tiếp tuyến, rơi có trọng lực.
   Sáng gắt ≤ 60 ms, rồi xói từ đuôi và từ trong ra 200–280 ms, đổi trắng → vàng → son → khói mực. Đâm: nón xuyên thẳng có gió xoắn, không phải cung. Đòn kết: lớn gấp rưỡi, thêm vệt ngang mảnh 50 ms.
2. **Đèn.** Dòng đèn từ phải, dập dềnh lệch pha, lửa sống bên trong hắt sáng giấy; đèn kế tiếp vào đúng `aim` trước phím kế, nhanh nhất 60 ms mà không nhảy khung. Chém: tách theo góc đòn, hai nửa văng có xoay, mép cháy son lan vào, tan thành tàn ≤ 500 ms. `big`: đèn lớn, `hold` 35 ms.
3. **Lửa bay.** Thoát khỏi đèn, khựng và phồng 70 ms, rồi bay cung mềm qua trên nón tới miệng bình 480–680 ms, tăng tốc về cuối, mỗi ngọn một đường; đuôi mềm theo vận tốc; 8 hình trộn mượt ở 14 hình/s. Đèn lớn: bốn ngọn nối nhau. Gõ nhanh không được thành mớ rối: hạ độ dày của đuôi, không hạ số ngọn.
4. **Bình.** Lửa lỏng dâng theo `fill`, mặt sóng có quán tính, hạt sáng bên trong, ánh kính, viền mực; nuốt lửa thì miệng lóe nhẹ, bụng phồng một nhịp, sóng dội. Đầy: bình rực đều, hơi lửa ở miệng.
5. **Ánh hắt.** Vũng sáng mềm dưới đất theo ngọn lửa, đèn và bình. Không chớp màn hình, không chạm vùng trên y = 640.
6. Nền sáng `#f2f6ff` và nền đêm `#171b33` đều phải rực: trộn thường nhân alpha, không dựa vào cộng sáng.

## Ngân sách
Kho cấp sẵn, không cấp phát mỗi khung, ≤ 12 lượt vẽ, ở 130 WPM CPU ≤ 1,5 ms một khung, tối đa ba đèn vỡ, tám ngọn lửa, 160 hạt. Không phụ thuộc tốc độ khung: 30, 60, 240 Hz ra cùng một hình.

## Tự kiểm, bắt buộc
Lab có 45/80/130 WPM, ¼ speed, tắt bật từng lớp, ba mức flow, đèn lớn, Night. `check.mjs`: vệt không vượt kiếm, không nhảy, tắt hẳn, kho không tràn, hạt giống cố định. Ba vòng: xem dải khung phóng to, chấm từng pha theo bảng pha và theo mục "Cấm", sửa pha yếu nhất. Sau mỗi mục để mã ở trạng thái chạy được. Báo cáo dưới 250 từ: điểm tự chấm từng pha, điều chưa kiểm được (GPU, Chrome do người điều phối chạy).
