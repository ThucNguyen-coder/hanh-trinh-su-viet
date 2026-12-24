# Sử Việt Hành

Web game 3D cốt truyện phân nhánh giúp học sinh học lịch sử Việt Nam. Người chơi đứng vào một tình huống lịch sử và tự chọn: đúng thì đi tiếp, sai thì xem hệ quả, đọc điều đã thật sự xảy ra kèm nguồn, rồi thử lại. Đồ án môn Lập trình ứng dụng web (111102), chương đầu tiên là trận Bạch Đằng năm 938.

## Tài liệu
- [docs/SRS.md](docs/SRS.md), [docs/user-stories.csv](docs/user-stories.csv): yêu cầu, là chuẩn của dự án
- [docs/TIEN-DO.md](docs/TIEN-DO.md): đã làm gì, còn gì, **cách chạy trên máy**
- [docs/DOI-CHIEU.md](docs/DOI-CHIEU.md): đối chiếu code cũ với SRS
- [AGENTS.md](AGENTS.md): quy tắc cho người và AI viết code

## Cấu trúc
- `apps/web`: Next.js, giao diện và game Babylon.js
- `apps/api`: NestJS, API và script CSDL (`db/migrations`)
- `packages/shared`: schema Zod, kiểu dữ liệu và cấu hình dùng chung

## Chạy nhanh
Sau khi đã tạo CSDL và `apps/api/.env` theo mục 5 của [docs/TIEN-DO.md](docs/TIEN-DO.md):
```
npm install
npm run build -w @su-viet/shared
npm run db:migrate -w @su-viet/api
npm run db:seed -w @su-viet/api
npm run start:dev -w @su-viet/api
npm run dev -w @su-viet/web
```
Hai lệnh cuối chạy ở hai cửa sổ. Mở http://localhost:3000.
