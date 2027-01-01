# Làn A · Chiêu liên hoàn và cách rút ngẫu nhiên

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`, TypeScript strict, không thư viện mới.
Không dựng VFX: làn này chỉ chọn chiêu, phát hình người và đóng gói; vệt là của làn B.

Chủ dự án: "chế thêm ra nhiều chiêu thức liên hoàn… random tung ra để cảm giác không bị lặp đi lặp lại". Làm đúng [CHIEU_LIEN_HOAN.md](CHIEU_LIEN_HOAN.md). Đọc `frames.js`, `motion.js`, [PHIEU_MA_A_HINH_NGUOI.md](PHIEU_MA_A_HINH_NGUOI.md) mục Chuyển động.

Tệp của bạn: `src/scripture/swordsman/{index.ts,frames.js,frames.d.ts,motion.js,motion.d.ts,strings.js,strings.d.ts,stage.js,stage.d.ts}`, `scripts/scripture/swordsman/*` (không phải `vfx/`), `scripts/scripture/companion.mjs`, `src/scripture/ui/companion.ts`, `tests/scripture/{swordsman,companion}.test.ts`, `docs/scripture/BAO_CAO_CHIEU.md`. Làn B chạy cùng lúc trên `vfx/**`; chỉ đọc.

1. `strings.js`: dữ liệu thuần. Mỗi nhát ghi hình chạm, các hình thu, `kind`, độ bước tới. Đủ tám chiêu mới, 14 chiêu ghép, sáu đòn kết. Chiêu thiếu tranh tự rời túi. Người sau thêm một chiêu chỉ cần thêm một dòng.
2. Bộ rút: túi xáo bài, hạt giống theo lượt gõ, đủ các luật không lặp, trọng số theo flow, vừa số chữ còn lại.
3. Phát: phím xuống thì thế chạm hiện trong ≤ 16 ms; hình thu là thế lấy đà của nhát sau, giữ tới phím kế. Nhát của tờ cũ vẫn dùng hình 3 làm lấy đà. Ở 130 WPM mỗi thế chạm vẫn ≥ 1/3 khoảng phím. Thế trên không: mã nâng người theo cung liên tục qua nhiều nhát, ngừng gõ giữa chừng thì rơi xuống mềm rồi về thế thủ, không treo lơ lửng. Lướt: thân tới trước ≤ 90 đơn vị rồi về dần trong các nhát sau.
4. Hình quay lưng, lộn ngược: mốc neo là hông khi trên không, bàn chân trụ khi dưới đất.
5. `pack.mjs`: nhận `bo-3/{lien,thaptu,khi,lon,loc,cam,rut,vu}.png`, đang được vẽ, hiện dần; có tờ nào gói tờ đó; ba trang 4096×2048 nếu cần. Đo mũi kiếm và chắn tay tự động rồi **soi ảnh có chấm từng hình**, sai thì sửa tay trong `frames.meta.json`. Cỡ nón mọi tờ quy về tờ `chem-cheo` (đo bề ngang nón, hiện `nhay`, `dam` nhỏ hơn 7–8 %).
6. Gửi `blow` theo hợp đồng thêm, gồm `kind`, `beat`, `last`.
7. Kiểm: 5.000 phím mô phỏng theo từ thật; báo số chiêu khác nhau trong mỗi 100 phím, khoảng cách nhỏ nhất giữa hai lần ra cùng chiêu, không có hình chạm lặp trong 6 nhát. Bảng khung soi 3× cho mọi chiêu.
8. `lab.html`: ô chọn từng chiêu, nút phát lặp 80 WPM, và chế độ Random.

Để mã chạy được sau mỗi mục, xong mục 1–3 với tranh đang có trước rồi mới tới tranh mới. Báo cáo dưới 250 từ, nói rõ gì chưa kiểm.
