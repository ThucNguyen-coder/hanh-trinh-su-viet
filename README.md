# Hành Trình Sử Việt (tên tạm)

Nền tảng web game 3D giúp học sinh học lịch sử Việt Nam bằng cách chơi. Đồ án học phần Lập trình ứng dụng web (111102).

Tài liệu: `PROJECT_BRIEF.md` (phạm vi, kiến trúc, lộ trình), `AGENTS.md` (quy tắc cho AI và quy ước mã).

## Yêu cầu
- Node.js 20 trở lên (đang dùng 24), npm 10 trở lên
- Microsoft SQL Server (Express được) – dùng từ bước kết nối CSDL

## Chạy thử
```
npm install
npm run build
cp apps/api/.env.example apps/api/.env
npm run start:dev -w @su-viet/api
```
Mở http://localhost:4000/api/v1/health và tài liệu API ở http://localhost:4000/docs.

## Kiểm tra
```
npm run typecheck
npm run lint
npm test
```
