# Các màn của cuộc đuổi

Chủ dự án, 02/01/2027: "bạn cần thiết kế ra 1 số màn hay hay, theo nhiều bối cảnh, u ám, mộng mơ hoặc sang trọng".

Cùng ngày, lần hai: "chưa thấy có bối cảnh ở thành thị, nông thôn, ở các thị trấn trong dạng game tu tiên".

## Bảy màn
| Màn | Tên trong game | Cảm giác | Nhận ra ngay nhờ | Màu |
|---|---|---|---|---|
| `pine` | Dark pines | rừng thông cổ, u ám | thân xoắn, mạng nhện, cầu đá | lam đen |
| `wisteria` | Wisteria garden | mộng mơ | giàn tử đằng, cổng trăng, cầu gỗ, ao sen, cánh hoa rơi | tím lam, hồng khói |
| `town` | Cloud market | chợ tu tiên | tiệm đan, lò rèn kiếm, cột linh thạch, cờ mây | lam thép, lam sáng |
| `rice` | Rice village | thôn quê yên ả | cối xay nước, nhà tranh, ruộng bậc thang, trâu, bí đỏ | nâu đất, vàng rơm |
| `city` | Lantern city | kinh thành đêm hội | tửu lâu, tháp trống, cột rồng, đèn lồng, sạp hàng | đỏ mận, vàng đèn |
| `palace` | Moonlit palace | sang trọng | cột sơn son chạm vàng, bình phong lụa, tường rồng, kiệu, nền đá chạm | lam đêm, vàng ấm |
| `ghost` | Hollow village | ma quái | nhà sập, cây treo bùa, xác thuyền, cầu gãy, đầm nước đen | lục xám, sương dày |

Cả bảy cùng nét mực, cùng ánh trăng, cùng tông tối để chữ trắng đọc rõ. Trong một trang chỉ có một màn: **không bao giờ đổi màn khi đang gõ**.

## Đổi màn khi nào
- Mặc định: xong một trang thì sang màn kế; ngày trong tháng chọn màn đầu. Trong Settings, Chase, Place có thể chọn cố định một màn.
- Gõ lại từ đầu khi chưa xong trang thì giữ màn cũ.
- Lúc đọc kết quả, tranh của màn kế được tải sẵn. Tải chưa kịp thì trang đó vẫn chạy ở màn cũ.
- Màn nào thiếu tranh hoặc tải hỏng thì về rừng thông.

## Cách làm để không lặp
Giống rừng: mỗi màn là một bộ mảnh rời (4 đến 8 cây hoặc nhà cao, 10 vật thấp, 4 dải treo trên, 3 dải đất, 4 cảnh riêng), máy rải ngẫu nhiên theo hạt giống, không phải một bức tranh lặp.

## Tham khảo
Chỉ đọc bài viết, **chưa xem được màn hình** của các game này:
- Alto's Odyssey: mỗi vùng một bảng màu và một thứ nhận ra ngay, nối bằng ánh sáng chung ([TechCrunch](https://techcrunch.com/2018/02/12/altos-adventure-sequel-altos-odyssey-launches-on-ios-on-february-22/?ncid=rss), [Business Insider](https://businessinsider.in/entertainment/altos-odyssey-how-the-team-behind-altos-adventure-came-up-with-one-of-the-best-smartphone-games-ever-made/slidelist/63021148.cms)).
- Muramasa: được khen vì nền nhiều lớp vẽ tay, bị chê vì cảnh lặp lại ([Giant Bomb](https://giantbomb.com/wiki/Games/Muramasa_The_Demon_Blade), [GamesRadar](https://gamesradar.com/muramasa-the-demon-blade-review/2)).

## Nguồn tranh
Bốn màn đầu: 18 tờ vẽ bằng Gemini ngày 02/01/2027 từ tranh rừng của chính mình, nền xanh #00C040. Prompt ở `tmp/shots/scripture/gemini-man/`, tranh gốc ở `tmp/shots/scripture/rung/canh/<màn>/` (không vào git).

## Vật để chém theo màn

- Rừng thông, làng hoang: cỏ, bụi, dương xỉ, nấm, cành khô, dây rủ.
- Vườn tử đằng: cỏ, bụi, dương xỉ, nấm và đèn lồng.
- Cung trăng: bụi cây, cây con và đèn lồng, không có cành rêu.
- Thành, trấn, thôn: đồ của chính nơi đó.

Vật cản, trò của kẻ cướp và người dân: [VAT_CAN_TUNG_MAN.md](VAT_CAN_TUNG_MAN.md).

Danh sách ở `placeKits` trong `src/scripture/swordsman/world/props.js`. Kiểm tra bằng phím thật: `scripts/scripture/places.mjs`.
