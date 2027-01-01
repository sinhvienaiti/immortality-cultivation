# Phiếu vẽ 3 · Một đòn chém chéo, vẽ trọn người ở từng thế

Dùng công cụ `image_gen`, tối đa 6 lần.
Không dựng VFX: chỉ tranh tĩnh sáu thế của một nhân vật đã chọn.
Duyệt prompt: PASS (agent Codex, lượt soát riêng, 01/01/2027)
Mẫu đã xem: games/immortality-cultivation/docs/scripture/NHAN_VAT_DANG.md
Chủ dự án chọn: "bản a1 đi"; về bản ghép mảnh, 01/01/2027: "lỗi tứ chi quá nhiều, như kiểu đang ghép các tứ chi chứ k phải là hình ảnh mượt, lúc chém nhiều khi tứ chi còn bị lệch"
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-1/k1.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-1/k2.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-1/k3.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-1/k4.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-1/k5.png
Hình dẫn xương: games/immortality-cultivation/tmp/shots/scripture/kiem-khach/khung-1/k6.png

## Dùng làm gì
Mỗi ô là một hình toàn thân vẽ liền. Khi phát nối tiếp ở cỡ khoảng 200 px, chỉ dáng và độ rủ của tóc, vải thay đổi. Giữ nguyên cỡ người và kiếm, kể cả khi hạ thấp trọng tâm.

Ảnh đưa vào theo thứ tự ở `games/immortality-cultivation/tmp/shots/scripture/kiem-khach/`. Ảnh 1 `ve-1/a1.png` chốt diện mạo và nét mực. Ảnh 2 `khung-1/bang-dang.png` chốt dáng và vị trí từng ô. Tay cam, chân đỏ là bên phải nhân vật, gần người xem. Tay và chân xanh là bên trái. Nét đen chỉ hướng kiếm, tam giác chỉ độ nghiêng của nón.

## Câu lệnh
> Draw one 1536×1024 hand-inked animation sheet of the swordsman from image 1 performing one diagonal cut. Six consecutive full-body drawings in three equal columns and two rows, read left to right, top row first.
> Preserve his squat build, wink, crooked grin, chin stubble, short ponytail, wide ragged grey straw hat, tattered cloak, dark kimono, light sash, gathered hakama and sandals. Use the same bold brushwork, black and neutral greys only. Lock camera and scale. Keep head size, hat width, torso and sword lengths constant even in the deepest crouch.
> Follow image 2 for placement, joints, foot height, hat tilt and sword direction only. Face screen right in three-quarter view. His right leg stays back (screen left). His left leg leads (screen right). Both hands grip one katana, right by the guard, left by the pommel. Pale grey blade with a slight curve, empty black scabbard at his left hip.
> 1. Upright guard, knees bent, hands at belly height. Blade points right, 52° above horizontal.
> 2. Lean back on the rear foot, front foot lifted, hilt at brim height. Blade points left, 27° above horizontal.
> 3. Lean forward, front foot still just airborne, hilt in front of the face. Blade points up, 8° right of vertical.
> 4. Plant the front foot and lunge, both elbows bent, hilt ahead of the chest. Blade points right, 22° below horizontal.
> 5. Sink lowest, torso over the bent front knee, hilt just above it. Blade points right, 32° below horizontal.
> 6. Rise partway, feet still wide, hilt at waist height. Blade points right, 14° above horizontal.
> Draw each pose as one flowing silhouette with natural overlaps and folds following the bent limbs. Let the cloak, ponytail and sash ends follow the swing. Keep every figure and sword fully inside its cell with clear margins. Use flat pure green #00C040 only for the background. Omit all guides, grid lines, white rims, cast shadows, motion marks and lettering.

## Cách làm
Vẽ một tờ, tự xem phóng to từng ô: đếm tay chân, hai bàn tay cùng cán, cỡ đầu giữa các ô lệch dưới 5 %, đúng người a1, dáng đúng ý khung. Lỗi thì vẽ lại cả tờ, hoặc đưa chính tờ tốt nhất vào để sửa một ô và giữ nguyên các ô khác. Không sửa ảnh bằng mã.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/kiem-khach/lien-1/`: `chem-cheo.png` (bản tốt nhất, 1536×1024), các lần thử `thu-<n>.png`, `chem-cheo.prompt.txt`, `ABOUT.md` bốn dòng. Báo cáo dưới 120 từ, nói thật lỗi còn lại theo từng ô.
