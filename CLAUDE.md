# Hành Trình Sử Việt (tên tạm)

Nền tảng web game 3D giúp học sinh học toàn bộ lịch sử Việt Nam bằng cách chơi, không phải làm quiz. Đồ án môn học của nhóm 3 người. Chương đào sâu đầu tiên: trận Bạch Đằng 938 (con nước và cọc ngầm là cơ chế chơi).

Đọc `PROJECT_BRIEF.md` trước khi làm bất cứ việc gì: tầm nhìn, phạm vi, kiến trúc, mô hình dữ liệu, lộ trình, danh sách việc đầu tiên và câu hỏi mở.

## Người đang làm việc với bạn
Nguyễn Huỳnh Duy Thức, phụ trách **backend và cơ sở dữ liệu**. Hai bạn cùng nhóm: Nguyễn Diệu Hữu (gameplay 3D), Trần Lê Thiện Trung (giao diện và nội dung lịch sử). Ưu tiên việc thuộc backend và các hợp đồng dùng chung (`packages/shared`) trước.

## Nguyên tắc bắt buộc
1. **Không bịa lịch sử.** Mọi dữ kiện lịch sử trong dữ liệu mẫu phải có trường `source` thật, hoặc được đánh dấu `needs_verification: true` và hiển thị là "CẦN KIỂM CHỨNG". Không tự viết nhận định gây tranh cãi.
2. **Hỏi trước khi chốt stack** nếu mục "Câu hỏi mở" trong brief chưa có câu trả lời. Đừng tự chọn rồi làm cả tuần.
3. **Làm nhỏ, chạy được, có test.** Mỗi thay đổi: build qua, test qua, nói rõ đã chạy gì.
4. **Dữ liệu điều khiển nội dung.** Thêm chương mới phải chủ yếu là thêm dữ liệu, không sửa lõi hệ thống.
5. Không commit secrets. Dùng `.env` và cung cấp `.env.example`.
6. Không xóa hay ghi đè công việc của người khác trong nhóm khi chưa hỏi.

## Stack (đã chốt, xem brief mục 7)
Next.js App Router + Babylon.js (web), NestJS (api), SQL Server **chỉ qua stored procedure có tham số**, Zod ở `packages/shared`, Vitest/Playwright. Web không bao giờ kết nối CSDL hay chứa SQL. Token trong cookie httpOnly. Backend phải dùng được cho app di động sau này.

## Cấu trúc repo
```
apps/api        backend (REST), auth, chương, thẻ tư liệu, lớp học
apps/web        giao diện web + game client (nhóm bạn phụ trách)
packages/shared kiểu dữ liệu dùng chung, schema chương, validator
docs/           SRS, sơ đồ, ghi chú thiết kế
```

## Quy ước
- Mã nguồn, tên biến, commit message bằng tiếng Anh. Nội dung hiển thị cho người dùng và tài liệu bằng tiếng Việt.
- TypeScript strict. Validate đầu vào ở biên (API) bằng schema.
- Mọi bảng có `created_at`, `updated_at`. Migration có thể chạy lại và có hướng quay lui.
- ESM toàn repo (`"type": "module"`): import tương đối phải có đuôi `.js`. NestJS 12 chỉ có bản ESM.

## Lệnh
```
npm install                        cài toàn bộ workspace
npm run build                      build shared rồi api
npm run typecheck                  kiểm tra kiểu
npm run lint                       ESLint
npm run format:check               Prettier
npm test                           Vitest mọi package
npm run start:dev -w @su-viet/api  api ở http://localhost:4000 (Swagger: /docs)
```
