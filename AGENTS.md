# AGENTS.md – Hành Trình Sử Việt

Hướng dẫn cho mọi AI coding agent (Claude Code, Google Antigravity, GitHub Copilot) làm việc trong repo này. Chi tiết dự án ở `PROJECT_BRIEF.md`; quy tắc nhóm ở `CLAUDE.md`.

## Kiến trúc
```
apps/web         Next.js App Router + Babylon.js (giao diện, game 3D)
apps/api         NestJS REST API, tiền tố /api/v1, Swagger ở /docs
packages/shared  Schema Zod và kiểu TypeScript dùng chung (schema chương, ...)
```
Luồng dữ liệu: `web → api → SQL Server (stored procedure)`. App di động (sau này) cũng gọi cùng api.

## Quy tắc bắt buộc
- **Web không bao giờ kết nối SQL Server và không chứa câu SQL.** Mọi dữ liệu đi qua api.
- **API chỉ gọi stored procedure có tham số.** Không ghép chuỗi SQL, không ORM.
- Validate mọi đầu vào ở biên api bằng schema Zod; schema dùng chung đặt trong `packages/shared`.
- Token đăng nhập trong cookie httpOnly, không dùng localStorage.
- Không bịa dữ kiện lịch sử: dữ liệu lịch sử phải có `source` thật hoặc `needs_verification: true`.
- Thêm chương mới = thêm dữ liệu (và một biến thể cơ chế nếu cần), không sửa lõi.
- Không commit secrets; dùng `.env` (đã ignore) và cập nhật `.env.example`.

## Quy ước mã
- TypeScript strict, ESM (`"type": "module"`): import tương đối phải có đuôi `.js`.
- Mã, tên biến, commit message bằng tiếng Anh; nội dung hiển thị và tài liệu bằng tiếng Việt.
- Mỗi tính năng một nhánh, commit nhỏ, PR có review chéo. Ghi prompt chính của PR vào `PROMPTS.md`.
- Mọi thay đổi phải kèm test và chạy qua `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`.

## Lệnh
```
npm install                       cài toàn bộ workspace
npm run build                     build shared rồi api
npm run typecheck                 kiểm tra kiểu
npm run lint                      ESLint toàn repo
npm test                          chạy test (Vitest) mọi package
npm run start:dev -w @su-viet/api chạy api ở chế độ watch (http://localhost:4000)
```
