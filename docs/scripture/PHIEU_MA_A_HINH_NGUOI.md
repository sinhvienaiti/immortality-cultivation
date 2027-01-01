# Làn A · Codex · Phát hình vẽ liền người thay cho bản ghép mảnh, và ghép vào màn gõ

01/01/2027, `gpt-6.3-astra` high. Thư mục game: `games/immortality-cultivation` (G). TypeScript strict, WebGL thuần, không thư viện mới.
Không dựng VFX: làn này chỉ phát hình người, ghép trang và đóng gói; vệt chém, đèn, lửa, bình là của làn B.

Đọc trước: [THIET_KE_DEN_LINH_HOA.md](THIET_KE_DEN_LINH_HOA.md) (cả hợp đồng hai làn), [BAO_CAO_GHEP.md](BAO_CAO_GHEP.md), skill `.agents/skills/game-character-animation/SKILL.md`.
Chủ dự án chê bản cũ: "như kiểu đang ghép các tứ chi chứ k phải là hình ảnh mượt, lúc chém nhiều khi tứ chi còn bị lệch". Ông duyệt tờ vẽ liền người.

## Tệp của làn A (làn B không đụng; bạn không đụng tệp làn B: `src/scripture/swordsman/vfx/**`, `scripts/scripture/swordsman/vfx/**`, `tests/scripture/vfx.test.ts`)
`src/scripture/swordsman/{index.ts,frames.js,frames.d.ts,motion.js,motion.d.ts,stage.js,stage.d.ts}`, `src/scripture/ui/{companion.ts,style.css,page.ts}` (chỉ phần kiếm khách), `scripts/scripture/swordsman/*.mjs, lab.html`, `scripts/scripture/companion.mjs`, `tests/scripture/{swordsman,companion}.test.ts`, `docs/scripture/BAO_CAO_HINH_NGUOI.md`. Bỏ `figure.js`, `figure.d.ts` khi không còn ai dùng (git còn giữ).

## Tranh
- `G/tmp/shots/scripture/kiem-khach/lien-1/chem-cheo.png` có sẵn. `bo-2/{hat,dam,xoay,thap,nhay,ket,choang,thien}.png` đang được vẽ, sẽ xuất hiện dần: mã phải chạy với bất kỳ tập con nào, chỉ dùng đòn đã có.
- Tờ 1536×1024, 3×2 ô 512, nền xanh gần #00C040, người thuần xám. Tách nền chính xác: `a = 1 − (g−r)/(G−R nền)`, màu = `r/a`, kẹp 0–255; không viền xanh, không mất nét mảnh. Xem mẫu chạy được ở `lien-1/go-thu-lien.html`.
- `scripts/scripture/swordsman/pack.mjs`: cắt sát, chừa 4 px, gói vào một hoặc hai trang ≤ 4096×2048 có mipmap, ra `public/assets/scripture/swordsman/frames.{png,json}`. Với mỗi hình ghi: ô, **bàn chân trụ** (tâm và đáy, đo từ ảnh), **mũi kiếm và chắn tay** (đo từ ảnh; khung `khung-2/<tên><n>.json` và `.draw` là chỗ bắt đầu, tìm điểm sáng xa nhất theo hướng kiếm rồi tự kiểm bằng ảnh có chấm đè), cờ trên không. Chỉnh được bằng tay trong `frames.meta.json` để trong `scripts/`.

## Chuyển động
1. Một phím đúng = một đòn: khung đầu sau phím là thế vung (hình 3) chậm nhất một khung hình; chạm (hình 4) ≤ 50 ms; theo đà, thu, rồi **lấy đà của đòn kế tiếp** và nằm đó chờ. Thứ tự đòn nối được bằng thế: đòn kết thấp (chém chéo, đâm, chém thấp, nhảy) nối vào hất; đòn kết cao (hất) nối vào chém chéo, thấp, kết. Không lặp hai lần liền; có hạt giống cố định. Hết từ: đòn kết.
2. Nhịp theo khoảng phím: 45, 80, 130 WPM và dồn 60 ms đều rõ thế chạm (≥ 1/3 khoảng phím); phím tới sớm thì bỏ hình thu, không xếp hàng trễ.
3. **Mượt mà không làm nhòe người:** giữa hai hình vẽ, không trộn mờ hai dáng. Dùng dịch thân theo đường cong (chân trụ đứng yên tuyệt đối, sai ≤ 1 px), co giãn ≤ 4 % quanh bàn chân ở lúc bung và lúc chạm, và dư ảnh mờ của hình trước ≤ 2 khung, tối đa 25 %, nằm sau người. Đang nghỉ: thở nhẹ 0,6 %, không đứng chết. Nhảy: mã nâng người theo parabol, hình trên không lấy mốc hông.
4. Sai: cục giấy (lấy từ atlas cũ `manh/atlas.png`, ô `paper`) trúng đầu rồi tờ `choang`. Ngừng khoảng 5,6 s: tờ `thien`, hai hình 4–5 thở luân phiên bằng dịch thân và trộn chậm ≥ 900 ms. Phím tiếp theo thì bật dậy vào đòn trong ≤ 120 ms.
5. Nền đêm: viền sáng mảnh quanh người như cũ.

## Giao diện
- `index.ts` giữ `swordsman(...)`, `key(wordEnd)`, `miss()`, `frame`, `still`; thêm `word(left)` (số chữ còn lại của từ, kể cả dấu kết) và `energy(fill, flow)`. Nạp `vfx/show.js` bằng import động: thiếu tệp hoặc thiếu tranh thì người vẫn chạy. Gửi cho nó `aim`, `strike` với đường mũi kiếm thật nội suy theo cung từ số đo, `miss`, `rest`, `energy`, và tôn trọng `hold`.
- Canvas rộng ra 1600 × 680 đơn vị, cao như hiện nay, hẹp màn thì thu đều; không đẩy chữ, không che dòng nghĩa. `companion.ts` tính `word`, `fill` = phần lượt đã xong, `flow` từ trạng thái engine, chỉ đọc.
- Giảm chuyển động: hình thủ tĩnh, vẽ một lần.

## Tự kiểm, bắt buộc
Sửa `check.mjs`: có đủ hình cho mọi trạng thái, trễ, chân trụ, không đứng hình khi gõ, tái lập được, chạy khi thiếu tranh. `lab.html` và `build.mjs` cho trang `go-thu.html` có 45/80/130, ¼ speed, Mistake, Word end, Rest, Night. **Xem ảnh phóng to 3 lần của từng thế và từng chỗ nối đòn** (lần trước lỗi lọt vì chỉ xem ảnh nhỏ); ghi vào báo cáo thế nào còn xấu. Sau mỗi mục để mã ở trạng thái chạy được. Báo cáo dưới 250 từ, nói rõ gì chưa kiểm được.
