# Phiếu vẽ: gà mái General

Chạy `gpt-6-luna`, `medium`. Dùng công cụ `image_gen`, tối đa 5 lần. Xong thì dừng.
Duyệt prompt: PASS (codex soát riêng, 02/01/2027)
Không dựng VFX: chỉ tranh tĩnh.
Mẫu đã xem: games/immortality-cultivation/docs/scripture/HAI_HUOC.md
Không vẽ người: một con gà mái, sáu thế chạy và sáu thế riêng

Ảnh đưa vào mỗi lượt (trong `games/immortality-cultivation/tmp/shots/scripture/rung/canh/rice/`): 1 `nguoi-2.png`, chỉ lấy NÉT, cách tô, màu của gà mái và người trong tờ đó. Ảnh tham chiếu phải đi vào lượt vẽ.

## Câu chung, đặt đầu mọi lượt
> One comic adult hen, drawn in the same visual style as image 1: hand-painted storybook illustration, fine dark brown ink outlines with varied weight, warm earthy brown and russet feathers with cream accents, visible short feather strokes and softly blended painted shading. Keep her plumage natural and layered, matching the hen's colours in image 1; do not use flat vector fills or graphic shadow blocks. She is round-bodied, with exactly one small red comb, a stern brow-like feather over each eye, and a very serious face. She wears one tiny straw hat tied securely with a red cord like a general's helmet. She is on duty and does not know she is funny. Keep the same hen, body proportions, scale, and camera in all cells. Default to a clear side view facing screen right; preserve that view in every pose, with only the eyes looking toward the viewer when specified. Sheet 1536×1024, exactly three columns and two rows of invisible 512×512 cells, left to right, top row first; one complete hen per cell. Keep her whole silhouette inside each cell with clear green margin on all four sides, including hat, beak, tail, and feet. Align standing feet to one consistent low floor height; airborne poses have both feet visibly clear of it. The background alone is a perfectly flat green matching image 1. No green on her, no floor line, cast shadow, dust, motion lines, text, or numbers.
> THE ACTION:

## Tờ 1 · `ga-chay.png`
> A six-pose running sequence, one distinct pose per cell, with exactly two legs and two feet visible on the hen in every pose. Keep her body at a consistent scale and mostly level. 1: right foot planted ahead, left foot behind, neck reaching forward. 2: right foot planted under her lowered body, left foot lifted behind, neck drawn in. 3: left foot planted beneath her, right foot tucked forward, pushing off. 4: left foot planted ahead, right foot behind, neck reaching forward. 5: left foot planted under her lowered body, right foot lifted behind, neck drawn in. 6: both feet clearly airborne and separated, tiny wings half-open. Alternate the legs cleanly; do not add extra limbs or duplicate feet. Let the head bob slightly while keeping the beak and body in right-facing profile. Hat remains tied on.

## Tờ 2 · `ga-rieng.png`
> Six separate poses, each with exactly two legs and two feet unless partly hidden by the seated pose; no extra or duplicated limbs. 1: standing at attention in side view, both feet planted, chest out, chin high. 2: peck wind-up, neck drawn back, one eye narrowed, feet still planted. 3: neck thrust straight toward screen right to peck, beak slightly open, feet planted; do not turn the body. 4: a small vertical hop, both wings spread, both feet visibly dangling, stern face. 5: one proud step toward screen right, one foot lifted, tail raised, eyes closed; remain in side view. 6: sitting low like a loaf on one cream egg, body in side view, both feet tucked and not duplicated, eyes glancing toward the viewer, deeply unimpressed.

## Tự kiểm
Phóng to từng ô: đủ hai chân, một mỏ, nón còn, cùng cỡ cùng màu giữa các ô, nền xanh phẳng, không cắt mép. Lỗi nặng thì vẽ lại tờ đó trong số lượt còn lại. Không sửa ảnh bằng mã.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/rung/vat-d/`: `ga-chay.png`, `ga-rieng.png`, mỗi tệp một `<tên>.prompt.txt` có ghi đường dẫn ảnh tham chiếu, lần thử hỏng `thu-<tên>-<n>.png`, `ABOUT.md` bốn dòng. Báo cáo dưới 100 từ tiếng Việt, nói thật lỗi còn lại.
