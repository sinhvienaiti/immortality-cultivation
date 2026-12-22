# xa121

Sửa `src/ui/menu.ts`, `src/app/app.ts`, `src/ui/styles/game-css.ts`, `tests/ui/menu.test.ts`; thêm `public/assets/immortality-cultivation/ui/pause-panel/` và `xa121/`.

| Nguồn | Đích |
|---|---|
| 13 `*.v1.png` | `*.webp` (bỏ `.v1`) |
| `panel-frame.slice.json` | Giữ tên |

Lệnh từng ảnh: `cwebp -lossless -exact -q 100 "$src" -o "$dst"`.

WebP: 2190,125 KiB; lệch RGBA/alpha: 0. Test trước/sau: 3142/3145 qua, 3 bỏ qua; tsc: 0 lỗi. Không cờ: HTML trùng; pixel menu cô lập 0/255 tại 720p/1080p. Góc TL/TR/BL/BR, cả hai: 1,218/1,233/0,652/0,658. Console/404: 0.

Ảnh/JSON: `/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-08/tu-tien/pause-art/`.

Bỏ (b)/(c) theo phiếu. **chờ chủ duyệt xm80 để bật mặc định**.
