# Phiếu vẽ 13 · Mảnh rời để dựng rừng thông cổ, phần 1

Dùng công cụ `image_gen`, tối đa 8 lần.
Không dựng VFX: chỉ tranh tĩnh các mảnh cảnh.
Mẫu đã xem: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Không vẽ người: cây, tán, bụi, đá, đất và cảnh riêng.

## Dùng làm gì
Chủ dự án đã chọn hướng này, 01/01/2027: "hướng 1 khá đẹp, chúng ta nên nhất quán 1 hướng". Mã xếp ngẫu nhiên các mảnh này thành khu rừng chạy mãi không lặp. Ghép lại phải ra đúng không khí của `rung2-a.png`. Mỗi mảnh tách rời, cắt được, lật được, nhìn khác hẳn các mảnh khác.

Ảnh đưa vào mỗi lượt: `games/immortality-cultivation/tmp/shots/scripture/rung/rung2-a.png`, lấy nét cọ, sắc than và xanh đêm, độ kỹ.

## Câu chung
> Game art kit in exactly the style of image 1: bold brush-ink outlines, flat layered charcoal and cold blue-grey tones, dim midnight light from the upper left. Separate isolated objects, side view, each complete, none touching another or the picture border, wide empty margins. The background alone is perfectly flat pure green #00C040, no ground line, no shadow, no mist, no text, no person. No green on the objects. Every object clearly different in silhouette.
> THE OBJECTS:

## Năm tờ, mỗi tờ 1536×1024
1. `cay-1.png` > Four whole ancient conifer trunks in a row, each from its spreading roots up to the top edge of the picture, where the trunk is cut off straight by the border (the only part that may touch a border): a colossal twisted cedar, a tall straight pine, a dead split snag, a leaning trunk with broken side branches and moss.
2. `cay-2.png` > Four more whole trunks, same rule: two fused trunks, a hollow trunk with a dark opening, a slender young pine with low branches, a trunk wrapped in thick dead vines.
3. `tan-bui.png` > Top row: five hanging canopy pieces, drooping conifer boughs with hanging moss, all attached at their upper side. Bottom row: six ground pieces: large fern, mushrooms on a log, mossy boulder, arched root, dense low shrub, cluster of dead saplings.
4. `dat.png` > Three separate full-width horizontal strips stacked with green between them. Each strip is a straight, level worn dirt path seen from the side with a cross-section of soil below it. All three begin and end at the left and right border with the same plain soil, same path height and same thickness, so that any strip can follow any other. In their middles they differ: strip one large buried stones, strip two thick roots, strip three bones, pebbles and a small burrow.
5. `canh-rieng.png` > Four landmarks: a giant fallen trunk propped on a rock so that one could run beneath it, a small ruined wooden shrine, three crooked grave markers with an old sword stuck in the ground, a broken stone bridge arch covered in moss.

## Tự kiểm
Mỗi mảnh có đủ lề, không dính nhau, lật gương vẫn hợp. Tờ đất: ba dải cùng chiều cao ở hai mép. Hỏng mới vẽ lại. Xong tờ nào lưu ngay. Không sửa ảnh bằng mã.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/rung/manh-a/`: năm tệp trên, `<tên>.prompt.txt`, các lần thử, `ABOUT.md` bốn dòng. Báo cáo dưới 120 từ.
