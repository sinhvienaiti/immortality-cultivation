# Setting: Monkeytype có gì, mình lấy gì

Ngày 01/01/2027. Đã đọc tên và mô tả của mọi setting gốc (`config/metadata.tsx`), và các setting chủ dự án tự thêm (Typing Feel, gõ tiếng Việt, dịch Anh Việt, đọc to, Everyday, kho bài, ôn từ). Chỉ xem cách hoạt động, không chép code.

## Đã có từ trước chặng này
Mode, thời gian, số từ, lặp nhanh (Tab rồi Enter), cỡ chữ, tiếng phím và âm lượng, kiểu con trỏ (phần thưởng), giảm chuyển động, che khi rời trang, nghĩa và phiên âm.

## Đưa sang ở chặng 5
| Setting | Ở đâu trong game | Nguồn |
|---|---|---|
| Punctuation, Numbers | Page, thanh trên | gốc |
| Stop at a mistake, Expert, Master, Blind | Rules | gốc |
| Zen, My text, Review, Everyday | Page | gốc và của bạn |
| Live speed, live accuracy | Screen | gốc |
| Pace caret (mức quen, mức tốt nhất) | Screen | gốc |
| Một hoặc ba hàng, bàn phím trên màn, con trỏ trượt | Screen | gốc |
| Day, Night, As system | Look | gốc, rút còn hai nền |
| Line font (Clean, Book, Typewriter) | Look | gốc |
| Báo Caps Lock | luôn bật | gốc |
| History | thanh trên | gốc |
| Copy, Recall, Listen, Fill the gaps, Order the words | Page, Practice | của bạn |
| Mistakes count: Every one, Once per letter, Only if left wrong | Rules | của bạn (ignore repeated, forgive corrected) |
| Backspace first | Rules | của bạn (keep first wrong letter) |
| Letter effect, Effect strength | Look | của bạn (Typing Feel); mặc định Minimal |
| Read aloud, tốc độ, âm lượng | Learning | của bạn |
| Nguồn từ: cấp, chủ đề, loại từ, ngữ pháp | Page | của bạn |
| Gõ tiếng Việt | tự bật theo trang | của bạn |

"Once per letter" và "Only if left wrong" chỉ đổi độ chính xác **hiển thị**. Mực thưởng vẫn tính theo mọi lỗi, và màn kết quả nói rõ con số đó.

## Thêm đêm 02/01/2027
Chủ dự án: "tôi thấy nó còn thiếu khá nhiều thứ setting". Bảng giờ có tám mục (Page, Rules, Chase, Learning, Sound, Screen, Look, Backup) và một ô tìm, gõ tên là ra, không phải nhớ mục.

| Setting | Ở đâu | Ghi chú |
|---|---|---|
| Thời gian và số từ tự đặt (5–600 giây, 5–500 từ) | Page, "My own" | hiện thêm một nút ở thanh trên |
| Chữ thường, chữ hoa | Page | |
| Backspace: về từ sai, chỉ trong từ, tắt | Rules | Stop cần Backspace thì vẫn dùng được |
| Space sớm là lỗi và ở lại từ | Rules | strict space |
| Tốc độ thấp nhất, độ chính xác thấp nhất | Rules | xét từ giây thứ 8; trang bị dừng nói rõ vì sao |
| Quick restart: Off, Esc, Tab, Enter | Rules, dòng đầu | một phím là ra trang mới, cả ở màn kết quả. Off: Tab rồi Enter. Chọn Esc thì Tab mở Settings. Trang Zen: Enter vẫn là kết thúc trang |
| Gõ lại đúng trang vừa rồi | màn kết quả, "Same page again" | trả mực như lần lặp |
| Ẩn hiện từng con số, gợi ý phím, báo Caps Lock | Screen | |
| Speed in, Two decimals | Screen | WPM, CPM, WPS, CPS, WPH. Số mỗi giây có ít nhất một chữ số lẻ, số mỗi giờ làm tròn. Bản lưu và sàn tốc độ vẫn dùng WPM |
| Độ rộng dòng, ẩn chữ thừa | Text | |
| Con trỏ: nhảy, nhanh, vừa, chậm; cỡ chữ 175 % | Screen | |
| Thời gian trên màn kết quả | kết quả | |
| Place (màn chạy) | Chase | mặc định đổi màn sau mỗi trang, hoặc giữ một màn mình thích |
| Chatter (thoại của ba nhân vật) | Chase | Off, Now and then (mặc định), Often |
| Cảnh vật rõ hay mờ | Chase | chữ dễ đọc hơn khi để mờ |
| Phím sai có tiếng riêng hay không | Sound | |
| Chép thiết lập ra chữ, dán vào, đặt lại | Backup | chỉ thiết lập; mực, đồ, trang cũ giữ nguyên |

## Bố cục và theme (02/01/2027, sau khi chủ dự án so với Monkeytype)
Chủ dự án: "tôi thấy cách bố cục của monkey vẫn đẹp hơn bạn rất nhiều". So hai bên thì đúng vậy; đã sửa theo cách của mình, không chép code hay CSS.

| Chỗ thua | Đã sửa |
|---|---|
| Chữ trần đè lên cảnh, khó đọc | chữ đứng trên nền trơn của theme, nền tan dần xuống chỗ chạy (`--fog` đo theo đáy dòng chữ) |
| Mỗi thứ một lề | tên, thanh chọn, số liệu, dòng chữ, chân trang chung một cột (`--col`) |
| Thanh chọn rời rạc hai hàng | gom ba nhóm có khung; điện thoại vuốt ngang |
| Quá nhiều số | mặc định còn thời gian, flow, khoảng cách tới kẻ cướp; Ink và Next goal bật lại ở Screen |
| Settings không giải thích, nút so le | trái: tên và một câu (`ui/notes.ts`); phải: nút bằng nhau, mục chưa chọn cũng có khung |
| Ô My text nhỏ | cao 14 dòng, rộng hết bảng |

Bảng giờ có chín mục: Page, Rules, Chase, Learning, Sound, **Theme**, **Text**, Screen, Backup. Mục Look bỏ; chuyện chữ dời từ Screen sang Text. Chân trang có nút Theme và Font.

| Setting mới | Ghi chú |
|---|---|
| Theme: 12 bảng màu, theo máy, hoặc tự phối 6 màu | `ui/themes.ts`; kiểm thử giữ độ tương phản từ 4,4:1. Tự phối mà khó đọc thì có câu nhắc |
| Font: 8 lựa chọn, có font tự điền tên | Clean, Plain, Book, Novel, Wide, Typewriter, System, My own |
| Weight | Light, Medium, Bold |
| Behind the words | nền trơn, hoặc sương để lộ cảnh |

Bản lưu cũ: theme "day" khi đang bật kiếm khách đổi thành Moonlit, vì trước đây trang đó vốn luôn tối.

## Trang Settings rộng, biểu tượng, 42 theme (02/01/2027, sau khi mở Monkeytype thật)
Chủ dự án đăng nhập Monkeytype để xem trực tiếp: "hiện tại nhiều cái bạn làm vẫn chưa đạt". Đo ở 1600×900 rồi làm lại theo cách của mình, không chép code, CSS hay bảng màu.

| Bên họ | Mình đã làm |
|---|---|
| Settings là cả một trang cuộn, có hàng tên mục | trang phủ kín, mọi mục nối nhau, tên mục dính ở đầu trang, bấm là nhảy tới; ô tìm rộng hết cột |
| Nút bằng nhau bên phải; danh sách dài xuống hàng riêng | như vậy (`picks()` tự chọn số cột, không để nút lẻ) |
| Rất nhiều theme, mỗi theme mang màu của nó | 42 theme, cộng "As this computer" và "My own colours"; mỗi theme một thanh với ba chấm màu |
| Bấm tên theme ở chân trang là đổi ngay | `ui/picker.ts`: danh sách mở cạnh nút, lướt tới đâu trang đổi tới đó, Enter giữ, Esc trả lại. Font cũng vậy |
| Biểu tượng nhỏ ở mọi nút | 25 biểu tượng nét mực, một tấm tranh dùng làm mặt nạ nên luôn theo màu chữ (`ui/icons.ts`) |
| Chân trang nhỏ, chữ trần | bỏ khung; cảnh tan vào nền trước khi tới chân trang |
| Hàng chữ 1,6 | 1,7 (trước 1,9) |
| Kết quả: hai số lớn bên trái, biểu đồ bên phải | như vậy; bảng số dời xuống cuối để Tab + Enter vẫn là trang mới |

| Setting mới | Chỗ | Lựa chọn |
|---|---|---|
| Change of theme | Theme | Never, Any, Dark, Light; chỉ đổi giữa hai trang |
| Swap | Theme | chữ sắp gõ sáng hơn chữ đã gõ |
| Stands out | Text | Nothing, Letter, This word, Word + 1, Word + 2, Word + 3. Tính cả từ đầu hàng sau. Quái, bẫy và vàng giữ màu riêng |
| Written words | Text | Stay, Fade, Vanish, Dots. Mỗi chữ trong từ đúng thành một chấm ngay chỗ cũ. Từ sai vẫn đọc được |
| Wrong letters | Text | Marked, Below, Instead, Both. Với Both, chữ vừa gõ ở trên, chữ đúng nhỏ ở dưới |
| Caret | Text | Bar, Block, Frame, Underline, None (dáng lấy từ rương chỉ đi với Bar) |
| Pace caret | Text | thêm Last page và I set it (10–250 WPM) |
| Word speed | Screen | Off, On. Từ thứ hai mới thấy tốc độ của từ vừa xong, tính cả dấu cách kết từ và trừ thời gian tạm dừng |
| Number size | Screen | Small, Large. Cỡ chung của tốc độ trang, độ chính xác và tốc độ từ |
| Left to go | Screen | Number, Bar, Both, Flash. Cứ gõ đủ 15 giây hoặc 10 từ thì hiện số trong 1,5 giây. Còn 5 giây hoặc 5 từ thì giữ số đến hết trang. Khi ẩn vẫn chừa chỗ |
| Order | My text | As written, Shuffled |
| Open a text file, Clear | My text | tệp .txt, .md |

### Cảnh hiện xuyên qua nền theme (02/01/2027)
Chủ dự án: "k nên che mất cả khung cảnh như vậy, nên làm kiểu mờ mờ xuyên thấu". Giờ một lớp mỏng màu theme phủ cả trang (`--veil`), sau dòng chữ là một vùng đậm hơn viền tan mềm (`--patch`). Menu có lớp mờ riêng, biến mất khi gõ. Theme sáng cần lớp dày hơn vì cảnh là cảnh đêm.

Chase › Behind the words: **See-through** (mặc định), Open (thấy cảnh rõ nhất), Plain (nền trơn như trước). Đo ở 8 cặp theme và cảnh: chữ tương phản từ 4,2:1 ở chỗ xấu nhất; khung hình không chậm đi.

Cùng lượt: mục bật/tắt thành hai nút Off và On; mục ba lựa chọn đều nằm cột phải, không còn so le.

## Bỏ, và lý do
| Setting | Lý do |
|---|---|
| Freedom (mở lại từ đúng) | từ đã trả thưởng không mở lại |
| Funbox, layout, British English, lazy mode | ngoài mục tiêu |
| Tape (một dòng chạy ngang) | phá bố cục ba hàng và hàng nghĩa dưới từ; chọn One row thì gần giống |
| Colourful, ảnh nền tự chọn | làm rối |
| Time warning | cần âm thu thật |
| Command line | thay bằng ô tìm trong bảng thiết lập |
| Quảng cáo, tài khoản, lưu kết quả lên mạng | thuộc trang web của họ |
| Kiểu, cỡ, màu, vị trí của ô dịch | nghĩa có hàng riêng, không che chữ |
| Số bài mỗi phiên | "One more page" đã làm việc này |
| Chọn giọng đọc | kit tự chọn giọng |

## Đối chiếu từng lựa chọn với Monkeytype (02/01/2027, tối)
Chủ dự án hỏi Quick restart đâu, rồi hỏi "sao lại làm dở? vậy là có những gì chưa hoàn thiện nữa vậy?". Mục đó từng có với tên "New page" và hai lựa chọn. Lần này so từng setting và **từng lựa chọn** với `packages/schemas/src/configs.ts`. Quick restart đã đủ bốn.

### Chữ và số trên trang (02/01/2027)
Giữ mặc định của bản cũ. Từ đang gõ sáng nhất, từ kế dịu hơn. Số tốc độ đứng cùng hàng với độ chính xác, nhãn đơn vị nhỏ hơn số. Nút năm hoặc sáu lựa chọn xếp lại trên điện thoại.

Đối chiếu thêm qua mô tả ảnh của [Monkeytype](https://github.com/monkeytypegame/monkeytype/discussions/1892), [osu!mania](https://tl.net/forum/games/94258-game-osu?page=296) và [Forza Horizon 5](https://forums.forza.net/t/festival-playlist-events-and-rewards-jan-30-feb-6-summer-s43/759289?page=3). Chưa mở được ảnh gốc. Điểm dùng ở đây là tách tốc độ từng từ khỏi tốc độ chung, giữ dấu % sát độ chính xác và đặt đơn vị ngay cạnh tốc độ.

### Có rồi nhưng thiếu lựa chọn
| Setting | Mình có | Còn thiếu |
|---|---|---|
| Keyboard | bật, tắt, sáng phím sắp gõ | sáng phím vừa gõ, đứng yên, kiểu xếp phím, chữ hoa hay thường, cỡ. Bật bàn phím thì kiếm khách bị ẩn |
| Left to go | số, thanh, cả hai, hiện theo mốc | màu, độ đậm |
| Pace caret | năm kiểu tốc độ | dáng riêng; tự bật khi gõ lại cùng trang |
| Change of theme | mọi, tối, sáng | chỉ trong các theme yêu thích; chọn theme sáng và tối đi theo máy |
| Mistake sound | bật, tắt | chọn tiếng |
| Passage | ba mức | chọn đúng bài, tìm, đánh dấu yêu thích |
| Line width | ba cỡ | số tự đặt |

### Luật gõ và hàng chữ (02/01/2027)
Giữ mặc định của trang cũ. Qua mô tả ảnh Settings của [God of War Ragnarök](https://caniplaythat.com/2022/11/03/god-of-war-ragnarok-accessibility-menu-deep-dive/) và [The Last of Us Part II](https://www.famitsu.com/news/202006/15200091.html), các lựa chọn cùng việc nằm gần nhau, có lời giải thích ngay khi chọn. Chưa mở được ảnh gốc. Ở đây hai ngưỡng tốc độ nằm liền nhau, mỗi dòng có một câu giải thích dưới tên.

| Setting | Chỗ | Cách dùng |
|---|---|---|
| End on the last word | Rules | Tắt sẵn. Gõ đủ số chữ của từ cuối thì xong dù từ sai. Chỉ dùng khi chép trang có số từ, tắt Stop at a mistake. Bỏ qua trang tiếng Việt để chờ dấu |
| Lowest word speed | Rules | Tắt sẵn. Chọn 5–200 WPM. Tính từ lúc xong từ trước, kể cả dấu cách kết từ nếu có. Bỏ qua từ đầu và từ vừa qua một lần nghỉ. Chậm hơn mức chọn thì dừng ngay khi xong từ |
| Clear a wrong word | Rules | Tắt sẵn. Phím sai xóa cả từ đang gõ, lỗi vẫn tính. Không dùng ở Zen, trang tiếng Việt hay bài luyện đặc biệt |
| Opposite Shift | Rules | Tắt sẵn. Dùng tay kia giữ Shift khi gõ chữ hoa và ký hiệu. B, Y, 6 và phím cách nhận cả hai bên. Bỏ qua lúc ghép chữ và trên trang tiếng Việt |
| Rows | Text | Three như cũ, One hoặc Full. Full hiện nhiều hàng nhất mà cửa sổ chứa được ở phía trên con đường; cảnh và nhân vật không đổi chỗ |
| Row change | Text | Smooth như cũ, hoặc Jump để đổi hàng ngay. Con trỏ vẫn theo Caret motion |
| Away reminder | Screen | Bật sẵn. Tắt thì khi rời trang, chữ vẫn rõ và không hiện lời nhắc. Đồng hồ vẫn dừng |

### Chưa có, hợp với game
Báo sắp hết giờ, danh sách từ đã gõ kèm màu nhanh chậm ở kết quả, trung bình 10 trang gần nhất lúc gõ, biểu đồ bắt đầu từ 0, dòng chạy ngang (Tape).

### Chưa có, vẫn đề nghị bỏ
Funbox, British English, lazy mode, đổi layout phím, ảnh nền tự chọn, nhiều màu, không lưu kết quả, command line, quảng cáo, mở lại từ đúng (Freedom: từ đó đã trả thưởng).

## Điểm số (02/01/2027, chủ dự án: "nên tạo thêm phần này để tăng sự ganh đua, tranh đấu")
- Khác Linh Mặc: Linh Mặc đo theo mức quen của từng người, **điểm giống nhau cho mọi người** nên so được với nhau. Số ở `SCORE` trong `rules.ts`.
- Từ đúng: 10 điểm mỗi chữ cái × chuỗi × (1 + tốc độ 10 giây gần nhất / 100). Từ từng gõ sai chỉ được nửa. Mỗi phím sai trừ 20, không xuống dưới 0.
- Hạ quái 100, qua bẫy thấy được 60, nhặt quà 150. Không sai phím nào: thêm 10 %. Bắt được kẻ cướp: thưởng cả phần trang chưa gõ, nên bắt sớm không thiệt.
- Hạng C, B, A, S, SS theo điểm mỗi phút, không tính thưởng cuối trang.
- Kỷ lục giữ riêng cho từng cỡ trang, từng bài, và từng vai (đuổi, chạy trốn, không rượt đuổi). Đang gõ mà vượt thì số đổi vàng, ghi "new best".
- Tắt ở Settings → Screen → While typing → Score. Zen và Blind không hiện điểm.
- `ScriptureResult.score` đã gửi cho game, để sau làm bảng xếp hạng hoặc đấu nhiều người.
