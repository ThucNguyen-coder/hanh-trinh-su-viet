# PROJECT_BRIEF – Hành Trình Sử Việt (tên tạm)

## 1. Tổng quan
Nền tảng web giúp học sinh học lịch sử Việt Nam từ thời dựng nước đến hiện đại bằng trải nghiệm chơi game. Toàn bộ lịch sử được tổ chức thành **chương** theo thời kỳ, hiển thị trên bản đồ và dòng thời gian tương tác. Mỗi chương có thể ở một trong ba mức nội dung. Hệ thống được thiết kế theo hướng dữ liệu để thêm chương mới chủ yếu là thêm nội dung.

Đây là đồ án môn học (nhóm 3 người). Mục tiêu dài hạn là phủ toàn bộ lịch sử Việt Nam. Trong thời hạn môn học, nhóm làm được bao nhiêu thì báo cáo bấy nhiêu, theo bảng trạng thái ở mục 4.

## 2. Người dùng
| Vai trò | Mô tả |
|---|---|
| Học sinh | Chơi, đọc thẻ tư liệu, lưu tiến trình, tham gia lớp bằng mã |
| Giáo viên | Tạo phòng lớp, xem thống kê lựa chọn và kết quả của cả lớp |
| Quản trị/biên tập | Quản lý chương, thẻ, hội thoại, nguồn; duyệt nội dung trước khi hiển thị |

## 3. Ba mức nội dung của một chương
1. **Mức 1 – Thẻ tư liệu:** thẻ sự kiện, nhân vật, địa danh, ghi rõ nguồn. Phủ toàn bộ lịch sử (chủ yếu là nội dung, làm nhanh).
2. **Mức 2 – Nhập vai có lựa chọn:** đóng vai nhân vật, quyết định tại thời điểm then chốt, sau đó hiện thẻ giải thích điều đã thật sự xảy ra.
3. **Mức 3 – Màn chơi 3D:** điều khiển nhân vật góc nhìn thứ ba, áp dụng bối cảnh lịch sử vào cơ chế chơi.

Chương đào sâu đầu tiên: **Bạch Đằng 938** (Mức 3), cơ chế `tidal_ambush`.

## 4. Bảng trạng thái (cập nhật theo tiến độ thật, dùng cho báo cáo)
Giá trị: `planned` | `prototype` | `done` | `n/a`

| Thời kỳ | Mức 1 | Mức 2 | Mức 3 |
|---|---|---|---|
| Hùng Vương, Âu Lạc | planned | n/a | n/a |
| Bắc thuộc và các cuộc khởi nghĩa | planned | n/a | n/a |
| Ngô, Đinh, Tiền Lê (Bạch Đằng 938) | planned | planned | **prototype (mục tiêu)** |
| Lý, Trần | planned | n/a | n/a |
| Hồ, Lê sơ, Lê Trung Hưng, Tây Sơn | planned | n/a | n/a |
| Nguyễn và thời kỳ Pháp thuộc | planned | n/a | n/a |
| Cách mạng, kháng chiến, Đổi mới | planned | n/a | n/a |

## 5. Yêu cầu chức năng (mã dùng cho SRS và kiểm thử)
**Tài khoản**
- FR-AUTH-01 Đăng ký bằng email và mật khẩu.
- FR-AUTH-02 Đăng nhập, đăng xuất, làm mới phiên.
- FR-AUTH-03 Phân quyền theo vai trò (học sinh, giáo viên, quản trị).
- FR-PROG-01 Lưu và tiếp tục tiến trình theo từng chương.

**Bản đồ và dòng thời gian**
- FR-MAP-01 Hiển thị dòng thời gian toàn bộ lịch sử, mỗi mốc mở ra một chương.
- FR-MAP-02 Hiển thị trạng thái từng chương (chưa mở, thẻ tư liệu, nhập vai, 3D).

**Thẻ tư liệu (Mức 1)**
- FR-CARD-01 Xem thẻ theo thời kỳ, tìm kiếm và lọc.
- FR-CARD-02 Mỗi thẻ hiển thị nguồn; thẻ chưa kiểm chứng hiển thị "CẦN KIỂM CHỨNG".
- FR-CARD-03 Đánh dấu thẻ đã đọc.

**Nhập vai (Mức 2)**
- FR-RP-01 Chạy kịch bản có nhánh lựa chọn.
- FR-RP-02 Sau mỗi lựa chọn hiện thẻ giải thích điều đã xảy ra.
- FR-RP-03 Lưu các lựa chọn của người chơi.

**Game 3D (Mức 3)**
- FR-G3D-01 Điều khiển nhân vật góc nhìn thứ ba, camera.
- FR-G3D-02 Hội thoại với NPC.
- FR-G3D-03 Cơ chế `tidal_ambush` (xem mục 10).
- FR-G3D-04 Gửi kết quả màn chơi và các quyết định lên server.

**Lớp học**
- FR-CLS-01 Giáo viên tạo phòng lớp, hệ thống sinh mã tham gia.
- FR-CLS-02 Học sinh vào lớp bằng mã.
- FR-CLS-03 Giáo viên xem thống kê lựa chọn và kết quả cả lớp.

**Quản trị nội dung**
- FR-ADM-01 Thêm, sửa, xóa chương, thẻ, hội thoại, nguồn.
- FR-ADM-02 Quy trình trạng thái nội dung: `draft` → `in_review` → `published`.
- FR-ADM-03 Không cho publish thẻ thiếu nguồn, trừ khi gắn cờ `needs_verification`.

## 6. Yêu cầu phi chức năng
- NFR-01 Chạy trên trình duyệt phổ biến, không cần cài đặt.
- NFR-02 Tải nhanh và chạy mượt trên máy cấu hình trung bình. Nhóm tự đặt con số đo được sau khi có bản chạy thử (không bịa số trước).
- NFR-03 Mật khẩu băm bằng thuật toán chuẩn (argon2 hoặc bcrypt), không lưu mật khẩu rõ.
- NFR-04 Mọi API kiểm tra quyền theo vai trò.
- NFR-05 Dữ liệu cá nhân học sinh tối thiểu (email, tên hiển thị).
- NFR-06 Có test tự động cho phần backend cốt lõi (auth, phân quyền, tiến trình, lớp học).

## 7. Kiến trúc (đã chốt 15/12/2026, theo học phần 111102)
Giảng viên cho phép làm đề tài riêng. Stack theo khóa học; chỗ nào khác khóa học phải ghi lý do.

| Phần | Lựa chọn | Ghi chú |
|---|---|---|
| Monorepo | npm workspaces: `apps/api`, `apps/web`, `packages/shared` | |
| Web | Next.js App Router + TypeScript, Tailwind CSS, shadcn/ui | Theo khóa học |
| Game 3D | Babylon.js (+ Havok), chạy trong Client Component tải bằng `dynamic(..., { ssr: false })` | **Bổ sung.** Lý do: khóa học không có thư viện 3D; Babylon chỉ chạy bên trong Next.js, không thay thế phần nào của stack |
| Form, validate | React Hook Form + Zod; schema dùng chung ở `packages/shared` | Theo khóa học |
| Backend | NestJS + Swagger | Theo khóa học (khuyến khích) |
| CSDL | Microsoft SQL Server, **chỉ truy cập qua stored procedure có tham số** (thư viện `mssql`, không ORM) | Bắt buộc theo khóa học. Web không kết nối CSDL, không chứa câu SQL |
| Xác thực | JWT access/refresh trong cookie httpOnly; băm mật khẩu argon2 hoặc bcrypt | Không lưu token trong localStorage |
| Realtime | Socket.IO | Thống kê lớp học cập nhật trực tiếp cho giáo viên |
| Bảng, biểu đồ | TanStack Table, Recharts | |
| Kiểm thử | Vitest, Testing Library, Playwright; Lighthouse | |
| Triển khai | Windows Server của Khoa | |

Môn Lập trình ứng dụng di động (học sau Tết) dự kiến dùng cùng đề tài và **cùng backend**, nên API phải dùng được cho cả web lẫn app di động (không phụ thuộc riêng vào cookie của web).

## 8. Mô hình dữ liệu (khởi đầu)
Trên SQL Server: các cột ghi `JSONB` bên dưới lưu bằng `NVARCHAR(MAX)` kèm ràng buộc `CHECK (ISJSON(col) = 1)`. Mọi bảng có `created_at`, `updated_at` (`DATETIME2`, UTC). Migration là các script SQL đánh số phiên bản, chạy lại an toàn, mỗi script có script quay lui.

- `users` (id, email, password_hash, display_name, role)
- `eras` (id, slug, name, start_year, end_year, order)
- `chapters` (id, slug, era_id, title, year_start, year_end, mechanic, mechanic_config JSONB, tier_cards, tier_roleplay, tier_game3d, status)
- `sources` (id, title, author, publisher, year, url, note)
- `cards` (id, chapter_id, type[event|person|place], title, body, needs_verification, status)
- `card_sources` (card_id, source_id, page_or_locator)
- `dialogues` (id, chapter_id, node_key, speaker, text, next_options JSONB)
- `user_progress` (id, user_id, chapter_id, tier, state JSONB, completed_at)
- `user_decisions` (id, user_id, chapter_id, node_key, choice_key, created_at)
- `game_attempts` (id, user_id, chapter_id, score, result, details JSONB, created_at)
- `classrooms` (id, teacher_id, name, join_code, created_at)
- `classroom_members` (classroom_id, user_id, joined_at)

Chỉ mục gợi ý: `chapters(slug)`, `classrooms(join_code)` duy nhất, `user_progress(user_id, chapter_id)` duy nhất.

## 9. Schema chương (hợp đồng dữ liệu, lưu ở `packages/shared`)
```json
{
  "slug": "bach-dang-938",
  "era": "ngo-dinh-tien-le",
  "title": "Bạch Đằng 938",
  "years": { "start": 938, "end": 938 },
  "tiers": { "cards": "planned", "roleplay": "planned", "game3d": "prototype" },
  "mechanic": "tidal_ambush",
  "mechanicConfig": {
    "tideCycleSeconds": 120,
    "highLevel": 1.0,
    "lowLevel": 0.0,
    "stakeSlots": 12,
    "enemyShips": 8
  },
  "cardSlugs": [],
  "dialogueRoot": "bd938_intro"
}
```
Các tham số trong `mechanicConfig` là giá trị khởi đầu, chỉnh khi playtest, không phải số liệu lịch sử.

## 10. Cơ chế mẫu: `tidal_ambush`
Người chơi khảo sát địa hình, đặt cọc ngầm ở vị trí đã chọn, rồi chọn thời điểm tấn công theo mực nước. Mực nước lên xuống theo chu kỳ. Thuyền địch di chuyển theo mực nước; khi nước rút, thuyền trúng cọc sẽ mắc kẹt. Thắng hoặc thua phụ thuộc vị trí cọc và thời điểm hành động. Sau màn chơi hiện thẻ tư liệu giải thích điều đã xảy ra, kèm nguồn. Các mẫu cơ chế khác (phục kích địa hình, thành trì phòng thủ, hành trình khám phá) sẽ dùng lại cùng khung `mechanic` + `mechanicConfig`.

## 11. API khởi đầu (REST, `/api/v1`)
- `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`
- `GET /eras`, `GET /chapters`, `GET /chapters/:slug`
- `GET /chapters/:slug/cards`, `GET /cards/:id`
- `GET /me/progress`, `PUT /me/progress/:chapterSlug`
- `POST /me/decisions`, `POST /me/attempts`
- `POST /classrooms` (giáo viên), `POST /classrooms/join` (học sinh), `GET /classrooms/:id/stats`
- Quản trị: `POST/PUT/DELETE /admin/chapters`, `/admin/cards`, `/admin/sources`, `PATCH /admin/cards/:id/status`

## 12. Phân công
- **Nguyễn Huỳnh Duy Thức:** backend và cơ sở dữ liệu: xác thực, phân quyền, API, lưu tiến trình, bộ máy chương theo dữ liệu, lớp học, trang quản trị.
- **Nguyễn Diệu Hữu:** gameplay 3D: nhân vật, camera, mô phỏng thủy triều, cọc ngầm, AI thuyền, các mẫu cơ chế dùng lại.
- **Trần Lê Thiện Trung:** giao diện (bản đồ, dòng thời gian), thẻ tư liệu, nhập vai, thu thập và kiểm chứng tư liệu lịch sử.

## 13. Lộ trình (điều chỉnh theo hạn môn học, đơn vị: tuần)
1. **Tuần 1:** khởi tạo monorepo, CI cơ bản, schema chung, kết nối DB, migration đầu tiên.
2. **Tuần 2:** auth + phân quyền, test auth.
3. **Tuần 3:** chương, thời kỳ, thẻ tư liệu, nguồn (đọc), dữ liệu mẫu có kiểm soát.
4. **Tuần 4:** tiến trình, quyết định, kết quả màn chơi.
5. **Tuần 5:** lớp học và thống kê.
6. **Tuần 6:** trang quản trị và quy trình duyệt nội dung.
7. **Tuần 7-8:** tích hợp với game client, hoàn thiện, tài liệu SRS và báo cáo.

## 14. Việc đầu tiên cho Claude Code
1. Đọc `CLAUDE.md` và file này, tóm tắt lại cách hiểu và **hỏi các câu ở mục 15 trước khi viết code**.
2. Sau khi có câu trả lời: khởi tạo monorepo, cấu hình TypeScript strict, lint, test.
3. Dựng `packages/shared` với kiểu dữ liệu và validator cho schema chương (mục 9).
4. Dựng `apps/api`: kết nối PostgreSQL, hệ thống migration, bảng `users`, `eras`, `chapters`, `sources`, `cards`.
5. Làm auth đăng ký/đăng nhập kèm test (băm mật khẩu, phiên làm mới, phân quyền theo vai trò).
6. Seed một chương mẫu `bach-dang-938` với vài thẻ **đánh dấu `needs_verification: true`**, chờ nhóm điền nguồn thật.
7. Viết tài liệu phân tích trong `docs/` theo cấu trúc báo cáo ở mục 18 (Chương 2, 3), dựa trên mục 5 và 6.

## 15. Câu hỏi mở (đã trả lời 15/12/2026, nguồn: trang Moodle học phần 111102)
1. **Stack:** khóa học dùng Next.js + NestJS + SQL Server (stored procedure). Được làm đề tài riêng; stack theo khóa học, khác thì phải có lý do (xem mục 7).
2. **Mốc:** 12 buổi, 4 sprint. Checkpoint ở buổi 03, 06, 09; Demo Day chung với môn di động ở buổi 12. Ngày cụ thể theo thông báo trên Moodle (chưa có).
3. **Mẫu báo cáo:** không có mẫu SRS riêng; báo cáo đồ án theo cấu trúc 7 chương ở mục 18.
4. **Triển khai:** Windows Server của Khoa (hướng dẫn ở buổi 11).
5. **Demo trực tuyến:** có, phải nộp link web đang chạy trên server Khoa.

Còn mở: hạn nộp cụ thể; link SRS mẫu và kế hoạch Agile của giảng viên trên Moodle đang bị trống.

## 16. Quy tắc nội dung lịch sử
- Mọi thẻ phải có nguồn (sách giáo khoa, giáo trình, tài liệu học thuật, văn bản chính thống), hoặc cờ `needs_verification: true`.
- Không dùng nguồn nặc danh hoặc blog cá nhân làm nguồn duy nhất.
- Nội dung do AI soạn thảo phải được một người trong nhóm đối chiếu với nguồn trước khi chuyển sang `published`.
- Các giai đoạn hiện đại cần bám tài liệu chính thống, giữ ngôn ngữ trung tính, có nguồn.

## 17. Ngoài phạm vi học kỳ (ghi vào báo cáo như hướng mở rộng)
- Chương Bạch Đằng 1288 và các chương 3D khác.
- NPC trò chuyện bằng AI bám vào kho tư liệu đã duyệt.
- Chế độ nhiều người chơi.
- Ứng dụng di động (sẽ làm ở môn Lập trình ứng dụng di động, dùng chung backend).

## 18. Yêu cầu của học phần 111102 (nguồn: trang Moodle, đọc 15/12/2026)
**Chấm điểm:** quá trình 30% (chuyên cần, quiz, `PROMPTS.md`, sản phẩm checkpoint, review chéo), thực hành 30%, đồ án cuối kỳ 40%. Cuối kỳ chấm thang 10 theo 4 CLO:
- CLO1 Phân tích thành phần (4 điểm): user story, sơ đồ chức năng, sitemap, bảng ánh xạ route – chức năng – vai trò – API, thiết kế Server/Client Component, module quản trị, ma trận phân quyền, sơ đồ tuần tự realtime.
- CLO2 Kiểm thử (2 điểm): kế hoạch, test case truy vết tới tiêu chí nghiệm thu, Vitest/Testing Library, Playwright, bug log, kiểm thử phi chức năng.
- CLO3 Báo cáo (2 điểm): đúng cấu trúc và định dạng bên dưới.
- CLO4 Sắp xếp công việc (2 điểm): backlog, kế hoạch sprint, board, tiến độ so với kế hoạch, báo cáo vai trò cá nhân.

**Quy trình bắt buộc:** mỗi tính năng một nhánh, commit nhỏ, review chéo trước khi merge, việc theo dõi trên GitHub Projects hoặc Jira. Repo có `AGENTS.md`, `.github/copilot-instructions.md`, `PROMPTS.md` (prompt chính của mỗi PR). Người commit phải giải thích được mã của mình; mã không giải thích được thì không tính điểm.

**Mỗi checkpoint (buổi 03, 06, 09):** bảng phân tích thành phần, test case kèm kết quả, báo cáo sprint 1–2 trang, kế hoạch sprint sau.

**Nộp cuối kỳ:** báo cáo đồ án (Word + PDF), báo cáo kiểm thử, link web trên server Khoa, link repo web và backend, `PROMPTS.md`, README chạy và triển khai, link board và các báo cáo sprint, báo cáo vai trò cá nhân 1–2 trang mỗi người.

**Định dạng báo cáo:** A4, lề trái 3 cm, các lề khác 2 cm; Times New Roman 13, mã nguồn Consolas 10–11; giãn dòng 1,3–1,5, cách đoạn 6 pt, căn đều; tiêu đề đánh số nhiều cấp bằng Heading của Word, mỗi chương sang trang mới; hình/bảng đánh số theo chương (chú thích hình dưới, bảng trên); phần đầu số La Mã, từ Chương 1 số Ả Rập; tài liệu tham khảo chuẩn IEEE; dài 30–50 trang không kể phụ lục.

**Cấu trúc báo cáo:** bìa, lời cảm ơn, nhận xét GV, mục lục, danh mục hình/bảng/từ viết tắt; Chương 1 Giới thiệu; Chương 2 Phân tích yêu cầu; Chương 3 Phân tích và thiết kế thành phần; Chương 4 Hiện thực; Chương 5 Kiểm thử; Chương 6 Triển khai; Chương 7 Kế hoạch và tiến độ; Kết luận; Tài liệu tham khảo; Phụ lục (hướng dẫn cài đặt, tóm tắt `PROMPTS.md`).
