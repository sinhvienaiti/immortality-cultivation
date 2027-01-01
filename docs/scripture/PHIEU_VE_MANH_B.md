# Phiếu vẽ 15 · Mảnh rời để dựng rừng thông cổ, phần 2: thêm loài cây và cảnh vật

Dùng công cụ `image_gen`, tối đa 8 lần.
Không dựng VFX: chỉ tranh tĩnh các mảnh cảnh.
Mẫu đã xem: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Không vẽ người: cây, bụi, đá, nấm, nước và cảnh vật.

## Dùng làm gì
Nối tiếp [PHIEU_VE_MANH_A.md](PHIEU_VE_MANH_A.md). Chủ dự án, 01/01/2027: "đa dạng phải đến từ bên trong cùng một khu rừng, nhiều cảnh vật trong khu rừng, nhiều loại cây cối đa dạng về loại và hình dáng". Nhìn bóng đen cũng phải phân biệt được từng loài, mà đứng cạnh nhau vẫn là một khu rừng.

Ảnh đưa vào mỗi lượt: 1 `games/immortality-cultivation/tmp/shots/scripture/rung/rung2-a.png`, lấy nét cọ, sắc than và xanh đêm, độ kỹ; 2 `games/immortality-cultivation/tmp/shots/scripture/rung/manh-a/cay-1.png` nếu đã có, để cùng cỡ và cùng cách cắt.

## Câu chung
> Game art kit in exactly the style of image 1: bold brush-ink outlines, flat layered charcoal and cold blue-grey tones, dim midnight light from the upper left. Separate isolated objects, side view, each complete, none touching another or the picture border, wide empty margins. The background alone is perfectly flat pure green #00C040, no ground line, no shadow, no mist, no text, no person. No green on the objects. Every object clearly different in silhouette.
> THE OBJECTS:

## Sáu tờ, mỗi tờ 1536×1024
1. `cay-3.png` > Four whole trees of four different species in a row, each from its roots up to the top edge, where only the trunk is cut off straight by the border: a gnarled ancient oak with a huge hollow and thick crooked limbs; a pale-barked birch with dark scars, thin and slightly bent; a spiral-twisted juniper; a tree fern with a rough fibrous trunk and wide fronds.
2. `cay-4.png` > Four more, same rule, other silhouettes: a weeping willow with long hanging strands; a broad yew whose trunk splits into three; a lightning-struck fir, charred and split at the top below the border; a strangled trunk wrapped by a thick spiral root.
3. `cay-5.png` > Eight smaller complete trees that do not reach the border, 4 by 2: young spruce, dwarf cypress with flat cloud-like foliage, leafless thorn tree, broken stump with new shoots, leaning dead sapling, twin birches, windswept pine, squat bulbous old tree with a knotted face-like burl.
4. `bui-2.png` > Twelve ground pieces, 4 by 3: shelf fungi on a stump, tall slender mushrooms, flat stacked stones with moss, pointed boulder, ivy-covered rock, reeds, broad-leaf plants, curled fern shoots, pile of fallen branches, root tangle, low berry shrub, nettle-like weeds.
5. `canh-rieng-2.png` > Four scenes: a narrow stream falling over mossy stones; a still dark pool with reeds and a faint moon reflection; a cave mouth in a mossy rock face; an enormous spider web stretched between two bent saplings.
6. `canh-rieng-3.png` > Six objects, 3 by 2: worn stone steps, ring of standing stones, rotten wooden cart, toppled stone guardian statue, gigantic hollow stump, old rope bridge post with a torn rope.

## Tự kiểm
Mỗi mảnh có đủ lề, không dính nhau, lật gương vẫn hợp. Tờ đất: ba dải cùng chiều cao ở hai mép. Hỏng mới vẽ lại. Xong tờ nào lưu ngay. Không sửa ảnh bằng mã.


## Nộp
`games/immortality-cultivation/tmp/shots/scripture/rung/manh-b/`: sáu tệp trên, `<tên>.prompt.txt`, các lần thử, `ABOUT.md` bốn dòng. Báo cáo dưới 120 từ.
