# Phiếu vẽ 13 · Mảnh rời để dựng rừng thông cổ, phần 1

Dùng công cụ `image_gen`, tối đa 8 lần.
Không dựng VFX: chỉ tranh tĩnh các mảnh cảnh.
Duyệt prompt: PASS (agent Codex, lượt soát riêng, 01/01/2027)
Mẫu đã xem: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Không vẽ người: cây, tán, bụi, đá, đất và cảnh riêng.

## Dùng làm gì
Chủ dự án đã chọn hướng này, 01/01/2027: "hướng 1 khá đẹp, chúng ta nên nhất quán 1 hướng". Mã xếp ngẫu nhiên các mảnh này thành khu rừng chạy mãi không lặp. Ghép lại phải ra đúng không khí của `rung2-a.png`. Mỗi mảnh tách rời, cắt được, lật được, nhìn khác hẳn các mảnh khác.

Ảnh đưa vào mỗi lượt: `games/immortality-cultivation/tmp/shots/scripture/rung/rung2-a.png`, lấy nét cọ, sắc than và xanh đêm, độ kỹ.

## Câu chung
> Match image 1's side view and hand-inked brushwork. Follow the grain with tapered strokes, group needles into overlapping dark fans and reserve fine cool accents for worn ridges, roots and stones. Near-black charcoal shadows, muted midnight blue and slate grey under weak filtered moonlight from above. Keep the light soft enough for horizontal flips. No sky, luminous haze, halos or scenery behind the pieces.
>
> Use an invisible grid, in reading order. One connected cutout per cell, including any grouped objects. Flat pure green #00C040 fills all empty space and open gaps. Keep green out of the artwork, including moss. Leave a clear green margin of at least 6% on each side of each cell except at the edges explicitly named below. No grid lines, labels, people, cast shadows or shared ground. Each silhouette must read differently even in solid black.
>
> THE OBJECTS:

## Năm tờ, mỗi tờ 1536×1024
1. `cay-1.png` > Four equal columns, roots fully visible on the same baseline. Only the main trunks in columns 1, 2 and 4 continue through the top edge, with no visible cut surface. All side branches stay inside. A massive S-curved cedar with sweeping buttress roots and heavy shelves of needles; a straight narrow pine with widely spaced horizontal arms; a dead forked snag with both jagged tips fully visible below the top margin; a sharply leaning conifer with short snapped stubs and hanging ribbons of moss.
2. `cay-2.png` > Four equal columns, roots fully visible on the same baseline. Only the main stems in each column continue through the top edge. Keep all side branches and vines inside. Two parallel pine stems fused at a single saddle-shaped base; a squat, flaring hollow cedar base with a dark recessed cavity and a narrow rising trunk; a slender young pine with low upswept branches; a bowed trunk pulled sideways by thick dead vines looping out in loose arcs.
3. `tan-bui.png` > Two equal-height rows, all pieces fully inset. Top row, five equal cells: separate conifer boughs with a short solid attachment stub inside each cell and trailing moss. Vary the outline: flat shelf, deep drooping fan, forked sweep, steep hooked tip, tiered cascade. Bottom row, six equal cells: a large fern, mushrooms on one log, a mossy boulder, an arched root, a dense low shrub, dead saplings sharing one root.
4. `dat.png` > Three horizontal strips, each 1536 × 256, with four equal 64 px green bands above, between and below. Only these strips run flush to both side edges. Each has the same level 48 px band of worn, cool grey path above 208 px of dark soil in side cutaway. Match the path in image 1, with shallow horizontal brush marks and a crisp running edge. Repeat exactly the same quiet cross-section at all six ends: matching heights, colours and line weights, horizontal grain, no end caps, vertical outlines, gaps or fading. Keep distinctive details away from both ends and below the path: large buried stones in strip one, thick interlacing roots in two, bones, pebbles and a small burrow in three.
5. `canh-rieng.png` > Two columns by two rows, fully inset. A giant fallen trunk propped high on a rock with a clear green passage beneath; a small ruined timber shrine; three crooked grave markers and an embedded old sword joined by one root mat; a broken mossy stone bridge arch. Keep the arch opening green and the masonry and wood as dark as nearby bark.

**Đã có, không vẽ lại:** `cay-1`, `cay-2`, `tan-bui`, `dat`. Chỉ còn `canh-rieng.png`.

## Tự kiểm
- Cắt theo ô, kể cả hai hàng khác số ô của `tan-bui.png`. Rễ, rêu và đầu cành còn nguyên, nền xanh thông qua các khoảng hở. Chỉ thân ở cột 1, 2, 4 của `cay-1.png` và cả bốn cột của `cay-2.png` chạm mép trên.
- So sáu đầu dải đất từ mép đường xuống đáy. Thử đặt sát đủ chín cặp có thứ tự, kể cả tự nối, rồi thử lật ngang. Mặt chạy liền, không bậc, không sọc xanh, không vạch đứng hay đổi sắc ở mối nối.
- Hỏng mới vẽ lại. Xong tờ nào lưu ngay. Không sửa ảnh bằng mã.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/rung/manh-a/`: năm tệp trên, `<tên>.prompt.txt`, các lần thử, `ABOUT.md` bốn dòng. Báo cáo dưới 120 từ.
