# Tiến độ dự án Sử Việt Hành

Cập nhật: 24/12/2026, nhánh `feat/align-with-srs`. Bản cũ nằm ở nhánh `ban-thu-cu`.

## 1. Tóm tắt

- 54/54 user story đã có code và test: 35 story B, 19 story N.
- "Đã test" ở đây là test tự động đạt trên máy cá nhân. Chưa có người dùng thật chơi thử, chưa chạy trên máy chủ Khoa.
- Chương Bạch Đằng dài 17 cảnh, 28 kết cục sai, 119 lời thoại, kể từ năm 930 đến năm 939. Có một chỗ rẽ hai nhánh (thuyền nhẹ hoặc phục binh).
- Nhân vật, thuyền, nhà cửa đã là mô hình 3D thật, dựng bằng `tools/blender`. Âm thanh và nhạc do trình duyệt tự tạo, chưa có giọng đọc.
- Nội dung sử chưa được người duyệt.

Kết quả lần chạy cuối:

| Bộ kiểm tra | Kết quả |
| --- | --- |
| Test đơn vị (shared, api, web) | 14 + 40 + 116, đạt hết |
| Test tích hợp API với SQL Server thật | 138, đạt hết |
| Test trình duyệt Playwright | 25 đạt: 20 trên Chrome, 5 bài chính trên Edge |
| Typecheck, lint, định dạng, build | Không lỗi |
| `npm audit` | 0 lỗ hổng |

### 1a. Quy tắc nguồn cho lời thoại

Thức duyệt ngày 25/12/2026: lời thoại hư cấu được khai báo `"fiction": true` trong tệp seed thay vì phải có nguồn. Hiện có 73 câu như vậy. `seed.test.ts` chỉ cho phép nhãn này ở lời thoại, không kèm nguồn, không chứa con số nào. Cảnh, lựa chọn, kết cục, giới thiệu, tóm tắt vẫn bắt buộc có nguồn hoặc cờ "cần kiểm chứng". Test không tự biết một câu có nhắc sự kiện thật hay không, nên thêm câu hư cấu mới thì người viết phải tự rà.

### 1b. Tốc độ khung hình

Đo ở 1920×1080, mức đồ họa vừa, card tích hợp AMD Radeon: 17 cảnh đạt từ 36 đến 61 FPS. Thấp nhất là "phuc-binh" (36) và "ba-nghin" (38).

## 2. Story đã xong

Loại test: **ĐV** đơn vị; **SQL** gọi API thật trên SQL Server; **GD** giao diện với API giả; **TD** trình duyệt thật, chạy cả web, API và CSDL.

### Ưu tiên B

| Mã | Tôi muốn | Loại test |
| --- | --- | --- |
| US-01 | xem trang giới thiệu và danh sách chương | SQL, GD, TD |
| US-02 | đăng ký tài khoản, đồng ý điều khoản | ĐV, SQL, GD, TD |
| US-03 | đăng nhập và vào đúng nơi mình được phép | SQL, GD, TD |
| US-06 | đăng xuất khỏi tài khoản | SQL, GD, TD |
| US-08 | xem trạng thái của từng chương | SQL, GD |
| US-09 | bắt đầu một chương mới | SQL, GD, TD |
| US-10 | tiếp tục từ điểm đã lưu | SQL, GD, TD |
| US-11 | chơi lại chương từ đầu | SQL, GD |
| US-12 | xem cảnh 3D, điều khiển trong cảnh và xem lại hướng dẫn điều khiển | GD, TD |
| US-13 | đọc lời thoại, chú thích trong cảnh và bỏ qua đoạn đã xem | GD |
| US-14 | chọn một phương án ở điểm chọn | SQL, GD, TD |
| US-15 | xem kết cục khi chọn sai, kèm giải thích | GD, TD |
| US-16 | xem nguồn tư liệu của phần giải thích | GD, TD |
| US-17 | thử lại ngay tại điểm chọn vừa sai | SQL, GD, TD |
| US-18 | hoàn thành chương và xem tổng kết | SQL, GD, TD |
| US-20 | tạm dừng, thoát hoặc tải lại trang giữa chừng rồi chơi tiếp | SQL, GD, TD |
| US-23 | tạo và sửa chương (tên, mô tả, thời kỳ) | SQL, GD, TD |
| US-24 | thêm, sửa, sắp xếp cảnh và gắn tài nguyên 3D cho cảnh | SQL, GD, TD |
| US-25 | tạo điểm chọn, phương án, đánh dấu đúng hoặc sai, nơi dẫn tới | ĐV, SQL, GD, TD |
| US-26 | soạn kết cục sai và nội dung giải thích | ĐV, SQL, GD, TD |
| US-27 | quản lý nguồn tư liệu và gắn nguồn vào cảnh, kết cục | SQL, GD, TD |
| US-28 | đánh dấu cần kiểm chứng cho nội dung chưa có nguồn | SQL, GD, TD |
| US-32 | xem danh sách người dùng, khóa hoặc mở khóa tài khoản | SQL, GD, TD |
| US-33 | đổi vai trò của người dùng | ĐV, SQL, GD |
| US-36 | xác thực và kiểm tra quyền với mọi chức năng cần đăng nhập | SQL |
| US-37 | tự lưu tiến trình tại mỗi điểm chọn và giữ tiến trình nhất quán | SQL, GD |
| US-38 | ghi lại mỗi lựa chọn của người chơi | SQL |
| US-39 | gửi dữ liệu chương theo từng phần và tự chấm lựa chọn của người chơi | SQL, TD |
| US-40 | tải trước tài nguyên 3D và hiện tiến độ tải | SQL, TD |
| US-48 | được báo rõ khi thiết bị hoặc trình duyệt không hỗ trợ chạy 3D | GD, TD |
| US-60 | soạn lời thoại và chú thích cho từng cảnh | SQL, GD, TD |
| US-61 | soạn phần giới thiệu bối cảnh và tóm tắt diễn biến thật của chương | SQL, TD |
| US-62 | đặt thứ tự và trạng thái hiển thị của chương (mở, sắp ra mắt, ẩn) | SQL, GD, TD |
| US-66 | xác thực email sau khi đăng ký | SQL, GD |
| US-68 | kiểm tra, xuất bản và gỡ xuất bản một chương | SQL, GD, TD |

### Ưu tiên N

| Mã | Tôi muốn | Loại test |
| --- | --- | --- |
| US-04 | đặt lại mật khẩu khi quên | SQL, GD, TD |
| US-05 | chơi thử mà không cần tài khoản | SQL, GD, TD |
| US-07 | xem, sửa hồ sơ và đổi mật khẩu | SQL, GD, TD |
| US-19 | xem lại các kết cục mình đã mở | SQL, GD, TD |
| US-21 | chỉnh âm thanh, chất lượng đồ họa và được gợi ý giảm đồ họa khi máy yếu | GD, TD |
| US-29 | gửi duyệt, duyệt hoặc từ chối nội dung trước khi xuất bản | SQL, GD, TD |
| US-30 | xem trước chương như người chơi | GD, TD |
| US-35 | xem thống kê người chơi | SQL, GD, TD |
| US-41 | ghi lại lỗi phát sinh và hiển thị trang lỗi thân thiện | SQL, GD, TD |
| US-43 | xem phần giới thiệu bối cảnh của chương trước khi bắt đầu | GD |
| US-46 | gửi phản hồi khi thấy nội dung sai hoặc có lỗi | SQL, GD, TD |
| US-47 | xóa tài khoản và dữ liệu của mình | SQL, GD, TD |
| US-49 | được báo khi mất kết nối mạng lúc đang chơi và chơi tiếp khi có mạng lại | GD, TD |
| US-50 | đăng nhập lại khi phiên hết hạn giữa lúc đang chơi | GD, TD |
| US-51 | xóa chương, cảnh, điểm chọn hoặc kết cục không còn cần | SQL, GD, TD |
| US-52 | quản lý tài nguyên 3D (tải lên, xem danh sách, đổi tên) | SQL, GD, TD |
| US-53 | xem và xử lý phản hồi của người chơi | SQL, GD, TD |
| US-54 | xem tiến trình của một người chơi cụ thể | SQL, GD, TD |
| US-63 | xem trang giới thiệu nhóm và danh mục nguồn tư liệu chung | SQL, GD, TD |

US-13 và US-43 không có bài trình duyệt riêng, nhưng mọi bài chơi trên trình duyệt đều đi qua màn giới thiệu và lời thoại.

## 3. Chưa kiểm tra thật

| Phần | Đang dùng gì thay thế | Cần làm gì |
| --- | --- | --- |
| Gửi email (US-02, 04, 66) | Ghi email thành tệp trong `apps/api/.outbox` | Điền `MAIL_*` của một dịch vụ SMTP thật rồi gửi thử |
| Máy chủ Windows của Khoa, HTTPS | Chưa có | Xin quyền truy cập, triển khai thử |
| Kết nối SQL Server qua TCP | Named pipe, vì TCP đang tắt trên máy này | Bật TCP bằng quyền quản trị, hoặc kiểm tra trên máy chủ Khoa |
| Tài khoản CSDL chỉ có quyền EXECUTE | Trên máy cá nhân, API dùng chung tài khoản với migration | Chạy `create-runtime-user.sql` trên máy chủ |
| 30 FPS trên máy cấu hình thấp | Đã đo trên card tích hợp AMD (mục 1b) | Đo thêm trên máy yếu hơn |
| Tải chương qua mạng | Chạy trên cùng một máy. Cả chương nặng khoảng 41 MB, tải hết trước khi vào cảnh đầu | Đo qua mạng của Khoa |
| Âm thanh | Chỉ kiểm tra là không báo lỗi, chưa ai nghe thử | Nghe thử, chỉnh âm lượng |
| Nhiều người chơi cùng lúc | Chưa thử tải | Thử khi đã có máy chủ |

## 4. Việc cần con người làm

Từ 24/12/2026 Thức làm tất cả các phần. Cột thứ hai là phân công gốc.

| Việc | Ai nên làm |
| --- | --- |
| Duyệt sử liệu và bản dịch. Nội dung viết theo *Đại Việt sử ký toàn thư* và *Tư trị thông giám*, đọc từ bản chữ Hán trên Wikisource. Cần đối chiếu với bản dịch tiếng Việt có xuất bản và ghi số trang vào `docs/doi-chieu-su.xlsx` (24 sự kiện, 131 mục có nguồn). AI đã dò 23 sự kiện theo bản dịch điện tử và ghi số tờ mộc bản; còn thiếu bản dịch cho S03 và chưa so với sách in | Thức |
| Đọc lại các kết cục sai. Phần hệ quả là giả định của trò chơi và đã ghi rõ như vậy | Trung |
| Đọc lại trang Điều khoản và quyền riêng tư (`/dieu-khoan`) | Trung, cả nhóm |
| Xem kỹ 17 cảnh, ghi lại chỗ nhân vật hoặc góc nhìn chưa ưng | Hữu |
| Đo FPS trên máy yếu, chỉnh góc nhìn và ánh sáng | Hữu |
| Chuẩn bị SMTP, CSDL và máy chủ Khoa; lịch sao lưu CSDL và thư mục `UPLOAD_DIR` | Thức |
| Xem lại code từng phần để giải thích được khi bảo vệ | Cả nhóm |
| Hỏi thầy: Socket.IO có bắt buộc không, thu thập dữ liệu người dưới 18 tuổi cần điều kiện gì | Cả nhóm |
| Chốt các số đề xuất trong `packages/shared/src/config.ts` và việc hỗ trợ điện thoại | Cả nhóm |
| Bổ sung `docs/modules.csv` (đang thiếu) và đổi tên `docs/modules.png` vì ảnh này là sơ đồ User Flow | Trung |

## 5. Cách chạy trên máy

Cần Node.js 24, SQL Server (bản Express được), Chrome hoặc Edge.

1. Cài thư viện: `npm install`, rồi `npm run build -w @su-viet/shared`.
2. Tạo CSDL, chạy trong thư mục `apps/api` bằng tài khoản quản trị SQL Server. Tự đặt mật khẩu:
   ```
   sqlcmd -S localhost -E -C -i db/setup/create-database.sql -v DB_NAME=su_viet DB_USER=su_viet_app DB_PASSWORD="<mật khẩu>"
   ```
   Muốn chạy test thì chạy thêm lần nữa với `DB_NAME=su_viet_test`.
3. Chép `apps/api/.env.example` thành `apps/api/.env`, điền `DB_PASSWORD`, `JWT_SECRET`, `SEED_PASSWORD`. Nếu SQL Server tắt TCP thì bỏ dấu `#` ở dòng `DB_PIPE`. Muốn chạy test thì tạo thêm `apps/api/.env.test` với `DB_NAME=su_viet_test`.
4. Tạo bảng và nạp dữ liệu:
   ```
   npm run db:migrate -w @su-viet/api
   npm run db:seed -w @su-viet/api
   ```
   Đã nạp chương bản cũ thì thêm `-- --replace` vào lệnh cuối: chương cũ được đổi tên thành "(bản cũ)" và ẩn đi, tiến trình của người chơi không mất.
5. Mở hai cửa sổ lệnh:
   ```
   npm run start:dev -w @su-viet/api
   npm run dev -w @su-viet/web
   ```
6. Vào http://localhost:3000. Tài liệu API ở http://localhost:4000/docs.

Ba tài khoản mẫu là `nguoichoi@suviet.test`, `bientap@suviet.test`, `quantri@suviet.test`, mật khẩu là giá trị `SEED_PASSWORD` trong `apps/api/.env`. Tài khoản mới đăng ký thì mở email mới nhất trong `apps/api/.outbox` để lấy liên kết xác thực.

Chạy test:

```
npm test
npm run test:db -w @su-viet/api
npm run test:e2e -w @su-viet/web
```

Không chạy hai lệnh cuối cùng lúc: cả hai đều dựng lại CSDL `su_viet_test`.

## 6. Đổi hình, tiếng mà không sửa code

- **Bố cục một cảnh:** sửa tệp trong `apps/web/public/assets/scenes/bach-dang/` (vị trí người, vật, góc máy, trời, nước, lửa, nhạc). Định dạng ở `packages/shared/src/scene-file.ts`.
- **Mô hình:** xem [tools/blender/README.md](../tools/blender/README.md), hoặc trỏ `"model"` trong tệp cảnh tới một tệp `.glb` khác.
- **Cả cảnh:** tải tệp lên ở trang Quản trị, mục Tài nguyên 3D, rồi chọn trong phần soạn cảnh.
- **Âm thanh:** đặt tệp vào `apps/web/public/assets/`, rồi thêm `"ambientSound"` vào tệp cảnh. Không có thì game tự tạo tiếng theo `noise` và `mood`.

## 7. Lưu ý khi triển khai

- `API_URL` của web được ghi cố định lúc build: đổi địa chỉ API thì phải build lại web.
- `NODE_ENV=production` bắt buộc có `MAIL_HOST`. Đặt `COOKIE_SECURE=true` khi chạy HTTPS.
- Lần nạp dữ liệu đầu tiên trên máy chủ cần `SEED_ADMIN_EMAIL` và `SEED_PASSWORD`. Tài khoản mẫu không được tạo ở đó.
- Tệp 3D tải lên nằm trong `UPLOAD_DIR`, phải sao lưu cùng CSDL.
