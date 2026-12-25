# Dựng hình 3D

Các script này sinh ra mọi mô hình, chân dung, ảnh bề mặt và bầu trời trong `apps/web/public/assets`. Chỉ cần chạy lại khi muốn **đổi hình**. Chạy web thì không cần Blender.

## Cần có

- Blender 5.3 kèm tiện ích MPFB và bộ tài nguyên MakeHuman (CC0). Đặt `BLENDER_USER_RESOURCES` vào thư mục chứa MPFB.
- Ảnh từ Poly Haven (CC0). Đặt `SVH_POLYHAVEN` vào thư mục đó.

## Chạy

Mở cửa sổ lệnh tại `tools/blender`:

| Muốn đổi | Lệnh |
| --- | --- |
| Ảnh bề mặt, bầu trời, `library.json` | `blender -b --python surfaces.py` |
| Thuyền, nhà, cây, cọc... | `blender -b --python props.py -- thuyen-chien` (hoặc `all`) |
| Nhân vật có cử động | `blender -b --python figures.py -- game:ngo-quyen` |
| Lính trong đám đông | `blender -b --python figures.py -- crowd:linh-viet:idle` |
| Chân dung cạnh lời thoại | `blender -b --python figures.py -- portrait:ngo-quyen` |

## Tệp nào làm gì

- `people.py`: khuôn mặt, dáng người, trang phục của từng nhân vật. Thêm nhân vật mới thì sửa ở đây.
- `body.py`, `figure.py`, `wardrobe.py`: dựng thân người, may áo giáp, mũ, áo choàng.
- `motion.py`: các động tác (đứng, nói, ra lệnh, đi, đánh, chèo...).
- `scenery.py`: cảnh vật. `build.py`, `textures.py`, `bake.py`: công cụ dùng chung.

Trang phục, giáp trụ, thuyền và nhà cửa chỉ để minh họa, không phải phục dựng khảo cổ.
