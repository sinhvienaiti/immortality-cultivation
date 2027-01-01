# Phiếu vẽ 15 · Mảnh rời để dựng rừng thông cổ, phần 2: thêm loài cây và cảnh vật

Dùng công cụ `image_gen`, tối đa 8 lần.
Không dựng VFX: chỉ tranh tĩnh các mảnh cảnh.
Duyệt prompt: PASS (agent Codex, lượt soát riêng, 01/01/2027)
Mẫu đã xem: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Không vẽ người: cây, bụi, đá, nấm, nước và cảnh vật.

## Dùng làm gì
Nối tiếp [PHIEU_VE_MANH_A.md](PHIEU_VE_MANH_A.md). Chủ dự án, 01/01/2027: "đa dạng phải đến từ bên trong cùng một khu rừng, nhiều cảnh vật trong khu rừng, nhiều loại cây cối đa dạng về loại và hình dáng". Nhìn bóng đen cũng phải phân biệt được từng loài, mà đứng cạnh nhau vẫn là một khu rừng.

Ảnh đưa vào mỗi lượt: 1 `games/immortality-cultivation/tmp/shots/scripture/rung/rung2-a.png`, lấy nét cọ, sắc than và xanh đêm, độ kỹ; 2 `games/immortality-cultivation/tmp/shots/scripture/rung/manh-a/cay-1.png` nếu đã có, để cùng cỡ và cùng cách cắt.

## Câu chung
> Match image 1's side view and hand-inked brushwork. Follow the grain with tapered strokes, group needles into overlapping dark fans and reserve fine cool accents for worn ridges, roots and stones. Near-black charcoal shadows, muted midnight blue and slate grey under weak filtered moonlight from above. Keep the light soft enough for horizontal flips. No sky, luminous haze, halos or scenery behind the pieces.
>
> Use an invisible grid, in reading order. One connected cutout per cell, including any grouped objects. Flat pure green #00C040 fills all empty space and open gaps. Keep green out of the artwork, including moss. Leave a clear green margin of at least 6% on each side of each cell except at the edges explicitly named below. No grid lines, labels, people, cast shadows or shared ground. Each silhouette must read differently even in solid black.
>
> THE OBJECTS:

## Sáu tờ, mỗi tờ 1536×1024
1. `cay-3.png` > Four equal columns, roots fully visible on the same baseline. Only the main stems in columns 1–3 continue through the top edge. Keep all side limbs inside. A broad old oak with a deep hollow and heavy elbow-shaped limbs; a thin gently bent birch with high, fine forked sprays, dark scars and muted slate bark; a corkscrew juniper with a tight zigzag spine and short alternating tufts; a complete tree fern with a rough column and an umbrella of arching fronds entirely below the top margin.
2. `cay-4.png` > Four equal columns, roots fully visible on the same baseline. Only the main stems in columns 1, 2 and 4 continue through the top edge. Keep all side branches, roots and hanging strands inside. A bowed willow with curtains of long drooping leaves; a broad yew dividing into three upright prongs, the central one tallest, both outer ones ending in dense rounded sprays; a lightning-struck fir with tiered downward arms and both charred splinters fully visible below the top margin; a straight trunk gripped by a single massive spiral root that bulges out in tight coils and forms a high stilt at the base.
3. `cay-5.png` > Four columns by two rows, eight complete small trees, fully inset. A young spruce with a triangular skirt of stepped branches; a dwarf cypress with low flat cloud-shaped pads; a leafless thorn tree with a wide spiky crown; a broken stump sprouting upright shoots; a leaning dead sapling with a single hooked fork; twin birches fanning apart from one base; a windswept pine with a one-sided flag of needles; a squat bulbous old tree with a knotted burl that only suggests a face.
4. `bui-2.png` > Four columns by three rows, fully inset. Shelf fungi on a stump; a tuft of tall slender mushrooms; flat stacked mossy stones; a pointed boulder; an ivy-covered rock; reeds; broad-leaf plants; curled fern shoots; a pile of fallen branches; a root tangle; a low berry shrub; nettle-like weeds. Bind each cluster at its base.
5. `canh-rieng-2.png` > Two columns by two rows, fully inset. Four isolated features with irregular natural edges. A narrow stream falling over mossy stones into a rock basin; a dark reed-fringed pool with a few muted silver ripples; a cave mouth recessed in a mossy crag with a solid ink-dark interior; a large web of distinct opaque blue-grey threads between two bent saplings joined at the roots. Leave the holes in the web green. Keep water contained within its banks.
6. `canh-rieng-3.png` > Three columns by two rows, fully inset. Worn stone steps; a ring of standing stones on a single mossy ledge in side view; a rotten wooden cart; a toppled carved stone guardian beast; a gigantic hollow stump; an old rope bridge post with a torn rope. Use the same cool weathered surfaces as the roots and stones in image 1.

## Tự kiểm
- So bóng đen với cả phần 1. Sồi khuỷu ngang, bạch dương chạc mảnh, bách xoắn gấp khúc, dương xỉ xoè ô, liễu rủ màn, thông đỏ ba chạc, linh sam phân tầng. Đổi màu vỏ hay lật cùng một dáng chưa đủ.
- Chỉ thân cột 1, 2, 3 của `cay-3.png` và cột 1, 2, 4 của `cay-4.png` chạm mép trên. Tán dương xỉ, ngọn linh sam gãy và mọi cây nhỏ còn trọn lề. Cắt từng ô không phạm ô bên. Soi kỹ sợi tơ, cành mảnh, bờ nước và khoảng trống giữa rễ.
- Lật ngang vẫn hợp ánh trăng của mẫu. Hỏng mới vẽ lại. Xong tờ nào lưu ngay. Không sửa ảnh bằng mã.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/rung/manh-b/`: sáu tệp trên, `<tên>.prompt.txt`, các lần thử, `ABOUT.md` bốn dòng. Báo cáo dưới 120 từ.
