# Phiếu vẽ 9 · Chiêu liên hoàn, phần 2: lốc xoáy; cắm kiếm từ trên cao; rút kiếm lướt; múa kiếm và đá

Dùng công cụ `image_gen`, tối đa 8 lần.
Không dựng VFX: chỉ tranh tĩnh các thế của một nhân vật đã chọn.
Duyệt prompt: PASS (agent Codex, lượt soát riêng, 01/01/2027)
Mẫu đã xem: games/immortality-cultivation/docs/scripture/NHAN_VAT_DANG.md
Chủ dự án chọn: "bản a1 đi"; cách vẽ liền người: "làm cả bộ"; 01/01/2027: "phải chế thêm ra nhiều chiêu thức liên hoàn"
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/loc1.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/loc2.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/loc3.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/loc4.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/loc5.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/loc6.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/cam1.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/cam2.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/cam3.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/cam4.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/cam5.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/cam6.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/rut1.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/rut2.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/rut3.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/rut4.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/rut5.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/rut6.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/vu1.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/vu2.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/vu3.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/vu4.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/vu5.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-3/vu6.png

## Dùng làm gì
Mỗi tờ là một chiêu ba nhát trong [CHIEU_LIEN_HOAN.md](CHIEU_LIEN_HOAN.md). Các tờ chiếu xen với tờ cũ: **phải là đúng người đó, đúng cỡ đó**. Phân biệt sáu thế bằng hướng kiếm, độ nghiêng thân và chân trụ. Giữ nguyên vóc người và cỡ hình.

Ảnh đưa vào mỗi lượt, đúng thứ tự (trong `games/immortality-cultivation/tmp/shots/scripture/kiem-khach/`): 1 `lien-1/chem-cheo.png` là NGƯỜI, nét, cỡ; 2 `khung-3/bang-<tên>.png` là DÁNG và vị trí từng ô. Tờ có hình nhìn từ sau lưng (`loc`, `rut`) thêm ảnh 3 `bo-2/xoay.png`, chỉ để lấy lưng áo và nón.

## Câu chung, đặt đầu mọi lượt
> Draw the exact swordsman from image 1 once per cell in six successive poses. Use a 1536×1024 sheet with three columns and two rows of invisible 512×512 cells, read left to right, top row first. Keep his face and grin, chin stubble, ponytail, broad straw hat, ragged cloak, pale sash, loose trousers, sandals, katana, brush outlines and flat greys. Lock the camera, head size, brim width, limb proportions and sword length to image 1 throughout.
> Follow the corresponding pose in image 2. The orange arm and red leg are his anatomical right, cyan arm and blue leg his left. All tip directions are screen directions from guard to tip. By default he faces screen right with his left foot forward on screen right and right foot back on screen left. Both feet touch the same invisible floor near each cell bottom unless specified. In deep lunges lift the hips just enough to keep the rear knee clear, knees tracking toes. Keep both arms and legs continuous through clothing.
> One katana, one empty scabbard at his left hip. In a two-handed grip his right hand wraps the hilt next to the guard, left near the pommel. In a one-handed grip only his right hand holds the sword. Keep the hilt aligned with the blade base and the blade distinct from hat, limbs and scabbard.
> Fit the entire pose inside its own cell with a clear green margin on all four sides, including blade tip, pommel, scabbard, brim, sandals, ponytail, sash and every cloak end. Shift the pose sideways or fold the cloth inward as needed. Never crop or rescale. Background only, perfectly flat pure green #00C040. No green on him, no guide marks, floor line, shadows on the ground, borders, text, numbers, glow, streaks, motion lines, afterimages or effects.
> THE ACTION:

## Tờ 1 · `loc.png` · 1536×1024 · khung `bang-loc.png`
> Continuous turning cuts, both hands on the hilt throughout. In 2, 4 and 6 his back faces the viewer, left leg on screen left, right leg on screen right, toes turned left. Use image 3 only for the back of the cloak and hat. Keep the same grip through the turn.
> 1. Facing right, both feet planted. Chest-high cut almost level to the right, tip slightly raised.
> 2. Back view, face hidden under the hat, both feet planted. Hands reach to screen left, tip slightly down-left, cloak swinging right.
> 3. Facing right again, both feet planted in a lower stance. Cut at belly height, tip slightly down-right.
> 4. Back view, face hidden, both sandals just clear of the floor in a low hop. Bent knees, hands to screen left, tip slightly up-left.
> 5. Still airborne, facing right, knees bent, left knee forward. Rising cut up-right about 24° above horizontal.
> 6. Land on both feet, back still visible to the viewer after another half turn. Only the head turns over his right shoulder toward screen right. Hilt low on screen right, tip slightly down-right.

## Tờ 2 · `cam.png` · 1536×1024 · khung `bang-cam.png`
> Two-handed attack from above. In 1–3 both legs are tucked with a clear gap below the sandals and sword.
> 1. Airborne, torso leaning slightly back, elbows raised, hilt at brow height, tip up-left above the hat.
> 2. Still airborne, lean forward through the chop, hilt in front of the chest, tip slightly down-right.
> 3. Airborne, torso nearly upright. Raise the grip just in front of the face. From top to bottom place pommel, left fist, right fist, guard, blade and tip in one vertical line. Tip points STRAIGHT DOWN in front of the tucked left knee, well above the floor.
> 4. Land on the right rear knee with right shin trailing and left foot flat forward, left knee over the ankle. Keep the same grip order, elbows bent. Plant the sword vertically just beyond the left toes, clear of the leg. Tip touches the invisible floor directly below the guard. Only this pose has a knee on the floor.
> 5. Push up onto both feet and pull the sword free into a rising cut. Tip steeply up-right about 62° above horizontal.
> 6. Stand balanced on both feet, hilt near the sash, tip diagonally up-right about 24°.

## Tờ 3 · `rut.png` · 1536×1024 · khung `bang-rut.png`
> Draw cut, dash and turning cut. One-handed in 1–4 and 6, two-handed in 5. Both feet grounded except in 3.
> 1. Extend the right arm through the draw cut, tip up-right about 24°. Left hand pushes the empty scabbard back toward screen left.
> 2. Straighten, raise the right hand to the brim, blade nearly vertical leaning up-left. Left hand stays on the scabbard at the hip.
> 3. Dash low, torso inclined forward about 45°. Right rear foot pushes off the floor, left sandal skims just above it. Right elbow bent, forearm and blade level to the right. Left hand reaches back along the scabbard.
> 4. Brake on both feet, left knee bent, right knee clear of the floor. Hilt low, tip slightly down-right above the floor. Left arm reaches back at waist height.
> 5. Back toward the viewer, left foot on screen left, right foot on screen right, toes pointing left. Head turned over his right shoulder toward screen right. Both hands now grip the hilt by his right shoulder, tip up-right about 30°. Use image 3 only for the back of the cloak and hat.
> 6. Face right again, upright with knees soft. Right hand lowers the blade down-right about 28°. Left hand returns to the scabbard.

## Tờ 4 · `vu.png` · 1536×1024 · khung `bang-vu.png`
> Sword dance and high kick. One-handed in 1–5, two-handed in 6. Both feet grounded except in 5.
> 1. Lunge, right arm forward, cut down-right about 20° below horizontal. Left arm extends back to screen left.
> 2. Torso upright, right elbow bent, hilt beside the rear shoulder under the brim. Blade extends back slightly down-left. Left elbow forward, open hand in front of the chest.
> 3. Level backhand cut to screen right at shoulder height, right arm extended. Left arm reaches back and down.
> 4. Bend the knees, right hand drawn back beside the hip, tip low to screen left above the floor. Left arm bent, open palm forward.
> 5. Balance only on the bent right leg. Lean back to screen left, left leg kicking to screen right at chest height with a slight bend in the knee. Left forearm raised in guard. Right hand holds the sword back, tip up-left about 30° above horizontal.
> 6. Set the left foot down in front. Both hands on the hilt at waist height, tip up-right about 30°.

## Tự kiểm từng tờ
Phóng to từng ô, lần từ vai đến bàn tay và từ hông đến dép. Đối chiếu tay nắm chuôi, tay tự do, chân trụ, khoảng hở dưới người và hướng mũi kiếm với bảng xương. Chỉ ô 4–5 của `loc` và ô 1–3 của `cam` ở trên không. Ô 3 của `rut` và ô 5 của `vu` trụ chân phải. Chỉ ô 4 của `cam` đặt gối phải xuống đất, mũi kiếm chạm đất trước bàn chân trái.

So với ảnh 1, giữ đúng mặt khi thấy mặt, cỡ đầu và bề rộng vành nón lệch dưới 5 %. Kiểm tra cả bốn mép mỗi ô còn nền xanh, từ mũi kiếm, vỏ kiếm đến tà áo. Không có vệt sáng hay bóng lặp. Lỗi nặng thì vẽ lại, hoặc đưa chính tờ tốt nhất vào để sửa một ô và giữ nguyên các ô khác. Chia lượt cho đủ bốn tờ. Không sửa ảnh bằng mã.

Vẽ mỗi tờ một lần trước, xong cả bốn mới vẽ lại tờ nào lỗi nặng. Xong tờ nào lưu ngay tờ đó, phòng khi hết hạn mức.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/kiem-khach/bo-3/`: bốn tệp trên (bản tốt nhất), `<tên>.prompt.txt`, các lần thử `thu-<tên>-<n>.png`, `ABOUT.md` bốn dòng (đã có thì giữ). Báo cáo dưới 150 từ, nói thật lỗi còn lại theo từng ô.
