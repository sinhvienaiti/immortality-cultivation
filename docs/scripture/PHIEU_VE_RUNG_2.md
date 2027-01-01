# Phiếu vẽ 12 · Ba hướng khu rừng u ám, vòng 2

Dùng công cụ `image_gen`, tối đa 5 lần.
Không dựng VFX: chỉ tranh cảnh tĩnh để chủ dự án chọn hướng.
Duyệt prompt: PASS (agent Codex, lượt soát riêng, 01/01/2027)
Mẫu đã xem: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Không vẽ người: chỉ rừng đêm và đường chạy. Người ghép sau. Bỏ chỉ dẫn cũ trong tài liệu mẫu về vùng chữ chỉ có sương và dải sương sáng sau người.

## Vì sao vẽ lại
Vòng 1 (`rung-a`, `rung-b`, `rung-c`) có nền đất và rễ rất đẹp, **giữ**. Nhưng khoảng giữa là một mảng xám trống, thân cây bị sương cắt ngang, nhìn như bầu trời ban ngày, không phải rừng. Lỗi ở câu lệnh bắt vùng chữ trống. Vòng này: rừng **tối và rậm**, thân cây đứng khắp bề ngang, chạy suốt từ đất lên tán; chữ sáng màu sẽ nằm trên nền tối, chỉ cần vùng chữ **ít tương phản**, không cần trống.

Ảnh đưa vào mỗi lượt (trong `games/immortality-cultivation/tmp/shots/scripture/`): 1 `rung/rung-<a|b|c>.png` của chính hướng đó, chỉ giữ nét cọ và dải đất từ 84 % chiều cao trở xuống, vẽ lại toàn bộ phần phía trên; 2 `kiem-khach/lien-1/chem-cheo.png`, chỉ để lấy nét viền, không vẽ người này.

## Câu chung
> Paint a dense, imposing forest at midnight in side view. Keep image 1's brushwork, level running surface at 84% from the top and detailed cutaway of soil, stones and roots below it. Repaint everything above the path. Use image 2 only for ink line quality. Landscape only, without figures, animals, lettering or UI.
>
> Start in the central third with several distinct trunks you can follow from their rooted bases behind the path all the way up into the interlocking canopy. Continue this same density to both edges. Vary widths, spacing and lean. Build five overlapping layers from near-black foreground trees to deep midnight-blue distant trees. Every gap reveals more forest. The path runs horizontally across the frame, never away into the distance.
>
> Keep that density and those continuous silhouettes through the entire upper half. From 18% to 56% down the image, distinguish adjacent trunks by small but visible steps between dark shades. Simplify bark and group small leaves into broad masses. Keep highlights and fine detail down near the ground. Let detail change gradually along each trunk, without a horizontal boundary, blur or veil.
>
> The only light is weak, cold moonlight filtered through dense foliage. A few muted glints pick out the edges of roots and stones just left of centre, low behind the path. Keep the air clear and the spaces between trees dark all the way to the ground. No luminous fog, bright horizon, sky opening or daylight. Use a nearly monochrome palette of charcoal and midnight blue. Paint grass, ferns, mushrooms, fallen twigs and leaves along the back edge of the worn path, keeping its running surface level and clear.
> THE FOREST:

## Hướng A · `rung2-a.png` · sửa từ `rung-a.png`
> Colossal ancient cedars and dead pines with broken side branches, hanging moss and great arching roots beside the path. A tiny sliver of muted moon peeks through overlapping needles at the top right, without a halo.

## Hướng B · `rung2-b.png` · sửa từ `rung-b.png`
> Ancient banyans with thick curtains of aerial roots reaching the ground at many depths. Low on the left, roots half swallow unlit mossy stone lanterns. A leaning old wooden gate recedes behind dark trunks, with a sagging rope and torn, weathered paper strips between two trees.

## Hướng C · `rung2-c.png` · sửa từ `rung-c.png`
> A tightly packed giant bamboo forest, hundreds of tall continuous stalks across the whole width at many depths. A few lean across others. Short snapped canes lie against dark boulders beside the path. One crooked plum tree grows low on the right. Very faint streaks of moonlight graze a few leaves near the ground.

## Tự kiểm
Thu còn 480 px, nhìn ra ngay rừng rậm ban đêm. Ở một phần ba giữa tranh, lần được ít nhất ba thân từ gốc qua vùng chữ lên tán. Soi cả hai mép, không thân nào đứt ngang hoặc tan vào sương. Không có dải sáng sau đường chạy hay mảng tối phẳng thay cho cây. Đất thẳng và phẳng. Hình dung một dòng chữ trắng ở 35 % chiều cao, chữ phải dễ đọc mà vẫn phân biệt được các thân phía sau. Vẽ mỗi hướng một lần, hỏng mới vẽ lại. Không sửa ảnh bằng mã.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/rung/`: ba tệp trên, `<tên>.prompt.txt`, các lần thử; giữ `ABOUT.md`. Báo cáo dưới 100 từ.
