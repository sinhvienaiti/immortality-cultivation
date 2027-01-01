# Phiếu vẽ 14 · Vật cản và mảnh vỡ của rừng thông cổ

Dùng công cụ `image_gen`, tối đa 6 lần.
Không dựng VFX: chỉ tranh tĩnh từng vật và từng mảnh.
Mẫu đã xem: games/immortality-cultivation/docs/scripture/RUNG_CHAY_CHEM.md
Không vẽ người: cỏ, bụi, cành, chim, quái cây và mảnh vỡ.

## Dùng làm gì
Kiếm khách chạy qua và chém các vật này; mã chẻ ảnh theo đường kiếm và tung mảnh vỡ (bảng "Trúng đòn theo chất liệu" trong [RUNG_CHAY_CHEM.md](RUNG_CHAY_CHEM.md)). Vật phải **nổi hơn nền một bậc** để thấy mà chém, mà vẫn cùng khu rừng đêm.

Ảnh đưa vào mỗi lượt: 1 `games/immortality-cultivation/tmp/shots/scripture/rung/rung2-a.png`, lấy nét và sắc; 2 `games/immortality-cultivation/tmp/shots/scripture/kiem-khach/lien-1/chem-cheo.png`, lấy độ đậm viền, không vẽ người này.

## Câu chung
> Game sprites in the style of image 1: bold brush-ink outlines, flat layered charcoal and cold blue-grey tones, lit by pale moonlight from the upper left, one step brighter than the forest. Separate isolated objects, side view, each complete, none touching another or the border, wide margins. Perfectly flat pure green #00C040 background, no ground, no shadow, no person, no text. No green on the objects.
> THE OBJECTS:

## Ba tờ, mỗi tờ 1536×1024
1. `vat-1.png` > 4 columns by 3 rows: tall grass tuft; wider seeding grass tuft; round leafy bush; thorny bush with pale berries; fern clump; cluster of three mushrooms with faintly glowing gills; dry forked branch hanging from above with its broken end at the top; pine bough with cones hanging from above; curtain of hanging moss; thick hanging vine; arched root; mossy rotten log standing upright.
2. `vat-2.png` > 3 columns by 2 rows: a crow in flight towards screen left, wings up; the same crow, wings down; a large ink-black forest moth; a small tree spirit, a hunched creature of bark and roots with two pale eyes and a dim ember glow in the chest, lunging towards screen left; a taller tree spirit with antler branches and long wooden claws; a young tree, whole, slender, to be cut in half.
3. `manh-vo.png` > 6 columns by 4 rows of small fragments, each centred in its own cell: three separate cut grass blades; three separate single leaves; three snapped twigs; three pale wood splinters with fresh cut faces; three curled bark flakes; three black feathers; two pine needles sprays; two berries, one split; two torn moss strands.

## Tự kiểm
Thu còn 64 px mỗi vật vẫn nhận ra là gì. Hai con quạ cùng cỡ, cùng con. Không dính nhau. Hỏng mới vẽ lại. Xong tờ nào lưu ngay. Không sửa ảnh bằng mã.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/rung/vat-a/`: ba tệp trên, `<tên>.prompt.txt`, các lần thử, `ABOUT.md` bốn dòng. Báo cáo dưới 100 từ.
