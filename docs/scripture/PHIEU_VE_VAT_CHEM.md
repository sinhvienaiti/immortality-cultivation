# Phiếu vẽ 4 · Đèn lồng, lửa, bình hồ lô, nét cọ

Dùng công cụ `image_gen`, tối đa 9 lần.
Không dựng VFX: chỉ tranh tĩnh các vật rời.
Duyệt prompt: PASS (agent Codex, lượt soát riêng, 01/01/2027)
Mẫu đã xem: games/immortality-cultivation/docs/scripture/THIET_KE_DEN_LINH_HOA.md
Không vẽ người: đèn lồng giấy, ngọn lửa, bình hồ lô, nét cọ và vụn nhỏ

## Dùng làm gì
Kiếm khách ở ảnh 1 chém đôi đèn lồng, lửa thoát ra bay vào bình. Đọc "Ý chính" và "Cấm" trong bản thiết kế. Mọi vật phải như cùng một họa sĩ với ảnh 1. Trên màn: đèn nhỏ cao 60 px, đèn lớn 110, lửa 40, bình 170, nên dáng phải rõ, sang, không vụn. Mã sẽ nhuộm màu lửa, nên tất cả là thang xám.

Ảnh đưa vào: 1 `games/immortality-cultivation/tmp/shots/scripture/kiem-khach/lien-1/chem-cheo.png`, chỉ lấy NÉT MỰC và thang xám, không lấy người.

## Câu chung, đặt đầu mọi lượt
> Separate game props in exactly the drawing style of image 1: bold varied-width brush-ink outlines, flat greyscale fills with a few confident shadow shapes, elegant old-Asian design, rich but readable at small size. Strictly neutral greys. No people. Leave clear green gutters between items and around all edges, including loose tips. No grid lines. The background alone is perfectly flat pure green #00C040, no shadow, no glow spilling on it, no text, no numbers. No green on the items.

## Tờ 1 · `den.png` · 1536×1024, lưới 3×2
> Three columns, two rows. Top: round paper lantern, slim bamboo ribs, pale luminous paper, dark lacquer caps carved with clouds, short silk tassel. Bottom: taller hexagonal palace lantern, curved eaves, hanging beads, painted crane on paper panels. In each row draw the whole lantern at left. Copy it in place twice, keeping only the upper piece in the middle cell and only the lower piece at right. Cut through the body centre from upper left to lower right. Leave the missing area green. Same scale, angle and local coordinates, no recentring. Match every rib, motif and torn fibre across the cut. Thin bright singed edges with a dark inner lip. Tassel only on the whole and lower round lantern.

## Tờ 2 · `lua.png` · 1536×768, lưới 4×2
> One looping spirit flame in eight equal cells, 4 columns by 2 rows, left to right, top row first. Pin the same round bright head at lower centre with green space below. Two sharp curling tongues and one tiny detached lick above. One ripple travels upward in eight equal steps. Tips lean left in 1, rise through centre in 3, lean right in 5, return through centre in 7. Even frames go halfway to the next pose, including 8 halfway from 7 to 1. The loose lick follows the sway. Crisp hand-drawn anime fire, white heart, pale grey, mid grey, thin near-black contour.

## Tờ 3 · `binh.png` · 1024×1536
> One tall double-bulb gourd bottle of clear glass, upright, front view, symmetrical glass body, small upper bulb, large lower bulb, flared dark-metal mouth wide open at the top, a dark silk cord tied behind the waist, knot and twin tassels visible at one side outside the glass silhouette, a low carved dark wooden stand with cloud feet. The glass interior is one flat pure white area bounded by a bold ink outline, with no reflections, no content, no shading inside. Keep the fill continuous through the narrow waist.

## Tờ 4 · `co.png` · 1536×1024
> Ink components. Top half: three long horizontal brush strokes in three separate bands with clear green gaps, each nearly the full width, thick and dense at the LEFT end and tapering to a fine tail at the RIGHT. First, a heavy wet stroke with a razor-clean upper edge and a lower edge torn into flame-like tongues. Second, a dry stroke of many parallel streaks with gaps. Third, a flowing stroke of braided wisps like wind-blown silk. Bottom half: ten isolated items in a single row, left to right, with green gaps even around fine streaks. Reserve wider spaces for the puff and flare. Draw three different long pointed horizontal sparks, three curled scraps of burnt lantern paper, two small ember flecks, one low wide puff of ink dust with a readable edge, one long thin horizontal flare, sharp at both ends.

## Tự kiểm
Phóng to từng vật, kiểm nền xanh phẳng và khoảng hở. Đối chiếu hai nửa đèn cùng hàng theo góc ô, ráp vừa đèn nguyên, không hở hay chồng nét. So nhịp 7–8–1–2, đầu lửa đứng yên, ô 8 không lặp ô 1. Lòng bình trắng liền. Tờ cọ đủ 3 nét trên, 10 vật dưới. Lỗi nặng thì vẽ lại tờ đó. Không sửa ảnh bằng mã.

## Nộp
`games/immortality-cultivation/tmp/shots/scripture/kiem-khach/vat/`: bốn tệp trên, mỗi tệp một `<tên>.prompt.txt`, các lần thử `thu-<tên>-<n>.png`, `ABOUT.md` bốn dòng. Báo cáo dưới 120 từ, nói thật lỗi còn lại.
