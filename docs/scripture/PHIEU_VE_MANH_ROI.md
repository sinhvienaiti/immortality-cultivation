# Phiếu vẽ 2 · Mảnh rời của lãng khách mũ rơm, để làm chuyển động

Dùng công cụ `image_gen`, tối đa 10 lần.
Không dựng VFX: chỉ tranh tĩnh các mảnh của một nhân vật đã chọn.
Mẫu đã xem: games/immortality-cultivation/docs/scripture/NHAN_VAT_DANG.md
Chủ dự án chọn: "bản a1 đi", giữ nguyên người và tông đen xám; trước đó: "đúng r đấy, dạng nhân vật như này khá ổn, bây giờ là phải xử lý làm sao animation đẹp và mượt"
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/dang-b.png

## Dùng làm gì
Mỗi mảnh được cắt rời, gắn vào khớp và uốn cong bằng lưới. Vì thế mỗi mảnh phải TRỌN VẸN, kể cả phần bình thường bị che; không mảnh nào chạm hay đè mảnh khác; tay chân duỗi thẳng. Trên màn chỉ cao khoảng 200 px.

Ảnh đưa vào mọi lượt, đúng thứ tự (ở `games/immortality-cultivation/tmp/shots/scripture/kiem-khach/ve-1/`): 1 `a1.png` là NGƯỜI (mặt, tỉ lệ, nét), 2 `b1.png` chỉ là HƯỚNG (ba phần tư, quay về phải ảnh).

## Câu chung · đặt đầu mọi lượt
> Cut-out animation parts for the exact character of image 1: same face, same squat adult proportions, same bold brush-ink outlines, same two flat tones. Strictly neutral black, charcoal and grey, exactly the tones of image 1; the straw hat is grey too. All parts are seen from the same three-quarter view, turned to screen right, as in image 2.
> Each part is drawn separately and completely, including the area normally hidden under other parts, with clean closed outlines. Wide empty gaps between parts; nothing touches or overlaps. No pale rim line. Perfectly flat, even, pure green #00C040 background everywhere, with no shading, shadow, grain, labels, numbers or text. No green on the parts.

## Tờ 1 · `dau.png` · 1536×1024
> SHEET: the head four times in a 2 by 2 grid, identical size, angle and outline, WITHOUT the hat and WITHOUT the ponytail: a round mass of untidy black hair on top, ear, jaw, stubble, a short neck stump. Only the expression changes. Top left: sly closed-mouth smirk, one eye wide, one half closed. Top right: fierce joyful grin, both eyes sharp. Bottom left: dizzy, both eyes as simple ink spirals, mouth wavy and open. Bottom right: calm, both eyes closed, tiny contented smile.

## Tờ 2 · `than.png` · 1536×1024
> SHEET with four parts. Left: the wide torn conical straw hat alone, level, seen slightly from below as in image 1, its dark underside visible. Centre: the torso alone, from the base of the neck to the hips, upright: crossed dark kimono and the plain cloth belt without its hanging ends; no arms, the shoulder areas finished with closed rounded cloth. Right, top: the short untidy black ponytail alone, hanging straight down from its tie. Right, bottom: the two hanging belt ends alone, hanging straight down.

## Tờ 3 · `tay-chan.png` · 1536×1024
> SHEET with four limbs, all perfectly straight, arranged in four horizontal rows. Row 1: his sword arm, shoulder at the left end, pointing to screen right: rounded shoulder, wide dark kimono sleeve to just past the elbow, bare forearm, a closed fist as if gripping a vertical rod; the rod itself is not drawn. Row 2: his other arm, same direction, same sleeve, the hand open and relaxed, five fingers. Row 3: one leg lying horizontally, hip at the left end, foot at the right end: loose near-black hakama gathered at the ankle, bare foot in a straw sandal. Draw it as a standing leg rotated a quarter turn, so the toes point to the top of the sheet.
> Row 4: the other leg, the same way, with different folds.

## Tờ 4 · `ao-kiem.png` · 1536×1024
> SHEET with four parts. Left: the dark travel cloak alone, hanging straight down from a gathered collar at the top, widening towards a lower edge torn into five big uneven tongues. Centre: the lower body of a man sitting cross-legged, from the waist down, seen from the same view: wide hakama, both knees out, feet tucked in. Right, two long straight objects standing vertically with a wide gap: the drawn katana, pale grey blade with a slight curve, point at the top, dark guard, wrapped hilt at the bottom; and its plain black scabbard, empty, mouth at the top.

## Tờ 5 · `net-co.png` · 1536×1024 · chỉ đưa ảnh 1 để lấy nét mực
> Ink components for the same hand-drawn game, in pure black ink on the same perfectly flat pure green #00C040 background, far apart, no text. Top: one long horizontal dry-brush sword stroke, thick and solid at the left end, splitting into fine streaks and a thin tail towards the right end, almost the full width of the sheet, straight. Middle: a second, different horizontal dry-brush stroke, thinner. Bottom left: one crumpled ball of white paper with ink outlines. Bottom centre: one small ink splash of five or six drops. Bottom right: one small puff of ground dust in ink wash.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/kiem-khach/manh/`: năm tệp trên và `<tên>.prompt.txt`. Các lượt còn lại chỉ để vẽ lại tờ có lỗi nặng: thiếu mảnh, mảnh chạm nhau, tay chân cong, bàn tay sai số ngón, nền không phẳng, khác người. Không tự sửa ảnh bằng mã. Báo cáo dưới 120 từ.
