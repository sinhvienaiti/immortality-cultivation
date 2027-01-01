# Phiếu vẽ 14 · Vật cản và mảnh vỡ của rừng thông cổ

Dùng công cụ `image_gen`, tối đa 6 lần.
Không dựng VFX: chỉ tranh tĩnh từng vật và từng mảnh.
Duyệt prompt: PASS (agent Codex, lượt soát riêng, 01/01/2027)
Mẫu đã xem: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Không vẽ người: cỏ, bụi, cành, chim, quái cây và mảnh vỡ.

## Dùng làm gì
Kiếm khách chạy qua và chém các vật này; mã chẻ ảnh theo đường kiếm và tung mảnh vỡ (bảng "Trúng đòn theo chất liệu" trong [RUNG_CHAY_CHEM.md](RUNG_CHAY_CHEM.md)). Vật phải **nổi hơn nền một bậc** để thấy mà chém, mà vẫn cùng khu rừng đêm.

Ảnh đưa vào mỗi lượt: 1 `games/immortality-cultivation/tmp/shots/scripture/rung/rung2-a.png`, lấy nét và sắc; 2 `games/immortality-cultivation/tmp/shots/scripture/kiem-khach/lien-1/chem-cheo.png`, lấy độ đậm viền, không vẽ người này.

## Câu chung
> Match image 1's side view, tapered brush strokes, layered charcoal shadows and cold midnight blues. Use image 2 only for the weight of the dark outer ink line. Make each target read one value step lighter than the nearby forest: broad slate-grey planes catching filtered moonlight from above, a few short pale blue-grey strokes along the upper silhouette, and a dark lower contour against the lighter path. Keep black feathers and bark dark in the recesses. No white sticker borders, bloom, halos, sparks or motion trails.
>
> Use an invisible grid in reading order, one connected cutout per cell. Keep the whole silhouette, even a hanging tip or wing, inside a clear green margin of at least 6% on every side of its cell. Flat pure green #00C040 fills the background and open gaps only. No green on the artwork, grid lines, text, people, ground, cast shadows or loose particles. Show targets intact before the strike.
>
> THE OBJECTS:

## Ba tờ, mỗi tờ 1536×1024
1. `vat-1.png` > Four columns by three rows. Row one: tall grass tuft; wide seeding grass tuft; round leafy bush; angular thorn bush with pale berries. Row two: fern clump; three mushrooms joined at the base with pale ribbed gills; dry forked branch hanging from a broken stub; hanging pine bough with cones. Row three: curtain of moss; thick hanging vine; arched root; upright rotten log with moss. Give the four hanging objects a short visible attachment at the top inside their cells. Join each ground tuft at a solid base.
2. `vat-2.png` > Three columns by two rows. Top row: one crow flying left with wings raised; the identical crow with wings lowered, same body size, beak, eye and shoulder position within the cell; a large ink-black forest moth with broad scalloped wings and a muted silver band. Bottom row: a small hunched tree spirit of bark and roots lunging left with two pale eyes and a dim ember-coloured knot in its chest; a taller tree spirit facing left with antler branches and long wooden claws; a complete slender sapling with an exposed stretch of trunk at mid-height. Keep the anatomy and wing edges clear of adjacent cells.
3. `manh-vo.png` > Six columns by four rows, exactly 24 individual fragments, one centred in each cell. Row one: three cut grass blades, then three single leaves. Row two: three snapped twigs, then three pale wood splinters with fresh cut faces. Row three: three curled bark flakes, then three black feathers. Row four: two sprays of joined pine needles, two berries (one whole, one split but still joined), two torn moss strands. Vary the curve and broken ends within each trio or pair. Match the parent materials.

## Tự kiểm
- Xem từng vật ở cỡ 64 px trên nền thân cây tối và sát mặt đường sáng của `rung2-a.png`. Phải nhận ra ngay cả quạ, bướm và mộc yêu nhờ mảng sáng trên lưng và nét tối phía dưới. Không lấy nền xanh làm chuẩn độ nổi.
- Hai thế quạ trùng thân, mắt và gốc cánh. Đầu treo, ngọn cây, cánh và chân đều trọn trong ô. Tờ mảnh vỡ đủ 24 ô, mỗi ô một mảnh, không dính ô bên.
- Hỏng mới vẽ lại. Xong tờ nào lưu ngay. Không sửa ảnh bằng mã.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/rung/vat-a/`: ba tệp trên, `<tên>.prompt.txt`, các lần thử, `ABOUT.md` bốn dòng. Báo cáo dưới 100 từ.
