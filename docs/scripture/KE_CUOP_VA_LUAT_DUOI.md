# Đuổi kẻ cướp: luật chơi và nhân vật

Ngày 02/01/2027. Theo lời chủ dự án: kiếm khách đuổi kẻ bắt cóc mỹ nhân, tốc độ gõ quyết định tốc độ đuổi; vật chém thưa và ngẫu nhiên; quái tự đi tới; bình bay quanh người, đầy thì bấm Ctrl để uống.

## Luật (số nằm ở `src/scripture/rules.ts`)

| Việc | Luật |
| --- | --- |
| Gõ thường | Chỉ chạy. Không phím nào tự chém. |
| Từ vàng | Từ có quái. Cứ 5–9 từ lại có một, rút theo hạt giống của trang, từ có từ 3 chữ trở lên, báo trước vài từ. |
| Giao đấu | Gõ tới từ vàng thì quái đã tới trước mặt. Mỗi phím đúng là một nhát, gõ đúng cả từ thì hạ. |
| Gõ sai ở từ vàng | Bị đánh theo ký tự: trang tính giờ mất 1 giây, mỗi con đánh tối đa 3 lần. Mọi trang: kẻ cướp chạy xa thêm. |
| Từ vàng gõ xong mà còn sai | Quái chưa chết, chờ ở từ kế. |
| Bình | Đầy sau 90 phím đúng, hạ một quái tính 10 phím. Gõ lại chữ cũ không tính. |
| Uống | Nhấp Ctrl một mình (dưới 0,35 giây). Chạy nhanh hơn 1,6 lần trong 10 giây. Giữ Ctrl vẫn là xem nghĩa. |
| Từ thưởng mực | Đổi từ vàng sang tím để không lẫn với từ có quái. |

Luật chỉ bật khi kiếm khách hiện, máy không giảm chuyển động, không ở Zen và không ở trang luyện riêng. Tắt được ở Settings, mục The chase. Uống bình hiện chỉ tăng tốc độ chạy trên cảnh, **không** đổi điểm và mực.

Cây cỏ không chặn đường và không cần gõ: người lướt qua thì cành rạp, rụng lá; đứng trong tầm nhát chém thì đứt theo.

## Chơi nhiều người (chưa làm)

Engine thuần và phát lại được từ hạt giống, nên mỗi người một engine với cùng hạt giống là cùng quái, cùng từ vàng. Còn phải chốt: uống bình có cản đối thủ không, ai bắt kịp kẻ cướp trước thì thắng thế nào.

## Khung nhân vật

- Máy quay ngang, nền đất ở mép dưới; người cao khoảng 300 điểm trên khung 900.
- Kẻ cướp chạy sang phải, ở nửa phải màn hình, lúc gần lúc ra khỏi khung. Gần thì ngoái lại, mắt tròn, toát mồ hôi.
- Mỹ nhân vắt trên vai, mặt quay về phía người chơi, vẫy gọi. Người lớn, áo kín, không bị thương, bực hơn là sợ.
- Cùng nét mực, cùng tông xám với kiếm khách; chỉ dải buộc tóc có màu đỏ trầm.
- Ảnh mẫu: `ve-1/a1.png` (nét), `bo-4/chay.png` (nhịp chân).

Tranh chưa có thì game không vẽ gì, không dùng hình thế. Bốn prompt: `tmp/shots/scripture/gemini-2/prompt-ke-cuop.html`. Hai ô tranh đã chờ sẵn: `vat-b/ke-cuop`, `vat-b/ke-cuop-ngoai`. Tờ quái biết đi (`vat-b/quai-di`, 4 hàng 4 hình) cần thêm ô và nhịp hình khi tranh về.
