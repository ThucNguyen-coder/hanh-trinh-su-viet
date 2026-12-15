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
