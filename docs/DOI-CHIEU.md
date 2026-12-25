# Đối chiếu code cũ với SRS mới

Ngày lập: 24/12/2026. Bản cũ được giữ nguyên ở nhánh `ban-thu-cu`.
Căn cứ: `AGENTS.md`, `docs/SRS.md`, `docs/user-stories.csv`.

## 1. Khác biệt lớn nhất

| Chủ đề | Bản cũ (PROJECT_BRIEF) | SRS mới | Xử lý |
| --- | --- | --- | --- |
| Tên | Hành Trình Sử Việt | Sử Việt Hành | Đổi theo mới |
| Lối chơi | 3 mức: thẻ tư liệu, nhập vai, màn 3D `tidal_ambush` | Một kiểu duy nhất: cảnh 3D, chọn phương án, kết cục, thử lại | Bỏ 3 mức và `tidal_ambush` |
| Phạm vi | Toàn bộ lịch sử, bảng `eras` | Một chương Bạch Đằng 938 | Bỏ `eras`; thời kỳ là một cột của chương |
| Vai trò | student, teacher, admin | player, editor, admin | Đổi |
| Lớp học | Có | Không, để ở hướng phát triển | Bỏ |
| Xác thực email | Không có | Bắt buộc trước khi đăng nhập | Làm mới |
| Socket.IO | Có | Không dùng | Bỏ |
| Băm mật khẩu | argon2 hoặc bcrypt | bcrypt | Dùng bcrypt |

## 2. GIỮ

| Phần | User story | Lý do |
| --- | --- | --- |
| Monorepo npm workspaces, TypeScript strict, ESLint, Prettier, ESM | Tất cả | Không mâu thuẫn với SRS |
| Khung NestJS, tiền tố `/api/v1`, Swagger `/docs` | US-36 | Đúng SRS mục 8 |
| Kiểm tra biến môi trường khi khởi động | US-36 | Không để thiếu cấu hình rồi mới lỗi |
| `DatabaseService` chỉ gọi stored procedure có tham số | US-36, US-39 | Đúng quy tắc bắt buộc |
| Migration runner: transaction, checksum, quay lui | NFR-09 | Checksum bảo đảm "không sửa file đã chạy" |
| `GET /health` | Vận hành | Đúng SRS mục 8 |

## 3. SỬA

| Phần | User story | Sửa thành | Lý do |
| --- | --- | --- | --- |
| Migration `0001` | Tất cả story dùng dữ liệu | Bảng theo SRS mục 7 | Bảng cũ sai mô hình. File này chưa từng chạy trên CSDL nào nên thay được |
| Cách nạp stored procedure | NFR-09 | Đưa vào migration đánh số, bỏ cơ chế chạy lại thủ tục mỗi lần | Đúng quy tắc "thêm file mới theo số thứ tự" |
| Kết nối CSDL | NFR-04 | Tách hai tài khoản: chạy migration và chạy API (chỉ có quyền EXECUTE) | API cũ dùng tài khoản db_owner |
| Kết nối CSDL | | Thêm cách nối qua named pipe trên máy cá nhân | TCP của SQL Server đang tắt, bật phải có quyền Administrator |
| Schema chương bằng Zod | US-23 đến US-28 | Schema theo cảnh, điểm chọn, phương án, kết cục | Schema cũ xoay quanh `tiers` và `mechanic` |
| Tài liệu cũ | | Chuyển vào `docs/luu-tru/` | Giữ để tra cứu, không còn là chuẩn |

## 4. BỎ

| Phần | Lý do |
| --- | --- |
| Bảng `eras`, `cards`, `card_sources` | SRS không có thẻ tư liệu |
| `mechanic`, `mechanic_config`, `tidal_ambush`, `tier_*` | SRS chỉ có một kiểu chơi |
| Vai trò `teacher`, lớp học | Ngoài phạm vi (SRS 10.3) |

## 5. CÒN THIẾU (tại thời điểm đối chiếu)

Toàn bộ 54 story đều chưa có. Code cũ mới có phần nền.

| Nhóm | Story B | Story N |
| --- | --- | --- |
| Tài khoản | 02, 03, 06, 36, 66 | 04, 07, 47, 50 |
| Chơi game | 01, 08, 09, 12, 13, 14, 15, 16, 17, 18, 39, 40, 48 | 05, 21, 43, 46, 63 |
| Tiến trình | 10, 11, 20, 37, 38 | 19, 49 |
| Soạn nội dung, xuất bản | 23, 24, 25, 26, 27, 28, 60, 61, 62, 68 | 29, 30, 51, 52 |
| Quản trị, vận hành | 32, 33 | 35, 41, 53, 54 |
| Tổng | 35 | 19 |

Tình trạng hiện tại của từng story nằm ở `docs/TIEN-DO.md`.

## 6. Chỗ tài liệu lệch nhau hoặc chưa rõ

| Vấn đề | Cách xử lý |
| --- | --- |
| `AGENTS.md` nhắc tới `docs/modules.csv` nhưng không có file này | Dùng bảng module ở SRS mục 5 |
| `docs/modules.png` thực ra là sơ đồ User Flow, không phải sơ đồ module | Vẫn dùng làm căn cứ luồng. Nhóm nên đổi tên file |
| ERD cho một cảnh có nhiều điểm chọn, nhưng luồng chơi chỉ mô tả một | Mỗi cảnh có đúng một điểm chọn (ràng buộc UNIQUE) |
| SRS đặt `FailedLogins`, `LockedUntil` trong Users, nhưng US-03 yêu cầu không lộ tài khoản có tồn tại | Tách bảng `LoginThrottles` theo mã băm email, để email không tồn tại cũng bị khóa tạm như nhau |
| US-39 nói chương nháp dành cho biên tập viên, nhưng API chơi trong SRS là của player | API chơi chỉ mở chương đã xuất bản. Biên tập viên xem nháp qua Xem trước (US-30) |
| SRS không nói có được sửa chương đang xuất bản | Phải gỡ xuất bản trước khi sửa nội dung, để chương đang chơi luôn thỏa BR-09 đến BR-12 |
| BR-12 chặn xuất bản khi còn cờ, còn US-01 cần chương Bạch Đằng mở | Nội dung mẫu viết theo đoạn chép trong *Đại Việt sử ký toàn thư* và *Tư trị thông giám*, có gắn nguồn |

## 7. Giá trị đề xuất đang dùng

Tất cả nằm trong `packages/shared/src/config.ts`: mật khẩu từ 8 ký tự, sai 5 lần khóa 15 phút, tối thiểu 30 FPS, chưa cam kết hỗ trợ điện thoại.
