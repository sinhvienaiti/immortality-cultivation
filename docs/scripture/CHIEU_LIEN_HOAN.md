# Chiêu liên hoàn của kiếm khách

Chủ dự án, 01/01/2027: "phải chế thêm ra nhiều chiêu thức liên hoàn… chém liên tục, chém xoay, chém ra kiếm khí, chọc liên hoàn, chém ngang dọc chéo, nhảy lên lộn xuống, chém từ trên cao… phải là các loại chiêu thức random tung ra để cảm giác không bị lặp đi lặp lại". Bảy đòn cũ là quá ít.

## Cách chạy
- Đơn vị mới là **chiêu**: chuỗi 3–6 **nhát**, mỗi phím đúng một nhát. Hình thu của nhát trước chính là thế lấy đà của nhát sau, nên chuỗi chảy liền.
- **Túi xáo bài:** xáo hết các chiêu rồi rút lần lượt, hết túi mới xáo lại; chiêu đầu túi mới khác chiêu cuối túi cũ. Hai chiêu liền nhau không mở bằng cùng một hình; một hình chạm không lặp lại trong 6 nhát gần nhất.
- Chọn chiêu vừa với số chữ còn lại của từ. **Hết từ là đòn kết**, rút từ túi riêng 6 đòn. Chiêu chưa hết mà hết từ thì cắt sang đòn kết.
- Hạt giống lấy theo lượt gõ, nên hai lượt khác nhau ra chuỗi khác nhau; kiểm tự động thì cố định.
- Gõ sai cắt chiêu; sau khi tỉnh rút chiêu mới.
- Flow từ ×1,5: thêm chiêu có kiếm khí và lốc xoáy vào túi với trọng số gấp đôi.

## Tờ tranh mới, mỗi tờ sáu hình, ba nhát: chạm, thu, chạm, thu, chạm, thu
| Tờ | Chiêu | Nhát 1 · 2 · 3 | Loại vệt |
|---|---|---|---|
| `lien` | Chọc liên hoàn | đâm cao · đâm giữa · đâm thấp | thrust |
| `thaptu` | Ngang, dọc, chéo | chém ngang · bổ dọc · hất chéo | cut |
| `khi` | Kiếm khí | phóng ngang một tay · phóng dọc · phóng hất lớn | wave |
| `lon` | Lộn người bổ xuống | nhảy chém · lộn ngược chém · từ trên cao bổ xuống | cut, ring, slam |
| `loc` | Lốc xoáy | quét · quét thấp quay lưng · xoay trên không | ring |
| `cam` | Cắm kiếm | bổ trên không · cắm thẳng xuống đất · rút ngược lên | cut, plunge, cut |
| `rut` | Rút kiếm lướt | rút chém một tay · lướt dài · xoay người chém | cut, dash, cut |
| `vu` | Múa kiếm | chém một tay · chém ngược tay · đá cao | cut, cut, kick |

Thứ tự hình: nhát 1 là hình 1–2, nhát 2 là 3–4, nhát 3 là 5–6. Ngoại lệ: `lon` nhát 1 = 1, nhát 2 = 3 rồi 4 (hình 2 là nối), nhát 3 = 5–6; `loc` nhát 1 = 1 rồi 2, nhát 2 = 3 rồi 4, nhát 3 = 5 rồi 6; `cam` nhát 1 = 1 rồi 2, nhát 2 = 3 rồi 4, nhát 3 = 5–6.

## Chiêu ghép, dùng cả tờ cũ
Tám chiêu trên, và:
1. chéo → hất → xoay
2. thấp → hất → nhảy chém
3. đâm → chọc 2 → chọc 3 → xoay người chém
4. ngang → bổ dọc → hất chéo → kiếm khí dọc
5. xoay → quét → xoay trên không
6. rút chém → lướt → chém thấp → hất
7. chém một tay → ngược tay → chéo → xoay
8. chọc 1 → chọc 2 → chọc 3 → kiếm khí ngang
9. hất → nhảy chém → lộn → bổ xuống
10. thấp → quét → đá cao → bổ dọc
11. kiếm khí ngang → kiếm khí dọc → lướt
12. chéo → ngược tay → đâm → hất chéo → xoay trên không
13. bổ trên không → cắm → rút ngược → xoay
14. ngang → xoay người chém → ngang ngược tay → bổ dọc

**Đòn kết:** `ket` · nhảy chém · bổ xuống sau lộn · cắm kiếm · kiếm khí hất lớn · xoay trên không.

Thiếu tờ nào thì chiêu dùng tờ đó tự rời túi.

## Vệt theo loại
`cut` cung bám mũi kiếm · `thrust` mũi xuyên · `ring` vòng quanh người · `wave` lưỡi kiếm khí rời kiếm bay ngang màn, sắc, có đuôi · `slam` bổ dài và vòng chấn đất · `plunge` cột lửa dọc và nứt đất · `dash` vệt dài ngang theo đường lướt · `kick` cung gió ngắn, ít lửa.

## Hợp đồng thêm giữa hai làn mã
`blow` thêm `kind` (một trong tám loại), `beat` (thứ tự nhát trong chiêu, từ 0), `last` (nhát cuối chiêu). `wave`: `hit` nằm xa hơn mũi kiếm 150–220 đơn vị và `contact` là lúc lưỡi khí tới nơi. Thiếu `kind` thì coi là `cut`.

## Học từ
Đọc mô tả, không xem phim: Devil May Cry 3, kiếm Yamato có chuỗi ba nhát, lướt chém dài, chuỗi trên không và chém không gian (https://giantbomb.com/wiki/Characters/Vergil); người làm game 2D khuyên dồn sức vào thế lấy đà và thế cuối, bỏ hình giữa và thay bằng vệt lớn (https://www.slynyrd.com/blog/2018/9/8/pixelblog-9-melee-attacks); thế chính phải mạnh và cực đoan thì mới đẹp (https://gamedeveloper.com/art/5-tips-for-making-great-animations-for-2d-games).
