# Các dạng kiếm khách, chờ chủ dự án chọn

Chủ dự án, 01/01/2027: chọn hướng **Kiếm khách mực**; chê bản thử hình que: "tôi cần chuyển động mượt mà, cần vẽ 1 nhân vật 2d và xử lý animation thật tốt chứ k thể chỉ làm mấy độc tác cứng đơ như vậy"; rồi "tìm hiểu về các nhân vật kiếm khách trước, dạng chibi hoặc dạng gì đó, đưa ra 1 số dạng phù hợp, để sau đó tôi review". **Chưa vẽ tranh nào.**

## Đã xem hình
| Mẫu | Tỉ lệ nhìn thấy (ước lượng) | Điều học được |
|---|---|---|
| [Hollow Knight: Silksong](https://hollowknightsilksong.com/) | khoảng 2,5–3 đầu | đầu trắng là điểm sáng duy nhất, áo đỏ một mảng; rất nhỏ trên màn vẫn nhận ra |
| [Nine Sols](https://www.nintendo.com/us/store/products/nine-sols-switch/) | khoảng 3–4 đầu | đầu to, áo choàng một màu; nhân vật nhỏ cạnh trùm vẫn rõ; vẽ tay từng khung ([phỏng vấn](https://videogamejournalist.blogspot.com/2024/07/nine-sols-developer-red-candle-games.html)) |
| [Shadow Fight 2](https://www.nintendo.com/us/store/products/shadow-fight-2-switch/) | người thật, bóng đen | không mặt, dáng và vũ khí nói hết |
| [Muramasa](https://www.creativeuncut.com/art_muramasa-the-demon-blade_a.html) | người cao, xem ảnh nhỏ | áo, tóc nhiều lớp; đẹp khi người lớn trên màn |
| [Realm of Ink](https://news.xbox.com/en-us/2026/05/26/realm-of-ink-out-of-early-access/) | người cao, tranh bìa | nét mực, dải đỏ, thế thấp và rộng |
| [Issen](https://pixelryu.github.io/issen/overview.html) | người cao, tranh ý tưởng | bóng mực trên nền trống, một nét đỏ son |
| [Aztez](https://aztez.com/blog/2014/09/08/frame-by-frame-the-swords-basics/) | người cao, hai màu | chuỗi chậm dần rồi mới tới đòn kết; người nhích ngay khung đầu |
| [Bongo Cat](https://www.pcgamer.com/games/life-sim/one-of-the-biggest-games-on-steam-right-now-is-bongo-cat-a-cat-with-a-hat-who-smacks-your-windows-taskbar-like-a-bongo-drum-when-you-type) | đầu là chính | rất đơn giản, đáp đúng từng phím nên được thích |

Chưa xem được: Steam (máy không vào được), Katana ZERO và One Finger Death Punch 2 (trang hỏi tuổi), phim chuyển động của mọi game trên. Không lấy hình nào của họ đưa vào công cụ vẽ.

## Bốn dạng
Bảng so ở `tmp/shots/scripture/kiem-khach/dang.png` (không vào git), cùng cao 200 px.

| | Dạng | Được | Mất |
|---|---|---|---|
| 1 | **Chibi**, 2,5 đầu | mặt to 80 px, choáng buồn cười nhất, dễ thương | tay chân ngắn nên kiếm chiêu kém oai |
| 2 | **Nón lá, lùn vừa**, 3,5 đầu | bóng dáng nhận ra ngay; mắt sáng dưới vành nón đọc được; tay chân đủ dài để múa kiếm; giấy ném trúng thì lệch nón | mặt ít chi tiết |
| 3 | **Cao, mặt rõ**, 7,5 đầu | kiếm chiêu đẹp, sang nhất | đầu chỉ 27 px nên mất nét mặt; nhiều chi tiết nhỏ dễ rối |
| 4 | **Bóng đen**, 7,5 đầu | ít màu nhất, dễ làm mượt nhất | không có mặt nên choáng kém vui, dễ bị nhạt |

Đề nghị **2**.

## Trạng thái (chủ dự án chốt ý)
- Gõ đúng: combo liên tục.
- Gõ sai: một cục giấy vo ném trúng đầu, choáng; gõ đúng lại là đánh tiếp ngay. Sai liền thì choáng nặng hơn, không ném dồn.
- Dừng gõ: không chém, thu kiếm, thở. Dừng khoảng 5 giây: ngồi thiền. Gõ lại: đứng lên đánh.

## Chuyển động mượt: bỏ cách nhảy thế
Hình que cứng vì mỗi phím nhảy sang một thế, không lấy đà, không đà dư. Cách mới:
1. Tranh 2D tách lớp (đầu, nón, tóc, thân, tay, chân, vạt áo, dải lụa, kiếm), mỗi lớp có lưới để uốn cong, không gập như que ([cách Wulverblade làm](https://wulverblade.com/frame-vs-mesh-animations/)).
2. Combo là **một bài kiếm liền mạch** có lấy đà, chém, đà dư. Mỗi phím đẩy bài đi tới nhịp kế; gõ nhanh thì bài chạy nhanh, không cắt giữa chừng.
3. Tóc, vạt áo, dải lụa đi sau thân một nhịp. Xoay người và đòn nhanh nhất có khung vẽ riêng.

## Thứ tự
Chọn dạng → hai tranh để chọn nhân vật → tách lớp → một combo và bốn trạng thái trong trang thử → bạn gõ thử → mới làm các combo còn lại.

## Chọn và tranh lượt 1 · 01/01/2027
- Chủ dự án chọn dạng 2, chê bảng sơ đồ "màu mè quá": "nên làm kiếm khách dạng hắc ám, đội nón, lùn vừa, nhìn hay hay chứ đừng làm kiếm khách dạng nghiêm trang quá".
- Mô tả chốt: "kiếm khách đội mũ rơm hơi rách, có kiếm bên hông, áo dạng nhật ngày xưa, có thêm áo choàng ngoài cũng được, bộ đồ thì hơi tối màu". Kiểu Nhật xưa thay hướng kiếm khách mực cổ trang Trung Hoa.
- Codex vẽ 4 bản theo [PHIEU_VE_KIEM_KHACH.md](PHIEU_VE_KIEM_KHACH.md), ở `tmp/shots/scripture/kiem-khach/ve-1/` (không vào git): a1, a2 hất vành mũ; b1, b2 sắp rút kiếm; a1, b1 đơn sắc, a2, b2 mũ rơm xỉn.
- Claude soi: a1, b1 đúng tỉ lệ lùn vừa và lém nhất; a2, b2 đầu nhỏ hơn. Lỗi phải sửa ở bản chốt: bàn tay cạnh chuôi của a1 chỉ thấy ba ngón, chuôi khuất sau tay; viền sáng của a1, b1 dày ở nền đêm, a2, b2 thiếu viền. Cả bốn chưa chấm mù.
- Đề nghị: người của a1, màu mũ rơm của a2.

## Chốt · 01/01/2027
Chủ dự án: "bản a1 đi", toàn đen xám. Phần vẽ mảnh rời và chuyển động giao Codex: [PHIEU_CODEX_CHUYEN_DONG.md](PHIEU_CODEX_CHUYEN_DONG.md). Khi Codex xong: mở `tmp/shots/scripture/kiem-khach/go-thu.html` trong Chrome, soi độ mượt, rồi chủ dự án gõ thử; đạt mới ghép vào `src/scripture/ui/`.
