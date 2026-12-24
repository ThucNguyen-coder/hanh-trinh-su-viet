# Sử Việt Hành

Web game 3D cốt truyện phân nhánh để học lịch sử Việt Nam. Đồ án môn Lập trình ứng dụng web (111102), nhóm 3 người.
Game đưa ra tình huống 3D, người chơi chọn: đúng thì đi tiếp, sai thì xem kết cục kèm giải thích rồi quay lại điểm chọn. Chỉ có một kiểu chơi này.

Phạm vi môn học: MỘT chương, trận Bạch Đằng năm 938. Thêm chương mới phải làm được bằng dữ liệu, không sửa code.

## Tài liệu (đọc trước khi code)
- `docs/SRS.md`: đặc tả yêu cầu (actor, module, quy tắc BR, dữ liệu, API).
- `docs/user-stories.csv`: 54 user story kèm Acceptance Criteria Given-When-Then. Đây là căn cứ viết test.
- `docs/modules.csv`: module, đầu vào, xử lý, đầu ra, người phụ trách.

Khi các tài liệu lệch nhau về mức ưu tiên hoặc điều kiện, lấy `user-stories.csv` và báo lại.
Bảng dữ liệu, API, đường dẫn màn hình và lộ trình trong SRS là đề xuất, nhóm có thể đổi.

## Công nghệ
- Web: Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui
- 3D: Babylon.js, trong Client Component
- Backend: Node.js, NestJS, là API riêng
- CSDL: Microsoft SQL Server
- Kiểm thử: Vitest, Testing Library, Playwright
- Triển khai: Windows Server của Khoa

## Quy tắc bắt buộc
- Web không kết nối thẳng CSDL.
- Backend chỉ truy cập dữ liệu qua stored procedure có tham số, không ORM, không viết SQL trong code.
- Đăng nhập bằng JWT trong cookie httpOnly; phân quyền theo vai trò: player, editor, admin.
- Phải xác thực email mới đăng nhập được.
- Máy chủ chấm lựa chọn. Không gửi đáp án đúng/sai hay kết cục xuống trước khi người chơi chọn.
- Không đưa mật khẩu, khóa bí mật vào mã nguồn; dùng `.env` và không commit file này.
- Script CSDL: thêm file mới theo số thứ tự, không sửa file đã chạy.
- Sự kiện lịch sử phải có nguồn thật; chưa có nguồn thì đánh dấu "cần kiểm chứng". Không tự bịa sử liệu.

## Cách làm việc
- Làm từng user story, ưu tiên B trước N. Nêu kế hoạch ngắn trước khi sửa nhiều file.
- Viết test theo Acceptance Criteria, chạy test rồi mới báo xong.
- Ghi prompt chính vào `PROMPTS.md`; người commit phải giải thích được code.
- Giao tiếp bằng tiếng Việt.

## Phân công
- Nguyễn Diệu Hữu: gameplay 3D
- Nguyễn Huỳnh Duy Thức: backend, CSDL
- Trần Lê Thiện Trung: giao diện, nội dung, nguồn sử

## Chưa quyết định (hỏi trước khi làm)
- Có hỗ trợ điện thoại không.
- Các ngưỡng đề xuất: 30 FPS, sai 5 lần khóa 15 phút, mật khẩu từ 8 ký tự.
- Socket.IO có bắt buộc theo môn học không.
