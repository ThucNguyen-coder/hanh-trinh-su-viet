# PROMPTS.md

Nhật ký prompt chính dùng với công cụ AI, theo yêu cầu học phần 111102. Mỗi PR thêm một mục. Người tạo PR phải giải thích được mọi đoạn mã trong PR.

Mẫu:
```
## <ngày> – <tên PR / nhánh> – <người thực hiện>
Công cụ: <Claude Code / Antigravity / Copilot Chat>
Prompt chính: <tóm tắt prompt>
AI đã làm: <tóm tắt>
Người kiểm tra và chỉnh sửa: <đã sửa gì, đã chạy lệnh gì>
```

## 15/12/2026 – Khởi tạo monorepo – Nguyễn Huỳnh Duy Thức
Công cụ: Claude Code
Prompt chính: đọc `CLAUDE.md`, `PROJECT_BRIEF.md` và trang Moodle học phần; chốt stack theo khóa học; khởi tạo monorepo, `packages/shared` (schema chương bằng Zod) và khung `apps/api` (NestJS, health check, Swagger).
AI đã làm: cập nhật brief theo stack đã chốt; tạo cấu hình npm workspaces, TypeScript strict, ESLint, Prettier; schema chương kèm 11 test; khung api kèm 7 test (đơn vị + e2e).
Người kiểm tra và chỉnh sửa: (điền sau khi review)

## 24/12/2026 – Làm lại theo SRS (nhánh `feat/align-with-srs`) – Nguyễn Huỳnh Duy Thức
Công cụ: Claude Code

Prompt chính (nguyên văn):

> Dự án này đã được làm một phần TRƯỚC khi có SRS. Giờ mình bổ sung tài liệu mới:
> su-viet-hanh/ (AGENTS.md, CLAUDE.md) và thư mục docs/ (SRS.md, user-stories.csv, modules.png).
> Các tài liệu này là chuẩn. Code cũ hay hướng dẫn cũ mâu thuẫn với chúng thì theo tài liệu mới.
>
> BƯỚC 1. Sao lưu
> Commit trạng thái hiện tại và tạo nhánh ban-thu-cu. Làm việc trên một nhánh mới.
>
> BƯỚC 2. Đối chiếu
> Đọc hết tài liệu và toàn bộ code. Ghi vào docs/DOI-CHIEU.md: phần nào GIỮ, SỬA,
> BỎ, CÒN THIẾU, kèm mã user story và lý do.
>
> BƯỚC 3. Làm luôn, không cần chờ mình duyệt
> - Giữ phần code đáp ứng đúng yêu cầu, sửa phần sai, làm phần còn thiếu.
> - Làm cả phần của các thành viên khác nếu làm được ngay (3D, giao diện, backend,
>   CSDL). Chỗ chưa có mô hình 3D, âm thanh, hình ảnh thì dùng khối hình tạm, tách
>   riêng để sau này thay mà không sửa code.
> - Ưu tiên story B theo lộ trình ở mục 10 của SRS. Xong hết B mới làm N.
> - Chỗ chưa quyết định thì dùng giá trị đề xuất, để trong file cấu hình và ghi lại.
>
> QUY TẮC
> - Không bịa sử liệu. Nội dung Bạch Đằng chưa có nguồn thật thì đánh dấu
>   "cần kiểm chứng".
> - Mỗi story: viết test theo Acceptance Criteria, chạy test, đạt rồi mới commit.
>   Không xóa hay nới lỏng test để cho qua.
> - Thiếu thứ gì (SQL Server, dịch vụ email, máy chủ Khoa) thì cài hoặc giả lập để
>   chạy thử, nói rõ phần nào chưa kiểm tra thật, rồi làm tiếp phần khác.
> - Không đưa mật khẩu hay khóa vào code. Không deploy, không tốn phí khi chưa hỏi mình.
> - Chỉ dừng lại hỏi khi quyết định đó khó đảo ngược.
>
> BƯỚC 4. Báo cáo
> Ghi docs/TIEN-DO.md: story nào xong và đã test, story nào chưa, việc nào cần con
> người làm, ai nên làm, cách chạy dự án trên máy. Ghi prompt này vào PROMPTS.md.
> Giải thích bằng tiếng Việt, dễ hiểu.

AI đã làm: đối chiếu code cũ với SRS; CSDL (10 migration, stored procedure), API, giao diện, game 3D bằng khối hình tạm, trang quản trị; nội dung chương Bạch Đằng 938 kèm nguồn; test cho 54 story.
Người kiểm tra và chỉnh sửa: (điền sau khi review)
